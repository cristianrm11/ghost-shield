import { chromium } from 'playwright';
import type { DetectionSignal, AuditResult } from '../shared/types.js';
import { applyFingerprint, stealthLaunchArgs, rawLaunchArgs } from '../stealth/fingerprint.js';

interface RawSignals {
  webdriver: boolean | undefined;
  plugins: number;
  chromeRuntime: boolean;
  notificationPermission: string;
  userAgent: string;
  languages: string[];
  platform: string;
  hardwareConcurrency: number;
  deviceMemory: number | undefined;
  screenWidth: number;
  screenHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  headlessInUA: boolean;
  automationInUA: boolean;
}

function evaluateSignals(raw: RawSignals): DetectionSignal[] {
  return [
    {
      name: 'navigator.webdriver',
      value: raw.webdriver,
      suspicious: raw.webdriver === true,
      detail: raw.webdriver ? 'Exposed — dead giveaway to bot detectors' : 'Hidden ✓',
    },
    {
      name: 'navigator.plugins.length',
      value: raw.plugins,
      suspicious: raw.plugins === 0,
      detail: raw.plugins === 0 ? 'Empty — headless browsers have no plugins' : `${raw.plugins} plugins ✓`,
    },
    {
      name: 'window.chrome',
      value: raw.chromeRuntime,
      suspicious: !raw.chromeRuntime,
      detail: raw.chromeRuntime ? 'Present ✓' : 'Missing — real Chrome always has this',
    },
    {
      name: 'Notification.permission',
      value: raw.notificationPermission,
      suspicious: raw.notificationPermission === 'denied',
      detail: raw.notificationPermission === 'denied'
        ? 'Denied — headless default, real browsers return default'
        : `${raw.notificationPermission} ✓`,
    },
    {
      name: 'User-Agent headless',
      value: raw.headlessInUA,
      suspicious: raw.headlessInUA,
      detail: raw.headlessInUA ? 'Contains "HeadlessChrome"' : 'Clean ✓',
    },
    {
      name: 'User-Agent automation',
      value: raw.automationInUA,
      suspicious: raw.automationInUA,
      detail: raw.automationInUA ? 'Contains automation keywords' : 'Clean ✓',
    },
    {
      name: 'Screen vs Viewport',
      value: `screen ${raw.screenWidth}x${raw.screenHeight} / viewport ${raw.viewportWidth}x${raw.viewportHeight}`,
      // Headless default: Playwright sets screen === viewport when no screen option is given.
      // Real browsers always have OS chrome (taskbar, browser toolbar) making screen > viewport.
      suspicious: raw.screenWidth === raw.viewportWidth && raw.screenHeight === raw.viewportHeight,
      detail:
        raw.screenWidth === raw.viewportWidth && raw.screenHeight === raw.viewportHeight
          ? 'Screen exactly matches viewport — headless default, real browsers have OS chrome'
          : `Screen ${raw.screenWidth}×${raw.screenHeight} > viewport — realistic ✓`,
    },
    {
      name: 'navigator.languages',
      value: raw.languages,
      suspicious: raw.languages.length === 0,
      detail: raw.languages.length === 0 ? 'Empty — unusual for real browsers' : `${raw.languages.join(', ')} ✓`,
    },
  ];
}

function scoreSignals(signals: DetectionSignal[]): number {
  const suspicious = signals.filter((s) => s.suspicious).length;
  return Math.round(((signals.length - suspicious) / signals.length) * 100);
}

export async function auditUrl(url: string, applyPatches = false): Promise<AuditResult> {
  const browser = await chromium.launch({
    headless: true,
    // Raw mode uses minimal args so the baseline score reflects true unpatched Playwright.
    // Stealth args would inflate the raw score and compress the comparison delta.
    args: applyPatches ? stealthLaunchArgs() : rawLaunchArgs(),
  });

  try {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 800 },
      // Patched: explicit screen larger than viewport (real browsers always have OS chrome).
      // Raw: no screen option — Playwright defaults screen === viewport, which is suspicious.
      ...(applyPatches ? { screen: { width: 1920, height: 1080 } } : {}),
      locale: 'en-US',
      timezoneId: 'America/New_York',
    });

    const page = await context.newPage();

    if (applyPatches) {
      await applyFingerprint(page, { canvasNoise: true, webglSpoof: true, navigatorPatch: true });
    }

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    const raw = await page.evaluate((): RawSignals => {
      const ua = navigator.userAgent;
      return {
        webdriver: navigator.webdriver,
        plugins: navigator.plugins.length,
        chromeRuntime: !!(window as Window & { chrome?: unknown }).chrome,
        notificationPermission: (window as Window & { Notification?: { permission?: string } }).Notification?.permission ?? 'unknown',
        userAgent: ua,
        languages: [...navigator.languages],
        platform: navigator.platform,
        hardwareConcurrency: navigator.hardwareConcurrency,
        deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
        screenWidth: screen.width,
        screenHeight: screen.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        headlessInUA: ua.includes('HeadlessChrome'),
        automationInUA: /automation|webdriver|selenium/i.test(ua),
      };
    });

    // Get page text for block classification
    const pageText = await page.evaluate(() => document.body?.innerText?.slice(0, 1500) ?? '');
    const pageTitle = await page.title();

    const signals = evaluateSignals(raw);
    const score = scoreSignals(signals);

    const verdict =
      score >= 80 ? 'clean' : score >= 50 ? 'suspicious' : 'flagged';

    // Simple rule-based block detection (Claude classifier called separately)
    const lowerText = `${pageTitle} ${pageText}`.toLowerCase();
    let blockType: AuditResult['blockType'] = 'not-blocked';
    if (/captcha|i'm not a robot|verify you are human/i.test(lowerText)) blockType = 'captcha';
    else if (/access denied|your ip|blocked|403/i.test(lowerText)) blockType = 'ip-ban';
    else if (/challenge|checking your browser|cloudflare/i.test(lowerText)) blockType = 'js-challenge';
    else if (/too many requests|rate limit|429/i.test(lowerText)) blockType = 'rate-limit';

    const responseMap: Record<AuditResult['blockType'], AuditResult['recommendedResponse']> = {
      'captcha': 'human-handoff',
      'ip-ban': 'rotate-proxy',
      'js-challenge': 'change-fingerprint',
      'rate-limit': 'retry-later',
      'not-blocked': 'clear',
      'unknown': 'human-handoff',
    };

    return {
      url,
      auditedAt: new Date().toISOString(),
      score,
      signals,
      verdict,
      blockType,
      recommendedResponse: responseMap[blockType],
      summary: `Score: ${score}/100 — ${signals.filter((s) => s.suspicious).length} suspicious signal(s) detected`,
    };
  } finally {
    await browser.close();
  }
}

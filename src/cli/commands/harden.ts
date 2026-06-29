import * as p from '@clack/prompts';
import pc from 'picocolors';
import { chromium } from 'playwright';
import { loadConfig } from '../../shared/config.js';
import { applyFingerprint, stealthLaunchArgs } from '../../stealth/fingerprint.js';
import { humanMove, humanScroll } from '../../stealth/input.js';
import { loadProfile, storageStateExists, saveProfile, createProfile, listProfiles } from '../../stealth/profile.js';
import type { BrowserProfile } from '../../shared/types.js';

export async function harden(urlArg?: string): Promise<void> {
  let config;
  try { config = loadConfig(); } catch {
    p.log.error('No config found. Run: ghost-shield setup');
    process.exit(1);
  }

  p.intro(pc.cyan('Ghost Shield — Hardened Navigation'));

  let url = urlArg?.trim();
  if (!url) {
    const input = await p.text({
      message: 'URL to navigate to',
      placeholder: 'https://example.com',
      validate: (v) => {
        try { new URL(v); return undefined; } catch { return 'Enter a valid URL'; }
      },
    });
    if (p.isCancel(input)) { p.cancel('Cancelled'); process.exit(0); }
    url = input as string;
  }

  // Profile selection
  const profiles = listProfiles();
  let profile: BrowserProfile;

  if (profiles.length === 0) {
    p.log.info('No profiles found. Creating a new one...');
    const name = await p.text({ message: 'Profile name', placeholder: 'default' });
    if (p.isCancel(name)) { p.cancel('Cancelled'); process.exit(0); }
    profile = createProfile((name as string) || 'default');
    p.log.success(`Created profile: ${profile.id}`);
  } else {
    const choice = await p.select({
      message: 'Select browser profile',
      options: [
        ...profiles.slice(0, 5).map((pr) => ({
          value: pr.id,
          label: pr.name,
          hint: `last used ${new Date(pr.lastUsedAt).toLocaleDateString()}`,
        })),
        { value: 'new', label: '+ New profile', hint: 'fresh identity' },
      ],
    });
    if (p.isCancel(choice)) { p.cancel('Cancelled'); process.exit(0); }

    if (choice === 'new') {
      const name = await p.text({ message: 'Profile name', placeholder: 'default' });
      if (p.isCancel(name)) { p.cancel('Cancelled'); process.exit(0); }
      profile = createProfile((name as string) || 'default');
      p.log.success(`Created profile: ${profile.id}`);
    } else {
      profile = loadProfile(choice as string);
    }
  }

  const headed = await p.confirm({ message: 'Open visible browser window?', initialValue: false });
  if (p.isCancel(headed)) { p.cancel('Cancelled'); process.exit(0); }

  const spinner = p.spinner();
  spinner.start(`Launching hardened browser (profile: ${profile.name})...`);

  const browser = await chromium.launch({
    headless: !(headed as boolean),
    args: stealthLaunchArgs(),
  });

  try {
    const contextOpts = {
      userAgent: profile.userAgent,
      viewport: profile.viewport,
      locale: profile.locale,
      timezoneId: profile.timezone,
      ...(storageStateExists(profile) ? { storageState: profile.storageStatePath } : {}),
    };

    const context = await browser.newContext(contextOpts);
    const page = await context.newPage();

    // Apply all stealth patches
    await applyFingerprint(page, {
      canvasNoise: config.stealth.canvasNoise,
      webglSpoof: config.stealth.webglSpoof,
      navigatorPatch: config.stealth.navigatorPatch,
    });

    spinner.message(`Navigating to ${url}...`);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Human-like warm-up: random mouse movement + scroll
    if (config.stealth.humanMouse) {
      const vp = profile.viewport;
      await humanMove(page, {
        x: Math.floor(vp.width * 0.3 + Math.random() * vp.width * 0.4),
        y: Math.floor(vp.height * 0.2 + Math.random() * vp.height * 0.3),
      });
      await humanScroll(page, 200 + Math.floor(Math.random() * 300));
      await new Promise((r) => setTimeout(r, 500 + Math.random() * 500));
    }

    spinner.stop(pc.green('Browser ready — stealth patches applied'));

    const title = await page.title();
    p.log.info(`Page title: ${title}`);

    // Detect blocks — use same patterns as detection/audit.ts
    const pageText = await page.evaluate(() => document.body?.innerText?.slice(0, 500) ?? '');
    const lowerText = `${title} ${pageText}`.toLowerCase();
    if (/captcha|i'm not a robot|verify you are human/i.test(lowerText)) {
      p.log.warn(pc.yellow('CAPTCHA detected — human handoff required'));
    } else if (/access denied|your ip|blocked|403/i.test(lowerText)) {
      p.log.warn(pc.red('IP block detected — consider rotating proxy'));
    } else if (/challenge|checking your browser|cloudflare/i.test(lowerText)) {
      p.log.warn(pc.yellow('JS challenge detected — waiting for resolution...'));
      await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => null);
    } else {
      p.log.success(pc.green('No block detected — page loaded cleanly'));
    }

    // Save browser state for next session
    await context.storageState({ path: profile.storageStatePath });
    saveProfile(profile);

    if (headed) {
      p.log.info('Browser window is open. Close it when done.');
      await page.waitForEvent('close', { timeout: 300000 }).catch(() => null);
    }
  } finally {
    await browser.close();
  }

  p.outro(pc.green(`Session complete. Profile "${profile.name}" state saved.`));
}

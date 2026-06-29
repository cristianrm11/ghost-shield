import * as p from '@clack/prompts';
import pc from 'picocolors';
import { loadConfig } from '../../shared/config.js';
import { auditUrl } from '../../detection/audit.js';
import { classifyBlock } from '../../detection/classifier.js';
import { chromium } from 'playwright';
import { applyFingerprint, stealthLaunchArgs } from '../../stealth/fingerprint.js';
import type { AuditResult } from '../../shared/types.js';

export async function audit(urlArg?: string): Promise<void> {
  let config;
  try { config = loadConfig(); } catch {
    p.log.error('No config found. Run: ghost-shield setup');
    process.exit(1);
  }

  p.intro(pc.cyan('Ghost Shield — Detection Audit'));

  let url = urlArg?.trim();
  if (!url) {
    const input = await p.text({
      message: 'URL to audit',
      placeholder: 'https://example.com',
      validate: (v) => {
        try { new URL(v); return undefined; } catch { return 'Enter a valid URL'; }
      },
    });
    if (p.isCancel(input)) { p.cancel('Cancelled'); process.exit(0); }
    url = input as string;
  }

  const mode = await p.select({
    message: 'Audit mode',
    options: [
      { value: 'compare', label: 'Compare: run without patches, then with', hint: 'recommended' },
      { value: 'raw', label: 'Raw: no stealth patches (shows what bots see)' },
      { value: 'patched', label: 'Patched: with all stealth patches applied' },
    ],
  });
  if (p.isCancel(mode)) { p.cancel('Cancelled'); process.exit(0); }

  if (mode === 'compare') {
    const s1 = p.spinner();
    s1.start('Running without patches...');
    const rawResult = await auditUrl(url, false);
    s1.stop(pc.dim('Raw audit complete'));

    const s2 = p.spinner();
    s2.start('Running with stealth patches...');
    const patchedResult = await auditUrl(url, true);
    s2.stop(pc.dim('Patched audit complete'));

    console.log('\n' + pc.bold(pc.cyan('═══ DETECTION AUDIT REPORT ═══')));
    console.log(pc.dim(`URL: ${url}`));

    console.log('\n' + pc.bold('Signal Comparison'));
    console.log(`${'Signal'.padEnd(30)} ${'Raw'.padEnd(20)} Patched`);
    console.log(pc.dim('─'.repeat(70)));

    for (const signal of rawResult.signals) {
      const patched = patchedResult.signals.find((s) => s.name === signal.name);
      const rawStatus = signal.suspicious ? pc.red('✗ suspicious') : pc.green('✓ clean');
      const patchedStatus = patched?.suspicious ? pc.red('✗ suspicious') : pc.green('✓ clean');
      console.log(`${signal.name.padEnd(30)} ${rawStatus.padEnd(20)} ${patchedStatus}`);
    }

    console.log('\n' + pc.bold('Score'));
    console.log(`  Without patches: ${scoreColor(rawResult.score)} (${rawResult.verdict})`);
    console.log(`  With patches:    ${scoreColor(patchedResult.score)} (${patchedResult.verdict})`);
    const delta = patchedResult.score - rawResult.score;
    const deltaStr = delta >= 0 ? `+${delta}` : `${delta}`;
    console.log(`  Improvement:     ${delta >= 0 ? pc.cyan(deltaStr) : pc.yellow(deltaStr)} points`);

    if (rawResult.blockType !== 'not-blocked') {
      if (!config.anthropicApiKey) {
        p.log.warn('No API key configured — skipping Claude block classification. Run: ghost-shield setup');
      } else {
        const s3 = p.spinner();
        s3.start('Classifying block with Claude...');

        // Re-fetch page text for Claude. Wrapped in try/finally so the browser is
        // always closed even if goto times out.
        let pageText = '';
        let pageTitle = '';
        const browser = await chromium.launch({ headless: true, args: stealthLaunchArgs() });
        try {
          const ctx = await browser.newContext();
          const pg = await ctx.newPage();
          if (config.stealth.navigatorPatch) {
            await applyFingerprint(pg, {
              canvasNoise: config.stealth.canvasNoise,
              webglSpoof: config.stealth.webglSpoof,
              navigatorPatch: true,
            });
          }
          await pg.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
          pageText = await pg.evaluate(() => document.body?.innerText?.slice(0, 1500) ?? '');
          pageTitle = await pg.title();
        } finally {
          await browser.close();
        }

        const classification = await classifyBlock(pageTitle, pageText, url, config.anthropicApiKey);
        s3.stop(pc.dim('Classification complete'));

        console.log('\n' + pc.bold('Block Analysis (Claude)'));
        console.log(`  Type:      ${pc.yellow(classification.blockType)}`);
        console.log(`  Confidence: ${classification.confidence}%`);
        console.log(`  Reasoning: ${pc.dim(classification.reasoning)}`);
        console.log(`  Response:  ${pc.cyan(classification.recommendedResponse)}`);
      }
    }
  } else {
    const applyPatches = mode === 'patched';
    const spinner = p.spinner();
    spinner.start(`Auditing ${applyPatches ? 'with patches' : 'without patches'}...`);
    const result = await auditUrl(url, applyPatches);
    spinner.stop(pc.dim('Audit complete'));

    printSingleResult(result);
  }

  p.outro(pc.green('Audit complete.'));
}

function scoreColor(score: number): string {
  const formatted = `${score}/100`;
  if (score >= 80) return pc.green(formatted);
  if (score >= 50) return pc.yellow(formatted);
  return pc.red(formatted);
}

function printSingleResult(result: AuditResult): void {
  console.log('\n' + pc.bold(pc.cyan('═══ DETECTION AUDIT REPORT ═══')));
  console.log(`  Score: ${scoreColor(result.score)} — ${result.verdict.toUpperCase()}`);
  console.log(`  Block type: ${result.blockType}`);

  console.log('\n' + pc.bold('Signals'));
  for (const signal of result.signals) {
    const icon = signal.suspicious ? pc.red('✗') : pc.green('✓');
    console.log(`  ${icon} ${signal.name.padEnd(28)} ${pc.dim(signal.detail)}`);
  }
}

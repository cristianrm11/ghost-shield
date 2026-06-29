#!/usr/bin/env node
import pc from 'picocolors';
import { setup } from './commands/setup.js';
import { audit } from './commands/audit.js';
import { harden } from './commands/harden.js';
import { profile } from './commands/profile.js';

const [,, command, ...args] = process.argv;

const HELP = `
${pc.bold(pc.cyan('Ghost Shield'))} — Anti-Detection Browser Hardening
${pc.dim('Stealth fingerprinting, human-like input, and block classification for Playwright automation')}

${pc.bold('Usage:')}
  ghost-shield ${pc.cyan('setup')}             Configure API keys and stealth options
  ghost-shield ${pc.cyan('audit')} [url]       Detect automation signals — compare raw vs patched
  ghost-shield ${pc.cyan('harden')} [url]      Navigate with full stealth + persistent profile
  ghost-shield ${pc.cyan('profile')}           Manage browser profiles (list, create, delete)

${pc.bold('What it hardens:')}
  • navigator.webdriver      Hidden (exposes automation in unpatched Playwright)
  • Canvas fingerprint        Per-session noise injection (defeats hash-based tracking)
  • WebGL renderer           Spoofed to common consumer GPU
  • window.chrome            Injected (missing in headless Chrome)
  • Notification permission   Patched from denied → default
  • Mouse movement           Bézier curves with gaussian timing variance
  • Keyboard input           Variable WPM with natural mistake rate
  • Browser profile          Consistent UA, viewport, timezone, session state

${pc.bold('Examples:')}
  ghost-shield setup
  ghost-shield audit https://bot.sannysoft.com
  ghost-shield harden https://linkedin.com/jobs
  ghost-shield profile
`;

async function main() {
  switch (command) {
    case 'setup':
      await setup();
      break;
    case 'audit':
      await audit(args[0]);
      break;
    case 'harden':
      await harden(args[0]);
      break;
    case 'profile':
      await profile();
      break;
    default:
      console.log(HELP);
      if (command && command !== '--help' && command !== '-h') {
        console.error(pc.red(`Unknown command: ${command}`));
        process.exit(1);
      }
  }
}

main().catch((err) => {
  console.error(pc.red('Fatal error:'), (err as Error).message);
  process.exit(1);
});

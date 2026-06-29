import * as p from '@clack/prompts';
import pc from 'picocolors';
import { saveConfig, getDefaults } from '../../shared/config.js';

export async function setup(): Promise<void> {
  p.intro(pc.cyan('Ghost Shield — Setup'));

  const apiKey = await p.text({
    message: 'Anthropic API key (used for block classification)',
    placeholder: 'sk-ant-...',
    validate: (v) => (!v.trim() ? 'Required' : undefined),
  });
  if (p.isCancel(apiKey)) { p.cancel('Setup cancelled'); process.exit(0); }

  const canvasNoise = await p.confirm({ message: 'Enable canvas noise injection?', initialValue: true });
  if (p.isCancel(canvasNoise)) { p.cancel('Setup cancelled'); process.exit(0); }

  const webglSpoof = await p.confirm({ message: 'Enable WebGL renderer spoofing?', initialValue: true });
  if (p.isCancel(webglSpoof)) { p.cancel('Setup cancelled'); process.exit(0); }

  const humanMouse = await p.confirm({ message: 'Enable human-like mouse movement?', initialValue: true });
  if (p.isCancel(humanMouse)) { p.cancel('Setup cancelled'); process.exit(0); }

  const config = getDefaults();
  config.anthropicApiKey = apiKey as string;
  config.stealth.canvasNoise = canvasNoise as boolean;
  config.stealth.webglSpoof = webglSpoof as boolean;
  config.stealth.navigatorPatch = true;
  config.stealth.humanMouse = humanMouse as boolean;
  config.stealth.humanTyping = humanMouse as boolean;

  saveConfig(config);
  p.outro(pc.green('Config saved to ~/.ghost-shield/config.json'));
}

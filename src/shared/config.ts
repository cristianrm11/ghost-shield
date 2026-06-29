import fs from 'fs';
import path from 'path';
import os from 'os';
import type { ShieldConfig } from './types.js';

export const CONFIG_DIR = path.join(os.homedir(), '.ghost-shield');
export const CONFIG_PATH = path.join(CONFIG_DIR, 'config.json');
export const PROFILES_DIR = path.join(CONFIG_DIR, 'profiles');

const DEFAULTS: ShieldConfig = {
  anthropicApiKey: '',
  stealth: {
    canvasNoise: true,
    webglSpoof: true,
    navigatorPatch: true,
    humanMouse: true,
    humanTyping: true,
  },
};

export function loadConfig(): ShieldConfig {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error('No config found. Run: ghost-shield setup');
  }
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) as ShieldConfig;
  } catch {
    throw new Error('Config corrupted. Run: ghost-shield setup');
  }
}

export function saveConfig(config: ShieldConfig): void {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.mkdirSync(PROFILES_DIR, { recursive: true });
  const tmp = `${CONFIG_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2));
  fs.renameSync(tmp, CONFIG_PATH);
}

export function getDefaults(): ShieldConfig {
  return structuredClone(DEFAULTS);
}

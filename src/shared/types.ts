export type BlockType = 'captcha' | 'ip-ban' | 'js-challenge' | 'rate-limit' | 'not-blocked' | 'unknown';
export type BlockResponse = 'retry-later' | 'human-handoff' | 'rotate-proxy' | 'change-fingerprint' | 'clear';

export interface DetectionSignal {
  name: string;
  value: unknown;
  suspicious: boolean;
  detail: string;
}

export interface AuditResult {
  url: string;
  auditedAt: string;
  score: number; // 0-100, higher = more human-like
  signals: DetectionSignal[];
  verdict: 'clean' | 'suspicious' | 'flagged';
  blockType: BlockType;
  recommendedResponse: BlockResponse;
  summary: string;
}

export interface BrowserProfile {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string;
  userAgent: string;
  viewport: { width: number; height: number };
  locale: string;
  timezone: string;
  platform: string;
  cookiesPath: string;
  storageStatePath: string;
}

export interface StealthOptions {
  canvasNoise: boolean;
  webglSpoof: boolean;
  navigatorPatch: boolean;
  humanMouse: boolean;
  humanTyping: boolean;
  profileId?: string;
}

export interface ShieldConfig {
  anthropicApiKey: string;
  defaultProfileId?: string;
  stealth: StealthOptions;
}

export interface Point {
  x: number;
  y: number;
}

export interface TypeOptions {
  wpm?: number; // words per minute, default 60
  mistakeRate?: number; // 0-1, default 0.02
}

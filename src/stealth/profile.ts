import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { PROFILES_DIR } from '../shared/config.js';
import type { BrowserProfile } from '../shared/types.js';

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
];

const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1280, height: 800 },
];

const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
];

function profilePath(id: string): string {
  return path.join(PROFILES_DIR, `${id}.json`);
}

export function createProfile(name: string): BrowserProfile {
  fs.mkdirSync(PROFILES_DIR, { recursive: true });
  const id = crypto.randomBytes(6).toString('hex');
  const profile: BrowserProfile = {
    id,
    name,
    createdAt: new Date().toISOString(),
    lastUsedAt: new Date().toISOString(),
    userAgent: USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)]!,
    viewport: VIEWPORTS[Math.floor(Math.random() * VIEWPORTS.length)]!,
    locale: 'en-US',
    timezone: TIMEZONES[Math.floor(Math.random() * TIMEZONES.length)]!,
    platform: 'Win32',
    cookiesPath: path.join(PROFILES_DIR, `${id}-cookies.json`),
    storageStatePath: path.join(PROFILES_DIR, `${id}-state.json`),
  };
  saveProfile(profile);
  return profile;
}

export function saveProfile(profile: BrowserProfile): void {
  profile.lastUsedAt = new Date().toISOString();
  const tmp = `${profilePath(profile.id)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(profile, null, 2));
  fs.renameSync(tmp, profilePath(profile.id));
}

export function loadProfile(id: string): BrowserProfile {
  const p = profilePath(id);
  if (!fs.existsSync(p)) throw new Error(`Profile not found: ${id}`);
  return JSON.parse(fs.readFileSync(p, 'utf8')) as BrowserProfile;
}

export function listProfiles(): BrowserProfile[] {
  if (!fs.existsSync(PROFILES_DIR)) return [];
  return fs
    .readdirSync(PROFILES_DIR)
    .filter((f) => f.endsWith('.json') && !f.includes('-cookies') && !f.includes('-state'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(PROFILES_DIR, f), 'utf8')) as BrowserProfile)
    .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt));
}

export function deleteProfile(id: string): void {
  const profile = loadProfile(id);
  for (const filePath of [profilePath(id), profile.cookiesPath, profile.storageStatePath]) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
}

export function storageStateExists(profile: BrowserProfile): boolean {
  return fs.existsSync(profile.storageStatePath);
}

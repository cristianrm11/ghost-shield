import type { Page } from 'playwright';
import type { Point, TypeOptions } from '../shared/types.js';

// Gaussian random (Box-Muller transform)
function gaussian(mean: number, std: number): number {
  const u = 1 - Math.random();
  const v = Math.random();
  return mean + std * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// Cubic Bézier interpolation
function cubicBezier(t: number, p0: Point, p1: Point, p2: Point, p3: Point): Point {
  const mt = 1 - t;
  return {
    x: mt ** 3 * p0.x + 3 * mt ** 2 * t * p1.x + 3 * mt * t ** 2 * p2.x + t ** 3 * p3.x,
    y: mt ** 3 * p0.y + 3 * mt ** 2 * t * p1.y + 3 * mt * t ** 2 * p2.y + t ** 3 * p3.y,
  };
}

function randomControlPoint(from: Point, to: Point, variance = 0.3): Point {
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return {
    x: midX + gaussian(0, Math.abs(dx) * variance + 20),
    y: midY + gaussian(0, Math.abs(dy) * variance + 20),
  };
}

/**
 * Move mouse from current position to target using a Bézier curve.
 * Steps and timing vary to simulate human hand movement.
 */
export async function humanMove(page: Page, to: Point): Promise<void> {
  const from = await page.evaluate(() => ({
    x: (window as Window & { __ghostX?: number }).__ghostX ?? Math.floor(Math.random() * 800),
    y: (window as Window & { __ghostY?: number }).__ghostY ?? Math.floor(Math.random() * 600),
  }));

  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = clamp(Math.floor(distance / 5), 10, 60);
  const totalMs = clamp(gaussian(distance * 1.5, distance * 0.3), 80, 800);
  const stepDelay = totalMs / steps;

  const cp1 = randomControlPoint(from, to);
  const cp2 = randomControlPoint(from, to);

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const pt = cubicBezier(t, from, cp1, cp2, to);
    await page.mouse.move(Math.round(pt.x), Math.round(pt.y));
    await delay(stepDelay + gaussian(0, stepDelay * 0.15));
  }

  // Store last position for next call
  await page.evaluate(({ x, y }) => {
    (window as Window & { __ghostX?: number; __ghostY?: number }).__ghostX = x;
    (window as Window & { __ghostX?: number; __ghostY?: number }).__ghostY = y;
  }, to);
}

/**
 * Click a selector with human-like mouse movement and timing.
 */
export async function humanClick(page: Page, selector: string): Promise<void> {
  const el = page.locator(selector).first();
  const box = await el.boundingBox();
  if (!box) throw new Error(`Element not found: ${selector}`);

  // Click slightly off-center (humans don't click exactly in the middle)
  const target: Point = {
    x: box.x + box.width * (0.3 + Math.random() * 0.4),
    y: box.y + box.height * (0.3 + Math.random() * 0.4),
  };

  await humanMove(page, target);
  await delay(gaussian(60, 20));
  await page.mouse.down();
  await delay(gaussian(80, 25));
  await page.mouse.up();
}

/**
 * Type text with variable keystroke timing and optional typos.
 */
export async function humanType(page: Page, selector: string, text: string, opts: TypeOptions = {}): Promise<void> {
  const wpm = opts.wpm ?? 60;
  const mistakeRate = opts.mistakeRate ?? 0.02;
  const meanDelayMs = (60 / (wpm * 5)) * 1000; // avg ms per character

  await humanClick(page, selector);
  await delay(gaussian(200, 50));

  for (const char of text) {
    // Occasional typo: press a nearby key then backspace.
    // Guard: only emit printable ASCII (32-126) to avoid sending control characters
    // (e.g. space-1=0x1F Unit Separator, tab-1=0x08 Backspace) to the browser.
    if (Math.random() < mistakeRate) {
      const delta = Math.random() < 0.5 ? 1 : -1;
      const typoCode = char.charCodeAt(0) + delta;
      if (typoCode >= 32 && typoCode <= 126) {
        await page.keyboard.type(String.fromCharCode(typoCode));
        await delay(gaussian(meanDelayMs * 1.5, meanDelayMs * 0.5));
        await page.keyboard.press('Backspace');
        await delay(gaussian(meanDelayMs, meanDelayMs * 0.3));
      }
    }

    await page.keyboard.type(char);
    const charDelay = clamp(gaussian(meanDelayMs, meanDelayMs * 0.4), 20, meanDelayMs * 3);
    await delay(charDelay);
  }
}

/**
 * Scroll page with smooth, variable-speed easing.
 */
export async function humanScroll(page: Page, deltaY: number): Promise<void> {
  const steps = clamp(Math.floor(Math.abs(deltaY) / 40), 3, 20);
  const perStep = deltaY / steps;

  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, perStep + gaussian(0, Math.abs(perStep) * 0.1));
    await delay(gaussian(40, 15));
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, Math.max(0, Math.round(ms))));
}

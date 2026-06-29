import type { Page } from 'playwright';

// Canvas noise: add imperceptible per-session pixel variation to defeat fingerprinting
const CANVAS_NOISE_SCRIPT = `
(function() {
  // delta is 1-5: always a positive integer, always non-zero, consistent per session
  const delta = Math.floor(Math.random() * 5) + 1;
  const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
  const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;

  HTMLCanvasElement.prototype.toDataURL = function(...args) {
    if (this.width === 0 || this.height === 0) return origToDataURL.apply(this, args);
    // Clone to offscreen canvas so the original canvas is never mutated
    const offscreen = document.createElement('canvas');
    offscreen.width = this.width;
    offscreen.height = this.height;
    const ctx = offscreen.getContext('2d');
    if (ctx) {
      ctx.drawImage(this, 0, 0);
      const imgData = ctx.getImageData(0, 0, offscreen.width, offscreen.height);
      for (let i = 0; i < imgData.data.length; i += 4) {
        imgData.data[i] = Math.min(255, imgData.data[i] + delta);
      }
      ctx.putImageData(imgData, 0, 0);
      return origToDataURL.apply(offscreen, args);
    }
    return origToDataURL.apply(this, args);
  };

  CanvasRenderingContext2D.prototype.getImageData = function(x, y, sw, sh) {
    const data = origGetImageData.call(this, x, y, sw, sh);
    for (let i = 0; i < data.data.length; i += 4) {
      data.data[i] = Math.min(255, data.data[i] + delta);
    }
    return data;
  };
})();
`;

// WebGL: spoof GPU renderer/vendor to a common consumer card
const WEBGL_SPOOF_SCRIPT = `
(function() {
  const getParam = WebGLRenderingContext.prototype.getParameter;
  const getParam2 = WebGL2RenderingContext?.prototype?.getParameter;
  const spoof = (orig) => function(param) {
    // UNMASKED_RENDERER_WEBGL
    if (param === 37446) return 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)';
    // UNMASKED_VENDOR_WEBGL
    if (param === 37445) return 'Google Inc. (Intel)';
    return orig.call(this, param);
  };
  WebGLRenderingContext.prototype.getParameter = spoof(getParam);
  if (getParam2) WebGL2RenderingContext.prototype.getParameter = spoof(getParam2);
})();
`;

// Navigator patches: hide headless/automation signals
const NAVIGATOR_PATCH_SCRIPT = `
(function() {
  // Remove webdriver flag
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined });

  // Fake plugin list (headless has 0)
  if (navigator.plugins.length === 0) {
    Object.defineProperty(navigator, 'plugins', {
      get: () => {
        const arr = [{ name: 'Chrome PDF Plugin', filename: 'internal-pdf-viewer' }];
        arr.__proto__ = PluginArray.prototype;
        return arr;
      }
    });
  }

  // Fake chrome runtime (headless lacks window.chrome)
  if (!window.chrome) {
    Object.defineProperty(window, 'chrome', {
      get: () => ({
        runtime: {},
        loadTimes: () => ({}),
        csi: () => ({}),
        app: {},
      }),
    });
  }

  // Notifications: headless returns 'denied' on both static property and Permissions API.
  // Must patch the static Notification.permission property directly — Permissions.query
  // is a separate API and does not affect the property the audit reads.
  try {
    Object.defineProperty(Notification, 'permission', { get: () => 'default' });
  } catch (_) {}
  const origQuery = Permissions.prototype.query;
  Permissions.prototype.query = function(params) {
    if (params?.name === 'notifications') {
      return Promise.resolve({ state: 'default', onchange: null });
    }
    return origQuery.call(this, params);
  };

  // navigator.platform: patch to match the Windows UA string
  Object.defineProperty(navigator, 'platform', { get: () => 'Win32' });
})();
`;

export interface FingerprintOptions {
  canvasNoise?: boolean;
  webglSpoof?: boolean;
  navigatorPatch?: boolean;
}

export async function applyFingerprint(page: Page, opts: FingerprintOptions = {}): Promise<void> {
  const scripts: string[] = [];
  if (opts.canvasNoise !== false) scripts.push(CANVAS_NOISE_SCRIPT);
  if (opts.webglSpoof !== false) scripts.push(WEBGL_SPOOF_SCRIPT);
  if (opts.navigatorPatch !== false) scripts.push(NAVIGATOR_PATCH_SCRIPT);

  for (const script of scripts) {
    await page.addInitScript(script);
  }
}

export function stealthLaunchArgs(): string[] {
  return [
    '--disable-blink-features=AutomationControlled',
    '--disable-features=IsolateOrigins,site-per-process',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-accelerated-2d-canvas',
    // --disable-gpu removed: forces SwANGLE software rendering, which contradicts the
    // hardware GPU renderer string injected by WEBGL_SPOOF_SCRIPT and is itself a
    // well-known headless detection signal.
  ];
}

// Minimal args for an unpatched baseline run — no stealth flags that would
// inflate the "raw" score in compare mode.
export function rawLaunchArgs(): string[] {
  return [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
  ];
}

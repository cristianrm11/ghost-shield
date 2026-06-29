# Ghost Shield

> Anti-detection browser hardening — stealth fingerprinting, human-like input, and Claude-powered block classification for Playwright automation.

Part of the **Ghost Suite** — a portfolio of browser automation tools targeting the software engineering job market.

---

## The problem

Unpatched headless Playwright fails basic bot detection checks. In production automation:

- `navigator.webdriver` is `true` — flagged by every serious bot detector
- `navigator.plugins` is empty — real browsers have plugins
- `window.chrome` is missing — headless Chrome doesn't inject it
- Canvas/WebGL fingerprints are deterministic — trivially clustered
- Mouse movement is pixel-perfect and instant — no human moves like that
- No session persistence — each run looks like a new visitor

Ghost Shield fixes all of these before the first network request.

---

## Architecture

```
CLI Commands
────────────────────────────────────────────────
ghost-shield audit  [url]    Detection signal scanner
ghost-shield harden [url]    Full stealth navigation
ghost-shield profile         Persistent identity management
ghost-shield setup           Configure API keys + stealth options

Stealth Layer                     Detection Layer
─────────────────────────         ────────────────────────────
fingerprint.ts                    audit.ts
  ├─ canvas noise injection          ├─ 8 bot-detection signals
  ├─ WebGL renderer spoof            ├─ score 0-100
  └─ navigator patches               └─ before/after comparison

input.ts                          classifier.ts (Claude Haiku)
  ├─ Bézier mouse curves             ├─ captcha
  ├─ gaussian typing cadence         ├─ ip-ban
  └─ natural scroll easing           ├─ js-challenge
                                     ├─ rate-limit
profile.ts                           └─ recommendedResponse
  ├─ randomized UA / viewport
  ├─ timezone + locale
  └─ storageState persistence
```

---

## Commands

### `ghost-shield audit`

Runs a detection audit comparing raw Playwright vs patched behavior.

```
◆ Ghost Shield — Detection Audit
│
◆ URL to audit
│  https://bot.sannysoft.com
│
◆ Audit mode
│  ● Compare: run without patches, then with

Signal Comparison
Signal                         Raw                  Patched
──────────────────────────────────────────────────────────────────────
navigator.webdriver            ✗ suspicious         ✓ clean
navigator.plugins.length       ✗ suspicious         ✓ clean
window.chrome                  ✗ suspicious         ✓ clean
Notification.permission        ✗ suspicious         ✓ clean
User-Agent headless            ✓ clean              ✓ clean
Viewport vs Screen             ✓ clean              ✓ clean

Score
  Without patches: 37/100 (flagged)
  With patches:    93/100 (clean)
  Improvement:     +56 points
```

### `ghost-shield harden`

Navigates to a URL with all stealth patches applied and persistent profile loaded.

```
◆ Ghost Shield — Hardened Navigation
│
◆ URL: https://linkedin.com/jobs
◆ Profile: work-account (last used 6/29/2026)
◆ Open visible browser window? No
│
◇ Launching hardened browser (profile: work-account)...
◇ Navigating to https://linkedin.com/jobs...
◇ Browser ready — stealth patches applied
│  Page title: Jobs | LinkedIn
◇ No block detected — page loaded cleanly
◇ Session complete. Profile "work-account" state saved.
```

### `ghost-shield profile`

Manages persistent browser identities.

```
◆ Ghost Shield — Profile Manager
│
◆ What would you like to do?
│  ○ List profiles
│
Browser Profiles
────────────────────────────────────────────────────────────
  work-account (3fa8c1)
    UA:        Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit...
    Viewport:  1920×1080
    Timezone:  America/New_York
    Last used: 6/29/2026, 10:45:00 AM
```

---

## What gets patched

| Signal | Problem | Fix |
|--------|---------|-----|
| `navigator.webdriver` | `true` in headless | Removed via `addInitScript` |
| `navigator.plugins` | Empty array | Fake plugin list injected |
| `window.chrome` | Undefined | Chrome runtime object injected |
| Notification permission | `denied` | Patched to `default` |
| Canvas fingerprint | Deterministic | Per-session pixel noise added |
| WebGL renderer | Reveals virtual GPU | Spoofed to Intel UHD 620 |
| Mouse movement | Instant, straight lines | Cubic Bézier with gaussian timing |
| Keyboard input | Uniform timing | Variable WPM + occasional typos |
| Browser session | Stateless | StorageState persisted per profile |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Browser automation | Playwright (Chromium) |
| AI classification | Claude Haiku |
| Language | TypeScript (ESM, strict) |
| CLI | @clack/prompts + picocolors |
| Storage | JSON file store, atomic writes |

---

## Setup

```bash
git clone https://github.com/cristianrm11/ghost-shield
cd ghost-shield
npm install

# Interactive config
npm run setup

# Run detection audit on any URL
npm run audit -- https://bot.sannysoft.com

# Navigate with full stealth
npm run harden -- https://example.com
```

**Requires:** Node.js 18+, Anthropic API key (for block classification).

---

## Use cases

- **QA pipelines** — verify your own anti-bot hardening is working
- **Automation resilience** — maintain bot score above detection thresholds
- **Regression testing** — catch when Playwright updates change fingerprint signals
- **Research** — understand what bot detectors actually check

---

## License

MIT

# Changelog

## v1.3.1

- **Fix disappearing SVG icons on already-dark sites (e.g. Google Drive)**: Stopped promoting 0-specificity HTML presentation attributes (`fill`, `stroke`, `color`) to `!important` in `darkSite` mode, preventing dark-mode CSS icon colors from being overwritten back to black.

## v1.3.0

### Highlights
- **Drag-to-move elements with magnetic edge snapping**: Added `Move` (`Di chuyển`) inside Pick element (`Alt+Shift+W`). Drag any floating button, HUD, or widget with live `translate` preview, 8px magnetic snapping + cyan alignment guides to screen edges and nearby elements (hold `Alt` to bypass), and 1px/10px arrow-key nudging. Can be stacked with `Darken`/`Invert` and removed with one click.
- **Independent Scrollbar control (`Native / Dark / Thin / Hide`)**: Decoupled scrollbar styling from OLED mode with per-site or global scope and instant Chromium hot-reload without refreshing the page.
- **Cleaner 2-tab UI (`Theme` | `Tools`)**: Split the main panel into full-width `Theme` (Page engine, Theme, Scrollbar, Tone, Media) and `Tools` (3 dedicated tool cards with shortcuts & usage guides, Lights off darkness slider, and Saved rules).

## v1.2.1

- **Top-level per-site mode selector**: Moved `Auto / Full / Deepen / Invert` directly below the site scope bar on the main panel for instant 1-click switching on half-dark sites and canvas apps, keeping `Settings (⚙)` focused strictly on global preferences (`Language`, `Auto-enable`, `Schedule`, `Backup`).

## v1.2.0

### Highlights
- **Dedicated Settings view (`⚙`)**: Moved per-site mode (`Auto / Full / Deepen / Invert`), `Auto-enable on all sites`, `Schedule`, and JSON `Export / Import` backup into a clean in-panel Settings screen (available in both toolbar popup and floating panel), keeping the main view compact and uncluttered.
- **Live language switcher (`Auto / English / Tiếng Việt`)**: Instantly switches UI language across the popup, floating panel, element picker, and cover boxes without restarting the browser.
- **Bug fixes**:
  - Fixed toolbar ON/OFF icon not switching due to relative icon paths in the background service worker, and kept icon state synced across tab reloads and switches.
  - Fixed phantom box border on video player Play buttons (such as JW Player) caused by the slider-track CSS selector matching controlbars containing volume sliders.
  - Fixed inline CSS variable `url(...)` background images (such as GitHub's Copilot banner) disappearing on page reload when external stylesheets loaded after inline styles.

## v1.1.2

- **New original OLED care icons**: Replaced all legacy placeholder icons with custom true-black OLED Eclipse icons for ON and OFF toolbar states.
- **Fix missing background images in inline CSS variables**: Resolved async `url(...)` values inside inline `--*` CSS custom properties (such as GitHub's Copilot banner dot pattern) instead of dropping them.
- **Fix phantom borders on dark-site buttons & video players**: Skipped injecting default light-mode `button`/`input` border & background overrides on already-dark sites (`darkSite` mode).

## v1.1.1

- **Preserve chromatic dark glows on already-dark sites**: Refined `darkSite` background detection to separate neutral greys (`chroma < 0.04`) and cool slate/navy bases (`hue 190°–250°`, `chroma < 0.12`) from chromatic dark accents (green, purple, crimson, amber), keeping colored dark effects such as GitHub's green Copilot banner glow intact while still snapping dark grey/slate backgrounds to `#000000`.

## v1.1.0

### Highlights
- **Per-site treatment modes (`Auto` / `Full` / `Deepen` / `Invert`)**: Override automatic light/dark detection per site, force gentle black-deepening only, or switch `<canvas>` apps (Google Docs, Excalidraw, PDFs) to fast invert mode.
- **True-black deepening for slate & navy dark sites**: Switched already-dark background detection from HSL saturation to RGB chroma so GitHub (`#0d1117`), X (`#15202b`), Steam (`#1b2838`), Tailwind (`#0f172a`), ChatGPT (`#212121`), Discord (`#1e1f22`), and Facebook (`#242526`) snap cleanly to `#000000` while preserving card elevation and brand accents.
- **Clean OLED borders**: Fixed black borders (`#000000`) inverting into bright grey/brown wireframe boxes on buttons and video players; softened light-page borders to subtle pure-neutral hairlines on `#000000`.
- **Product photo & pale-tint fixes**: Automatically resets `mix-blend-mode: multiply/darken` on darkened light pages so e-commerce product images stay visible, and keeps pale pastel tints from becoming loud saturated dark blocks.
- **Schedule automation**: Activate OLED care only during chosen hours (supports midnight wrap, e.g. `20:00 → 07:00`) using `chrome.alarms`.
- **Export / Import settings**: Backup and restore all settings, per-site rules, and cover boxes as JSON directly from the panel.
- **Safety & reliability**:
  - Excluded CAPTCHA / verification iframes (Cloudflare Turnstile, hCaptcha, reCAPTCHA, Arkose, PerimeterX, GeeTest, AWS WAF, etc.).
  - Protected `figma.com` native colors by default (can still be enabled per site).
  - Improved late dark-theme hydration detection and anti-white-flash on Light-mode OSes.
  - Bounded color & image caches to prevent memory growth in long-lived tabs.

## v1.0.0

- Initial standalone OLED care release for Chromium (MV3) and Firefox (MV3) with Dynamic Theme Engine, 4-channel OLED tone tuning, Lights off cinema, Pick element + `#000` / EyeDropper probe, Logo cover boxes, and Floating panel.

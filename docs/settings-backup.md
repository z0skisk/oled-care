# Settings, Schedule & Backup

Click the **`⚙`** button in the top-right header of the popup or floating panel to open **Settings**.

## Language (`Auto` / `English` / `Tiếng Việt`)

- Switches the entire UI (popup, floating panel, element picker, and cover box controls) immediately without reloading the browser.
- **`Auto`** follows your browser's UI language.

## Auto-enable on all sites

- **On** *(default)*: OLED care activates automatically on every website unless you disable a site manually.
- **Off**: Opt-in mode where OLED care only runs on sites you explicitly enable.
- **Design tool protection**: `figma.com` is off by default even when Auto-enable is on so design canvases keep exact native colors (you can still enable it manually per site).
- **CAPTCHA protection**: Verification iframes (Cloudflare Turnstile, hCaptcha, reCAPTCHA, Arkose, etc.) are excluded automatically so human checks never break.

## Schedule

- Turn on **Schedule** and set a start and end time (supports overnight ranges such as `20:00 → 07:00`).
- Uses `chrome.alarms` to wake the background worker only at the exact start and end times, with zero background polling.

## Backup (`Export` / `Import`)

- **Export**: Downloads `oled-care-backup.json` containing all global settings, per-site modes/themes, tone levels, element rules, and cover boxes.
- **Import**: Paste your backup JSON (or pick a `.json` file from the floating panel) and click **Apply** to restore everything cleanly. Only recognized `oledcare:settings` and `oled:*` keys are accepted; invalid JSON is rejected safely.

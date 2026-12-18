# OLED care

A lightweight Manifest V3 browser extension for true-black (`#000000`) OLED dark mode, tone tuning, and burn-in protection on Chromium browsers (Brave, Chrome, Edge) and Firefox.

## Why this repo

Dark Reader's Dynamic Theme Engine is great at turning light pages dark, but its full extension carries many features and UI layers unnecessary for OLED displays, and leaves dark greys (`#181a1b`–`#666666`) and translucent overlays lit on OLED panels.

**OLED care** extracts only the Dynamic Theme Engine and site-fix configs into a minimal, standalone, zero-runtime-dependency extension focused on OLED screens:

- **OLED Dark ↔ Default Dark**: Pure `#000000` background + dark scrollbar + forcing OLED tone even on already-dark sites, or keep native dark themes.
- **Background & Text color pickers**: Live per-site or global background/text colors.
- **OLED tone sliders**: `Greys → black` (crushes dark/mid greys and translucent dark overlays to `#000000`), `Bright colors` dimming, and `Image brightness` (plus optional `Dim videos too`).
- **Screen care tools**:
  - **Lights off** (`Alt+Shift+Q`): dims everything around the active video.
  - **Pick element** (`Alt+Shift+W`): darken, invert, or hide bright UI elements, plus live `#000000` / text color probe and `EyeDropper` pixel sampler.
  - **Cover box** (`Alt+Shift+E`): place draggable black boxes over static logos/HUDs (remembers normal and fullscreen positions).
  - **Floating panel** (`Alt+Shift+R` or `Alt+click`): in-page control panel matching the popup.
- **Clean per-site & global disable**: Turning a site or extension off removes all injected styles and listeners completely.

## Shortcuts

| Shortcut | Action |
|---|---|
| `Alt+Shift+D` | Toggle extension globally |
| `Alt+Shift+A` | Toggle current site |
| `Alt+Shift+R` / `Alt+click` | Toggle floating panel |
| `Alt+Shift+Q` | Turn lights off around video |
| `Alt+Shift+W` | Pick element / color inspector |
| `Alt+Shift+E` | Add logo cover box |

## Install

### From Releases
1. Download `oled-care-v1.0.0-chrome.zip` (Brave / Chrome / Edge) or `oled-care-v1.0.0-firefox.zip` (Firefox) from the [Releases](https://github.com/z0skisk/oled-care/releases) page and extract it.
2. **Chromium (Brave / Chrome / Edge ≥ 119)**: open `brave://extensions` or `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the extracted folder.
3. **Firefox (≥ 128)**: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `manifest.json`.

### Build from source
```bash
npm install
npm run build
```
Outputs are written to `dist/chrome/` and `dist/firefox/`.

## Credits & Upstream Source

- Dynamic Theme Engine (`src/engine/`) and site configuration files (`assets/config/dark-sites.config`, `dynamic-theme-fixes.config`, `detector-hints.config`) are adapted from [Dark Reader](https://github.com/darkreader/darkreader) (MIT License).
- Run `npm run sync-configs` to refresh the three `.config` files from upstream Dark Reader.

## License

MIT — see [LICENSE](LICENSE).

# OLED care

A lightweight Manifest V3 browser extension for true-black (`#000000`) OLED dark mode, burn-in protection, and quick page layout tools on Chromium browsers (Brave, Chrome, Edge) and Firefox.

Write-up: [Why I Built OLED care](https://zoskisk.com/blogs/en/building-oled-care) ([Tiếng Việt](https://zoskisk.com/blogs/vi/building-oled-care)) | [Project showcase](https://zoskisk.com/projects#oled-care)

## Why this repo

Dark Reader's Dynamic Theme Engine is great at turning light pages dark, but its full extension carries extra UI layers unnecessary for OLED displays, leaves dark greys (`#181a1b`–`#666666`) lit on OLED panels, and inverts black borders into bright grey frames.

**OLED care** extracts only the Dynamic Theme Engine and site-fix configs into a minimal, standalone, zero-runtime-dependency extension (~360 KB) built specifically for OLED screens.

## Screenshots

### YouTube (already-dark site deepened to `#000000`)

**Before**
![YouTube before](docs/screenshots/youtube-before.jpg)

**After**
![YouTube after](docs/screenshots/youtube-after.jpg)

### Reddit (already-dark site deepened to `#000000`)

**Before**
![Reddit before](docs/screenshots/reddit-before.jpg)

**After**
![Reddit after](docs/screenshots/reddit-after.jpg)

### Tinhte (light site converted to `#000000`)

**Before**
![Tinhte before](docs/screenshots/tinhte-before.jpg)

**After**
![Tinhte after](docs/screenshots/tinhte-after.jpg)

### Wikipedia (light vs OLED care vs `Greys → black` 20%)

**Before**
![Wikipedia before](docs/screenshots/wikipedia-before.jpg)

**After (OLED care)**
![Wikipedia after](docs/screenshots/wikipedia-after.jpg)

**After (`Greys → black` 20%)**
![Wikipedia after with Greys to black 20%](docs/screenshots/wikipedia-after-grey20.jpg)

## Core Features

- **True-black OLED engine**: Converts light pages to pure `#000000` with subtle neutral borders (`#000000` borders stay black, so there are no phantom wireframe boxes around buttons or video players), protects e-commerce photos using `mix-blend-mode: multiply/darken`, and resolves async `url(...)` background images inside inline CSS variables.
- **Smart already-dark site deepening**: Uses hue-aware RGB chroma so dark grey, slate, and navy themes (ChatGPT `#212121`, Discord `#1e1f22`, Facebook `#242526`, GitHub `#0d1117`, X `#15202b`, Steam `#1b2838`, Tailwind `#0f172a`) snap cleanly to `#000000` while preserving card elevation, brand accents, and colored dark glows.
- **Per-site Page Engine (`Auto` / `Full` / `Deepen` / `Invert`)**: 1-click override for half-dark sites, already-dark sites, or `<canvas>` apps like Google Docs, Excalidraw, and PDFs ([details](docs/page-modes.md)).
- **4-channel OLED tone sliders & independent Scrollbar**: `Greys → black`, `Bright colors`, `Text brightness`, `Image brightness` (+ `Dim videos too`), plus instant hot-reloading **Scrollbar** modes (`Native` / `Dark` / `Thin` / `Hide`) ([details](docs/oled-tone.md)).
- **Clean 2-tab UI (`Theme` | `Tools`) & dedicated Settings (`⚙`)**: Full-width tab switcher separating color/theme tuning from screen-care tools, with live **English / Tiếng Việt** switching and global/per-site scopes.
- **Anti-flash & safety**: Prevents white flashes on reload (even on Light-mode OS), skips CAPTCHA/verification iframes, leaves `figma.com` color-accurate by default (opt-in supported), and cleanly removes all injected styles and listeners when disabled.

## Additional Features

- **Lights off** (`Alt+Shift+Q`): Cinema mode that dims everything around the active video player with adjustable darkness.
- **Pick / Move element** (`Alt+Shift+W`): Darken, invert, hide, or **drag-to-move** any element with 8px magnetic snapping to screen edges and nearby borders (plus cyan guides, arrow-key nudging, live `#000000` / text probe, and screen pixel sampler).
- **Cover box** (`Alt+Shift+E`): Place draggable pure-black boxes over static logos or HUDs (remembers normal and fullscreen positions separately).
- **Floating panel** (`Alt+Shift+R` or `Alt+click`): In-page control panel matching the toolbar popup.
- **Schedule & JSON Backup**: Overnight time window automation (`chrome.alarms`, zero polling) and one-click JSON export/import.

## Guides & Documentation

- [Page Engine Modes & Dark Styles](docs/page-modes.md): why `Auto / Full / Deepen / Invert` exist and when to use each.
- [OLED Tone Tuning & Scrollbar Control](docs/oled-tone.md): how the 4 tone channels and `Native / Dark / Thin / Hide` scrollbars work.
- [Burn-in Protection & Page Layout Tools](docs/burn-in-tools.md): how to use Lights off, Pick / Move element (with magnetic snap), Cover box, and Floating panel.
- [Settings, Schedule & Backup](docs/settings-backup.md): Language switcher, Auto-enable, Schedule, and JSON Export/Import.

## Shortcuts

| Shortcut | Action |
|---|---|
| `Alt+Shift+D` | Toggle extension globally |
| `Alt+Shift+A` | Toggle current site |
| `Alt+Shift+R` / `Alt+click` | Toggle floating panel |
| `Alt+Shift+Q` | Turn lights off around video |
| `Alt+Shift+W` | Pick / move element & color inspector |
| `Alt+Shift+E` | Add logo cover box |

## Install

### From Releases
1. Download the latest `oled-care-v*-chrome.zip` (Brave / Chrome / Edge) or `oled-care-v*-firefox.zip` (Firefox) from the [Releases](https://github.com/z0skisk/oled-care/releases) page and extract it.
2. **Chromium (Brave / Chrome / Edge ≥ 119)**: open `brave://extensions` or `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the extracted folder.
3. **Firefox (≥ 128)**: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `manifest.json`.

### Build from source
```bash
npm install
npm run build      # builds dist/chrome and dist/firefox
npm run package    # builds and creates release zips in dist/
```

## Performance

OLED care uses a CSS dynamic stylesheet engine with bounded color/image caches and static CSS injection for element rules (`translate` on the GPU compositor) instead of per-element DOM recoloring loops.

Measured in isolated headless Brave profiles (Windows 11, 3 sequential runs each, medians shown; confirmed `rgb(0, 0, 0)` root background):

| Workload | Plain Brave | OLED care v1.3.0 | Per-element DOM recolor |
|---|---:|---:|---:|
| Simple article page (1.5s idle task time) | 28 ms | **28 ms** | 28 ms |
| 2,000-row live feed (page load) | 426 ms | **555 ms** | 678 ms |
| 2,000-row live feed (3s class churn + scroll) | 1,830 ms | **1,941 ms** (+6%) | 2,999 ms (+64%) |
| 2,000-row live feed (worst frame gap) | 7 ms | **7 ms** | 14 ms |
| 2,000-row live feed (renderer JS heap) | 7.69 MB | **8.56 MB** | 24.90 MB |

*(Synthetic local fixtures; real-world results vary by site and hardware.)*

## Credits & Upstream Source

- Dynamic Theme Engine (`src/engine/`) and site configuration files (`assets/config/dark-sites.config`, `dynamic-theme-fixes.config`, `detector-hints.config`) are adapted from [Dark Reader](https://github.com/darkreader/darkreader) (MIT License).
- Run `npm run sync-configs` to refresh the three `.config` files from upstream Dark Reader.

## Privacy & License

- **Privacy**: 100% local processing, zero analytics or data collection ([PRIVACY.md](PRIVACY.md)).
- **License**: MIT ([LICENSE](LICENSE)).

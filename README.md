# OLED care

A lightweight Manifest V3 browser extension for true-black (`#000000`) OLED dark mode, tone tuning, and screen burn-in protection on Chromium browsers (Brave, Chrome, Edge) and Firefox.

## Why this repo

Dark Reader's Dynamic Theme Engine is great at turning light pages dark, but its full extension carries extra UI layers unnecessary for OLED displays, leaves dark greys (`#181a1b`–`#666666`) lit on OLED panels, and inverts black borders into bright grey frames.

**OLED care** extracts only the Dynamic Theme Engine and site-fix configs into a minimal, standalone, zero-runtime-dependency extension built specifically for OLED displays.

## Core Features

- **True-black OLED engine**: Converts light pages to pure `#000000` with subtle neutral borders (`#000000` borders stay black — no phantom wireframe boxes around buttons or players) and protects product photos using `mix-blend-mode: multiply/darken`.
- **Smart already-dark site deepening**: Uses RGB chroma instead of HSL saturation so dark grey, slate, and navy themes (ChatGPT `#212121`, Discord `#1e1f22`, Facebook `#242526`, GitHub `#0d1117`, X `#15202b`, Steam `#1b2838`, Tailwind `#0f172a`) snap cleanly to `#000000` while preserving card elevation, brand accents, and translucent hover states.
- **Per-site mode (`Auto` / `Full` / `Deepen` / `Invert`)**:
  - `Auto`: Full recolor on light sites; gentle black-deepening on already-dark sites (including late-hydrating dark themes).
  - `Full`: Force full dynamic recolor.
  - `Deepen`: Only deepen dark greys to `#000000`, leaving original dark text and accents untouched.
  - `Invert`: Fast CSS invert mode for `<canvas>` apps (Google Docs, Excalidraw, PDFs) without double-inverting images or video.
- **4-channel OLED tone sliders**:
  - `Greys → black`: Crushes dark/mid greys and translucent dark overlays to `#000000`.
  - `Bright colors`: Dims overly bright non-text surfaces and icons.
  - `Text brightness`: Softens bright white text on `#000000`.
  - `Image brightness` + optional `Dim videos too`.
- **Per-site & global customization**: `OLED` vs `Default` mode, live Background & Text color pickers, `Brightness` & `Contrast`, and instant per-item or per-site reset.
- **Anti-flash & clean disable**: Prevents white flashes on reload (even on Light-mode OS), skips CAPTCHA/verification iframes, leaves `figma.com` color-accurate by default (opt-in supported), and removes all injected styles/listeners when turned off.

## Additional Features

- **Lights off** (`Alt+Shift+Q`): Cinema mode that dims everything around the active video player with adjustable darkness.
- **Pick element** (`Alt+Shift+W`): Click any bright UI element to darken, invert, or hide it per site, with live `#000000` / text color probe and `EyeDropper` screen pixel sampler.
- **Cover box** (`Alt+Shift+E`): Place draggable black boxes over static logos or stream HUDs (remembers separate normal and fullscreen positions).
- **Floating panel** (`Alt+Shift+R` or `Alt+click`): In-page control panel matching the toolbar popup.
- **Schedule**: Automatically activate OLED care only during chosen hours (supports overnight windows such as `20:00 → 07:00` via `chrome.alarms`, zero background polling).
- **Settings backup**: Export and import all settings, per-site rules, and cover boxes as JSON.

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
| Simple article page — 1.5s idle task time | 28 ms | **28 ms** | 28 ms |
| 2,000-row live feed — page load | 426 ms | **555 ms** | 678 ms |
| 2,000-row live feed — 3s class churn + scroll | 1,830 ms | **1,941 ms** (+6%) | 2,999 ms (+64%) |
| 2,000-row live feed — worst frame gap | 7 ms | **7 ms** | 14 ms |
| 2,000-row live feed — renderer JS heap | 7.69 MB | **8.56 MB** | 24.90 MB |

*(Synthetic local fixtures; real-world results vary by site and hardware.)*

## Credits & Upstream Source

- Dynamic Theme Engine (`src/engine/`) and site configuration files (`assets/config/dark-sites.config`, `dynamic-theme-fixes.config`, `detector-hints.config`) are adapted from [Dark Reader](https://github.com/darkreader/darkreader) (MIT License).
- Run `npm run sync-configs` to refresh the three `.config` files from upstream Dark Reader.

## Privacy & License

- **Privacy**: 100% local processing, zero analytics or data collection — see [PRIVACY.md](PRIVACY.md).
- **License**: MIT — see [LICENSE](LICENSE).

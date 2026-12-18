# OLED Tone Tuning & Scrollbar Control

## Why this exists

Even after switching a website to dark mode, three things still wear out OLED subpixels and cause eye strain in a dark room:
- Dark grey cards, overlays, and translucent surfaces (`#1e1e1e`–`#404040`) keep OLED pixels dimly lit instead of turned off.
- Pure `#ffffff` text and bright UI icons create harsh halation on `#000000`.
- Bright or static browser scrollbars sit on the right edge of the screen for hours.

OLED care separates these into independent real-time sliders and a dedicated scrollbar control, without touching photos or videos unless you ask.

## 4-Channel Tone Sliders

Found in the **Theme** tab (supports both **All sites** and **This site** scope):

1. **`Greys → black`**: Crushes dark/mid greys and faint translucent dark overlays directly to `#000000`. Raise this (e.g. `30%–60%`) if a site still shows dark grey cards you want completely off. Images and videos are untouched.
2. **`Bright colors`**: Compresses overly bright non-text colors (light badges, pastel surfaces, bright icons) downward without crushing dark areas.
3. **`Text brightness`**: Softens pure white text on `#000000` (e.g. `80%–90%`) to reduce glare and subpixel wear.
4. **`Image brightness`** + **`Dim videos too`**: Optionally dims bright photos and (when enabled) playing videos late at night.

## Independent Scrollbar Control

Found in the **Theme** tab, hot-reloads immediately without refreshing the page:

- **`Native`**: Keeps the site's or browser's default scrollbar.
- **`Dark`** *(default)*: Pure-black `#000000` track with a subtle `#2c2c2c` thumb.
- **`Thin`**: Dark OLED colors plus `scrollbar-width: thin`.
- **`Hide`**: Completely hides scrollbars (`scrollbar-width: none` + `::-webkit-scrollbar`) while keeping mouse/trackpad/keyboard scrolling working normally. Best option for burn-in prevention.

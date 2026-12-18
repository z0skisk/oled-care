# Page Engine Modes & Dark Styles

## Why this exists

Websites fall into four different buckets:
1. **Light sites** (Wikipedia, news, forums) that need full color inversion to true black.
2. **Clean dark sites** (GitHub, Discord, YouTube, ChatGPT) that already have a dark theme. Only their dark grey/slate backgrounds need to snap to `#000000`, while brand accents and colored glows should stay untouched.
3. **Half-dark sites** that declare dark mode (`data-theme="dark"`) but leave white alerts, pagination bars, or dropdowns with black text.
4. **Canvas apps** (Google Docs, Excalidraw, PDF viewers) that paint pixels on `<canvas>` instead of CSS.

A single dark-mode algorithm cannot handle all four perfectly, so OLED care lets you pick the right mode per site with one click.

## Page Engine (`Auto` / `Full` / `Deepen` / `Invert`)

Located at the top of the **Theme** tab (applies to the current site):

- **`Auto`** *(default)*: Applies full recoloring on light pages. On already-dark pages (detected via `dark-sites.config`, root theme attributes, or runtime sampling), automatically switches to gentle black-deepening so card elevation, brand colors, and dark colored glows stay intact.
- **`Full`**: Forces full dynamic recoloring even if the site declares itself dark. Use this on **half-dark sites** where leftover white boxes with black text appear.
- **`Deepen`**: Only snaps dark grey/slate backgrounds (`#0f0f0f`–`#262626`) to `#000000` and deepens elevated dark cards while keeping all original text, borders, and colors untouched. Use this if a dark site was misdetected as light.
- **`Invert`**: Fast CSS `invert(1) hue-rotate(180deg)` mode that leaves `<img>`, `<video>`, and SVG images un-inverted. Use this for `<canvas>` apps like Google Docs or Excalidraw.

## Mode (`OLED` vs `Default`)

Inside the **Theme** section (configurable globally or per site):

- **`OLED`** *(default)*: Uses `#000000` pure black background, keeps black borders black (no phantom grey frames around buttons or video players), softens light borders to subtle neutral hairlines, and deepens already-dark sites.
- **`Default`**: Uses classic dark grey (`#181a1b`) and skips already-dark sites unless you force-enable them.

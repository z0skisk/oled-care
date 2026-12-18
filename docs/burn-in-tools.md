# Burn-in Protection & Page Layout Tools

## Why this exists

OLED monitors can develop uneven pixel wear when static bright elements (channel logos, stream HUDs, floating chat buttons, or bright sidebars around a video) stay in the same spot for hours. These tools let you dim, cover, hide, or shift elements on any site in seconds, saved per domain as lightweight static CSS.

Open the **Tools** tab in the popup (or use the keyboard shortcuts directly on any page).

## 1. Lights off (`Alt+Shift+Q`)

- **What it does**: Finds the main playing `<video>` on the page and places a pure-black mask around it while keeping the video fully bright and interactive.
- **How to use**: Press `Alt+Shift+Q` (or click **Lights off** in the **Tools** tab). Adjust **Darkness around video** (`50%–100%`) to control how dark the surrounding page becomes. Press `Alt+Shift+Q` or `Esc` to exit.

## 2. Pick / Move Element (`Alt+Shift+W`)

- **What it does**: Inspects any element's actual rendered background (`#000000` check), text color, and on-screen pixel color, and lets you **Darken**, **Invert**, **Hide**, or **Move** it per site.
- **How to use**:
  1. Press `Alt+Shift+W` (or click **Pick element** in the **Tools** tab).
  2. Click any element on the page to lock it. Scroll the mouse wheel up/down (or click **Parent** / **Child**) to expand or narrow the selection.
  3. Choose an action:
     - **Darken**: Dims the element (can be stacked up to 3 steps; step 3 is pure black).
     - **Invert**: Flips a bright logo/widget to dark.
     - **Hide**: Removes the element (`display: none`).
     - **Move**: Enters drag-to-move mode:
       - Drag anywhere on the page with the mouse to reposition the element (uses GPU-composited CSS `translate`, preserving the site's own `transform`).
       - Automatically snaps within **8px** to screen edges and nearby element borders with cyan alignment guides (hold **`Alt`** while dragging to bypass snapping).
       - Fine-tune with **Arrow keys** (`1px`, or `Shift + Arrow` for `10px`).
       - Press **`Enter`** (or click **Save**) to save, **Reset** to return to origin, or **`Esc`** to cancel.
  4. All saved rules appear under **Saved on this site** in the **Tools** tab. Click `×` to remove any rule and immediately restore the element.

## 3. Cover Box (`Alt+Shift+E`)

- **What it does**: Places draggable, resizable pure-black `#000000` boxes over static TV/stream logos or HUD elements that cannot be targeted with CSS selectors (for example, baked into a video stream).
- **How to use**:
  1. Press `Alt+Shift+E` (or click **Cover box**).
  2. Drag the box over the static logo and resize from its corner/edges.
  3. Positions are remembered **separately for normal view and fullscreen view** per site.
  4. Toggle visibility or remove boxes anytime under **Saved on this site**.

## 4. Floating Panel (`Alt+Shift+R` or `Alt+click`)

- Opens the exact same control panel directly inside the page so you can drag sliders and preview changes live without the toolbar popup closing. Press `Esc` to close.

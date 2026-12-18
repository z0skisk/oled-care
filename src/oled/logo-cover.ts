import {LOGO_COVER_FEATURE} from '../shared/defaults';
import {t} from '../shared/i18n';
import {
  getValue,
  logoCoverKey,
  onValueChange,
  removeValue,
  setValue,
} from '../shared/storage';
import type {CoverBox, LogoCoverSettings, SavedRect} from '../shared/types';
import type {OledFeature} from './controller';

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Viewport {
  width: number;
  height: number;
}

const MIN_SIZE = 8;

export function emptyCoverSettings(): LogoCoverSettings {
  return {hidden: false, boxes: []};
}

export function normalizeCoverSettings(value: unknown): LogoCoverSettings {
  const raw = value as Partial<LogoCoverSettings> | null;
  return {
    hidden: Boolean(raw?.hidden),
    boxes: Array.isArray(raw?.boxes)
      ? raw.boxes.filter((b): b is CoverBox => Boolean(b && typeof b.id === 'string'))
      : [],
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function clampRect(rect: Rect, vp: Viewport): Rect {
  const width = clamp(Math.round(rect.width), MIN_SIZE, vp.width);
  const height = clamp(Math.round(rect.height), MIN_SIZE, vp.height);
  return {
    width,
    height,
    left: clamp(Math.round(rect.left), 0, vp.width - width),
    top: clamp(Math.round(rect.top), 0, vp.height - height),
  };
}

export function toSaved(rect: Rect, vp: Viewport): SavedRect {
  return {...clampRect(rect, vp), vw: vp.width, vh: vp.height};
}

function fitRect(saved: SavedRect, vp: Viewport): Rect {
  const sx = saved.vw > 0 ? vp.width / saved.vw : 1;
  const sy = saved.vh > 0 ? vp.height / saved.vh : 1;
  return clampRect(
    {
      left: saved.left * sx,
      top: saved.top * sy,
      width: saved.width * sx,
      height: saved.height * sy,
    },
    vp,
  );
}

export function rectFor(
  box: CoverBox,
  mode: 'normal' | 'fullscreen',
  vp: Viewport,
): Rect | null {
  const saved = box[mode] ?? box.normal ?? box.fullscreen;
  return saved ? fitRect(saved, vp) : null;
}

export function defaultRect(vp: Viewport, index: number): Rect {
  const width = Math.round(clamp(vp.width * 0.1, 60, 200));
  const height = Math.round(width * 0.5);
  const offset = (index % 5) * 24;
  return clampRect(
    {
      left: vp.width - width - 32 - offset,
      top: 32 + offset,
      width,
      height,
    },
    vp,
  );
}

export function moveRect(
  rect: Rect,
  dx: number,
  dy: number,
  vp: Viewport,
): Rect {
  return clampRect(
    {...rect, left: rect.left + dx, top: rect.top + dy},
    vp,
  );
}

export function resizeRect(
  rect: Rect,
  dx: number,
  dy: number,
  vp: Viewport,
): Rect {
  const width = clamp(rect.width + dx, MIN_SIZE, vp.width - rect.left);
  const height = clamp(rect.height + dy, MIN_SIZE, vp.height - rect.top);
  return clampRect({...rect, width, height}, vp);
}

const COVER_CSS = `
:host { all: initial; }
.layer { position: absolute; inset: 0; pointer-events: none; }
.box {
    position: absolute; box-sizing: border-box; margin: 0; padding: 0;
    background: #000; opacity: 1; pointer-events: none;
}
.editing .box {
    pointer-events: auto; cursor: move; touch-action: none;
    outline: 2px dashed #38bdf8; outline-offset: 1px;
}
.handle, .remove { display: none; position: absolute; box-sizing: border-box; }
.editing .handle, .editing .remove { display: block; }
.handle {
    right: -6px; bottom: -6px; width: 12px; height: 12px;
    background: #38bdf8; border: 2px solid #fff; border-radius: 2px; cursor: nwse-resize;
}
.remove {
    top: -9px; right: -9px; width: 18px; height: 18px; border-radius: 50%;
    background: #db4245; color: #fff; border: none; padding: 0; cursor: pointer;
    font: bold 12px/18px sans-serif; text-align: center;
}
`;

const HOST_STYLE: Record<string, string> = {
  'all': 'initial',
  'position': 'fixed',
  'inset': '0',
  'width': '100vw',
  'height': '100vh',
  'max-width': 'none',
  'max-height': 'none',
  'margin': '0',
  'padding': '0',
  'border': 'none',
  'background': 'transparent',
  'overflow': 'visible',
  'display': 'block',
  'pointer-events': 'none',
  'z-index': '2147483647',
};

const NO_CHILDREN = new Set([
  'VIDEO',
  'IMG',
  'CANVAS',
  'IFRAME',
  'EMBED',
  'OBJECT',
  'AUDIO',
]);

function place(el: HTMLElement, rect: Rect): void {
  el.style.left = `${rect.left}px`;
  el.style.top = `${rect.top}px`;
  el.style.width = `${rect.width}px`;
  el.style.height = `${rect.height}px`;
}

function viewport(): Viewport {
  return {width: window.innerWidth, height: window.innerHeight};
}

class CoverOverlay {
  private callbacks: {
    onChange(id: string, rect: Rect): void;
    onRemove(id: string): void;
  };
  private host = document.createElement('oled-logo-cover');
  private layer = document.createElement('div');
  private observer = new MutationObserver(() => this.keepMounted());
  private target: Element | null = null;
  private topLayer = false;

  constructor(callbacks: {
    onChange(id: string, rect: Rect): void;
    onRemove(id: string): void;
  }) {
    this.callbacks = callbacks;
    for (const [name, value] of Object.entries(HOST_STYLE)) {
      this.host.style.setProperty(name, value, 'important');
    }
    const root = this.host.attachShadow({mode: 'closed'});
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(COVER_CSS);
    root.adoptedStyleSheets = [sheet];
    this.layer.className = 'layer';
    root.append(this.layer);
  }

  render(boxes: Array<{id: string; rect: Rect}>, editing: boolean): void {
    this.layer.classList.toggle('editing', editing);
    this.layer.replaceChildren(...boxes.map((box) => this.createBox(box)));
    this.mount();
  }

  unmount(): void {
    this.observer.disconnect();
    this.target = null;
    this.host.remove();
  }

  private mount(): void {
    const fullscreen = document.fullscreenElement;
    const inside =
      fullscreen && !NO_CHILDREN.has(fullscreen.tagName)
        ? fullscreen
        : document.documentElement;
    const topLayer =
      Boolean(fullscreen) && inside === document.documentElement;
    if (this.target !== inside || !this.host.isConnected) {
      this.target = inside;
      inside.append(this.host);
      this.observer.disconnect();
      this.observer.observe(inside, {childList: true});
    }
    this.setTopLayer(topLayer);
  }

  private setTopLayer(on: boolean): void {
    const popoverHost = this.host as HTMLElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    };
    if (typeof popoverHost.showPopover !== 'function') {
      return;
    }
    this.topLayer = on;
    if (on) {
      this.host.setAttribute('popover', 'manual');
      if (this.host.matches(':popover-open')) {
        popoverHost.hidePopover?.();
      }
      popoverHost.showPopover();
    } else if (this.host.hasAttribute('popover')) {
      this.host.removeAttribute('popover');
    }
  }

  private keepMounted(): void {
    if (this.target && !this.host.isConnected) {
      this.target.append(this.host);
      this.setTopLayer(this.topLayer);
    }
  }

  private createBox({id, rect}: {id: string; rect: Rect}): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'box';
    place(el, rect);
    const handle = document.createElement('div');
    handle.className = 'handle';
    const remove = document.createElement('button');
    remove.className = 'remove';
    remove.textContent = '×';
    remove.title = t('remove_box_desc', 'Remove this box');
    remove.addEventListener('pointerdown', (e) => e.stopPropagation());
    remove.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onRemove(id);
    });
    el.append(handle, remove);
    el.addEventListener('pointerdown', (e) =>
      this.startDrag(e, el, id, rect, e.target === handle),
    );
    el.addEventListener('click', (e) => e.stopPropagation());
    return el;
  }

  private startDrag(
    e: PointerEvent,
    el: HTMLDivElement,
    id: string,
    start: Rect,
    resize: boolean,
  ): void {
    if (e.button !== 0) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    let current: Rect | null = null;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - e.clientX;
      const dy = ev.clientY - e.clientY;
      current = resize
        ? resizeRect(start, dx, dy, viewport())
        : moveRect(start, dx, dy, viewport());
      place(el, current);
    };
    const end = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      if (
        current &&
        (current.left !== start.left ||
          current.top !== start.top ||
          current.width !== start.width ||
          current.height !== start.height)
      ) {
        this.callbacks.onChange(id, current);
      }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }
}

function isTyping(e: KeyboardEvent): boolean {
  const target = e.composedPath()[0];
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

export function createLogoCoverFeature(): OledFeature {
  let settings = emptyCoverSettings();
  let editing = false;
  let overlay: CoverOverlay | null = null;
  let ready = Promise.resolve();
  let storageKey = '';
  let resizeFrame = 0;
  let shown = false;
  let enabled = false;
  let listenersAttached = false;
  let initialized = false;

  function mode(): 'normal' | 'fullscreen' {
    return document.fullscreenElement ? 'fullscreen' : 'normal';
  }

  function getOverlay(): CoverOverlay {
    if (!overlay) {
      overlay = new CoverOverlay({
        onChange(id, rect) {
          settings = {
            ...settings,
            boxes: settings.boxes.map((b) =>
              b.id === id ? {...b, [mode()]: toSaved(rect, viewport())} : b,
            ),
          };
          save();
        },
        onRemove(id) {
          settings = {
            ...settings,
            boxes: settings.boxes.filter((b) => b.id !== id),
          };
          if (settings.boxes.length === 0) {
            editing = false;
          }
          save();
        },
      });
    }
    return overlay;
  }

  function onResize(): void {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(update);
  }

  function setShown(on: boolean): void {
    if (shown === on) {
      return;
    }
    shown = on;
    if (on) {
      window.addEventListener('resize', onResize);
      document.addEventListener('fullscreenchange', update);
    } else {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', update);
      cancelAnimationFrame(resizeFrame);
      overlay?.unmount();
    }
  }

  function update(): void {
    if (!enabled || (settings.hidden && !editing) || settings.boxes.length === 0) {
      setShown(false);
      return;
    }
    const vp = viewport();
    const m = mode();
    const boxes: Array<{id: string; rect: Rect}> = [];
    for (const box of settings.boxes) {
      const rect = rectFor(box, m, vp);
      if (rect) {
        boxes.push({id: box.id, rect});
      }
    }
    setShown(true);
    getOverlay().render(boxes, editing);
  }

  function apply(value: unknown): void {
    settings = normalizeCoverSettings(value);
    if (settings.hidden || settings.boxes.length === 0) {
      editing = false;
    }
    update();
  }

  function save(): void {
    update();
    if (!storageKey) {
      return;
    }
    const empty = settings.boxes.length === 0 && !settings.hidden;
    (empty ? removeValue(storageKey) : setValue(storageKey, settings)).catch(
      () => undefined,
    );
  }

  function addBox(): void {
    const vp = viewport();
    const rect = defaultRect(vp, settings.boxes.length);
    const box: CoverBox = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      [mode()]: toSaved(rect, vp),
    };
    settings = {hidden: false, boxes: [...settings.boxes, box]};
    editing = true;
    save();
  }

  function setEditing(on: boolean): void {
    if (on && settings.boxes.length === 0) {
      addBox();
      return;
    }
    editing = on;
    update();
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (!enabled) {
      return;
    }
    if (editing && e.key === 'Escape') {
      setEditing(false);
      e.stopPropagation();
      return;
    }
    if (
      e.altKey &&
      e.shiftKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      e.code === 'KeyE' &&
      !e.repeat &&
      !isTyping(e)
    ) {
      e.preventDefault();
      e.stopPropagation();
      ready.then(() => enabled && setEditing(!editing));
    }
  }

  function setListeners(on: boolean): void {
    if (typeof window === 'undefined' || on === listenersAttached) {
      return;
    }
    listenersAttached = on;
    if (on) {
      window.addEventListener('keydown', onKeyDown, true);
    } else {
      window.removeEventListener('keydown', onKeyDown, true);
    }
  }

  return {
    name: LOGO_COVER_FEATURE,
    init() {
      if (
        initialized ||
        typeof document === 'undefined' ||
        !(document.documentElement instanceof HTMLElement)
      ) {
        return;
      }
      initialized = true;
      storageKey = logoCoverKey();
      let changed = false;
      onValueChange(storageKey, (value) => {
        changed = true;
        apply(value);
      });
      ready = getValue<unknown>(storageKey, null)
        .then((stored) => {
          if (!changed) {
            apply(stored);
          }
        })
        .catch(() => undefined);
      return ready;
    },
    setEnabled(next: boolean) {
      enabled = next;
      setListeners(next);
      if (!next) {
        editing = false;
      }
      update();
    },
    async handle(action: string, value?: unknown) {
      await ready;
      if (!enabled) {
        return;
      }
      if (action === 'add') {
        addBox();
      } else if (action === 'edit') {
        setEditing(typeof value === 'boolean' ? value : !editing);
      }
    },
  };
}

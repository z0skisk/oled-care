import {mountControlPanel, type ControlPanelHandle} from '../popup/panel';
import {PANEL_CSS} from '../popup/styles';
import {
  FLOATING_PANEL_FEATURE,
  FLOATING_PANEL_POSITION_KEY,
} from '../shared/defaults';
import {getValue, isContextValid, setValue} from '../shared/storage';
import type {PanelPosition} from '../shared/types';
import type {OledFeature} from './controller';

export interface PanelSize {
  width: number;
  height: number;
}

export interface PanelViewport {
  width: number;
  height: number;
}

const GAP = 12;

export function normalizePosition(value: unknown): PanelPosition | null {
  const p = value as Partial<PanelPosition> | null;
  return p &&
    typeof p === 'object' &&
    typeof p.left === 'number' &&
    Number.isFinite(p.left) &&
    typeof p.top === 'number' &&
    Number.isFinite(p.top)
    ? {left: p.left, top: p.top}
    : null;
}

export function clampPosition(
  position: PanelPosition,
  size: PanelSize,
  vp: PanelViewport,
): PanelPosition {
  const clampAxis = (val: number, max: number) =>
    Math.round(Math.max(0, Math.min(val, Math.max(0, max))));
  return {
    left: clampAxis(position.left, vp.width - size.width),
    top: clampAxis(position.top, vp.height - size.height),
  };
}

export function defaultPosition(
  size: PanelSize,
  vp: PanelViewport,
): PanelPosition {
  return clampPosition(
    {left: vp.width - size.width - 16, top: 16},
    size,
    vp,
  );
}

export function positionNearPoint(
  x: number,
  y: number,
  size: PanelSize,
  vp: PanelViewport,
): PanelPosition {
  const left =
    x + GAP + size.width <= vp.width ? x + GAP : x - GAP - size.width;
  const top =
    y + GAP + size.height <= vp.height ? y + GAP : y - GAP - size.height;
  return clampPosition({left, top}, size, vp);
}

export async function runOpenSafely(ops: {
  setHidden(hidden: boolean): void;
  isMounted(): boolean;
  unmount(): void;
  work(): Promise<void>;
  onDone(): void;
}): Promise<void> {
  ops.setHidden(true);
  try {
    await ops.work();
    if (ops.isMounted()) {
      ops.onDone();
    }
  } catch {
    ops.unmount();
  } finally {
    ops.setHidden(false);
  }
}

const FLOAT_SHELL_CSS = `
:host { all: initial; }
.shell {
  width: 296px;
  max-height: calc(100vh - 24px);
  overflow-y: auto;
  background: #000000;
  color: #b0b0b0;
  border: 1px solid #2c2c2c;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.85);
  font: 12px/16px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  user-select: none;
  -webkit-user-select: none;
  cursor: default;
  scrollbar-width: thin;
  scrollbar-color: #2a2a2a #000000;
}
.shell::-webkit-scrollbar { width: 6px; }
.shell::-webkit-scrollbar-track { background: #000000; }
.shell::-webkit-scrollbar-thumb { background: #2a2a2a; }
.shell::-webkit-scrollbar-thumb:hover { background: #444444; }
`;

const HOST_STYLE =
  'all: initial !important; position: fixed !important; display: block !important; ' +
  'z-index: 2147483647 !important; left: 0 !important; top: 0 !important; filter: none !important;';

const CONTAINED_EVENTS = [
  'click',
  'dblclick',
  'mousedown',
  'mouseup',
  'pointerdown',
  'pointerup',
  'keydown',
  'keyup',
  'keypress',
  'wheel',
  'contextmenu',
] as const;

class FloatingPanelShell {
  host = document.createElement('oled-floating-panel');
  private shell = document.createElement('div');
  private app = document.createElement('div');
  private drag: {pointerId: number; dx: number; dy: number} | null = null;
  private position: PanelPosition = {left: 0, top: 0};
  private callbacks: {
    onClose(): void;
    onMove(pos: PanelPosition, done: boolean): void;
    onAction(
      feature: string,
      action: string,
      value?: unknown,
      closeAfter?: boolean,
    ): void;
    onRendered(): void;
  };
  private panel: ControlPanelHandle | null = null;

  constructor(callbacks: FloatingPanelShell['callbacks']) {
    this.callbacks = callbacks;
    this.host.setAttribute('style', HOST_STYLE);
    const root = this.host.attachShadow({mode: 'closed'});

    const baseSheet = new CSSStyleSheet();
    baseSheet.replaceSync(PANEL_CSS);
    const floatSheet = new CSSStyleSheet();
    floatSheet.replaceSync(FLOAT_SHELL_CSS);
    root.adoptedStyleSheets = [baseSheet, floatSheet];

    for (const type of CONTAINED_EVENTS) {
      root.addEventListener(type, (e) => {
        if (!(e instanceof KeyboardEvent && e.key === 'Escape')) {
          e.stopPropagation();
        }
      });
    }

    this.shell.className = 'shell';
    this.app.className = 'app';
    this.shell.append(this.app);
    root.append(this.shell);
  }

  bindDrag(header: HTMLElement, ignoreNodes: HTMLElement[]): void {
    header.addEventListener('pointerdown', (e) => {
      if (
        e.button !== 0 ||
        ignoreNodes.some((node) => e.composedPath().includes(node))
      ) {
        return;
      }
      e.preventDefault();
      header.setPointerCapture(e.pointerId);
      this.drag = {
        pointerId: e.pointerId,
        dx: e.clientX - this.position.left,
        dy: e.clientY - this.position.top,
      };
    });
    header.addEventListener('pointermove', (e) => {
      if (this.drag?.pointerId === e.pointerId) {
        this.callbacks.onMove(
          {left: e.clientX - this.drag.dx, top: e.clientY - this.drag.dy},
          false,
        );
      }
    });
    const end = (e: PointerEvent) => {
      if (this.drag?.pointerId === e.pointerId) {
        this.drag = null;
        this.callbacks.onMove(this.position, true);
      }
    };
    header.addEventListener('pointerup', end);
    header.addEventListener('pointercancel', end);
  }

  get mounted(): boolean {
    return this.host.isConnected;
  }

  mount(): void {
    if (!this.host.isConnected) {
      document.documentElement.append(this.host);
    }
    this.panel ??= mountControlPanel({
      container: this.app,
      variant: 'floating',
      onAction: this.callbacks.onAction,
      onClose: this.callbacks.onClose,
      onDragHandle: (header, ignore) => this.bindDrag(header, ignore),
      onRendered: this.callbacks.onRendered,
    });
  }

  async load(): Promise<void> {
    await this.panel?.load();
  }

  unmount(): void {
    this.drag = null;
    this.panel?.destroy();
    this.panel = null;
    this.host.remove();
  }

  size(): PanelSize {
    const rect = this.shell.getBoundingClientRect();
    return {width: rect.width || 296, height: rect.height || 440};
  }

  getPosition(): PanelPosition {
    return this.position;
  }

  setPosition(position: PanelPosition): void {
    this.position = position;
    this.host.style.setProperty('left', `${position.left}px`, 'important');
    this.host.style.setProperty('top', `${position.top}px`, 'important');
  }
}

const EXCLUDED_CLICK_TARGETS =
  'a[href], area[href], button, input, textarea, select, option, label, summary, video, audio, [contenteditable]:not([contenteditable="false"])';

function isTyping(e: KeyboardEvent): boolean {
  const target = e.composedPath()[0];
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

export function createFloatingPanelFeature(
  dispatch: (feature: string, action: string, value?: unknown) => void,
): OledFeature {
  let view: FloatingPanelShell | null = null;
  let saved: PanelPosition | null = null;
  let wanted: PanelPosition | null = null;
  let opening = false;
  let enabled = false;
  let listenersAttached = false;

  function vp(): PanelViewport {
    return {
      width: document.documentElement?.clientWidth || window.innerWidth,
      height: window.innerHeight,
    };
  }

  function place(position: PanelPosition): PanelPosition {
    const p = clampPosition(position, view!.size(), vp());
    view!.setPosition(p);
    return p;
  }

  function onMove(position: PanelPosition, done: boolean): void {
    const p = place(position);
    if (done) {
      saved = wanted = p;
      setValue(FLOATING_PANEL_POSITION_KEY, p).catch(() => undefined);
    }
  }

  function onResize(): void {
    if (view?.mounted && !opening) {
      place(wanted ?? view.getPosition());
    }
  }

  async function open(near?: {x: number; y: number}): Promise<void> {
    if (
      !enabled ||
      !isContextValid() ||
      !(document.documentElement instanceof HTMLElement)
    ) {
      return;
    }
    view ??= new FloatingPanelShell({
      onClose: close,
      onMove,
      onAction(feature, action, value, closeAfter = false) {
        if (closeAfter) {
          close();
        }
        dispatch(feature, action, value);
      },
      onRendered() {
        if (view?.mounted && !opening) {
          place(wanted ?? view.getPosition());
        }
      },
    });
    const wasOpen = view.mounted;
    view.mount();
    if (!wasOpen) {
      window.addEventListener('resize', onResize);
    }

    opening = true;
    try {
      await runOpenSafely({
        setHidden(hidden) {
          if (!view) {
            return;
          }
          if (hidden) {
            view.host.style.setProperty('visibility', 'hidden', 'important');
          } else {
            view.host.style.removeProperty('visibility');
          }
        },
        isMounted: () => Boolean(view?.mounted),
        unmount: close,
        async work() {
          if (!isContextValid()) {
            throw new Error('Extension context invalidated');
          }
          const [position] = await Promise.all([
            getValue<unknown>(FLOATING_PANEL_POSITION_KEY, null),
            view!.load(),
          ]);
          saved = normalizePosition(position);
        },
        onDone() {
          if (!view?.mounted) {
            return;
          }
          const size = view.size();
          const curVp = vp();
          wanted = near
            ? positionNearPoint(near.x, near.y, size, curVp)
            : (saved ?? defaultPosition(size, curVp));
          view.setPosition(clampPosition(wanted, size, curVp));
        },
      });
    } finally {
      opening = false;
    }
  }

  function close(): void {
    window.removeEventListener('resize', onResize);
    if (view?.mounted) {
      view.unmount();
    }
  }

  function toggle(): void {
    if (view?.mounted) {
      close();
    } else {
      void open();
    }
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (!enabled) {
      return;
    }
    const inPanel = Boolean(view?.mounted && e.target === view.host);
    if (
      e.code === 'KeyR' &&
      e.altKey &&
      e.shiftKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.repeat &&
      (inPanel || !isTyping(e))
    ) {
      e.preventDefault();
      e.stopPropagation();
      toggle();
    } else if (e.key === 'Escape' && view?.mounted) {
      close();
    } else if (inPanel) {
      e.stopPropagation();
    }
  }

  function onClick(e: MouseEvent): void {
    if (
      !enabled ||
      document.querySelector('oled-element-picker') ||
      e.button !== 0 ||
      !e.altKey ||
      e.shiftKey ||
      e.ctrlKey ||
      e.metaKey
    ) {
      return;
    }
    if (view?.mounted && e.target === view.host) {
      return;
    }
    for (const node of e.composedPath()) {
      if (
        node instanceof Element &&
        (node.matches(EXCLUDED_CLICK_TARGETS) ||
          (node instanceof HTMLElement && node.isContentEditable))
      ) {
        return;
      }
    }
    e.preventDefault();
    e.stopPropagation();
    void open({x: e.clientX, y: e.clientY});
  }

  function setListeners(on: boolean): void {
    if (typeof window === 'undefined' || on === listenersAttached) {
      return;
    }
    listenersAttached = on;
    if (on) {
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('click', onClick, true);
    } else {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('click', onClick, true);
    }
  }

  return {
    name: FLOATING_PANEL_FEATURE,
    init() {},
    setEnabled(next: boolean) {
      enabled = next;
      if (typeof window === 'undefined' || window !== window.top) {
        return;
      }
      setListeners(next);
      if (!next) {
        close();
      }
    },
    handle(action: string) {
      if (!enabled || typeof window === 'undefined' || window !== window.top) {
        return;
      }
      if (action === 'open') {
        void open();
      } else if (action === 'close') {
        close();
      } else if (action === 'toggle') {
        toggle();
      }
    },
  };
}

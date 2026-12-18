import {ELEMENT_RULES_FEATURE} from '../shared/defaults';
import {t} from '../shared/i18n';
import {BG_MESSAGE} from '../shared/types';
import {
  elementRulesKey,
  getValue,
  isContextValid,
  onValueChange,
  removeValue,
  setValue,
} from '../shared/storage';
import type {ElementAction, ElementRule} from '../shared/types';
import type {OledFeature} from './controller';
import {
  ELEMENT_ACTIONS,
  findRuleConflict,
  normalizeRules,
  removeRulesBySelectors,
  ruleLabel,
  rulesCSS,
  stackRule,
  type RuleConflict,
  upsertRule,
} from './element-rules';
import {createPageStyle} from './page-style';
import {buildSelector, isRoot} from './selector';

const PICKER_CSS = `
:host { all: initial; }
.filtered-layer { position: fixed; inset: 0; pointer-events: none; }
.filtered-box {
    position: fixed; box-sizing: border-box; pointer-events: none;
    border: 2px dashed #4cd964; outline: 1px dotted #000;
    background: rgba(76, 217, 100, 0.08);
}
.filtered-tag {
    position: absolute; top: 0; left: 0; padding: 1px 4px;
    background: #07190d; color: #4cd964;
    border-right: 1px dashed #4cd964; border-bottom: 1px dashed #4cd964;
    font: 600 11px/13px system-ui, sans-serif; white-space: nowrap;
}
.box {
    position: fixed; box-sizing: border-box; pointer-events: none; display: none;
    outline: 2px solid #38bdf8; background: rgba(56, 189, 248, 0.18);
}
.locked .box { outline-style: dashed; background: rgba(56, 189, 248, 0.08); }
.panel {
    position: fixed; right: 12px; bottom: 12px; box-sizing: border-box; width: 320px; max-width: calc(100vw - 24px);
    padding: 8px; display: flex; flex-direction: column; gap: 6px; pointer-events: auto;
    background: #000000; color: #b0b0b0; border: 1px solid #2c2c2c; border-radius: 0;
    font: 12px/16px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.85);
}
.panel.top { bottom: auto; top: 12px; }
.title { color: #c4c4c4; font-weight: 600; }
.color-probe {
    display: none; flex-direction: column; gap: 4px; font-size: 11px;
    padding: 4px 6px; background: #000000; border: 1px solid #222222;
}
.color-probe.visible { display: flex; }
.probe-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.probe-tag { color: #8c8c8c; font-size: 11px; min-width: 40px; flex: none; }
.probe-swatch {
    width: 11px; height: 11px; flex: none; border: 1px solid #444444;
}
.probe-hex { font-family: ui-monospace, monospace; color: #a8a8a8; }
.probe-badge { margin-left: auto; font-weight: 600; }
.probe-badge--oled { color: #4cd964; }
.probe-badge--grey { color: #e96c4c; }
button.probe-pick {
    flex: none; height: 20px; padding: 0 6px; font-size: 11px;
    border: 1px solid #333333; background: #000000; color: #a8a8a8;
}
button.probe-pick:hover:not(:disabled) { border-color: #666666; color: #dcdcdc; background: #161616; }
.selector {
    font-family: ui-monospace, monospace; color: #969696; word-break: break-all;
    max-height: 48px; overflow: hidden;
}
.hint { color: #666666; font-size: 11px; }
.conflict { color: #e96c4c; font-size: 11px; display: none; }
.conflict.visible { display: block; }
.row { display: flex; gap: 4px; flex-wrap: wrap; }
button {
    flex: 1 1 auto; height: 24px; padding: 0 8px; border: 1px solid #2c2c2c; border-radius: 0;
    background: #000000; color: #a8a8a8; font: inherit; cursor: pointer;
}
button:hover:not(:disabled) { background: #161616; border-color: #555555; color: #d8d8d8; }
button:disabled { color: #444444; border-color: #202020; cursor: default; }
button.action:not(:disabled) { border-color: #5a5a5a; color: #c4c4c4; }
button.remove-rule { border-color: #db4245; color: #e08a8c; display: none; }
button.remove-rule.visible { display: block; }
.unlocked .when-locked { display: none; }
.locked .when-unlocked { display: none; }
`;

const HOST_STYLE =
  'all: initial !important; position: fixed !important; inset: 0 !important; display: block !important; ' +
  'pointer-events: none !important; z-index: 2147483647 !important;';

const BLOCKED_EVENTS = [
  'click',
  'dblclick',
  'auxclick',
  'contextmenu',
  'mousedown',
  'mouseup',
  'pointerdown',
  'pointerup',
  'touchstart',
  'touchend',
] as const;

function makeEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface BgProbeResult {
  hex: string;
  rgb: [number, number, number];
  isPureBlack: boolean;
  lumaPercent: number;
}

export function parseCssRgba(css: string): RgbaColor | null {
  const m = css
    .trim()
    .match(
      /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([0-9.]+%?))?\s*\)$/i,
    );
  if (!m) {
    return null;
  }
  const r = Math.min(255, Number(m[1]));
  const g = Math.min(255, Number(m[2]));
  const b = Math.min(255, Number(m[3]));
  let a = 1;
  if (m[4] !== undefined) {
    a = m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
    if (!Number.isFinite(a)) {
      a = 1;
    }
    a = Math.min(1, Math.max(0, a));
  }
  return {r, g, b, a};
}

export function resolveEffectiveBg(
  layers: ReadonlyArray<RgbaColor>,
  base: [number, number, number] = [0, 0, 0],
): BgProbeResult {
  let [r, g, b] = base;
  for (const layer of layers) {
    if (layer.a <= 0) {
      continue;
    }
    const a = layer.a;
    r = layer.r * a + r * (1 - a);
    g = layer.g * a + g * (1 - a);
    b = layer.b * a + b * (1 - a);
  }
  const rr = Math.min(255, Math.max(0, Math.round(r)));
  const gg = Math.min(255, Math.max(0, Math.round(g)));
  const bb = Math.min(255, Math.max(0, Math.round(b)));
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  const hex = `#${toHex(rr)}${toHex(gg)}${toHex(bb)}`;
  const lumaPercent = Math.round(((0.2126 * rr + 0.7152 * gg + 0.0722 * bb) / 255) * 100);
  return {
    hex,
    rgb: [rr, gg, bb],
    isPureBlack: rr === 0 && gg === 0 && bb === 0,
    lumaPercent,
  };
}

function toHexColor(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.min(255, Math.max(0, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function probeFromHex(hex: string): BgProbeResult | null {
  const m = hex.trim().match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) {
    return null;
  }
  return resolveEffectiveBg(
    [{r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16), a: 1}],
    [0, 0, 0],
  );
}

function inspectElementBg(element: Element): BgProbeResult | null {
  try {
    const layers: RgbaColor[] = [];
    let cur: Element | null = element;
    while (cur) {
      const parsed = parseCssRgba(getComputedStyle(cur).backgroundColor);
      if (parsed && parsed.a > 0) {
        layers.push(parsed);
        if (parsed.a >= 0.999) {
          break;
        }
      }
      cur = cur.parentElement;
    }
    const isDarkScheme =
      document.documentElement?.getAttribute('data-darkreader-scheme') === 'dark';
    const base: [number, number, number] = isDarkScheme ? [0, 0, 0] : [255, 255, 255];
    return resolveEffectiveBg(layers.reverse(), base);
  } catch {
    return null;
  }
}

function inspectElementTextHex(element: Element): string | null {
  try {
    const parsed = parseCssRgba(getComputedStyle(element).color);
    if (!parsed) {
      return null;
    }
    return toHexColor(parsed.r, parsed.g, parsed.b);
  } catch {
    return null;
  }
}

interface LockedInfo {
  selector: string;
  info: string;
  canParent: boolean;
  canChild: boolean;
  conflict: RuleConflict;
}

interface PickerCallbacks {
  getRules(): readonly ElementRule[];
  onSave(rule: ElementRule, replaceSelectors: readonly string[]): void;
  onRemove(selectors: readonly string[]): void;
  onPreview(rule: ElementRule | null, replaceSelectors?: readonly string[]): void;
  onClose(): void;
}

class PickerPanel {
  host = document.createElement('oled-element-picker');
  private layer = makeEl('div', 'layer unlocked');
  private filteredLayer = makeEl('div', 'filtered-layer');
  private box = makeEl('div', 'box');
  private panel = makeEl('div', 'panel');
  private probeEl = makeEl('div', 'color-probe');
  private bgSwatch = makeEl('span', 'probe-swatch');
  private bgHex = makeEl('span', 'probe-hex');
  private bgBadge = makeEl('span', 'probe-badge');
  private textRow = makeEl('div', 'probe-row');
  private textSwatch = makeEl('span', 'probe-swatch');
  private textHex = makeEl('span', 'probe-hex');
  private pixelRow = makeEl('div', 'probe-row');
  private pixelSwatch = makeEl('span', 'probe-swatch');
  private pixelHex = makeEl('span', 'probe-hex');
  private pixelBadge = makeEl('span', 'probe-badge');
  private sampledPixel: BgProbeResult | null = null;
  private selectorEl = makeEl('div', 'selector when-locked');
  private countEl = makeEl('div', 'hint when-locked');
  private conflictEl = makeEl('div', 'conflict when-locked');
  private actionBtns: HTMLButtonElement[];
  private removeBtn: HTMLButtonElement;
  private parentBtn: HTMLButtonElement;
  private childBtn: HTMLButtonElement;

  constructor(callbacks: {
    onAction(action: ElementAction): void;
    onRemove(): void;
    onPreview(action: ElementAction | null): void;
    onParent(): void;
    onChild(): void;
    onCancel(): void;
  }) {
    this.host.setAttribute('style', HOST_STYLE);
    const root = this.host.attachShadow({mode: 'closed'});
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(PICKER_CSS);
    root.adoptedStyleSheets = [sheet];

    const button = (
      label: string,
      title: string,
      onClick: () => void,
      className = '',
    ) => {
      const b = makeEl('button', className, label);
      b.title = title;
      b.addEventListener('click', onClick);
      return b;
    };

    this.parentBtn = button(
      t('picker_parent', 'Parent'),
      t('picker_parent_desc', 'Select parent element (scroll up)'),
      callbacks.onParent,
    );
    this.childBtn = button(
      t('picker_child', 'Child'),
      t('picker_child_desc', 'Select child element (scroll down)'),
      callbacks.onChild,
    );

    this.actionBtns = ELEMENT_ACTIONS.map((action) => {
      const b = button(
        t(`action_${action}`, action),
        t('picker_action_desc', 'Save for this site (hover to preview)'),
        () => callbacks.onAction(action),
        'action',
      );
      b.addEventListener('mouseenter', () => callbacks.onPreview(action));
      b.addEventListener('mouseleave', () => callbacks.onPreview(null));
      return b;
    });

    this.removeBtn = button(
      t('picker_remove_rule', 'Remove filter'),
      t('remove', 'Remove'),
      callbacks.onRemove,
      'remove-rule when-locked',
    );

    const rowOf = (className: string, ...items: HTMLElement[]) => {
      const r = makeEl('div', `row ${className}`);
      r.append(...items);
      return r;
    };

    const bgRow = makeEl('div', 'probe-row');
    bgRow.append(
      makeEl('span', 'probe-tag', 'Bg'),
      this.bgSwatch,
      this.bgHex,
      this.bgBadge,
    );
    this.textRow.append(
      makeEl('span', 'probe-tag', t('text_color', 'Text')),
      this.textSwatch,
      this.textHex,
    );
    this.pixelRow.append(
      makeEl('span', 'probe-tag', t('picker_pixel', 'Screen')),
      this.pixelSwatch,
      this.pixelHex,
      this.pixelBadge,
    );
    this.pixelRow.style.display = 'none';
    this.probeEl.append(bgRow, this.textRow, this.pixelRow);

    this.panel.append(
      makeEl('div', 'title', t('picker_title', 'Pick element')),
      this.probeEl,
      makeEl(
        'div',
        'hint when-unlocked',
        t('picker_hint', 'Click an element · Esc to cancel'),
      ),
      this.selectorEl,
      this.countEl,
      this.conflictEl,
      rowOf('when-locked', ...this.actionBtns),
      this.removeBtn,
      rowOf(
        '',
        this.parentBtn,
        this.childBtn,
        button(
          t('picker_cancel', 'Cancel'),
          t('picker_cancel_desc', 'Exit (Esc)'),
          callbacks.onCancel,
        ),
      ),
    );
    this.layer.append(this.filteredLayer, this.box, this.panel);
    root.append(this.layer);
  }

  renderFiltered(items: Array<{rect: DOMRect; label: string}>): void {
    const nodes: HTMLElement[] = [];
    for (const {rect, label} of items) {
      const box = makeEl('div', 'filtered-box');
      Object.assign(box.style, {
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      });
      box.append(makeEl('span', 'filtered-tag', label));
      nodes.push(box);
    }
    this.filteredLayer.replaceChildren(...nodes);
  }

  async samplePixel(x: number, y: number): Promise<void> {
    if (!isContextValid()) {
      return;
    }
    this.layer.style.visibility = 'hidden';
    try {
      // Let the browser paint without our overlay before the screenshot
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const hex = (await chrome.runtime.sendMessage({
        type: BG_MESSAGE.CAPTURE_PIXEL,
        x,
        y,
        viewportWidth: window.innerWidth,
      })) as string | null;
      const probed = hex ? probeFromHex(hex) : null;
      if (probed) {
        this.sampledPixel = probed;
        this.renderProbeBadge(this.pixelBadge, probed);
        this.pixelSwatch.style.background = probed.hex;
        this.pixelHex.textContent = probed.hex;
        this.pixelRow.style.display = 'flex';
        this.probeEl.classList.add('visible');
      }
    } catch {
      // Capture can fail on protected pages or when rate-limited
    } finally {
      this.layer.style.visibility = '';
    }
  }
  private renderProbeBadge(badge: HTMLElement, probe: BgProbeResult): void {
    if (probe.isPureBlack) {
      badge.textContent = t('picker_oled_black', 'OLED #000 ✓');
      badge.className = 'probe-badge probe-badge--oled';
    } else {
      const label = t('picker_not_black', 'Not black');
      badge.textContent = `${label} (${probe.lumaPercent}%)`;
      badge.className = 'probe-badge probe-badge--grey';
    }
  }

  highlight(rect: DOMRect | null): void {
    const panelHeight = rect ? this.panel.getBoundingClientRect().height : 0;
    this.box.style.display = rect ? 'block' : 'none';
    if (rect) {
      Object.assign(this.box.style, {
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      });
      const bottom = window.innerHeight - 12 - panelHeight;
      const panelLeft = window.innerWidth - 344;
      this.panel.classList.toggle(
        'top',
        rect.right > panelLeft && rect.bottom > bottom && rect.top < window.innerHeight,
      );
    }
  }

  clearSampledPixel(): void {
    this.sampledPixel = null;
    this.pixelRow.style.display = 'none';
  }

  showColor(bg: BgProbeResult | null, textHex: string | null): void {
    const hasContent = Boolean(bg || textHex || this.sampledPixel);
    this.probeEl.classList.toggle('visible', hasContent);
    if (!hasContent) {
      return;
    }
    if (bg) {
      this.bgSwatch.style.background = bg.hex;
      this.bgHex.textContent = bg.hex;
      this.renderProbeBadge(this.bgBadge, bg);
    }
    this.textRow.style.display = textHex ? 'flex' : 'none';
    if (textHex) {
      this.textSwatch.style.background = textHex;
      this.textHex.textContent = textHex;
    }
  }

  show(locked: LockedInfo | null): void {
    this.layer.classList.toggle('locked', Boolean(locked));
    this.layer.classList.toggle('unlocked', !locked);
    this.selectorEl.textContent = locked?.selector ?? '';
    this.selectorEl.title = locked?.selector ?? '';
    this.countEl.textContent = locked
      ? `${locked.info} · ${t('picker_wheel_hint', 'scroll wheel for parent/child')}`
      : '';
    this.parentBtn.disabled = !locked?.canParent;
    this.childBtn.disabled = !locked?.canChild;

    const conflictKind = locked?.conflict.kind ?? null;
    const blocked = conflictKind === 'child' || conflictKind === 'parent';
    for (const btn of this.actionBtns) {
      btn.disabled = blocked;
    }

    let conflictText = '';
    if (conflictKind === 'child') {
      conflictText = t(
        'picker_conflict_child',
        'A child element already has a filter — remove it first',
      );
    } else if (conflictKind === 'parent') {
      conflictText = t(
        'picker_conflict_parent',
        'A parent element already has a filter — remove it first',
      );
    } else if (conflictKind === 'same') {
      const rules = locked!.conflict.rules;
      conflictText = `${t('picker_has_rule', 'Current filter')}: ${ruleLabel(rules[rules.length - 1])}`;
    }
    this.conflictEl.textContent = conflictText;
    this.conflictEl.classList.toggle('visible', Boolean(conflictText));
    this.removeBtn.classList.toggle('visible', conflictKind === 'same');
  }
}

function isPickable(element: Element | null): element is Element {
  return (
    element instanceof Element && !isRoot(element) && element.isConnected
  );
}

function uniqueIn(target: Element): (selector: string) => boolean {
  return (selector: string) => {
    try {
      const found = document.querySelectorAll(selector);
      return found.length === 1 && found[0] === target;
    } catch {
      return false;
    }
  };
}

function matchElements(selector: string): Element[] {
  try {
    return Array.from(document.querySelectorAll(selector));
  } catch {
    return [];
  }
}

function isAncestor(ancestor: Element, descendant: Element): boolean {
  return ancestor !== descendant && ancestor.contains(descendant);
}

class ElementPicker {
  private callbacks: PickerCallbacks;
  private panel: PickerPanel;
  private hovered: Element | null = null;
  private locked: Element | null = null;
  private selector = '';
  private children: Element[] = [];
  private point: {x: number; y: number} | null = null;
  private frame = 0;

  constructor(callbacks: PickerCallbacks) {
    this.callbacks = callbacks;
    this.panel = new PickerPanel({
      onAction: (action) => this.save(action),
      onRemove: () => this.removeLocked(),
      onPreview: (action) => this.preview(action),
      onParent: () => this.parent(),
      onChild: () => this.child(),
      onCancel: () => this.stop(),
    });
  }

  get active(): boolean {
    return this.panel.host.isConnected;
  }

  start(): void {
    if (this.active) {
      return;
    }
    this.panel.show(null);
    document.documentElement.append(this.panel.host);
    window.addEventListener('mousemove', this.onMove, true);
    window.addEventListener('mouseover', this.onMove, true);
    window.addEventListener('wheel', this.onWheel, {
      capture: true,
      passive: false,
    });
    window.addEventListener('scroll', this.schedule, true);
    window.addEventListener('resize', this.schedule);
    window.addEventListener('blur', this.onBlur);
    BLOCKED_EVENTS.forEach((type) =>
      window.addEventListener(type, this.onBlocked, {
        capture: true,
        passive: false,
      }),
    );
    this.redraw();
  }

  stop(): void {
    if (!this.active && !this.locked && !this.hovered) {
      return;
    }
    window.removeEventListener('mousemove', this.onMove, true);
    window.removeEventListener('mouseover', this.onMove, true);
    window.removeEventListener('wheel', this.onWheel, true);
    window.removeEventListener('scroll', this.schedule, true);
    window.removeEventListener('resize', this.schedule);
    window.removeEventListener('blur', this.onBlur);
    BLOCKED_EVENTS.forEach((type) =>
      window.removeEventListener(type, this.onBlocked, true),
    );
    cancelAnimationFrame(this.frame);
    this.panel.renderFiltered([]);
    this.panel.clearSampledPixel();
    this.panel.host.remove();
    this.hovered = this.locked = null;
    this.point = null;
    this.children = [];
    this.callbacks.onPreview(null);
    this.callbacks.onClose();
  }

  refresh(): void {
    if (!this.active) {
      return;
    }
    if (this.locked && this.locked.isConnected) {
      this.lock(this.locked, this.children);
    } else {
      this.redraw();
    }
  }

  private ours(e: Event): boolean {
    return e.composedPath().includes(this.panel.host);
  }

  private onMove = (e: MouseEvent): void => {
    if (this.locked || this.ours(e)) {
      return;
    }
    this.point = {x: e.clientX, y: e.clientY};
    this.schedule();
  };

  private onBlur = (): void => {
    setTimeout(() => {
      const frame = document.activeElement;
      if (
        this.active &&
        !this.locked &&
        (frame instanceof HTMLIFrameElement || frame instanceof HTMLFrameElement) &&
        isPickable(frame)
      ) {
        frame.blur();
        this.lock(frame, []);
      }
    });
  };

  private onBlocked = (e: Event): void => {
    if (this.ours(e)) {
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'click' && e instanceof MouseEvent) {
      const element = document.elementFromPoint(e.clientX, e.clientY);
      if (isPickable(element)) {
        this.lock(element, []);
        void this.panel.samplePixel(e.clientX, e.clientY);
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.locked || this.ours(e) || e.deltaY === 0) {
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.deltaY < 0) {
      this.parent();
    } else {
      this.child();
    }
  };

  private schedule = (): void => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.redraw());
  };

  private drawFilteredBoxes(): void {
    const items: Array<{rect: DOMRect; label: string}> = [];
    for (const rule of this.callbacks.getRules()) {
      const label = ruleLabel(rule);
      for (const el of matchElements(rule.selector)) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          items.push({rect, label});
        }
      }
    }
    this.panel.renderFiltered(items);
  }

  private redraw(): void {
    if (!this.locked && this.point) {
      const element = document.elementFromPoint(this.point.x, this.point.y);
      this.hovered = isPickable(element) ? element : null;
    }
    this.drawFilteredBoxes();
    const element = this.locked ?? this.hovered;
    this.panel.showColor(
      element?.isConnected ? inspectElementBg(element) : null,
      element?.isConnected ? inspectElementTextHex(element) : null,
    );
    this.panel.highlight(
      element?.isConnected ? element.getBoundingClientRect() : null,
    );
  }

  private conflictFor(element: Element): RuleConflict {
    return findRuleConflict(
      element,
      this.callbacks.getRules(),
      matchElements,
      isAncestor,
    );
  }

  private lock(element: Element, children: Element[]): void {
    this.callbacks.onPreview(null);
    this.locked = element;
    this.children = children;
    this.selector = buildSelector(element, uniqueIn(element));
    const rect = element.getBoundingClientRect();
    this.panel.show({
      selector: this.selector,
      info: `<${element.tagName.toLowerCase()}> ${Math.round(rect.width)}×${Math.round(rect.height)}`,
      canParent: isPickable(element.parentElement),
      canChild: children.length > 0 || element.firstElementChild != null,
      conflict: this.conflictFor(element),
    });
    this.redraw();
  }

  private parent(): void {
    const parent = this.locked?.parentElement ?? null;
    if (this.locked && isPickable(parent)) {
      this.lock(parent, [...this.children, this.locked]);
    }
  }

  private child(): void {
    const next =
      this.children[this.children.length - 1] ??
      this.locked?.firstElementChild ??
      null;
    if (next) {
      this.lock(next, this.children.slice(0, -1));
    }
  }

  // Stacks on the element's current rule, so invert then darken (x3) reaches black
  private rule(action: ElementAction, conflict: RuleConflict): ElementRule {
    const current = conflict.kind === 'same' ? conflict.rules[conflict.rules.length - 1] : undefined;
    return {selector: this.selector, ...stackRule(current, action), createdAt: Date.now()};
  }

  private preview(action: ElementAction | null): void {
    if (!this.locked || !action) {
      this.callbacks.onPreview(null);
      return;
    }
    const conflict = this.conflictFor(this.locked);
    if (conflict.kind === 'child' || conflict.kind === 'parent') {
      this.callbacks.onPreview(null);
      return;
    }
    const replaceSelectors =
      conflict.kind === 'same' ? conflict.rules.map((r) => r.selector) : [];
    this.callbacks.onPreview(this.rule(action, conflict), replaceSelectors);
  }

  private save(action: ElementAction): void {
    if (!this.locked) {
      return;
    }
    const conflict = this.conflictFor(this.locked);
    if (conflict.kind === 'child' || conflict.kind === 'parent') {
      return;
    }
    const replaceSelectors =
      conflict.kind === 'same' ? conflict.rules.map((r) => r.selector) : [];
    const rule = this.rule(action, conflict);
    this.stop();
    this.callbacks.onSave(rule, replaceSelectors);
  }

  private removeLocked(): void {
    if (!this.locked) {
      return;
    }
    const conflict = this.conflictFor(this.locked);
    if (conflict.kind === 'same') {
      this.callbacks.onRemove(conflict.rules.map((r) => r.selector));
    }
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

export function createElementPickerFeature(): OledFeature {
  let rules: ElementRule[] = [];
  let preview: ElementRule | null = null;
  let previewReplace = new Set<string>();
  let style: ReturnType<typeof createPageStyle> | null = null;
  let picker: ElementPicker | null = null;
  let probe: DocumentFragment | null = null;
  let ready = Promise.resolve();
  let storageKey = '';
  let enabled = false;
  let listenersAttached = false;
  let initialized = false;

  function isValidSelector({selector}: ElementRule): boolean {
    try {
      probe ??= document.createDocumentFragment();
      probe.querySelector(selector);
      return true;
    } catch {
      return false;
    }
  }

  function render(): void {
    if (typeof document === 'undefined') {
      return;
    }
    const base =
      preview && previewReplace.size > 0
        ? removeRulesBySelectors(rules, previewReplace)
        : rules;
    const all = enabled ? (preview ? upsertRule(base, preview) : base) : [];
    style ??= createPageStyle('element-rules');
    style.set(rulesCSS(all.filter(isValidSelector)).join('\n'));
  }
  function persist(): void {
    if (!storageKey) {
      return;
    }
    (rules.length === 0
      ? removeValue(storageKey)
      : setValue(storageKey, rules)
    ).catch(() => undefined);
  }

  function save(rule: ElementRule, replaceSelectors: readonly string[]): void {
    const cleaned =
      replaceSelectors.length > 0
        ? removeRulesBySelectors(rules, new Set(replaceSelectors))
        : rules;
    rules = upsertRule(cleaned, rule);
    render();
    persist();
  }

  function remove(selectors: readonly string[]): void {
    if (selectors.length === 0) {
      return;
    }
    rules = removeRulesBySelectors(rules, new Set(selectors));
    preview = null;
    previewReplace.clear();
    render();
    persist();
    picker?.refresh();
  }

  function onPickerKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      picker?.stop();
    }
  }

  function pick(): void {
    if (!enabled || !isContextValid()) {
      return;
    }
    picker ??= new ElementPicker({
      getRules: () => rules,
      onSave: save,
      onRemove: remove,
      onPreview(rule, replaceSelectors = []) {
        preview = rule;
        previewReplace = new Set(replaceSelectors);
        render();
      },
      onClose() {
        document.removeEventListener('keydown', onPickerKey, true);
      },
    });
    if (!picker.active) {
      picker.start();
      document.addEventListener('keydown', onPickerKey, true);
    }
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (
      enabled &&
      isContextValid() &&
      e.altKey &&
      e.shiftKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      e.code === 'KeyW' &&
      !e.repeat &&
      !isTyping(e)
    ) {
      e.preventDefault();
      e.stopPropagation();
      ready.then(pick);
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
    name: ELEMENT_RULES_FEATURE,
    init() {
      if (
        initialized ||
        typeof document === 'undefined' ||
        !(document.documentElement instanceof HTMLElement)
      ) {
        return;
      }
      initialized = true;
      storageKey = elementRulesKey();
      let changed = false;
      onValueChange(storageKey, (value) => {
        changed = true;
        rules = normalizeRules(value);
        render();
        picker?.refresh();
      });
      ready = getValue<unknown>(storageKey, null)
        .then((stored) => {
          if (!changed && stored != null) {
            rules = normalizeRules(stored);
            render();
          }
        })
        .catch(() => undefined);
      return ready;
    },
    setEnabled(next: boolean) {
      enabled = next;
      setListeners(next);
      if (!next) {
        picker?.stop();
        preview = null;
        previewReplace.clear();
      }
      render();
    },
    async handle(action: string) {
      await ready;
      if (enabled && action === 'pick') {
        pick();
      }
    },
  };
}

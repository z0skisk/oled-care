import {t} from '../shared/i18n';

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

export function resetItemButton(
  enabled: boolean,
  onReset: () => void,
): HTMLButtonElement {
  const btn = el('button', 'reset-item', '↺');
  btn.title = t('reset_item', 'Reset to default');
  btn.disabled = !enabled;
  btn.addEventListener('click', onReset);
  return btn;
}

export function withResetRow(
  main: HTMLElement,
  resetEnabled: boolean,
  onReset: () => void,
): HTMLDivElement {
  const row = el('div', 'control-row');
  main.classList.add('control-row__main');
  row.append(main, resetItemButton(resetEnabled, onReset));
  return row;
}

export function switchPair(options: {
  leftLabel: string;
  rightLabel: string;
  active: 'left' | 'right';
  leftDisabled?: boolean;
  rightDisabled?: boolean;
  className?: string;
  onSelect(side: 'left' | 'right'): void;
}): HTMLDivElement {
  const wrap = el(
    'div',
    options.className ? `switch-pair ${options.className}` : 'switch-pair',
  );
  const left = el(
    'button',
    options.active === 'left' ? 'active' : '',
    options.leftLabel,
  );
  const right = el(
    'button',
    options.active === 'right' ? 'active' : '',
    options.rightLabel,
  );
  left.disabled = Boolean(options.leftDisabled);
  right.disabled = Boolean(options.rightDisabled);
  left.addEventListener('click', () => options.onSelect('left'));
  right.addEventListener('click', () => options.onSelect('right'));
  wrap.append(left, right);
  return wrap;
}

export function sliderControl(options: {
  label: string;
  title?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  offValue?: number;
  isSiteOverride?: boolean;
  canReset?: boolean;
  onChange(next: number, commit: boolean): void;
  onReset?: () => void;
}): HTMLDivElement {
  const root = el('div', 'slider');
  if (options.title) {
    root.title = options.title;
  }

  const top = el('div', 'slider__top');
  const labelEl = el('span', 'slider__label', options.label);
  top.append(labelEl);

  if (options.isSiteOverride) {
    const note = el('span', 'slider__note', 'site');
    note.title = t('site_value', "This site's own value");
    top.append(note);
  }

  const formatVal = (v: number) =>
    v === options.offValue ? t('off', 'off').toLowerCase() : `${v}%`;
  const valEl = el('span', 'slider__value', formatVal(options.value));
  top.append(valEl);

  if (options.onReset) {
    top.append(resetItemButton(Boolean(options.canReset), options.onReset));
  }

  const range = el('input');
  range.type = 'range';
  range.min = String(options.min);
  range.max = String(options.max);
  range.step = String(options.step);
  range.value = String(options.value);

  const syncVisual = (v: number) => {
    const pct = ((v - options.min) / (options.max - options.min)) * 100;
    range.style.setProperty('--fill', `${pct}%`);
    valEl.textContent = formatVal(v);
  };
  syncVisual(options.value);

  range.addEventListener('input', () => {
    const next = Number(range.value);
    syncVisual(next);
    options.onChange(next, false);
  });

  range.addEventListener('change', () => {
    const next = Number(range.value);
    syncVisual(next);
    options.onChange(next, true);
  });

  root.append(top, range);
  return root;
}

export function checkboxControl(options: {
  label: string;
  title?: string;
  checked: boolean;
  disabled?: boolean;
  isSiteOverride?: boolean;
  onChange(checked: boolean): void;
}): HTMLButtonElement {
  const btn = el(
    'button',
    `toggle-row ${options.checked ? 'toggle-row--on' : 'toggle-row--off'}`,
  );
  btn.setAttribute('aria-pressed', String(options.checked));
  if (options.disabled) {
    btn.disabled = true;
  }
  if (options.title) {
    btn.title = options.title;
  }
  btn.addEventListener('click', () => options.onChange(!options.checked));

  const text = el('span', 'toggle-btn__text', options.label);
  if (options.isSiteOverride) {
    text.append(el('span', 'slider__badge', '• site'));
  }
  const pill = el('span', 'pill');
  pill.append(el('span', 'pill__knob'));
  btn.append(text, pill);
  return btn;
}

export function colorControl(options: {
  label: string;
  value: string;
  isSiteOverride?: boolean;
  canReset: boolean;
  onChange(hex: string, commit: boolean): void;
  onReset(): void;
}): HTMLDivElement {
  const root = el('div', 'color-ctrl');
  const head = el('div', 'color-ctrl__head');
  const labelWrap = el('span', 'color-ctrl__label', options.label);
  if (options.isSiteOverride) {
    labelWrap.append(el('span', 'slider__badge', '• site'));
  }
  head.append(labelWrap);

  const row = el('div', 'color-ctrl__row');
  const input = el('input', 'color-ctrl__swatch');
  input.type = 'color';
  input.value = options.value;

  const hexEl = el('span', 'color-ctrl__hex', options.value);
  input.addEventListener('input', () => {
    const next = input.value.toLowerCase();
    hexEl.textContent = next;
    options.onChange(next, false);
  });
  input.addEventListener('change', () => {
    const next = input.value.toLowerCase();
    hexEl.textContent = next;
    options.onChange(next, true);
  });

  row.append(input, hexEl, resetItemButton(options.canReset, options.onReset));
  root.append(head, row);
  return root;
}

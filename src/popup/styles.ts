export const PANEL_CSS = `
:host, :root {
  --bg: #000000;
  --bg-hover: #161616;
  --bg-active: #202020;
  --border: #2c2c2c;
  --border-dim: #222222;
  --divider: #1a1a1a;
  --text: #c2c2c2;
  --text-soft: #9e9e9e;
  --text-hover: #dcdcdc;
  --muted: #808080;
  --track: #2c2c2c;
  --track-fill: #787878;
  --ok: #4cd964;
  --warn: #e96c4c;
  --danger: #db4245;
}

* {
  box-sizing: border-box;
}

.app {
  display: flex;
  flex-direction: column;
  padding: 0;
  background: var(--bg);
  color: var(--text-soft);
}

.group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px 10px;
}

.section-title {
  font-size: 11px;
  line-height: 14px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #8c8c8c;
}

.mode-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mode-row__label {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--text-soft);
}

.group + .group {
  border-top: 1px solid var(--divider);
}

button {
  font: inherit;
  color: var(--text-soft);
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 0;
  cursor: pointer;
  height: 24px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

button:hover:not(:disabled) {
  background: var(--bg-hover);
  border-color: #555555;
  color: var(--text-hover);
}

button:disabled {
  color: #444444;
  border-color: #1c1c1c;
  cursor: default;
}

.header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--divider);
}

.header--drag {
  cursor: move;
  touch-action: none;
}

.header__close {
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  background: transparent;
  font-size: 16px;
  line-height: 1;
  color: #7a7a7a;
}

.header__close:hover:not(:disabled) {
  color: var(--text-hover);
  background: transparent;
}

.brand {
  flex: 1 1 auto;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--text);
}

.switch-pair {
  display: inline-flex;
  border: 1px solid var(--border);
}

.switch-pair > button {
  border: none;
  height: 22px;
  padding: 0 8px;
  min-width: 36px;
  background: var(--bg);
  color: var(--muted);
}

.switch-pair > button + button {
  border-left: 1px solid var(--border);
}

.switch-pair > button.active {
  background: var(--bg-active);
  color: var(--text);
  font-weight: 600;
}

.switch-pair > button:hover:not(:disabled):not(.active) {
  background: #121212;
  color: var(--text-soft);
}

.site-btn {
  width: 100%;
  height: 26px;
  justify-content: center;
  text-align: center;
  padding: 0 8px;
  gap: 6px;
  font-weight: 600;
  background: var(--bg);
  border-color: var(--border);
  color: var(--text);
}

.site-btn:hover:not(:disabled) {
  border-color: #4a4a4a;
  background: #121212;
}

.site-btn--off {
  color: var(--muted);
}

.site-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}

.site-dot--on {
  background: var(--ok);
}

.site-dot--off {
  background: var(--danger);
}

.site-dot--warn {
  background: var(--warn);
}

.site-btn__host {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scope-switch {
  display: flex;
  width: 100%;
}

.scope-switch > button {
  flex: 1 1 0;
}

.control-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.control-row__main {
  flex: 1 1 auto;
  min-width: 0;
}

.reset-item {
  flex: none;
  width: 16px;
  height: 16px;
  padding: 0;
  border: none;
  background: transparent;
  font-size: 12px;
  line-height: 1;
  color: #8c8c8c;
}

.reset-item:hover:not(:disabled) {
  color: var(--text-hover);
  background: transparent;
}

.reset-item:disabled {
  color: #3a3a3a;
  opacity: 1;
  cursor: default;
}

.toggle-row {
  width: 100%;
  height: 24px;
  border: none;
  background: transparent;
  padding: 0 2px;
  justify-content: space-between;
  gap: 8px;
}

.toggle-row:hover:not(:disabled) {
  background: #121212;
  color: var(--text-hover);
}

.toggle-row--on {
  color: var(--text);
}

.toggle-row--off {
  color: var(--muted);
}

.toggle-btn__text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
}

.pill {
  width: 28px;
  height: 14px;
  border-radius: 999px;
  background: #1e1e1e;
  border: 1px solid #363636;
  position: relative;
  flex: none;
  transition: background 120ms, border-color 120ms;
}

.pill__knob {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #666666;
  position: absolute;
  top: 1px;
  left: 1px;
  transition: transform 120ms, background 120ms;
}

.toggle-row--on .pill {
  background: #363636;
  border-color: #555555;
}

.toggle-row--on .pill__knob {
  transform: translateX(14px);
  background: #c2c2c2;
}

.color-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.color-ctrl {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.color-ctrl__head {
  display: flex;
  align-items: center;
  font-size: 11px;
  line-height: 13px;
  color: var(--muted);
}

.color-ctrl__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.color-ctrl__row {
  display: flex;
  align-items: center;
  gap: 5px;
}

.color-ctrl__swatch {
  width: 16px;
  height: 16px;
  padding: 0;
  border: 1px solid #3a3a3a;
  background: transparent;
  cursor: pointer;
  flex: none;
}

.color-ctrl__swatch::-webkit-color-swatch-wrapper {
  padding: 0;
}

.color-ctrl__swatch::-webkit-color-swatch {
  border: none;
}

.color-ctrl__swatch::-moz-color-swatch {
  border: none;
}

.color-ctrl__hex {
  flex: 1 1 auto;
  min-width: 0;
  font-family: ui-monospace, monospace;
  font-size: 11px;
  color: var(--text-soft);
}

.slider {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.slider__top {
  display: flex;
  align-items: baseline;
  gap: 5px;
}

.slider__label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-soft);
}

.slider__badge,
.slider__note {
  color: var(--muted);
  font-size: 11px;
  flex: none;
}

.slider__badge {
  margin-left: 4px;
}

.slider__value {
  color: var(--text);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  min-width: 30px;
  text-align: right;
  flex: none;
}

input[type="range"] {
  -webkit-appearance: none;
  appearance: none;
  display: block;
  width: 100%;
  height: 14px;
  margin: 0;
  background: transparent;
  cursor: pointer;
  --fill: 0%;
}

input[type="range"]:focus {
  outline: none;
}

input[type="range"]::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(to right, var(--track-fill) 0 var(--fill), var(--track) var(--fill) 100%);
}

input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 12px;
  height: 12px;
  margin-top: -4px;
  border: none;
  border-radius: 50%;
  background: #b8b8b8;
}

input[type="range"]:focus-visible::-webkit-slider-thumb {
  box-shadow: 0 0 0 2px #666666;
}

input[type="range"]::-moz-range-track {
  height: 4px;
  border-radius: 2px;
  background: var(--track);
}

input[type="range"]::-moz-range-progress {
  height: 4px;
  border-radius: 2px;
  background: var(--track-fill);
}

input[type="range"]::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border: none;
  border-radius: 50%;
  background: #b8b8b8;
}

.action-row {
  display: flex;
  gap: 5px;
}

.action-row > button {
  flex: 1 1 0;
  height: 26px;
  padding: 0 4px;
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hint {
  color: var(--muted);
  font-size: 11px;
}

.hint--warn {
  color: var(--danger);
}

.rule-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 112px;
  overflow-y: auto;
}

.rule-item {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.rule-item__selector {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: ui-monospace, monospace;
  font-size: 11px;
  direction: rtl;
  text-align: left;
  color: var(--text-soft);
}

.rule-item__action {
  flex: none;
  color: var(--muted);
  font-size: 11px;
}

.btn-remove {
  flex: none;
  width: 20px;
  height: 20px;
  padding: 0;
  color: var(--danger);
}

.btn-small {
  height: 20px;
  padding: 0 6px;
  font-size: 11px;
}

.footer-reset {
  width: 100%;
  height: 24px;
  border-color: var(--border-dim);
  color: var(--muted);
  font-size: 11px;
}

.footer-reset:hover:not(:disabled) {
  color: var(--text-hover);
  border-color: #555555;
}

.backup-row {
  display: flex;
  gap: 5px;
}

.backup-row > button {
  flex: 1 1 0;
}

.import-box {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.import-text {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
  background: var(--bg);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 3px;
  padding: 4px 6px;
  font: 11px/1.3 ui-monospace, monospace;
}

.import-actions {
  display: flex;
  justify-content: flex-end;
  gap: 5px;
}

.mode-bar {
  flex: 1 1 auto;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 3px;
}

.mode-bar__btn {
  height: 24px;
  padding: 0 2px;
  font-size: 11px;
  color: var(--muted);
  border-color: var(--border-dim);
}

.mode-bar__btn.is-active {
  color: var(--text);
  border-color: var(--border);
  background: var(--surface);
}

.schedule-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.schedule-time {
  flex: 1 1 0;
  height: 24px;
  background: var(--bg);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 3px;
  padding: 0 6px;
  font: 11px/1 ui-monospace, monospace;
  color-scheme: dark;
}

.header__icon {
  width: 24px;
  height: 24px;
  padding: 0;
  font-size: 13px;
  line-height: 1;
}

.header__back {
  height: 24px;
  padding: 0 7px;
  font-size: 11px;
}

.brand--sub {
  margin-left: 4px;
}

.field-label {
  font-size: 11px;
  color: var(--muted);
}

.lang-bar {
  flex: 1 1 auto;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 3px;
}

.switch--full {
  width: 100%;
}

.switch--full > button {
  flex: 1 1 0;
}

.tool-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tool-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 3px;
  width: 100%;
  height: auto;
  padding: 7px 8px;
  text-align: left;
  border-color: var(--border-dim);
  background: var(--bg);
}

.tool-card:hover:not(:disabled) {
  border-color: #555555;
  background: var(--bg-hover);
}

.tool-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.tool-card__title {
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
}

.tool-card__kbd {
  font-family: ui-monospace, monospace;
  font-size: 10px;
  color: var(--muted);
  border: 1px solid var(--border-dim);
  padding: 1px 4px;
  border-radius: 2px;
}

.tool-card__desc {
  color: var(--muted);
  font-size: 11px;
  line-height: 1.35;
  white-space: normal;
}
`;

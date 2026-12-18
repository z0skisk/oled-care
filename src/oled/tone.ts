import {CEILING_CHANNEL, FLOOR_CHANNEL, TEXT_CHANNEL} from '../shared/defaults';
import {resolveLevel} from '../shared/scope';
import {
  getValues,
  globalKey,
  isContextValid,
  onValuesChange,
  siteChannelKey,
} from '../shared/storage';
import {topHost} from '../shared/url';

export type RGBTuple = [number, number, number];
export type ToneMapFn = (rgb: RGBTuple, alpha?: number) => RGBTuple;

const KNEE = 0.55;
const KNEE_WIDTH = 0.2;
const IDENTITY_END = KNEE - KNEE_WIDTH / 2;
const MIN_SLOPE = 0.1;

function clampStrength(strength: number): number {
  return Math.min(Math.max(strength, 0), 100) / 100;
}

export function floorBlack(strength: number): number {
  return 0.42 * clampStrength(strength);
}

export function floorEnd(strength: number): number {
  return 0.78 * clampStrength(strength);
}

export function floorCurve(strength: number): (v: number) => number {
  const black = floorBlack(strength);
  const end = floorEnd(strength);
  const d = end - black;
  return (v: number) => {
    if (v >= end) {
      return v;
    }
    if (v <= black) {
      return 0;
    }
    const t = (v - black) / d;
    const t2 = t * t;
    const t3 = t2 * t;
    return end * (3 * t2 - 2 * t3) + d * (t3 - t2);
  };
}

export function ceilingSlope(strength: number): number {
  return 1 - (1 - MIN_SLOPE) * clampStrength(strength);
}

export function ceilingCurve(strength: number): (x: number) => number {
  const m = ceilingSlope(strength);
  return (x: number) => {
    if (x <= IDENTITY_END || m === 1) {
      return x;
    }
    if (x < KNEE + KNEE_WIDTH / 2) {
      return x + ((m - 1) * (x - IDENTITY_END) ** 2) / (2 * KNEE_WIDTH);
    }
    return KNEE + m * (x - KNEE);
  };
}

export function toneMapper(floor: number, ceiling: number): ToneMapFn | null {
  if (!(floor > 0) && !(ceiling > 0)) {
    return null;
  }
  const lift = floor > 0 ? floorCurve(floor) : null;
  const compress = ceiling > 0 ? ceilingCurve(ceiling) : null;
  return ([r, g, b]: RGBTuple, alpha = 1): RGBTuple => {
    let gain = 1;
    if (lift) {
      const v = Math.max(r, g, b) / 255;
      if (alpha > 0 && alpha < 1) {
        const vEff = v * alpha;
        const lifted = lift(vEff);
        gain = vEff > 0 ? Math.min(1, lifted / vEff) : 1;
      } else {
        gain = v > 0 ? lift(v) / v : 1;
      }
    }
    if (compress) {
      const l = ((0.2126 * r + 0.7152 * g + 0.0722 * b) * gain) / 255;
      if (l > 0) {
        gain *= compress(l) / l;
      }
    }
    if (gain === 1) {
      return [r, g, b];
    }
    return [
      Math.min(255, Math.max(0, Math.round(r * gain))),
      Math.min(255, Math.max(0, Math.round(g * gain))),
      Math.min(255, Math.max(0, Math.round(b * gain))),
    ];
  };
}

let mapper: ToneMapFn | null = null;
let textMapper: ToneMapFn | null = null;
let cacheKey = '';
const listeners: Array<() => void> = [];
let initialized = false;

export function applyOledTone(
  rgb: RGBTuple,
  mode: number,
  foreground: boolean,
  alpha = 1,
): RGBTuple {
  const map = mode === 1 ? (foreground ? textMapper : mapper) : null;
  return map ? map(rgb, alpha) : rgb;
}

export function oledToneCacheKey(): string {
  return cacheKey;
}

export function onOledToneChange(callback: () => void): () => void {
  listeners.push(callback);
  return () => {
    const idx = listeners.indexOf(callback);
    if (idx >= 0) {
      listeners.splice(idx, 1);
    }
  };
}

function isWebPage(): boolean {
  return (
    typeof document !== 'undefined' &&
    isContextValid() &&
    typeof chrome !== 'undefined' &&
    Boolean(chrome.storage?.local) &&
    !/-extension:$/.test(location.protocol)
  );
}

export function initOledTone(): void {
  if (initialized || !isWebPage()) {
    return;
  }
  initialized = true;

  const host = topHost();
  const channels = [FLOOR_CHANNEL, CEILING_CHANNEL, TEXT_CHANNEL];
  const keys = channels.flatMap((ch) => [
    globalKey(ch),
    siteChannelKey(ch, host),
  ]);
  const values: Record<string, unknown> = {};
  const changed = new Set<string>();

  const update = () => {
    const [floor, ceiling, text] = channels.map(
      (ch) => resolveLevel(values[globalKey(ch)], values[siteChannelKey(ch, host)], ch).value,
    );
    const key = floor > 0 || ceiling > 0 || text > 0 ? `oled:${floor}:${ceiling}:${text}` : '';
    if (key === cacheKey) {
      return;
    }
    cacheKey = key;
    mapper = toneMapper(floor, ceiling);
    textMapper = toneMapper(0, text);
    listeners.forEach((listener) => listener());
  };

  onValuesChange(keys, (changes) => {
    for (const key of Object.keys(changes)) {
      changed.add(key);
      values[key] = changes[key];
    }
    update();
  });

  getValues(keys).then((stored) => {
    for (const key of keys) {
      if (!changed.has(key)) {
        values[key] = stored[key];
      }
    }
    update();
  });
}

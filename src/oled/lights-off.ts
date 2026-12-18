import {
  LIGHTS_OFF_FEATURE,
  LIGHTS_OFF_OPACITY_DEFAULT,
  LIGHTS_OFF_OPACITY_KEY,
  LIGHTS_OFF_OPACITY_MAX,
  LIGHTS_OFF_OPACITY_MIN,
  LIT_ATTRIBUTE,
} from '../shared/defaults';
import {getValue, onValueChange} from '../shared/storage';
import type {OledFeature} from './controller';

export interface SimpleRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MediaCandidate<T> {
  item: T;
  rect: SimpleRect;
  playing: boolean;
}

const MIN_VISIBLE_AREA = 120 * 90;
const VIDEO_EMBED =
  /youtube|youtu\.be|vimeo|dailymotion|twitch|player|video|embed|stream/i;
const LARGE_IFRAME = {width: 480, height: 270};
const ROOT_ID = 'oled-lights-off';
const REPICK_INTERVAL_MS = 500;

export function visibleArea(
  rect: SimpleRect,
  viewWidth: number,
  viewHeight: number,
): number {
  const width =
    Math.min(rect.left + rect.width, viewWidth) - Math.max(rect.left, 0);
  const height =
    Math.min(rect.top + rect.height, viewHeight) - Math.max(rect.top, 0);
  return width > 0 && height > 0 ? width * height : 0;
}

export function pickMain<T>(
  candidates: readonly MediaCandidate<T>[],
  viewWidth: number,
  viewHeight: number,
): T | null {
  let best: {item: T; playing: boolean; area: number} | null = null;
  for (const {item, rect, playing} of candidates) {
    const area = visibleArea(rect, viewWidth, viewHeight);
    if (area < MIN_VISIBLE_AREA) {
      continue;
    }
    if (
      !best ||
      (playing && !best.playing) ||
      (playing === best.playing && area > best.area)
    ) {
      best = {item, playing, area};
    }
  }
  return best ? best.item : null;
}

export function holeRects(
  hole: SimpleRect | null,
  viewWidth: number,
  viewHeight: number,
): [SimpleRect, SimpleRect, SimpleRect, SimpleRect] {
  const empty: SimpleRect = {left: 0, top: 0, width: 0, height: 0};
  const left = hole ? Math.max(0, Math.round(hole.left)) : 0;
  const top = hole ? Math.max(0, Math.round(hole.top)) : 0;
  const right = hole
    ? Math.min(viewWidth, Math.round(hole.left + hole.width))
    : 0;
  const bottom = hole
    ? Math.min(viewHeight, Math.round(hole.top + hole.height))
    : 0;
  if (right <= left || bottom <= top) {
    return [
      {left: 0, top: 0, width: viewWidth, height: viewHeight},
      empty,
      empty,
      empty,
    ];
  }
  return [
    {left: 0, top: 0, width: viewWidth, height: top},
    {left: 0, top: bottom, width: viewWidth, height: viewHeight - bottom},
    {left: 0, top, width: left, height: bottom - top},
    {left: right, top, width: viewWidth - right, height: bottom - top},
  ];
}

export function normalizeOpacity(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(
        Math.max(value, LIGHTS_OFF_OPACITY_MIN),
        LIGHTS_OFF_OPACITY_MAX,
      )
    : LIGHTS_OFF_OPACITY_DEFAULT;
}

function isVideoIframe(
  frame: HTMLIFrameElement,
  width: number,
  height: number,
): boolean {
  return (
    VIDEO_EMBED.test(frame.src) ||
    (width >= LARGE_IFRAME.width && height >= LARGE_IFRAME.height)
  );
}

function isPlaying(video: HTMLVideoElement): boolean {
  return (
    !video.paused &&
    !video.ended &&
    video.readyState > HTMLMediaElement.HAVE_CURRENT_DATA
  );
}

function findMainVideo(): Element | null {
  const candidates: Array<MediaCandidate<Element>> = [];
  for (const element of document.querySelectorAll('video, iframe')) {
    const rect = element.getBoundingClientRect();
    if (
      element instanceof HTMLIFrameElement &&
      !isVideoIframe(element, rect.width, rect.height)
    ) {
      continue;
    }
    const playing = element instanceof HTMLVideoElement && isPlaying(element);
    candidates.push({item: element, rect, playing});
  }
  return pickMain(candidates, window.innerWidth, window.innerHeight);
}

function isTargetValid(target: Element | null): target is Element {
  if (!target?.isConnected) {
    return false;
  }
  return (
    visibleArea(
      target.getBoundingClientRect(),
      window.innerWidth,
      window.innerHeight,
    ) > 0
  );
}

function isTyping(e: KeyboardEvent): boolean {
  const element = e.composedPath()[0];
  return (
    element instanceof HTMLElement &&
    (element.isContentEditable ||
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLSelectElement)
  );
}

export function createLightsOffFeature(): OledFeature {
  let opacity = LIGHTS_OFF_OPACITY_DEFAULT;
  let root: HTMLDivElement | null = null;
  let panes: HTMLDivElement[] = [];
  let target: Element | null = null;
  let frame = 0;
  let lastPick = 0;
  let lastLayout = '';
  let lastColor = '';
  let lastHidden = false;
  let enabled = false;
  let listenersAttached = false;
  let initialized = false;

  function setTarget(next: Element | null): void {
    if (next === target) {
      return;
    }
    target?.removeAttribute(LIT_ATTRIBUTE);
    target = next;
    target?.setAttribute(LIT_ATTRIBUTE, '');
  }

  function createOverlay(): HTMLDivElement {
    const overlay = document.createElement('div');
    overlay.id = ROOT_ID;
    overlay.style.cssText =
      'all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483646;';
    const shadow = overlay.attachShadow({mode: 'closed'});
    panes = [0, 1, 2, 3].map(() => {
      const pane = document.createElement('div');
      pane.style.cssText =
        'position: fixed; pointer-events: auto; cursor: pointer; background-color: transparent;';
      pane.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        turnOff();
      });
      shadow.append(pane);
      return pane;
    });
    return overlay;
  }

  function layout(now: number): void {
    if (!root) {
      return;
    }
    const hidden = document.fullscreenElement != null;
    if (hidden !== lastHidden) {
      lastHidden = hidden;
      root.style.display = hidden ? 'none' : 'block';
    }
    const color = `rgba(0, 0, 0, ${opacity / 100})`;
    if (color !== lastColor) {
      lastColor = color;
      panes.forEach((pane) => (pane.style.backgroundColor = color));
    }
    if (!isTargetValid(target) && now - lastPick > REPICK_INTERVAL_MS) {
      lastPick = now;
      setTarget(findMainVideo());
    }
    const hole = isTargetValid(target) ? target.getBoundingClientRect() : null;
    const rects = holeRects(hole, window.innerWidth, window.innerHeight);
    const key = JSON.stringify(rects);
    if (key !== lastLayout) {
      lastLayout = key;
      rects.forEach((r, i) =>
        Object.assign(panes[i].style, {
          left: `${r.left}px`,
          top: `${r.top}px`,
          width: `${r.width}px`,
          height: `${r.height}px`,
        }),
      );
    }
    frame = requestAnimationFrame(layout);
  }

  function turnOn(): void {
    if (!enabled || root || !(document.documentElement instanceof HTMLElement)) {
      return;
    }
    root = createOverlay();
    document.documentElement.append(root);
    lastPick = -Infinity;
    lastLayout = '';
    lastColor = '';
    lastHidden = false;
    layout(performance.now());
  }

  function turnOff(): void {
    cancelAnimationFrame(frame);
    root?.remove();
    root = null;
    panes = [];
    setTarget(null);
  }

  function toggle(): void {
    if (root) {
      turnOff();
    } else {
      turnOn();
    }
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (!enabled || e.repeat) {
      return;
    }
    if (
      e.code === 'KeyQ' &&
      e.altKey &&
      e.shiftKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !isTyping(e)
    ) {
      e.preventDefault();
      e.stopPropagation();
      toggle();
    } else if (e.key === 'Escape' && root && !document.fullscreenElement) {
      turnOff();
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
    name: LIGHTS_OFF_FEATURE,
    async init() {
      if (initialized || typeof document === 'undefined') {
        return;
      }
      initialized = true;
      onValueChange(LIGHTS_OFF_OPACITY_KEY, (value) => {
        opacity = normalizeOpacity(value);
        lastColor = '';
      });
      opacity = normalizeOpacity(
        await getValue(LIGHTS_OFF_OPACITY_KEY, LIGHTS_OFF_OPACITY_DEFAULT),
      );
      lastColor = '';
    },
    setEnabled(next: boolean) {
      enabled = next;
      setListeners(next);
      if (!next) {
        turnOff();
      }
    },
    handle(action: string) {
      if (!enabled) {
        return;
      }
      if (action === 'toggle') {
        toggle();
      } else if (action === 'on') {
        turnOn();
      } else if (action === 'off') {
        turnOff();
      }
    },
  };
}

import {
  DIM_VIDEO_KEY,
  IMAGE_CHANNEL,
  LIT_ATTRIBUTE,
} from '../shared/defaults';
import {resolveLevel} from '../shared/scope';
import {
  getValues,
  globalKey,
  onValuesChange,
  siteChannelKey,
} from '../shared/storage';
import type {OledFeature} from './controller';
import {createPageStyle} from './page-style';

const REVERSED_MEDIA = ['img', 'svg image'];
const MEDIA = [...REVERSED_MEDIA, 'input[type="image"]'];
const LIT = `:not([${LIT_ATTRIBUTE}], [${LIT_ATTRIBUTE}] *)`;

function mediaCSS(percent: number, video: boolean): string {
  const factor = String(Math.round(percent) / 100);
  const selectors = video ? [...MEDIA, 'video'] : MEDIA;
  return `html :where(${selectors.join(', ')}):where(${LIT}) { filter: brightness(${factor}) !important; }`;
}

export function createBrightnessFeature(): OledFeature {
  const values: Record<string, unknown> = {};
  const style = createPageStyle('brightness');
  let enabled = false;
  let initialized = false;
  let keys: string[] = [];

  function render(): void {
    const host = location.hostname.toLowerCase();
    const images = resolveLevel(
      values[globalKey(IMAGE_CHANNEL)],
      values[siteChannelKey(IMAGE_CHANNEL, host)],
      IMAGE_CHANNEL,
    ).value;
    const css =
      enabled && images < IMAGE_CHANNEL.off
        ? mediaCSS(images, values[DIM_VIDEO_KEY] === true)
        : '';
    style.set(css);
  }

  return {
    name: 'brightness',
    async init() {
      if (
        initialized ||
        typeof document === 'undefined' ||
        !(document.documentElement instanceof HTMLElement)
      ) {
        return;
      }
      initialized = true;
      const host = location.hostname.toLowerCase();
      keys = [
        globalKey(IMAGE_CHANNEL),
        siteChannelKey(IMAGE_CHANNEL, host),
        DIM_VIDEO_KEY,
      ];
      const changed = new Set<string>();
      onValuesChange(keys, (changes) => {
        for (const key of Object.keys(changes)) {
          changed.add(key);
          values[key] = changes[key];
        }
        render();
      });
      const stored = await getValues(keys);
      for (const key of keys) {
        if (!changed.has(key)) {
          values[key] = stored[key];
        }
      }
      render();
    },
    setEnabled(next: boolean) {
      enabled = next;
      render();
    },
    handle() {},
  };
}

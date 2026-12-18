import '../engine/fallback';
import {writeEnabledForHost} from '../engine/cache';
import type {DetectorHint, DynamicThemeFix} from '../engine/definitions';
import {toEngineTheme} from '../engine/definitions';
import {runDarkThemeDetector, stopDarkThemeDetector} from '../engine/detector';
import {createOrUpdateDynamicTheme, removeDynamicTheme} from '../engine/dynamic-theme';
import {initOledTone} from '../oled/tone';
import {isContextValid} from '../shared/storage';
import {BG_MESSAGE, CS_MESSAGE} from '../shared/types';
import type {TabEngineConfig} from '../shared/types';

initOledTone();

const isIFrame = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

let recheckOnLoad: (() => void) | null = null;

function stopDetection(): void {
  stopDarkThemeDetector();
  if (recheckOnLoad) {
    window.removeEventListener('load', recheckOnLoad);
    recheckOnLoad = null;
  }
}

function onDarkThemeDetected(config: TabEngineConfig): void {
  stopDetection();
  // OLED keeps theming a dark page, but gently (see Theme.darkSite)
  const keepTheming = config.theme.style === 'oled';
  if (!keepTheming) {
    removeDynamicTheme();
    writeEnabledForHost(false);
  }
  if (isContextValid()) {
    chrome.runtime
      .sendMessage({type: BG_MESSAGE.DARK_THEME_DETECTED})
      .then(() => keepTheming && requestConfig())
      .catch(() => undefined);
  }
}

// Pages that load their dark styles late are checked once more after load
function detectDarkTheme(config: TabEngineConfig, canRecheck: boolean): void {
  runDarkThemeDetector((hasDarkTheme) => {
    if (hasDarkTheme) {
      onDarkThemeDetected(config);
    } else if (canRecheck && document.readyState !== 'complete') {
      recheckOnLoad = () => {
        recheckOnLoad = null;
        detectDarkTheme(config, false);
      };
      window.addEventListener('load', recheckOnLoad, {once: true});
    }
  }, (config.detectorHints as DetectorHint[] | null) ?? []);
}

const INVERT_STYLE_CLASS = 'oledcare--invert';
const INVERT_CSS = [
  'html { filter: invert(1) hue-rotate(180deg) !important; background-color: #000000 !important; }',
  'img, video, picture, svg image { filter: invert(1) hue-rotate(180deg) !important; }',
].join('\n');

function setInvertPage(on: boolean): void {
  const existing = document.querySelector(`style.${INVERT_STYLE_CLASS}`);
  if (!on) {
    existing?.remove();
    return;
  }
  if (existing) {
    return;
  }
  const style = document.createElement('style');
  style.className = INVERT_STYLE_CLASS;
  style.textContent = INVERT_CSS;
  (document.head || document.documentElement)?.appendChild(style);
}

function applyTabConfig(config: TabEngineConfig | null): void {
  stopDetection();
  if (config?.invertPage) {
    removeDynamicTheme();
    document.querySelector('.darkreader--fallback')?.remove();
    setInvertPage(true);
    writeEnabledForHost(true);
    return;
  }
  setInvertPage(false);
  if (!config || !config.applyEngine) {
    removeDynamicTheme();
    document.querySelector('.darkreader--fallback')?.remove();
    writeEnabledForHost(false);
    return;
  }

  createOrUpdateDynamicTheme(
    toEngineTheme(config.theme, config.darkSite),
    (config.fixes as DynamicThemeFix[] | null) ?? null,
    isIFrame,
  );
  writeEnabledForHost(true);

  if (config.runDetector) {
    detectDarkTheme(config, true);
  }
}

function requestConfig(): void {
  if (!isContextValid()) {
    return;
  }
  chrome.runtime
    .sendMessage({type: BG_MESSAGE.GET_TAB_CONFIG, isIFrame})
    .then((config) => {
      if (config) {
        applyTabConfig(config as TabEngineConfig);
      }
    })
    .catch(() => undefined);
}

if (isContextValid()) {
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === CS_MESSAGE.REFRESH_TAB_CONFIG) {
      requestConfig();
    }
  });
}

window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    requestConfig();
  }
});

requestConfig();

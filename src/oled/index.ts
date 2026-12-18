import {SETTINGS_KEY} from '../shared/defaults';
import {setUiLanguage} from '../shared/i18n';
import {isSiteEnabled, normalizeSettings} from '../shared/scope';
import {getValue, isContextValid, onValueChange} from '../shared/storage';
import {BG_MESSAGE, OLED_MESSAGE} from '../shared/types';
import {createBrightnessFeature} from './brightness';
import {createFeatureController} from './controller';
import {createElementPickerFeature} from './element-picker';
import {createFloatingPanelFeature} from './floating-panel';
import {createLightsOffFeature} from './lights-off';
import {createLogoCoverFeature} from './logo-cover';
import {createSiteFixesFeature} from './site-fixes';

function bootstrap(): void {
  const host = location.hostname.toLowerCase() || null;

  const controller = createFeatureController([
    createLogoCoverFeature(),
    createLightsOffFeature(),
    createBrightnessFeature(),
    createElementPickerFeature(),
    createSiteFixesFeature(),
    createFloatingPanelFeature((feature, action, value) =>
      controller.dispatch(feature, action, value),
    ),
  ]);

  controller.initAll();

  const applySettings = (raw: unknown) => {
    const settings = normalizeSettings(raw);
    setUiLanguage(settings.language);
    controller.setEnabled(isSiteEnabled(settings, host));
  };

  let changed = false;
  onValueChange(SETTINGS_KEY, (value) => {
    changed = true;
    applySettings(value);
  });

  getValue<unknown>(SETTINGS_KEY, null)
    .then((stored) => {
      if (!changed) {
        applySettings(stored);
      }
    })
    .catch(() => undefined);

  if (isContextValid() && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.type !== OLED_MESSAGE) {
        return;
      }
      controller.dispatch(message.feature, message.action, message.value);
    });
  }

  if (window === window.top) {
    window.addEventListener(
      'keydown',
      (e: KeyboardEvent) => {
        if (
          !e.altKey ||
          !e.shiftKey ||
          e.ctrlKey ||
          e.metaKey ||
          e.repeat ||
          !isContextValid()
        ) {
          return;
        }
        const target = e.composedPath()[0];
        if (
          target instanceof HTMLElement &&
          (target.isContentEditable ||
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
        ) {
          return;
        }
        const cmd =
          e.code === 'KeyA'
            ? 'addSite'
            : e.code === 'KeyD'
              ? 'toggle'
              : null;
        if (!cmd) {
          return;
        }
        chrome.runtime
          .sendMessage({type: BG_MESSAGE.FALLBACK_COMMAND, command: cmd})
          .catch(() => undefined);
      },
      true,
    );
  }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  bootstrap();
}

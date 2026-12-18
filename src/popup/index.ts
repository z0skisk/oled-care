import {OLED_MESSAGE} from '../shared/types';
import {mountControlPanel} from './panel';
import {PANEL_CSS} from './styles';

function applyStyles(): void {
  if (typeof CSSStyleSheet !== 'undefined' && Array.isArray(document.adoptedStyleSheets)) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(PANEL_CSS);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return;
  }
  const style = document.createElement('style');
  style.textContent = PANEL_CSS;
  document.head.append(style);
}

applyStyles();

const app = document.getElementById('app');
if (app) {
  const panel = mountControlPanel({
    container: app,
    variant: 'popup',
    async onAction(feature, action, value, closeAfter = false) {
      const tabs = await chrome.tabs.query({active: true, currentWindow: true});
      const tabId = tabs[0]?.id;
      if (tabId != null) {
        await chrome.tabs
          .sendMessage(tabId, {type: OLED_MESSAGE, feature, action, value}, {frameId: 0})
          .catch(() => undefined);
      }
      if (closeAfter) {
        window.close();
      }
    },
  });
  void panel.load();
}

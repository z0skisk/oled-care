import {SETTINGS_KEY} from '../shared/defaults';
import {msUntilScheduleFlip} from '../shared/schedule';
import {
  isSiteEnabled,
  resolveSiteDecision,
  resolveThemeForHost,
  toggleSiteEnabled,
} from '../shared/scope';
import {
  BG_MESSAGE,
  CS_MESSAGE,
  OLED_MESSAGE,
} from '../shared/types';
import type {
  ExtensionSettings,
  FetchResourceRequest,
  PopupState,
} from '../shared/types';
import {extractHost} from '../shared/url';
import {siteFixCSS} from '../oled/site-fixes';
import {ensureConfigsLoaded, getConfigsForUrl} from './configs';
import {handleFetchResource} from './fetch';
import {
  computeTabConfig,
  loadSettings,
  replaceSettings,
  onStoredSettingsChanged,
  updateSettings,
} from './state';

const DETECTED_DARK_KEY = 'oledcare:detected-dark-tabs';
const REFRESH_THROTTLE_MS = 80;

// Survives service worker restarts (storage.session lives as long as the browser session)
const detectedDarkTabs: Promise<Set<number>> = chrome.storage.session
  .get(DETECTED_DARK_KEY)
  .then((r) => new Set<number>(r[DETECTED_DARK_KEY] ?? []))
  .catch(() => new Set<number>());

async function isDetectedDark(tabId: number | undefined): Promise<boolean> {
  return tabId != null && (await detectedDarkTabs).has(tabId);
}

async function setDetectedDark(tabId: number, dark: boolean): Promise<void> {
  const tabs = await detectedDarkTabs;
  if (tabs.has(tabId) === dark) {
    return;
  }
  if (dark) {
    tabs.add(tabId);
  } else {
    tabs.delete(tabId);
  }
  await chrome.storage.session.set({[DETECTED_DARK_KEY]: [...tabs]}).catch(() => undefined);
}

// Site decision and theme follow the tab's top-level URL; fixes follow the frame's own URL
async function buildConfig(
  tabUrl: string | undefined,
  frameUrl: string | undefined,
  isIFrame = false,
  tabId?: number,
) {
  const settings = await loadSettings();
  if (!extractHost(tabUrl) || !tabUrl) {
    return computeTabConfig({
      settings,
      url: tabUrl,
      isInDarkSitesConfig: false,
      fixes: null,
      detectorHints: null,
      isIFrame,
    });
  }
  const [tabConfigs, frameConfigs, detectedDark] = await Promise.all([
    getConfigsForUrl(tabUrl),
    frameUrl && frameUrl !== tabUrl && extractHost(frameUrl) ? getConfigsForUrl(frameUrl) : null,
    isDetectedDark(tabId),
  ]);
  const configs = frameConfigs ?? tabConfigs;
  return computeTabConfig({
    settings,
    url: tabUrl,
    isInDarkSitesConfig: tabConfigs.isInDarkSitesConfig,
    fixes: configs.fixes,
    detectorHints: configs.detectorHints,
    isIFrame,
    detectedDark,
  });
}

async function getActiveTab(): Promise<chrome.tabs.Tab | null> {
  const tabs = await chrome.tabs.query({active: true, currentWindow: true});
  return tabs[0] ?? null;
}

const ICON_ON = {19: '/icons/icon-on-19.png', 38: '/icons/icon-on-38.png'};
const ICON_OFF = {19: '/icons/icon-off-19.png', 38: '/icons/icon-off-38.png'};

async function updateIcon(tab: chrome.tabs.Tab): Promise<void> {
  if (tab.id == null) {
    return;
  }
  try {
    const settings = await loadSettings();
    const active = isSiteEnabled(settings, extractHost(tab.url));
    await chrome.action.setIcon({tabId: tab.id, path: active ? ICON_ON : ICON_OFF});
  } catch {
    // Ignore transient tab/action errors
  }
}

// Each frame re-requests its own config, so iframes keep their own fixes
async function refreshAllTabs(): Promise<void> {
  const settings = await loadSettings();
  void chrome.action
    .setIcon({path: isSiteEnabled(settings, null) ? ICON_ON : ICON_OFF})
    .catch(() => undefined);
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    void updateIcon(tab);
    if (tab.id != null && extractHost(tab.url)) {
      chrome.tabs
        .sendMessage(tab.id, {type: CS_MESSAGE.REFRESH_TAB_CONFIG})
        .catch(() => undefined);
    }
  }
}

let refreshPending = false;

function scheduleRefresh(): void {
  if (refreshPending) {
    return;
  }
  refreshPending = true;
  setTimeout(() => {
    refreshPending = false;
    void refreshAllTabs();
  }, REFRESH_THROTTLE_MS);
}
async function handleToggleSite(tab: chrome.tabs.Tab | null): Promise<ExtensionSettings> {
  const url = tab?.url;
  const host = extractHost(url);
  if (!host || !url) {
    return loadSettings();
  }
  const [current, configs, detectedDark] = await Promise.all([
    loadSettings(),
    getConfigsForUrl(url),
    isDetectedDark(tab?.id),
  ]);
  const {theme} = resolveThemeForHost(current, host);
  const decision = resolveSiteDecision({
    settings: current,
    host,
    isInDarkSitesConfig: configs.isInDarkSitesConfig,
    style: theme.style,
  });
  const skippedAsDark =
    theme.style === 'default' &&
    decision.siteEnabled &&
    !decision.invertPage &&
    !(decision.applyEngine && !(decision.runDetector && detectedDark));
  const currentlyActive = decision.siteEnabled && !skippedAsDark;
  if (tab?.id != null) {
    await setDetectedDark(tab.id, false);
  }
  return updateSettings((s) => toggleSiteEnabled(s, host, currentlyActive));
}

async function handleGetPopupState(
  settingsOverride?: ExtensionSettings,
  targetTab?: chrome.tabs.Tab | null,
): Promise<PopupState> {
  const [settings, tab] = await Promise.all([
    settingsOverride ? Promise.resolve(settingsOverride) : loadSettings(),
    targetTab ? Promise.resolve(targetTab) : getActiveTab(),
  ]);
  const host = extractHost(tab?.url);
  if (!host || !tab?.url) {
    return {
      settings,
      host: null,
      decision: {
        siteEnabled: false,
        applyEngine: false,
        invertPage: false,
        runDetector: false,
        siteMode: 'auto',
      },
      detectedDark: false,
      profile: [],
    };
  }
  const [configs, detectedDark] = await Promise.all([
    getConfigsForUrl(tab.url),
    isDetectedDark(tab.id),
  ]);
  const {theme} = resolveThemeForHost(settings, host);
  return {
    settings,
    host,
    decision: resolveSiteDecision({
      settings,
      host,
      isInDarkSitesConfig: configs.isInDarkSitesConfig,
      style: theme.style,
    }),
    detectedDark,
    profile: [
      // The first Dark Reader fix is the generic "*" one; more means site-specific tuning
      ...((configs.fixes?.length ?? 0) > 1 || configs.detectorHints?.length || configs.isInDarkSitesConfig
        ? ['Dark Reader']
        : []),
      ...(siteFixCSS(host) ? ['OLED care'] : []),
    ],
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return;
  }

  switch (message.type) {
    case BG_MESSAGE.GET_TAB_CONFIG: {
      const frameUrl = sender.url ?? sender.tab?.url;
      const isIFrame = Boolean(message.isIFrame || (sender.frameId != null && sender.frameId > 0));
      buildConfig(sender.tab?.url ?? frameUrl, frameUrl, isIFrame, sender.tab?.id).then(sendResponse, () => sendResponse(null));
      return true;
    }

    case BG_MESSAGE.FETCH_RESOURCE: {
      handleFetchResource(message.data as FetchResourceRequest).then(
        (data) => sendResponse({data}),
        (err) => sendResponse({error: err instanceof Error ? err.message : String(err)}),
      );
      return true;
    }

    case BG_MESSAGE.DARK_THEME_DETECTED: {
      if (sender.tab?.id != null && sender.frameId === 0) {
        setDetectedDark(sender.tab.id, true).then(() => sendResponse(true));
        return true;
      }
      return;
    }

    case BG_MESSAGE.TOGGLE_SITE: {
      (sender.tab ? Promise.resolve(sender.tab) : getActiveTab())
        .then(async (tab) => handleGetPopupState(await handleToggleSite(tab), tab))
        .then(sendResponse, () => sendResponse(null));
      return true;
    }

    case BG_MESSAGE.SAVE_SETTINGS: {
      replaceSettings(message.settings)
        .then((next) => handleGetPopupState(next, sender.tab))
        .then(sendResponse, () => sendResponse(null));
      return true;
    }

    case BG_MESSAGE.GET_POPUP_STATE: {
      handleGetPopupState(undefined, sender.tab).then(sendResponse, () => sendResponse(null));
      return true;
    }

    case BG_MESSAGE.CAPTURE_PIXEL: {
      capturePixel(sender.tab?.windowId, message.x, message.y, message.viewportWidth).then(
        sendResponse,
        () => sendResponse(null),
      );
      return true;
    }

    case BG_MESSAGE.FALLBACK_COMMAND: {
      const cmd = message.command;
      if (cmd !== 'toggle' && cmd !== 'addSite') {
        sendResponse(false);
        return;
      }
      chrome.commands
        .getAll()
        .then(async (cmds) => {
          const assigned = cmds.find((c) => c.name === cmd)?.shortcut;
          if (assigned && assigned.trim().length > 0) {
            return false;
          }
          await executeCommand(cmd, sender.tab ?? null);
          return true;
        })
        .then(sendResponse, () => sendResponse(false));
      return true;
    }
  }
});

// Reads the on-screen color at a viewport point, so images, video and canvas can be measured too
async function capturePixel(
  windowId: number | undefined,
  x: number,
  y: number,
  viewportWidth: number,
): Promise<string | null> {
  if (windowId == null || !(viewportWidth > 0)) {
    return null;
  }
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {format: 'png'});
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const scale = bitmap.width / viewportWidth;
  const canvas = new OffscreenCanvas(1, 1);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, Math.floor(x * scale), Math.floor(y * scale), 1, 1, 0, 0, 1, 1);
  bitmap.close();
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('');
}

async function executeCommand(
  command: string,
  targetTab?: chrome.tabs.Tab | null,
): Promise<void> {
  if (command === 'toggle') {
    await updateSettings((s) => ({...s, enabled: !s.enabled}));
  } else if (command === 'addSite') {
    await handleToggleSite(targetTab ?? (await getActiveTab()));
  } else if (command === 'toggleFloatingPanel') {
    const tab = targetTab ?? (await getActiveTab());
    if (tab?.id != null && extractHost(tab.url)) {
      chrome.tabs
        .sendMessage(
          tab.id,
          {type: OLED_MESSAGE, feature: 'floating-panel', action: 'toggle'},
          {frameId: 0},
        )
        .catch(() => undefined);
    }
  }
}

chrome.commands.onCommand.addListener((command) => {
  void executeCommand(command);
});

const SCHEDULE_ALARM = 'oledcare:schedule';

async function syncScheduleAlarm(): Promise<void> {
  if (!chrome.alarms) {
    return;
  }
  await chrome.alarms.clear(SCHEDULE_ALARM).catch(() => undefined);
  const settings = await loadSettings();
  const ms = msUntilScheduleFlip(settings.schedule);
  if (ms != null) {
    chrome.alarms.create(SCHEDULE_ALARM, {when: Date.now() + ms});
  }
}

chrome.alarms?.onAlarm.addListener((alarm) => {
  if (alarm.name === SCHEDULE_ALARM) {
    void syncScheduleAlarm();
    scheduleRefresh();
  }
});

// Single place that pushes settings changes to tabs and icons
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !(SETTINGS_KEY in changes)) {
    return;
  }
  onStoredSettingsChanged(changes[SETTINGS_KEY].newValue);
  void syncScheduleAlarm();
  scheduleRefresh();
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading') {
    void setDetectedDark(tabId, false);
  }
  // Chrome resets per-tab action icons on reload/navigation, so re-apply on loading & complete
  if (changeInfo.url || changeInfo.status === 'loading' || changeInfo.status === 'complete') {
    void updateIcon(tab);
  }
});

chrome.tabs.onActivated.addListener(({tabId}) => {
  chrome.tabs.get(tabId).then((tab) => void updateIcon(tab), () => undefined);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void setDetectedDark(tabId, false);
});

ensureConfigsLoaded().catch(() => undefined);
void syncScheduleAlarm();
chrome.tabs.query({}).then((tabs) => tabs.forEach((tab) => void updateIcon(tab)), () => undefined);
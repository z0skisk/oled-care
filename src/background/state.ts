import {SETTINGS_KEY} from '../shared/defaults';
import {
  normalizeSettings,
  resolveSiteDecision,
  resolveThemeForHost,
} from '../shared/scope';
import {
  getValue,
  setValue,
} from '../shared/storage';
import type {
  ExtensionSettings,
  TabEngineConfig,
} from '../shared/types';
import {extractHost} from '../shared/url';

let cachedSettings: ExtensionSettings | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();

export async function loadSettings(): Promise<ExtensionSettings> {
  if (cachedSettings) {
    return cachedSettings;
  }
  const raw = await getValue<unknown>(SETTINGS_KEY, null);
  cachedSettings = normalizeSettings(raw);
  return cachedSettings;
}

let pendingWrites = 0;

// Adopts writes made outside this worker; our own in-flight writes already updated the cache
export function onStoredSettingsChanged(raw: unknown): void {
  if (pendingWrites === 0) {
    cachedSettings = raw === undefined ? null : normalizeSettings(raw);
  }
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  cachedSettings = settings;
  pendingWrites++;
  try {
    await setValue(SETTINGS_KEY, settings);
  } finally {
    pendingWrites--;
  }
}

export function updateSettings(
  updater: (current: ExtensionSettings) => ExtensionSettings,
): Promise<ExtensionSettings> {
  const job = writeQueue.then(async () => {
    const current = await loadSettings();
    const next = normalizeSettings(updater(current));
    await saveSettings(next);
    return next;
  });
  writeQueue = job.catch(() => undefined);
  return job;
}

export function replaceSettings(raw: unknown): Promise<ExtensionSettings> {
  return updateSettings(() => normalizeSettings(raw));
}

export function computeTabConfig(params: {
  settings: ExtensionSettings;
  url: string | undefined;
  isInDarkSitesConfig: boolean;
  fixes: unknown[] | null;
  detectorHints: unknown[] | null;
  isIFrame?: boolean;
  detectedDark?: boolean;
}): TabEngineConfig {
  const host = extractHost(params.url);
  if (!host) {
    return {
      siteEnabled: false,
      applyEngine: false,
      invertPage: false,
      runDetector: false,
      theme: {...params.settings.theme},
      fixes: null,
      detectorHints: null,
      isIFrame: params.isIFrame,
      darkSite: false,
    };
  }
  const {theme} = resolveThemeForHost(params.settings, host);
  const decision = resolveSiteDecision({
    settings: params.settings,
    host,
    isInDarkSitesConfig: params.isInDarkSitesConfig,
    style: theme.style,
  });
  const darkSite =
    decision.siteMode === 'deepen'
      ? true
      : decision.siteMode === 'full' || decision.invertPage
        ? false
        : theme.style === 'oled' && (params.isInDarkSitesConfig || Boolean(params.detectedDark));
  return {
    siteEnabled: decision.siteEnabled,
    applyEngine: decision.applyEngine,
    invertPage: decision.invertPage,
    runDetector: decision.runDetector && !darkSite,
    theme,
    fixes: params.fixes,
    detectorHints: params.detectorHints,
    isIFrame: params.isIFrame,
    darkSite,
  };
}

import {
  DEFAULT_BG_DEFAULT,
  DEFAULT_BG_OLED,
  DEFAULT_SETTINGS,
  DEFAULT_TEXT_COLOR,
  DEFAULT_THEME,
  THEME_MAX,
  THEME_MIN,
} from './defaults';
import {DEFAULT_SCHEDULE, isInSchedule, normalizeSchedule} from './schedule';
import type {
  DarkModeStyle,
  ExtensionSettings,
  OledChannel,
  ScrollbarStyle,
  SiteDecision,
  SiteMode,
  ThemeConfig,
  UiLanguage,
} from './types';

const VALID_SCROLLBARS = new Set<ScrollbarStyle>(['native', 'dark', 'thin', 'hidden']);

function normalizeScrollbar(raw: unknown): ScrollbarStyle | undefined {
  return typeof raw === 'string' && VALID_SCROLLBARS.has(raw as ScrollbarStyle)
    ? (raw as ScrollbarStyle)
    : undefined;
}

function normalizeLanguage(raw: unknown): UiLanguage {
  return raw === 'en' || raw === 'vi' ? raw : 'auto';
}

export const NATIVE_COLOR_HOSTS = ['figma.com'] as const;

export function isNativeColorHost(host: string | null): boolean {
  if (!host) {
    return false;
  }
  const lower = host.toLowerCase();
  return NATIVE_COLOR_HOSTS.some((h) => lower === h || lower.endsWith(`.${h}`));
}

const VALID_SITE_MODES = new Set<SiteMode>(['auto', 'full', 'deepen', 'invert']);

export function clampThemeValue(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(Math.max(Math.round(value), THEME_MIN), THEME_MAX);
}

export function clampLevel(value: unknown, channel: OledChannel): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }
  return Math.min(Math.max(Math.round(value), channel.min), channel.max);
}

export function ceilingStrengthToPercent(strength: number): number {
  return 100 - Math.min(100, Math.max(0, Math.round(strength)));
}

export function percentToCeilingStrength(percent: number): number {
  return 100 - Math.min(100, Math.max(0, Math.round(percent)));
}

export function normalizeHexColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(trimmed) ? trimmed : undefined;
}

export function defaultBgForStyle(style: DarkModeStyle): string {
  return style === 'oled' ? DEFAULT_BG_OLED : DEFAULT_BG_DEFAULT;
}

export function effectiveBgColor(theme: Pick<ThemeConfig, 'style' | 'bgColor'>): string {
  return theme.bgColor || defaultBgForStyle(theme.style);
}

export function resolveLevel(
  globalValue: unknown,
  siteValue: unknown,
  channel: OledChannel,
): {value: number; source: 'global' | 'site'} {
  const site = clampLevel(siteValue, channel);
  if (site != null) {
    return {value: site, source: 'site'};
  }
  return {
    value: clampLevel(globalValue, channel) ?? channel.defaultValue ?? channel.off,
    source: 'global',
  };
}

function normalizeTheme(raw: unknown): ThemeConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<ThemeConfig>;
  return {
    style: obj.style === 'default' ? 'default' : 'oled',
    scrollbar: normalizeScrollbar(obj.scrollbar) ?? DEFAULT_THEME.scrollbar,
    brightness: clampThemeValue(obj.brightness, DEFAULT_THEME.brightness),
    contrast: clampThemeValue(obj.contrast, DEFAULT_THEME.contrast),
    bgColor: obj.bgColor === '' ? '' : (normalizeHexColor(obj.bgColor) ?? ''),
    textColor: normalizeHexColor(obj.textColor) ?? DEFAULT_TEXT_COLOR,
  };
}

function normalizePartialTheme(raw: unknown): Partial<ThemeConfig> {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const obj = raw as Record<string, unknown>;
  const partial: Partial<ThemeConfig> = {};
  if (obj.style === 'oled' || obj.style === 'default') {
    partial.style = obj.style;
  }
  const scrollbar = normalizeScrollbar(obj.scrollbar);
  if (scrollbar) {
    partial.scrollbar = scrollbar;
  }
  if (typeof obj.brightness === 'number' && Number.isFinite(obj.brightness)) {
    partial.brightness = clampThemeValue(obj.brightness, DEFAULT_THEME.brightness);
  }
  if (typeof obj.contrast === 'number' && Number.isFinite(obj.contrast)) {
    partial.contrast = clampThemeValue(obj.contrast, DEFAULT_THEME.contrast);
  }
  if (obj.bgColor === '') {
    partial.bgColor = '';
  } else {
    const bg = normalizeHexColor(obj.bgColor);
    if (bg) {
      partial.bgColor = bg;
    }
  }
  const text = normalizeHexColor(obj.textColor);
  if (text) {
    partial.textColor = text;
  }
  return partial;
}

function normalizeHostList(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const unique = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim().toLowerCase();
      if (trimmed) {
        unique.add(trimmed);
      }
    }
  }
  return [...unique];
}

export function normalizeSettings(raw: unknown): ExtensionSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SETTINGS,
      theme: {...DEFAULT_THEME},
      disabledSites: [],
      enabledSites: [],
      siteModes: {},
      schedule: {...DEFAULT_SCHEDULE},
      siteThemes: {},
    };
  }
  const obj = raw as Record<string, unknown>;
  const siteThemes: Record<string, Partial<ThemeConfig>> = {};
  if (obj.siteThemes && typeof obj.siteThemes === 'object') {
    for (const [host, value] of Object.entries(obj.siteThemes as Record<string, unknown>)) {
      const partial = normalizePartialTheme(value);
      if (Object.keys(partial).length > 0) {
        siteThemes[host.toLowerCase()] = partial;
      }
    }
  }
  const siteModes: Record<string, SiteMode> = {};
  // Migrate legacy invertedSites array cleanly
  for (const host of normalizeHostList(obj.invertedSites)) {
    siteModes[host] = 'invert';
  }
  if (obj.siteModes && typeof obj.siteModes === 'object' && !Array.isArray(obj.siteModes)) {
    for (const [host, mode] of Object.entries(obj.siteModes as Record<string, unknown>)) {
      const cleanHost = host.trim().toLowerCase();
      if (cleanHost && typeof mode === 'string' && VALID_SITE_MODES.has(mode as SiteMode) && mode !== 'auto') {
        siteModes[cleanHost] = mode as SiteMode;
      }
    }
  }
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_SETTINGS.enabled,
    enableByDefault:
      typeof obj.enableByDefault === 'boolean'
        ? obj.enableByDefault
        : DEFAULT_SETTINGS.enableByDefault,
    language: normalizeLanguage(obj.language),
    disabledSites: normalizeHostList(obj.disabledSites),
    enabledSites: normalizeHostList(obj.enabledSites),
    siteModes,
    schedule: normalizeSchedule(obj.schedule),
    theme: normalizeTheme(obj.theme),
    siteThemes,
  };
}

export function resolveThemeForHost(
  settings: ExtensionSettings,
  host: string | null,
): {
  theme: ThemeConfig;
  overrides: {
    style: boolean;
    scrollbar: boolean;
    brightness: boolean;
    contrast: boolean;
    bgColor: boolean;
    textColor: boolean;
  };
} {
  const site = host ? settings.siteThemes[host] : undefined;
  const overrides = {
    style: site?.style === 'oled' || site?.style === 'default',
    scrollbar: normalizeScrollbar(site?.scrollbar) != null,
    brightness: typeof site?.brightness === 'number',
    contrast: typeof site?.contrast === 'number',
    bgColor: typeof site?.bgColor === 'string',
    textColor: typeof site?.textColor === 'string',
  };
  return {
    theme: {
      style: overrides.style ? site!.style! : settings.theme.style,
      scrollbar: overrides.scrollbar ? site!.scrollbar! : settings.theme.scrollbar,
      brightness: overrides.brightness ? site!.brightness! : settings.theme.brightness,
      contrast: overrides.contrast ? site!.contrast! : settings.theme.contrast,
      bgColor: overrides.bgColor ? site!.bgColor! : settings.theme.bgColor,
      textColor: overrides.textColor ? site!.textColor! : settings.theme.textColor,
    },
    overrides,
  };
}

export function getSiteMode(settings: ExtensionSettings, host: string | null): SiteMode {
  return (host && settings.siteModes[host]) || 'auto';
}

export function setSiteMode(
  settings: ExtensionSettings,
  host: string,
  mode: SiteMode,
): ExtensionSettings {
  const next = {...settings.siteModes};
  if (mode === 'auto') {
    delete next[host];
  } else {
    next[host] = mode;
  }
  return {...settings, siteModes: next};
}

export function isSiteEnabled(
  settings: ExtensionSettings,
  host: string | null,
  now = new Date(),
): boolean {
  if (!settings.enabled || !isInSchedule(settings.schedule, now)) {
    return false;
  }
  if (!host) {
    return true;
  }
  if (isNativeColorHost(host)) {
    return settings.enabledSites.includes(host) && !settings.disabledSites.includes(host);
  }
  return settings.enableByDefault
    ? !settings.disabledSites.includes(host)
    : settings.enabledSites.includes(host);
}

export function resolveSiteDecision(params: {
  settings: ExtensionSettings;
  host: string | null;
  isInDarkSitesConfig: boolean;
  style?: DarkModeStyle;
  now?: Date;
}): SiteDecision {
  const {settings, host, isInDarkSitesConfig, style = 'oled', now} = params;
  const siteMode = getSiteMode(settings, host);
  if (!isSiteEnabled(settings, host, now)) {
    return {siteEnabled: false, applyEngine: false, runDetector: false, invertPage: false, siteMode};
  }
  if (siteMode === 'invert') {
    return {siteEnabled: true, applyEngine: false, runDetector: false, invertPage: true, siteMode};
  }
  if (siteMode === 'full' || siteMode === 'deepen') {
    return {siteEnabled: true, applyEngine: true, runDetector: false, invertPage: false, siteMode};
  }
  if (style === 'oled') {
    return {
      siteEnabled: true,
      applyEngine: true,
      runDetector: !isInDarkSitesConfig,
      invertPage: false,
      siteMode,
    };
  }
  if (host && settings.enabledSites.includes(host)) {
    return {siteEnabled: true, applyEngine: true, runDetector: false, invertPage: false, siteMode};
  }
  if (isInDarkSitesConfig) {
    return {siteEnabled: true, applyEngine: false, runDetector: false, invertPage: false, siteMode};
  }
  return {siteEnabled: true, applyEngine: true, runDetector: true, invertPage: false, siteMode};
}

export function toggleSiteEnabled(
  settings: ExtensionSettings,
  host: string,
  currentlyActive: boolean,
): ExtensionSettings {
  const disabledSites = settings.disabledSites.filter((h) => h !== host);
  const enabledSites = settings.enabledSites.filter((h) => h !== host);

  if (!settings.enableByDefault || isNativeColorHost(host)) {
    if (settings.enabledSites.includes(host)) {
      return {...settings, disabledSites, enabledSites};
    }
    return {...settings, disabledSites, enabledSites: [...enabledSites, host]};
  }

  if (settings.disabledSites.includes(host)) {
    return {...settings, disabledSites, enabledSites};
  }
  if (!currentlyActive) {
    return {...settings, disabledSites, enabledSites: [...enabledSites, host]};
  }
  return {...settings, disabledSites: [...disabledSites, host], enabledSites};
}

// Site-scope resets drop the site's override so the site follows "All sites" again
export function resetThemeField(
  settings: ExtensionSettings,
  scope: 'all' | 'site',
  host: string | null,
  field: keyof ThemeConfig,
): ExtensionSettings {
  if (scope === 'site') {
    if (!host || !settings.siteThemes[host]) {
      return settings;
    }
    const nextSite: Partial<ThemeConfig> = {...settings.siteThemes[host]};
    delete nextSite[field];
    const nextSiteThemes = {...settings.siteThemes};
    if (Object.keys(nextSite).length === 0) {
      delete nextSiteThemes[host];
    } else {
      nextSiteThemes[host] = nextSite;
    }
    return {...settings, siteThemes: nextSiteThemes};
  }
  return {
    ...settings,
    theme: {
      ...settings.theme,
      [field]: DEFAULT_THEME[field],
    },
  };
}

export function resetThemeScope(
  settings: ExtensionSettings,
  scope: 'all' | 'site',
  host: string | null,
): ExtensionSettings {
  if (scope === 'site') {
    if (!host) {
      return settings;
    }
    const nextSiteThemes = {...settings.siteThemes};
    delete nextSiteThemes[host];
    return {...settings, siteThemes: nextSiteThemes};
  }
  return {
    ...settings,
    enableByDefault: DEFAULT_SETTINGS.enableByDefault,
    theme: {...DEFAULT_THEME},
  };
}
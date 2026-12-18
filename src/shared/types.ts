export type DarkModeStyle = 'oled' | 'default';

export type ScrollbarStyle = 'native' | 'dark' | 'thin' | 'hidden';

export type SiteMode = 'auto' | 'full' | 'deepen' | 'invert';

export type UiLanguage = 'auto' | 'en' | 'vi';

export interface ScheduleConfig {
  enabled: boolean;
  start: string;
  end: string;
}

export interface ThemeConfig {
  style: DarkModeStyle;
  scrollbar: ScrollbarStyle;
  brightness: number;
  contrast: number;
  bgColor: string;
  textColor: string;
}

export interface ExtensionSettings {
  enabled: boolean;
  enableByDefault: boolean;
  language: UiLanguage;
  disabledSites: string[];
  enabledSites: string[];
  siteModes: Record<string, SiteMode>;
  schedule: ScheduleConfig;
  theme: ThemeConfig;
  siteThemes: Record<string, Partial<ThemeConfig>>;
}

export interface OledChannel {
  feature: string;
  min: number;
  max: number;
  step: number;
  off: number;
  defaultValue: number;
}

export interface SiteDecision {
  siteEnabled: boolean;
  applyEngine: boolean;
  runDetector: boolean;
  invertPage: boolean;
  siteMode: SiteMode;
}

export type ElementAction = 'darken' | 'invert' | 'hide' | 'move';

export interface ElementRule {
  selector: string;
  action: ElementAction;
  createdAt: number;
  /** Darken steps stacked on the element (darken: 1-3, invert: 0-3); the last step is black */
  level?: number;
  /** Pixel translation offset for moved elements */
  dx?: number;
  dy?: number;
}

export interface SavedRect {
  left: number;
  top: number;
  width: number;
  height: number;
  vw: number;
  vh: number;
}

export interface CoverBox {
  id: string;
  normal?: SavedRect;
  fullscreen?: SavedRect;
}

export interface LogoCoverSettings {
  hidden: boolean;
  boxes: CoverBox[];
}

export interface PanelPosition {
  left: number;
  top: number;
}

export const OLED_MESSAGE = 'oled-command' as const;

export const BG_MESSAGE = {
  GET_TAB_CONFIG: 'oledcare:get-tab-config',
  FETCH_RESOURCE: 'oledcare:fetch-resource',
  DARK_THEME_DETECTED: 'oledcare:dark-theme-detected',
  TOGGLE_SITE: 'oledcare:toggle-site',
  SAVE_SETTINGS: 'oledcare:save-settings',
  GET_POPUP_STATE: 'oledcare:get-popup-state',
  FALLBACK_COMMAND: 'oledcare:fallback-command',
  CAPTURE_PIXEL: 'oledcare:capture-pixel',
} as const;

export const CS_MESSAGE = {
  REFRESH_TAB_CONFIG: 'oledcare:refresh-tab-config',
} as const;

export interface FetchResourceRequest {
  url: string;
  responseType: 'data-url' | 'text';
  mimeType?: string;
  origin?: string;
}

export interface TabEngineConfig {
  siteEnabled: boolean;
  applyEngine: boolean;
  runDetector: boolean;
  invertPage: boolean;
  theme: ThemeConfig;
  fixes: unknown[] | null;
  detectorHints: unknown[] | null;
  isIFrame?: boolean;
  // OLED mode on a page that is already dark
  darkSite: boolean;
}

export interface OledCommandMessage {
  type: typeof OLED_MESSAGE;
  feature: string;
  action: string;
  value?: unknown;
}

export interface PopupState {
  settings: ExtensionSettings;
  host: string | null;
  decision: SiteDecision;
  detectedDark: boolean;
  /** Built-in per-site tuning sources for this host, e.g. ['Dark Reader', 'OLED care'] */
  profile: string[];
}

import {DEFAULT_SCHEDULE} from './schedule';
import type {ExtensionSettings, OledChannel, ThemeConfig} from './types';

export const SETTINGS_KEY = 'oledcare:settings';

export const DEFAULT_BG_OLED = '#000000';
export const DEFAULT_BG_DEFAULT = '#181a1b';
export const DEFAULT_TEXT_COLOR = '#e8e6e3';

export const DEFAULT_THEME: ThemeConfig = {
  style: 'oled',
  scrollbar: 'dark',
  brightness: 100,
  contrast: 100,
  bgColor: '',
  textColor: DEFAULT_TEXT_COLOR,
};

export const THEME_MIN = 50;
export const THEME_MAX = 150;
export const THEME_STEP = 5;

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  enableByDefault: true,
  language: 'auto',
  disabledSites: [],
  enabledSites: [],
  siteModes: {},
  schedule: {...DEFAULT_SCHEDULE},
  theme: {...DEFAULT_THEME},
  siteThemes: {},
};

export const FLOOR_CHANNEL: OledChannel = {
  feature: 'tone-floor',
  min: 0,
  max: 100,
  step: 5,
  off: 0,
  defaultValue: 0,
};

export const CEILING_CHANNEL: OledChannel = {
  feature: 'tone-ceiling',
  min: 0,
  max: 100,
  step: 5,
  off: 0,
  defaultValue: 0,
};

export const TEXT_CHANNEL: OledChannel = {
  feature: 'tone-text',
  min: 0,
  max: 100,
  step: 5,
  off: 0,
  defaultValue: 0,
};

export const IMAGE_CHANNEL: OledChannel = {
  feature: 'dim-images',
  min: 20,
  max: 100,
  step: 5,
  off: 100,
  defaultValue: 100,
};

export const DIM_VIDEO_KEY = 'oled:dim-video';
export const DIM_VIDEO_DEFAULT = false;

export const LIGHTS_OFF_FEATURE = 'lights-off';
export const LIGHTS_OFF_OPACITY_KEY = 'oled:lights-off:opacity';
export const LIGHTS_OFF_OPACITY_MIN = 50;
export const LIGHTS_OFF_OPACITY_MAX = 100;
export const LIGHTS_OFF_OPACITY_STEP = 5;
export const LIGHTS_OFF_OPACITY_DEFAULT = 90;

export const ELEMENT_RULES_FEATURE = 'element-rules';
export const LOGO_COVER_FEATURE = 'logo-cover';
export const FLOATING_PANEL_FEATURE = 'floating-panel';
export const FLOATING_PANEL_POSITION_KEY = 'oled:floating-panel:position';
export const LIT_ATTRIBUTE = 'data-oled-lit';

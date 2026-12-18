import {DEFAULT_TEXT_COLOR} from '../shared/defaults';
import {effectiveBgColor} from '../shared/scope';
import type {ThemeConfig} from '../shared/types';
import type {DebugMessageTypeCStoBG, MessageTypeBGtoCS, MessageTypeCStoBG} from './utils/message';

export interface Theme {
  mode: 0 | 1;
  brightness: number;
  contrast: number;
  grayscale: number;
  sepia: number;
  useFont: boolean;
  fontFamily: string;
  textStroke: number;
  engine: 'dynamicTheme';
  stylesheet: string;
  darkSchemeBackgroundColor: string;
  darkSchemeTextColor: string;
  lightSchemeBackgroundColor: string;
  lightSchemeTextColor: string;
  scrollbarColor: string;
  selectionColor: string;
  styleSystemControls: boolean;
  lightColorScheme: string;
  darkColorScheme: string;
  immediateModify: boolean;
  // Page already has a dark design: only deepen dark backgrounds, keep everything else
  darkSite: boolean;
}

export interface DynamicThemeFix {
  url: string[];
  invert: string[];
  css: string;
  ignoreInlineStyle: string[];
  ignoreImageAnalysis: string[];
  ignoreCSSUrl: string[];
  disableStyleSheetsProxy: boolean;
  disableCustomElementRegistryProxy: boolean;
}

export interface DetectorHint {
  url: string[];
  target: string;
  match: string[];
  noDarkTheme: boolean;
  systemTheme: boolean;
  iframe: boolean;
}

export interface MessageCStoBG {
  id?: string;
  scriptId?: string;
  type: MessageTypeCStoBG;
  data?: any;
}

export interface MessageBGtoCS {
  id?: string;
  scriptId?: string;
  type: MessageTypeBGtoCS;
  data?: any;
  error?: any;
}

export interface DebugMessageCStoBG {
  type: DebugMessageTypeCStoBG;
  data?: any;
}

export interface UserSettings {
  enableForProtectedPages?: boolean;
  enableForPDF: boolean;
  disabledFor: string[];
  enabledFor: string[];
  enabledByDefault?: boolean;
  detectDarkTheme?: boolean;
  [key: string]: unknown;
}

export interface TabInfo {
  url: string;
  id: number | null;
  documentId: string | null;
  isProtected: boolean;
  isInjected: boolean | null;
  isInDarkList: boolean;
  isDarkThemeDetected: boolean | null;
}

export function toEngineTheme(tc: ThemeConfig, darkSite = false): Theme {
  return {
    mode: 1,
    brightness: tc.brightness,
    contrast: tc.contrast,
    grayscale: 0,
    sepia: 0,
    useFont: false,
    fontFamily: '',
    textStroke: 0,
    engine: 'dynamicTheme',
    stylesheet: '',
    darkSchemeBackgroundColor: effectiveBgColor(tc),
    darkSchemeTextColor: tc.textColor || DEFAULT_TEXT_COLOR,
    lightSchemeBackgroundColor: '#dcdad7',
    lightSchemeTextColor: '#181a1b',
    scrollbarColor: tc.scrollbar === 'native' ? '' : tc.scrollbar,
    selectionColor: 'auto',
    styleSystemControls: true,
    lightColorScheme: 'Default',
    darkColorScheme: 'Default',
    immediateModify: false,
    darkSite,
  };
}

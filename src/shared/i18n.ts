import {LOCALES} from './locales';
import type {ResolvedLocale} from './locales';
import type {UiLanguage} from './types';

let currentLanguage: UiLanguage = 'auto';

export function detectBrowserLocale(): ResolvedLocale {
  try {
    const lang =
      (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage?.()) ||
      (typeof navigator !== 'undefined' ? navigator.language : '') ||
      'en';
    return lang.toLowerCase().startsWith('vi') ? 'vi' : 'en';
  } catch {
    return 'en';
  }
}

export function resolveUiLocale(lang: UiLanguage = currentLanguage): ResolvedLocale {
  if (lang === 'en' || lang === 'vi') {
    return lang;
  }
  return detectBrowserLocale();
}

export function setUiLanguage(lang: UiLanguage): void {
  currentLanguage = lang === 'en' || lang === 'vi' ? lang : 'auto';
}

export function getUiLanguage(): UiLanguage {
  return currentLanguage;
}

export function t(key: string, fallback = key): string {
  const dict = LOCALES[resolveUiLocale()];
  if (dict[key]) {
    return dict[key];
  }
  try {
    if (typeof chrome !== 'undefined' && chrome.i18n?.getMessage) {
      return chrome.i18n.getMessage(key) || fallback;
    }
  } catch {
    // Ignore i18n lookup failures in non-extension environments
  }
  return fallback;
}

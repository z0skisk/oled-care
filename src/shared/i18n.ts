export function t(key: string, fallback = key): string {
  try {
    if (typeof chrome !== 'undefined' && chrome.i18n?.getMessage) {
      return chrome.i18n.getMessage(key) || fallback;
    }
  } catch {
    // Ignore i18n lookup failures in non-extension environments
  }
  return fallback;
}

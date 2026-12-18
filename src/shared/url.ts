const RESTRICTED_HOSTS = new Set([
  'chromewebstore.google.com',
  'addons.mozilla.org',
]);

const RESTRICTED_PREFIXES = [
  'https://chrome.google.com/webstore',
  'https://microsoftedge.microsoft.com/addons',
];

export function extractHost(url: string | undefined): string | null {
  if (!url) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || RESTRICTED_HOSTS.has(host)) {
    return null;
  }
  const normalized = parsed.href.toLowerCase();
  if (RESTRICTED_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return null;
  }
  return host;
}

export function topHost(): string {
  try {
    if (window.top === window) {
      return location.hostname.toLowerCase();
    }
    const origins = location.ancestorOrigins;
    if (origins && origins.length > 0) {
      return new URL(origins[origins.length - 1]).hostname.toLowerCase();
    }
  } catch {
    // Fallback to current frame hostname when cross-origin ancestor is inaccessible
  }
  return location.hostname.toLowerCase();
}

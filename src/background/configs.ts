import type {DetectorHint, DynamicThemeFix} from '../engine/definitions';
import type {SiteFixesIndex} from '../engine/generators/utils/parse';
import {
  getDetectorHintsFor,
  getDynamicThemeFixesFor,
  indexDetectorHints,
  indexDynamicThemeFixes,
  isUrlInDarkSites,
  parseDarkSitesIndex,
} from '../engine/config-parser';
import type {URLTemplateIndex} from '../engine/utils/url';

interface ConfigCache {
  darkSitesIndex: URLTemplateIndex;
  dynamicFixesRaw: string;
  dynamicFixesIndex: SiteFixesIndex;
  detectorHintsRaw: string;
  detectorHintsIndex: SiteFixesIndex;
}

// Already-dark sites the upstream list misses; kept here so syncing configs does not drop them
const OLED_DARK_SITES = parseDarkSitesIndex(['discord.com'].join('\n'));

let cache: ConfigCache | null = null;
let loading: Promise<ConfigCache> | null = null;

async function fetchExtensionConfig(relPath: string): Promise<string> {
  const res = await fetch(chrome.runtime.getURL(relPath));
  if (!res.ok) {
    throw new Error(`Failed to load ${relPath}: ${res.status}`);
  }
  return await res.text();
}

export async function ensureConfigsLoaded(): Promise<ConfigCache> {
  if (cache) {
    return cache;
  }
  if (!loading) {
    loading = Promise.all([
      fetchExtensionConfig('config/dark-sites.config'),
      fetchExtensionConfig('config/dynamic-theme-fixes.config'),
      fetchExtensionConfig('config/detector-hints.config'),
    ]).then(([darkSitesRaw, dynamicFixesRaw, detectorHintsRaw]) => {
      cache = {
        darkSitesIndex: parseDarkSitesIndex(darkSitesRaw),
        dynamicFixesRaw,
        dynamicFixesIndex: indexDynamicThemeFixes(dynamicFixesRaw),
        detectorHintsRaw,
        detectorHintsIndex: indexDetectorHints(detectorHintsRaw),
      };
      return cache;
    });
  }
  return loading;
}

export async function getConfigsForUrl(url: string): Promise<{
  isInDarkSitesConfig: boolean;
  fixes: DynamicThemeFix[] | null;
  detectorHints: DetectorHint[] | null;
}> {
  const loaded = await ensureConfigsLoaded();
  return {
    isInDarkSitesConfig: isUrlInDarkSites(url, loaded.darkSitesIndex) || isUrlInDarkSites(url, OLED_DARK_SITES),
    fixes: getDynamicThemeFixesFor(url, loaded.dynamicFixesRaw, loaded.dynamicFixesIndex),
    detectorHints: getDetectorHintsFor(url, loaded.detectorHintsRaw, loaded.detectorHintsIndex),
  };
}

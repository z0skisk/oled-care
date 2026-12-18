import type {DetectorHint, DynamicThemeFix} from './definitions';
import type {SiteFixesIndex} from './generators/utils/parse';
import {getSitesFixesFor, indexSitesFixesConfig, parseSitesFixesConfig} from './generators/utils/parse';
import {parseArray} from './utils/text';
import type {URLTemplateIndex} from './utils/url';
import {indexURLTemplateList, isURLInIndexedList} from './utils/url';

const dynamicThemeFixesCommands: {[key: string]: keyof DynamicThemeFix} = {
  'INVERT': 'invert',
  'CSS': 'css',
  'IGNORE INLINE STYLE': 'ignoreInlineStyle',
  'IGNORE IMAGE ANALYSIS': 'ignoreImageAnalysis',
  'IGNORE CSS URL': 'ignoreCSSUrl',
};

export function parseDynamicThemeFixes(text: string): DynamicThemeFix[] {
  return parseSitesFixesConfig<DynamicThemeFix>(text, {
    commands: Object.keys(dynamicThemeFixesCommands),
    getCommandPropName: (command) => dynamicThemeFixesCommands[command],
    parseCommandValue: (command, value) => {
      if (command === 'CSS') {
        return value.trim();
      }
      return parseArray(value);
    },
  });
}

export function indexDynamicThemeFixes(text: string): SiteFixesIndex {
  return indexSitesFixesConfig(text);
}

export function getDynamicThemeFixesFor(
  url: string,
  text: string,
  index: SiteFixesIndex,
): DynamicThemeFix[] | null {
  const fixes = getSitesFixesFor(url, text, index, parseDynamicThemeFixes);
  if (fixes.length === 0 || fixes[0].url[0] !== '*') {
    return null;
  }
  return fixes;
}

const detectorHintsCommands: {[key: string]: keyof DetectorHint} = {
  'TARGET': 'target',
  'MATCH': 'match',
  'NO DARK THEME': 'noDarkTheme',
  'SYSTEM THEME': 'systemTheme',
  'IFRAME': 'iframe',
};

export function parseDetectorHints(text: string): DetectorHint[] {
  return parseSitesFixesConfig<DetectorHint>(text, {
    commands: Object.keys(detectorHintsCommands),
    getCommandPropName: (command) => detectorHintsCommands[command],
    parseCommandValue: (command, value) => {
      if (command === 'TARGET') {
        return value.trim();
      }
      if (command === 'NO DARK THEME' || command === 'SYSTEM THEME') {
        return true;
      }
      return parseArray(value);
    },
  });
}

export function indexDetectorHints(text: string): SiteFixesIndex {
  return indexSitesFixesConfig(text);
}

export function getDetectorHintsFor(
  url: string,
  text: string,
  index: SiteFixesIndex,
): DetectorHint[] | null {
  const fixes = getSitesFixesFor(url, text, index, parseDetectorHints);
  return fixes.length > 0 ? fixes : null;
}

export function parseDarkSitesIndex(text: string): URLTemplateIndex {
  return indexURLTemplateList(parseArray(text));
}

export function isUrlInDarkSites(url: string, index: URLTemplateIndex): boolean {
  return isURLInIndexedList(url, index);
}

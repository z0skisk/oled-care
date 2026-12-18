import {
  ELEMENT_RULES_FEATURE,
  LOGO_COVER_FEATURE,
} from './defaults';
import type {OledChannel} from './types';

export function siteKey(feature: string, host = location.hostname.toLowerCase()): string {
  return `oled:${feature}:${host}`;
}

export function globalKey(channel: OledChannel): string {
  return `oled:${channel.feature}`;
}

export function siteChannelKey(channel: OledChannel, host: string): string {
  return siteKey(channel.feature, host);
}

export function elementRulesKey(host?: string): string {
  return siteKey(ELEMENT_RULES_FEATURE, host);
}

export function logoCoverKey(host?: string): string {
  return siteKey(LOGO_COVER_FEATURE, host);
}

export function isContextValid(): boolean {
  try {
    return typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

export async function getValue<T>(key: string, fallback: T): Promise<T> {
  if (!isContextValid()) {
    return fallback;
  }
  try {
    const result = await chrome.storage.local.get(key);
    return key in result ? (result[key] as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function getValues(keys: string[]): Promise<Record<string, unknown>> {
  if (!isContextValid() || keys.length === 0) {
    return {};
  }
  try {
    return await chrome.storage.local.get(keys);
  } catch {
    return {};
  }
}

export async function setValue(key: string, value: unknown): Promise<void> {
  if (!isContextValid()) {
    return;
  }
  await chrome.storage.local.set({[key]: value});
}

export async function setValues(items: Record<string, unknown>): Promise<void> {
  if (!isContextValid()) {
    return;
  }
  await chrome.storage.local.set(items);
}

export async function removeValue(key: string): Promise<void> {
  if (!isContextValid()) {
    return;
  }
  await chrome.storage.local.remove(key);
}

export async function removeValues(keys: string[]): Promise<void> {
  if (!isContextValid() || keys.length === 0) {
    return;
  }
  await chrome.storage.local.remove(keys);
}

export function onValueChange(
  key: string,
  callback: (newValue: unknown) => void,
): () => void {
  if (!isContextValid() || !chrome.storage?.onChanged) {
    return () => undefined;
  }
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: string,
  ) => {
    if (area === 'local' && key in changes) {
      callback(changes[key].newValue);
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => {
    try {
      chrome.storage.onChanged.removeListener(listener);
    } catch {
      // Ignore invalidated context during teardown
    }
  };
}

export function onValuesChange(
  keys: string[],
  callback: (changes: Record<string, unknown>) => void,
): () => void {
  if (!isContextValid() || !chrome.storage?.onChanged || keys.length === 0) {
    return () => undefined;
  }
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: string,
  ) => {
    if (area !== 'local') {
      return;
    }
    const values: Record<string, unknown> = {};
    let any = false;
    for (const key of keys) {
      if (key in changes) {
        values[key] = changes[key].newValue;
        any = true;
      }
    }
    if (any) {
      callback(values);
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => {
    try {
      chrome.storage.onChanged.removeListener(listener);
    } catch {
      // Ignore invalidated context during teardown
    }
  };
}

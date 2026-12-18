import {SETTINGS_KEY} from './defaults';
import {normalizeSettings} from './scope';
import type {ExtensionSettings} from './types';

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  settings: ExtensionSettings;
  oled: Record<string, unknown>;
}

function isAllowedOledKey(key: string): boolean {
  return key.startsWith('oled:') && key.length <= 200;
}

export function buildBackupPayload(allStorage: Record<string, unknown>): BackupPayload {
  const oled: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(allStorage)) {
    if (isAllowedOledKey(key) && value !== undefined) {
      oled[key] = value;
    }
  }
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: normalizeSettings(allStorage[SETTINGS_KEY]),
    oled,
  };
}

export function parseBackupPayload(jsonText: string): BackupPayload | null {
  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    if (parsed.version !== 1 || !parsed.settings || typeof parsed.settings !== 'object') {
      return null;
    }
    const oled: Record<string, unknown> = {};
    if (parsed.oled && typeof parsed.oled === 'object' && !Array.isArray(parsed.oled)) {
      for (const [key, value] of Object.entries(parsed.oled as Record<string, unknown>)) {
        if (isAllowedOledKey(key) && value !== undefined) {
          oled[key] = value;
        }
      }
    }
    return {
      version: 1,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
      settings: normalizeSettings(parsed.settings),
      oled,
    };
  } catch {
    return null;
  }
}

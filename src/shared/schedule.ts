import type {ScheduleConfig} from './types';

export const DEFAULT_SCHEDULE: ScheduleConfig = {
  enabled: false,
  start: '20:00',
  end: '07:00',
};

const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function validTime(value: unknown, fallback: string): string {
  return typeof value === 'string' && TIME_RE.test(value) ? value : fallback;
}

export function normalizeSchedule(raw: unknown): ScheduleConfig {
  if (!raw || typeof raw !== 'object') {
    return {...DEFAULT_SCHEDULE};
  }
  const obj = raw as Record<string, unknown>;
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_SCHEDULE.enabled,
    start: validTime(obj.start, DEFAULT_SCHEDULE.start),
    end: validTime(obj.end, DEFAULT_SCHEDULE.end),
  };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** True when schedule is disabled or `now` falls inside `[start, end)` (supports midnight wrap). */
export function isInSchedule(schedule: ScheduleConfig | undefined, now = new Date()): boolean {
  if (!schedule?.enabled) {
    return true;
  }
  const start = toMinutes(schedule.start);
  const end = toMinutes(schedule.end);
  if (start === end) {
    return true;
  }
  const current = now.getHours() * 60 + now.getMinutes();
  return start < end ? current >= start && current < end : current >= start || current < end;
}

/** Milliseconds until the next schedule boundary (`start` or `end`), or `null` when disabled. */
export function msUntilScheduleFlip(
  schedule: ScheduleConfig | undefined,
  now = new Date(),
): number | null {
  if (!schedule?.enabled) {
    return null;
  }
  const start = toMinutes(schedule.start);
  const end = toMinutes(schedule.end);
  if (start === end) {
    return null;
  }
  const current = now.getHours() * 60 + now.getMinutes();
  const deltaMin = Math.min(
    (start - current + 1440) % 1440 || 1440,
    (end - current + 1440) % 1440 || 1440,
  );
  const ms = deltaMin * 60_000 - now.getSeconds() * 1000 - now.getMilliseconds();
  return Math.max(1000, ms);
}

import type {Theme} from '../definitions';

export function getCSSFilterValue(config: Theme): string | null {
  const filters: string[] = [];

  if (config.mode === 1) {
    filters.push('invert(100%) hue-rotate(180deg)');
  }
  if (config.brightness !== 100) {
    filters.push(`brightness(${config.brightness}%)`);
  }
  if (config.contrast !== 100) {
    filters.push(`contrast(${config.contrast}%)`);
  }
  if (config.grayscale !== 0) {
    filters.push(`grayscale(${config.grayscale}%)`);
  }
  if (config.sepia !== 0) {
    filters.push(`sepia(${config.sepia}%)`);
  }

  return filters.length > 0 ? filters.join(' ') : null;
}

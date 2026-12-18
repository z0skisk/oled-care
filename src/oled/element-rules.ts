import {t} from '../shared/i18n';
import type {ElementAction, ElementRule} from '../shared/types';

export const ELEMENT_ACTIONS: readonly ElementAction[] = [
  'darken',
  'invert',
  'hide',
  'move',
];
const MAX_SELECTOR_LENGTH = 1000;
const MAX_OFFSET_PX = 4000;
// Brightness for each stacked darken step; the last one is pure black
export const DARKEN_STEPS = [0.45, 0.2, 0];

function normalizeOffset(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(MAX_OFFSET_PX, Math.max(-MAX_OFFSET_PX, Math.round(value)));
}

export type RuleConflictKind = 'same' | 'child' | 'parent' | null;

export interface RuleConflict {
  kind: RuleConflictKind;
  rules: ElementRule[];
}

export function isElementAction(value: unknown): value is ElementAction {
  return typeof value === 'string' && ELEMENT_ACTIONS.includes(value as ElementAction);
}

export function normalizeRules(value: unknown): ElementRule[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const bySelector = new Map<string, ElementRule>();
  for (const item of value) {
    const raw = item as Partial<ElementRule> | null;
    const selector =
      typeof raw?.selector === 'string' ? raw.selector.trim() : '';
    if (
      !selector ||
      selector.length > MAX_SELECTOR_LENGTH ||
      /[{}]/.test(selector) ||
      !isElementAction(raw?.action)
    ) {
      continue;
    }
    const createdAt =
      typeof raw?.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : 0;
    const level = normalizeLevel(raw.action, raw.level);
    const dx = normalizeOffset(raw.dx);
    const dy = normalizeOffset(raw.dy);
    const hasOffset = dx !== 0 || dy !== 0;
    bySelector.delete(selector);
    bySelector.set(selector, {
      selector,
      action: raw.action,
      createdAt,
      ...(level ? {level} : {}),
      ...(hasOffset ? {dx, dy} : {}),
    });
  }
  return [...bySelector.values()];
}

function normalizeLevel(action: ElementAction, value: unknown): number {
  const min = action === 'darken' ? 1 : 0;
  const level = typeof value === 'number' && Number.isInteger(value) ? value : min;
  return action === 'hide' || action === 'move'
    ? 0
    : Math.min(Math.max(level, min), DARKEN_STEPS.length);
}

/** Applies an action on top of the element's current rule: darken stacks a step, invert keeps steps, move keeps offset */
export function stackRule(
  current: ElementRule | undefined,
  action: ElementAction,
): Pick<ElementRule, 'action' | 'level' | 'dx' | 'dy'> {
  const offset =
    current && (current.dx || current.dy)
      ? {dx: normalizeOffset(current.dx), dy: normalizeOffset(current.dy)}
      : {};
  if (!current || current.action === 'hide' || action === 'hide') {
    return {action, level: normalizeLevel(action, undefined)};
  }
  if (action === 'move') {
    return {
      action: current.action === 'move' ? 'move' : current.action,
      level: normalizeLevel(current.action, current.level),
      ...offset,
    };
  }
  if (current.action === 'move') {
    return {action, level: normalizeLevel(action, undefined), ...offset};
  }
  const level = normalizeLevel(current.action, current.level);
  if (action === 'darken') {
    return {action: current.action, level: Math.min(level + 1, DARKEN_STEPS.length), ...offset};
  }
  return {action: 'invert', level, ...offset};
}

function formatOffset(dx?: number, dy?: number): string {
  const x = normalizeOffset(dx);
  const y = normalizeOffset(dy);
  const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  return `${sign(x)}, ${sign(y)}`;
}

export function ruleLabel({action, level, dx, dy}: ElementRule): string {
  const hasOffset = Boolean(dx || dy);
  if (action === 'move') {
    const base = t('action_move', 'Move');
    return hasOffset ? `${base} (${formatOffset(dx, dy)})` : base;
  }
  const darken = `${t('action_darken', 'Darken')} ×${level ?? 1}`;
  let label =
    action === 'darken'
      ? darken
      : action === 'invert' && level
        ? `${t('action_invert', 'Invert')} + ${darken}`
        : t(`action_${action}`, action);
  if (hasOffset && action !== 'hide') {
    label = `${label} · ${t('action_move', 'Move')}`;
  }
  return label;
}

export function upsertRule(rules: ElementRule[], rule: ElementRule): ElementRule[] {
  return [...rules.filter((r) => r.selector !== rule.selector), rule];
}

export function removeRulesBySelectors(
  rules: readonly ElementRule[],
  selectors: ReadonlySet<string>,
): ElementRule[] {
  return rules.filter((r) => !selectors.has(r.selector));
}

export function findRuleConflict<T>(
  target: T,
  rules: readonly ElementRule[],
  matchElements: (selector: string) => Iterable<T>,
  isAncestor: (ancestor: T, descendant: T) => boolean,
): RuleConflict {
  const sameRules: ElementRule[] = [];
  const childRules: ElementRule[] = [];
  const parentRules: ElementRule[] = [];

  for (const rule of rules) {
    let matchedKind: RuleConflictKind = null;
    for (const el of matchElements(rule.selector)) {
      if (el === target) {
        matchedKind = 'same';
        break;
      }
      if (isAncestor(target, el)) {
        matchedKind = 'child';
      } else if (isAncestor(el, target) && matchedKind == null) {
        matchedKind = 'parent';
      }
    }
    if (matchedKind === 'same') {
      sameRules.push(rule);
    } else if (matchedKind === 'child') {
      childRules.push(rule);
    } else if (matchedKind === 'parent') {
      parentRules.push(rule);
    }
  }

  if (sameRules.length > 0) {
    return {kind: 'same', rules: sameRules};
  }
  if (childRules.length > 0) {
    return {kind: 'child', rules: childRules};
  }
  if (parentRules.length > 0) {
    return {kind: 'parent', rules: parentRules};
  }
  return {kind: null, rules: []};
}

export function rulesCSS(rules: readonly ElementRule[]): string[] {
  const lines: string[] = [];
  for (const {selector, action, level, dx, dy} of rules) {
    const target = `:is(${selector})`;
    if (action === 'hide') {
      lines.push(`${target} { display: none !important; }`);
      continue;
    }
    const decls: string[] = [];
    if (action === 'darken' || action === 'invert') {
      const filters = action === 'invert' ? ['invert(1) hue-rotate(180deg)'] : [];
      const steps = normalizeLevel(action, level);
      if (steps > 0) {
        filters.push(`brightness(${DARKEN_STEPS[steps - 1]})`);
      }
      if (filters.length > 0) {
        decls.push(`filter: ${filters.join(' ')} !important;`);
      }
    }
    const ox = normalizeOffset(dx);
    const oy = normalizeOffset(dy);
    if (ox !== 0 || oy !== 0) {
      decls.push(`translate: ${ox}px ${oy}px !important;`);
    }
    if (decls.length > 0) {
      lines.push(`html ${target} { ${decls.join(' ')} }`);
    }
  }
  return lines;
}

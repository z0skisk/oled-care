const MAX_LEVELS = 5;
const MAX_CLASSES = 2;
const GENERATED_PREFIX =
  /^(css|sc|jsx|emotion|styled|jss|makeStyles|svelte|astro|tw|_?ngcontent|_?nghost|data-v)-/i;
const STATE_CLASS =
  /^(is-|has-)|^(active|hover|focus|focused|selected|open|opened|show|shown|visible|hidden|current|disabled|loading|loaded)$/i;

interface Segment {
  node: Element;
  text: string;
  anchor: boolean;
}

export function isRoot(node: Element): boolean {
  return node.tagName === 'BODY' || node.tagName === 'HTML';
}

function looksGenerated(name: string, maxDigits = 3): boolean {
  if (name.length === 0 || name.length > 40 || GENERATED_PREFIX.test(name)) {
    return true;
  }
  if (new RegExp(`\\d{${maxDigits + 1},}`).test(name)) {
    return true;
  }
  return name.split(/[-_]+/).some(
    (part) =>
      (part.length >= 5 && /\d/.test(part) && /[a-z]/i.test(part)) ||
      (part.length >= 5 &&
        part.length <= 8 &&
        (part.match(/[A-Z]/g)?.length ?? 0) >= 3 &&
        /[a-z]/.test(part)),
  );
}

export function isStableId(id: string): boolean {
  return /^[a-z_][\w-]*$/i.test(id) && !looksGenerated(id, 2);
}

export function isStableClass(name: string): boolean {
  return (
    /^[a-z_][\w-]*$/i.test(name) &&
    !looksGenerated(name) &&
    !STATE_CLASS.test(name)
  );
}

function stableClasses(node: Element): string[] {
  return [...node.classList].filter(isStableClass).slice(0, MAX_CLASSES);
}

function nthOfType(node: Element): number {
  const siblings = node.parentElement
    ? Array.from(node.parentElement.children)
    : [node];
  const sameTag = siblings.filter((s) => s.tagName === node.tagName);
  return sameTag.length > 1 ? sameTag.indexOf(node) + 1 : 0;
}

function typeSelector(node: Element): string {
  const name =
    node.tagName === node.tagName.toUpperCase()
      ? node.tagName.toLowerCase()
      : node.tagName;
  return name.replace(/[^\w-]/g, (c) => `\\${c}`);
}

function segment(node: Element): Segment {
  if (node.id && isStableId(node.id)) {
    return {node, text: `#${node.id}`, anchor: true};
  }
  return {
    node,
    text:
      typeSelector(node) +
      stableClasses(node)
        .map((c) => `.${c}`)
        .join(''),
    anchor: false,
  };
}

function join(segments: Segment[]): string {
  return segments.map((s) => s.text).join(' > ');
}

export function fullPath(target: Element): string {
  const parts: string[] = [];
  for (let node: Element | null = target; node; node = node.parentElement) {
    const tag = typeSelector(node);
    if (isRoot(node)) {
      parts.unshift(tag);
      break;
    }
    const n = nthOfType(node);
    parts.unshift(n > 0 ? `${tag}:nth-of-type(${n})` : tag);
  }
  return parts.join(' > ');
}

export function buildSelector(
  target: Element,
  isUnique: (selector: string) => boolean,
): string {
  const segments: Segment[] = [];
  for (
    let node: Element | null = target;
    node && segments.length < MAX_LEVELS;
    node = node.parentElement
  ) {
    if (isRoot(node)) {
      break;
    }
    const seg = segment(node);
    segments.unshift(seg);
    if (isUnique(join(segments))) {
      return join(segments);
    }
    if (seg.anchor) {
      break;
    }
  }
  for (let i = segments.length - 1; i >= 0; i--) {
    const n = segments[i].anchor ? 0 : nthOfType(segments[i].node);
    if (n > 0) {
      segments[i] = {
        ...segments[i],
        text: `${segments[i].text}:nth-of-type(${n})`,
      };
      if (isUnique(join(segments))) {
        return join(segments);
      }
    }
  }
  return fullPath(target);
}

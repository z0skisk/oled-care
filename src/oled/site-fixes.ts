import type {OledFeature} from './controller';
import {createPageStyle} from './page-style';

interface SiteFixEntry {
  hosts: string[];
  css: string;
}

const SITE_FIXES: SiteFixEntry[] = [
  {
    hosts: ['facebook.com', 'messenger.com'],
    css: [
      '[style*="--chat-outgoing-message-bubble-background-color"] { background-image: none !important; }',
      'html.__fb-dark-mode svg[role="presentation"] { filter: none !important; }',
      'html.__fb-dark-mode {',
      '  --darkreader-bg--hover-overlay: rgba(255, 255, 255, 0.1) !important;',
      '  --darkreader-bg--press-overlay: rgba(255, 255, 255, 0.2) !important;',
      '  --darkreader-bg--secondary-button-background: rgba(255, 255, 255, 0.1) !important;',
      '  --darkreader-bg--secondary-button-background-floating: #4b4c4f !important;',
      '  --darkreader-bg--primary-icon: #e4e6eb !important;',
      '  --darkreader-bg--secondary-icon: #b0b3b8 !important;',
      '  --darkreader-bg--always-white: #ffffff !important;',
      '  --darkreader-bg--fds-white: #ffffff !important;',
      '  --darkreader-bg--fds-white-alpha-10: rgba(255, 255, 255, 0.1) !important;',
      '  --darkreader-bg--fds-white-alpha-20: rgba(255, 255, 255, 0.2) !important;',
      '  --darkreader-bg--fds-white-alpha-30: rgba(255, 255, 255, 0.3) !important;',
      '  --darkreader-bg--fds-white-alpha-50: rgba(255, 255, 255, 0.5) !important;',
      '}',
    ].join('\n'),
  },
  {
    // Ribbon colors are animated, and animations override the themed background
    hosts: ['apple.com'],
    css: [
      '[class*="ac-ribbon"], [class*="ac-ribbon"] * { animation-name: none !important; }',
      '[class*="ac-ribbon"][class*="content-wrapper"] { background-color: var(--darkreader-bg--ribbon-background-color) !important; }',
    ].join('\n'),
  },
  {
    // Black call-to-action buttons would vanish on the black page
    hosts: ['tailwindcss.com'],
    css: 'a.bg-black { background-color: #fff !important; color: #000 !important; }',
  },
  {
    // The hero glow is a canvas painted for a white page: invert it and the triangle with it
    hosts: ['vercel.com'],
    css: [
      'main section:first-of-type canvas { filter: invert(1) hue-rotate(180deg) !important; }',
      'main section:first-of-type svg > polygon { fill: #fff !important; }',
    ].join('\n'),
  },
];

function matchesHost(host: string, pattern: string): boolean {
  return host === pattern || host.endsWith(`.${pattern}`);
}

// Slider tracks are often grey fills that "Greys -> black" erases; an outline keeps them visible without adding light
// (Radix and similar: the track is the slider root's first child, next to the thumb — never a button or icon)
const SLIDER_TRACK_CSS = ':has(> span > [role="slider"], > [role="slider"]) > :first-child:not(button):not([role="button"]):not(a):not(:has(svg)):not(:has([role="slider"])):not([role="slider"]) { box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.2) !important; }';

export function siteFixCSS(host: string): string {
  return SITE_FIXES.filter((fix) =>
    fix.hosts.some((pattern) => matchesHost(host, pattern)),
  )
    .map((fix) => fix.css)
    .join('\n');
}

export function createSiteFixesFeature(): OledFeature {
  let style: ReturnType<typeof createPageStyle> | null = null;
  let enabled = false;

  function sync(): void {
    if (
      typeof document === 'undefined' ||
      document.documentElement?.namespaceURI !== 'http://www.w3.org/1999/xhtml'
    ) {
      return;
    }
    style ??= createPageStyle('site-fixes');
    style.set(enabled ? `${SLIDER_TRACK_CSS}\n${siteFixCSS(location.hostname.toLowerCase())}` : '');
  }
  return {
    name: 'site-fixes',
    init() {
      sync();
    },
    setEnabled(next: boolean) {
      enabled = next;
      sync();
    },
    handle() {},
  };
}

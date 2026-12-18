import {applyOledTone, oledToneCacheKey} from '../../../oled/tone';
import type {Theme} from '../../definitions';
import {applyColorMatrix, createFilterMatrix} from '../../generators/utils/matrix';
import {getRegisteredColor, registerColor} from '../../inject/dynamic-theme/palette';
import type {RGBA, HSLA} from '../../utils/color';
import {parseToHSLWithCache, rgbToHSL, hslToRGB, rgbToString, rgbToHexString} from '../../utils/color';
import {scale} from '../../utils/math';


type HSLModifyFunction = ((hsl: HSLA) => HSLA) | ((hsl: HSLA, pole: HSLA) => HSLA) | ((hsl: HSLA, pole: HSLA, anotherPole: HSLA) => HSLA);

function getBgPole(theme: Theme) {
    const isDarkScheme = theme.mode === 1;
    const prop: keyof Theme = isDarkScheme ? 'darkSchemeBackgroundColor' : 'lightSchemeBackgroundColor';
    return theme[prop];
}

function getFgPole(theme: Theme) {
    const isDarkScheme = theme.mode === 1;
    const prop: keyof Theme = isDarkScheme ? 'darkSchemeTextColor' : 'lightSchemeTextColor';
    return theme[prop];
}

const colorModificationCache = new Map<HSLModifyFunction, Map<string, string>>();

export function clearColorModificationCache(): void {
    colorModificationCache.clear();
}

const rgbCacheKeys: Array<keyof RGBA> = ['r', 'g', 'b', 'a'];

export const themeCacheKeys: Array<keyof Theme> = [
    'mode',
    'brightness',
    'contrast',
    'grayscale',
    'sepia',
    'darkSchemeBackgroundColor',
    'darkSchemeTextColor',
    'lightSchemeBackgroundColor',
    'lightSchemeTextColor',
    'darkSite',
];

function getCacheId(rgb: RGBA, theme: Theme, poleA?: string, poleB?: string): string {
    let resultId = '';
    rgbCacheKeys.forEach((key) => {
        resultId += `${rgb[key]};`;
    });
    themeCacheKeys.forEach((key) => {
        resultId += `${theme[key]};`;
    });
    resultId += `${poleA};${poleB}${oledToneCacheKey()}`;
    return resultId;
}

function modifyColorWithCache(rgb: RGBA, theme: Theme, modifyHSL: HSLModifyFunction, poleColor?: string, anotherPoleColor?: string): string {
    let fnCache: Map<string, string>;
    if (colorModificationCache.has(modifyHSL)) {
        fnCache = colorModificationCache.get(modifyHSL)!;
    } else {
        fnCache = new Map();
        colorModificationCache.set(modifyHSL, fnCache);
    }
    const id = getCacheId(rgb, theme, poleColor, anotherPoleColor);
    if (fnCache.has(id)) {
        return fnCache.get(id)!;
    }

    const hsl = rgbToHSL(rgb);
    const pole = poleColor == null ? null : parseToHSLWithCache(poleColor);
    const anotherPole = anotherPoleColor == null ? null : parseToHSLWithCache(anotherPoleColor);
    const modified = modifyHSL(hsl, pole!, anotherPole!);
    const {r, g, b, a} = hslToRGB(modified);
    const matrix = createFilterMatrix({...theme, mode: 0});
    const [rf, gf, bf] = applyOledTone(
        applyColorMatrix([r, g, b], matrix),
        theme.mode,
        modifyHSL === modifyFgHSL || modifyHSL === keepFgHSL,
        a,
    );

    const color = (a === 1 ?
        rgbToHexString({r: rf, g: gf, b: bf}) :
        rgbToString({r: rf, g: gf, b: bf, a}));

    if (fnCache.size >= 1024) {
        fnCache.clear();
    }
    fnCache.set(id, color);
    return color;
}

function noopHSL(hsl: HSLA): HSLA {
    return hsl;
}

export function modifyColor(rgb: RGBA, theme: Theme): string {
    return modifyColorWithCache(rgb, theme, noopHSL);
}

function modifyAndRegisterColor(
    type: 'background' | 'text' | 'border',
    rgb: RGBA,
    theme: Theme,
    modifier: (rgb: RGBA, theme: Theme) => string,
) {
    const registered = getRegisteredColor(type, rgb);
    if (registered) {
        return registered;
    }
    const value = modifier(rgb, theme);
    return registerColor(type, rgb, value);
}

function modifyLightSchemeColor(rgb: RGBA, theme: Theme): string {
    const poleBg = getBgPole(theme);
    const poleFg = getFgPole(theme);
    return modifyColorWithCache(rgb, theme, modifyLightModeHSL, poleFg, poleBg);
}

function modifyLightModeHSL({h, s, l, a}: HSLA, poleFg: HSLA, poleBg: HSLA): HSLA {
    const isDark = l < 0.5;
    let isNeutral: boolean;
    if (isDark) {
        isNeutral = l < 0.2 || s < 0.12;
    } else {
        const isBlue = h > 200 && h < 280;
        isNeutral = s < 0.24 || (l > 0.8 && isBlue);
    }

    let hx = h;
    let sx = s;
    if (isNeutral) {
        if (isDark) {
            hx = poleFg.h;
            sx = poleFg.s;
        } else {
            hx = poleBg.h;
            sx = poleBg.s;
        }
    }

    const lx = scale(l, 0, 1, poleFg.l, poleBg.l);

    return {h: hx, s: sx, l: lx, a};
}

const MAX_BG_LIGHTNESS = 0.4;
const BRAND_MIN_SATURATION = 0.3;
const BRAND_MAX_LUMINANCE = 0.3;

// Saturated surfaces that already carry light text (buttons, badges) keep their color
function isBrandColor(hsl: HSLA): boolean {
    if (hsl.s < BRAND_MIN_SATURATION || hsl.l < 0.2) {
        return false;
    }
    const {r, g, b} = hslToRGB(hsl);
    const lin = (c: number) => {
        const v = c / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) <= BRAND_MAX_LUMINANCE;
}
const MAX_TINT_ALPHA = 0.2;

function hslChroma({s, l}: HSLA): number {
    return s * (1 - Math.abs(2 * l - 1));
}

function modifyBgHSL({h, s, l, a}: HSLA, pole: HSLA): HSLA {
    const isDark = l < 0.5;
    const isBlue = h > 200 && h < 280;
    const isPaleTint = l > 0.75 && hslChroma({h, s, l}) < 0.06;
    const isNeutral = s < 0.12 || isPaleTint || (l > 0.8 && isBlue);
    // Faint grey tints (hover/selected overlays) flip: a shade on a light page becomes a glow on a dark one
    if (a != null && a <= MAX_TINT_ALPHA && s < 0.12) {
        return {h: 0, s: 0, l: 1 - l, a};
    }
    if (isBrandColor({h, s, l, a})) {
        return {h, s, l, a};
    }
    if (isDark) {
        const lx = scale(l, 0, 0.5, 0, MAX_BG_LIGHTNESS);
        if (isNeutral) {
            const hx = pole.h;
            const sx = pole.s;
            return {h: hx, s: sx, l: lx, a};
        }
        return {h, s, l: lx, a};
    }

    let lx = scale(l, 0.5, 1, MAX_BG_LIGHTNESS, pole.l);

    if (isNeutral) {
        const hx = pole.h;
        const sx = pole.s;
        return {h: hx, s: sx, l: lx, a};
    }

    let hx = h;
    const isYellow = h > 60 && h < 180;
    if (isYellow) {
        const isCloserToGreen = h > 120;
        if (isCloserToGreen) {
            hx = scale(h, 120, 180, 135, 180);
        } else {
            hx = scale(h, 60, 120, 60, 105);
        }
    }

    // Lower the lightness, if the resulting
    // hue is in lower yellow spectrum.
    if (hx > 40 && hx < 80) {
        lx *= 0.75;
    }

    return {h: hx, s, l: lx, a};
}

// Page bases (#0f0f0f, #0d1117, #0f172a, #15202b, #1b2838, #1e1f22, #212121, #242526)
// sit at or below this lightness with low RGB chroma; elevated dark cards sit between
// base and DARK_SITE_CARD_LIGHTNESS. Neutral greys (chroma < 0.04) and cool slate/navy
// dark themes (hue 190..250, chroma < 0.12) snap to true black, while chromatic dark
// glows/accents (green, purple, red, amber) stay untouched.
const DARK_SITE_BASE_LIGHTNESS = 0.165;
const DARK_SITE_CARD_LIGHTNESS = 0.34;
const DARK_SITE_NEUTRAL_CHROMA = 0.04;
const DARK_SITE_SLATE_CHROMA = 0.12;

function isDarkSiteNeutral(hsl: HSLA): boolean {
    const chroma = hslChroma(hsl);
    if (chroma < DARK_SITE_NEUTRAL_CHROMA) {
        return true;
    }
    return hsl.h >= 190 && hsl.h <= 250 && chroma < DARK_SITE_SLATE_CHROMA;
}

// Dark page: neutral/slate dark bases snap to the OLED pole, elevated dark cards deepen while keeping subtle lift,
// and colored dark glows/brand surfaces, faint hover tints, and light elements stay untouched
function modifyDarkSiteBgHSL(hsl: HSLA, pole: HSLA): HSLA {
    const isTint = hsl.a != null && hsl.a <= MAX_TINT_ALPHA;
    if (isTint || !isDarkSiteNeutral(hsl)) {
        return hsl;
    }
    if (hsl.l <= DARK_SITE_BASE_LIGHTNESS) {
        return {...pole, a: hsl.a};
    }
    if (hsl.l <= DARK_SITE_CARD_LIGHTNESS) {
        const lx = scale(hsl.l, DARK_SITE_BASE_LIGHTNESS, DARK_SITE_CARD_LIGHTNESS, Math.min(pole.l + 0.04, 0.2), 0.22);
        return {h: pole.h, s: pole.s, l: lx, a: hsl.a};
    }
    return hsl;
}

function _modifyBackgroundColor(rgb: RGBA, theme: Theme) {
    if (theme.mode === 0) {
        return modifyLightSchemeColor(rgb, theme);
    }
    const pole = getBgPole(theme);
    return modifyColorWithCache(rgb, theme, theme.darkSite ? modifyDarkSiteBgHSL : modifyBgHSL, pole);
}

export function modifyBackgroundColor(rgb: RGBA, theme: Theme, shouldRegisterColorVariable = true): string {
    if (!shouldRegisterColorVariable) {
        return _modifyBackgroundColor(rgb, theme);
    }
    return modifyAndRegisterColor('background', rgb, theme, _modifyBackgroundColor);
}

const MIN_FG_LIGHTNESS = 0.55;

function modifyBlueFgHue(hue: number): number {
    return scale(hue, 205, 245, 205, 220);
}

function modifyFgHSL({h, s, l, a}: HSLA, pole: HSLA): HSLA {
    const isLight = l > 0.5;
    const isNeutral = l < 0.2 || s < 0.24;
    const isBlue = !isNeutral && h > 205 && h < 245;
    if (isLight) {
        const lx = scale(l, 0.5, 1, MIN_FG_LIGHTNESS, pole.l);
        if (isNeutral) {
            const hx = pole.h;
            const sx = pole.s;
            return {h: hx, s: sx, l: lx, a};
        }
        let hx = h;
        if (isBlue) {
            hx = modifyBlueFgHue(h);
        }
        return {h: hx, s, l: lx, a};
    }

    if (isNeutral) {
        const hx = pole.h;
        const sx = pole.s;
        const lx = scale(l, 0, 0.5, pole.l, MIN_FG_LIGHTNESS);
        return {h: hx, s: sx, l: lx, a};
    }

    let hx = h;
    let lx: number;
    if (isBlue) {
        hx = modifyBlueFgHue(h);
        lx = scale(l, 0, 0.5, pole.l, Math.min(1, MIN_FG_LIGHTNESS + 0.05));
    } else {
        lx = scale(l, 0, 0.5, pole.l, MIN_FG_LIGHTNESS);
    }

    return {h: hx, s, l: lx, a};
}

// Same as noopHSL, but a distinct function so text keeps its own cache and tone channel
function keepFgHSL(hsl: HSLA): HSLA {
    return hsl;
}

function _modifyForegroundColor(rgb: RGBA, theme: Theme) {
    if (theme.mode === 0) {
        return modifyLightSchemeColor(rgb, theme);
    }
    if (theme.darkSite) {
        return modifyColorWithCache(rgb, theme, keepFgHSL);
    }
    const pole = getFgPole(theme);
    return modifyColorWithCache(rgb, theme, modifyFgHSL, pole);
}

export function modifyForegroundColor(rgb: RGBA, theme: Theme, shouldRegisterColorVariable = true): string {
    if (!shouldRegisterColorVariable) {
        return _modifyForegroundColor(rgb, theme);
    }
    return modifyAndRegisterColor('text', rgb, theme, _modifyForegroundColor);
}

function modifyBorderHSL({h, s, l, a}: HSLA, poleFg: HSLA, poleBg: HSLA): HSLA {
    const isOledBg = poleBg.l <= 0.05;
    const isNeutral = l < 0.2 || s < 0.24 || hslChroma({h, s, l}) < 0.12;

    if (isOledBg && isNeutral) {
        // Keep pure/near-black borders dark so buttons & players with black borders don't get phantom grey boxes
        if (l <= 0.08) {
            return {h: 0, s: 0, l, a};
        }
        // Subtle pure-neutral hairline on #000000 (no warm/brown tint, no glaring #808080 wireframe)
        const lx = scale(l, 0.08, 1, 0.22, 0.11);
        return {h: 0, s: 0, l: lx, a};
    }

    const isDark = l < 0.5;
    let hx = h;
    let sx = s;

    if (isNeutral) {
        if (isDark) {
            hx = poleFg.h;
            sx = poleFg.s;
        } else {
            hx = poleBg.h;
            sx = poleBg.s;
        }
    }

    const lx = scale(l, 0, 1, 0.5, 0.2);

    return {h: hx, s: sx, l: lx, a};
}

function _modifyBorderColor(rgb: RGBA, theme: Theme) {
    if (theme.mode === 0) {
        return modifyLightSchemeColor(rgb, theme);
    }
    if (theme.darkSite) {
        return modifyColorWithCache(rgb, theme, noopHSL);
    }
    const poleFg = getFgPole(theme);
    const poleBg = getBgPole(theme);
    return modifyColorWithCache(rgb, theme, modifyBorderHSL, poleFg, poleBg);
}

export function modifyBorderColor(rgb: RGBA, theme: Theme, shouldRegisterColorVariable = true): string {
    if (!shouldRegisterColorVariable) {
        return _modifyBorderColor(rgb, theme);
    }
    return modifyAndRegisterColor('border', rgb, theme, _modifyBorderColor);
}

export function modifyShadowColor(rgb: RGBA, theme: Theme): string {
    return modifyBackgroundColor(rgb, theme);
}

export function modifyGradientColor(rgb: RGBA, theme: Theme): string {
    return modifyBackgroundColor(rgb, theme);
}

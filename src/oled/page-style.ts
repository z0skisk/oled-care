// A <style> element instead of an adopted sheet: some page scripts (e.g. ad blockers)
// overwrite document.adoptedStyleSheets and would silently drop ours.
// The "stylus" class makes the dynamic engine leave it untouched.
export interface PageStyle {
  set(css: string): void;
}

export function createPageStyle(name: string): PageStyle {
  let element: HTMLStyleElement | null = null;
  return {
    set(css: string) {
      if (!css) {
        element?.remove();
        return;
      }
      if (!element) {
        element = document.createElement('style');
        element.className = `stylus oledcare--${name}`;
      }
      if (element.textContent !== css) {
        element.textContent = css;
      }
      if (!element.isConnected) {
        document.documentElement.append(element);
      }
    },
  };
}

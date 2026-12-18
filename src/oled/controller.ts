export interface OledFeature {
  readonly name: string;
  init(): void | Promise<void>;
  setEnabled(enabled: boolean): void;
  handle(action: string, value?: unknown): void | Promise<void>;
}

export interface FeatureController {
  initAll(): void;
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  dispatch(featureName: string, action: string, value?: unknown): void;
}

export function createFeatureController(
  features: readonly OledFeature[],
): FeatureController {
  let initialized = false;
  let active = false;

  return {
    initAll() {
      if (initialized) {
        return;
      }
      initialized = true;
      for (const feature of features) {
        Promise.resolve(feature.init()).catch(() => undefined);
      }
    },
    setEnabled(enabled: boolean) {
      if (active === enabled) {
        return;
      }
      active = enabled;
      for (const feature of features) {
        feature.setEnabled(enabled);
      }
    },
    isEnabled() {
      return active;
    },
    dispatch(featureName: string, action: string, value?: unknown) {
      if (!active) {
        return;
      }
      const target = features.find((f) => f.name === featureName);
      if (target) {
        Promise.resolve(target.handle(action, value)).catch(() => undefined);
      }
    },
  };
}

import {
  CEILING_CHANNEL,
  DEFAULT_SETTINGS,
  DEFAULT_TEXT_COLOR,
  DEFAULT_THEME,
  DIM_VIDEO_DEFAULT,
  DIM_VIDEO_KEY,
  ELEMENT_RULES_FEATURE,
  FLOATING_PANEL_FEATURE,
  FLOOR_CHANNEL,
  IMAGE_CHANNEL,
  LIGHTS_OFF_FEATURE,
  LIGHTS_OFF_OPACITY_DEFAULT,
  LIGHTS_OFF_OPACITY_KEY,
  LIGHTS_OFF_OPACITY_MAX,
  LIGHTS_OFF_OPACITY_MIN,
  LIGHTS_OFF_OPACITY_STEP,
  LOGO_COVER_FEATURE,
  SETTINGS_KEY,
  TEXT_CHANNEL,
  THEME_MAX,
  THEME_MIN,
  THEME_STEP,
} from '../shared/defaults';
import {buildBackupPayload, parseBackupPayload} from '../shared/backup';
import {setUiLanguage, t} from '../shared/i18n';
import {DEFAULT_SCHEDULE} from '../shared/schedule';
import {
  ceilingStrengthToPercent,
  clampLevel,
  defaultBgForStyle,
  effectiveBgColor,
  getSiteMode,
  normalizeSettings,
  percentToCeilingStrength,
  resetThemeField,
  resetThemeScope,
  resolveLevel,
  resolveThemeForHost,
  setSiteMode,
} from '../shared/scope';
import {
  elementRulesKey,
  getValues,
  globalKey,
  isContextValid,
  logoCoverKey,
  removeValue,
  removeValues,
  setValue,
  setValues,
  siteChannelKey,
} from '../shared/storage';
import type {
  ElementRule,
  ExtensionSettings,
  LogoCoverSettings,
  OledChannel,
  PopupState,
  ScrollbarStyle,
  SiteMode,
  ThemeConfig,
  UiLanguage,
} from '../shared/types';
import {BG_MESSAGE} from '../shared/types';
import {normalizeRules, ruleLabel} from '../oled/element-rules';
import {normalizeOpacity} from '../oled/lights-off';
import {emptyCoverSettings, normalizeCoverSettings} from '../oled/logo-cover';
import {
  checkboxControl,
  colorControl,
  el,
  sliderControl,
  switchPair,
  withResetRow,
} from './components';

export interface ControlPanelOptions {
  container: HTMLElement;
  variant: 'popup' | 'floating';
  onAction(
    feature: string,
    action: string,
    value?: unknown,
    closeAfter?: boolean,
  ): Promise<void> | void;
  onClose?: () => void;
  onDragHandle?: (header: HTMLElement, interactiveNodes: HTMLElement[]) => void;
  onRendered?: () => void;
}

export interface ControlPanelHandle {
  load(): Promise<void>;
  destroy(): void;
}

const LIVE_MS = 100;

const CHANNELS = {
  floor: FLOOR_CHANNEL,
  ceiling: CEILING_CHANNEL,
  text: TEXT_CHANNEL,
  images: IMAGE_CHANNEL,
} as const;

interface UIState {
  popup: PopupState | null;
  stored: Record<string, unknown>;
  scope: 'all' | 'site' | null;
  view: 'main' | 'settings';
  tab: 'theme' | 'tools';
  importOpen: boolean;
  importStatus: string;
}

export function mountControlPanel(options: ControlPanelOptions): ControlPanelHandle {
  const ui: UIState = {
    popup: null,
    stored: {},
    scope: null,
    view: 'main',
    tab: 'theme',
    importOpen: false,
    importStatus: '',
  };

  let settingsMutationSeq = 0;
  let isSilentEditing = false;
  let destroyed = false;
  let storageListener:
    | ((changes: Record<string, chrome.storage.StorageChange>, area: string) => void)
    | null = null;

  // Slider/color drags write at most every LIVE_MS; the final commit always goes through
  const liveJobs = new Map<string, {timer: ReturnType<typeof setTimeout>; run(): void}>();

  function live(key: string, commit: boolean, run: () => void): void {
    const job = liveJobs.get(key);
    if (commit) {
      if (job) {
        clearTimeout(job.timer);
        liveJobs.delete(key);
      }
      run();
      return;
    }
    if (job) {
      job.run = run;
      return;
    }
    const next = {
      run,
      timer: setTimeout(() => {
        liveJobs.delete(key);
        next.run();
      }, LIVE_MS),
    };
    liveJobs.set(key, next);
  }

  function section(title: string, ...children: HTMLElement[]): HTMLDivElement {
    const group = el('div', 'group');
    group.append(el('div', 'section-title', title), ...children);
    return group;
  }

  function currentHost(): string | null {
    return ui.popup?.host ?? null;
  }

  function hasAnySiteOverride(): boolean {
    const host = currentHost();
    const settings = ui.popup?.settings;
    if (!host || !settings) {
      return false;
    }
    const siteTheme = settings.siteThemes[host];
    if (siteTheme && Object.keys(siteTheme).length > 0) {
      return true;
    }
    if (getSiteMode(settings, host) !== 'auto') {
      return true;
    }
    return Object.values(CHANNELS).some(
      (ch) => clampLevel(ui.stored[siteChannelKey(ch, host)], ch) != null,
    );
  }

  function hasAnyGlobalChange(): boolean {
    const settings = ui.popup?.settings;
    if (!settings) {
      return false;
    }
    if (
      settings.enableByDefault !== DEFAULT_SETTINGS.enableByDefault ||
      settings.schedule.enabled !== DEFAULT_SCHEDULE.enabled ||
      settings.schedule.start !== DEFAULT_SCHEDULE.start ||
      settings.schedule.end !== DEFAULT_SCHEDULE.end ||
      settings.theme.style !== DEFAULT_THEME.style ||
      settings.theme.scrollbar !== DEFAULT_THEME.scrollbar ||
      settings.theme.brightness !== DEFAULT_THEME.brightness ||
      settings.theme.contrast !== DEFAULT_THEME.contrast ||
      effectiveBgColor(settings.theme) !== defaultBgForStyle(settings.theme.style) ||
      settings.theme.textColor !== DEFAULT_TEXT_COLOR
    ) {
      return true;
    }
    if (
      typeof ui.stored[DIM_VIDEO_KEY] === 'boolean' &&
      ui.stored[DIM_VIDEO_KEY] !== DIM_VIDEO_DEFAULT
    ) {
      return true;
    }
    if (
      typeof ui.stored[LIGHTS_OFF_OPACITY_KEY] === 'number' &&
      ui.stored[LIGHTS_OFF_OPACITY_KEY] !== LIGHTS_OFF_OPACITY_DEFAULT
    ) {
      return true;
    }
    return Object.values(CHANNELS).some((ch) => {
      const val = clampLevel(ui.stored[globalKey(ch)], ch);
      return val != null && val !== ch.defaultValue;
    });
  }

  function activeScope(): 'all' | 'site' {
    if (!currentHost()) {
      return 'all';
    }
    // Sites with a built-in profile are tuned per site, so edits default to this site
    return ui.scope ?? (hasAnySiteOverride() || ui.popup!.profile.length > 0 ? 'site' : 'all');
  }

  function oledStorageKeys(host: string | null): string[] {
    return [
      ...Object.values(CHANNELS).flatMap((ch) => [
        globalKey(ch),
        ...(host ? [siteChannelKey(ch, host)] : []),
      ]),
      DIM_VIDEO_KEY,
      LIGHTS_OFF_OPACITY_KEY,
      ...(host ? [elementRulesKey(host), logoCoverKey(host)] : []),
    ];
  }

  function attachStorageListener(): void {
    if (storageListener || !isContextValid() || !chrome.storage?.onChanged) {
      return;
    }
    storageListener = (changes, area) => {
      if (area !== 'local' || destroyed || isSilentEditing) {
        return;
      }
      const tracked = new Set(oledStorageKeys(currentHost()));
      const relevant = Object.keys(changes).some(
        (key) => key === SETTINGS_KEY || tracked.has(key),
      );
      if (relevant) {
        void load();
      }
    };
    chrome.storage.onChanged.addListener(storageListener);
  }

  async function load(): Promise<void> {
    if (!isContextValid() || destroyed) {
      return;
    }
    attachStorageListener();
    const seq = ++settingsMutationSeq;
    const popup = (await chrome.runtime
      .sendMessage({type: BG_MESSAGE.GET_POPUP_STATE})
      .catch(() => null)) as PopupState | null;
    if (!popup || destroyed || seq !== settingsMutationSeq) {
      return;
    }
    const stored = await getValues(oledStorageKeys(popup.host));
    if (destroyed || seq !== settingsMutationSeq) {
      return;
    }
    ui.popup = popup;
    ui.stored = stored;
    render();
  }

  async function mutateSettings(
    updater: (current: ExtensionSettings) => ExtensionSettings,
    shouldRender = true,
  ): Promise<void> {
    if (!ui.popup || !isContextValid() || destroyed) {
      return;
    }
    isSilentEditing = !shouldRender;
    const seq = ++settingsMutationSeq;
    const next = normalizeSettings(updater(ui.popup.settings));
    ui.popup = {...ui.popup, settings: next};
    const refreshed = (await chrome.runtime
      .sendMessage({
        type: BG_MESSAGE.SAVE_SETTINGS,
        settings: next,
      })
      .catch(() => null)) as PopupState | null;
    if (destroyed || seq !== settingsMutationSeq) {
      return;
    }
    if (refreshed) {
      ui.popup = refreshed;
    }
    if (shouldRender) {
      isSilentEditing = false;
      render();
    }
  }

  function sendTabOledCommand(
    feature: string,
    action: string,
    value?: unknown,
    closeAfter = false,
  ): Promise<void> {
    return Promise.resolve(options.onAction(feature, action, value, closeAfter));
  }

  function setThemeField<K extends keyof ThemeConfig>(
    field: K,
    value: ThemeConfig[K],
    commit = true,
  ): void {
    const scope = activeScope();
    const host = currentHost();
    void mutateSettings((s) => {
      if (scope === 'site' && host) {
        return {
          ...s,
          siteThemes: {
            ...s.siteThemes,
            [host]: {...s.siteThemes[host], [field]: value},
          },
        };
      }
      return {
        ...s,
        theme: {...s.theme, [field]: value},
      };
    }, commit);
  }

  function resetSingleThemeField(field: keyof ThemeConfig): void {
    const scope = activeScope();
    const host = currentHost();
    void mutateSettings((s) => resetThemeField(s, scope, host, field));
  }

  function setChannelValue(ch: OledChannel, value: number, commit = true): void {
    const scope = activeScope();
    const host = currentHost();
    const key = scope === 'site' && host ? siteChannelKey(ch, host) : globalKey(ch);
    isSilentEditing = !commit;
    ui.stored[key] = value;
    const p = setValue(key, value);
    if (commit) {
      void p.then(() => {
        if (!destroyed) {
          isSilentEditing = false;
          render();
        }
      });
    }
  }

  function resetChannel(ch: OledChannel): void {
    const scope = activeScope();
    const host = currentHost();
    if (scope === 'site' && host) {
      const key = siteChannelKey(ch, host);
      delete ui.stored[key];
      void removeValue(key).then(() => !destroyed && render());
    } else {
      const key = globalKey(ch);
      delete ui.stored[key];
      void removeValue(key).then(() => !destroyed && render());
    }
  }

  async function resetActiveScope(): Promise<void> {
    const scope = activeScope();
    const host = currentHost();
    if (!ui.popup || destroyed) {
      return;
    }
    if (scope === 'site' && host) {
      const keys = Object.values(CHANNELS).map((ch) => siteChannelKey(ch, host));
      keys.forEach((k) => delete ui.stored[k]);
      await removeValues(keys);
      await mutateSettings((s) => setSiteMode(resetThemeScope(s, 'site', host), host, 'auto'));
      return;
    }

    const keys = [
      ...Object.values(CHANNELS).map((ch) => globalKey(ch)),
      DIM_VIDEO_KEY,
      LIGHTS_OFF_OPACITY_KEY,
    ];
    keys.forEach((k) => delete ui.stored[k]);
    await removeValues(keys);
    await mutateSettings((s) => ({
      ...resetThemeScope(s, 'all', null),
      schedule: {...DEFAULT_SCHEDULE},
    }));
  }

  function getRules(): ElementRule[] {
    const host = currentHost();
    return host ? normalizeRules(ui.stored[elementRulesKey(host)]) : [];
  }

  function getCover(): LogoCoverSettings {
    const host = currentHost();
    return host
      ? normalizeCoverSettings(ui.stored[logoCoverKey(host)])
      : emptyCoverSettings();
  }

  function render(): void {
    if (destroyed || !ui.popup) {
      return;
    }

    const {settings, host, decision, detectedDark} = ui.popup;
    setUiLanguage(settings.language);
    const scope = activeScope();
    const isSiteScope = scope === 'site' && host != null;
    const resolvedTheme = resolveThemeForHost(settings, isSiteScope ? host : null);

    const channelState = (ch: OledChannel) => {
      const siteRaw = host ? ui.stored[siteChannelKey(ch, host)] : undefined;
      const globalRaw = ui.stored[globalKey(ch)];
      const hasSite = clampLevel(siteRaw, ch) != null;
      const globalVal = resolveLevel(globalRaw, undefined, ch).value;
      const effective = resolveLevel(globalRaw, siteRaw, ch).value;
      return {
        value: isSiteScope ? effective : globalVal,
        hasSite,
        canReset: isSiteScope ? hasSite : globalVal !== ch.defaultValue,
      };
    };

    const dimVideo =
      typeof ui.stored[DIM_VIDEO_KEY] === 'boolean'
        ? (ui.stored[DIM_VIDEO_KEY] as boolean)
        : DIM_VIDEO_DEFAULT;

    const lightsOffOpacity = normalizeOpacity(ui.stored[LIGHTS_OFF_OPACITY_KEY]);

    const nodes: HTMLElement[] = [];

    // 1. Header
    const isFloating = options.variant === 'floating';
    const header = el('header', isFloating ? 'header header--drag' : 'header');
    if (isFloating) {
      header.title = 'Alt+Shift+R';
    }

    if (ui.view === 'settings') {
      const backBtn = el('button', 'header__back', t('back', '← Back'));
      backBtn.addEventListener('click', () => {
        ui.view = 'main';
        ui.importOpen = false;
        ui.importStatus = '';
        render();
      });
      const title = el('span', 'brand brand--sub', t('settings', 'Settings'));
      const interactive: HTMLElement[] = [backBtn];
      header.append(backBtn, title);
      if (isFloating) {
        const closeBtn = el('button', 'header__close', '×');
        closeBtn.title = `${t('close', 'Close')} (Esc)`;
        closeBtn.addEventListener('click', () => options.onClose?.());
        header.append(closeBtn);
        interactive.push(closeBtn);
        options.onDragHandle?.(header, interactive);
      }
      nodes.push(header);

      // General settings: Language, Auto-enable, Schedule
      const langBar = el('div', 'lang-bar');
      const langs: Array<{id: UiLanguage; label: string}> = [
        {id: 'auto', label: t('lang_auto', 'Auto')},
        {id: 'en', label: t('lang_en', 'English')},
        {id: 'vi', label: t('lang_vi', 'Tiếng Việt')},
      ];
      for (const item of langs) {
        const btn = el(
          'button',
          item.id === settings.language ? 'mode-bar__btn is-active' : 'mode-bar__btn',
          item.label,
        );
        btn.addEventListener('click', () => {
          void mutateSettings((s) => ({...s, language: item.id}));
        });
        langBar.append(btn);
      }

      const generalNodes: HTMLElement[] = [
        el('div', 'field-label', t('language', 'Language')),
        withResetRow(langBar, settings.language !== DEFAULT_SETTINGS.language, () => {
          void mutateSettings((s) => ({...s, language: DEFAULT_SETTINGS.language}));
        }),
        withResetRow(
          checkboxControl({
            label: t('auto_enable_all', 'Auto-enable on all sites'),
            title: t('auto_enable_all_desc', ''),
            checked: settings.enableByDefault,
            onChange: (checked) => {
              void mutateSettings((s) => ({...s, enableByDefault: checked}));
            },
          }),
          settings.enableByDefault !== DEFAULT_SETTINGS.enableByDefault,
          () => {
            void mutateSettings((s) => ({
              ...s,
              enableByDefault: DEFAULT_SETTINGS.enableByDefault,
            }));
          },
        ),
      ];

      const scheduleChanged =
        settings.schedule.enabled !== DEFAULT_SCHEDULE.enabled ||
        settings.schedule.start !== DEFAULT_SCHEDULE.start ||
        settings.schedule.end !== DEFAULT_SCHEDULE.end;
      generalNodes.push(
        withResetRow(
          checkboxControl({
            label: t('schedule_label', 'Schedule'),
            title: t('schedule_desc', 'Only run during the selected hours'),
            checked: settings.schedule.enabled,
            onChange: (checked) => {
              void mutateSettings((s) => ({
                ...s,
                schedule: {...s.schedule, enabled: checked},
              }));
            },
          }),
          scheduleChanged,
          () => {
            void mutateSettings((s) => ({...s, schedule: {...DEFAULT_SCHEDULE}}));
          },
        ),
      );
      if (settings.schedule.enabled) {
        const schedRow = el('div', 'schedule-row');
        const startInput = document.createElement('input');
        startInput.type = 'time';
        startInput.className = 'schedule-time';
        startInput.value = settings.schedule.start;
        startInput.addEventListener('change', () => {
          if (startInput.value) {
            void mutateSettings((s) => ({
              ...s,
              schedule: {...s.schedule, start: startInput.value},
            }));
          }
        });
        const endInput = document.createElement('input');
        endInput.type = 'time';
        endInput.className = 'schedule-time';
        endInput.value = settings.schedule.end;
        endInput.addEventListener('change', () => {
          if (endInput.value) {
            void mutateSettings((s) => ({
              ...s,
              schedule: {...s.schedule, end: endInput.value},
            }));
          }
        });
        schedRow.append(startInput, el('span', 'hint', '→'), endInput);
        generalNodes.push(schedRow);
      }
      nodes.push(section(t('section_general', 'General'), ...generalNodes));

      // Backup section: Export / Import JSON
      const backupNodes: HTMLElement[] = [];
      const backupRow = el('div', 'backup-row');
      const exportBtn = el('button', 'footer-reset', t('backup_export', 'Export'));
      exportBtn.addEventListener('click', () => {
        if (!isContextValid()) {
          return;
        }
        void chrome.storage.local.get(null).then((all) => {
          const payload = buildBackupPayload(all as Record<string, unknown>);
          const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'oled-care-backup.json';
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
      });
      const importBtn = el('button', 'footer-reset', t('backup_import', 'Import'));
      importBtn.addEventListener('click', () => {
        ui.importOpen = !ui.importOpen;
        ui.importStatus = '';
        render();
      });
      backupRow.append(exportBtn, importBtn);
      backupNodes.push(backupRow);

      if (ui.importOpen) {
        const box = el('div', 'import-box');
        const textarea = document.createElement('textarea');
        textarea.className = 'import-text';
        textarea.rows = 3;
        textarea.placeholder = t('backup_placeholder', 'Paste backup JSON...');
        const actions = el('div', 'import-actions');
        if (isFloating) {
          const fileInput = document.createElement('input');
          fileInput.type = 'file';
          fileInput.accept = '.json,application/json';
          fileInput.style.display = 'none';
          fileInput.addEventListener('change', () => {
            const file = fileInput.files?.[0];
            if (!file) {
              return;
            }
            void file.text().then((text) => {
              textarea.value = text;
            });
          });
          const fileBtn = el('button', 'btn-small', t('backup_file', 'File…'));
          fileBtn.addEventListener('click', () => fileInput.click());
          actions.append(fileInput, fileBtn);
        }
        const applyBtn = el('button', 'btn-small', t('backup_apply', 'Apply'));
        applyBtn.addEventListener('click', () => {
          const parsed = parseBackupPayload(textarea.value);
          if (!parsed) {
            ui.importStatus = t('backup_invalid', 'Invalid backup JSON');
            render();
            return;
          }
          const writeOled =
            Object.keys(parsed.oled).length > 0 ? setValues(parsed.oled) : Promise.resolve();
          void writeOled
            .then(() => mutateSettings(() => parsed.settings, false))
            .then(() => {
              ui.importOpen = false;
              ui.importStatus = t('backup_ok', 'Imported');
              return load();
            });
        });
        actions.append(applyBtn);
        box.append(textarea, actions);
        backupNodes.push(box);
      }
      if (ui.importStatus) {
        backupNodes.push(el('div', 'hint', ui.importStatus));
      }
      nodes.push(section(t('section_backup', 'Backup'), ...backupNodes));

      // Reset all defaults
      const resetGroup = el('div', 'group');
      const resetAllBtn = el('button', 'footer-reset', `↺ ${t('reset_all', 'Reset all to defaults')}`);
      resetAllBtn.disabled = !hasAnyGlobalChange();
      resetAllBtn.addEventListener('click', () => {
        ui.scope = 'all';
        void resetActiveScope();
      });
      resetGroup.append(resetAllBtn);
      nodes.push(resetGroup);

      options.container.replaceChildren(...nodes);
      options.onRendered?.();
      return;
    }

    const globalSwitch = switchPair({
      leftLabel: t('on', 'On'),
      rightLabel: t('off', 'Off'),
      active: settings.enabled ? 'left' : 'right',
      onSelect: (side) => {
        const enabled = side === 'left';
        if (enabled !== settings.enabled) {
          void mutateSettings((s) => ({...s, enabled}));
        }
      },
    });
    globalSwitch.title = 'Alt+Shift+D';

    const settingsBtn = el('button', 'header__icon', '⚙');
    settingsBtn.title = t('settings', 'Settings');
    settingsBtn.addEventListener('click', () => {
      ui.view = 'settings';
      render();
    });

    let rightBtn: HTMLButtonElement;
    if (isFloating) {
      rightBtn = el('button', 'header__close', '×');
      rightBtn.title = `${t('close', 'Close')} (Esc)`;
      rightBtn.addEventListener('click', () => options.onClose?.());
    } else {
      rightBtn = el('button', '', t('float_button', 'Float ↗'));
      rightBtn.title = t('float_button_desc', 'Alt+Shift+R or Alt+click');
      rightBtn.disabled = !host || !decision.siteEnabled;
      rightBtn.addEventListener('click', () => {
        void sendTabOledCommand(FLOATING_PANEL_FEATURE, 'open', undefined, true);
      });
    }

    header.append(el('span', 'brand', 'OLED care'), globalSwitch, settingsBtn, rightBtn);
    if (isFloating) {
      options.onDragHandle?.(header, [globalSwitch, settingsBtn, rightBtn]);
    }
    nodes.push(header);

    // 2. Site & scope
    const siteGroup = el('div', 'group');

    const siteBtn = el('button', 'site-btn');
    let hostText = t('site_unavailable', 'Not available on this page');
    let dotClass = '';

    if (host) {
      hostText = host;
      const hostTheme = resolveThemeForHost(settings, host).theme;
      const skippedAsDark =
        hostTheme.style === 'default' &&
        decision.siteEnabled &&
        !(decision.applyEngine && !(decision.runDetector && detectedDark));
      let statusText: string;
      if (!decision.siteEnabled) {
        siteBtn.classList.add('site-btn--off');
        dotClass = 'site-dot site-dot--off';
        statusText = t('site_disabled', 'Disabled');
      } else if (skippedAsDark) {
        dotClass = 'site-dot site-dot--warn';
        statusText = t('site_skipped_dark', 'Already dark (click to force)');
      } else {
        dotClass = 'site-dot site-dot--on';
        statusText = t('site_active', 'Active');
      }
      siteBtn.title = `${statusText} · Alt+Shift+A`;
      siteBtn.addEventListener('click', async () => {
        if (!isContextValid() || destroyed) {
          return;
        }
        const seq = ++settingsMutationSeq;
        const nextPopup = (await chrome.runtime
          .sendMessage({type: BG_MESSAGE.TOGGLE_SITE})
          .catch(() => null)) as PopupState | null;
        if (!destroyed && seq === settingsMutationSeq && nextPopup) {
          ui.popup = nextPopup;
          render();
        }
      });
    } else {
      siteBtn.disabled = true;
    }

    if (dotClass) {
      siteBtn.append(el('span', dotClass));
    }
    siteBtn.append(el('span', 'site-btn__host', hostText));

    const scopeSwitch = switchPair({
      leftLabel: t('all_sites', 'All sites'),
      rightLabel: t('this_site', 'This site'),
      active: isSiteScope ? 'right' : 'left',
      rightDisabled: !host,
      className: 'scope-switch',
      onSelect: (side) => {
        ui.scope = side === 'right' && host ? 'site' : 'all';
        render();
      },
    });
    const rules = getRules();
    const cover = getCover();
    const itemCount = rules.length + cover.boxes.length;
    const tabSwitch = switchPair({
      leftLabel: t('section_theme', 'Theme'),
      rightLabel:
        host && itemCount > 0
          ? `${t('section_tools', 'Tools')} (${itemCount})`
          : t('section_tools', 'Tools'),
      active: ui.tab === 'theme' ? 'left' : 'right',
      className: 'switch--full',
      onSelect: (side) => {
        ui.tab = side === 'left' ? 'theme' : 'tools';
        render();
      },
    });
    siteGroup.append(siteBtn, scopeSwitch, tabSwitch);
    if (ui.popup!.profile.length > 0) {
      siteGroup.append(
        el('div', 'hint', `${t('site_profile', 'Built-in profile')}: ${ui.popup!.profile.join(' · ')}`),
      );
    }
    nodes.push(siteGroup);

    if (ui.tab === 'theme') {
    // 2b. Page engine (per-site) & Scrollbar
    if (host) {
      const currentMode = getSiteMode(settings, host);
      const modeBar = el('div', 'mode-bar');
      const modes: Array<{id: SiteMode; label: string; title: string}> = [
        {id: 'auto', label: t('site_mode_auto', 'Auto'), title: t('site_mode_auto_desc', 'Automatic light/dark handling')},
        {id: 'full', label: t('site_mode_full', 'Full'), title: t('site_mode_full_desc', 'Stronger full recolor (fixes leftover white boxes)')},
        {id: 'deepen', label: t('site_mode_deepen', 'Deepen'), title: t('site_mode_deepen_desc', 'Only deepen dark greys to #000')},
        {id: 'invert', label: t('site_mode_invert', 'Invert'), title: t('invert_page_desc', 'Fast invert for canvas apps')},
      ];
      for (const m of modes) {
        const btn = el(
          'button',
          m.id === currentMode ? 'mode-bar__btn is-active' : 'mode-bar__btn',
          m.label,
        );
        btn.title = m.title;
        btn.disabled = !decision.siteEnabled;
        btn.addEventListener('click', () => {
          void mutateSettings((s) => setSiteMode(s, host, m.id));
        });
        modeBar.append(btn);
      }
      nodes.push(
        section(
          t('site_mode_label', 'Page engine'),
          withResetRow(modeBar, currentMode !== 'auto', () => {
            void mutateSettings((s) => setSiteMode(s, host, 'auto'));
          }),
          el('div', 'hint', t('site_mode_hint', '')),
        ),
      );
    }

    // 3. Theme
    const isOledStyle = resolvedTheme.theme.style === 'oled';
    const modeSwitch = switchPair({
      leftLabel: t('mode_oled', 'OLED'),
      rightLabel: t('mode_default', 'Default'),
      active: isOledStyle ? 'left' : 'right',
      onSelect: (side) => setThemeField('style', side === 'left' ? 'oled' : 'default'),
    });
    modeSwitch.firstElementChild!.setAttribute(
      'title',
      t('mode_oled_desc', 'Pure black, also on already-dark sites'),
    );
    modeSwitch.lastElementChild!.setAttribute(
      'title',
      t('mode_default_desc', 'Dark grey, skips already-dark sites'),
    );
    const modeRow = el('div', 'mode-row');
    const modeLabel = el('span', 'mode-row__label', t('mode', 'Mode'));
    if (isSiteScope && resolvedTheme.overrides.style) {
      modeLabel.append(el('span', 'slider__badge', 'site'));
    }
    modeRow.append(modeLabel, modeSwitch);

    const colorPair = el('div', 'color-pair');
    const activeDefaultBg = defaultBgForStyle(resolvedTheme.theme.style);
    const currentBg = effectiveBgColor(resolvedTheme.theme);
    colorPair.append(
      colorControl({
        label: t('bg_color', 'Background'),
        value: currentBg,
        isSiteOverride: isSiteScope && resolvedTheme.overrides.bgColor,
        canReset: isSiteScope ? resolvedTheme.overrides.bgColor : currentBg !== activeDefaultBg,
        onChange: (hex, commit) =>
          live('bgColor', commit, () =>
            setThemeField('bgColor', hex === activeDefaultBg ? '' : hex, commit),
          ),
        onReset: () => resetSingleThemeField('bgColor'),
      }),
      colorControl({
        label: t('text_color', 'Text'),
        value: resolvedTheme.theme.textColor,
        isSiteOverride: isSiteScope && resolvedTheme.overrides.textColor,
        canReset: isSiteScope
          ? resolvedTheme.overrides.textColor
          : resolvedTheme.theme.textColor !== DEFAULT_TEXT_COLOR,
        onChange: (hex, commit) =>
          live('textColor', commit, () => setThemeField('textColor', hex, commit)),
        onReset: () => resetSingleThemeField('textColor'),
      }),
    );

    nodes.push(
      section(
        t('section_theme', 'Theme'),
        withResetRow(
          modeRow,
          isSiteScope
            ? resolvedTheme.overrides.style
            : settings.theme.style !== DEFAULT_THEME.style,
          () => resetSingleThemeField('style'),
        ),
        colorPair,
        sliderControl({
          label: t('brightness', 'Brightness'),
          value: resolvedTheme.theme.brightness,
          min: THEME_MIN,
          max: THEME_MAX,
          step: THEME_STEP,
          isSiteOverride: isSiteScope && resolvedTheme.overrides.brightness,
          canReset: isSiteScope
            ? resolvedTheme.overrides.brightness
            : settings.theme.brightness !== DEFAULT_THEME.brightness,
          onChange: (v, commit) =>
            live('brightness', commit, () => setThemeField('brightness', v, commit)),
          onReset: () => resetSingleThemeField('brightness'),
        }),
        sliderControl({
          label: t('contrast', 'Contrast'),
          value: resolvedTheme.theme.contrast,
          min: THEME_MIN,
          max: THEME_MAX,
          step: THEME_STEP,
          isSiteOverride: isSiteScope && resolvedTheme.overrides.contrast,
          canReset: isSiteScope
            ? resolvedTheme.overrides.contrast
            : settings.theme.contrast !== DEFAULT_THEME.contrast,
          onChange: (v, commit) =>
            live('contrast', commit, () => setThemeField('contrast', v, commit)),
          onReset: () => resetSingleThemeField('contrast'),
        }),
      ),
    );

    const sbBar = el('div', 'mode-bar');
    const sbOptions: Array<{id: ScrollbarStyle; label: string; title: string}> = [
      {id: 'native', label: t('sb_native', 'Native'), title: t('sb_native_desc', 'Keep site/browser scrollbar')},
      {id: 'dark', label: t('sb_dark', 'Dark'), title: t('sb_dark_desc', 'True-black OLED scrollbar')},
      {id: 'thin', label: t('sb_thin', 'Thin'), title: t('sb_thin_desc', 'Thin OLED scrollbar')},
      {id: 'hidden', label: t('sb_hidden', 'Hide'), title: t('sb_hidden_desc', 'Hide scrollbar (still scrollable)')},
    ];
    for (const opt of sbOptions) {
      const btn = el(
        'button',
        opt.id === resolvedTheme.theme.scrollbar ? 'mode-bar__btn is-active' : 'mode-bar__btn',
        opt.label,
      );
      btn.title = opt.title;
      btn.addEventListener('click', () => setThemeField('scrollbar', opt.id));
      sbBar.append(btn);
    }
    const canResetSb = isSiteScope
      ? resolvedTheme.overrides.scrollbar
      : resolvedTheme.theme.scrollbar !== DEFAULT_THEME.scrollbar;
    nodes.push(
      section(
        t('scrollbar', 'Scrollbar'),
        withResetRow(sbBar, canResetSb, () => resetSingleThemeField('scrollbar')),
      ),
    );

    // 4. Tone
    const floor = channelState(FLOOR_CHANNEL);
    const ceiling = channelState(CEILING_CHANNEL);
    const text = channelState(TEXT_CHANNEL);
    const images = channelState(IMAGE_CHANNEL);

    nodes.push(
      section(
        t('section_tone', 'Tone'),
        sliderControl({
          label: t('floor', 'Greys → black'),
          title: t('floor_desc', ''),
          value: floor.value,
          min: FLOOR_CHANNEL.min,
          max: FLOOR_CHANNEL.max,
          step: FLOOR_CHANNEL.step,
          offValue: FLOOR_CHANNEL.off,
          isSiteOverride: isSiteScope && floor.hasSite,
          canReset: floor.canReset,
          onChange: (v, commit) =>
            live('floor', commit, () => setChannelValue(FLOOR_CHANNEL, v, commit)),
          onReset: () => resetChannel(FLOOR_CHANNEL),
        }),
        sliderControl({
          label: t('ceiling', 'Bright colors'),
          title: t('ceiling_desc', ''),
          value: ceilingStrengthToPercent(ceiling.value),
          min: CEILING_CHANNEL.min,
          max: CEILING_CHANNEL.max,
          step: CEILING_CHANNEL.step,
          isSiteOverride: isSiteScope && ceiling.hasSite,
          canReset: ceiling.canReset,
          onChange: (v, commit) =>
            live('ceiling', commit, () =>
              setChannelValue(CEILING_CHANNEL, percentToCeilingStrength(v), commit),
            ),
          onReset: () => resetChannel(CEILING_CHANNEL),
        }),
        sliderControl({
          label: t('text_brightness', 'Text brightness'),
          title: t('text_brightness_desc', ''),
          value: ceilingStrengthToPercent(text.value),
          min: TEXT_CHANNEL.min,
          max: TEXT_CHANNEL.max,
          step: TEXT_CHANNEL.step,
          isSiteOverride: isSiteScope && text.hasSite,
          canReset: text.canReset,
          onChange: (v, commit) =>
            live('text', commit, () =>
              setChannelValue(TEXT_CHANNEL, percentToCeilingStrength(v), commit),
            ),
          onReset: () => resetChannel(TEXT_CHANNEL),
        }),
      ),
    );

    // 5. Media
    nodes.push(
      section(
        t('section_media', 'Media'),
        sliderControl({
          label: t('images', 'Image brightness'),
          value: images.value,
          min: IMAGE_CHANNEL.min,
          max: IMAGE_CHANNEL.max,
          step: IMAGE_CHANNEL.step,
          offValue: IMAGE_CHANNEL.off,
          isSiteOverride: isSiteScope && images.hasSite,
          canReset: images.canReset,
          onChange: (v, commit) =>
            live('images', commit, () => setChannelValue(IMAGE_CHANNEL, v, commit)),
          onReset: () => resetChannel(IMAGE_CHANNEL),
        }),
        withResetRow(
          checkboxControl({
            label: t('dim_video', 'Dim videos too'),
            title: t('dim_video_desc', ''),
            checked: dimVideo,
            onChange: (checked) => {
              ui.stored[DIM_VIDEO_KEY] = checked;
              void setValue(DIM_VIDEO_KEY, checked).then(() => !destroyed && render());
            },
          }),
          dimVideo !== DIM_VIDEO_DEFAULT,
          () => {
            delete ui.stored[DIM_VIDEO_KEY];
            void removeValue(DIM_VIDEO_KEY).then(() => !destroyed && render());
          },
        ),
      ),
    );
    } else {
      // Tools tab: 3 dedicated tool cards with descriptions + Darkness slider + Saved rules
      const toolsOff = !host || !decision.siteEnabled;
      const toolCard = (
        label: string,
        desc: string,
        shortcut: string,
        feature: string,
        action: string,
      ) => {
        const btn = el('button', 'tool-card');
        btn.disabled = toolsOff;
        const head = el('div', 'tool-card__head');
        head.append(el('span', 'tool-card__title', label), el('span', 'tool-card__kbd', shortcut));
        btn.append(head, el('span', 'tool-card__desc', desc));
        btn.addEventListener('click', () => {
          void sendTabOledCommand(feature, action, undefined, true);
        });
        return btn;
      };

      const toolList = el('div', 'tool-list');
      toolList.append(
        toolCard(
          t('lights_off_short', 'Lights off'),
          t('lights_off_guide', 'Dims everything around the playing video'),
          'Alt+Shift+Q',
          LIGHTS_OFF_FEATURE,
          'toggle',
        ),
        toolCard(
          t('pick_element', 'Pick element'),
          t('pick_element_guide', 'Darken, invert, hide, or drag-move any element'),
          'Alt+Shift+W',
          ELEMENT_RULES_FEATURE,
          'pick',
        ),
        toolCard(
          t('cover_box', 'Cover box'),
          t('cover_box_guide', 'Place black boxes over static logos or HUDs'),
          'Alt+Shift+E',
          LOGO_COVER_FEATURE,
          'add',
        ),
      );

      nodes.push(
        section(
          t('section_tools', 'Tools'),
          toolList,
          sliderControl({
            label: t('darkness', 'Darkness around video'),
            value: lightsOffOpacity,
            min: LIGHTS_OFF_OPACITY_MIN,
            max: LIGHTS_OFF_OPACITY_MAX,
            step: LIGHTS_OFF_OPACITY_STEP,
            canReset: lightsOffOpacity !== LIGHTS_OFF_OPACITY_DEFAULT,
            onChange: (v, commit) =>
              live('lightsOff', commit, () => {
                isSilentEditing = !commit;
                ui.stored[LIGHTS_OFF_OPACITY_KEY] = v;
                void setValue(LIGHTS_OFF_OPACITY_KEY, v).then(() => {
                  if (commit && !destroyed) {
                    isSilentEditing = false;
                    render();
                  }
                });
              }),
            onReset: () => {
              delete ui.stored[LIGHTS_OFF_OPACITY_KEY];
              void removeValue(LIGHTS_OFF_OPACITY_KEY).then(() => !destroyed && render());
            },
          }),
        ),
      );

      // 7. Saved on this site
      if (host && itemCount > 0) {
      const saved: HTMLElement[] = [];
      if (rules.length > 0) {
        const ul = el('ul', 'rule-list');
        for (const rule of rules) {
          const li = el('li', 'rule-item');
          const sel = el('span', 'rule-item__selector', `\u200E${rule.selector}\u200E`);
          sel.title = rule.selector;
          const rm = el('button', 'btn-remove', '×');
          rm.title = t('remove', 'Remove');
          rm.addEventListener('click', () => {
            const next = rules.filter((r) => r.selector !== rule.selector);
            const key = elementRulesKey(host);
            if (next.length === 0) {
              delete ui.stored[key];
              void removeValue(key).then(() => !destroyed && render());
            } else {
              ui.stored[key] = next;
              void setValue(key, next).then(() => !destroyed && render());
            }
          });
          li.append(sel, el('span', 'rule-item__action', ruleLabel(rule)), rm);
          ul.append(li);
        }
        saved.push(ul);
      }

      if (cover.boxes.length > 0) {
        const key = logoCoverKey(host);
        const boxRow = el('div', 'rule-item');
        const showToggle = checkboxControl({
          label: `${t('cover_boxes', 'Cover boxes')}: ${cover.boxes.length}`,
          title: t('show_boxes', 'Show boxes'),
          checked: !cover.hidden,
          onChange: (shown) => {
            const next: LogoCoverSettings = {...cover, hidden: !shown};
            ui.stored[key] = next;
            void setValue(key, next).then(() => !destroyed && render());
          },
        });
        showToggle.classList.add('control-row__main');
        const editBtn = el('button', 'btn-small', t('edit', 'Edit'));
        editBtn.title = 'Alt+Shift+E';
        editBtn.disabled = !decision.siteEnabled;
        editBtn.addEventListener('click', () => {
          void sendTabOledCommand(LOGO_COVER_FEATURE, 'edit', true, true);
        });
        const clearBtn = el('button', 'btn-remove', '×');
        clearBtn.title = t('remove', 'Remove');
        clearBtn.addEventListener('click', () => {
          delete ui.stored[key];
          void removeValue(key).then(() => !destroyed && render());
        });
        boxRow.append(showToggle, editBtn, clearBtn);
        saved.push(boxRow);
      }
      nodes.push(section(`${t('section_saved', 'Saved on this site')} (${itemCount})`, ...saved));
    }
    }

    // 8. Footer reset (global behaviour, schedule & backup live in Settings)
    const footer = el('div', 'group');
    const footerBtn = el(
      'button',
      'footer-reset',
      isSiteScope
        ? `↺ ${t('reset_site', 'Reset this site')}`
        : `↺ ${t('reset_all', 'Reset all to defaults')}`,
    );
    footerBtn.disabled = isSiteScope ? !hasAnySiteOverride() : !hasAnyGlobalChange();
    footerBtn.addEventListener('click', () => {
      void resetActiveScope();
    });
    footer.append(footerBtn);
    nodes.push(footer);
    options.container.replaceChildren(...nodes);
    options.onRendered?.();
  }

  return {
    load,
    destroy() {
      destroyed = true;
      liveJobs.forEach((job) => clearTimeout(job.timer));
      if (storageListener) {
        try {
          chrome.storage.onChanged.removeListener(storageListener);
        } catch {
          // Ignore invalidated context during teardown
        }
        storageListener = null;
      }
    },
  };
}

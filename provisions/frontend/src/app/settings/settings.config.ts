import { TranslationKey } from './i18n/translations.en';

/**
 * The options of the settings tab. Adding one is a change here only: the tab draws every entry, the store keeps and saves
 * it. Give it a translation key in `i18n/`, and listen to `SettingsStore.changes$` (or read its signal) where it matters.
 */
export type SettingId = 'masterVolume' | 'musicVolume' | 'effectsVolume' | 'displayMode' | 'resolution' | 'effectsQuality' | 'language';

/** `live`: takes effect (and is saved) as soon as it changes. `manual`: waits in the draft until "Apply". */
export type SettingApply = 'live' | 'manual';

export interface SliderSetting {
  kind: 'slider';
  id: SettingId;
  labelKey: TranslationKey;
  apply: SettingApply;
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface SelectOption {
  value: string;
  /** Text from the translation file; `label` is for a name that is not translated (a number, a size). */
  labelKey?: TranslationKey;
  label?: string;
}

export interface SelectSetting {
  kind: 'select';
  id: SettingId;
  labelKey: TranslationKey;
  apply: SettingApply;
  options: readonly SelectOption[];
  default: string;
}

export type SettingDefinition = SliderSetting | SelectSetting;
export type SettingValue = number | string;
export type SettingValues = Record<SettingId, SettingValue>;

export type DisplayMode = 'windowed' | 'fullscreen';

/** How much the animated scenes draw (Sea bay waves, rain, particles): `auto` starts high and steps down when frames run slow. */
export type EffectsQuality = 'auto' | 'high' | 'low';

/** Widths the resolution list offers; the value is the width in pixels, or `auto`. */
export const RESOLUTION_WIDTHS = [1280, 1920, 2560] as const;

export const SETTING_DEFINITIONS: readonly SettingDefinition[] = [
  { kind: 'slider', id: 'masterVolume', labelKey: 'settings.masterVolume', apply: 'live', min: 0, max: 100, step: 1, default: 100 },
  { kind: 'slider', id: 'musicVolume', labelKey: 'settings.musicVolume', apply: 'live', min: 0, max: 100, step: 1, default: 100 },
  { kind: 'slider', id: 'effectsVolume', labelKey: 'settings.effectsVolume', apply: 'live', min: 0, max: 100, step: 1, default: 100 },
  {
    kind: 'select',
    id: 'displayMode',
    labelKey: 'settings.displayMode',
    apply: 'manual',
    options: [
      { value: 'windowed', labelKey: 'settings.displayMode.windowed' },
      { value: 'fullscreen', labelKey: 'settings.displayMode.fullscreen' },
    ],
    default: 'windowed',
  },
  {
    kind: 'select',
    id: 'resolution',
    labelKey: 'settings.resolution',
    apply: 'manual',
    options: [
      { value: 'auto', labelKey: 'settings.resolution.auto' },
      ...RESOLUTION_WIDTHS.map((width) => ({ value: String(width), label: `${width} × ${Math.round((width * 9) / 16)}` })),
    ],
    default: 'auto',
  },
  {
    kind: 'select',
    id: 'effectsQuality',
    labelKey: 'settings.effectsQuality',
    apply: 'live',
    options: [
      { value: 'auto', labelKey: 'settings.effectsQuality.auto' },
      { value: 'high', labelKey: 'settings.effectsQuality.high' },
      { value: 'low', labelKey: 'settings.effectsQuality.low' },
    ],
    default: 'auto',
  },
  {
    kind: 'select',
    id: 'language',
    labelKey: 'settings.language',
    apply: 'live',
    // Each language is named in itself, so it is not translated.
    options: [
      { value: 'en', label: 'English' },
      { value: 'vi', label: 'Tiếng Việt' },
    ],
    default: 'en',
  },
];

/** Pixels across the view draws at for a `resolution` value; `null` for auto (the full resolution of the screen). */
export function resolutionWidth(value: SettingValue): number | null {
  const width = Number(value);
  return Number.isFinite(width) && width > 0 ? width : null;
}

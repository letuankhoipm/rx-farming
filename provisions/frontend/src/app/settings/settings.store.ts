import { computed, Injectable, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { asRecord, readJson, writeJson } from './safe-storage';
import { resolutionWidth, SETTING_DEFINITIONS, SettingDefinition, SettingId, SettingValue, SettingValues } from './settings.config';

export const SETTINGS_KEY = 'rxf.settings';
const SAVE_VERSION = 1;

/** A setting that took effect: the system that cares listens to these. */
export interface SettingChange {
  id: SettingId;
  value: SettingValue;
  previous: SettingValue;
}

const DEFINITIONS = new Map<SettingId, SettingDefinition>(SETTING_DEFINITIONS.map((definition) => [definition.id, definition]));

/** Defaults of every setting, from the config. */
export function defaultSettings(): SettingValues {
  return Object.fromEntries(SETTING_DEFINITIONS.map((definition) => [definition.id, definition.default])) as SettingValues;
}

/** A legal value for `definition`: a number is rounded and kept in range, a choice must be one of the options. Else `fallback`. */
export function repairSetting(definition: SettingDefinition, value: unknown, fallback: SettingValue): SettingValue {
  if (definition.kind === 'slider') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    const stepped = Math.round(value / definition.step) * definition.step;
    return Math.min(definition.max, Math.max(definition.min, stepped));
  }
  return typeof value === 'string' && definition.options.some((option) => option.value === value) ? value : fallback;
}

/**
 * The player's settings. A `live` setting takes effect and is saved at once; a `manual` one waits in `pending` until
 * `apply()`. Data on disk is repaired on load (unknown keys dropped, bad values back to the default), never trusted.
 */
@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly _values = signal<SettingValues>(this._load());
  private readonly _pending = signal<Partial<SettingValues>>({});
  private readonly _changes = new Subject<SettingChange>();

  /** Manual settings that were changed but not applied yet. */
  public readonly pending = this._pending.asReadonly();
  public readonly hasPending = computed(() => Object.keys(this._pending()).length > 0);
  private readonly _volumes = computed(() => {
    const values = this._values();
    return { master: Number(values.masterVolume) / 100, music: Number(values.musicVolume) / 100, effects: Number(values.effectsVolume) / 100 };
  });
  /** Emits once per setting that took effect. */
  public readonly changes$: Observable<SettingChange> = this._changes.asObservable();

  /** What is in force right now. */
  public values(): SettingValues {
    return this._values();
  }

  /** Volumes as 0..1, for the sound system. */
  public volumes(): { master: number; music: number; effects: number } {
    return this._volumes();
  }

  /** The width in pixels the game is drawn at, from the resolution setting; `null` draws at the screen's own. */
  public renderWidth(): number | null {
    return resolutionWidth(this._values().resolution);
  }

  /** What the panel shows for `id`: the draft if there is one, else what is in force. */
  public shown(id: SettingId): SettingValue {
    return this._pending()[id] ?? this._values()[id];
  }

  public set(id: SettingId, raw: unknown): void {
    const definition = DEFINITIONS.get(id);
    if (!definition) return;
    const current = this._values()[id];
    const value = repairSetting(definition, raw, current);
    if (definition.apply === 'manual') {
      this._pending.update((pending) => {
        const next = { ...pending, [id]: value };
        if (value === current) delete next[id];
        return next;
      });
      return;
    }
    this._commit({ [id]: value });
  }

  /** Puts every draft in force. */
  public apply(): void {
    const pending = this._pending();
    this._pending.set({});
    this._commit(pending);
  }

  public resetToDefaults(): void {
    this._pending.set({});
    this._commit(defaultSettings());
  }

  /** The outside world changed a setting by itself (the player left full screen with the browser's own key): record it, announce nothing. */
  public sync(id: SettingId, raw: unknown): void {
    const definition = DEFINITIONS.get(id);
    if (!definition) return;
    const value = repairSetting(definition, raw, this._values()[id]);
    this._pending.update((pending) => {
      const next = { ...pending };
      delete next[id];
      return next;
    });
    if (value === this._values()[id]) return;
    this._values.update((values) => ({ ...values, [id]: value }));
    this._save();
  }

  private _commit(changes: Partial<SettingValues>): void {
    const before = this._values();
    const changed = (Object.keys(changes) as SettingId[]).filter((id) => changes[id] !== before[id]);
    if (changed.length === 0) return;
    this._values.set({ ...before, ...changes });
    this._save();
    for (const id of changed) this._changes.next({ id, value: changes[id] as SettingValue, previous: before[id] });
  }

  private _save(): void {
    writeJson(SETTINGS_KEY, { version: SAVE_VERSION, values: this._values() });
  }

  /** Saved values over the defaults; anything broken falls back to its default. */
  private _load(): SettingValues {
    const values = defaultSettings();
    const saved = asRecord(asRecord(readJson(SETTINGS_KEY))?.['values']);
    if (!saved) return values;
    for (const definition of SETTING_DEFINITIONS) values[definition.id] = repairSetting(definition, saved[definition.id], definition.default);
    return values;
  }
}

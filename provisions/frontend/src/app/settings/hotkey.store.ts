import { computed, Injectable, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { HOTKEY_ACTIONS, HotkeyActionDef, HotkeyActionId, RESERVED_CODES } from './hotkey.config';
import { keyLabel, normalizeCode } from './key-label.func';
import { asRecord, readJson, writeJson } from './safe-storage';

export const HOTKEYS_KEY = 'rxf.hotkeys';
const SAVE_VERSION = 1;

export type HotkeyBindings = Record<HotkeyActionId, string | null>;

export type RebindResult = { ok: true } | { ok: false; reason: 'reserved' } | { ok: false; reason: 'conflict'; conflictWith: HotkeyActionId };

/** A key that was refused because another action has it; shown as a warning while the player picks again. */
export interface HotkeyConflict {
  code: string;
  conflictWith: HotkeyActionId;
}

export interface HotkeyChange {
  id: HotkeyActionId;
  code: string | null;
}

const ACTIONS = new Map<HotkeyActionId, HotkeyActionDef>(HOTKEY_ACTIONS.map((action) => [action.id, action]));

export function defaultBindings(): HotkeyBindings {
  return Object.fromEntries(HOTKEY_ACTIONS.map((action) => [action.id, action.defaultCode])) as HotkeyBindings;
}

/**
 * Which key does what. The bindings are saved on every change and repaired on load: an unknown action is dropped, and a
 * key that is reserved or already taken falls back to the default of its action, so no two actions ever share a key.
 */
@Injectable({ providedIn: 'root' })
export class HotkeyStore {
  private readonly _bindings = signal<HotkeyBindings>(this._load());
  private readonly _rebinding = signal<HotkeyActionId | null>(null);
  private readonly _conflict = signal<HotkeyConflict | null>(null);
  private readonly _changes = new Subject<HotkeyChange>();

  public readonly bindings = this._bindings.asReadonly();
  public readonly conflict = this._conflict.asReadonly();
  /** Emits once per action whose key changed. */
  public readonly changes$: Observable<HotkeyChange> = this._changes.asObservable();

  private readonly _panBindings = computed(() => {
    const bindings = this._bindings();
    const bound: Record<string, 'up' | 'down' | 'left' | 'right'> = {};
    const directions = { panUp: 'up', panDown: 'down', panLeft: 'left', panRight: 'right' } as const;
    for (const [id, direction] of Object.entries(directions) as [keyof typeof directions, (typeof directions)[keyof typeof directions]][]) {
      const code = bindings[id];
      if (code) bound[code] = direction;
    }
    return bound;
  });

  /** The action waiting for its new key, if the player pressed one of the key caps. */
  public rebinding(): HotkeyActionId | null {
    return this._rebinding();
  }

  /** Key to direction for the view pan, read live so a rebind works at once. */
  public panBindings(): Record<string, "left" | "right" | "up" | "down"> {
    return this._panBindings();
  }

  public codeOf(id: HotkeyActionId): string | null {
    return this._bindings()[id];
  }

  /** The text on the key cap of an action. */
  public labelOf(id: HotkeyActionId): string {
    return keyLabel(this._bindings()[id]);
  }

  /** The action a pressed key triggers. The exact key wins; a numpad digit otherwise counts as the digit above the letters. */
  public actionFor(code: string): HotkeyActionId | null {
    const bindings = this._bindings();
    const ids = Object.keys(bindings) as HotkeyActionId[];
    return ids.find((id) => bindings[id] === code) ?? ids.find((id) => bindings[id] === normalizeCode(code)) ?? null;
  }

  public isFixed(id: HotkeyActionId): boolean {
    return !!ACTIONS.get(id)?.fixed;
  }

  public startRebind(id: HotkeyActionId): void {
    if (this.isFixed(id)) return;
    this._conflict.set(null);
    this._rebinding.set(id);
  }

  public cancelRebind(): void {
    this._rebinding.set(null);
    this._conflict.set(null);
  }

  /**
   * Gives `code` to `id`. Refused, and nothing changes, if the key is reserved or another action has it; the player
   * keeps picking (`rebinding` stays) and `conflict` tells them why.
   */
  public rebind(id: HotkeyActionId, code: string): RebindResult {
    if (this.isFixed(id)) return { ok: false, reason: 'reserved' };
    if (RESERVED_CODES.includes(code)) return { ok: false, reason: 'reserved' };
    const bindings = this._bindings();
    const owner = (Object.keys(bindings) as HotkeyActionId[]).find((other) => other !== id && bindings[other] === code);
    if (owner) {
      this._conflict.set({ code, conflictWith: owner });
      return { ok: false, reason: 'conflict', conflictWith: owner };
    }
    this._rebinding.set(null);
    this._conflict.set(null);
    if (bindings[id] !== code) {
      this._bindings.set({ ...bindings, [id]: code });
      this._save();
      this._changes.next({ id, code });
    }
    return { ok: true };
  }

  public resetToDefaults(): void {
    this.cancelRebind();
    const before = this._bindings();
    const defaults = defaultBindings();
    this._bindings.set(defaults);
    this._save();
    for (const id of Object.keys(defaults) as HotkeyActionId[]) if (defaults[id] !== before[id]) this._changes.next({ id, code: defaults[id] });
  }

  private _save(): void {
    writeJson(HOTKEYS_KEY, { version: SAVE_VERSION, bindings: this._bindings() });
  }

  private _load(): HotkeyBindings {
    const bindings = defaultBindings();
    const saved = asRecord(asRecord(readJson(HOTKEYS_KEY))?.['bindings']);
    if (!saved) return bindings;
    const taken = new Set<string>(Object.values(bindings).filter((code): code is string => !!code));
    for (const action of HOTKEY_ACTIONS) {
      const code = saved[action.id];
      if (action.fixed || typeof code !== 'string' || code === action.defaultCode) continue;
      // The key of the default is free again once its action moves away.
      const free = !RESERVED_CODES.includes(code) && !taken.has(code);
      if (!free) continue;
      if (action.defaultCode) taken.delete(action.defaultCode);
      taken.add(code);
      bindings[action.id] = code;
    }
    return bindings;
  }
}

import { TranslationKey } from './i18n/translations.en';

/**
 * The actions of the hot key table. Adding a key is a change here only; whoever reacts to it asks `HotkeyStore`
 * (`actionFor(code)` or `codeOf(id)`).
 */
export type HotkeyActionId =
  | 'panUp'
  | 'panDown'
  | 'panLeft'
  | 'panRight'
  | 'tool.seeding'
  | 'tool.harvesting'
  | 'tool.remove'
  | 'tool.store'
  | 'tool.warehouse'
  | 'tool.cursor'
  | 'tool.inventory'
  | 'tool.catalogue'
  | 'interact'
  | 'useTool'
  | 'openPanel';

export interface HotkeyActionDef {
  id: HotkeyActionId;
  labelKey: TranslationKey;
  /** `KeyboardEvent.code` the action starts with; `null` when it has no key. */
  defaultCode: string | null;
  /** Shown in place of a key, and the action cannot be rebound (the mouse button, Esc). */
  fixed?: { labelKey?: TranslationKey; label?: string };
}

export const HOTKEY_ACTIONS: readonly HotkeyActionDef[] = [
  { id: 'panUp', labelKey: 'action.panUp', defaultCode: 'KeyW' },
  { id: 'panDown', labelKey: 'action.panDown', defaultCode: 'KeyS' },
  { id: 'panLeft', labelKey: 'action.panLeft', defaultCode: 'KeyA' },
  { id: 'panRight', labelKey: 'action.panRight', defaultCode: 'KeyD' },
  { id: 'tool.seeding', labelKey: 'action.tool.seeding', defaultCode: 'Digit1' },
  { id: 'tool.harvesting', labelKey: 'action.tool.harvesting', defaultCode: 'Digit2' },
  { id: 'tool.remove', labelKey: 'action.tool.remove', defaultCode: 'Digit3' },
  { id: 'tool.store', labelKey: 'action.tool.store', defaultCode: 'Digit4' },
  { id: 'tool.warehouse', labelKey: 'action.tool.warehouse', defaultCode: 'Digit5' },
  { id: 'tool.cursor', labelKey: 'action.tool.cursor', defaultCode: 'Digit6' },
  { id: 'tool.inventory', labelKey: 'action.tool.inventory', defaultCode: 'Digit7' },
  { id: 'tool.catalogue', labelKey: 'action.tool.catalogue', defaultCode: 'Digit8' },
  { id: 'interact', labelKey: 'action.interact', defaultCode: 'KeyE' },
  { id: 'useTool', labelKey: 'action.useTool', defaultCode: null, fixed: { labelKey: 'hotkeys.mouseLeft' } },
  { id: 'openPanel', labelKey: 'action.openPanel', defaultCode: 'Escape', fixed: { label: 'Esc' } },
];

/** Keys no action may take: Esc closes whatever is open, and the modifiers only combine with other keys. */
export const RESERVED_CODES: readonly string[] = ['Escape', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'ContextMenu'];

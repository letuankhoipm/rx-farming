# Control panel: settings, hot keys, i18n

`Esc` opens `<app-game-adjust>` (in `GameLayoutsComponent`), a modal with the tabs **Hot Keys** and **Settings**. Press `Esc` or the X again to close it. Style rules: `.claude/rules/hud-modal-style.md`.

## Files

```
src/app/settings/                 no UI; plain stores (signals) and config
  settings.config.ts              the options of the Settings tab (add an option here)
  settings.store.ts               values, draft ("Apply"), save, changes$
  settings-applier.service.ts     applies the full screen setting
  hotkey.config.ts                the actions of the Hot Key tab (add a key here)
  hotkey.store.ts                 bindings, rebind, conflicts, save, changes$
  key-label.func.ts               KeyboardEvent.code -> text on a key cap
  adjust-panel.store.ts           open / closed, active tab, events$
  safe-storage.ts                 localStorage that never throws
  i18n/                           translations.en.ts (all UI text), I18nService
src/app/components/game-adjust/   the panel and its tabs
  game-adjust-tabs.config.ts      the list of tabs (add a tab here)
  tabs/game-adjust-hotkeys/       Hot Key tab
  tabs/game-adjust-settings/      Settings tab (draws settings.config.ts)
```

## How it fits the game

| When | What happens | Where |
|---|---|---|
| `Esc`, nothing else open | panel opens; `AdjustPanelStore.events$` emits `opened` | `GameLayoutsComponent` (capture-phase listener) |
| `opened` | the game clock pauses (`GameSessionService.setPaused`), the Pixi animations freeze (`FarmRenderer.setPaused`), shortcuts and view panning turn off (`FarmUiStore.panelOpen`); the backdrop blocks clicks | layout, garden |
| `Esc` with a dialog or confirmation open, or the remove tool in hand | that one closes or is put away first; the panel does not open | layout |
| `Esc` while a key cap waits for a key | cancels the rebind only | Hot Key tab |
| `closed` | clock and animations resume | same |

Sound keeps playing while paused, so the volume sliders can be heard.

## Storage

`localStorage` keys `rxf.settings` and `rxf.hotkeys` (both `{ version: 1, ... }`). Broken or unknown data is repaired on load, never trusted; no two actions can share a key.

## Settings: live and manual

`apply: 'live'` options (volumes) take effect and are saved as they change. `apply: 'manual'` options (display mode, resolution) wait in a draft until **Apply**. Who reacts:

| Setting | Listener |
|---|---|
| `masterVolume`, `musicVolume`, `effectsVolume` | `GardenComponent` -> `AmbienceService.setVolumes` (background sounds vs thunder) |
| `displayMode` | `SettingsApplier` (Fullscreen API, needs the click on Apply) |
| `resolution` | `GardenComponent` -> `FarmRenderer.setTargetWidth` (pixels across the view draws at; `auto` = screen) |

Anything else can subscribe to `SettingsStore.changes$`, `HotkeyStore.changes$` or `AdjustPanelStore.events$`.

## Add an option

1. Add an entry to `SETTING_DEFINITIONS` in `settings.config.ts` (and its id to `SettingId`): `slider` or `select`, `apply`, `default`.
2. Add its label (and option labels) to `translations.en.ts` (the UI is English only; a typo in a key fails the build).
3. Read `SettingsStore.values()` or listen to `changes$` where it matters.

## Add a hot key

1. Add the id to `HotkeyActionId` and an entry to `HOTKEY_ACTIONS` (`defaultCode` is a `KeyboardEvent.code`; `fixed` shows text and cannot be rebound).
2. Add its label to both translation files.
3. Where the key does something, ask `HotkeyStore.actionFor(event.code)`. The toolbar and the view pan already do.

## Add a tab

1. Write a component for it and declare it in `GameAdjustModule`.
2. Add its title to both translation files.
3. Add `{ id, labelKey, component }` to `DEFAULT_ADJUST_TABS` in `game-adjust-tabs.config.ts`. Order in the list is the order of the tabs; the panel opens on `settings` (`DEFAULT_ADJUST_TAB`).

## Not done / limits

- Gamepad: not wired (the panel has Tab, arrow keys and Enter).
- Full screen from a saved setting needs a click, so a game that starts with `fullscreen` saved shows the setting but stays windowed until Apply; and the browser keeps `Esc` for itself while in full screen (it leaves full screen instead of opening the panel; the setting follows).
- The UI is English only. Text lives in `i18n/translations.en.ts`, so another language can be added later with one more dictionary.
- The "interact (E)" and "open inventory (I)" sample keys have no action in this game (no character; the warehouse is key 5), so they are not listed.

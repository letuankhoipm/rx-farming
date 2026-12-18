/**
 * Every string of the control panel; the UI is English only. `TranslationKey` comes from this list, so a typo in a key
 * fails the build. Placeholders look like `{name}`.
 */
export const EN = {
  'panel.title': 'Control panel',
  'panel.close': 'Close',
  'panel.tabs': 'Sections of the control panel',

  'tab.hotkeys': 'Hot Keys',
  'tab.settings': 'Settings',

  'hotkeys.action': 'Action',
  'hotkeys.key': 'Key',
  'hotkeys.hint': 'Click a key, then press the new one. Esc cancels.',
  'hotkeys.press': 'Press a key…',
  'hotkeys.fixed': 'This key cannot be changed',
  'hotkeys.reset': 'Restore defaults',
  'hotkeys.conflict': '{key} is already used by "{action}". Pick another key.',
  'hotkeys.table': 'Hot keys',
  'hotkeys.mouseLeft': 'Left click',

  'action.panUp': 'Move the view up',
  'action.panDown': 'Move the view down',
  'action.panLeft': 'Move the view left',
  'action.panRight': 'Move the view right',
  'action.tool.seeding': 'Seeding',
  'action.tool.harvesting': 'Harvesting',
  'action.tool.remove': 'Remove',
  'action.tool.store': 'Store',
  'action.tool.warehouse': 'Open the warehouse',
  'action.tool.cursor': 'Cursor (put the tools away)',
  'action.useTool': 'Use the tool',
  'action.openPanel': 'Open the control panel',

  'settings.masterVolume': 'Master volume',
  'settings.musicVolume': 'Background sound',
  'settings.effectsVolume': 'Sound effects',
  'settings.displayMode': 'Display mode',
  'settings.displayMode.fullscreen': 'Full screen',
  'settings.displayMode.windowed': 'Windowed',
  'settings.resolution': 'Resolution',
  'settings.resolution.auto': 'Auto (screen)',
  'settings.apply': 'Apply',
  'settings.reset': 'Restore defaults',
  'settings.pending': 'Display changes wait for Apply.',
  'settings.fullscreenFailed': 'The browser did not allow full screen.',
} as const;

export type TranslationKey = keyof typeof EN;

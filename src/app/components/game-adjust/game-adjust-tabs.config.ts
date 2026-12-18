import { InjectionToken, Type } from '@angular/core';
import { TranslationKey } from '@settings/index';
import { GameAdjustHotkeysComponent } from './tabs/game-adjust-hotkeys/game-adjust-hotkeys.component';
import { GameAdjustSettingsComponent } from './tabs/game-adjust-settings/game-adjust-settings.component';

/**
 * A tab of the control panel. To add one: write its component (declare it in `GameAdjustModule`), add a translation
 * key for its title in `@settings/i18n`, and list it in `DEFAULT_ADJUST_TABS`. Nothing else changes.
 */
export interface AdjustTab {
  /** Unique; also builds the element ids of the tab and its panel. */
  id: string;
  labelKey: TranslationKey;
  /** Drawn inside the tab panel while the tab is chosen. */
  component: Type<unknown>;
}

export const DEFAULT_ADJUST_TABS: readonly AdjustTab[] = [
  { id: 'hotkeys', labelKey: 'tab.hotkeys', component: GameAdjustHotkeysComponent },
  { id: 'settings', labelKey: 'tab.settings', component: GameAdjustSettingsComponent },
];

/** The tabs the panel shows, in order. Provide another list to change them (a test, a game mode). */
export const ADJUST_TABS = new InjectionToken<readonly AdjustTab[]>('ADJUST_TABS', {
  providedIn: 'root',
  factory: () => DEFAULT_ADJUST_TABS,
});

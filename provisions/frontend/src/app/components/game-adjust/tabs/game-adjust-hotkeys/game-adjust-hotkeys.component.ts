import { ChangeDetectionStrategy, Component, computed, HostListener, inject } from '@angular/core';
import { HOTKEY_ACTIONS, HotkeyActionDef, HotkeyActionId, HotkeyStore, I18nService, keyLabel } from '@settings/index';

/** The hot key table: action and key, with a click-then-press rebind, a warning for a key already taken, and a reset. */
@Component({
  selector: 'app-game-adjust-hotkeys',
  templateUrl: './game-adjust-hotkeys.component.html',
  styleUrls: ['./game-adjust-hotkeys.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class GameAdjustHotkeysComponent {
  public readonly hotkeys = inject(HotkeyStore);
  public readonly i18n = inject(I18nService);
  public readonly actions = HOTKEY_ACTIONS;

  /** The warning for a refused key, in the language of the moment. */
  public readonly conflictText = computed(() => {
    const conflict = this.hotkeys.conflict();
    if (!conflict) return null;
    const owner = HOTKEY_ACTIONS.find((action) => action.id === conflict.conflictWith);
    return this.i18n.t('hotkeys.conflict', { key: keyLabel(conflict.code), action: owner ? this.i18n.t(owner.labelKey) : '' });
  });

  /**
   * While a key cap waits, the next key goes to it and nowhere else (capture phase, and the game's own handlers never
   * see it). Esc cancels; Tab leaves the cap as usual; a lone modifier is not a key.
   */
  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    const id = this.hotkeys.rebinding();
    if (!id) return;
    if (event.code === 'Tab') {
      this.hotkeys.cancelRebind();
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.code === 'Escape') this.hotkeys.cancelRebind();
    else if (!/^(?:Shift|Control|Alt|Meta)/.test(event.code)) this.hotkeys.rebind(id, event.code);
  }

  public fixedLabel(action: HotkeyActionDef): string {
    return action.fixed?.labelKey ? this.i18n.t(action.fixed.labelKey) : (action.fixed?.label ?? '');
  }

  public keyText(id: HotkeyActionId): string {
    return this.hotkeys.rebinding() === id ? this.i18n.t('hotkeys.press') : this.hotkeys.labelOf(id);
  }

  /** Clicking away (or tabbing away) gives up the rebind. */
  public onKeyCapBlur(id: HotkeyActionId): void {
    if (this.hotkeys.rebinding() === id) this.hotkeys.cancelRebind();
  }
}

import { ChangeDetectionStrategy, Component, HostListener } from '@angular/core';
import { isEditableTarget } from '@core/input/pan-controller.func';
import { I18nService } from '@settings/index';
import { DevToolsStore, FarmUiStore } from '@state/index';
import { DEV_TOOLS_KEY } from './demo-farm.config';

/**
 * `/game/demo-farm`: the same game screen as the player's land, with a DEV badge and the debug tools. Development builds
 * only (`devOnlyGuard`); its data lives under `demo-farm:*`.
 */
@Component({
  selector: 'app-demo-farm-page',
  templateUrl: './demo-farm-page.component.html',
  styleUrls: ['./demo-farm-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [DevToolsStore],
  standalone: false,
})
export class DemoFarmPageComponent {
  public readonly toggleKey = DEV_TOOLS_KEY.label;

  constructor(
    public readonly dev: DevToolsStore,
    public readonly i18n: I18nService,
    private readonly _ui: FarmUiStore,
  ) {}

  /** The backquote key shows or hides the debug tools, like the button; not while a dialog is open or a field is typed in. */
  @HostListener('document:keydown', ['$event'])
  public onKeydown(event: KeyboardEvent): void {
    if (event.code !== DEV_TOOLS_KEY.code || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!this._ui.view().shortcutsEnabled || isEditableTarget(event.target)) return;
    event.preventDefault();
    this.dev.toggleOpen();
  }
}

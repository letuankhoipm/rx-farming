import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { formatNumber } from '@core/functions/number.func';
import { CURRENCIES } from './currency.config';
import { PlayerHudState } from './player-hud-state';

const DEFAULT_NAME = 'Farmer';
const DEFAULT_AVATAR = '/assets/characters/c.png';

/** HUD with the player's avatar, name, level, XP and money. Display only. */
@Component({
  selector: 'app-hud-resources',
  templateUrl: './hud-resources.component.html',
  styleUrls: ['./hud-resources.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  host: { role: 'group', 'aria-label': 'Player' },
})
export class HudResourcesComponent {
  @Input({ required: true }) state!: PlayerHudState;

  public readonly currencies = CURRENCIES;

  /** The avatar that could not be loaded; another one gets its own try. */
  private _brokenAvatar: string | null = null;

  public get name(): string {
    return this.state.name?.trim() || DEFAULT_NAME;
  }

  public get avatar(): string {
    const { avatarUrl } = this.state;
    return avatarUrl && avatarUrl !== this._brokenAvatar ? avatarUrl : DEFAULT_AVATAR;
  }

  public get level(): string {
    return formatNumber(this.state.level);
  }

  public onAvatarError(): void {
    this._brokenAvatar = this.state.avatarUrl;
  }
}

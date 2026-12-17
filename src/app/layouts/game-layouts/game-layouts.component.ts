import { Component, OnInit, ChangeDetectionStrategy, signal } from '@angular/core';
import { GAME_TITLE } from '@components/game-loading/game-loading.component';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';
import { GAME_STATE_PROVIDERS, GameSessionService } from '@state/index';

@Component({
    selector: 'app-game-layouts',
    templateUrl: './game-layouts.component.html',
    styleUrls: ['./game-layouts.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    providers: GAME_STATE_PROVIDERS,
    standalone: false
})
export class GameLayoutsComponent implements OnInit {
  public readonly title = GAME_TITLE;
  /** The loading screen covers the game until the screen inside has what it draws with. */
  public readonly loadingVisible = signal(true);

  constructor(public readonly playerHud: PlayerHudService, public readonly session: GameSessionService) { }

  ngOnInit(): void {
    this.session.start();
  }

}

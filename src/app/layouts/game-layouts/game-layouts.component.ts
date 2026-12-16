import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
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

  constructor(public readonly playerHud: PlayerHudService, private readonly _session: GameSessionService) { }

  ngOnInit(): void {
    this._session.start();
  }

}

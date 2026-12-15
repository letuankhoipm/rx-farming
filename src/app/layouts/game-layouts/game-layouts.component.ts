import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';

@Component({
    selector: 'app-game-layouts',
    templateUrl: './game-layouts.component.html',
    styleUrls: ['./game-layouts.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class GameLayoutsComponent implements OnInit {

  constructor(public readonly playerHud: PlayerHudService) { }

  ngOnInit(): void {
  }

}

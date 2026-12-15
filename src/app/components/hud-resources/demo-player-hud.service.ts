import { Injectable } from '@angular/core';
import { PlayerHudState } from './player-hud-state';
import { PlayerHudService } from './player-hud.service';

/** Sample player until the game keeps a real one. */
// TODO(spec): where do level, XP and money come from? PlayerStats has only farmingLevel, and Inventory has no currency.
@Injectable()
export class DemoPlayerHudService extends PlayerHudService {
  public state: PlayerHudState = {
    name: 'Demo Farmer',
    avatarUrl: '/assets/characters/c.png',
    level: 5,
    xp: 320,
    xpToNext: 500,
    gold: 12,
    silver: 1250,
  };
}

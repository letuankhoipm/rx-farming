import { Injectable, signal } from '@angular/core';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';
import { PlayerHudState } from '@components/hud-resources/player-hud-state';

/** The player. Starts as a sample until the game keeps a real one. */
// TODO(spec): where do level, XP and money come from? PlayerStats has only farmingLevel, and Inventory has no currency.
@Injectable()
export class PlayerStore extends PlayerHudService {
  private readonly _state = signal<PlayerHudState>({
    name: 'Demo Farmer',
    avatarUrl: '/assets/characters/c.png',
    level: 5,
    xp: 320,
    xpToNext: 500,
    gold: 12,
    silver: 1250,
  });

  public readonly state = this._state.asReadonly();

  public update(changes: Partial<PlayerHudState>): void {
    this._state.update((state) => ({ ...state, ...changes }));
  }
}

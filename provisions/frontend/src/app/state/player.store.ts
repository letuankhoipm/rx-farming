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

  /** Takes money; refuses (and takes nothing) when the player has less. */
  public spend(currency: 'silver' | 'gold', amount: number): boolean {
    if (!Number.isInteger(amount) || amount < 0 || this._state()[currency] < amount) return false;
    this._state.update((state) => ({ ...state, [currency]: state[currency] - amount }));
    return true;
  }

  /** Gives money; refuses (and gives nothing) unless `amount` is a whole number of at least 0. */
  public earn(currency: 'silver' | 'gold', amount: number): boolean {
    if (!Number.isInteger(amount) || amount < 0) return false;
    this._state.update((state) => ({ ...state, [currency]: state[currency] + amount }));
    return true;
  }

  public update(changes: Partial<PlayerHudState>): void {
    this._state.update((state) => ({ ...state, ...changes }));
  }
}

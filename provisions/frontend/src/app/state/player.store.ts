import { Injectable, signal } from '@angular/core';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';
import { PlayerHudState } from '@components/hud-resources/player-hud-state';
import { xpToNextLevel } from '@aquaculture/index';

/** Level and XP, as saved with the wallet. */
export interface PlayerProgress {
  level: number;
  xp: number;
}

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

  /** Adds XP and goes up a level each time the XP of the level is full (`xpToNextLevel`). Refuses what is not a whole number of at least 0. */
  public gainXp(amount: number): boolean {
    if (!Number.isInteger(amount) || amount < 0) return false;
    this._state.update((state) => {
      let { level, xp } = state;
      xp += amount;
      while (xp >= xpToNextLevel(level)) {
        xp -= xpToNextLevel(level);
        level += 1;
      }
      return { ...state, level, xp, xpToNext: xpToNextLevel(level) };
    });
    return true;
  }

  public progress(): PlayerProgress {
    const { level, xp } = this._state();
    return { level, xp };
  }

  /** Puts saved level and XP back; a bad value keeps the current one. */
  public restoreProgress(level: unknown, xp: unknown): void {
    const current = this._state();
    const nextLevel = Number.isInteger(level) && (level as number) >= 1 ? (level as number) : current.level;
    const max = xpToNextLevel(nextLevel);
    const nextXp = Number.isInteger(xp) && (xp as number) >= 0 ? Math.min(xp as number, max - 1) : Math.min(current.xp, max - 1);
    this._state.update((state) => ({ ...state, level: nextLevel, xp: nextXp, xpToNext: max }));
  }

  public update(changes: Partial<PlayerHudState>): void {
    this._state.update((state) => ({ ...state, ...changes }));
  }
}

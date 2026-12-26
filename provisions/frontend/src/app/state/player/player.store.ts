import { computed, Inject, Injectable, Optional, signal } from '@angular/core';
import { PlayerHudService } from '@state/player/player-hud.service';
import { PlayerHudState } from '@state/player/player-hud-state';
import { addXp, clampProgress, LEVEL_CONFIG, xpToNextLevel } from '@player/index';
import { GAME_MODE, GameModeConfig } from '../game-mode';

/** Level and XP, as saved with the wallet. */
export interface PlayerProgress {
  level: number;
  xp: number;
}

/** One gain of levels, for the level-up banner. `id` grows with every level-up of the game. */
export interface LevelUp {
  id: number;
  from: number;
  to: number;
}

/**
 * The player: level and XP (RXF-019) and money. A new game starts at the first level of `LEVEL_CONFIG`. XP comes from
 * every part of the game (harvests, livestock, ponds, Sea Bay) through `gainXp`.
 */
// TODO(spec): where do the name, the avatar and the starting money come from? They are still sample values.
@Injectable()
export class PlayerStore extends PlayerHudService {
  private readonly _state = signal<PlayerHudState>({
    name: 'Demo Farmer',
    avatarUrl: '/assets/characters/c.png',
    level: LEVEL_CONFIG.startLevel,
    xp: 0,
    xpToNext: xpToNextLevel(LEVEL_CONFIG.startLevel),
    gold: 12,
    silver: 1250,
  });
  private readonly _lastLevelUp = signal<LevelUp | null>(null);

  /** The last gain of levels; null until the first. Restoring a save is not a level-up. */
  public readonly lastLevelUp = this._lastLevelUp.asReadonly();

  private readonly _unlockLevel = computed(() => (this._mode?.unlockAll ? LEVEL_CONFIG.maxLevel : this._state().level));

  public state(): PlayerHudState {
    return this._state();
  }

  /** The level that unlocks check: the player's level, or the highest one in a mode that opens everything. */
  public unlockLevel(): number {
    return this._unlockLevel();
  }

  constructor(@Optional() @Inject(GAME_MODE) private readonly _mode: GameModeConfig | null = null) {
    super();
  }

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

  /**
   * Adds XP and goes up a level each time the XP of the level is full (`xpToNextLevel`), up to the highest level, where
   * XP stops. Refuses what is not a whole number of at least 0.
   */
  public gainXp(amount: number): boolean {
    if (!Number.isInteger(amount) || amount < 0) return false;
    const before = this._state();
    const gain = addXp(before, amount);
    this._state.set({ ...before, level: gain.level, xp: gain.xp, xpToNext: xpToNextLevel(gain.level) });
    if (gain.levelsGained > 0) {
      this._lastLevelUp.update((last) => ({ id: (last?.id ?? 0) + 1, from: before.level, to: gain.level }));
    }
    return true;
  }

  public progress(): PlayerProgress {
    const { level, xp } = this._state();
    return { level, xp };
  }

  /** Puts saved level and XP back, made valid (`clampProgress`); a value that is not a number keeps the current one. */
  public restoreProgress(level: unknown, xp: unknown): void {
    const current = this._state();
    const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
    const next = clampProgress(isCount(level) && level >= 1 ? level : current.level, isCount(xp) ? xp : current.xp);
    this._state.update((state) => ({ ...state, ...next, xpToNext: xpToNextLevel(next.level) }));
  }

  public update(changes: Partial<PlayerHudState>): void {
    this._state.update((state) => ({ ...state, ...changes }));
  }
}

import { PlayerStats } from '@farming/index';
import { PlayerStore } from './player.store';

/** Energy is not a game resource yet: actions never run out of it. */
const UNLIMITED_ENERGY = 1_000_000;

/**
 * The farming domain's `PlayerStats` on top of `PlayerStore` (RXF-019): crop unlocks check the player's level (all open
 * in a mode that unlocks everything) and harvest XP fills the player's XP bar.
 */
export class PlayerStoreStats implements PlayerStats {
  public energy = UNLIMITED_ENERGY;

  constructor(private readonly _player: PlayerStore) {}

  public get farmingLevel(): number {
    return this._player.unlockLevel();
  }

  public spendEnergy(n: number): void {
    this.energy -= n;
  }

  public addFarmingXp(n: number): void {
    this._player.gainXp(n);
  }
}

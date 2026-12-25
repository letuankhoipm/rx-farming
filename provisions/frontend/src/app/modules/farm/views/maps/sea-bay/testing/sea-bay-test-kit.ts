import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HOTKEYS_KEY } from '@settings/index';
import { AQUA_CLOCK, AQUA_SEED, PlayerStore, SeaFarmStore } from '@state/index';

export const MINUTE = 60_000;
export const T0 = 1_700_000_000_000;

/** A clock the specs move by hand. */
export interface TestClock {
  now: number;
}

/** A Sea bay farm on a hand-moved clock with a fixed seed, and a player at level 10 with 5000 coins. */
export function seaProviders(clock: TestClock): Provider[] {
  return [PlayerStore, SeaFarmStore, { provide: AQUA_CLOCK, useValue: () => clock.now }, { provide: AQUA_SEED, useValue: () => 3 }];
}

export function richPlayer(): PlayerStore {
  const player = TestBed.inject(PlayerStore);
  player.update({ level: 10, xp: 0, xpToNext: 500, silver: 5000 });
  return player;
}

/** The farm with a whiteleg shrimp batch on the first starter tile; returns that tile's index. */
export function stockShrimp(sea: SeaFarmStore, count = 50): number {
  const tile = sea.tiles().find((view) => view.status === 'empty')!.index;
  sea.buyJuveniles('whiteleg_shrimp');
  sea.stock(tile, 'whiteleg_shrimp', count);
  return tile;
}

export function clearHotkeys(): void {
  localStorage.removeItem(HOTKEYS_KEY);
}

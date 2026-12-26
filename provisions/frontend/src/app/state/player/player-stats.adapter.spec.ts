import { LEVEL_CONFIG } from '@player/index';
import { GameModeConfig } from '../game-mode';
import { PlayerStoreStats } from './player-stats.adapter';
import { PlayerStore } from './player.store';

describe('PlayerStoreStats', () => {
  it("gives the farming domain the player's level, following it as it changes", () => {
    const player = new PlayerStore();
    const stats = new PlayerStoreStats(player);
    expect(stats.farmingLevel).toBe(1);
    player.restoreProgress(4, 0);
    expect(stats.farmingLevel).toBe(4);
  });

  it('opens every crop in a mode that unlocks everything', () => {
    const demo: GameModeConfig = { id: 'demo-farm', map: null!, saveKey: null, devTools: true, unlockAll: true };
    expect(new PlayerStoreStats(new PlayerStore(demo)).farmingLevel).toBe(LEVEL_CONFIG.maxLevel);
  });

  it("puts harvest XP on the player's XP bar", () => {
    const player = new PlayerStore();
    new PlayerStoreStats(player).addFarmingXp(120);
    expect(player.progress()).toEqual({ level: 2, xp: 20 });
  });

  it('never runs out of energy in play', () => {
    const stats = new PlayerStoreStats(new PlayerStore());
    const before = stats.energy;
    stats.spendEnergy(5);
    expect(stats.energy).toBe(before - 5);
    expect(stats.energy).toBeGreaterThan(1000);
  });
});

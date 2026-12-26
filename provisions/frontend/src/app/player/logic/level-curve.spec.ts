import { LEVEL_CONFIG, LevelConfig } from '../config/level.config';
import { addXp, clampProgress, xpToNextLevel } from './level-curve';

describe('level curve', () => {
  it('costs 100 XP a level from 1 to 10, 150 from 11 to 20, 250 from 21 to 50, 300 from 51 to 75 and 350 from 76', () => {
    expect([1, 10].map((level) => xpToNextLevel(level))).toEqual([100, 100]);
    expect([11, 20].map((level) => xpToNextLevel(level))).toEqual([150, 150]);
    expect([21, 50].map((level) => xpToNextLevel(level))).toEqual([250, 250]);
    expect([51, 75].map((level) => xpToNextLevel(level))).toEqual([300, 300]);
    expect([76, 100, 199].map((level) => xpToNextLevel(level))).toEqual([350, 350, 350]);
  });

  it('takes no XP at the highest level (200) or above it', () => {
    expect(LEVEL_CONFIG.maxLevel).toBe(200);
    expect(xpToNextLevel(200)).toBe(0);
    expect(xpToNextLevel(250)).toBe(0);
  });

  it('follows a highest level and bands changed in the config', () => {
    const config: LevelConfig = { startLevel: 1, maxLevel: 5, bands: [{ from: 1, xp: 10 }, { from: 3, xp: 20 }] };
    expect([1, 2, 3, 4, 5].map((level) => xpToNextLevel(level, config))).toEqual([10, 10, 20, 20, 0]);
  });

  it('adds XP within a level', () => {
    expect(addXp({ level: 1, xp: 20 }, 30)).toEqual({ level: 1, xp: 50, levelsGained: 0 });
  });

  it('goes up a level when the XP of the level is full, keeping the rest', () => {
    expect(addXp({ level: 1, xp: 90 }, 15)).toEqual({ level: 2, xp: 5, levelsGained: 1 });
  });

  it('goes up several levels at once, across a band', () => {
    // 9 → 10 (100), 10 → 11 (100), 11 → 12 (150), 30 left.
    expect(addXp({ level: 9, xp: 0 }, 380)).toEqual({ level: 12, xp: 30, levelsGained: 3 });
  });

  it('stops at the highest level and keeps no XP there', () => {
    expect(addXp({ level: 199, xp: 300 }, 1_000)).toEqual({ level: 200, xp: 0, levelsGained: 1 });
    expect(addXp({ level: 200, xp: 0 }, 50)).toEqual({ level: 200, xp: 0, levelsGained: 0 });
  });

  it('makes a saved level and XP valid', () => {
    expect(clampProgress(12, 40)).toEqual({ level: 12, xp: 40 });
    expect(clampProgress(0, -5)).toEqual({ level: 1, xp: 0 });
    expect(clampProgress(3, 9_999)).toEqual({ level: 3, xp: 99 });
    expect(clampProgress(500, 20)).toEqual({ level: 200, xp: 0 });
  });
});

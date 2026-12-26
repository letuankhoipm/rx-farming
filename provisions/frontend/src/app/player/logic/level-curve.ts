import { LEVEL_CONFIG, LevelConfig } from '../config/level.config';

/** Level and XP gained since that level began. */
export interface LevelProgress {
  level: number;
  xp: number;
}

/** What adding XP did. */
export interface XpGain extends LevelProgress {
  /** Levels gone up, 0 when none. */
  levelsGained: number;
}

/** XP `level` takes in all to reach the next one; 0 at the highest level (and above it). */
export function xpToNextLevel(level: number, config: LevelConfig = LEVEL_CONFIG): number {
  if (level >= config.maxLevel) return 0;
  let xp = config.bands[0]?.xp ?? 0;
  for (const band of config.bands) {
    if (band.from > level) break;
    xp = band.xp;
  }
  return xp;
}

/** Adds XP, going up a level each time the XP of the level is full. At the highest level XP stays at 0. */
export function addXp(progress: LevelProgress, amount: number, config: LevelConfig = LEVEL_CONFIG): XpGain {
  let { level, xp } = progress;
  const start = level;
  xp += amount;
  let need = xpToNextLevel(level, config);
  while (need > 0 && xp >= need) {
    xp -= need;
    level += 1;
    need = xpToNextLevel(level, config);
  }
  if (need === 0) xp = 0;
  return { level, xp, levelsGained: level - start };
}

/** A saved level and XP made valid: whole numbers, level within start..max, XP below what the level takes. */
export function clampProgress(level: number, xp: number, config: LevelConfig = LEVEL_CONFIG): LevelProgress {
  const safeLevel = Math.min(Math.max(Math.floor(level), config.startLevel), config.maxLevel);
  const need = xpToNextLevel(safeLevel, config);
  const safeXp = need === 0 ? 0 : Math.min(Math.max(Math.floor(xp), 0), need - 1);
  return { level: safeLevel, xp: safeXp };
}

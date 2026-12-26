/** XP one level takes, from level `from` up to the next band. */
export interface LevelBand {
  /** First level of the band. */
  from: number;
  /** XP each level of the band takes to reach the next one. */
  xp: number;
}

/** The rules of the player level: where a new game starts, the highest level, and what each level costs. */
export interface LevelConfig {
  /** Level of a new game. */
  startLevel: number;
  /** Highest level: XP stops there and the bar reads MAX. */
  maxLevel: number;
  /** In ascending `from`, the first starting at `startLevel`. */
  bands: readonly LevelBand[];
}

/** RXF-019. Change the numbers here, never in logic. */
export const LEVEL_CONFIG: LevelConfig = {
  startLevel: 1,
  maxLevel: 200,
  bands: [
    { from: 1, xp: 100 },
    { from: 11, xp: 150 },
    { from: 21, xp: 250 },
    { from: 51, xp: 300 },
    { from: 76, xp: 350 },
  ],
};

/** Everything the HUD shows about the player. Plain JSON. */
export interface PlayerHudState {
  name: string;
  avatarUrl: string;
  level: number;
  /** XP gained since the current level began. */
  xp: number;
  /** XP the current level takes in all; 0 at the highest level (`xpToNextLevel`, `LEVEL_CONFIG` of RXF-019). */
  xpToNext: number;
  gold: number;
  silver: number;
}

/** Everything the HUD shows about the player. Plain JSON. */
export interface PlayerHudState {
  name: string;
  avatarUrl: string;
  level: number;
  /** XP gained since the current level began. */
  xp: number;
  /** XP the current level takes in all; 0 at the highest level. */
  // TODO(spec): what is the XP formula, and which level is the highest?
  xpToNext: number;
  gold: number;
  silver: number;
}

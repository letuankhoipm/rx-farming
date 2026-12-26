/** A name in both languages of the game. */
export interface UnlockName {
  en: string;
  vi: string;
}

export type UnlockKind = 'seed' | 'pen' | 'animal' | 'seafood' | 'region';

/** Something the player can use from a level on. */
export interface LevelUnlock {
  kind: UnlockKind;
  id: string;
  name: UnlockName;
  level: number;
}

/**
 * What opens on the way from level `from` (left out) to level `to` (included), lowest level first, in the order of
 * `unlocks` within a level. Nothing when `to` is not above `from`.
 */
export function unlocksBetween(unlocks: readonly LevelUnlock[], from: number, to: number): LevelUnlock[] {
  return unlocks
    .map((unlock, index) => ({ unlock, index }))
    .filter(({ unlock }) => unlock.level > from && unlock.level <= to)
    .sort((a, b) => a.unlock.level - b.unlock.level || a.index - b.index)
    .map(({ unlock }) => unlock);
}

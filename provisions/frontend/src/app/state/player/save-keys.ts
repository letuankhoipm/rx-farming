/**
 * Where the player's land is kept in `localStorage`. A guest uses the key the game always had, so a save from before
 * accounts (RXF-012) is the guest's farm; a signed-in player gets keys of their own, so players sharing a browser never
 * share a farm.
 */
export const MY_LAND_GUEST_SAVE_KEY = 'my-land:save';

export function playerSaveKey(userId: string): string {
  return `${MY_LAND_GUEST_SAVE_KEY}:${userId}`;
}

/** Money, items and bought land, next to the farm save (`ShopSaveService`). */
export function shopSaveKey(saveKey: string): string {
  return `${saveKey}:shop`;
}

/** How the local save stands against the cloud copy (`CloudSaveService`). */
export function syncStateKey(saveKey: string): string {
  return `${saveKey}:sync`;
}

/** A local save that lost to the cloud copy; kept so nothing is deleted. */
export function backupSaveKey(saveKey: string): string {
  return `${saveKey}:backup`;
}

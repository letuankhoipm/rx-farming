import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { environment } from '@env/environment';

/** Where a route that is closed to the build sends the player. */
export const GAME_HOME_URL = '/game/my-land';

/** A guard that opens a route only while `isDev()` says so, and otherwise sends the player to their land. */
export function createDevOnlyGuard(isDev: () => boolean): CanMatchFn {
  return () => (isDev() ? true : inject(Router).parseUrl(GAME_HOME_URL));
}

/**
 * Opens a route in development builds only (`!environment.production`). A production build is sent to the player's land
 * instead, before the route's code is even loaded (`canMatch`).
 */
export const devOnlyGuard: CanMatchFn = createDevOnlyGuard(() => !environment.production);

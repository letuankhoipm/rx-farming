import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { CloudSaveService, SessionStore } from '@state/index';

/** Where a player with neither a session nor the guest choice is sent. */
export const LOGIN_URL = '/auth/login';

/**
 * Opens the player's land for a signed-in player, after putting their cloud save in place (it runs before the farm
 * is created, which reads that save), or for a guest. Anyone else goes to the login screen and comes back after it.
 */
export const playerGuard: CanActivateFn = async (_route, state) => {
  const session = inject(SessionStore);
  const cloud = inject(CloudSaveService);
  const router = inject(Router);
  await session.ready();
  const user = session.user();
  if (user) {
    await cloud.open(user.id);
    return true;
  }
  if (session.guest()) return true;
  return router.createUrlTree([LOGIN_URL], { queryParams: { return: state.url } });
};

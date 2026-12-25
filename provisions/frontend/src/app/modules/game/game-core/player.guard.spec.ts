import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import type { SessionUser } from '@rxf/contracts';
import { CloudSaveService, SessionStore } from '@state/index';
import { playerGuard } from './player.guard';

describe('playerGuard', () => {
  const user = signal<SessionUser | null>(null);
  const guest = signal(false);
  let cloud: jasmine.SpyObj<CloudSaveService>;

  beforeEach(() => {
    user.set(null);
    guest.set(false);
    cloud = jasmine.createSpyObj<CloudSaveService>('CloudSaveService', ['open']);
    cloud.open.and.resolveTo();
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionStore, useValue: { ready: () => Promise.resolve(), user, guest } },
        { provide: CloudSaveService, useValue: cloud },
      ],
    });
  });

  const run = () =>
    TestBed.runInInjectionContext(() => playerGuard({} as ActivatedRouteSnapshot, { url: '/game/my-land' } as RouterStateSnapshot)) as Promise<
      boolean | UrlTree
    >;

  it('puts the cloud save of a signed-in player in place before the game opens', async () => {
    user.set({ id: 'u1', name: 'Ana', email: 'ana@example.test' });
    expect(await run()).toBeTrue();
    expect(cloud.open).toHaveBeenCalledOnceWith('u1');
  });

  it('lets a guest in without the cloud', async () => {
    guest.set(true);
    expect(await run()).toBeTrue();
    expect(cloud.open).not.toHaveBeenCalled();
  });

  it('sends anyone else to the login screen, to come back afterwards', async () => {
    const result = await run();
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/auth/login?return=%2Fgame%2Fmy-land');
  });
});

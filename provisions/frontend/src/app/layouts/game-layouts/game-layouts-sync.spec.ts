import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { GameAdjustModule } from '@components/game-adjust/game-adjust.module';
import { GameLoadingModule } from '@components/game-loading/game-loading.module';
import { HudResourcesModule } from '@components/hud-resources/hud-resources.module';
import { HudLevelUpModule } from '@components/hud-level-up/hud-level-up.module';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';
import { SaveSyncBadgeModule } from '@components/save-sync-badge/save-sync-badge.module';
import type { SessionUser } from '@rxf/contracts';
import { removeKey } from '@settings/safe-storage';
import { CloudSaveService, CloudSyncStatus, GAME_MODE, GameModeConfig, GameModeId, SessionStore, shopSaveKey } from '@state/index';
import { OPEN_FIELD_MAP } from '@state/testing/game-mode.testing';
import { GameLayoutsComponent } from './game-layouts.component';

const KEY = 'spec-layout:save';

describe('GameLayoutsComponent: save sync badge (RXF-012)', () => {
  let fixture: ComponentFixture<GameLayoutsComponent>;
  let router: Router;
  const user = signal<SessionUser | null>(null);
  const guest = signal(false);
  const status = signal<CloudSyncStatus>('off');
  let cloud: jasmine.SpyObj<Pick<CloudSaveService, 'start' | 'stop' | 'localSaved'>>;

  const open = async (id: GameModeId = 'my-land') => {
    const mode: GameModeConfig = { id, map: OPEN_FIELD_MAP, saveKey: KEY, devTools: false };
    await TestBed.configureTestingModule({
      declarations: [GameLayoutsComponent],
      imports: [HudResourcesModule, HudLevelUpModule, GameLoadingModule, GameAdjustModule, SaveSyncBadgeModule],
      providers: [
        { provide: GAME_MODE, useValue: mode },
        { provide: SessionStore, useValue: { user, guest } },
        { provide: CloudSaveService, useValue: Object.assign(cloud, { status }) },
      ],
    })
      .overrideProvider(PlayerHudService, {
        useValue: { state: signal({ name: 'An', avatarUrl: '', level: 1, xp: 0, xpToNext: 100, gold: 0, silver: 0 }) },
      })
      .compileComponents();
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(GameLayoutsComponent);
    fixture.detectChanges();
  };

  const badge = () => fixture.nativeElement.querySelector('.rxf--save-sync') as HTMLElement | null;
  const badgeButton = () => badge()?.querySelector('button') ?? null;

  beforeEach(() => {
    user.set(null);
    guest.set(false);
    status.set('off');
    cloud = jasmine.createSpyObj('CloudSaveService', ['start', 'stop', 'localSaved']);
  });

  afterEach(() => {
    fixture?.destroy();
    removeKey(KEY);
    removeKey(shopSaveKey(KEY));
  });

  it('starts the cloud sync with the save key of its game and stops it when it closes', async () => {
    await open();
    expect(cloud.start).toHaveBeenCalledOnceWith(KEY);
    fixture.destroy();
    expect(cloud.stop).toHaveBeenCalled();
  });

  it('tells a guest that the farm stays on this device, and offers to sign in', async () => {
    guest.set(true);
    await open();
    expect(badge()!.textContent).toContain('Guest: saved on this device');
    badgeButton()!.click();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login'], { queryParams: { return: router.url } });
  });

  it('follows the cloud sync of a signed-in player', async () => {
    user.set({ id: 'u1', name: 'Ana', email: 'ana@example.test' });
    status.set('saved');
    await open();
    expect(badge()!.textContent).toContain('Saved online');
    expect(badgeButton()).toBeNull();
    status.set('offline');
    fixture.detectChanges();
    expect(badge()!.textContent).toContain('Offline: saved on this device');
  });

  it('edge case 2: a conflict says so and offers a reload', async () => {
    user.set({ id: 'u1', name: 'Ana', email: 'ana@example.test' });
    status.set('conflict');
    await open();
    expect(badge()!.textContent).toContain('Changed on another device. Reload to continue.');
    expect(badgeButton()!.textContent).toBe('Reload');
  });

  it('edge case 7: a lost session asks to sign in again', async () => {
    user.set({ id: 'u1', name: 'Ana', email: 'ana@example.test' });
    status.set('signedOut');
    await open();
    badgeButton()!.click();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login'], { queryParams: { return: router.url } });
  });

  it('shows nothing on the demo farm, which is never saved online', async () => {
    guest.set(true);
    await open('demo-farm');
    expect(badge()).toBeNull();
  });
});

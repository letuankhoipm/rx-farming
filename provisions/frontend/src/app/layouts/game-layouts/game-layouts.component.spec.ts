import { Location } from '@angular/common';
import { SpyLocation } from '@angular/common/testing';
import { signal } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';

import { GameAdjustModule } from '@components/game-adjust/game-adjust.module';
import { GameLoadingModule } from '@components/game-loading/game-loading.module';
import { HudResourcesModule } from '@components/hud-resources/hud-resources.module';
import { HudLevelUpModule } from '@components/hud-level-up/hud-level-up.module';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';
import { PlayerHudState } from '@components/hud-resources/player-hud-state';
import { SaveSyncBadgeModule } from '@components/save-sync-badge/save-sync-badge.module';
import { AdjustPanelStore, HotkeyStore } from '@settings/index';
import { FarmUiStore, GameSessionService, SessionStore } from '@state/index';
import { GameLayoutsComponent } from './game-layouts.component';

describe('GameLayoutsComponent', () => {
  const state: PlayerHudState = { name: 'An', avatarUrl: '', level: 5, xp: 125, xpToNext: 500, gold: 12, silver: 1250 };
  let component: GameLayoutsComponent;
  let fixture: ComponentFixture<GameLayoutsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ GameLayoutsComponent ],
      imports: [ HudResourcesModule, HudLevelUpModule, GameLoadingModule, GameAdjustModule, SaveSyncBadgeModule ],
    })
    // The layout provides the player of its game itself; the spec puts a fixed one in its place.
    .overrideProvider(PlayerHudService, { useValue: { state: signal(state) } })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(GameLayoutsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the player HUD with the state of the service', () => {
    const hud: HTMLElement = fixture.nativeElement.querySelector('app-hud-resources');
    expect(hud.querySelector('.rxf--hud-name')!.textContent).toBe('An');
    expect(hud.querySelector('app-hud-currency')!.getAttribute('aria-label')).toBe('12 Aureus');
  });

  describe('loading screen', () => {
    const loading = (of: ComponentFixture<GameLayoutsComponent>) => of.nativeElement.querySelector('app-game-loading') as HTMLElement | null;
    const session = (of: ComponentFixture<GameLayoutsComponent>) => of.debugElement.injector.get(GameSessionService);
    /** Opened inside `fakeAsync`, so that the animation frames of the loading screen follow the fake clock. */
    const open = () => {
      const opened = TestBed.createComponent(GameLayoutsComponent);
      opened.detectChanges();
      return opened;
    };

    it('covers the game as soon as it opens', () => {
      expect(loading(fixture)).not.toBeNull();
      expect(loading(fixture)!.querySelector('.rxf--loading-sign')!.textContent).toBe('RxFarming');
    });

    it('stays while the screen inside is still loading, however long that takes', fakeAsync(() => {
      const opened = open();
      tick(20_000);
      opened.detectChanges();
      expect(loading(opened)).not.toBeNull();
      expect(loading(opened)!.querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow')).toBe('90');
      opened.destroy();
    }));

    it('goes away once the screen has loaded and the minimum time is over', fakeAsync(() => {
      const opened = open();
      session(opened).markLoaded();
      tick(1900);
      opened.detectChanges();
      expect(loading(opened)).not.toBeNull();
      tick(200);
      opened.detectChanges();
      expect(loading(opened)).toBeNull();
      opened.destroy();
    }));

    it('asks for a reload when the screen could not load', fakeAsync(() => {
      const opened = open();
      session(opened).markLoadFailed();
      tick(5000);
      opened.detectChanges();
      expect(loading(opened)!.textContent).toContain('Please reload the page');
      opened.destroy();
    }));
  });

  describe('Esc and the control panel', () => {
    const panel = () => fixture.debugElement.injector.get(AdjustPanelStore);
    const ui = () => fixture.debugElement.injector.get(FarmUiStore);
    const session = () => fixture.debugElement.injector.get(GameSessionService);
    const escape = (): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
      document.dispatchEvent(event);
      return event;
    };

    beforeEach(() => fixture.componentInstance.loadingVisible.set(false));

    it('opens the panel, pauses the game and turns the shortcuts off', () => {
      escape();
      expect(panel().isOpen()).toBeTrue();
      expect(session().paused()).toBeTrue();
      expect((session() as any)._clockTimer).toBeNull();
      expect(ui().panelOpen()).toBeTrue();
      expect(ui().shortcutsEnabled()).toBeFalse();
    });

    it('closes it with a second Esc, and the game goes on', () => {
      escape();
      escape();
      expect(panel().isOpen()).toBeFalse();
      expect(session().paused()).toBeFalse();
      expect((session() as any)._clockTimer).not.toBeNull();
      expect(ui().shortcutsEnabled()).toBeTrue();
    });

    it('closes the dialog that is open first, and does not open the panel', () => {
      ui().openDialog('warehouse');
      const event = escape();
      expect(panel().isOpen()).toBeFalse();
      expect(event.defaultPrevented).toBeFalse();
    });

    it('lets a confirmation take the key, too', () => {
      ui().askRemoveAll(3);
      escape();
      expect(panel().isOpen()).toBeFalse();
    });

    it('puts the remove tool away first instead of opening the panel', () => {
      ui().setRemoving(true);
      escape();
      expect(panel().isOpen()).toBeFalse();
    });

    it('leaves the key to the hot key table while it waits for one', () => {
      panel().open();
      fixture.debugElement.injector.get(HotkeyStore).startRebind('panUp');
      escape();
      expect(panel().isOpen()).toBeTrue();
    });

    it('does nothing while the game is still loading', () => {
      fixture.componentInstance.loadingVisible.set(true);
      escape();
      expect(panel().isOpen()).toBeFalse();
    });

    it('ignores a held key, so the panel does not flicker', () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', repeat: true, bubbles: true }));
      expect(panel().isOpen()).toBeFalse();
    });

    it('stops listening when the screen goes away', () => {
      const store = panel();
      fixture.destroy();
      escape();
      expect(store.isOpen()).toBeFalse();
    });
  });

  it('runs one game session for as long as it is open', () => {
    const session = fixture.debugElement.injector.get(GameSessionService);
    const stop = spyOn(session, 'stop').and.callThrough();
    expect((session as any)._clockTimer).not.toBeNull();
    fixture.destroy();
    expect(stop).toHaveBeenCalled();
    expect((session as any)._clockTimer).toBeNull();
  });
});

describe('GameLayoutsComponent: back from linking Google (RXF-020)', () => {
  let location: SpyLocation;

  const open = async (url: string) => {
    await TestBed.configureTestingModule({
      declarations: [GameLayoutsComponent],
      imports: [HudResourcesModule, HudLevelUpModule, GameLoadingModule, GameAdjustModule, SaveSyncBadgeModule],
      providers: [{ provide: Location, useClass: SpyLocation }],
    })
      .overrideProvider(PlayerHudService, { useValue: { state: signal({ name: 'An', avatarUrl: '', level: 1, xp: 0, xpToNext: 100, gold: 0, silver: 0 }) } })
      .compileComponents();
    location = TestBed.inject(Location) as SpyLocation;
    location.go(url);
    spyOn(location, 'replaceState').and.callThrough();
    const fixture = TestBed.createComponent(GameLayoutsComponent);
    fixture.detectChanges();
    return fixture;
  };

  // `SpyLocation.path()` leaves the query out, so the cleaned address is read from `replaceState`.
  it('keeps a successful link, cleans the address and opens the settings tab', async () => {
    const fixture = await open('/game/my-land?link=google');
    expect(TestBed.inject(SessionStore).googleLinkNotice()).toEqual({ ok: true });
    expect(location.replaceState).toHaveBeenCalledOnceWith('/game/my-land', '');
    const panel = fixture.debugElement.injector.get(AdjustPanelStore);
    expect(panel.isOpen()).toBeTrue();
    expect(panel.activeTab()).toBe('settings');
    fixture.destroy();
  });

  it('keeps the error of a failed link and the other query parameters', async () => {
    const fixture = await open('/game/my-land?x=1&link=google&error=email_does_not_match&error_description=nope');
    expect(TestBed.inject(SessionStore).googleLinkNotice()).toEqual({ ok: false, code: 'email_does_not_match' });
    expect(location.replaceState).toHaveBeenCalledOnceWith('/game/my-land', 'x=1');
    fixture.destroy();
  });

  it('does nothing on an ordinary opening', async () => {
    const fixture = await open('/game/my-land');
    expect(TestBed.inject(SessionStore).googleLinkNotice()).toBeNull();
    expect(fixture.debugElement.injector.get(AdjustPanelStore).isOpen()).toBeFalse();
    expect(location.replaceState).not.toHaveBeenCalled();
    fixture.destroy();
  });
});

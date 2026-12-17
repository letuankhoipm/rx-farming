import { signal } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';

import { GameLoadingModule } from '@components/game-loading/game-loading.module';
import { HudResourcesModule } from '@components/hud-resources/hud-resources.module';
import { PlayerHudService } from '@components/hud-resources/player-hud.service';
import { PlayerHudState } from '@components/hud-resources/player-hud-state';
import { GameSessionService } from '@state/index';
import { GameLayoutsComponent } from './game-layouts.component';

describe('GameLayoutsComponent', () => {
  const state: PlayerHudState = { name: 'An', avatarUrl: '', level: 5, xp: 125, xpToNext: 500, gold: 12, silver: 1250 };
  let component: GameLayoutsComponent;
  let fixture: ComponentFixture<GameLayoutsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ GameLayoutsComponent ],
      imports: [ HudResourcesModule, GameLoadingModule ],
      providers: [ { provide: PlayerHudService, useValue: { state: signal(state) } } ]
    })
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
      tick(3900);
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

  it('runs one game session for as long as it is open', () => {
    const session = fixture.debugElement.injector.get(GameSessionService);
    const stop = spyOn(session, 'stop').and.callThrough();
    expect((session as any)._clockTimer).not.toBeNull();
    fixture.destroy();
    expect(stop).toHaveBeenCalled();
    expect((session as any)._clockTimer).toBeNull();
  });
});

import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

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
      imports: [ HudResourcesModule ],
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

  it('runs one game session for as long as it is open', () => {
    const session = fixture.debugElement.injector.get(GameSessionService);
    const stop = spyOn(session, 'stop').and.callThrough();
    expect((session as any)._clockTimer).not.toBeNull();
    fixture.destroy();
    expect(stop).toHaveBeenCalled();
    expect((session as any)._clockTimer).toBeNull();
  });
});

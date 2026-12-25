import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ConfirmModalModule } from '@components/confirm-modal/confirm-modal.module';
import { AquacultureStore, GAME_STATE_PROVIDERS, GameSessionService, PlayerStore } from '@state/index';
import { provideOpenField } from '@state/testing/game-mode.testing';
import { AquaSharedModule } from '../aqua-shared/aqua-shared.module';
import { RegionLockDialogComponent } from './region-lock-dialog/region-lock-dialog.component';
import { WorldMapComponent } from './world-map.component';

describe('WorldMapComponent', () => {
  let fixture: ComponentFixture<WorldMapComponent>;
  let router: jasmine.SpyObj<Router>;
  let player: PlayerStore;

  const cards = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('.rxf--world-card'));
  const card = (name: string): HTMLButtonElement => cards().find((button) => button.textContent?.includes(name))!;

  beforeEach(async () => {
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    router.navigateByUrl.and.resolveTo(true);
    await TestBed.configureTestingModule({
      declarations: [WorldMapComponent, RegionLockDialogComponent],
      imports: [AquaSharedModule, ConfirmModalModule],
      providers: [...GAME_STATE_PROVIDERS, provideOpenField(), { provide: Router, useValue: router }],
    }).compileComponents();
    fixture = TestBed.createComponent(WorldMapComponent);
    player = TestBed.inject(PlayerStore);
    player.update({ level: 5, silver: 1250 });
    fixture.detectChanges();
  });

  it('shows every region with its name, its content and whether it is open', () => {
    expect(cards().length).toBe(4);
    expect(card('Pond / Lake').textContent).toContain('Open · Tilapia, shrimp');
    const offshore = card('Offshore');
    expect(offshore.classList).toContain('rxf--world-card-locked');
    expect(offshore.textContent).toContain('Locked');
    expect(offshore.textContent).toContain('Needs level 10 and 5,000 coins');
  });

  it('ends the loading screen when opened straight from its address', () => {
    expect(TestBed.inject(GameSessionService).loaded()).toBeTrue();
  });

  it('opens the screen of an open region', () => {
    card('Pond / Lake').click();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/game/demo-farm/pond');
    card('Sea bay').click();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/game/demo-farm/sea-bay');
    card('Farming land').click();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/game/demo-farm');
  });

  it('shows what a locked region takes instead of entering it', () => {
    card('Offshore').click();
    fixture.detectChanges();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    const dialog: HTMLElement = fixture.nativeElement.querySelector('.rxf--region-lock');
    expect(dialog.textContent).toContain('Level 5 / 10');
    expect(dialog.textContent).toContain('Coins 1,250 / 5,000');
    expect((dialog.querySelector('.btn-primary') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('unlocks Offshore at level 10 for 5,000 coins after the player confirms', () => {
    player.update({ level: 10, silver: 6000 });
    card('Offshore').click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.rxf--region-lock .btn-primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(TestBed.inject(AquacultureStore).isOpen('offshore')).toBeFalse();
    (fixture.nativeElement.querySelector('app-confirm-modal .btn-danger') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(TestBed.inject(AquacultureStore).isOpen('offshore')).toBeTrue();
    expect(player.state().silver).toBe(1000);
    expect(fixture.nativeElement.querySelector('.rxf--notice').textContent).toContain('Offshore is open!');
    expect(card('Offshore').classList).not.toContain('rxf--world-card-locked');
  });

  it('takes nothing when the purchase is cancelled', () => {
    player.update({ level: 10, silver: 6000 });
    card('Offshore').click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.rxf--region-lock .btn-primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-confirm-modal .btn-light') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(TestBed.inject(AquacultureStore).isOpen('offshore')).toBeFalse();
    expect(player.state().silver).toBe(6000);
  });
});

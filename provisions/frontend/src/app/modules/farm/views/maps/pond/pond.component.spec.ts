import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { GAME_STATE_PROVIDERS, GameSessionService, PlayerStore } from '@state/index';
import { provideOpenField } from '@state/testing/game-mode.testing';
import { AquaSharedModule } from '../aqua-shared/aqua-shared.module';
import { PondComponent } from './pond.component';

describe('PondComponent', () => {
  let component: PondComponent;
  let fixture: ComponentFixture<PondComponent>;
  let router: jasmine.SpyObj<Router>;

  const el = (): HTMLElement => fixture.nativeElement;
  const button = (text: string): HTMLButtonElement =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes(text))!;

  beforeEach(async () => {
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    router.navigateByUrl.and.resolveTo(true);
    await TestBed.configureTestingModule({
      declarations: [PondComponent],
      imports: [AquaSharedModule],
      providers: [...GAME_STATE_PROVIDERS, provideOpenField(), { provide: Router, useValue: router }],
    }).compileComponents();
    TestBed.inject(PlayerStore).update({ silver: 1000 });
    fixture = TestBed.createComponent(PondComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the pond enclosures, two built and two for sale, and ends the loading screen', () => {
    const plots = el().querySelectorAll('app-aqua-plot');
    expect(plots.length).toBe(4);
    expect(el().querySelectorAll('.rxf--plot-locked').length).toBe(2);
    expect(TestBed.inject(GameSessionService).loaded()).toBeTrue();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('stocks an empty enclosure from the panel of the plot picked', () => {
    (el().querySelector('.rxf--plot') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el().querySelector('app-aqua-plot-panel')).not.toBeNull();
    button('Stock Tilapia').click();
    fixture.detectChanges();
    expect(TestBed.inject(PlayerStore).state().silver).toBe(960);
    expect(el().querySelector('.rxf--notice')?.textContent).toContain('Stocked Tilapia.');
    expect(el().querySelector('.rxf--plot-status')?.textContent).toContain('Growing 0%');
  });

  it('says so when the pond needs no aeration', () => {
    button('Aerate').click();
    fixture.detectChanges();
    expect(el().querySelector('.rxf--notice')?.textContent).toContain('Nothing needs doing.');
  });

  it('opens the catch dialog and goes back to the map', () => {
    button('Catch (0)').click();
    fixture.detectChanges();
    expect(el().querySelector('.rxf--aqua-catch')?.textContent).toContain('Nothing to sell yet.');
    component.closeCatch();
    button('Back to map').click();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/game/demo-farm/map');
  });
});

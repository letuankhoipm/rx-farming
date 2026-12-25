import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AQUA_CLOCK, AquacultureStore, GAME_STATE_PROVIDERS, PlayerStore } from '@state/index';
import { provideOpenField } from '@state/testing/game-mode.testing';
import { AquaSharedModule } from '../aqua-shared/aqua-shared.module';
import { OffshoreComponent } from './offshore.component';

describe('OffshoreComponent', () => {
  let fixture: ComponentFixture<OffshoreComponent>;
  let router: jasmine.SpyObj<Router>;
  let now: number;

  beforeEach(async () => {
    now = 1_700_000_000_000;
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    router.navigateByUrl.and.resolveTo(true);
    await TestBed.configureTestingModule({
      declarations: [OffshoreComponent],
      imports: [AquaSharedModule],
      providers: [...GAME_STATE_PROVIDERS, provideOpenField(), { provide: Router, useValue: router }, { provide: AQUA_CLOCK, useValue: () => now }],
    }).compileComponents();
  });

  it('sends the player back to the map while the region is locked', () => {
    fixture = TestBed.createComponent(OffshoreComponent);
    fixture.detectChanges();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/game/demo-farm/map');
  });

  it('announces a storm ahead, and offers early harvest and reinforcement', () => {
    TestBed.inject(PlayerStore).update({ level: 10, silver: 9000 });
    const store = TestBed.inject(AquacultureStore);
    store.unlock('offshore');
    store.stock('off-cage-1', 'cobia');
    now = store.state().storms['offshore'].nextAt - 5 * 60_000;
    store.tick();
    fixture = TestBed.createComponent(OffshoreComponent);
    fixture.detectChanges();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.rxf--storm-warning').textContent).toContain('Storm in 5:00!');
    (fixture.nativeElement.querySelector('.rxf--plot') as HTMLButtonElement).click();
    fixture.detectChanges();
    const panel: HTMLElement = fixture.nativeElement.querySelector('app-aqua-plot-panel');
    expect(panel.textContent).toContain('Reinforce (150)');
  });

  it('opens the Aqua Store on the Offshore goods from the header', () => {
    TestBed.inject(PlayerStore).update({ level: 10, silver: 9000 });
    TestBed.inject(AquacultureStore).unlock('offshore');
    fixture = TestBed.createComponent(OffshoreComponent);
    fixture.detectChanges();
    Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((b) => b.textContent?.includes('Aqua Store'))!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.rxf--astore [data-region="offshore"]')?.classList).toContain('active');
    const goods = Array.from(fixture.nativeElement.querySelectorAll('.rxf--astore [data-good]') as NodeListOf<HTMLElement>).map((node) => node.getAttribute('data-good'));
    expect(goods).toEqual(['seed:cobia', 'seed:pearl_oyster']);
    fixture.destroy();
  });
});

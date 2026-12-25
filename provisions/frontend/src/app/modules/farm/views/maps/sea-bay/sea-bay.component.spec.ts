import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { GAME_STATE_PROVIDERS } from '@state/index';
import { provideOpenField } from '@state/testing/game-mode.testing';
import { AquaSharedModule } from '../aqua-shared/aqua-shared.module';
import { SeaBayComponent } from './sea-bay.component';

describe('SeaBayComponent', () => {
  let fixture: ComponentFixture<SeaBayComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [SeaBayComponent],
      imports: [AquaSharedModule],
      providers: [...GAME_STATE_PROVIDERS, provideOpenField(), { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) }],
    }).compileComponents();
    fixture = TestBed.createComponent(SeaBayComponent);
    fixture.detectChanges();
  });

  it('floats cages, racks and seaweed lines on the sea, with the salinity and the sea state below', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-aqua-sea-scene')).not.toBeNull();
    expect(el.querySelectorAll('.rxf--plot-cage').length).toBe(2);
    expect(el.querySelectorAll('.rxf--plot-rack').length).toBe(2);
    expect(el.querySelectorAll('.rxf--plot-line').length).toBe(2);
    expect(el.querySelector('.rxf--aqua-chips')?.textContent).toMatch(/Salinity (good|off)/);
    expect(el.querySelector('.rxf--aqua-chips')?.textContent).toContain('Calm sea');
    expect(el.querySelector('.rxf--aqua-title')?.textContent).toContain('Sea bay');
  });
});

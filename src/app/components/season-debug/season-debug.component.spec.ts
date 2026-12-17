import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeasonDebugComponent } from './season-debug.component';

describe('SeasonDebugComponent', () => {
  let fixture: ComponentFixture<SeasonDebugComponent>;
  let component: SeasonDebugComponent;
  let asked: unknown[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SeasonDebugComponent] }).compileComponents();
    fixture = TestBed.createComponent(SeasonDebugComponent);
    component = fixture.componentInstance;
    component.season = 'winter';
    component.weather = 'snowy';
    asked = [];
    [component.skipDays, component.seasonChosen, component.weatherChosen].forEach((output) => output.subscribe((value: unknown) => asked.push(value)));
    fixture.detectChanges();
  });

  it('asks for days, a season or a weather with its buttons', () => {
    const click = (label: string) => [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!.click();
    ['+1 day', '+5 days', 'autumn', 'stormy'].forEach(click);
    expect(asked).toEqual([1, 5, 'autumn', 'stormy']);
  });

  it('steps on with N, M and B, around the end of the year', () => {
    const press = (init: KeyboardEventInit) => document.dispatchEvent(new KeyboardEvent('keydown', init));
    ['KeyN', 'KeyM', 'KeyB', 'KeyX'].forEach((code) => press({ code }));
    expect(asked).toEqual([1, 'spring', 'sunny']);
    press({ code: 'KeyN', ctrlKey: true });
    press({ code: 'KeyN', repeat: true });
    component.shortcutsEnabled = false;
    press({ code: 'KeyN' });
    expect(asked.length).toBe(3);
  });
});

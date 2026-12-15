import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Weather } from '@farming/index';
import { EnvControlComponent } from './env-control.component';

describe('EnvControlComponent', () => {
  let fixture: ComponentFixture<EnvControlComponent>;
  const DAY = { hour: 9, minute: 5, isNight: false };
  const NIGHT = { hour: 22, minute: 30, isNight: true };

  const render = (inputs: Partial<Pick<EnvControlComponent, 'date' | 'weather' | 'timeOfDay' | 'wateringCountdown' | 'wateringPaused'>> = {}): HTMLElement => {
    const all = { date: { day: 1, year: 1 }, weather: 'sunny', timeOfDay: DAY, wateringCountdown: 60, wateringInterval: 60, ...inputs };
    Object.entries(all).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
    return fixture.nativeElement;
  };
  const iconOf = (el: HTMLElement, group: string) => el.querySelector(`.env-control__${group} img`)!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [EnvControlComponent] }).compileComponents();
    fixture = TestBed.createComponent(EnvControlComponent);
  });

  it('shows the date: Arabic day, Roman year, plural from the second day on', () => {
    const label = (day: number, year: number) => render({ date: { day, year } }).querySelector('.env-control__date')!.textContent;
    expect(label(1, 1)).toBe('Day 1, I A.D');
    expect(label(2, 1)).toBe('Days 2, I A.D');
    expect(label(112, 4)).toBe('Days 112, IV A.D');
  });

  it('shows an icon and a label for every weather', () => {
    const labels: Record<Weather, string> = { sunny: 'Sunny', cloudy: 'Cloudy', rainy: 'Rainy', stormy: 'Stormy', snowy: 'Snowy' };
    (Object.keys(labels) as Weather[]).forEach((weather) => {
      const el = render({ weather });
      expect(el.querySelector('.env-control__weather')!.textContent).toContain(labels[weather]);
      expect(iconOf(el, 'weather').getAttribute('src')).toBe(`/assets/icons/env/${weather}.png`);
      expect(iconOf(el, 'weather').getAttribute('aria-label')).toBe(labels[weather]);
    });
  });

  it('shows the sun, the clock and the light panel by day', () => {
    const el = render();
    expect(iconOf(el, 'time').getAttribute('aria-label')).toBe('Day');
    expect(el.querySelector('.env-control__time')!.textContent).toContain('09:05');
    expect(el.classList).not.toContain('env-control--night');
  });

  it('shows the moon and the dark panel by night, and a clear sky without a sun', () => {
    const el = render({ timeOfDay: NIGHT });
    expect(iconOf(el, 'time').getAttribute('aria-label')).toBe('Night');
    expect(iconOf(el, 'weather').getAttribute('aria-label')).toBe('Clear');
    expect(el.classList).toContain('env-control--night');
  });

  it('shows the countdown as a number and as a bar', () => {
    const el = render({ wateringCountdown: 60 });
    const bar = el.querySelector('.env-control__bar-fill') as HTMLElement;
    expect(el.querySelector('[role=timer]')!.textContent).toBe('1:00');
    expect(bar.style.width).toBe('100%');
    render({ wateringCountdown: 15 });
    expect(el.querySelector('[role=timer]')!.textContent).toBe('0:15');
    expect(bar.style.width).toBe('25%');
  });

  it('warns during the last 10 seconds only', () => {
    expect(render({ wateringCountdown: 11 }).querySelector('.env-control__watering--urgent')).toBeNull();
    expect(render({ wateringCountdown: 10 }).querySelector('.env-control__watering--urgent')).not.toBeNull();
  });

  it('reads Paused and never blinks while the rain waters', () => {
    const el = render({ weather: 'rainy', wateringCountdown: 5, wateringPaused: true });
    expect(el.querySelector('[role=timer]')!.textContent).toBe('Paused');
    expect(el.querySelector('.env-control__watering--urgent')).toBeNull();
    expect(el.querySelector('.env-control__watering--paused')).not.toBeNull();
  });
});

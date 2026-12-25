import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeaWeatherView } from '@state/index';
import { SeaWeatherHudComponent } from './sea-weather-hud.component';

describe('SeaWeatherHudComponent', () => {
  let fixture: ComponentFixture<SeaWeatherHudComponent>;
  const el = (): HTMLElement => fixture.nativeElement;

  function show(weather: SeaWeatherView, now: number): void {
    fixture.componentRef.setInput('weather', weather);
    fixture.componentRef.setInput('now', now);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SeaWeatherHudComponent] }).compileComponents();
    fixture = TestBed.createComponent(SeaWeatherHudComponent);
  });

  it('shows the weather now with its icon, and the forecast with the time until it comes', () => {
    show({ now: 'clear', next: 'storm', changesAt: 200_000, forced: false }, 75_000);
    const icons = Array.from(el().querySelectorAll('img')).map((img) => img.getAttribute('src'));
    expect(icons).toEqual(['/assets/icons/env/sunny.png', '/assets/icons/env/stormy.png']);
    expect(el().querySelector('.rxf--seawx-now')!.textContent).toContain('Clear');
    expect(el().querySelector('.rxf--seawx-next')!.textContent).toContain('Storm');
    expect(el().querySelector('.rxf--seawx-time')!.textContent).toContain('in 2:05');
    expect(el().querySelector('.rxf--seawx-next-storm')).not.toBeNull();
  });

  it('names the light rain, and tells a held weather instead of a countdown', () => {
    show({ now: 'rain', next: 'clear', changesAt: 10_000, forced: true }, 0);
    expect(el().querySelector('.rxf--seawx-now')!.textContent).toContain('Light rain');
    expect(el().querySelector('.rxf--seawx-time')!.textContent).toContain('Held');
    expect(el().getAttribute('data-weather')).toBe('rain');
  });

  it('gives the whole of it as one name to screen readers', () => {
    show({ now: 'storm', next: 'rain', changesAt: 61_000, forced: false }, 0);
    expect(el().getAttribute('role')).toBe('group');
    expect(el().getAttribute('aria-label')).toBe('Sea weather: Storm. Next: Light rain in 1:01.');
  });

  it('never counts below zero', () => {
    show({ now: 'clear', next: 'rain', changesAt: 0, forced: false }, 9_000);
    expect(el().querySelector('.rxf--seawx-time')!.textContent).toContain('in 0:00');
  });
});

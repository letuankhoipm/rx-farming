import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeaWeather } from '@aquaculture/index';
import { EffectsQuality } from '@settings/index';
import { SeaWeatherMix } from '../weather/sea-weather-look';
import { SeaSurfaceComponent } from './sea-surface.component';

@Component({
  template: `
    <div style="position: relative; width: 600px; height: 400px">
      <app-sea-surface [mix]="mix" [weather]="weather()" [quality]="quality()" [paused]="paused()">
        <button type="button" class="cage" data-bob="cage" style="position: absolute; left: 200px; top: 100px; width: 120px; height: 60px">Tile</button>
        <div class="info" data-bob="float" style="position: absolute; left: 200px; top: 100px; width: 120px; height: 60px"></div>
      </app-sea-surface>
    </div>
  `,
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
class HostComponent {
  public mix = new SeaWeatherMix('clear');
  public readonly weather = signal<SeaWeather>('clear');
  public readonly quality = signal<EffectsQuality>('auto');
  public readonly paused = signal(false);
}

describe('SeaSurfaceComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let surface: SeaSurfaceComponent;

  const el = (): HTMLElement => fixture.nativeElement;
  const tick = (time: number, dtMs = 16) => (surface as unknown as { _tick(time: number, dtMs: number): void })._tick(time, dtMs);

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [HostComponent, SeaSurfaceComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    surface = fixture.debugElement.children[0].children[0].componentInstance as SeaSurfaceComponent;
  });

  afterEach(() => fixture.destroy());

  it('puts the content between the sea behind it and the rain in front of it', () => {
    const canvases = el().querySelectorAll('canvas');
    expect(canvases.length).toBe(2);
    expect(el().querySelector('.rxf--surface-back + .rxf--surface-sky + .rxf--surface-water .cage')).not.toBeNull();
    expect(getComputedStyle(el().querySelector('.rxf--surface-front')!).pointerEvents).toBe('none');
    expect(el().querySelector('.rxf--surface')!.getAttribute('data-weather')).toBe('clear');
  });

  it('sizes the scene to its box, the sky band included', () => {
    const size = surface.scene!.size;
    expect(size.width).toBe(200);
    expect(size.horizon).toBeGreaterThan(0);
  });

  it('lifts and tilts the cages with the waves, and only lifts their icons, by a few px', () => {
    tick(5000);
    const cage = el().querySelector<HTMLElement>('.cage')!;
    const info = el().querySelector<HTMLElement>('.info')!;
    expect(cage.style.transform).toMatch(/translate3d\(0px?, -?[\d.]+px, 0px?\) rotate\(-?[\d.]+deg\)/);
    expect(info.style.transform).toMatch(/^translate3d\(0px?, -?[\d.]+px, 0px?\)$/);
    const lift = Math.abs(Number(/, (-?[\d.]+)px/.exec(cage.style.transform)![1]));
    expect(lift).toBeLessThanOrEqual(5);
  });

  it('runs while the sea shows and waits while the Underwater View covers it', () => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    expect(surface.running).toBe(!reduced);
    fixture.componentInstance.paused.set(true);
    fixture.detectChanges();
    expect(surface.running).toBeFalse();
  });

  it('draws in bigger pixels when the setting asks for low quality', () => {
    fixture.componentInstance.quality.set('low');
    fixture.detectChanges();
    expect(surface.scene!.quality).toBe('low');
  });

  it('stops when the page goes', () => {
    fixture.destroy();
    expect(surface.running).toBeFalse();
  });
});

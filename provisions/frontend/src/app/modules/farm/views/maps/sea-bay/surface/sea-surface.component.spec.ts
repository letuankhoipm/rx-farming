import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeaWeather } from '@aquaculture/index';
import { InputModule } from '@core/input/input.module';
import { EffectsQuality } from '@settings/index';
import { SeaWorld } from '../camera/sea-world';
import { SeaWeatherMix } from '../weather/sea-weather-look';
import { SeaSurfaceComponent } from './sea-surface.component';

@Component({
  template: `
    <div style="position: relative; width: 600px; height: 400px">
      <app-sea-surface [mix]="mix" [world]="world" [weather]="weather()" [quality]="quality()" [paused]="paused()">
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
  /** A world twice the size of the view, open sea everywhere, opening on its middle. */
  public world: SeaWorld = {
    width: 1200,
    height: 800,
    grid: { left: 0, top: 0, width: 1200, height: 800 },
    focus: { x: 600, y: 400 },
    beachTiles: -1,
    toTile: () => ({ x: 99, y: 0 }),
  };
  public readonly weather = signal<SeaWeather>('clear');
  public readonly quality = signal<EffectsQuality>('auto');
  public readonly paused = signal(false);
}

describe('SeaSurfaceComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let surface: SeaSurfaceComponent;

  const el = (): HTMLElement => fixture.nativeElement;
  const tick = (time: number, dtMs = 16) => (surface as unknown as { _tick(time: number, dtMs: number): void })._tick(time, dtMs);
  const view = (): HTMLElement => el().querySelector('.rxf--surface')!;
  const stage = (): HTMLElement => el().querySelector('.rxf--surface-world')!;
  const pointer = (type: string, x: number, y: number, id = 1) => {
    const box = view().getBoundingClientRect();
    return new PointerEvent(type, { pointerId: id, clientX: box.left + x, clientY: box.top + y, bubbles: true, cancelable: true });
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [HostComponent, SeaSurfaceComponent], imports: [InputModule] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    surface = fixture.debugElement.children[0].children[0].componentInstance as SeaSurfaceComponent;
  });

  afterEach(() => fixture.destroy());

  it('puts the content between the sea behind it and the rain in front of it', () => {
    const canvases = el().querySelectorAll('canvas');
    expect(canvases.length).toBe(2);
    expect(el().querySelector('.rxf--surface-back + .rxf--surface-world .cage')).not.toBeNull();
    expect(el().querySelector('.rxf--surface-sky')).toBeNull();
    expect(getComputedStyle(el().querySelector('.rxf--surface-front')!).pointerEvents).toBe('none');
    expect(el().querySelector('.rxf--surface')!.getAttribute('data-weather')).toBe('clear');
  });

  it('sizes the scene to its box, all of it sea, and opens the camera on the focus of the world', () => {
    const size = surface.scene!.size;
    expect(size.width).toBe(200);
    expect(size.height).toBe(Math.ceil(400 / 3));
    // The world point (600, 400) sits in the middle of the 600 × 400 view at zoom 1.
    expect(surface.camera.state).toEqual({ x: -300, y: -200, zoom: 1 });
    expect(stage().style.transform).toBe('translate3d(-300px, -200px, 0px) scale(1)');
    expect(surface.scene!.camera).toEqual(surface.camera.state);
  });

  it('zooms the world round the pointer with the wheel, as the farm does', () => {
    const box = view().getBoundingClientRect();
    const under = surface.camera.toWorld(150, 100);
    view().dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: box.left + 150, clientY: box.top + 100, bubbles: true, cancelable: true }));
    expect(surface.camera.state.zoom).toBeCloseTo(1.1, 6);
    const still = surface.camera.toWorld(150, 100);
    expect(still.x).toBeCloseTo(under.x, 0);
    expect(still.y).toBeCloseTo(under.y, 0);
    expect(stage().style.transform).toContain('scale(1.1)');
  });

  it('pans the world with a drag, and the drag does not pick the tile it began on', () => {
    const cage = el().querySelector<HTMLElement>('.cage')!;
    let clicks = 0;
    cage.addEventListener('click', () => clicks++);
    const before = { ...surface.camera.state };
    cage.dispatchEvent(pointer('pointerdown', 300, 200));
    view().dispatchEvent(pointer('pointermove', 330, 220));
    view().dispatchEvent(pointer('pointermove', 360, 240));
    view().dispatchEvent(pointer('pointerup', 360, 240));
    cage.click();
    expect(surface.camera.state.x).toBe(before.x + 60);
    expect(surface.camera.state.y).toBe(before.y + 40);
    expect(clicks).toBe(0);
    // A tap that does not move still picks it.
    cage.dispatchEvent(pointer('pointerdown', 300, 200));
    view().dispatchEvent(pointer('pointerup', 300, 200));
    cage.click();
    expect(clicks).toBe(1);
  });

  it('moves the camera with the pan keys', () => {
    const before = surface.camera.state.x;
    surface.panView(-25, 0);
    expect(surface.camera.state.x).toBe(before - 25);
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

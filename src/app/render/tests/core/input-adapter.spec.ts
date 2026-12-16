import { Container } from 'pixi.js';
import { RenderConfig } from '@render/config/render.config';
import { Projection } from '@render/util/projection.func';
import { CameraController } from '@render/core/camera-controller';
import { FarmViewEvents } from '@render/core/farm-state';
import { InputAdapter } from '@render/core/input-adapter';

describe('InputAdapter', () => {
  const tile = RenderConfig.tileSize;
  const centre = (x: number, y: number) => ({ x: (x + 0.5) * tile, y: (y + 0.5) * tile });

  function setup() {
    const stage = new Container();
    const panBy = jasmine.createSpy('panBy');
    const camera = { state: { x: 0, y: 0, zoom: 1 }, screenToWorld: (x: number, y: number) => ({ x, y }), panBy, setZoom: () => undefined } as unknown as CameraController;
    const projection = { toWorld: (x: number, y: number) => ({ x, y }) } as unknown as Projection;
    const events: { name: keyof FarmViewEvents; payload: unknown }[] = [];
    const adapter = new InputAdapter(
      stage,
      document.createElement('canvas'),
      camera,
      RenderConfig,
      () => ({ width: 4, height: 3 }),
      () => projection,
      (name, payload) => events.push({ name, payload }),
    );
    adapter.attach({ x: 0, y: 0, width: 400, height: 400 } as never);
    const pointer = (type: string, at: { x: number; y: number }, button = 0) => stage.emit(type as never, { pointerId: 1, button, global: at } as never);
    const named = (name: keyof FarmViewEvents) => events.filter((e) => e.name === name).map((e) => e.payload);
    return { adapter, panBy, pointer, named };
  }

  it('reports panning from the first drag movement until the pointer is released', () => {
    const t = setup();
    t.pointer('pointerdown', centre(0, 0));
    expect(t.named('panning')).toEqual([]);
    t.pointer('pointermove', centre(2, 1));
    t.pointer('pointermove', centre(3, 1));
    expect(t.named('panning')).toEqual([true]);
    t.pointer('pointerup', centre(3, 1));
    expect(t.named('panning')).toEqual([true, false]);
  });

  it('stops reporting panning when the pointer is cancelled', () => {
    const t = setup();
    t.pointer('pointerdown', centre(0, 0));
    t.pointer('pointermove', centre(2, 1));
    t.pointer('pointercancel', centre(2, 1));
    expect(t.named('panning')).toEqual([true, false]);
  });

  it('stops reporting panning when the window loses focus, and after detach', () => {
    const t = setup();
    t.pointer('pointerdown', centre(0, 0));
    t.pointer('pointermove', centre(2, 1));
    window.dispatchEvent(new Event('blur'));
    expect(t.named('panning')).toEqual([true, false]);
  });

  it('does not report panning for a click or a select-mode drag', () => {
    const t = setup();
    t.pointer('pointerdown', centre(0, 0));
    t.pointer('pointerup', centre(0, 0));
    t.adapter.setSelectMode(true);
    t.pointer('pointerdown', centre(2, 2));
    t.pointer('pointermove', centre(0, 1));
    t.pointer('pointerup', centre(0, 1));
    expect(t.named('panning')).toEqual([]);
  });

  it('pans the camera on a drag and emits no selection while select mode is off', () => {
    const t = setup();
    t.pointer('pointerdown', centre(0, 0));
    t.pointer('pointermove', centre(2, 1));
    t.pointer('pointerup', centre(2, 1));

    expect(t.panBy).toHaveBeenCalled();
    expect(t.named('tileSelect')).toEqual([]);
  });

  it('selects the dragged rectangle of tiles in select mode, whatever the drag direction, without panning', () => {
    const t = setup();
    t.adapter.setSelectMode(true);
    t.pointer('pointerdown', centre(2, 2));
    t.pointer('pointermove', centre(1, 1));
    t.pointer('pointermove', centre(0, 1));
    t.pointer('pointerup', centre(0, 1));

    expect(t.panBy).not.toHaveBeenCalled();
    expect(t.named('tileSelecting')).toEqual([{ x0: 1, y0: 1, x1: 2, y1: 2 }, { x0: 0, y0: 1, x1: 2, y1: 2 }, null]);
    expect(t.named('tileSelect')).toEqual([{ x0: 0, y0: 1, x1: 2, y1: 2 }]);
    expect(t.named('tileClick')).toEqual([]);
  });

  it('still reports a plain click as tileClick in select mode', () => {
    const t = setup();
    t.adapter.setSelectMode(true);
    t.pointer('pointerdown', centre(1, 1));
    t.pointer('pointerup', centre(1, 1));

    expect(t.named('tileClick')).toEqual([{ x: 1, y: 1, button: 0 }]);
    expect(t.named('tileSelect')).toEqual([]);
  });

  it('keeps the last tile inside the grid when the drag leaves it', () => {
    const t = setup();
    t.adapter.setSelectMode(true);
    t.pointer('pointerdown', centre(0, 0));
    t.pointer('pointermove', centre(1, 1));
    t.pointer('pointermove', { x: 9999, y: 9999 });
    t.pointer('pointerup', { x: 9999, y: 9999 });

    expect(t.named('tileSelect')).toEqual([{ x0: 0, y0: 0, x1: 1, y1: 1 }]);
  });

  it('lets the right button pan even in select mode, and drops a selection when select mode turns off', () => {
    const t = setup();
    t.adapter.setSelectMode(true);
    t.pointer('pointerdown', centre(0, 0), 2);
    t.pointer('pointermove', centre(2, 2));
    t.pointer('pointerup', centre(2, 2), 2);
    expect(t.panBy).toHaveBeenCalled();
    expect(t.named('tileSelect')).toEqual([]);

    t.pointer('pointerdown', centre(0, 0));
    t.pointer('pointermove', centre(1, 1));
    t.adapter.setSelectMode(false);
    t.pointer('pointerup', centre(1, 1));
    expect(t.named('tileSelecting').pop()).toBeNull();
    expect(t.named('tileSelect')).toEqual([]);
  });
});

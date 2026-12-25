import { SEA_WAVE_SCALE } from './sea-weather-look';
import { BOB_PX, LOW_LAYERS, WAVE_LAYERS, WaveField, WaveGrid } from './sea-waves';

/** The biggest lift of a cage over a patch of sea, in css px. */
function biggestLift(field: WaveField): number {
  let most = 0;
  for (let x = 0; x < 600; x += 7) for (let y = 0; y < 400; y += 7) most = Math.max(most, Math.abs(field.bob(x, y).y));
  return most;
}

describe('WaveField', () => {
  it('lifts the cages 130% and 160% as high in light rain and storm as on a clear day', () => {
    const field = new WaveField();
    field.advance(0, SEA_WAVE_SCALE.clear, 0);
    const clear = biggestLift(field);
    field.advance(0, SEA_WAVE_SCALE.rain, 0);
    const rain = biggestLift(field);
    field.advance(0, SEA_WAVE_SCALE.storm, 0);
    const storm = biggestLift(field);
    expect(clear).toBeGreaterThan(BOB_PX * 0.5);
    expect(clear).toBeLessThanOrEqual(BOB_PX);
    expect(rain / clear).toBeCloseTo(1.3, 6);
    expect(storm / clear).toBeCloseTo(1.6, 6);
  });

  it('runs the waves 130% and 160% as fast', () => {
    const run = (scale: number) => {
      const field = new WaveField();
      const before = [...field.phases];
      field.advance(1, scale, 0);
      return field.phases[0] - before[0];
    };
    expect(run(1.3) / run(1)).toBeCloseTo(1.3, 6);
    expect(run(1.6) / run(1)).toBeCloseTo(1.6, 6);
  });

  it('keeps the waves where they were when the speed changes, so a change of weather never jumps', () => {
    const field = new WaveField();
    field.advance(0.5, 1, 0);
    const before = field.shape(120, 80);
    field.advance(0, 1.6, 0);
    expect(field.shape(120, 80)).toBeCloseTo(before, 9);
  });

  it('sums trains in several directions and speeds', () => {
    expect(new Set(WAVE_LAYERS.map((layer) => layer.angle)).size).toBe(WAVE_LAYERS.length);
    expect(new Set(WAVE_LAYERS.map((layer) => layer.speed)).size).toBe(WAVE_LAYERS.length);
    expect(WAVE_LAYERS.length).toBeGreaterThanOrEqual(3);
  });

  it('makes storm waves irregular: higher in some groups, lower in others', () => {
    const even = new WaveField();
    const rough = new WaveField();
    rough.advance(0, 1, 1);
    let differs = false;
    for (let x = 0; x < 600 && !differs; x += 13) differs = Math.abs(rough.shape(x, 50) - even.shape(x, 50)) > 0.05;
    expect(differs).toBeTrue();
  });

  it('tilts a cage gently, more in a storm', () => {
    const field = new WaveField();
    let calm = 0;
    let storm = 0;
    for (let x = 0; x < 600; x += 11) calm = Math.max(calm, Math.abs(field.bob(x, 90).tilt));
    field.advance(0, 1.6, 0);
    for (let x = 0; x < 600; x += 11) storm = Math.max(storm, Math.abs(field.bob(x, 90).tilt));
    expect(calm).toBeGreaterThan(0);
    expect(calm).toBeLessThan(3);
    expect(storm).toBeCloseTo(calm * 1.6, 6);
  });

  it('keeps fewer trains in low quality, going on from their phases', () => {
    const field = new WaveField();
    field.advance(1, 1, 0);
    const phase = field.phases[0];
    field.useLayers(LOW_LAYERS);
    expect(field.layers.length).toBe(LOW_LAYERS);
    expect(field.phases[0]).toBe(phase);
    field.useLayers(WAVE_LAYERS.length);
    expect(field.layers.length).toBe(WAVE_LAYERS.length);
  });
});

describe('WaveGrid', () => {
  it('gives every pixel of a row the height the field gives its centre', () => {
    const field = new WaveField();
    field.advance(2.3, 1.3, 0.6);
    const grid = new WaveGrid();
    const px = 3;
    grid.resize(50, px, field.layers.length);
    const row = new Float32Array(50);
    grid.row(field, 91.5, 1, row);
    for (let x = 0; x < 50; x += 7) expect(row[x]).toBeCloseTo(field.shape((x + 0.5) * px, 91.5), 4);
    grid.row(field, 91.5, 0.5, row);
    expect(row[7]).toBeCloseTo(field.shape(7.5 * px, 91.5) * 0.5, 4);
  });
});

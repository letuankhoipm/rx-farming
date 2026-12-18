import { Season } from '@farming/index';
import { ambienceMix } from './ambience-mix.func';
import { AmbienceConfig } from './ambience.config';

describe('ambienceMix', () => {
  const at = (season: Season, weather: Parameters<typeof ambienceMix>[2] = 'sunny', night = false) => ambienceMix(AmbienceConfig, { from: season, to: 'spring', t: 0 }, weather, night);
  const loudest = (mix: ReturnType<typeof at>) => Object.entries(mix).sort((a, b) => b[1] - a[1])[0][0];

  it('each season has its own voice: birds, cicadas, wind, and a silent winter but for the wind', () => {
    expect(loudest(at('spring'))).toBe('birds');
    expect(loudest(at('summer'))).toBe('cicadas');
    expect(loudest(at('autumn'))).toBe('wind');
    expect(at('winter')).toEqual(jasmine.objectContaining({ birds: 0, cicadas: 0 }));
  });

  it('rain only while it rains, light in spring and heavy in autumn; a storm blows the hardest', () => {
    expect(at('spring').rain).toBe(0);
    expect(at('spring', 'rainy').rain).toBeGreaterThan(0);
    expect(at('spring', 'rainy').rain).toBeLessThan(at('autumn', 'rainy').rain);
    expect(at('autumn', 'stormy').wind).toBeGreaterThan(at('autumn', 'rainy').wind);
  });

  it('a shower falls in drops here and there; a storm roars, its drops lost in the downpour', () => {
    const shower = at('autumn', 'rainy');
    const storm = at('autumn', 'stormy');
    expect(shower.rain).toBeGreaterThan(shower.downpour * 3);
    expect(storm.downpour).toBeGreaterThan(storm.rain);
    expect(storm.downpour).toBeGreaterThan(shower.downpour * 4);
    expect(at('autumn', 'snowy').downpour).toBe(0);
  });

  it('birds sleep at night', () => {
    expect(at('spring', 'sunny', true).birds).toBe(0);
  });

  it('mixes both seasons in a transition and never gets louder than 1', () => {
    const { seasons } = AmbienceConfig;
    const half = ambienceMix(AmbienceConfig, { from: 'spring', to: 'summer', t: 0.5 }, 'sunny', false);
    expect(half.birds).toBeCloseTo((seasons.spring.birds + seasons.summer.birds) / 2);
    const loud = { ...AmbienceConfig, seasons: { ...seasons, autumn: { birds: 1, cicadas: 1, wind: 1, rain: 1, downpour: 1 } } };
    expect(ambienceMix(loud, { from: 'autumn', to: 'winter', t: 0 }, 'stormy', false).wind).toBe(1);
  });
});

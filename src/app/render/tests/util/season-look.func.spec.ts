import { ambientKey, ambientVariants, isTouchDevice, mix, seasonKey } from '@render/util/season-look.func';

describe('season look helpers', () => {
  it('spring uses the plain key, other seasons add their name', () => {
    expect(seasonKey('grass_0', 'spring')).toBe('grass_0');
    expect(seasonKey('grass_0', 'winter')).toBe('grass_0_winter');
  });

  it('numbers of particles wrap around their variants', () => {
    expect(ambientVariants('leaf')).toBe(3);
    expect(ambientKey('leaf', 4)).toBe('fx_leaf_1');
  });

  it('mixes linearly', () => {
    expect(mix(2, 4, 0)).toBe(2);
    expect(mix(2, 4, 0.5)).toBe(3);
    expect(mix(2, 4, 1)).toBe(4);
  });

  it('saves only on devices used with a finger', () => {
    const match = spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList);
    expect(isTouchDevice()).toBeTrue();
    match.and.returnValue({ matches: false } as MediaQueryList);
    expect(isTouchDevice()).toBeFalse();
  });
});

import { hslToHex, lerpColor } from '@core/graphics/color.func';

describe('color', () => {
  it('converts primary hues', () => {
    expect(hslToHex(0, 1, 0.5)).toBe(0xff0000);
    expect(hslToHex(120, 1, 0.5)).toBe(0x00ff00);
    expect(hslToHex(240, 1, 0.5)).toBe(0x0000ff);
    expect(hslToHex(60, 1, 0.5)).toBe(0xffff00);
    expect(hslToHex(180, 1, 0.5)).toBe(0x00ffff);
    expect(hslToHex(300, 1, 0.5)).toBe(0xff00ff);
  });

  it('wraps hue and handles grey', () => {
    expect(hslToHex(360, 1, 0.5)).toBe(0xff0000);
    expect(hslToHex(-120, 1, 0.5)).toBe(0x0000ff);
    expect(hslToHex(10, 0, 0.5)).toBe(0x808080);
  });

  it('lerps per channel', () => {
    expect(lerpColor(0x000000, 0xffffff, 0)).toBe(0x000000);
    expect(lerpColor(0x000000, 0xffffff, 1)).toBe(0xffffff);
    expect(lerpColor(0xff0000, 0x0000ff, 0.5)).toBe(0x800080);
  });
});

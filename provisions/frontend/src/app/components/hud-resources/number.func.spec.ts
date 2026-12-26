import { formatNumber, formatShortNumber, percentOf } from './number.func';

const BROKEN = [NaN, Infinity, -Infinity, undefined, null] as unknown as number[];

describe('formatNumber', () => {
  it('separates thousands the Vietnamese way', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(999)).toBe('999');
    expect(formatNumber(1250)).toBe('1.250');
    expect(formatNumber(3_400_000)).toBe('3.400.000');
  });

  it('reads 0 for anything that is not a finite number', () => {
    BROKEN.forEach((value) => expect(formatNumber(value)).toBe('0'));
  });

  it('never reads -0', () => {
    expect(formatNumber(-0.4)).toBe('0');
  });
});

describe('formatShortNumber', () => {
  const expectAll = (cases: [number, string][]) => cases.forEach(([value, text]) => expect(formatShortNumber(value)).toBe(text));

  it('keeps numbers below 1,000 whole', () => {
    expectAll([[0, '0'], [7, '7'], [999, '999']]);
  });

  it('shortens thousands, millions, billions and trillions', () => {
    expectAll([[1000, '1K'], [1250, '1,25K'], [1_000_000, '1M'], [3_400_000, '3,4M'], [2_000_000_000, '2B'], [5_120_000_000_000, '5,12T']]);
  });

  it('cuts instead of rounding, so it never shows more than there is', () => {
    expectAll([[1999, '1,99K'], [999_999, '999,99K'], [999_999_999, '999,99M']]);
  });

  it('keeps very large numbers readable', () => {
    expect(formatShortNumber(Number.MAX_SAFE_INTEGER)).toBe('9.007,19T');
  });

  it('keeps the sign of a negative number', () => {
    expectAll([[-5, '-5'], [-1250, '-1,25K']]);
  });

  it('reads 0 for anything that is not a finite number', () => {
    BROKEN.forEach((value) => expect(formatShortNumber(value)).toBe('0'));
  });
});

describe('percentOf', () => {
  it('gives the share of the total', () => {
    expect(percentOf(0, 500)).toBe(0);
    expect(percentOf(125, 500)).toBe(25);
    expect(percentOf(500, 500)).toBe(100);
  });

  it('stays within 0 and 100', () => {
    expect(percentOf(620, 500)).toBe(100);
    expect(percentOf(-5, 500)).toBe(0);
  });

  it('is 0 without a positive total', () => {
    expect(percentOf(10, 0)).toBe(0);
    expect(percentOf(10, -5)).toBe(0);
  });

  it('is 0 for anything that is not a finite number', () => {
    BROKEN.forEach((value) => {
      expect(percentOf(value, 500)).toBe(0);
      expect(percentOf(10, value)).toBe(0);
    });
  });
});

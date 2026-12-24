import { toRoman } from './roman.func';

describe('toRoman', () => {
  it('writes whole numbers as Roman numerals', () => {
    const cases: [number, string][] = [[1, 'I'], [2, 'II'], [4, 'IV'], [9, 'IX'], [14, 'XIV'], [40, 'XL'], [90, 'XC'], [400, 'CD'], [1994, 'MCMXCIV'], [2026, 'MMXXVI']];
    cases.forEach(([value, roman]) => expect(toRoman(value)).toBe(roman));
  });
});

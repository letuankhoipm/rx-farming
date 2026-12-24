const LOCALE = 'vi-VN';
const FULL = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const SHORT = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });

const UNITS: readonly [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];

/** Whole number with separators: "1.250". Anything that is not a finite number reads "0". */
export function formatNumber(value: number): string {
  return FULL.format(toWhole(value));
}

/** Short form from 1,000 up: "999", "1,25K", "3,4M". Cuts instead of rounding, so it never shows more than there is. */
export function formatShortNumber(value: number): string {
  const whole = toWhole(value);
  const size = Math.abs(whole);
  const unit = UNITS.find(([amount]) => size >= amount);
  if (!unit) return FULL.format(whole);
  const [amount, suffix] = unit;
  return `${SHORT.format((Math.sign(whole) * Math.floor(size / (amount / 100))) / 100)}${suffix}`;
}

/** Share of `total` in percent, always within 0-100. Without a positive total it is 0. */
export function percentOf(value: number, total: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, (value / total) * 100));
}

// "+ 0" turns -0 into 0, which would otherwise read "-0".
function toWhole(value: number): number {
  return Number.isFinite(value) ? Math.trunc(value) + 0 : 0;
}

import { describe, expect, it } from 'vitest';
import { FixedWindowLimiter } from './rate-limiter.js';

describe('FixedWindowLimiter', () => {
  it('lets the limit through, refuses the next hit, and opens again in the next window', () => {
    let now = 0;
    const limiter = new FixedWindowLimiter(2, 1000, () => now);
    expect(limiter.hit('a')).toBe(true);
    expect(limiter.hit('a')).toBe(true);
    expect(limiter.hit('a')).toBe(false);
    expect(limiter.hit('b')).toBe(true);
    now = 1000;
    expect(limiter.hit('a')).toBe(true);
  });

  it('forgets finished windows once it keeps many keys', () => {
    let now = 0;
    const limiter = new FixedWindowLimiter(1, 10, () => now);
    for (let i = 0; i < 1000; i += 1) limiter.hit(`k${i}`);
    now = 10;
    limiter.hit('fresh');
    expect((limiter as unknown as { _windows: Map<string, unknown> })._windows.size).toBe(1);
  });
});

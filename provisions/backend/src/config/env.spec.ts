import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const valid = { DATABASE_URL: 'postgres://localhost/rxf', AUTH_SECRET: 's'.repeat(32), APP_ORIGIN: 'https://rx-farming.example' };

describe('loadEnv', () => {
  it('reads a valid environment and fills the defaults', () => {
    expect(loadEnv(valid)).toEqual({ ...valid, NODE_ENV: 'development', PORT: 3000 });
  });

  it('names every bad or missing variable in one error', () => {
    expect(() => loadEnv({ AUTH_SECRET: 'short', APP_ORIGIN: 'not a url' })).toThrowError(/DATABASE_URL[\s\S]*AUTH_SECRET[\s\S]*APP_ORIGIN/);
  });
});

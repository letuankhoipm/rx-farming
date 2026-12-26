import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const valid = { DATABASE_URL: 'postgres://localhost/rxf', AUTH_SECRET: 's'.repeat(32), APP_ORIGIN: 'https://rx-farming.example' };

describe('loadEnv', () => {
  it('reads a valid environment and fills the defaults', () => {
    expect(loadEnv(valid)).toEqual({ ...valid, NODE_ENV: 'development', PORT: 3000 });
  });

  it('runs without Google outside production', () => {
    expect(loadEnv({ ...valid, NODE_ENV: 'test' }).GOOGLE_CLIENT_ID).toBeUndefined();
  });

  it('reads the Google client when both variables are set', () => {
    const env = loadEnv({ ...valid, GOOGLE_CLIENT_ID: 'id.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'secret' });
    expect(env.GOOGLE_CLIENT_ID).toBe('id.apps.googleusercontent.com');
    expect(env.GOOGLE_CLIENT_SECRET).toBe('secret');
  });

  it('treats empty Google variables as unset', () => {
    expect(loadEnv({ ...valid, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' }).GOOGLE_CLIENT_ID).toBeUndefined();
  });

  it('refuses one Google variable without the other', () => {
    expect(() => loadEnv({ ...valid, GOOGLE_CLIENT_ID: 'id' })).toThrowError(/GOOGLE_CLIENT_SECRET/);
  });

  it('requires the Google client in production', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production' })).toThrowError(/GOOGLE_CLIENT_ID/);
  });

  it('names every bad or missing variable in one error', () => {
    expect(() => loadEnv({ AUTH_SECRET: 'short', APP_ORIGIN: 'not a url' })).toThrowError(/DATABASE_URL[\s\S]*AUTH_SECRET[\s\S]*APP_ORIGIN/);
  });
});

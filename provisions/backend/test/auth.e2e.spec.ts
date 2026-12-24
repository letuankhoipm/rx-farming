import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cookieOf, post, signUp, startTestApp, type TestApp } from './kit.js';

describe('accounts (/api/auth)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startTestApp();
  });
  afterAll(() => t.close());

  const session = (cookie: string) => t.fastify.inject({ method: 'GET', url: '/api/auth/get-session', headers: { cookie } });

  it('registers a player with a farmer name and signs them in with an httpOnly cookie', async () => {
    const response = await post(t.fastify, '/api/auth/sign-up/email', { email: 'ana@example.test', password: 'long enough', name: 'Ana' });
    expect(response.statusCode).toBe(200);
    const setCookie = String(response.headers['set-cookie']);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie.toLowerCase()).toContain('samesite=lax');
    const me = await session(cookieOf(response));
    expect(me.json()).toEqual(jasmineLike({ user: { name: 'Ana', email: 'ana@example.test' } }));
  });

  it('edge case 12: refuses a second account with the same email', async () => {
    await signUp(t.fastify, { email: 'twice@example.test' });
    const response = await post(t.fastify, '/api/auth/sign-up/email', { email: 'twice@example.test', password: 'another one', name: 'Copy' });
    expect(response.statusCode).toBeGreaterThanOrEqual(400);
    expect((response.json() as { code: string }).code).toContain('USER_ALREADY_EXISTS');
  });

  it('refuses a password shorter than 8 characters', async () => {
    const response = await post(t.fastify, '/api/auth/sign-up/email', { email: 'short@example.test', password: 'short', name: 'Short' });
    expect(response.statusCode).toBe(400);
    expect((response.json() as { code: string }).code).toBe('PASSWORD_TOO_SHORT');
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    await signUp(t.fastify, { email: 'known@example.test', password: 'the right one' });
    const wrongPassword = await post(t.fastify, '/api/auth/sign-in/email', { email: 'known@example.test', password: 'the wrong one' });
    const unknownEmail = await post(t.fastify, '/api/auth/sign-in/email', { email: 'nobody@example.test', password: 'the wrong one' });
    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownEmail.statusCode).toBe(401);
    expect(wrongPassword.json()).toEqual(unknownEmail.json());
  });

  it('signs in with the right password, and signing out ends the session', async () => {
    await signUp(t.fastify, { email: 'inout@example.test', password: 'the right one' });
    const signIn = await post(t.fastify, '/api/auth/sign-in/email', { email: 'inout@example.test', password: 'the right one' });
    expect(signIn.statusCode).toBe(200);
    const cookie = cookieOf(signIn);
    expect((await session(cookie)).json()).not.toBeNull();

    const signOut = await post(t.fastify, '/api/auth/sign-out', {}, { cookie });
    expect(signOut.statusCode).toBe(200);
    expect((await session(cookie)).json()).toBeNull();
  });

  it('refuses a sign-in sent from another site', async () => {
    await signUp(t.fastify, { email: 'csrf@example.test', password: 'the right one' });
    const response = await post(
      t.fastify,
      '/api/auth/sign-in/email',
      { email: 'csrf@example.test', password: 'the right one' },
      { origin: 'https://evil.example' },
    );
    expect(response.statusCode).toBe(403);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('has no session without a cookie', async () => {
    expect((await session('')).json()).toBeNull();
  });

  it('answers the health check while the database is up', async () => {
    const response = await t.fastify.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

});

describe('accounts with rate limits on', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startTestApp({ rateLimit: true });
  });
  afterAll(() => t.close());

  it('edge case 13: an 11th sign-in within a minute from one IP gets 429', async () => {
    const headers = { 'x-forwarded-for': '203.0.113.7' };
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      const response = await post(t.fastify, '/api/auth/sign-in/email', { email: 'nobody@example.test', password: 'whatever 1' }, headers);
      statuses.push(response.statusCode);
    }
    expect(statuses.slice(0, 10).every((status) => status === 401)).toBe(true);
    expect(statuses[10]).toBe(429);

    const otherIp = await post(t.fastify, '/api/auth/sign-in/email', { email: 'nobody@example.test', password: 'whatever 1' }, { 'x-forwarded-for': '203.0.113.8' });
    expect(otherIp.statusCode).toBe(401);
  });
});

/** `expect.objectContaining`, nested. */
function jasmineLike(value: Record<string, unknown>): unknown {
  return expect.objectContaining(
    Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [
        key,
        typeof inner === 'object' && inner !== null ? jasmineLike(inner as Record<string, unknown>) : inner,
      ]),
    ),
  );
}

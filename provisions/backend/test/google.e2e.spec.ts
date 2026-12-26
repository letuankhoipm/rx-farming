import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { account, user } from '../src/db/schema.js';
import { FakeGoogle, googleCallback, locationOf, signInWithGoogle, startGoogleLink, startGoogleSignIn } from './google-kit.js';
import { cookieOf, post, signUp, startTestApp, type TestApp } from './kit.js';

interface SessionBody {
  user: { id: string; name: string; email: string; image: string | null; emailVerified: boolean };
}

describe('Sign in with Google (RXF-020)', () => {
  let t: TestApp;
  let google: FakeGoogle;

  beforeAll(async () => {
    google = await FakeGoogle.create();
    google.install();
    t = await startTestApp({ google: google.options });
  });
  afterAll(async () => {
    google.uninstall();
    await t.close();
  });
  afterEach(() => google.answerWith(''));

  const session = async (cookie: string) =>
    (await t.fastify.inject({ method: 'GET', url: '/api/auth/get-session', headers: { cookie } })).json() as SessionBody | null;
  const googleAccounts = (userId: string) =>
    t.db.select().from(account).where(and(eq(account.userId, userId), eq(account.providerId, 'google')));
  const userByEmail = async (email: string) => (await t.db.select().from(user).where(eq(user.email, email)))[0];

  it('offers Google on the login screen', async () => {
    const response = await t.fastify.inject({ method: 'GET', url: '/api/auth-options' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ google: true });
  });

  it('asks Google only for openid, email and profile, online, with PKCE and the account chooser', async () => {
    const { url, state, cookie } = await startGoogleSignIn(t.fastify);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('scope')?.split(' ').sort()).toEqual(['email', 'openid', 'profile']);
    expect(url.searchParams.get('access_type')).toBe('online');
    expect(url.searchParams.get('prompt')).toBe('select_account');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBeTruthy();
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:4200/api/auth/callback/google');
    expect(state.length).toBeGreaterThanOrEqual(32);
    expect(cookie).toContain('state=');
  });

  it('creates a player on the first Google sign-in and signs them in with the httpOnly session cookie', async () => {
    const response = await signInWithGoogle(t.fastify, google, {
      sub: 'g-new-1',
      email: 'New.Farmer@Gmail.example',
      name: 'New Farmer',
      picture: 'https://lh3.googleusercontent.example/photo.png',
    });
    expect(response.statusCode).toBe(302);
    expect(locationOf(response)).toBe('/game/my-land');
    const setCookie = String(response.headers['set-cookie']);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie.toLowerCase()).toContain('samesite=lax');

    const me = await session(cookieOf(response));
    expect(me?.user).toEqual(
      expect.objectContaining({
        name: 'New Farmer',
        email: 'new.farmer@gmail.example',
        image: 'https://lh3.googleusercontent.example/photo.png',
        emailVerified: true,
      }),
    );
    const [linked] = await googleAccounts(me!.user.id);
    expect(linked?.accountId).toBe('g-new-1');
    // The code exchange sent the PKCE verifier.
    expect(google.tokenRequests.at(-1)?.get('code_verifier')).toBeTruthy();
  });

  it('keeps Google tokens encrypted in the database', async () => {
    const response = await signInWithGoogle(t.fastify, google, { sub: 'g-tokens', email: 'tokens@gmail.example', name: 'Tokens' });
    const me = await session(cookieOf(response));
    const [linked] = await googleAccounts(me!.user.id);
    expect(linked?.accessToken).toBeTruthy();
    expect(linked?.accessToken).not.toBe('google-access-token');
    expect(linked?.refreshToken ?? null).toBeNull();
  });

  it('recognises a returning player by the Google account id, even after the Google email changed', async () => {
    const first = await signInWithGoogle(t.fastify, google, { sub: 'g-return', email: 'old@gmail.example', name: 'Returner' });
    const firstId = (await session(cookieOf(first)))!.user.id;
    const again = await signInWithGoogle(t.fastify, google, { sub: 'g-return', email: 'renamed@gmail.example', name: 'Returner' });
    expect((await session(cookieOf(again)))!.user.id).toBe(firstId);
  });

  it('edge case 11: a returning player whose Google name changed keeps their farmer name', async () => {
    await signInWithGoogle(t.fastify, google, { sub: 'g-name', email: 'name@gmail.example', name: 'Original Name' });
    const again = await signInWithGoogle(t.fastify, google, { sub: 'g-name', email: 'name@gmail.example', name: 'Changed On Google' });
    expect((await session(cookieOf(again)))!.user.name).toBe('Original Name');
  });

  it('edge case 12: a Google name longer than 24 characters is cut to 24', async () => {
    const response = await signInWithGoogle(t.fastify, google, {
      sub: 'g-long',
      email: 'long@gmail.example',
      name: 'Bartholomew Montgomery-Fitzwilliam',
    });
    expect((await session(cookieOf(response)))!.user.name).toBe('Bartholomew Montgomery-F');
  });

  it('names the player after their email when Google gives no name', async () => {
    const response = await signInWithGoogle(t.fastify, google, { sub: 'g-noname', email: 'quiet.one@gmail.example' });
    expect((await session(cookieOf(response)))!.user.name).toBe('quiet.one');
  });

  it('edge case 2: never joins an email and password account automatically', async () => {
    const owner = await signUp(t.fastify, { email: 'taken@gmail.example', password: 'owner password' });
    const response = await signInWithGoogle(t.fastify, google, { sub: 'g-taken', email: 'taken@gmail.example', name: 'Squatted?' });
    expect(response.statusCode).toBe(302);
    expect(locationOf(response)).toBe('/auth/login?error=account_not_linked');
    expect(cookieOf(response)).not.toContain('session_token');
    expect(await googleAccounts(owner.id)).toHaveLength(0);
    // The password still opens the account, and nothing else does.
    const signIn = await post(t.fastify, '/api/auth/sign-in/email', { email: 'taken@gmail.example', password: 'owner password' });
    expect(signIn.statusCode).toBe(200);
  });

  it('joins an account whose email is verified when Google says the email is verified', async () => {
    const owner = await signUp(t.fastify, { email: 'verified@gmail.example', password: 'owner password' });
    await t.db.update(user).set({ emailVerified: true }).where(eq(user.id, owner.id));
    const response = await signInWithGoogle(t.fastify, google, { sub: 'g-verified', email: 'verified@gmail.example', name: 'Verified' });
    expect(locationOf(response)).toBe('/game/my-land');
    expect((await session(cookieOf(response)))!.user.id).toBe(owner.id);
    expect(await googleAccounts(owner.id)).toHaveLength(1);
  });

  it('edge case 3: does not join when Google says the email is not verified', async () => {
    const owner = await signUp(t.fastify, { email: 'unverified-google@gmail.example', password: 'owner password' });
    await t.db.update(user).set({ emailVerified: true }).where(eq(user.id, owner.id));
    const response = await signInWithGoogle(t.fastify, google, {
      sub: 'g-unverified',
      email: 'unverified-google@gmail.example',
      email_verified: false,
    });
    expect(locationOf(response)).toBe('/auth/login?error=account_not_linked');
    expect(await googleAccounts(owner.id)).toHaveLength(0);
  });

  it('edge case 1: a cancelled Google screen leads back to the login screen and creates nothing', async () => {
    const start = await startGoogleSignIn(t.fastify);
    const response = await googleCallback(t.fastify, { error: 'access_denied', state: start.state }, start.cookie);
    expect(response.statusCode).toBe(302);
    expect(locationOf(response)).toMatch(/^\/auth\/login\?error=access_denied/);
    expect(cookieOf(response)).not.toContain('session_token');
  });

  it('edge case 6: a callback without state, or without this browser\'s state cookie, is refused', async () => {
    const noState = await googleCallback(t.fastify, { code: 'google-code' }, '');
    expect(locationOf(noState)).toBe('/auth/login?error=state_not_found');

    const start = await startGoogleSignIn(t.fastify);
    google.answerWith(await google.idToken({ sub: 'g-csrf', email: 'csrf@gmail.example' }));
    const otherBrowser = await googleCallback(t.fastify, { code: 'google-code', state: start.state }, '');
    expect(locationOf(otherBrowser)).toBe('/auth/login?error=state_mismatch');
    expect(cookieOf(otherBrowser)).not.toContain('session_token');
    expect(await userByEmail('csrf@gmail.example')).toBeUndefined();
  });

  describe('edge case 7: an ID token that fails verification creates nothing', () => {
    const cases: [string, Parameters<FakeGoogle['idToken']>[1] | (() => Parameters<FakeGoogle['idToken']>[1])][] = [
      ['signed by another key', () => ({ key: google.otherKey })],
      ['for another client', { audience: 'someone-else.apps.googleusercontent.com' }],
      ['from another issuer', { issuer: 'https://evil.example' }],
      ['expired', { expiresIn: -60 }],
    ];
    for (const [label, sign] of cases) {
      it(label, async () => {
        const email = `forged-${label.replace(/\W+/g, '-')}@gmail.example`;
        const response = await signInWithGoogle(t.fastify, google, { sub: `g-${label}`, email }, typeof sign === 'function' ? sign() : sign);
        expect(locationOf(response)).toBe('/auth/login?error=unable_to_get_user_info');
        expect(cookieOf(response)).not.toContain('session_token');
        expect(await userByEmail(email)).toBeUndefined();
      });
    }
  });

  it('links Google by hand for a signed-in email player; both ways then open the same farm', async () => {
    const player = await signUp(t.fastify, { email: 'linker@gmail.example', password: 'linker password' });
    const start = await startGoogleLink(t.fastify, player.cookie);
    google.answerWith(await google.idToken({ sub: 'g-linker', email: 'linker@gmail.example', name: 'Linker' }));
    const linked = await googleCallback(t.fastify, { code: 'google-code', state: start.state }, start.cookie);
    expect(locationOf(linked)).toBe('/game/my-land?link=google');

    const accounts = await t.fastify.inject({ method: 'GET', url: '/api/auth/list-accounts', headers: { cookie: player.cookie } });
    expect((accounts.json() as { providerId: string }[]).map((item) => item.providerId).sort()).toEqual(['credential', 'google']);

    const viaGoogle = await signInWithGoogle(t.fastify, google, { sub: 'g-linker', email: 'linker@gmail.example' });
    expect((await session(cookieOf(viaGoogle)))!.user.id).toBe(player.id);
  });

  it('edge case 5: refuses to link a Google account with another email', async () => {
    const player = await signUp(t.fastify, { email: 'mine@gmail.example' });
    const start = await startGoogleLink(t.fastify, player.cookie);
    google.answerWith(await google.idToken({ sub: 'g-other-email', email: 'not-mine@gmail.example' }));
    const response = await googleCallback(t.fastify, { code: 'google-code', state: start.state }, start.cookie);
    expect(locationOf(response)).toMatch(/^\/game\/my-land\?link=google&error=email_does_not_match/);
    expect(await googleAccounts(player.id)).toHaveLength(0);
  });

  it('edge case 4: refuses to link a Google account that belongs to another player', async () => {
    await signInWithGoogle(t.fastify, google, { sub: 'g-owned', email: 'owned@gmail.example', name: 'First Owner' });
    const player = await signUp(t.fastify, { email: 'second@gmail.example' });
    // The second player's own email, but a Google id that is already someone's.
    const start = await startGoogleLink(t.fastify, player.cookie);
    google.answerWith(await google.idToken({ sub: 'g-owned', email: 'second@gmail.example' }));
    const response = await googleCallback(t.fastify, { code: 'google-code', state: start.state }, start.cookie);
    expect(locationOf(response)).toMatch(/^\/game\/my-land\?link=google&error=account_already_linked_to_different_user/);
    expect(await googleAccounts(player.id)).toHaveLength(0);
  });

  it('allows one player per Google account in the database', async () => {
    const a = await signUp(t.fastify, { email: 'dup-a@example.test' });
    const b = await signUp(t.fastify, { email: 'dup-b@example.test' });
    const row = (userId: string) => ({ id: `acc-${userId}`, accountId: 'g-dup', providerId: 'google', userId });
    await t.db.insert(account).values(row(a.id));
    await expect(t.db.insert(account).values(row(b.id))).rejects.toThrow();
  });

  it('edge case 13: an email sign-in on an account made with Google fails like a wrong password', async () => {
    await signInWithGoogle(t.fastify, google, { sub: 'g-nopass', email: 'nopass@gmail.example', name: 'No Pass' });
    const response = await post(t.fastify, '/api/auth/sign-in/email', { email: 'nopass@gmail.example', password: 'guessing 123' });
    const unknown = await post(t.fastify, '/api/auth/sign-in/email', { email: 'nobody-at-all@gmail.example', password: 'guessing 123' });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual(unknown.json());
  });

  it('signing out ends a Google session', async () => {
    const response = await signInWithGoogle(t.fastify, google, { sub: 'g-out', email: 'out@gmail.example' });
    const cookie = cookieOf(response);
    expect(await session(cookie)).not.toBeNull();
    expect((await post(t.fastify, '/api/auth/sign-out', {}, { cookie })).statusCode).toBe(200);
    expect(await session(cookie)).toBeNull();
  });

  it('refuses a Google sign-in started from another site', async () => {
    const response = await post(
      t.fastify,
      '/api/auth/sign-in/social',
      { provider: 'google', callbackURL: '/game/my-land', disableRedirect: true },
      { origin: 'https://evil.example' },
    );
    expect(response.statusCode).toBe(403);
  });

  it('refuses a return address on another site', async () => {
    const response = await post(t.fastify, '/api/auth/sign-in/social', {
      provider: 'google',
      callbackURL: 'https://evil.example/steal',
      disableRedirect: true,
    });
    expect(response.statusCode).toBe(403);
  });
});

describe('without Google set up (RXF-020)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startTestApp();
  });
  afterAll(() => t.close());

  it('edge case 8: hides the button and refuses a Google sign-in', async () => {
    expect((await t.fastify.inject({ method: 'GET', url: '/api/auth-options' })).json()).toEqual({ google: false });
    const response = await post(t.fastify, '/api/auth/sign-in/social', { provider: 'google', callbackURL: '/game/my-land', disableRedirect: true });
    expect(response.statusCode).toBeGreaterThanOrEqual(400);
    expect(response.statusCode).toBeLessThan(500);
  });
});

describe('Google sign-in with rate limits on (RXF-020)', () => {
  let t: TestApp;
  let google: FakeGoogle;

  beforeAll(async () => {
    google = await FakeGoogle.create();
    t = await startTestApp({ rateLimit: true, google: google.options });
  });
  afterAll(() => t.close());

  it('edge case 10: an 11th Google sign-in within a minute from one IP gets 429', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      const response = await post(
        t.fastify,
        '/api/auth/sign-in/social',
        { provider: 'google', callbackURL: '/game/my-land', disableRedirect: true },
        { 'x-forwarded-for': '203.0.113.20' },
      );
      statuses.push(response.statusCode);
    }
    expect(statuses.slice(0, 10).every((status) => status === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

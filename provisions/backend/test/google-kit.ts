import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from 'jose';
import { vi } from 'vitest';
import type { GoogleOptions } from '../src/auth/google.js';
import { cookieOf, ORIGIN, post } from './kit.js';

export const GOOGLE_CLIENT_ID = 'rxf-test.apps.googleusercontent.com';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
/** The time the fake Google signs its tokens at, and the server checks their expiry against. */
const GOOGLE_NOW = new Date('2026-06-01T12:00:00Z');

export interface IdTokenClaims {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

export interface SignOptions {
  key?: CryptoKey;
  issuer?: string;
  audience?: string;
  /** Seconds after `GOOGLE_NOW`; negative for a token that already expired. */
  expiresIn?: number;
}

/**
 * Plays Google without the network: an RSA key whose public half is the JWKS the server checks against, and a fake
 * token endpoint that answers the next code exchange with the ID token given to `answerWith`.
 */
export class FakeGoogle {
  /** The bodies the server sent to the token endpoint. */
  public readonly tokenRequests: URLSearchParams[] = [];
  private _nextIdToken: string | null = null;
  private _fetchSpy: ReturnType<typeof vi.spyOn> | null = null;

  private constructor(
    private readonly _key: CryptoKey,
    /** A key that is not Google's, for forged tokens. */
    public readonly otherKey: CryptoKey,
    private readonly _keys: JWTVerifyGetKey,
  ) {}

  public static async create(): Promise<FakeGoogle> {
    const pair = await generateKeyPair('RS256');
    const other = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };
    return new FakeGoogle(pair.privateKey, other.privateKey, createLocalJWKSet({ keys: [jwk] }));
  }

  public get options(): GoogleOptions {
    return { clientId: GOOGLE_CLIENT_ID, clientSecret: 'test-client-secret', keys: this._keys, now: () => GOOGLE_NOW };
  }

  public async idToken(claims: IdTokenClaims, options: SignOptions = {}): Promise<string> {
    const now = Math.floor(GOOGLE_NOW.getTime() / 1000);
    return new SignJWT({ email_verified: true, ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(options.issuer ?? 'https://accounts.google.com')
      .setAudience(options.audience ?? GOOGLE_CLIENT_ID)
      .setIssuedAt(now)
      .setExpirationTime(now + (options.expiresIn ?? 3600))
      .sign(options.key ?? this._key);
  }

  public answerWith(idToken: string): void {
    this._nextIdToken = idToken;
  }

  /** Answers Google's token endpoint; every other request goes to the real `fetch`. */
  public install(): void {
    const realFetch = globalThis.fetch.bind(globalThis);
    this._fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (!url.startsWith(TOKEN_ENDPOINT)) return realFetch(input, init);
      this.tokenRequests.push(new URLSearchParams(typeof init?.body === 'string' ? init.body : String(init?.body ?? '')));
      if (!this._nextIdToken) return Response.json({ error: 'invalid_grant' }, { status: 400 });
      return Response.json({
        access_token: 'google-access-token',
        id_token: this._nextIdToken,
        expires_in: 3599,
        token_type: 'Bearer',
        scope: 'openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile',
      });
    });
  }

  public uninstall(): void {
    this._fetchSpy?.mockRestore();
  }
}

export interface Started {
  /** Google's consent screen address the server built. */
  url: URL;
  state: string;
  /** The state cookie, plus the session cookie when linking. */
  cookie: string;
}

/** `POST /sign-in/social` as the login screen sends it. */
export async function startGoogleSignIn(fastify: FastifyInstance, callbackURL = '/game/my-land'): Promise<Started> {
  const response = await post(fastify, '/api/auth/sign-in/social', {
    provider: 'google',
    callbackURL,
    errorCallbackURL: '/auth/login',
    disableRedirect: true,
  });
  return started(response, '');
}

/** `POST /link-social` from the settings tab of a signed-in player. */
export async function startGoogleLink(fastify: FastifyInstance, sessionCookie: string): Promise<Started> {
  const response = await post(
    fastify,
    '/api/auth/link-social',
    { provider: 'google', callbackURL: '/game/my-land?link=google', errorCallbackURL: '/game/my-land?link=google', disableRedirect: true },
    { cookie: sessionCookie },
  );
  return started(response, sessionCookie);
}

function started(response: LightMyRequestResponse, sessionCookie: string): Started {
  if (response.statusCode !== 200) throw new Error(`Google start failed: ${response.statusCode} ${response.body}`);
  const url = new URL((response.json() as { url: string }).url);
  const state = url.searchParams.get('state') ?? '';
  return { url, state, cookie: [sessionCookie, cookieOf(response)].filter(Boolean).join('; ') };
}

/** Google sending the browser back to the callback. */
export function googleCallback(fastify: FastifyInstance, query: Record<string, string>, cookie: string) {
  return fastify.inject({ method: 'GET', url: `/api/auth/callback/google?${new URLSearchParams(query)}`, headers: { cookie } });
}

/** Where a redirect goes, relative to the game's origin. */
export function locationOf(response: LightMyRequestResponse): string {
  const location = String(response.headers['location'] ?? '');
  return location.startsWith(ORIGIN) ? location.slice(ORIGIN.length) : location;
}

/** A full sign-in with Google for these claims; the callback's answer. */
export async function signInWithGoogle(fastify: FastifyInstance, google: FakeGoogle, claims: IdTokenClaims, sign: SignOptions = {}) {
  const start = await startGoogleSignIn(fastify);
  google.answerWith(await google.idToken(claims, sign));
  return googleCallback(fastify, { code: 'google-code', state: start.state }, start.cookie);
}

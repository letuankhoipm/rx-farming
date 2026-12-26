import { MAX_FARMER_NAME } from '@rxf/contracts';
import type { GoogleOptions as BetterAuthGoogleOptions, GoogleProfile } from 'better-auth/social-providers';
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';

/** Google's published keys for its ID tokens. */
const GOOGLE_JWKS_URL = new URL('https://www.googleapis.com/oauth2/v3/certs');
export const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export interface GoogleOptions {
  clientId: string;
  clientSecret: string;
  /** The keys ID tokens are checked against; Google's JWKS unless a test gives its own. */
  keys?: JWTVerifyGetKey;
  /** The time an ID token's expiry is checked against; the real time unless a test gives its own. */
  now?: () => Date;
}

/** The claims of a verified Google ID token that the game reads. */
export interface GoogleClaims extends JWTPayload {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

/**
 * Checks a Google ID token on the server: signature against Google's keys, issuer, audience (our client id) and expiry.
 * `null` when any check fails. Better Auth only decodes the token it gets from Google's token endpoint; this check
 * makes a forged or replayed token fail even if that exchange were ever tampered with (RXF-020 §3).
 */
export async function verifyGoogleIdToken(token: string, keys: JWTVerifyGetKey, clientId: string, now: Date = new Date()): Promise<GoogleClaims | null> {
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: GOOGLE_ISSUERS, audience: clientId, algorithms: ['RS256'], currentDate: now });
    return typeof payload.sub === 'string' && payload.sub !== '' ? (payload as GoogleClaims) : null;
  } catch {
    return null;
  }
}

/** Google's name cut to the farmer-name limit, or the email before `@` when Google gives none. */
export function farmerNameOf(claims: Pick<GoogleClaims, 'name' | 'email'>): string {
  const name = claims.name?.trim() || claims.email?.split('@')[0]?.trim() || 'Farmer';
  return Array.from(name).slice(0, MAX_FARMER_NAME).join('');
}

/**
 * Better Auth's Google provider, limited to `openid email profile` with online access (no refresh token), always
 * showing the account chooser. The user comes from the verified ID token; name and photo are only read on the first
 * sign-in, because `overrideUserInfoOnSignIn` stays off.
 */
export function googleProvider(options: GoogleOptions): BetterAuthGoogleOptions {
  const keys = options.keys ?? createRemoteJWKSet(GOOGLE_JWKS_URL);
  return {
    clientId: options.clientId,
    clientSecret: options.clientSecret,
    prompt: 'select_account',
    accessType: 'online',
    getUserInfo: async (tokens) => {
      if (!tokens.idToken) return null;
      const claims = await verifyGoogleIdToken(tokens.idToken, keys, options.clientId, options.now?.());
      if (!claims?.email) return null;
      return {
        user: {
          name: farmerNameOf(claims),
          email: claims.email.toLowerCase(),
          image: claims.picture,
          emailVerified: claims.email_verified === true,
        },
        // Better Auth takes the account id from `sub` of the profile.
        data: claims as unknown as GoogleProfile,
      };
    },
  };
}

import { inject, Injectable } from '@angular/core';
import type { AuthOptionsResponse, SessionUser } from '@rxf/contracts';
import { ApiClient, ApiResponse, errorCodeOf } from './api-client';

/** Where a player with neither a session nor the guest choice is sent. */
export const LOGIN_URL = '/auth/login';

interface UserBody {
  user: { id: string; name: string; email: string };
}

/** Where Better Auth sends the browser to finish a Google sign-in or link (RXF-020). */
interface RedirectBody {
  url: string;
}

/** Where the browser goes after Google: `returnTo` on success, `errorTo` with `?error=<code>` on failure. */
export interface GoogleTargets {
  returnTo: string;
  errorTo: string;
}

/** The calls to Better Auth under `/api/auth`. */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly _api = inject(ApiClient);

  /** The signed-in player, `null` without a session. */
  public async getSession(): Promise<ApiResponse<SessionUser | null>> {
    const response = await this._api.request<UserBody | null>('GET', '/auth/get-session');
    return response.kind === 'ok' ? { ...response, body: response.body ? userOf(response.body) : null } : response;
  }

  public async signIn(email: string, password: string): Promise<ApiResponse<SessionUser>> {
    return withUser(await this._api.request<UserBody>('POST', '/auth/sign-in/email', { body: { email, password } }));
  }

  /** Registers and signs in at once. `name` is the farmer name. */
  public async signUp(name: string, email: string, password: string): Promise<ApiResponse<SessionUser>> {
    return withUser(await this._api.request<UserBody>('POST', '/auth/sign-up/email', { body: { name, email, password } }));
  }

  /** Which sign-in buttons the server offers besides email and password. */
  public getAuthOptions(): Promise<ApiResponse<AuthOptionsResponse>> {
    return this._api.request<AuthOptionsResponse>('GET', '/auth-options');
  }

  /** Starts "Sign in with Google": the server keeps the state and PKCE verifier and answers Google's address. */
  public startGoogleSignIn(targets: GoogleTargets): Promise<ApiResponse<RedirectBody>> {
    return this._api.request<RedirectBody>('POST', '/auth/sign-in/social', { body: googleBody(targets) });
  }

  /** Starts linking Google to the signed-in player; Google's email must be theirs. */
  public startGoogleLink(targets: GoogleTargets): Promise<ApiResponse<RedirectBody>> {
    return this._api.request<RedirectBody>('POST', '/auth/link-social', { body: googleBody(targets) });
  }

  /** The providers of the signed-in player's accounts (`credential` for the password, `google`). */
  public async listProviders(): Promise<ApiResponse<string[]>> {
    const response = await this._api.request<{ providerId: string }[]>('GET', '/auth/list-accounts');
    return response.kind === 'ok' ? { ...response, body: response.body.map((item) => item.providerId) } : response;
  }

  public signOut(): Promise<ApiResponse<unknown>> {
    // Fastify refuses an empty body sent as JSON, so the body is an empty object.
    return this._api.request('POST', '/auth/sign-out', { body: {} });
  }
}

function googleBody(targets: GoogleTargets) {
  return { provider: 'google', callbackURL: targets.returnTo, errorCallbackURL: targets.errorTo, disableRedirect: true };
}

function userOf(body: UserBody): SessionUser {
  return { id: body.user.id, name: body.user.name, email: body.user.email };
}

function withUser(response: ApiResponse<UserBody>): ApiResponse<SessionUser> {
  return response.kind === 'ok' ? { ...response, body: userOf(response.body) } : response;
}

/** What the login screen says when signing in or registering failed. Never says whether an email exists on sign-in. */
export function authErrorMessage(response: ApiResponse<unknown>, action: 'signIn' | 'signUp'): string {
  if (response.kind === 'network') return 'Cannot reach the farm right now. Check your connection, or play as a guest.';
  if (response.kind === 'ok') return '';
  if (response.status === 429) return 'Too many tries. Wait a minute and try again.';
  const code = errorCodeOf(response.body) ?? '';
  if (action === 'signUp') {
    if (code.includes('USER_ALREADY_EXISTS')) return 'This email is already registered.';
    if (code === 'PASSWORD_TOO_SHORT') return 'The password needs at least 8 characters.';
    if (code === 'PASSWORD_TOO_LONG') return 'The password can have at most 128 characters.';
    if (code === 'INVALID_EMAIL') return 'Please enter a valid email.';
    return 'Could not create the farm. Please try again.';
  }
  if (response.status === 401 || code === 'INVALID_EMAIL_OR_PASSWORD' || code === 'INVALID_EMAIL') return 'Email or password is wrong.';
  return 'Sign-in failed. Please try again.';
}

/** What the game says when starting Google failed before leaving the page (RXF-020 edge cases 8 to 10). */
export function googleStartErrorMessage(response: ApiResponse<unknown>): string {
  if (response.kind === 'network') return 'Cannot reach the farm right now. Check your connection, or play as a guest.';
  if (response.kind === 'ok') return '';
  if (response.status === 429) return 'Too many tries. Wait a minute and try again.';
  return 'Google sign-in is not available right now. Please try again later.';
}

/** What the game says about the `?error=<code>` Better Auth sends back from Google (RXF-020 edge cases 1 to 7). */
export function googleErrorMessage(code: string): string {
  switch (code) {
    case 'access_denied':
      return 'Google sign-in was cancelled.';
    case 'account_not_linked':
      return 'This email already has a farm. Sign in with your password, then link Google in Settings.';
    case 'account_already_linked_to_different_user':
      return 'This Google account is already linked to another farm.';
    case 'email_does_not_match':
      return 'Use the Google account with the same email as this farm.';
    case 'state_not_found':
    case 'state_mismatch':
    case 'please_restart_the_process':
      return 'Google sign-in expired. Please try again.';
    case 'unable_to_get_user_info':
    case 'invalid_code':
    case 'email_not_found':
      return 'Could not verify your Google account. Please try again.';
    default:
      return 'Google sign-in failed. Please try again.';
  }
}

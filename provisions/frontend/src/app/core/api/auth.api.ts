import { inject, Injectable } from '@angular/core';
import type { SessionUser } from '@rxf/contracts';
import { ApiClient, ApiResponse, errorCodeOf } from './api-client';

interface UserBody {
  user: { id: string; name: string; email: string };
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

  public signOut(): Promise<ApiResponse<unknown>> {
    // Fastify refuses an empty body sent as JSON, so the body is an empty object.
    return this._api.request('POST', '/auth/sign-out', { body: {} });
  }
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

import { TestBed } from '@angular/core/testing';
import { API_BASE, FETCH } from './api-client';
import { AuthApi, googleErrorMessage, googleStartErrorMessage } from './auth.api';

describe('AuthApi with Google (RXF-020)', () => {
  let fetchSpy: jasmine.Spy<typeof fetch>;
  let api: AuthApi;

  beforeEach(() => {
    fetchSpy = jasmine.createSpy('fetch');
    TestBed.configureTestingModule({
      providers: [
        { provide: FETCH, useValue: fetchSpy },
        { provide: API_BASE, useValue: '/api' },
      ],
    });
    api = TestBed.inject(AuthApi);
  });

  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const sent = () => {
    const [url, init] = fetchSpy.calls.mostRecent().args;
    return { url, method: init!.method, body: init!.body ? JSON.parse(init!.body as string) : undefined };
  };
  const targets = { returnTo: '/game/my-land', errorTo: '/auth/login' };

  it('asks which sign-in buttons to show', async () => {
    fetchSpy.and.resolveTo(json(200, { google: true }));
    expect(await api.getAuthOptions()).toEqual({ kind: 'ok', status: 200, body: { google: true } });
    expect(sent()).toEqual({ url: '/api/auth-options', method: 'GET', body: undefined });
  });

  it('starts a Google sign-in without following the redirect, and gets Google\'s address', async () => {
    fetchSpy.and.resolveTo(json(200, { url: 'https://accounts.google.com/o/oauth2/v2/auth?state=s', redirect: true }));
    const response = await api.startGoogleSignIn(targets);
    expect(response.kind === 'ok' && response.body.url).toBe('https://accounts.google.com/o/oauth2/v2/auth?state=s');
    expect(sent()).toEqual({
      url: '/api/auth/sign-in/social',
      method: 'POST',
      body: { provider: 'google', callbackURL: '/game/my-land', errorCallbackURL: '/auth/login', disableRedirect: true },
    });
  });

  it('starts linking Google for the signed-in player', async () => {
    fetchSpy.and.resolveTo(json(200, { url: 'https://accounts.google.com/x' }));
    await api.startGoogleLink(targets);
    expect(sent().url).toBe('/api/auth/link-social');
    expect(sent().body.provider).toBe('google');
  });

  it('lists the providers of the player\'s accounts', async () => {
    fetchSpy.and.resolveTo(json(200, [{ providerId: 'credential' }, { providerId: 'google' }]));
    expect(await api.listProviders()).toEqual({ kind: 'ok', status: 200, body: ['credential', 'google'] });
    expect(sent().url).toBe('/api/auth/list-accounts');
  });

  describe('googleErrorMessage', () => {
    it('edge case 1: a cancelled Google screen', () => {
      expect(googleErrorMessage('access_denied')).toBe('Google sign-in was cancelled.');
    });

    it('edge cases 2 and 3: the email already has a farm', () => {
      expect(googleErrorMessage('account_not_linked')).toBe(
        'This email already has a farm. Sign in with your password, then link Google in Settings.',
      );
    });

    it('edge case 4: the Google account belongs to another farm', () => {
      expect(googleErrorMessage('account_already_linked_to_different_user')).toBe('This Google account is already linked to another farm.');
    });

    it('edge case 5: another email', () => {
      expect(googleErrorMessage('email_does_not_match')).toBe('Use the Google account with the same email as this farm.');
    });

    it('edge case 6: a missing or foreign state', () => {
      expect(googleErrorMessage('state_not_found')).toBe('Google sign-in expired. Please try again.');
      expect(googleErrorMessage('state_mismatch')).toBe('Google sign-in expired. Please try again.');
    });

    it('edge case 7: an ID token that fails verification', () => {
      expect(googleErrorMessage('unable_to_get_user_info')).toBe('Could not verify your Google account. Please try again.');
    });

    it('anything else', () => {
      expect(googleErrorMessage('something_new')).toBe('Google sign-in failed. Please try again.');
    });
  });

  describe('googleStartErrorMessage', () => {
    it('edge case 9: the server cannot be reached', () => {
      expect(googleStartErrorMessage({ kind: 'network' })).toContain('Cannot reach the farm');
    });

    it('edge case 10: too many tries', () => {
      expect(googleStartErrorMessage({ kind: 'error', status: 429, body: null })).toBe('Too many tries. Wait a minute and try again.');
    });

    it('edge case 8: Google is not set up', () => {
      expect(googleStartErrorMessage({ kind: 'error', status: 404, body: { code: 'PROVIDER_NOT_FOUND' } })).toBe(
        'Google sign-in is not available right now. Please try again later.',
      );
    });
  });
});

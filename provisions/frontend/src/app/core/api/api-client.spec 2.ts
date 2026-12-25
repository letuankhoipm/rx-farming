import { TestBed } from '@angular/core/testing';
import { ApiResponse } from './api-client';
import { API_BASE, ApiClient, errorCodeOf, FETCH } from './api-client';
import { authErrorMessage } from './auth.api';
import { SaveApi } from './save.api';

describe('ApiClient', () => {
  let fetchSpy: jasmine.Spy<typeof fetch>;
  let client: ApiClient;

  beforeEach(() => {
    fetchSpy = jasmine.createSpy('fetch');
    TestBed.configureTestingModule({
      providers: [
        { provide: FETCH, useValue: fetchSpy },
        { provide: API_BASE, useValue: '/api' },
      ],
    });
    client = TestBed.inject(ApiClient);
  });

  const json = (status: number, body: unknown) => new Response(body === undefined ? '' : JSON.stringify(body), { status });

  it('sends JSON with the session cookie and a timeout, and reads a JSON answer', async () => {
    fetchSpy.and.resolveTo(json(200, { a: 1 }));
    const response = await client.request('POST', '/x', { body: { b: 2 }, headers: { 'if-match': '3' } });
    expect(response).toEqual({ kind: 'ok', status: 200, body: { a: 1 } });
    const [url, init] = fetchSpy.calls.mostRecent().args;
    expect(url).toBe('/api/x');
    expect(init!.method).toBe('POST');
    expect(init!.body).toBe('{"b":2}');
    expect(init!.credentials).toBe('same-origin');
    expect((init!.headers as Record<string, string>)['content-type']).toBe('application/json');
    expect((init!.headers as Record<string, string>)['if-match']).toBe('3');
    expect(init!.signal).toBeDefined();
    expect(init!.keepalive).toBeFalse();
  });

  it('gives an error status with its body', async () => {
    fetchSpy.and.resolveTo(json(409, { error: 'conflict' }));
    expect(await client.request('PUT', '/x')).toEqual({ kind: 'error', status: 409, body: { error: 'conflict' } });
  });

  it('an empty or broken body reads as null', async () => {
    fetchSpy.and.resolveTo(new Response('not json', { status: 500 }));
    expect(await client.request('GET', '/x')).toEqual({ kind: 'error', status: 500, body: null });
  });

  it('no answer, and a proxy with no server behind it, are both "network"', async () => {
    fetchSpy.and.rejectWith(new TypeError('Failed to fetch'));
    expect(await client.request('GET', '/x')).toEqual({ kind: 'network' });
    fetchSpy.and.resolveTo(json(503, undefined));
    expect(await client.request('GET', '/x')).toEqual({ kind: 'network' });
  });

  it('a keepalive request has no timeout, so the browser may finish it after the page is gone', async () => {
    fetchSpy.and.resolveTo(json(200, {}));
    await client.request('PUT', '/x', { keepalive: true });
    const init = fetchSpy.calls.mostRecent().args[1]!;
    expect(init.keepalive).toBeTrue();
    expect(init.signal).toBeUndefined();
  });

  it('SaveApi sends If-None-Match for a first save, If-Match otherwise, and the save id', async () => {
    fetchSpy.and.resolveTo(json(200, { revision: 1 }));
    const saves = TestBed.inject(SaveApi);
    await saves.put('my-land', { farm: { version: 4 }, shop: null }, null, 'id-1');
    let headers = fetchSpy.calls.mostRecent().args[1]!.headers as Record<string, string>;
    expect(headers['if-none-match']).toBe('*');
    expect(headers['x-save-id']).toBe('id-1');
    await saves.put('my-land', { farm: { version: 4 }, shop: null }, 7, 'id-2');
    headers = fetchSpy.calls.mostRecent().args[1]!.headers as Record<string, string>;
    expect(headers['if-match']).toBe('7');
    expect(fetchSpy.calls.mostRecent().args[0]).toBe('/api/saves/my-land');
  });
});

describe('errorCodeOf', () => {
  it('reads the code of Better Auth and the error of our API', () => {
    expect(errorCodeOf({ code: 'X' })).toBe('X');
    expect(errorCodeOf({ error: 'conflict' })).toBe('conflict');
    expect(errorCodeOf(null)).toBeNull();
    expect(errorCodeOf({ code: 3 })).toBeNull();
  });
});

describe('authErrorMessage', () => {
  const error = (status: number, code?: string): ApiResponse<unknown> => ({ kind: 'error', status, body: code ? { code } : null });

  it('never says on sign-in whether the email exists', () => {
    expect(authErrorMessage(error(401, 'INVALID_EMAIL_OR_PASSWORD'), 'signIn')).toBe('Email or password is wrong.');
    expect(authErrorMessage(error(401), 'signIn')).toBe('Email or password is wrong.');
  });

  it('edge case 12: says when the email of a new account is taken', () => {
    expect(authErrorMessage(error(422, 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'), 'signUp')).toBe('This email is already registered.');
  });

  it('explains a short password, too many tries and no network', () => {
    expect(authErrorMessage(error(400, 'PASSWORD_TOO_SHORT'), 'signUp')).toBe('The password needs at least 8 characters.');
    expect(authErrorMessage(error(429), 'signIn')).toBe('Too many tries. Wait a minute and try again.');
    expect(authErrorMessage({ kind: 'network' }, 'signIn')).toContain('play as a guest');
  });

  it('has a fallback for anything else', () => {
    expect(authErrorMessage(error(500), 'signIn')).toBe('Sign-in failed. Please try again.');
    expect(authErrorMessage(error(500), 'signUp')).toBe('Could not create the farm. Please try again.');
  });
});

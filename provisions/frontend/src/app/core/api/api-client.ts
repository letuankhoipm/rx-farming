import { inject, Injectable, InjectionToken } from '@angular/core';
import { environment } from '@env/environment';

/** The `fetch` the API uses; tests give a fake. */
export const FETCH = new InjectionToken<typeof fetch>('FETCH', {
  providedIn: 'root',
  factory: () => (input, init) => fetch(input, init),
});

/** The root of the API, `/api` on the game's own origin. */
export const API_BASE = new InjectionToken<string>('API_BASE', { providedIn: 'root', factory: () => environment.apiBase });

/** How long a request may take before the game treats the server as unreachable. */
export const API_TIMEOUT_MS = 8000;

/**
 * Every answer of the API, without exceptions: `ok` (2xx), `error` (any other status, with the JSON body if there is
 * one) or `network` (no answer: offline, timeout, the server is down).
 */
export type ApiResponse<T> =
  | { kind: 'ok'; status: number; body: T }
  | { kind: 'error'; status: number; body: unknown }
  | { kind: 'network' };

export interface ApiRequest {
  body?: unknown;
  headers?: Record<string, string>;
  /** For the last write when the page hides: the browser sends it even after the page is gone (at most 64 KB). */
  keepalive?: boolean;
}

/** JSON over `fetch`, with the session cookie (same origin) and a timeout. */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly _fetch = inject(FETCH);
  private readonly _base = inject(API_BASE);

  public async request<T>(method: 'GET' | 'POST' | 'PUT', path: string, request: ApiRequest = {}): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = { accept: 'application/json', ...request.headers };
    if (request.body !== undefined) headers['content-type'] = 'application/json';
    let response: Response;
    try {
      response = await this._fetch(this._base + path, {
        method,
        headers,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        credentials: 'same-origin',
        keepalive: request.keepalive ?? false,
        signal: request.keepalive ? undefined : AbortSignal.timeout(API_TIMEOUT_MS),
      });
    } catch {
      return { kind: 'network' };
    }
    const body = await readJsonBody(response);
    // A proxy with no server behind it answers 502 to 504: for the player that is the same as being offline.
    if (response.status >= 502 && response.status <= 504) return { kind: 'network' };
    return response.ok ? { kind: 'ok', status: response.status, body: body as T } : { kind: 'error', status: response.status, body };
  }
}

async function readJsonBody(response: Response): Promise<unknown> {
  try {
    const text = await response.text();
    return text === '' ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/** The `code` (Better Auth) or `error` (our API) of an error body, if it has one. */
export function errorCodeOf(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const record = body as Record<string, unknown>;
  const code = record['code'] ?? record['error'];
  return typeof code === 'string' ? code : null;
}

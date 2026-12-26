/**
 * What the frontend and the backend agree on (RXF-012). This file imports nothing, so the Angular app can take it
 * through a path alias without installing anything; the Zod schemas the server checks with are in `schema.ts`.
 */

/** The game modes that are kept in the cloud. The demo farm stays on the device. */
export const SAVE_MODES = ['my-land'] as const;
export type SaveMode = (typeof SAVE_MODES)[number];

export function isSaveMode(value: string): value is SaveMode {
  return (SAVE_MODES as readonly string[]).includes(value);
}

/** The largest save the server stores, counted as the bytes of its JSON. */
export const MAX_SAVE_BYTES = 256 * 1024;

/** The newest planting save version the server accepts. Raise it together with `PLANTING_SAVE_VERSION`. */
export const MAX_PLANTING_SAVE_VERSION = 4;

/** Header naming one upload, so a client can tell later whether the server got its last write. */
export const SAVE_ID_HEADER = 'x-save-id';

/** One cloud save: the farm save (planting data and house) and the shop save (money, items, soil of bought land). */
export interface CloudSaveData {
  farm: { version: number; [key: string]: unknown };
  shop: Record<string, unknown> | null;
}

export interface CloudSaveResponse {
  data: CloudSaveData;
  revision: number;
  /** ISO 8601. */
  updatedAt: string;
  /** The `x-save-id` of the write that made this revision, if it sent one. */
  saveId: string | null;
}

export interface PutSaveResponse {
  revision: number;
  updatedAt: string;
}

export interface ConflictResponse {
  error: 'conflict';
  current: CloudSaveResponse;
}

export type ApiErrorCode =
  | 'conflict'
  | 'invalid_save'
  | 'unsupported_version'
  | 'too_large'
  | 'precondition_required'
  | 'unknown_mode'
  | 'not_found'
  | 'rate_limited'
  | 'unauthorized';

export interface ApiError {
  error: ApiErrorCode;
  message?: string;
}

/** The signed-in player, as the frontend keeps it. */
export interface SessionUser {
  id: string;
  /** The farmer name shown in the game. */
  name: string;
  email: string;
}

/** The longest farmer name; a Google name is cut to it (RXF-020). */
export const MAX_FARMER_NAME = 24;

/** `GET /api/auth-options`: the ways to sign in this server offers besides email and password (RXF-020). */
export interface AuthOptionsResponse {
  google: boolean;
}

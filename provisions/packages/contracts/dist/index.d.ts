/**
 * What the frontend and the backend agree on (RXF-012). This file imports nothing, so the Angular app can take it
 * through a path alias without installing anything; the Zod schemas the server checks with are in `schema.ts`.
 */
/** The game modes that are kept in the cloud. The demo farm stays on the device. */
export declare const SAVE_MODES: readonly ["my-land"];
export type SaveMode = (typeof SAVE_MODES)[number];
export declare function isSaveMode(value: string): value is SaveMode;
/** The largest save the server stores, counted as the bytes of its JSON. */
export declare const MAX_SAVE_BYTES: number;
/** The newest planting save version the server accepts. Raise it together with `PLANTING_SAVE_VERSION`. */
export declare const MAX_PLANTING_SAVE_VERSION = 4;
/** Header naming one upload, so a client can tell later whether the server got its last write. */
export declare const SAVE_ID_HEADER = "x-save-id";
/** One cloud save: the farm save (planting data and house) and the shop save (money, items, soil of bought land). */
export interface CloudSaveData {
    farm: {
        version: number;
        [key: string]: unknown;
    };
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
export type ApiErrorCode = 'conflict' | 'invalid_save' | 'unsupported_version' | 'too_large' | 'precondition_required' | 'unknown_mode' | 'not_found' | 'rate_limited' | 'unauthorized';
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

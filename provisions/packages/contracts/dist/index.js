/**
 * What the frontend and the backend agree on (RXF-012). This file imports nothing, so the Angular app can take it
 * through a path alias without installing anything; the Zod schemas the server checks with are in `schema.ts`.
 */
/** The game modes that are kept in the cloud. The demo farm stays on the device. */
export const SAVE_MODES = ['my-land'];
export function isSaveMode(value) {
    return SAVE_MODES.includes(value);
}
/** The largest save the server stores, counted as the bytes of its JSON. */
export const MAX_SAVE_BYTES = 256 * 1024;
/** The newest planting save version the server accepts. Raise it together with `PLANTING_SAVE_VERSION`. */
export const MAX_PLANTING_SAVE_VERSION = 4;
/** Header naming one upload, so a client can tell later whether the server got its last write. */
export const SAVE_ID_HEADER = 'x-save-id';

import { z } from 'zod';

/**
 * The outer shape of a cloud save. Plot data is not checked here: the client repairs it on load, and the server does not
 * rely on it until RXF-013. The version is only checked to be a whole number; whether it is too new is a separate answer.
 */
export const cloudSaveSchema = z.object({
  farm: z.looseObject({ version: z.number().int().min(1) }),
  shop: z.record(z.string(), z.unknown()).nullable(),
});

export type CloudSaveInput = z.infer<typeof cloudSaveSchema>;

/** A client-made id for one upload: letters, digits and dashes, as `crypto.randomUUID()` gives. */
export const saveIdSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);

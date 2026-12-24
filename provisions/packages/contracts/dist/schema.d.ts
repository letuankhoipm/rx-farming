import { z } from 'zod';
/**
 * The outer shape of a cloud save. Plot data is not checked here: the client repairs it on load, and the server does not
 * rely on it until RXF-013. The version is only checked to be a whole number; whether it is too new is a separate answer.
 */
export declare const cloudSaveSchema: z.ZodObject<{
    farm: z.ZodObject<{
        version: z.ZodNumber;
    }, z.core.$loose>;
    shop: z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}, z.core.$strip>;
export type CloudSaveInput = z.infer<typeof cloudSaveSchema>;
/** A client-made id for one upload: letters, digits and dashes, as `crypto.randomUUID()` gives. */
export declare const saveIdSchema: z.ZodString;

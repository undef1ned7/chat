import { z } from 'zod';

export const uuidSchema = z.uuid();
export const decimalCounterSchema = z.string().regex(/^(0|[1-9]\d*)$/);
export const requestIdSchema = z.uuid();
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    requestId: requestIdSchema,
    details: z.array(z.object({ path: z.string(), message: z.string() })).default([]),
  }),
});
export type ApiErrorResponse = z.infer<typeof apiErrorSchema>;
export const apiResponseSchema = <T extends z.ZodType>(data: T) => z.object({ data });
export type ApiResponse<T> = { data: T };
export const paginationMetaSchema = z.object({
  nextCursor: z.string().min(1).nullable(),
  hasMore: z.boolean(),
  limit: z.number().int().min(1).max(100),
});
export const paginatedResponseSchema = <T extends z.ZodType>(item: T) =>
  z.object({ data: z.array(item), meta: paginationMetaSchema });
export const livenessSchema = z.object({ status: z.literal('ok') });
export const readinessSchema = z.object({
  status: z.enum(['ok', 'unavailable']),
  dependencies: z.object({ database: z.enum(['up', 'down']) }),
});
export const livenessResponseSchema = apiResponseSchema(livenessSchema);
export const readinessResponseSchema = apiResponseSchema(readinessSchema);
export type Liveness = z.infer<typeof livenessSchema>;
export type Readiness = z.infer<typeof readinessSchema>;

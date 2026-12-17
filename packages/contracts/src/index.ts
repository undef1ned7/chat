import { z } from 'zod';

export const uuidSchema = z.uuid();
export const decimalCounterSchema = z.string().regex(/^(0|[1-9]\d*)$/);
export const requestIdSchema = z.uuid();
export const validationDetailSchema = z.object({
  path: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_.[\]-]+$/),
  message: z.string().min(1).max(200),
});
export const validationDetailsSchema = z.array(validationDetailSchema).max(32);
export type ValidationDetail = z.infer<typeof validationDetailSchema>;
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/),
    message: z.string().min(1),
    requestId: requestIdSchema,
    details: validationDetailsSchema.default([]),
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
export type PaginationMeta = z.infer<typeof paginationMetaSchema>;
export type PaginatedResponse<T> = { data: T[]; meta: PaginationMeta };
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
export * from './auth';

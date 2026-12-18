import { z } from 'zod';
const characters = (min: number, max: number) =>
  z
    .string()
    .max(max * 2)
    .refine((value) => [...value].length >= min && [...value].length <= max);
export const passwordSchema = characters(12, 128);
export const emailSchema = z
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());
export const usernameSchema = z
  .string()
  .min(3)
  .max(24)
  .regex(/^[A-Za-z0-9_]+$/)
  .transform((value) => value.toLowerCase());
export const displayNameSchema = characters(2, 50).refine((value) => value.trim().length >= 2);
export const registerSchema = z.strictObject({
  email: emailSchema,
  username: usernameSchema,
  displayName: displayNameSchema,
  password: passwordSchema,
  terms: z.literal(true),
});
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(256),
  rememberMe: z.boolean().default(false),
});
export const emailInputSchema = z.strictObject({ email: emailSchema });
export const opaqueTokenSchema = z
  .string()
  .regex(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/)
  .max(80);
export const tokenInputSchema = z.strictObject({ token: opaqueTokenSchema });
export const resetPasswordSchema = z.strictObject({
  token: opaqueTokenSchema,
  password: passwordSchema,
});
export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(256),
  password: passwordSchema,
});
export const settingsSchema = z.strictObject({
  theme: z.enum(['light', 'dark', 'system']),
  language: z.enum(['ru', 'en']),
});
export const updateProfileSchema = z
  .strictObject({
    username: usernameSchema.optional(),
    displayName: displayNameSchema.optional(),
    bio: characters(0, 200).nullable().optional(),
    settings: settingsSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0);
export const ownUserSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  username: z.string(),
  displayName: z.string(),
  bio: z.string().nullable(),
  emailVerified: z.boolean(),
  createdAt: z.iso.datetime(),
  settings: settingsSchema,
});
export const accessSchema = z.object({
  accessToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
  sessionId: z.uuid(),
  generation: z.number().int().nonnegative(),
});
export const sessionSchema = z.object({
  id: z.uuid(),
  current: z.boolean(),
  userAgent: z.string().nullable(),
  ipAddress: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime().nullable(),
  expiresAt: z.iso.datetime(),
});
export const successSchema = z.object({ success: z.literal(true) });
export const csrfSchema = z.object({ csrfToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
export type OwnUser = z.infer<typeof ownUserSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

import { z } from 'zod';
const httpUrl = z.url({ protocol: /^https?$/ });
export const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) => value.split(',').map((origin) => origin.trim()))
    .pipe(
      z.array(httpUrl.pipe(z.string().refine((value) => new URL(value).origin === value))).min(1),
    ),
  JWT_ACCESS_SECRET: z.string().min(32).max(256),
  APP_URL: httpUrl
    .default('http://localhost:5173')
    .refine((value) => new URL(value).origin === value),
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SMTP_FROM: z.email().default('no-reply@relay.local'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  LOG_LEVEL: z.enum(['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});
export type Environment = z.infer<typeof environmentSchema>;
export function validateEnvironment(input: Record<string, unknown>): Environment {
  const result = environmentSchema.safeParse(input);
  if (!result.success)
    throw new Error(
      `Invalid environment: ${result.error.issues.map((issue) => issue.path.join('.')).join(', ')}`,
    );
  if (
    result.data.NODE_ENV === 'production' &&
    (!result.data.APP_URL.startsWith('https://') ||
      result.data.CORS_ORIGINS.some((origin) => !origin.startsWith('https://')))
  )
    throw new Error('Invalid environment: production HTTPS origins required');
  return result.data;
}

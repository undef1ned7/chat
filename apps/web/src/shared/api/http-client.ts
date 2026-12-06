import { apiErrorSchema } from '@relay/contracts';
import type { z } from 'zod';
import { environment } from '@/shared/config/environment';
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly requestId?: string,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}
export async function requestJson<T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestInit = {},
): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//'))
    throw new Error('Expected a relative API path');
  const headers = new Headers(options.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  const response = await fetch(`${environment.VITE_API_URL.replace(/\/$/, '')}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });
  let body: unknown;
  try {
    body = response.status === 204 ? undefined : await response.json();
  } catch {
    throw new ApiError(response.status, response.ok ? 'INVALID_RESPONSE' : 'HTTP_ERROR');
  }
  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(body);
    throw new ApiError(
      response.status,
      parsed.success ? parsed.data.error.code : 'HTTP_ERROR',
      parsed.success ? parsed.data.error.requestId : undefined,
    );
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiError(response.status, 'INVALID_RESPONSE');
  return parsed.data;
}

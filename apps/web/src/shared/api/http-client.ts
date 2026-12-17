import { apiErrorSchema, type ValidationDetail } from '@relay/contracts';
import type { z } from 'zod';
import { environment } from '@/shared/config/environment';
export type ClientErrorCode = 'NETWORK_ERROR' | 'TIMEOUT' | 'HTTP_ERROR' | 'INVALID_RESPONSE';
export class ApiError<Code extends string = string> extends Error {
  constructor(
    readonly status: number,
    readonly code: Code,
    readonly requestId?: string,
    readonly details: readonly ValidationDetail[] = [],
  ) {
    super(code);
    this.name = 'ApiError';
  }
}
export type RequestOptions = RequestInit & { timeoutMs?: number };
const cancellationError = (reason: unknown): DOMException =>
  reason instanceof DOMException && reason.name === 'AbortError'
    ? reason
    : new DOMException('Request cancelled', 'AbortError');
export async function requestJson<T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//'))
    throw new Error('Expected a relative API path');
  const { timeoutMs = 10_000, signal: callerSignal, ...requestOptions } = options;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 300_000)
    throw new RangeError('Invalid request timeout');
  const controller = new AbortController();
  let abortedBy: 'caller' | 'timeout' | undefined;
  const cancel = () => {
    if (!controller.signal.aborted) {
      abortedBy = 'caller';
      controller.abort(cancellationError(callerSignal?.reason));
    }
  };
  callerSignal?.addEventListener('abort', cancel, { once: true });
  if (callerSignal?.aborted) cancel();
  const timer = setTimeout(() => {
    if (!controller.signal.aborted) {
      abortedBy = 'timeout';
      controller.abort(new DOMException('Request timed out', 'TimeoutError'));
    }
  }, timeoutMs);
  try {
    if (controller.signal.aborted) throw controller.signal.reason;
    const headers = new Headers(requestOptions.headers);
    if (!headers.has('Accept')) headers.set('Accept', 'application/json');
    let response: Response;
    try {
      response = await fetch(`${environment.VITE_API_URL.replace(/\/$/, '')}${path}`, {
        ...requestOptions,
        credentials: 'include',
        headers,
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw new ApiError<ClientErrorCode>(0, 'NETWORK_ERROR');
    }
    let body: unknown;
    try {
      body = response.status === 204 ? undefined : await response.json();
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw new ApiError<ClientErrorCode>(
        response.status,
        response.ok ? 'INVALID_RESPONSE' : 'HTTP_ERROR',
      );
    }
    if (!response.ok) {
      const parsed = apiErrorSchema.safeParse(body);
      throw new ApiError(
        response.status,
        parsed.success ? parsed.data.error.code : 'HTTP_ERROR',
        parsed.success ? parsed.data.error.requestId : undefined,
        parsed.success ? parsed.data.error.details : [],
      );
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ApiError<ClientErrorCode>(response.status, 'INVALID_RESPONSE');
    return parsed.data;
  } catch (error) {
    if (abortedBy === 'caller') throw cancellationError(callerSignal?.reason);
    if (abortedBy === 'timeout') throw new ApiError<ClientErrorCode>(0, 'TIMEOUT');
    throw error;
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener('abort', cancel);
  }
}

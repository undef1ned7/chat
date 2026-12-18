import { apiErrorSchema, type ValidationDetail } from '@relay/contracts';
import type { z } from 'zod';
import { environment } from '@/shared/config/environment';
import { getSessionIdentity, assertSessionIdentity } from './session-identity';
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
export type RequestOptions = RequestInit & { timeoutMs?: number; authenticated?: boolean };
export type AuthenticationHooks = {
  prepare: (
    method: string,
    signal: AbortSignal,
  ) => Promise<{ accessToken?: string; csrfToken?: string }>;
  refresh: (signal: AbortSignal) => Promise<void>;
  revoked: () => void;
};
let authenticationHooks: AuthenticationHooks | undefined;
export function configureAuthentication(hooks: AuthenticationHooks) {
  authenticationHooks = hooks;
}
export async function withCancellation<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) throw signal.reason;
  let abort: () => void = () => {};
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_resolve, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort, { once: true });
      }),
    ]);
  } finally {
    signal.removeEventListener('abort', abort);
  }
}
const cancellationError = (reason: unknown): DOMException =>
  reason instanceof DOMException && reason.name === 'AbortError'
    ? reason
    : new DOMException('Request cancelled', 'AbortError');

function getRequestSessionId(): string | undefined {
  return getSessionIdentity()?.sessionId;
}

function getRequestGeneration(): number {
  return getSessionIdentity()?.generation ?? 0;
}
export async function requestJson<T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//'))
    throw new Error('Expected a relative API path');
  const {
    timeoutMs = 10_000,
    signal: callerSignal,
    authenticated = true,
    ...requestOptions
  } = options;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 300_000)
    throw new RangeError('Invalid request timeout');
  const requestSessionId = getRequestSessionId();
  const requestGeneration = getRequestGeneration();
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
    if (authenticated && getRequestSessionId() !== requestSessionId) {
      throw new ApiError(401, 'SESSION_INVALID');
    }
    const headers = new Headers(requestOptions.headers);
    if (!headers.has('Accept')) headers.set('Accept', 'application/json');
    const method = (requestOptions.method ?? 'GET').toUpperCase();
    const hooks = authenticated ? authenticationHooks : undefined;
    const prepare = async () => {
      if (!hooks) return;
      const auth = await withCancellation(
        hooks.prepare(method, controller.signal),
        controller.signal,
      );
      if (auth.accessToken) headers.set('Authorization', `Bearer ${auth.accessToken}`);
      if (auth.csrfToken) headers.set('X-CSRF-Token', auth.csrfToken);
    };
    if (hooks) await prepare();
    if (controller.signal.aborted) throw controller.signal.reason;
    if (authenticated && getRequestSessionId() !== requestSessionId) {
      throw new ApiError(401, 'SESSION_INVALID');
    }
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
    if (response.status === 401 && hooks && ['GET', 'HEAD'].includes(method)) {
      await withCancellation(hooks.refresh(controller.signal), controller.signal);
      if (
        getRequestSessionId() !== requestSessionId ||
        getRequestGeneration() !== requestGeneration
      ) {
        throw new ApiError(401, 'SESSION_INVALID');
      }
      await prepare();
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
      try {
        body = response.status === 204 ? undefined : await response.json();
      } catch (error) {
        if (controller.signal.aborted) throw error;
        throw new ApiError<ClientErrorCode>(
          response.status,
          response.ok ? 'INVALID_RESPONSE' : 'HTTP_ERROR',
        );
      }
    }
    if (response.status === 403 && hooks && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const parsed = apiErrorSchema.safeParse(body);
      if (parsed.success && parsed.data.error.code === 'CSRF_REJECTED') {
        await hooks.refresh(controller.signal);
        if (
          getRequestSessionId() !== requestSessionId ||
          getRequestGeneration() !== requestGeneration
        ) {
          throw new ApiError(401, 'SESSION_INVALID');
        }
        await prepare();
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
        try {
          body = response.status === 204 ? undefined : await response.json();
        } catch (error) {
          if (controller.signal.aborted) throw error;
          throw new ApiError<ClientErrorCode>(
            response.status,
            response.ok ? 'INVALID_RESPONSE' : 'HTTP_ERROR',
          );
        }
      }
    }
    if (!response.ok) {
      const parsed = apiErrorSchema.safeParse(body);
      const isSessionError =
        hooks &&
        response.status === 401 &&
        parsed.success &&
        ['SESSION_INVALID', 'UNAUTHORIZED'].includes(parsed.data.error.code);
      if (isSessionError) {
        if (
          getRequestSessionId() === requestSessionId &&
          getRequestGeneration() === requestGeneration
        ) {
          hooks.revoked();
        }
      }
      throw new ApiError(
        response.status,
        parsed.success ? parsed.data.error.code : 'HTTP_ERROR',
        parsed.success ? parsed.data.error.requestId : undefined,
        parsed.success ? parsed.data.error.details : [],
      );
    }
    if (authenticated) {
      try {
        assertSessionIdentity({ sessionId: requestSessionId!, generation: requestGeneration });
      } catch {
        throw new ApiError(401, 'SESSION_INVALID');
      }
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

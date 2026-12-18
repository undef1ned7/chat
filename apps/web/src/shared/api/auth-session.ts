import { accessSchema, apiResponseSchema, csrfSchema } from '@relay/contracts';
import { ApiError, configureAuthentication, requestJson, withCancellation } from './http-client';
import {
  getSessionIdentity,
  getAccessToken,
  getExpiresAt,
  setSessionIdentity,
  setAccessToken,
  setExpiresAt,
  clearSessionIdentity,
} from './session-identity';

let csrfToken: string | undefined;
let csrfExpiresAt = 0;
let csrfPending: Promise<string> | undefined;
let refreshing: Promise<void> | undefined;
const listeners = new Set<() => void>();
const channel =
  typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('relay-auth');

function getCurrentSessionId(): string | undefined {
  return getSessionIdentity()?.sessionId;
}

function getCurrentGeneration(): number {
  return getSessionIdentity()?.generation ?? 0;
}

export function onSessionCleared(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function clearSession(broadcast = true) {
  clearSessionIdentity();
  csrfToken = undefined;
  csrfExpiresAt = 0;
  for (const listener of listeners) listener();
  if (broadcast) channel?.postMessage({ type: 'logout' });
}

channel?.addEventListener('message', (event) => {
  if (typeof event.data === 'object' && event.data?.type === 'logout') clearSession(false);
});

export function setSession(value: {
  accessToken: string;
  expiresIn: number;
  sessionId: string;
  generation: number;
}) {
  setSessionIdentity({ sessionId: value.sessionId, generation: value.generation });
  setAccessToken(value.accessToken);
  setExpiresAt(Date.now() + value.expiresIn * 1000);
}

export { getSessionIdentity } from './session-identity';

export async function getCsrf(): Promise<string> {
  if (csrfToken && Date.now() < csrfExpiresAt) return csrfToken;
  csrfPending ??= requestJson('/auth/csrf', apiResponseSchema(csrfSchema), { authenticated: false })
    .then((result) => {
      csrfToken = result.data.csrfToken;
      csrfExpiresAt = Date.now() + 25 * 60 * 1000;
      return csrfToken;
    })
    .catch((error) => {
      csrfToken = undefined;
      csrfExpiresAt = 0;
      throw error;
    })
    .finally(() => {
      csrfPending = undefined;
    });
  return csrfPending;
}

export async function invalidateCsrf(): Promise<void> {
  csrfToken = undefined;
  csrfExpiresAt = 0;
  csrfPending = undefined;
}

export async function withSessionLock<T>(operation: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request('relay-refresh', operation) : operation();
}

export async function refreshSession(signal?: AbortSignal): Promise<void> {
  if (!refreshing) {
    const currentSessionId = getCurrentSessionId();
    const initialGeneration = getCurrentGeneration();
    const rotate = async () => {
      if (getCurrentSessionId() !== currentSessionId) throw new ApiError(401, 'SESSION_INVALID');
      if (getCurrentGeneration() !== initialGeneration) throw new ApiError(401, 'SESSION_INVALID');
      const csrf = await getCsrf();
      let conflictStartedAt: number | undefined;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (conflictStartedAt !== undefined && Date.now() - conflictStartedAt >= 5000)
          throw new ApiError(401, 'SESSION_INVALID');
        if (getCurrentSessionId() !== currentSessionId) throw new ApiError(401, 'SESSION_INVALID');
        try {
          const result = await requestJson('/auth/refresh', apiResponseSchema(accessSchema), {
            method: 'POST',
            timeoutMs:
              conflictStartedAt === undefined
                ? 10000
                : Math.max(1, 5000 - (Date.now() - conflictStartedAt)),
            authenticated: false,
            headers: { 'X-CSRF-Token': csrf },
          });
          if (getCurrentSessionId() !== currentSessionId)
            throw new ApiError(401, 'SESSION_INVALID');
          setAccessToken(result.data.accessToken);
          setExpiresAt(Date.now() + result.data.expiresIn * 1000);
          channel?.postMessage({ type: 'refreshed', sessionId: currentSessionId });
          return;
        } catch (error) {
          if (error instanceof ApiError && error.code === 'REFRESH_IN_PROGRESS' && attempt < 2) {
            conflictStartedAt ??= Date.now();
            if (Date.now() - conflictStartedAt + 1000 >= 5000) throw error;
            await new Promise((resolve) => setTimeout(resolve, 1000));
            continue;
          }
          if (error instanceof ApiError && error.code === 'CSRF_REJECTED') {
            await invalidateCsrf();
            throw error;
          }
          throw error;
        }
      }
    };
    refreshing = (async () => {
      try {
        await withSessionLock(rotate);
      } catch (error) {
        if (
          getCurrentGeneration() === initialGeneration &&
          getCurrentSessionId() === currentSessionId
        ) {
          clearSession(false);
        }
        throw error;
      } finally {
        refreshing = undefined;
      }
    })();
  }
  return signal ? withCancellation(refreshing, signal) : refreshing;
}

configureAuthentication({
  prepare: async (method, signal) => {
    if (!getAccessToken() || getExpiresAt() - Date.now() < 30000) await refreshSession(signal);
    const csrf = ['GET', 'HEAD', 'OPTIONS'].includes(method)
      ? undefined
      : await withCancellation(getCsrf(), signal);
    return { accessToken: getAccessToken(), csrfToken: csrf };
  },
  refresh: refreshSession,
  revoked: () => clearSession(),
});

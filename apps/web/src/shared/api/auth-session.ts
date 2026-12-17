import { accessSchema, apiResponseSchema, csrfSchema } from '@relay/contracts';
import { ApiError, configureAuthentication, requestJson, withCancellation } from './http-client';
let accessToken: string | undefined;
let expiresAt = 0;
let csrfToken: string | undefined;
let csrfPending: Promise<string> | undefined;
let refreshing: Promise<void> | undefined;
let generation = 0;
const listeners = new Set<() => void>();
const channel =
  typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('relay-auth');
export function onSessionCleared(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function clearSession(broadcast = true) {
  generation++;
  accessToken = undefined;
  expiresAt = 0;
  for (const listener of listeners) listener();
  if (broadcast) channel?.postMessage({ type: 'logout' });
}
channel?.addEventListener('message', (event) => {
  if (typeof event.data === 'object' && event.data?.type === 'logout') clearSession(false);
});
export function setSession(value: { accessToken: string; expiresIn: number }) {
  generation++;
  accessToken = value.accessToken;
  expiresAt = Date.now() + value.expiresIn * 1000;
}
export async function getCsrf(): Promise<string> {
  if (csrfToken) return csrfToken;
  csrfPending ??= requestJson('/auth/csrf', apiResponseSchema(csrfSchema), { authenticated: false })
    .then((result) => {
      csrfToken = result.data.csrfToken;
      return csrfToken;
    })
    .finally(() => {
      csrfPending = undefined;
    });
  return csrfPending;
}
export async function withSessionLock<T>(operation: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request('relay-refresh', operation) : operation();
}
export async function refreshSession(signal?: AbortSignal): Promise<void> {
  if (!refreshing) {
    const initialGeneration = generation;
    const rotate = async () => {
      if (initialGeneration !== generation) throw new ApiError(401, 'SESSION_INVALID');
      const csrf = await getCsrf();
      let conflictStartedAt: number | undefined;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (conflictStartedAt !== undefined && Date.now() - conflictStartedAt >= 5000)
          throw new ApiError(401, 'SESSION_INVALID');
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
          if (initialGeneration !== generation) throw new ApiError(401, 'SESSION_INVALID');
          accessToken = result.data.accessToken;
          expiresAt = Date.now() + result.data.expiresIn * 1000;
          channel?.postMessage({ type: 'refreshed' });
          return;
        } catch (error) {
          if (error instanceof ApiError && error.code === 'REFRESH_IN_PROGRESS' && attempt < 2) {
            conflictStartedAt ??= Date.now();
            if (Date.now() - conflictStartedAt + 1000 >= 5000) throw error;
            await new Promise((resolve) => setTimeout(resolve, 1000));
            continue;
          }
          throw error;
        }
      }
    };
    refreshing = (async () => {
      try {
        await withSessionLock(rotate);
      } catch (error) {
        if (initialGeneration === generation) clearSession(false);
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
    if (!accessToken || expiresAt - Date.now() < 30000) await refreshSession(signal);
    const csrf = ['GET', 'HEAD', 'OPTIONS'].includes(method)
      ? undefined
      : await withCancellation(getCsrf(), signal);
    return { accessToken, csrfToken: csrf };
  },
  refresh: refreshSession,
  revoked: () => clearSession(),
});

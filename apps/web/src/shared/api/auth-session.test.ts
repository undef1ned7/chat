import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as authSession from './auth-session';
const csrf = 'c'.repeat(43);
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ data }), { status });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetModules();
  localStorage.clear();
  sessionStorage.clear();
});
describe('memory-only refresh coordination', () => {
  async function setupSession(auth: typeof authSession) {
    auth.setSession({
      accessToken: 'test-access-token',
      expiresIn: 900,
      sessionId: 'a03c33ce-a29f-4e32-8a49-8e0e710c6f87',
      generation: 1,
    });
  }
  it('shares one refresh, uses Web Locks and broadcasts no secrets', async () => {
    const messages: unknown[] = [];
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        postMessage(value: unknown) {
          messages.push(value);
        }
        addEventListener() {}
      },
    );
    const request = vi.fn(async (_name: string, callback: () => Promise<void>) => callback());
    vi.stubGlobal('navigator', { locks: { request } });
    const fetch = vi.fn(async (url: string) =>
      url.endsWith('/csrf')
        ? response({ csrfToken: csrf })
        : response({
            accessToken: 'volatile-only',
            expiresIn: 900,
            sessionId: 'a03c33ce-a29f-4e32-8a49-8e0e710c6f87',
            generation: 2,
          }),
    );
    vi.stubGlobal('fetch', fetch);
    const auth = await import('./auth-session');
    await setupSession(auth);
    await Promise.all(Array.from({ length: 8 }, () => auth.refreshSession()));
    expect(fetch.mock.calls.filter(([url]) => url.endsWith('/refresh'))).toHaveLength(1);
    expect(request).toHaveBeenCalledWith('relay-refresh', expect.any(Function));
    expect(messages).toEqual([
      { type: 'refreshed', sessionId: 'a03c33ce-a29f-4e32-8a49-8e0e710c6f87' },
    ]);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
  it('bounds conflict retries for a lost rotation response and requires a new login', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('BroadcastChannel', undefined);
    vi.stubGlobal('navigator', {});
    const fetch = vi.fn(async (url: string) =>
      url.endsWith('/csrf')
        ? response({ csrfToken: csrf })
        : new Response(
            JSON.stringify({
              error: {
                code: 'REFRESH_IN_PROGRESS',
                message: 'Conflict',
                requestId: 'a03c33ce-a29f-4e32-8a49-8e0e710c6f87',
              },
            }),
            { status: 409 },
          ),
    );
    vi.stubGlobal('fetch', fetch);
    const auth = await import('./auth-session');
    await setupSession(auth);
    const cleared = vi.fn();
    auth.onSessionCleared(cleared);
    const pending = auth.refreshSession();
    const assertion = expect(pending).rejects.toMatchObject({ code: 'REFRESH_IN_PROGRESS' });
    await vi.advanceTimersByTimeAsync(2500);
    await assertion;
    expect(fetch.mock.calls.filter(([url]) => url.endsWith('/refresh'))).toHaveLength(3);
    expect(cleared).toHaveBeenCalledTimes(1);
  });
  it('does not resurrect a session when logout happens during refresh', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    vi.stubGlobal('navigator', {});
    let finish: ((value: Response) => void) | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/csrf')
          ? response({ csrfToken: csrf })
          : new Promise<Response>((resolve) => {
              finish = resolve;
            }),
      ),
    );
    const auth = await import('./auth-session');
    await setupSession(auth);
    const pending = auth.refreshSession();
    await vi.waitFor(() => expect(finish).toBeDefined());
    auth.clearSession();
    finish!(
      response({
        accessToken: 'stale',
        expiresIn: 900,
        sessionId: 'a03c33ce-a29f-4e32-8a49-8e0e710c6f87',
        generation: 2,
      }),
    );
    // After logout during refresh, the session should remain cleared
    // The refresh promise rejects because session was cleared, but session must not be resurrected
    await expect(pending).rejects.toMatchObject({ code: 'SESSION_INVALID' });
    expect(auth.getSessionIdentity()).toBeUndefined();
  });
});

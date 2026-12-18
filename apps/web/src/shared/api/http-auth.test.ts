import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, configureAuthentication, requestJson } from './http-client';
import { setSessionIdentity, clearSessionIdentity } from './session-identity';
const schema = z.object({ data: z.string() });
const unauthorized = () =>
  new Response(
    JSON.stringify({
      error: {
        code: 'SESSION_INVALID',
        message: 'Session ended',
        requestId: 'a03c33ce-a29f-4e32-8a49-8e0e710c6f87',
        details: [],
      },
    }),
    { status: 401 },
  );
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  clearSessionIdentity();
});
describe('authenticated HTTP boundary', () => {
  it('refreshes and retries a GET once while preserving caller headers', async () => {
    let access = 'first';
    const refresh = vi.fn(async () => {
      access = 'second';
    });
    configureAuthentication({
      prepare: async () => ({ accessToken: access }),
      refresh,
      revoked: vi.fn(),
    });
    setSessionIdentity({ sessionId: 'test-session', generation: 1 });
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: 'ok' })));
    vi.stubGlobal('fetch', fetch);
    expect(await requestJson('/users/me', schema, { headers: { 'X-Feature': 'value' } })).toEqual({
      data: 'ok',
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    const headers = fetch.mock.calls[1]![1].headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer second');
    expect(headers.get('X-Feature')).toBe('value');
  });
  it('never automatically replays an unsafe mutation', async () => {
    const refresh = vi.fn(),
      revoked = vi.fn();
    configureAuthentication({
      prepare: async () => ({ accessToken: 'access', csrfToken: 'csrf' }),
      refresh,
      revoked,
    });
    setSessionIdentity({ sessionId: 'test-session', generation: 1 });
    const fetch = vi.fn().mockResolvedValue(unauthorized());
    vi.stubGlobal('fetch', fetch);
    await expect(
      requestJson('/users/me', schema, { method: 'PATCH', body: '{}' }),
    ).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
    expect(revoked).toHaveBeenCalledTimes(1);
  });
  it('stops after a second 401', async () => {
    const revoked = vi.fn(),
      refresh = vi.fn();
    configureAuthentication({ prepare: async () => ({}), refresh, revoked });
    setSessionIdentity({ sessionId: 'test-session', generation: 1 });
    const fetch = vi.fn().mockImplementation(async () => unauthorized());
    vi.stubGlobal('fetch', fetch);
    await expect(requestJson('/users/me', schema)).rejects.toBeInstanceOf(ApiError);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(revoked).toHaveBeenCalledTimes(1);
  });
  it('keeps a deadline and AbortError while waiting for shared authentication', async () => {
    vi.useFakeTimers();
    configureAuthentication({
      prepare: () => new Promise(() => {}),
      refresh: vi.fn(),
      revoked: vi.fn(),
    });
    setSessionIdentity({ sessionId: 'test-session', generation: 1 });
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const deadline = requestJson('/users/me', schema, { timeoutMs: 25 });
    const assertion = expect(deadline).rejects.toMatchObject({ code: 'TIMEOUT' });
    await vi.advanceTimersByTimeAsync(30);
    await assertion;
    const controller = new AbortController();
    const pending = requestJson('/users/me', schema, { signal: controller.signal });
    controller.abort('custom');
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

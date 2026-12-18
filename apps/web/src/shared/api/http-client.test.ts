import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { requestJson } from './http-client';
import { parseWebEnvironment } from '@/shared/config/environment';
const requestId = '5589b1b5-bcd9-4119-9522-6bde56976013';
const abortableFetch = () =>
  vi.fn(
    (_url: string, options: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        options.signal?.addEventListener('abort', () => reject(options.signal?.reason), {
          once: true,
        });
      }),
  );
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe('HTTP boundary', () => {
  it('normalizes network failure without disclosing transport messages', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('private network details')));
    await expect(requestJson('/example', z.unknown())).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'NETWORK_ERROR',
      details: [],
    });
  });
  it('propagates cancellation as AbortError, independently of custom abort reasons', async () => {
    vi.stubGlobal('fetch', abortableFetch());
    const controller = new AbortController();
    const result = expect(
      requestJson('/example', z.unknown(), { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort(new Error('private reason'));
    await result;
  });
  it('does not send an already cancelled request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    controller.abort();
    await expect(
      requestJson('/example', z.unknown(), { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('distinguishes the configured timeout and clears its timer', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', abortableFetch());
    const result = expect(
      requestJson('/example', z.unknown(), { timeoutMs: 25 }),
    ).rejects.toMatchObject({ code: 'TIMEOUT', status: 0 });
    await vi.advanceTimersByTimeAsync(25);
    await result;
    expect(vi.getTimerCount()).toBe(0);
  });
  it('preserves user cancellation when a later timeout would have fired', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', abortableFetch());
    const controller = new AbortController();
    const result = expect(
      requestJson('/example', z.unknown(), { signal: controller.signal, timeoutMs: 25 }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await result;
    await vi.advanceTimersByTimeAsync(25);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('keeps cancellation semantics while reading the response body', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, options: RequestInit) =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            new Promise((_resolve, reject) => {
              options.signal?.addEventListener('abort', () => reject(options.signal?.reason));
              controller.abort();
            }),
        }),
      ),
    );
    await expect(
      requestJson('/example', z.unknown(), { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('validates external response data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ value: 'wrong' }))),
    );
    await expect(
      requestJson('/example', z.object({ value: z.number() }), { authenticated: false }),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });
  it('normalizes a malformed successful response without reflecting its body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private non-JSON body')));
    await expect(
      requestJson('/example', z.unknown(), { authenticated: false }),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
      message: 'INVALID_RESPONSE',
    });
  });
  it('preserves Headers and normalizes non-JSON proxy errors', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('<html>private error</html>', { status: 502 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      requestJson('/example', z.unknown(), {
        headers: new Headers({ 'X-Test': 'retained' }),
        authenticated: false,
      }),
    ).rejects.toMatchObject({ status: 502, code: 'HTTP_ERROR' });
    expect(fetchMock.mock.calls[0]?.[1].headers.get('X-Test')).toBe('retained');
    expect(fetchMock.mock.calls[0]?.[1].signal).toBeInstanceOf(AbortSignal);
  });
  it('exposes only validated public validation details, code and request ID', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_FAILED',
              message: 'private internal text',
              requestId,
              details: [{ path: 'displayName', message: 'Too short', input: 'private input' }],
              stack: 'private stack',
            },
          }),
          { status: 422 },
        ),
      ),
    );
    await expect(
      requestJson('/example', z.unknown(), { authenticated: false }),
    ).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_FAILED',
      message: 'VALIDATION_FAILED',
      requestId,
      details: [{ path: 'displayName', message: 'Too short' }],
    });
  });
  it('rejects malformed detail fields without reflecting the error body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_FAILED',
              message: 'private',
              requestId,
              details: [{ path: '<script>', message: 'private' }],
            },
          }),
          { status: 422 },
        ),
      ),
    );
    await expect(
      requestJson('/example', z.unknown(), { authenticated: false }),
    ).rejects.toMatchObject({
      code: 'HTTP_ERROR',
      details: [],
    });
  });
  it('rejects response content disguised as an unbounded machine code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: 'SELECT private content', message: 'private', requestId, details: [] },
          }),
          { status: 500 },
        ),
      ),
    );
    await expect(
      requestJson('/example', z.unknown(), { authenticated: false }),
    ).rejects.toMatchObject({
      code: 'HTTP_ERROR',
      message: 'HTTP_ERROR',
    });
  });
  it('handles HTTP 204 and removes the timeout after success', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(
      requestJson('/example', z.undefined(), { authenticated: false }),
    ).resolves.toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('rejects unsafe public URLs', () => {
    for (const url of [
      'javascript:alert(1)',
      '//untrusted.example',
      'https://user:secret@example.com',
    ])
      expect(() => parseWebEnvironment({ VITE_API_URL: url })).toThrow();
    expect(parseWebEnvironment({}).VITE_API_URL).toBe('/api/v1');
  });
});

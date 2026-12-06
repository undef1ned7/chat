import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { requestJson } from './http-client';
import { parseWebEnvironment } from '@/shared/config/environment';
afterEach(() => vi.unstubAllGlobals());
describe('HTTP boundary', () => {
  it('validates external response data and propagates cancellation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ value: 'wrong' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    await expect(
      requestJson('/example', z.object({ value: z.number() }), { signal: controller.signal }),
    ).rejects.toThrow();
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      signal: controller.signal,
      credentials: 'include',
    });
  });
  it('preserves Headers inputs and normalizes proxy HTML errors', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('<html>Unavailable</html>', { status: 502 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      requestJson('/example', z.unknown(), { headers: new Headers({ 'X-Test': 'retained' }) }),
    ).rejects.toMatchObject({ status: 502, code: 'HTTP_ERROR' });
    expect(fetchMock.mock.calls[0]?.[1].headers.get('X-Test')).toBe('retained');
  });
  it('normalizes server errors without leaking transport bodies', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'DENIED',
              message: 'Denied',
              requestId: '5589b1b5-bcd9-4119-9522-6bde56976013',
              details: [],
            },
          }),
          { status: 403 },
        ),
      ),
    );
    await expect(requestJson('/example', z.unknown())).rejects.toMatchObject({
      status: 403,
      code: 'DENIED',
    });
  });
  it('rejects non-HTTP and protocol-relative public URLs', () => {
    for (const url of [
      'javascript:alert(1)',
      '//untrusted.example',
      'https://user:secret@example.com',
    ])
      expect(() => parseWebEnvironment({ VITE_API_URL: url })).toThrow();
    expect(parseWebEnvironment({}).VITE_API_URL).toBe('/api/v1');
  });
});

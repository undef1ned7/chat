import { HttpException, type ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { z } from 'zod';
import { DomainError } from './domain-error';
import { ApiResponseInterceptor, normalizeHttpError } from './http';
import { respond, respondPage } from './http-result';
const context = (statusCode = 200) =>
  ({ switchToHttp: () => ({ getResponse: () => ({ statusCode }) }) }) as ExecutionContext;
describe('explicit HTTP response envelopes', () => {
  const interceptor = new ApiResponseInterceptor();
  const render = (value: unknown, status = 200) =>
    lastValueFrom(interceptor.intercept(context(status), { handle: () => of(value) }));
  it('supports explicit data, pages and raw data without property heuristics', async () => {
    expect(await render(respond({ id: 'one' }))).toEqual({ data: { id: 'one' } });
    const meta = { nextCursor: null, hasMore: false, limit: 50 };
    expect(await render(respondPage([{ id: 'one' }], meta))).toEqual({
      data: [{ id: 'one' }],
      meta,
    });
    expect(await render({ data: 'domain field' })).toEqual({ data: { data: 'domain field' } });
  });
  it('keeps 204 empty and does not wrap thrown failures', async () => {
    expect(await render(respond('ignored'), 204)).toBeUndefined();
    const error = new DomainError({ status: 409, code: 'RESOURCE_CONFLICT', message: 'Conflict' });
    await expect(
      lastValueFrom(interceptor.intercept(context(), { handle: () => throwError(() => error) })),
    ).rejects.toBe(error);
  });
});
describe('safe domain error normalization', () => {
  it('preserves explicit public codes, statuses and validation details', () => {
    expect(
      normalizeHttpError(
        new DomainError({
          status: 409,
          code: 'RESOURCE_CONFLICT',
          message: 'Resource already exists',
          details: [{ path: 'name', message: 'Already used' }],
        }),
      ),
    ).toEqual({
      status: 409,
      code: 'RESOURCE_CONFLICT',
      message: 'Resource already exists',
      details: [{ path: 'name', message: 'Already used' }],
    });
  });
  it('maps Zod issues without echoing custom internal messages or inputs', () => {
    const result = z.object({ name: z.string().min(2, 'SQL secret') }).safeParse({ name: '' });
    if (result.success) throw new Error('Expected validation failure');
    expect(normalizeHttpError(result.error)).toEqual({
      status: 422,
      code: 'VALIDATION_FAILED',
      message: 'Validation failed',
      details: [{ path: 'name', message: 'Value is below the minimum' }],
    });
  });
  it.each([
    new Error('SQL password=secret'),
    new HttpException('SQL secret', 500),
    new HttpException({ message: 'secret', stack: 'secret' }, 400),
    'private string',
  ])('never reflects unknown or framework exception internals', (error) => {
    const result = normalizeHttpError(error);
    expect(JSON.stringify(result)).not.toMatch(/SQL|secret|private|stack/);
    expect(result.status).toBe(error instanceof HttpException ? error.getStatus() : 500);
  });
});

import { describe, expect, it } from 'vitest';
import { decimalCounterSchema, apiErrorSchema, readinessResponseSchema } from './index';
describe('transport contracts', () => {
  it('keeps counters beyond Number precision as canonical decimal strings', () => {
    expect(decimalCounterSchema.parse('9007199254740993')).toBe('9007199254740993');
    for (const value of [1, '-1', '01', '1.5', ''])
      expect(decimalCounterSchema.safeParse(value).success).toBe(false);
  });
  it('requires a correlated error and validates dependency status', () => {
    expect(apiErrorSchema.safeParse({ error: { code: 'ERROR', message: 'Error' } }).success).toBe(
      false,
    );
    expect(
      readinessResponseSchema.parse({
        data: { status: 'unavailable', dependencies: { database: 'down' } },
      }).data.status,
    ).toBe('unavailable');
  });
});

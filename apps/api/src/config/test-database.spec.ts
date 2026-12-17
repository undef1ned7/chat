import {
  validateIsolatedDatabase,
  validateTestDatabase,
} from '../../test/support/database-safety.cjs';
const valid = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://user:pass@localhost:5433/relay',
  TEST_DATABASE_URL: 'postgresql://user:pass@localhost:5433/relay_test',
};
describe('integration database safety', () => {
  it('requires an explicitly selected dedicated local test database', () => {
    expect(validateTestDatabase(valid)).toBe(valid.TEST_DATABASE_URL);
  });
  it.each([
    { NODE_ENV: 'production' },
    { NODE_ENV: undefined },
    { TEST_DATABASE_URL: undefined },
    { TEST_DATABASE_URL: valid.DATABASE_URL },
    { DATABASE_URL: valid.TEST_DATABASE_URL },
    { DATABASE_URL: 'postgresql://other:pass@127.0.0.1:5433/relay_test' },
    { TEST_DATABASE_URL: 'postgresql://user:pass@production.example/relay_test' },
    { TEST_DATABASE_URL: valid.TEST_DATABASE_URL + '?schema=public' },
    { TEST_DATABASE_URL: 'not-a-url' },
  ])('blocks unsafe configuration before any database access: %o', (changes) => {
    expect(() => validateTestDatabase({ ...valid, ...changes })).toThrow();
  });
  it('rejects direct Jest use against the base or application database', () => {
    expect(() => validateIsolatedDatabase(valid)).toThrow('isolated database');
    const run = {
      ...valid,
      DATABASE_URL: `postgresql://user:pass@localhost:5433/relay_test_run_${'a'.repeat(32)}`,
    };
    expect(() => validateIsolatedDatabase(run)).not.toThrow();
    expect(() =>
      validateIsolatedDatabase({ ...run, DATABASE_URL: run.DATABASE_URL.replace('5433', '5432') }),
    ).toThrow();
  });
});

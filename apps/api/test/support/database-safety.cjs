/** @typedef {Record<string, string | undefined>} TestEnvironment */
/** @param {string} value @returns {URL} */
const databaseTarget = (value) => {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Invalid test database configuration');
  }
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !/^\/[a-z][a-z0-9_]*$/.test(url.pathname)
  )
    throw new Error('Invalid test database configuration');
  return url;
};
/** @param {URL} a @param {URL} b */
const sameServer = (a, b) => a.hostname === b.hostname && (a.port || '5432') === (b.port || '5432');
/** @param {TestEnvironment} environment @returns {string} */
function validateTestDatabase(environment) {
  if (environment.NODE_ENV !== 'test') throw new Error('Integration tests require NODE_ENV=test');
  if (!environment.TEST_DATABASE_URL)
    throw new Error('Integration tests require explicit TEST_DATABASE_URL');
  const test = databaseTarget(environment.TEST_DATABASE_URL);
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(test.hostname) ||
    !test.pathname.endsWith('_test') ||
    test.search ||
    test.hash
  )
    throw new Error(
      'TEST_DATABASE_URL must target a local dedicated *_test database without query parameters',
    );
  if (environment.DATABASE_URL) {
    const main = databaseTarget(environment.DATABASE_URL);
    const localAlias = ['localhost', '127.0.0.1', '[::1]'].includes(main.hostname);
    if (
      (sameServer(main, test) || (localAlias && (main.port || '5432') === (test.port || '5432'))) &&
      main.pathname === test.pathname
    )
      throw new Error('Test database must differ from the application database');
  }
  return test.href;
}
/** @param {TestEnvironment} environment @returns {void} */
function validateIsolatedDatabase(environment) {
  const base = new URL(validateTestDatabase({ ...environment, DATABASE_URL: undefined }));
  if (!environment.DATABASE_URL)
    throw new Error('Integration tests must be started by the isolated runner');
  const run = databaseTarget(environment.DATABASE_URL);
  if (
    !sameServer(base, run) ||
    !/^\/relay_test_run_[a-f0-9]{32}$/.test(run.pathname) ||
    run.search ||
    run.hash ||
    run.username !== base.username ||
    run.password !== base.password
  )
    throw new Error('Integration tests must use their runner-owned isolated database');
}

module.exports = { validateTestDatabase, validateIsolatedDatabase };

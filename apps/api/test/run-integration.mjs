import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { spawn } from 'node:child_process';
import pg from 'pg';
import { validateTestDatabase } from './support/database-safety.cjs';
if (existsSync('../../.env')) process.loadEnvFile('../../.env');
let child;
let interrupted = false;
let apiProcess;
const onSignal = () => {
  interrupted = true;
  child?.kill('SIGTERM');
  apiProcess?.kill('SIGTERM');
};
async function run(command, args, env) {
  if (interrupted) throw new Error('Integration run interrupted');
  await new Promise((resolve, reject) => {
    child = spawn(command, args, { env, stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code) =>
      code === 0 ? resolve() : reject(new Error('Integration command failed')),
    );
  });
}
async function main() {
  const baseUrl = validateTestDatabase(process.env);
  const name = `relay_test_run_${randomUUID().replaceAll('-', '')}`;
  const runUrl = new URL(baseUrl);
  runUrl.pathname = `/${name}`;
  const admin = new pg.Client({ connectionString: baseUrl, connectionTimeoutMillis: 3000 });
  let created = false;
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
  try {
    await admin.connect();
    await admin.query(`CREATE DATABASE "${name}"`);
    created = true;
    if (process.argv.includes('--fail-after-create'))
      throw new Error('Integration fault injected after database creation');
    const env = {
      ...process.env,
      DATABASE_URL: runUrl.href,
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    };
    await run('pnpm', ['db:generate'], env);
    await run('pnpm', ['--filter', '@relay/contracts', 'build'], env);
    await run('pnpm', ['db:migrate:deploy'], env);
    if (process.argv.includes('--e2e')) {
      await run('pnpm', ['build'], env);
      const server = createServer();
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = server.address();
      if (!address || typeof address === 'string')
        throw new Error('Integration API port allocation failed');
      const port = address.port;
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      const apiEnv = {
        ...env,
        APP_PORT: String(port),
        APP_URL: 'http://127.0.0.1:4173',
        CORS_ORIGINS: 'http://127.0.0.1:4173,http://localhost:5173',
        LOG_LEVEL: 'silent',
      };
      apiProcess = spawn(process.execPath, ['dist/main.js'], {
        env: apiEnv,
        stdio: ['ignore', 'ignore', 'inherit'],
      });
      let ready = false;
      for (let attempt = 0; attempt < 100; attempt++) {
        if (interrupted || apiProcess.exitCode !== null) break;
        try {
          const response = await fetch(`http://127.0.0.1:${port}/health/ready`, {
            signal: AbortSignal.timeout(1000),
          });
          if (response.ok) {
            ready = true;
            break;
          }
        } catch {
          // The child may still be binding its listening socket.
        }
        await delay(100);
      }
      if (!ready) throw new Error('Integration E2E API did not become ready');
      await run('pnpm', ['--dir', '../..', 'exec', 'playwright', 'test'], {
        ...apiEnv,
        API_PROXY_TARGET: `http://127.0.0.1:${port}`,
      });
    } else {
      await run(
        'pnpm',
        [
          'exec',
          'node',
          '--experimental-vm-modules',
          'node_modules/jest/bin/jest.js',
          '--config',
          'jest.integration.config.mjs',
          '--runInBand',
        ],
        env,
      );
    }
  } finally {
    if (apiProcess && apiProcess.exitCode === null) {
      apiProcess.kill('SIGTERM');
      await Promise.race([new Promise((resolve) => apiProcess.once('exit', resolve)), delay(3000)]);
      if (apiProcess.exitCode === null) apiProcess.kill('SIGKILL');
    }
    try {
      if (created) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
    } finally {
      await admin.end();
      process.off('SIGINT', onSignal);
      process.off('SIGTERM', onSignal);
    }
  }
}
void main().catch((error) => {
  const safe =
    error instanceof Error &&
    /^(Integration|Invalid test|Test database|TEST_DATABASE_URL)/.test(error.message)
      ? error.message
      : 'Integration runner failed; verify the dedicated test database and CREATEDB permission';
  process.stderr.write(`${safe}\n`);
  process.exitCode = 1;
});

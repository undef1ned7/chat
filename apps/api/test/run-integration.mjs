import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import pg from 'pg';
import { validateTestDatabase } from './support/database-safety.cjs';
if (existsSync('../../.env')) process.loadEnvFile('../../.env');
let child;
let interrupted = false;
const onSignal = () => {
  interrupted = true;
  child?.kill('SIGTERM');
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
    const env = { ...process.env, DATABASE_URL: runUrl.href };
    await run('pnpm', ['db:generate'], env);
    await run('pnpm', ['--filter', '@relay/contracts', 'build'], env);
    await run('pnpm', ['db:migrate:deploy'], env);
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
  } finally {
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

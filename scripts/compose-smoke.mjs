import { randomBytes } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
const exec = promisify(execFile);
const project = `relay-smoke-${randomBytes(6).toString('hex')}`;
const password = randomBytes(32).toString('hex');
const directory = await mkdtemp(join(tmpdir(), 'relay-compose-'));
const envFile = join(directory, 'smoke.env');
const env = {
  ...process.env,
  POSTGRES_USER: 'relay_smoke',
  POSTGRES_DB: 'relay_smoke',
  POSTGRES_PASSWORD: password,
  POSTGRES_PORT: '0',
  WEB_PORT: '0',
  CORS_ORIGINS: 'https://relay.example',
  APP_URL: 'https://relay.example',
  COMPOSE_APP_URL: 'https://relay.example',
  API_NODE_ENV: 'production',
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  MAILPIT_SMTP_PORT: '0',
  MAILPIT_UI_PORT: '0',
};
const args = ['compose', '--env-file', envFile, '--project-name', project];
await writeFile(envFile, '', { mode: 0o600 });
let activeChild;
let cleaning = false;
const interrupted = new AbortController();
const onSignal = () => {
  if (cleaning || interrupted.signal.aborted) return;
  interrupted.abort();
  activeChild?.kill('SIGTERM');
};
process.on('SIGINT', onSignal);
process.on('SIGTERM', onSignal);
const compose = (...command) => {
  const operation = exec('docker', [...args, ...command], { env, maxBuffer: 16 * 1024 * 1024 });
  activeChild = operation.child;
  return operation;
};
try {
  console.log(`Compose smoke project: ${project}`);
  await compose('up', '--build', '-d', '--wait', '--wait-timeout', '120');
  if (process.argv.includes('--fail-after-start'))
    throw new Error('Injected smoke failure after startup');
  const { stdout } = await compose('port', 'web', '8080');
  const origin = `http://${stdout.trim()}`;
  for (const endpoint of ['/', '/health/live', '/health/ready']) {
    const response = await fetch(`${origin}${endpoint}`, {
      signal: AbortSignal.any([AbortSignal.timeout(5000), interrupted.signal]),
    });
    if (!response.ok) throw new Error(`Smoke ${endpoint}: HTTP ${response.status}`);
    if (endpoint === '/') {
      if (!(await response.text()).includes('<div id="root">'))
        throw new Error('Missing frontend document');
    } else {
      const body = await response.json();
      if (
        body.data?.status !== 'ok' ||
        (endpoint.endsWith('ready') && body.data?.dependencies?.database !== 'up')
      )
        throw new Error('Unexpected health response');
    }
  }
  console.log('Compose frontend/liveness/readiness: PASS');
} catch (error) {
  process.exitCode = 1;
  const logs = await compose('logs', '--no-color', '--tail', '25').catch(() => ({
    stdout: 'Container logs unavailable',
  }));
  console.error(
    String(error instanceof Error ? error.message : 'Compose smoke failed').replaceAll(
      password,
      '[REDACTED]',
    ),
  );
  console.error(logs.stdout.replaceAll(password, '[REDACTED]'));
} finally {
  cleaning = true;
  try {
    await compose('down', '--volumes', '--remove-orphans', '--rmi', 'local');
    console.log(`Compose cleanup: ${project}`);
  } catch {
    process.exitCode = 1;
    console.error(`Compose cleanup failed for ${project}; inspect this isolated project manually`);
  } finally {
    await rm(directory, { recursive: true, force: true });
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
  }
}

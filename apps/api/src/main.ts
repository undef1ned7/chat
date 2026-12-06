import { ConfigService } from '@nestjs/config';
import { createApp } from './create-app';
import type { Environment } from './config/environment';
async function bootstrap(): Promise<void> {
  const app = await createApp();
  const config = app.get(ConfigService<Environment, true>);
  await app.listen(config.get('APP_PORT'), '0.0.0.0');
}
void bootstrap().catch(() => {
  process.stderr.write('API startup failed; check configuration and dependencies.\n');
  process.exitCode = 1;
});

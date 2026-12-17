import { ConfigService } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { apiErrorSchema, livenessResponseSchema, readinessResponseSchema } from '@relay/contracts';
import { createApp } from '../src/create-app';
import { DatabaseService } from '../src/infrastructure/database/database.service';
import type { Environment } from '../src/config/environment';
describe('HTTP health with PostgreSQL', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp();
    await app.init();
    expect(await app.get(DatabaseService).isAvailable()).toBe(true);
    const rows = await app.get(DatabaseService).$queryRaw<
      { current_database: string }[]
    >`SELECT current_database()`;
    expect(rows[0]?.current_database).toMatch(/^relay_test_run_[a-f0-9]{32}$/);
  });
  afterAll(async () => {
    await app?.close();
  });
  it('serves liveness and readiness with shared response contracts and request IDs', async () => {
    const live = await request(app.getHttpServer()).get('/health/live').expect(200);
    expect(livenessResponseSchema.parse(live.body).data.status).toBe('ok');
    expect(live.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(live.headers['x-content-type-options']).toBe('nosniff');
    const ready = await request(app.getHttpServer()).get('/health/ready').expect(200);
    expect(readinessResponseSchema.parse(ready.body).data.dependencies.database).toBe('up');
  });
  it('normalizes unknown routes and enforces the CORS allowlist', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/missing').expect(404);
    expect(apiErrorSchema.parse(response.body).error.requestId).toBe(
      response.headers['x-request-id'],
    );
    const outside = await request(app.getHttpServer())
      .get('/missing')
      .set('X-Request-Id', 'untrusted-id')
      .expect(404);
    expect(apiErrorSchema.parse(outside.body).error.requestId).toBe(
      outside.headers['x-request-id'],
    );
    expect(outside.headers['x-request-id']).not.toBe('untrusted-id');
    const allowed = await request(app.getHttpServer())
      .get('/health/live')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const denied = await request(app.getHttpServer())
      .get('/health/live')
      .set('Origin', 'https://untrusted.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('reports an actual unreachable database as 503 while liveness stays available', async () => {
    const originalUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://unavailable:unavailable@127.0.0.1:1/unavailable';
    let unavailable: INestApplication | undefined;
    try {
      unavailable = await createApp();
      await unavailable.init();
      expect(unavailable.get(ConfigService<Environment, true>).get('DATABASE_URL')).toContain(
        ':1/',
      );
      const ready = await request(unavailable.getHttpServer()).get('/health/ready').expect(503);
      expect(readinessResponseSchema.parse(ready.body).data.dependencies.database).toBe('down');
      await request(unavailable.getHttpServer()).get('/health/live').expect(200);
    } finally {
      await unavailable?.close();
      process.env.DATABASE_URL = originalUrl;
    }
  });
  it('exposes documented health schemas in development/test', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    expect(response.body.paths['/health/ready'].get.responses['503']).toBeDefined();
  });
});

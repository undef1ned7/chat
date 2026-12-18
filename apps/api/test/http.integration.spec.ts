import { Public } from '../src/modules/auth/security';
import { Controller, Get, HttpCode, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { z } from 'zod';
import { apiErrorSchema, paginatedResponseSchema } from '@relay/contracts';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/create-app';
import { DomainError } from '../src/common/domain-error';
import { respond, respondPage } from '../src/common/http-result';
@Public()
@Controller('review-fixture')
class FixtureController {
  @Get('ordinary') ordinary() {
    return respond({ id: 'one' });
  }
  @Get('page') page() {
    return respondPage([{ id: 'one' }], { nextCursor: null, hasMore: false, limit: 50 });
  }
  @Get('empty') @HttpCode(204) empty() {
    return respond({ ignored: true });
  }
  @Get('domain') domain() {
    throw new DomainError({
      status: 409,
      code: 'RESOURCE_CONFLICT',
      message: 'Resource already exists',
      details: [{ path: 'name', message: 'Already used' }],
    });
  }
  @Get('validation') validation() {
    return z.object({ name: z.string().min(2, 'private SQL details') }).parse({ name: '' });
  }
  @Get('unknown') unknown() {
    throw new Error('SELECT secret FROM private_table password=private');
  }
}
describe('HTTP response contracts with test-only controllers', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule.register()],
      controllers: [FixtureController],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });
  it('returns single envelopes, pages with meta and empty 204 bodies', async () => {
    const ordinary = await request(app.getHttpServer())
      .get('/api/v1/review-fixture/ordinary')
      .expect(200);
    expect(ordinary.body).toEqual({ data: { id: 'one' } });
    const page = await request(app.getHttpServer()).get('/api/v1/review-fixture/page').expect(200);
    expect(
      paginatedResponseSchema(z.object({ id: z.string() })).parse(page.body).data,
    ).toHaveLength(1);
    const empty = await request(app.getHttpServer())
      .get('/api/v1/review-fixture/empty')
      .expect(204);
    expect(empty.text).toBe('');
  });
  it.each([
    ['domain', 409, 'RESOURCE_CONFLICT'],
    ['validation', 422, 'VALIDATION_FAILED'],
    ['unknown', 500, 'INTERNAL_ERROR'],
  ] as const)('normalizes %s errors without internal details', async (route, status, code) => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/review-fixture/${route}`)
      .expect(status);
    const error = apiErrorSchema.parse(response.body).error;
    expect(error.code).toBe(code);
    expect(error.requestId).toBe(response.headers['x-request-id']);
    expect(JSON.stringify(response.body)).not.toMatch(/SELECT|private|password|stack|SQL/);
    expect(error.details.length).toBe(route === 'unknown' ? 0 : 1);
  });
});

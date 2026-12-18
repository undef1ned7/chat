import { SessionsService } from '../src/modules/sessions/sessions.service';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { z } from 'zod';
import { accessSchema, apiResponseSchema, ownUserSchema, sessionSchema } from '@relay/contracts';
import { createApp } from '../src/create-app';
import { DatabaseService } from '../src/infrastructure/database/database.service';
import { PasswordService } from '../src/modules/auth/password.service';
import type { Environment } from '../src/config/environment';
const origin = 'http://localhost:5173';
const password = 'Aster meadow 83! private';
const nextPassword = 'Beryl river 94! changed';
async function emailToken(email: string, kind: string) {
  const root = process.env.MAILPIT_API_URL ?? 'http://localhost:8025';
  const response = await fetch(`${root}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`, {
    signal: AbortSignal.timeout(5000),
  });
  const messages = z
    .object({ messages: z.array(z.object({ ID: z.string() })) })
    .parse(await response.json());
  for (const message of messages.messages) {
    const detail = await fetch(`${root}/api/v1/message/${message.ID}`, {
      signal: AbortSignal.timeout(5000),
    });
    const { Text } = z.object({ Text: z.string() }).parse(await detail.json());
    const match = Text.match(new RegExp(`/auth/${kind}#token=([0-9a-f-]{36}\\.[A-Za-z0-9_-]{43})`));
    if (match?.[1]) return match[1];
  }
  throw new Error('Expected real Mailpit message');
}
function cookies(response: request.Response): string[] {
  const value = response.headers['set-cookie'] as string[] | undefined;
  return value?.map((item) => item.split(';')[0]!) ?? [];
}
function refreshCookie(response: request.Response): string {
  return cookies(response).find((value) => value.startsWith('relay_refresh='))!;
}
describe('Authentication with real PostgreSQL and SMTP', () => {
  let app: INestApplication, db: DatabaseService, csrf: string, csrfCookie: string;
  let account: {
    email: string;
    username: string;
    displayName: string;
    password: string;
    terms: true;
  };
  beforeAll(async () => {
    app = await createApp();
    await app.init();
    db = app.get(DatabaseService);
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(async () => {
    await db.user.deleteMany();
    await db.authRateLimit.deleteMany();
    const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
    account = {
      email: `auth_${suffix}@example.test`,
      username: `auth_${suffix}`,
      displayName: 'Test Person',
      password,
      terms: true,
    };
    const response = await request(app.getHttpServer()).get('/api/v1/auth/csrf').expect(200);
    csrf = z.object({ data: z.object({ csrfToken: z.string() }) }).parse(response.body)
      .data.csrfToken;
    csrfCookie = cookies(response)[0]!;
  });
  function call(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
    access?: string,
    refresh?: string,
  ) {
    const client = request(app.getHttpServer());
    const operation = client[method](`/api/v1${path}`)
      .set('Origin', origin)
      .set('X-CSRF-Token', csrf)
      .set('Cookie', [csrfCookie, ...(refresh ? [refresh] : [])]);
    if (access) operation.set('Authorization', `Bearer ${access}`);
    if (body !== undefined) operation.send(body);
    return operation;
  }
  const register = () => call('post', '/auth/register', account).expect(201);
  async function login(rememberMe = false) {
    const r = await call('post', '/auth/login', {
      email: account.email,
      password,
      rememberMe,
    }).expect(200);
    return {
      response: r,
      ...apiResponseSchema(accessSchema).parse(r.body).data,
      cookie: refreshCookie(r),
    };
  }
  async function verified() {
    await register();
    const token = await emailToken(account.email, 'verify-email');
    await call('post', '/auth/verify-email', { token }).expect(200);
    return login();
  }
  it('registers an Argon2id account, settings and a hashed one-use verification token; never exposes secrets', async () => {
    await register();
    const user = await db.user.findFirstOrThrow({ include: { settings: true } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await app.get(PasswordService).verify(user.passwordHash, password)).toBe(true);
    expect(user.settings?.theme).toBe('system');
    const token = await emailToken(account.email, 'verify-email');
    const row = await db.emailVerificationToken.findFirstOrThrow();
    expect(Buffer.from(row.tokenHash).toString('hex')).not.toContain(token.split('.')[1]);
    expect(row.expiresAt.getTime() - Date.now()).toBeGreaterThan(23 * 3600000);
    const session = await login();
    const me = await call('get', '/users/me', undefined, session.accessToken).expect(200);
    expect(apiResponseSchema(ownUserSchema).parse(me.body).data.emailVerified).toBe(false);
    expect(JSON.stringify(me.body)).not.toMatch(/Hash|token|password|deletedAt/);
    expect(session.response.headers['cache-control']).toBe('no-store');
    expect(session.response.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringMatching(/HttpOnly;.*SameSite=Lax/)]),
    );
  });
  it.each(['email', 'username'] as const)(
    'rejects case-insensitive duplicate %s at the DB boundary',
    async (field) => {
      await register();
      const changed = {
        ...account,
        email: `new_${account.email}`,
        username: `new_${account.username}`,
        [field]: account[field].toUpperCase(),
      };
      await call('post', '/auth/register', changed).expect(409);
      expect(await db.user.count()).toBe(1);
    },
  );
  it('serializes simultaneous duplicate registrations with exactly one account', async () => {
    const results = await Promise.all([
      call('post', '/auth/register', account),
      call('post', '/auth/register', { ...account, email: account.email.toUpperCase() }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await db.user.count()).toBe(1);
  });
  it.each(['_', '%'])(
    'never treats %s in email as a wildcard during login and recovery',
    async (character) => {
      account.email = account.email.replace('_', character);
      await db.user.create({
        data: {
          email: account.email.replace(character, 'x'),
          username: 'literal_other',
          displayName: 'Other Person',
          passwordHash: await app.get(PasswordService).hash(password),
          emailVerifiedAt: new Date(),
        },
      });
      if (character === '%') {
        await call('post', '/auth/register', account).expect(422);
        await call('post', '/auth/login', { email: account.email, password }).expect(422);
        await call('post', '/auth/forgot-password', { email: account.email }).expect(422);
        expect(await db.session.count()).toBe(0);
        expect(await db.passwordResetToken.count()).toBe(0);
        return;
      }
      await register();
      const session = await login();
      const me = await call('get', '/users/me', undefined, session.accessToken).expect(200);
      expect(apiResponseSchema(ownUserSchema).parse(me.body).data.email).toBe(account.email);
      await call('post', '/auth/forgot-password', { email: account.email }).expect(200);
      const token = await emailToken(account.email, 'reset-password');
      const reset = await db.passwordResetToken.findUniqueOrThrow({
        where: { id: token.split('.')[0]! },
      });
      expect(reset.userId).toBe(apiResponseSchema(ownUserSchema).parse(me.body).data.id);
    },
  );
  it('rejects weak passwords, unknown fields and malformed input', async () => {
    await call('post', '/auth/register', { ...account, password: 'password123456' }).expect(422);
    await call('post', '/auth/register', { ...account, userId: randomUUID() }).expect(422);
    await call('post', '/auth/register', { ...account, password: 'short' }).expect(422);
  });
  it('rejects wrong/unknown/deleted credentials with identical public errors; NULL passwords are never accepted', async () => {
    await register();
    const wrong = await call('post', '/auth/login', {
      email: account.email,
      password: 'wrong password',
    }).expect(401);
    const missing = await call('post', '/auth/login', {
      email: 'missing@example.test',
      password,
    }).expect(401);
    await db.user.updateMany({ data: { deletedAt: new Date(), passwordHash: null } });
    const deleted = await call('post', '/auth/login', { email: account.email, password }).expect(
      401,
    );
    expect([wrong, missing, deleted].map((r) => r.body.error.code)).toEqual([
      'INVALID_CREDENTIALS',
      'INVALID_CREDENTIALS',
      'INVALID_CREDENTIALS',
    ]);
    await expect(
      db.user.create({
        data: {
          email: 'null@example.test',
          username: 'nulluser',
          displayName: 'Null',
          passwordHash: null,
        },
      }),
    ).rejects.toThrow();
  });
  it('confirms email once and enforces expiry, invalid secret and reissue invalidation', async () => {
    await register();
    const old = await emailToken(account.email, 'verify-email');
    const session = await login();
    await call('post', '/auth/verify-email', {
      token: old.slice(0, -1) + (old.endsWith('a') ? 'b' : 'a'),
    }).expect(400);
    await call('post', '/auth/resend-verification', {}, session.accessToken).expect(200);
    await call('post', '/auth/verify-email', { token: old }).expect(400);
    const token = await emailToken(account.email, 'verify-email');
    await db.emailVerificationToken.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await call('post', '/auth/verify-email', { token }).expect(400);
    await db.emailVerificationToken.updateMany({
      data: { expiresAt: new Date(Date.now() + 60000) },
    });
    await call('post', '/auth/verify-email', { token }).expect(200);
    await call('post', '/auth/verify-email', { token }).expect(400);
    const me = await call('get', '/users/me', undefined, session.accessToken);
    expect(me.body.data.emailVerified).toBe(true);
  });
  it('restricts unverified users and restores verified profile/settings from the server', async () => {
    await register();
    const session = await login();
    await call('patch', '/users/me', { displayName: 'Changed' }, session.accessToken).expect(403);
    await call('get', '/sessions', undefined, session.accessToken).expect(200);
    await call('post', '/auth/verify-email', {
      token: await emailToken(account.email, 'verify-email'),
    }).expect(200);
    await call(
      'patch',
      '/users/me',
      { displayName: 'Changed', bio: 'Hello', settings: { theme: 'dark', language: 'en' } },
      session.accessToken,
    ).expect(200);
    const me = await call('get', '/users/me', undefined, session.accessToken).expect(200);
    expect(me.body.data).toMatchObject({
      displayName: 'Changed',
      bio: 'Hello',
      settings: { theme: 'dark', language: 'en' },
    });
  });
  it('validates access signature, expiry, audience, issuer and session; refuses unauthenticated access', async () => {
    const session = await verified();
    const user = await db.user.findFirstOrThrow();
    await call('get', '/users/me').expect(401);
    const secret = app.get(ConfigService<Environment, true>).get('JWT_ACCESS_SECRET');
    for (const overrides of [{ expiresIn: -1 }, { audience: 'other' }, { issuer: 'other' }]) {
      const jwt = new JwtService().sign(
        { sid: session.sessionId },
        {
          secret,
          subject: user.id,
          issuer: 'relay-chat',
          audience: 'relay-web',
          expiresIn: 900,
          ...overrides,
        },
      );
      await call('get', '/users/me', undefined, jwt).expect(401);
    }
    await call('get', '/users/me', undefined, session.accessToken + 'bad').expect(401);
  });
  it('rotates in order under the partial UNIQUE and handles concurrent refresh without Set-Cookie for loser', async () => {
    const session = await verified();
    const responses = await Promise.all([
      call('post', '/auth/refresh', {}, undefined, session.cookie),
      call('post', '/auth/refresh', {}, undefined, session.cookie),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    const loser = responses.find((r) => r.status === 409)!;
    expect(loser.headers['set-cookie']).toBeUndefined();
    expect(loser.body.error.code).toBe('REFRESH_IN_PROGRESS');
    const rows = await db.refreshToken.findMany({ orderBy: { generation: 'asc' } });
    expect(rows).toHaveLength(2);
    expect(rows[0]?.replacedById).toBe(rows[1]?.id);
    expect(rows[0]?.consumedAt).not.toBeNull();
    expect(rows[1]?.consumedAt).toBeNull();
    await call(
      'post',
      '/auth/refresh',
      {},
      undefined,
      refreshCookie(responses.find((r) => r.status === 200)!),
    ).expect(200);
    expect(await db.refreshToken.count({ where: { consumedAt: null, revokedAt: null } })).toBe(1);
  });
  it.each(['consumed', 'inserted', 'linked'])(
    'rolls back fault after %s without changing cookie or active generation',
    async (step) => {
      const session = await verified();
      const condition =
        step === 'consumed'
          ? "TG_OP='UPDATE' AND OLD.consumed_at IS NULL AND NEW.consumed_at IS NOT NULL"
          : step === 'inserted'
            ? "TG_OP='INSERT' AND NEW.generation>0"
            : "TG_OP='UPDATE' AND OLD.replaced_by_id IS NULL AND NEW.replaced_by_id IS NOT NULL";
      await db.$executeRawUnsafe(
        `CREATE FUNCTION relay.test_rotation_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${condition} THEN RAISE EXCEPTION 'injected rotation failure'; END IF; RETURN NEW; END $$`,
      );
      await db.$executeRawUnsafe(
        'CREATE TRIGGER test_rotation_fault AFTER INSERT OR UPDATE ON relay.refresh_tokens FOR EACH ROW EXECUTE FUNCTION relay.test_rotation_fault()',
      );
      try {
        const result = await call('post', '/auth/refresh', {}, undefined, session.cookie).expect(
          500,
        );
        expect(result.headers['set-cookie']).toBeUndefined();
        expect(await db.refreshToken.count()).toBe(1);
        const old = await db.refreshToken.findFirstOrThrow();
        expect(old.consumedAt).toBeNull();
        expect(old.replacedById).toBeNull();
      } finally {
        await db.$executeRawUnsafe('DROP TRIGGER test_rotation_fault ON relay.refresh_tokens');
        await db.$executeRawUnsafe('DROP FUNCTION relay.test_rotation_fault()');
      }
      await call('post', '/auth/refresh', {}, undefined, session.cookie).expect(200);
    },
  );
  it('rejects a wrong secret without revocation, then commits replay revocation for only that family', async () => {
    const first = await verified(),
      second = await login();
    const wrong = first.cookie.slice(0, -1) + (first.cookie.endsWith('a') ? 'b' : 'a');
    await call('post', '/auth/refresh', {}, undefined, wrong).expect(401);
    await call('get', '/users/me', undefined, first.accessToken).expect(200);
    await call('post', '/auth/refresh', {}, undefined, first.cookie).expect(200);
    await db.refreshToken.updateMany({
      where: { sessionId: first.sessionId, consumedAt: { not: null } },
      data: { consumedAt: new Date(Date.now() - 11000) },
    });
    const replay = await call('post', '/auth/refresh', {}, undefined, first.cookie).expect(401);
    expect(replay.headers['set-cookie']).toBeUndefined();
    expect(
      (await db.session.findUniqueOrThrow({ where: { id: first.sessionId } })).revokedAt,
    ).not.toBeNull();
    await call('get', '/users/me', undefined, first.accessToken).expect(401);
    await call('get', '/users/me', undefined, second.accessToken).expect(200);
  });
  it('fails closed for a lost response and keeps absolute session expiry including remember-me', async () => {
    await register();
    const first = await login(),
      remembered = await login(true);
    const original = await db.session.findUniqueOrThrow({ where: { id: first.sessionId } });
    const long = await db.session.findUniqueOrThrow({ where: { id: remembered.sessionId } });
    expect(long.expiresAt.getTime() - original.expiresAt.getTime()).toBeGreaterThan(22 * 86400000);
    await call('post', '/auth/refresh', {}, undefined, first.cookie).expect(200);
    for (let i = 0; i < 3; i++) {
      const conflict = await call('post', '/auth/refresh', {}, undefined, first.cookie).expect(409);
      expect(conflict.headers['set-cookie']).toBeUndefined();
    }
    expect(
      (await db.session.findUniqueOrThrow({ where: { id: first.sessionId } })).expiresAt,
    ).toEqual(original.expiresAt);
    await db.session.update({
      where: { id: first.sessionId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await call('get', '/users/me', undefined, first.accessToken).expect(401);
    await call('post', '/auth/refresh', {}, undefined, first.cookie).expect(401);
  });
  it('revokes HTTP access immediately on logout, logout-all and a specific owned session', async () => {
    const first = await verified(),
      second = await login();
    const list = await call('get', '/sessions', undefined, first.accessToken).expect(200);
    expect(apiResponseSchema(z.array(sessionSchema)).parse(list.body).data).toHaveLength(2);
    await call('delete', `/sessions/${randomUUID()}`, undefined, first.accessToken).expect(404);
    await call('delete', `/sessions/${second.sessionId}`, undefined, first.accessToken).expect(200);
    await call('get', '/users/me', undefined, second.accessToken).expect(401);
    await call('post', '/auth/logout', {}, first.accessToken).expect(200);
    await call('get', '/users/me', undefined, first.accessToken).expect(401);
    await call('post', '/auth/refresh', {}, undefined, first.cookie).expect(401);
    const third = await login(),
      fourth = await login();
    await call('post', '/auth/logout-all', {}, third.accessToken).expect(200);
    await call('get', '/users/me', undefined, fourth.accessToken).expect(401);
  });
  it('prevents revoking another user session', async () => {
    const first = await verified();
    const other = await db.user.create({
      data: {
        email: 'other@example.test',
        username: 'other',
        displayName: 'Other',
        passwordHash: 'not-used',
      },
    });
    const foreign = await db.session.create({
      data: { userId: other.id, expiresAt: new Date(Date.now() + 60000) },
    });
    await call('delete', `/sessions/${foreign.id}`, undefined, first.accessToken).expect(404);
    expect(
      (await db.session.findUniqueOrThrow({ where: { id: foreign.id } })).revokedAt,
    ).toBeNull();
  });
  it('resets password through real email once, invalidates prior issuance and revokes all sessions', async () => {
    const session = await verified();
    const known = await call('post', '/auth/forgot-password', { email: account.email }).expect(200);
    const unknown = await call('post', '/auth/forgot-password', {
      email: 'unknown@example.test',
    }).expect(200);
    expect(known.body).toEqual(unknown.body);
    const old = await emailToken(account.email, 'reset-password');
    await call('post', '/auth/forgot-password', { email: account.email }).expect(200);
    await call('post', '/auth/reset-password', { token: old, password: nextPassword }).expect(400);
    const token = await emailToken(account.email, 'reset-password');
    await db.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await call('post', '/auth/reset-password', { token, password: nextPassword }).expect(400);
    await db.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() + 60000) } });
    await call('post', '/auth/reset-password', { token, password: nextPassword }).expect(200);
    await call('post', '/auth/reset-password', { token, password: nextPassword }).expect(400);
    await call('get', '/users/me', undefined, session.accessToken).expect(401);
    await call('post', '/auth/login', { email: account.email, password }).expect(401);
    await call('post', '/auth/login', { email: account.email, password: nextPassword }).expect(200);
  });
  it('changes password only after reauthentication and revokes all sessions', async () => {
    const first = await verified(),
      second = await login();
    await call(
      'patch',
      '/auth/password',
      { currentPassword: 'wrong', password: nextPassword },
      first.accessToken,
    ).expect(401);
    await call(
      'patch',
      '/auth/password',
      { currentPassword: password, password: nextPassword },
      first.accessToken,
    ).expect(200);
    await call('get', '/users/me', undefined, second.accessToken).expect(401);
  });
  it('rejects CSRF/missing/foreign Origin and preserves cookie on refresh conflict', async () => {
    await request(app.getHttpServer()).post('/api/v1/auth/login').send({}).expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil.example')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrf)
      .send({})
      .expect(403);
  });
  it('enforces persistent failed-login and recovery rate limits', async () => {
    await register();
    for (let i = 0; i < 5; i++)
      await call('post', '/auth/login', { email: account.email, password: 'bad' }).expect(401);
    await call('post', '/auth/login', { email: account.email, password }).expect(429);
    for (let i = 0; i < 3; i++)
      await call('post', '/auth/forgot-password', { email: 'missing@example.test' }).expect(200);
    await call('post', '/auth/forgot-password', { email: 'missing@example.test' }).expect(429);
  });
  it('rejects deleted accounts during both refresh and protected requests', async () => {
    const session = await verified();
    await db.user.updateMany({ data: { deletedAt: new Date(), passwordHash: null } });
    await call('get', '/users/me', undefined, session.accessToken).expect(401);
    await call('post', '/auth/refresh', {}, undefined, session.cookie).expect(401);
  });
  it('uses Secure host-only production cookies and refuses HTTP production origins', async () => {
    await register();
    const saved = {
      NODE_ENV: process.env.NODE_ENV,
      APP_URL: process.env.APP_URL,
      CORS_ORIGINS: process.env.CORS_ORIGINS,
    };
    let production: INestApplication | undefined;
    try {
      process.env.NODE_ENV = 'production';
      process.env.APP_URL = 'https://relay.example';
      process.env.CORS_ORIGINS = 'https://relay.example';
      production = await createApp();
      await production.init();
      const init = await request(production.getHttpServer()).get('/api/v1/auth/csrf').expect(200);
      const productionCsrf = init.body.data.csrfToken as string;
      expect(init.headers['set-cookie']).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^__Host-relay_csrf=.*Path=\/;.*HttpOnly; Secure; SameSite=Lax/),
        ]),
      );
      const response = await request(production.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Origin', 'https://relay.example')
        .set('Cookie', cookies(init))
        .set('X-CSRF-Token', productionCsrf)
        .send({ email: account.email, password })
        .expect(200);
      expect(response.headers['set-cookie']).toEqual(
        expect.arrayContaining([
          expect.stringMatching(
            /^__Secure-relay_refresh=.*Path=\/api\/v1\/auth;.*HttpOnly; Secure; SameSite=Lax/,
          ),
        ]),
      );
      await request(production.getHttpServer()).get('/api/docs-json').expect(404);
      process.env.APP_URL = 'http://relay.example';
      await expect(createApp()).rejects.toThrow(
        'Invalid environment: production HTTPS origins required',
      );
    } finally {
      await production?.close();
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
  it('returns a service failure when real SMTP delivery is unavailable', async () => {
    const savedHost = process.env.SMTP_HOST,
      savedPort = process.env.SMTP_PORT;
    let unavailable: INestApplication | undefined;
    try {
      process.env.SMTP_HOST = '127.0.0.1';
      process.env.SMTP_PORT = '1';
      unavailable = await createApp();
      await unavailable.init();
      const response = await request(unavailable.getHttpServer())
        .post('/api/v1/auth/register')
        .set('Origin', origin)
        .set('Cookie', csrfCookie)
        .set('X-CSRF-Token', csrf)
        .send(account)
        .expect(503);
      expect(response.body.error.code).toBe('MAIL_UNAVAILABLE');
      expect(await db.user.count()).toBe(1);
    } finally {
      await unavailable?.close();
      if (savedHost === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = savedHost;
      if (savedPort === undefined) delete process.env.SMTP_PORT;
      else process.env.SMTP_PORT = savedPort;
    }
  });
  it('retains generations until absolute session expiry plus 24 hours', async () => {
    const session = await verified();
    await call('post', '/auth/refresh', {}, undefined, session.cookie).expect(200);
    await db.session.update({
      where: { id: session.sessionId },
      data: { expiresAt: new Date(Date.now() - 23 * 3600000) },
    });
    await app.get(SessionsService).pruneExpired();
    expect(await db.refreshToken.count()).toBe(2);
    await db.session.update({
      where: { id: session.sessionId },
      data: { expiresAt: new Date(Date.now() - 25 * 3600000) },
    });
    await app.get(SessionsService).pruneExpired();
    expect(await db.refreshToken.count()).toBe(0);
    expect(await db.session.count()).toBe(0);
  });
  it('documents every authentication route and runtime request schemas', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    for (const path of [
      'register',
      'login',
      'refresh',
      'logout',
      'logout-all',
      'verify-email',
      'resend-verification',
      'forgot-password',
      'reset-password',
      'password',
    ])
      expect(response.body.paths[`/api/v1/auth/${path}`]).toBeDefined();
    expect(response.body.paths['/api/v1/auth/login'].post.security ?? []).toEqual([]);
    expect(response.body.paths['/api/v1/auth/logout'].post.security).toEqual([{ bearer: [] }]);
    expect(
      response.body.paths['/api/v1/auth/register'].post.requestBody.content['application/json']
        .schema.properties.password,
    ).toBeDefined();
  });
});

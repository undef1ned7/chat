import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { DatabaseService } from '../../infrastructure/database/database.service';
import type { Prisma } from '../../generated/prisma/client';
import { issueToken, parseToken, matchesSecret } from '../auth/crypto';
import { authError } from '../auth/errors';
type Transaction = Prisma.TransactionClient;
export async function revokeSessions(tx: Transaction, userId: string, sessionId?: string) {
  const where = { userId, ...(sessionId ? { id: sessionId } : {}) };
  await tx.$queryRaw`SELECT id FROM relay.sessions WHERE user_id=${userId}::uuid ORDER BY id FOR UPDATE`;
  await tx.session.updateMany({ where, data: { revokedAt: new Date() } });
  await tx.refreshToken.updateMany({
    where: { session: where, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
@Injectable()
export class SessionsService implements OnModuleInit, OnModuleDestroy {
  private maintenance: ReturnType<typeof setInterval> | undefined;
  onModuleInit() {
    this.maintenance = setInterval(() => {
      void this.pruneExpired().catch(() => this.logger.warn({ event: 'session_cleanup_failed' }));
    }, 3600000);
    this.maintenance.unref();
  }
  onModuleDestroy() {
    clearInterval(this.maintenance);
  }
  async pruneExpired() {
    const cutoff = new Date(Date.now() - 86400000);
    const expired = await this.db.session.findMany({
      where: { expiresAt: { lt: cutoff } },
      select: { id: true },
      take: 500,
    });
    await this.db.session.deleteMany({
      where: { id: { in: expired.map((session) => session.id) } },
    });
    await this.db.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: cutoff } } });
    await this.db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: cutoff } } });
  }
  private readonly logger = new Logger(SessionsService.name);
  constructor(private readonly db: DatabaseService) {}
  async create(
    userId: string,
    rememberMe: boolean,
    meta: { userAgent?: string; ipAddress?: string },
    expectedPasswordHash: string,
  ) {
    const token = issueToken();
    const expiresAt = new Date(Date.now() + (rememberMe ? 30 : 7) * 86400000);
    const session = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM relay.users WHERE id=${userId}::uuid FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user || user.deletedAt || user.passwordHash !== expectedPasswordHash)
        throw authError('SESSION_INVALID');
      return tx.session.create({
        data: {
          userId,
          expiresAt,
          userAgent: meta.userAgent?.slice(0, 512),
          ipAddress: meta.ipAddress,
          refreshTokens: {
            create: { id: token.id, generation: 0, secretHash: token.secretHash, expiresAt },
          },
        },
      });
    });
    return { session, refreshToken: token.token, generation: 0 };
  }
  async rotate(value: string | undefined) {
    const parsed = parseToken(value);
    if (!parsed) throw authError('SESSION_INVALID');
    const initial = await this.db.refreshToken.findUnique({ where: { id: parsed.id } });
    if (!initial || !matchesSecret(parsed.secret, initial.secretHash))
      throw authError('SESSION_INVALID');
    const result = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM relay.sessions WHERE id=${initial.sessionId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM relay.refresh_tokens WHERE id=${parsed.id}::uuid FOR UPDATE`;
      const token = await tx.refreshToken.findUnique({ where: { id: parsed.id } });
      const session = await tx.session.findUnique({
        where: { id: initial.sessionId },
        include: { user: true },
      });
      const now = new Date();
      if (
        !token ||
        !session ||
        session.revokedAt ||
        session.expiresAt <= now ||
        session.user.deletedAt ||
        token.revokedAt ||
        token.expiresAt <= now ||
        !matchesSecret(parsed.secret, token.secretHash)
      )
        return { error: 'SESSION_INVALID' } as const;
      if (token.consumedAt) {
        if (now.getTime() - token.consumedAt.getTime() <= 10000)
          return { error: 'REFRESH_IN_PROGRESS' } as const;
        await tx.session.update({ where: { id: session.id }, data: { revokedAt: now } });
        await tx.refreshToken.updateMany({
          where: { sessionId: session.id, revokedAt: null },
          data: { revokedAt: now },
        });
        return { error: 'REFRESH_REPLAY', sessionId: session.id } as const;
      }
      const consumed = await tx.refreshToken.updateMany({
        where: { id: token.id, consumedAt: null, revokedAt: null },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) throw authError('REFRESH_IN_PROGRESS', 409);
      const next = issueToken();
      const nextGeneration = token.generation + 1;
      await tx.refreshToken.create({
        data: {
          id: next.id,
          sessionId: session.id,
          generation: nextGeneration,
          secretHash: next.secretHash,
          expiresAt: session.expiresAt,
        },
      });
      await tx.refreshToken.update({ where: { id: token.id }, data: { replacedById: next.id } });
      await tx.session.update({ where: { id: session.id }, data: { lastUsedAt: now } });
      return { session, refreshToken: next.token, generation: nextGeneration };
    });
    if ('error' in result) {
      if (result.error === 'REFRESH_REPLAY')
        this.logger.warn({ event: 'refresh_replay', sessionId: result.sessionId });
      throw authError(
        result.error ?? 'SESSION_INVALID',
        result.error === 'REFRESH_IN_PROGRESS' ? 409 : 401,
      );
    }
    return result;
  }
  async list(userId: string, currentId: string) {
    const sessions = await this.db.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    return sessions.map((s) => ({
      id: s.id,
      current: s.id === currentId,
      userAgent: s.userAgent,
      ipAddress: s.ipAddress,
      createdAt: s.createdAt.toISOString(),
      lastUsedAt: s.lastUsedAt?.toISOString() ?? null,
      expiresAt: s.expiresAt.toISOString(),
    }));
  }
  async revoke(userId: string, sessionId?: string) {
    if (sessionId && !(await this.db.session.findFirst({ where: { id: sessionId, userId } })))
      throw authError('SESSION_NOT_FOUND', 404);
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM relay.users WHERE id=${userId}::uuid FOR UPDATE`;
      await revokeSessions(tx, userId, sessionId);
    });
  }
}

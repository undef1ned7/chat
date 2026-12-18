import { Injectable } from '@nestjs/common';
import type { RegisterInput, LoginInput } from '@relay/contracts';
import { DatabaseService } from '../../infrastructure/database/database.service';
import { MailService } from '../../infrastructure/mail/mail.service';
import { PasswordService } from './password.service';
import { RateLimitService } from './rate-limit.service';
import { SessionsService, revokeSessions } from '../sessions/sessions.service';
import { mapUniqueError } from '../users/users.service';
import { issueToken, parseToken, matchesSecret } from './crypto';
import { authError, invalidCredentials } from './errors';
@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly passwords: PasswordService,
    private readonly mail: MailService,
    private readonly limits: RateLimitService,
    private readonly sessions: SessionsService,
  ) {}
  async register(input: RegisterInput, ip: string) {
    await this.limits.consume('register', ip, 5, 3600000);
    await this.passwords.assertAllowed(input.password);
    const passwordHash = await this.passwords.hash(input.password);
    let user;
    try {
      user = await this.db.user.create({
        data: {
          email: input.email,
          username: input.username,
          displayName: input.displayName,
          passwordHash,
          settings: { create: {} },
        },
      });
    } catch (error) {
      mapUniqueError(error);
    }
    await this.sendToken(user.id, 'verify-email');
    return { success: true } as const;
  }
  private async findAccountByEmail(email: string) {
    const matches = await this.db.$queryRaw<
      { id: string }[]
    >`SELECT id FROM relay.users WHERE lower(email)=lower(${email}) LIMIT 1`;
    return matches[0] ? this.db.user.findUnique({ where: { id: matches[0].id } }) : null;
  }
  async login(input: LoginInput, meta: { ipAddress: string; userAgent?: string }) {
    const identity = `${meta.ipAddress}:${input.email}`;
    await this.limits.consume('login-ip', meta.ipAddress, 60, 900000);
    await this.limits.assertLoginAllowed(identity);
    await this.limits.assertLoginAllowed(input.email);
    const user = await this.findAccountByEmail(input.email);
    const valid = await this.passwords.verify(
      user?.deletedAt ? null : (user?.passwordHash ?? null),
      input.password,
    );
    if (!user || user.deletedAt || !valid) {
      await this.limits.failedLogin(identity);
      await this.limits.failedLogin(input.email);
      throw invalidCredentials();
    }
    return this.sessions.create(user.id, input.rememberMe, meta, user.passwordHash!);
  }
  async sendToken(userId: string, kind: 'verify-email' | 'reset-password') {
    const token = issueToken();
    const result = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM relay.users WHERE id=${userId}::uuid FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user || user.deletedAt || (kind === 'verify-email' && user.emailVerifiedAt)) return null;
      const data = {
        id: token.id,
        userId,
        tokenHash: token.secretHash,
        expiresAt: new Date(Date.now() + (kind === 'verify-email' ? 86400000 : 1800000)),
      };
      if (kind === 'verify-email') {
        await tx.emailVerificationToken.deleteMany({ where: { userId } });
        await tx.emailVerificationToken.create({ data });
      } else {
        await tx.passwordResetToken.deleteMany({ where: { userId } });
        await tx.passwordResetToken.create({ data });
      }
      return user.email;
    });
    if (result) await this.mail.send(result, kind, token.token);
  }
  async resend(userId: string) {
    await this.limits.consume('resend', userId, 3, 3600000);
    await this.sendToken(userId, 'verify-email');
    return { success: true } as const;
  }
  async forgot(email: string, ip: string) {
    await this.limits.consume('forgot-ip', ip, 3, 3600000);
    await this.limits.consume('forgot-email', email, 3, 3600000);
    await this.mail.assertAvailable();
    const user = await this.findAccountByEmail(email);
    if (user && !user.deletedAt) await this.sendToken(user.id, 'reset-password');
    return { success: true } as const;
  }
  async verifyEmail(value: string) {
    const parsed = parseToken(value);
    if (!parsed) throw authError('TOKEN_INVALID', 400);
    const initial = await this.db.emailVerificationToken.findUnique({ where: { id: parsed.id } });
    if (!initial) throw authError('TOKEN_INVALID', 400);
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM relay.users WHERE id=${initial.userId}::uuid FOR UPDATE`;
      const token = await tx.emailVerificationToken.findUnique({
        where: { id: parsed.id },
        include: { user: true },
      });
      if (
        !token ||
        token.consumedAt ||
        token.expiresAt <= new Date() ||
        token.user.deletedAt ||
        !matchesSecret(parsed.secret, token.tokenHash)
      )
        throw authError('TOKEN_INVALID', 400);
      await tx.emailVerificationToken.update({
        where: { id: token.id },
        data: { consumedAt: new Date() },
      });
      await tx.user.update({ where: { id: token.userId }, data: { emailVerifiedAt: new Date() } });
    });
    return { success: true } as const;
  }
  async resetPassword(value: string, password: string) {
    const parsed = parseToken(value);
    if (!parsed) throw authError('TOKEN_INVALID', 400);
    const initial = await this.db.passwordResetToken.findUnique({ where: { id: parsed.id } });
    if (
      !initial ||
      initial.consumedAt ||
      initial.expiresAt <= new Date() ||
      !matchesSecret(parsed.secret, initial.tokenHash)
    )
      throw authError('TOKEN_INVALID', 400);
    await this.passwords.assertAllowed(password);
    const hash = await this.passwords.hash(password);
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM relay.users WHERE id=${initial.userId}::uuid FOR UPDATE`;
      const token = await tx.passwordResetToken.findUnique({
        where: { id: parsed.id },
        include: { user: true },
      });
      if (
        !token ||
        token.consumedAt ||
        token.expiresAt <= new Date() ||
        token.user.deletedAt ||
        !matchesSecret(parsed.secret, token.tokenHash)
      )
        throw authError('TOKEN_INVALID', 400);
      await tx.passwordResetToken.updateMany({
        where: { userId: token.userId, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      await tx.user.update({ where: { id: token.userId }, data: { passwordHash: hash } });
      await revokeSessions(tx, token.userId);
    });
    return { success: true } as const;
  }
  async changePassword(userId: string, currentPassword: string, password: string) {
    const user = await this.db.user.findUnique({ where: { id: userId } });
    if (
      !user ||
      user.deletedAt ||
      !(await this.passwords.verify(user.passwordHash, currentPassword))
    )
      throw invalidCredentials();
    await this.passwords.assertAllowed(password);
    const hash = await this.passwords.hash(password);
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM relay.users WHERE id=${userId}::uuid FOR UPDATE`;
      const current = await tx.user.findUnique({ where: { id: userId } });
      if (!current || current.deletedAt || current.passwordHash !== user.passwordHash)
        throw invalidCredentials();
      await tx.user.update({ where: { id: userId }, data: { passwordHash: hash } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      await revokeSessions(tx, userId);
    });
    return { success: true } as const;
  }
}

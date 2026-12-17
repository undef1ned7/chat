import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { DatabaseService } from '../../infrastructure/database/database.service';
import type { Environment } from '../../config/environment';
import { authError } from './errors';
@Injectable()
export class RateLimitService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService<Environment, true>,
  ) {}
  key(operation: string, identity: string): string {
    return createHmac('sha256', this.config.get('JWT_ACCESS_SECRET'))
      .update(`${operation}:${identity}`)
      .digest('hex');
  }
  async consume(
    operation: string,
    identity: string,
    limit: number,
    windowMs: number,
  ): Promise<void> {
    const key = this.key(operation, identity);
    const rows = await this.db.$queryRaw<
      { attempts: number }[]
    >`INSERT INTO relay.auth_rate_limits(key,attempts,expires_at) VALUES (${key},1,now()+${windowMs}*interval '1 millisecond') ON CONFLICT (key) DO UPDATE SET attempts=CASE WHEN auth_rate_limits.expires_at<=now() THEN 1 ELSE auth_rate_limits.attempts+1 END, expires_at=CASE WHEN auth_rate_limits.expires_at<=now() THEN EXCLUDED.expires_at ELSE auth_rate_limits.expires_at END RETURNING attempts`;
    if (!rows[0] || rows[0].attempts > limit) throw authError('RATE_LIMITED', 429);
    await this.db
      .$executeRaw`DELETE FROM relay.auth_rate_limits WHERE expires_at<now() AND key IN (SELECT key FROM relay.auth_rate_limits WHERE expires_at<now() LIMIT 100)`;
  }
  async assertLoginAllowed(identity: string): Promise<void> {
    const row = await this.db.authRateLimit.findUnique({
      where: { key: this.key('failed-login', identity) },
    });
    if (row && row.expiresAt > new Date() && row.attempts >= 5)
      throw authError('RATE_LIMITED', 429);
  }
  async failedLogin(identity: string): Promise<void> {
    await this.consume('failed-login', identity, 5, 900000);
  }
}

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import type { Environment } from '../../config/environment';
import { authError } from './errors';
const common = new Set([
  'passwordpassword',
  'password123456',
  '123456789012',
  'qwertyuiop123',
  'correct horse battery staple',
  'парольпароль',
]);
@Injectable()
export class PasswordService {
  private readonly dummy = this.hash(randomBytes(32).toString('base64url'));
  constructor(private readonly config: ConfigService<Environment, true>) {}
  hash(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  }
  async verify(hash: string | null, password: string): Promise<boolean> {
    const valid = await argon2.verify(hash ?? (await this.dummy), password).catch(() => false);
    return hash !== null && valid;
  }
  async assertAllowed(password: string): Promise<void> {
    if (common.has(password.toLowerCase())) throw authError('PASSWORD_COMPROMISED', 422);
    if (this.config.get('NODE_ENV') === 'test') return;
    const digest = createHash('sha1').update(password).digest('hex').toUpperCase();
    let response: Response;
    try {
      response = await fetch(`https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`, {
        headers: { 'Add-Padding': 'true' },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error();
      const body = await response.text();
      if (body.length > 2_000_000 || !body.includes(':')) throw new Error();
      if (
        body.split(/\r?\n/).some((line) => {
          const [suffix, count] = line.split(':');
          return suffix === digest.slice(5) && Number(count) > 0;
        })
      )
        throw authError('PASSWORD_COMPROMISED', 422);
    } catch (error) {
      if (error instanceof Error && error.message === 'PASSWORD_COMPROMISED') throw error;
      throw authError('PASSWORD_CHECK_UNAVAILABLE', 503);
    }
  }
}

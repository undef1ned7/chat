import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import type { Environment } from '../../config/environment';
import { authError } from '../../modules/auth/errors';
@Injectable()
export class MailService implements OnModuleDestroy {
  private readonly transport;
  constructor(private readonly config: ConfigService<Environment, true>) {
    this.transport = nodemailer.createTransport({
      host: config.get('SMTP_HOST'),
      port: config.get('SMTP_PORT'),
      secure: config.get('SMTP_SECURE'),
      requireTLS: config.get('NODE_ENV') === 'production',
      auth: config.get('SMTP_USER')
        ? { user: config.get('SMTP_USER'), pass: config.get('SMTP_PASSWORD') }
        : undefined,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 5000,
      logger: false,
      debug: false,
    });
  }
  async assertAvailable(): Promise<void> {
    try {
      await this.transport.verify();
    } catch {
      throw authError('MAIL_UNAVAILABLE', 503);
    }
  }
  async send(email: string, kind: 'verify-email' | 'reset-password', token: string): Promise<void> {
    const url = `${this.config.get('APP_URL')}/auth/${kind}#token=${token}`;
    try {
      const result = await this.transport.sendMail({
        from: this.config.get('SMTP_FROM'),
        to: email,
        subject:
          kind === 'verify-email'
            ? 'Relay Chat — Email verification / Подтверждение email'
            : 'Relay Chat — Password reset / Сброс пароля',
        text: `Relay Chat\n\n${kind === 'verify-email' ? 'Confirm your email / Подтвердите email (24 h)' : 'Reset your password / Сбросьте пароль (30 min)'}:\n${url}\n\nIgnore this email if you did not request it. / Если вы не отправляли запрос, проигнорируйте письмо.`,
      });
      if (!result.accepted.length) throw new Error();
    } catch {
      throw authError('MAIL_UNAVAILABLE', 503);
    }
  }
  onModuleDestroy() {
    this.transport.close();
  }
}

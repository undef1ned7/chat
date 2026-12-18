import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionsModule } from '../sessions/sessions.module';
import { MailModule } from '../../infrastructure/mail/mail.module';
@Module({
  imports: [SessionsModule, MailModule],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}

import { Injectable } from '@nestjs/common';
import { ownUserSchema, type UpdateProfileInput } from '@relay/contracts';
import { DatabaseService } from '../../infrastructure/database/database.service';
import { authError } from '../auth/errors';
import { Prisma } from '../../generated/prisma/client';
export function mapUniqueError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
    throw authError('ACCOUNT_CONFLICT', 409);
  throw error;
}
@Injectable()
export class UsersService {
  constructor(private readonly db: DatabaseService) {}
  async me(userId: string) {
    const user = await this.db.user.findFirst({
      where: { id: userId, deletedAt: null },
      include: { settings: true },
    });
    if (!user) throw authError('SESSION_INVALID');
    return ownUserSchema.parse({
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName,
      bio: user.bio,
      emailVerified: !!user.emailVerifiedAt,
      createdAt: user.createdAt.toISOString(),
      settings: user.settings
        ? { theme: user.settings.theme, language: user.settings.language }
        : { theme: 'system', language: 'ru' },
    });
  }
  async update(userId: string, input: UpdateProfileInput) {
    const { settings, ...profile } = input;
    try {
      await this.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM relay.users WHERE id=${userId}::uuid FOR UPDATE`;
        const user = await tx.user.findUnique({ where: { id: userId } });
        if (!user || user.deletedAt) throw authError('SESSION_INVALID');
        await tx.user.update({
          where: { id: userId },
          data: {
            ...profile,
            ...(settings ? { settings: { upsert: { create: settings, update: settings } } } : {}),
          },
        });
      });
    } catch (error) {
      mapUniqueError(error);
    }
    return this.me(userId);
  }
}

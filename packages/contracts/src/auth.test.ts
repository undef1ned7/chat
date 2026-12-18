import { describe, it, expect } from 'vitest';
import { passwordSchema, registerSchema, updateProfileSchema } from './auth';
describe('authentication input boundaries', () => {
  it('counts password Unicode code points without trimming or changing spaces', () => {
    expect(passwordSchema.parse('  ' + '🌿'.repeat(124) + '  ')).toBe(
      '  ' + '🌿'.repeat(124) + '  ',
    );
    expect(passwordSchema.safeParse('🌿'.repeat(129)).success).toBe(false);
    expect(passwordSchema.safeParse('short').success).toBe(false);
  });
  it('normalizes identifiers, requires terms and rejects client identities', () => {
    const input = {
      email: 'User@Example.test',
      username: 'User_Name',
      displayName: 'Test Person',
      password: 'Unusual long pass 37!',
      terms: true,
    };
    expect(registerSchema.parse(input)).toMatchObject({
      email: 'user@example.test',
      username: 'user_name',
    });
    expect(registerSchema.safeParse({ ...input, terms: false }).success).toBe(false);
    expect(registerSchema.safeParse({ ...input, userId: 'untrusted' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
    expect(updateProfileSchema.safeParse({ email: 'other@example.test' }).success).toBe(false);
  });
});

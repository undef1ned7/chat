import { issueToken, parseToken, matchesSecret } from './crypto';
describe('opaque secrets', () => {
  it('uses independent 256-bit secrets and constant-time hash verification', () => {
    const a = issueToken(),
      b = issueToken();
    expect(a.token).not.toBe(b.token);
    const parsed = parseToken(a.token)!;
    expect(parsed.secret).toHaveLength(43);
    expect(a.secretHash).toHaveLength(32);
    expect(matchesSecret(parsed.secret, a.secretHash)).toBe(true);
    expect(matchesSecret(parsed.secret, b.secretHash)).toBe(false);
    expect(parseToken('../bad')).toBeNull();
    expect(parseToken(undefined)).toBeNull();
    expect(matchesSecret(parsed.secret, new Uint8Array(1))).toBe(false);
  });
});

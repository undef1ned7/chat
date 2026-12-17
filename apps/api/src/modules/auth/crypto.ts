import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
export const hashSecret = (secret: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(createHash('sha256').update(secret).digest());
export function issueToken() {
  const id = randomUUID();
  const secret = randomBytes(32).toString('base64url');
  return { id, secretHash: hashSecret(secret), token: `${id}.${secret}` };
}
export function parseToken(value: string | undefined) {
  if (
    !value ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[A-Za-z0-9_-]{43}$/.test(value)
  )
    return null;
  const [id, secret] = value.split('.') as [string, string];
  return { id, secret };
}
export function matchesSecret(secret: string, hash: Uint8Array): boolean {
  const candidate = hashSecret(secret);
  return hash.byteLength === candidate.byteLength && timingSafeEqual(candidate, hash);
}

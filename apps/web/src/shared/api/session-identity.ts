let sessionIdentity: { sessionId: string; generation: number } | undefined;
let accessToken: string | undefined;
let expiresAt = 0;

export function getSessionIdentity(): { sessionId: string; generation: number } | undefined {
  return sessionIdentity;
}

export function getAccessToken(): string | undefined {
  return accessToken;
}

export function getExpiresAt(): number {
  return expiresAt;
}

export function setSessionIdentity(value: { sessionId: string; generation: number } | undefined) {
  sessionIdentity = value;
}

export function setAccessToken(value: string | undefined) {
  accessToken = value;
}

export function setExpiresAt(value: number) {
  expiresAt = value;
}

export function clearSessionIdentity() {
  sessionIdentity = undefined;
  accessToken = undefined;
  expiresAt = 0;
}

export function assertSessionIdentity(expected: { sessionId: string; generation: number }): void {
  const current = getSessionIdentity();
  if (
    !current ||
    current.sessionId !== expected.sessionId ||
    current.generation !== expected.generation
  ) {
    throw new Error('SESSION_MISMATCH');
  }
}

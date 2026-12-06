import type { ValidationDetail } from '@relay/contracts';
export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429 | 503;
export class DomainError extends Error {
  readonly code: string;
  readonly status: ErrorStatus;
  readonly publicMessage: string;
  readonly details: readonly ValidationDetail[];
  constructor(options: {
    code: string;
    status: ErrorStatus;
    message: string;
    details?: readonly ValidationDetail[];
  }) {
    super(options.code);
    this.name = 'DomainError';
    this.code = options.code;
    this.status = options.status;
    this.publicMessage = options.message;
    this.details = options.details ?? [];
  }
}

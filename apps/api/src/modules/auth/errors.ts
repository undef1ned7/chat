import { DomainError, type ErrorStatus } from '../../common/domain-error';
export const authError = (code: string, status: ErrorStatus = 401) =>
  new DomainError({ code, status, message: code });
export const invalidCredentials = () => authError('INVALID_CREDENTIALS');

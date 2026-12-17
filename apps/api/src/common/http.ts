import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { validationDetailsSchema, type ApiErrorResponse } from '@relay/contracts';
import { ZodError } from 'zod';
import { PinoLogger } from 'nestjs-pino';
import { map } from 'rxjs';
import { DomainError } from './domain-error';
import { HttpResult } from './http-result';
const httpMessages: Record<number, string> = {
  400: 'Invalid request',
  401: 'Authentication required',
  403: 'Access denied',
  404: 'Resource not found',
  409: 'Conflict',
  413: 'Payload too large',
  415: 'Unsupported media type',
  422: 'Validation failed',
  429: 'Too many requests',
  503: 'Service unavailable',
};
export function normalizeHttpError(error: unknown) {
  if (error instanceof DomainError) {
    const details = validationDetailsSchema.safeParse(error.details);
    return {
      status: error.status,
      code: error.code,
      message: error.publicMessage,
      details: details.success ? details.data : [],
    };
  }
  if (error instanceof ZodError) {
    const messages: Record<string, string> = {
      invalid_type: 'Invalid value type',
      invalid_format: 'Invalid format',
      too_small: 'Value is below the minimum',
      too_big: 'Value exceeds the maximum',
    };
    return {
      status: 422,
      code: 'VALIDATION_FAILED',
      message: 'Validation failed',
      details: error.issues.slice(0, 32).map((issue) => {
        const candidate = issue.path.map(String).join('.');
        const path = /^[a-zA-Z0-9_.[\]-]{1,128}$/.test(candidate) ? candidate : 'request';
        return { path, message: messages[issue.code] ?? 'Invalid value' };
      }),
    };
  }
  const candidate = error instanceof HttpException ? error.getStatus() : 500;
  const status =
    Number.isInteger(candidate) && candidate >= 400 && candidate <= 599 ? candidate : 500;
  return {
    status,
    code: status >= 500 ? 'INTERNAL_ERROR' : `HTTP_${status}`,
    message: status >= 500 ? 'Internal server error' : (httpMessages[status] ?? 'Request failed'),
    details: [],
  };
}
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {}
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const { status, ...error } = normalizeHttpError(exception);
    if (status >= 500)
      this.logger.error(
        { event: 'request.failed', requestId: request.id, status },
        'Request failed',
      );
    const body: ApiErrorResponse = { error: { ...error, requestId: String(request.id) } };
    response.status(status).json(body);
  }
}
@Injectable()
export class ApiResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(
      map((result: unknown) => {
        if (context.switchToHttp().getResponse<Response>().statusCode === 204) return undefined;
        return result instanceof HttpResult ? result.body : { data: result };
      }),
    );
  }
}

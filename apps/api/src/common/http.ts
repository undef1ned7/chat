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
import type { ApiErrorResponse } from '@relay/contracts';
import { PinoLogger } from 'nestjs-pino';
import { map } from 'rxjs';
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {}
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    if (status >= 500)
      this.logger.error(
        { event: 'request.failed', requestId: request.id, status },
        'Request failed',
      );
    const body: ApiErrorResponse = {
      error: {
        code: status >= 500 ? 'INTERNAL_ERROR' : `HTTP_${status}`,
        message:
          status >= 500
            ? 'Internal server error'
            : exception instanceof HttpException
              ? exception.message
              : 'Request failed',
        requestId: String(request.id),
        details: [],
      },
    };
    response.status(status).json(body);
  }
}
@Injectable()
export class ApiResponseInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(map((data: unknown) => ({ data })));
  }
}

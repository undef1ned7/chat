import type { ApiResponse, PaginatedResponse, PaginationMeta } from '@relay/contracts';
export class HttpResult<Body> {
  constructor(readonly body: Body) {}
}
export const respond = <T>(data: T): HttpResult<ApiResponse<T>> => new HttpResult({ data });
export const respondPage = <T>(data: T[], meta: PaginationMeta): HttpResult<PaginatedResponse<T>> =>
  new HttpResult({ data, meta });

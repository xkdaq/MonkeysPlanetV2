import type { ApiResponse, PaginatedResult } from '@mp/shared';

export function ok<T>(data: T, message = 'ok'): ApiResponse<T> {
  return {
    code: 0,
    message,
    data,
  };
}

export function fail(message: string, code = 400): ApiResponse<null> {
  return {
    code,
    message,
    data: null,
  };
}

export function paginate<T>(
  list: T[],
  total: number,
  page: number,
  pageSize: number,
): ApiResponse<PaginatedResult<T>> {
  return ok({
    list,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
}

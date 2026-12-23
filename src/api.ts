export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const headers = new Headers(init?.headers);
  const request: RequestInit = { ...init, headers };
  if (init?.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    request.method = init.method ?? 'POST';
    request.body = JSON.stringify(init.json);
  }
  const response = await fetch(`/api${path}`, request);
  const data: unknown = await response.json();
  if (!response.ok) {
    const { error } = data as {
      error: { code: string; message: string; details?: Record<string, unknown> };
    };
    throw new ApiError(error.code, error.message, error.details);
  }
  return data as T;
}

export const money = (value: number): string => `${value.toLocaleString('vi-VN')}đ`;

export const errorText = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Mất mạng. Vui lòng thử lại.';

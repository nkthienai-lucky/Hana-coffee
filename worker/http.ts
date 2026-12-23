import type { Context } from 'hono';
import type { z } from 'zod';
import { AppError } from '../shared/errors';
import type { Env } from './env';

export type App = { Bindings: Env; Variables: { deviceId: string } };

export async function body<T>(
  c: Context<App>,
  schema: z.ZodType<T>,
  code: 'HC-ORD-302' | 'HC-SYS-903' = 'HC-SYS-903',
): Promise<T> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) throw new AppError(code);
  return parsed.data;
}

export const cookieOptions = (c: Context<App>, maxAge: number) => ({
  httpOnly: true,
  secure: new URL(c.req.url).protocol === 'https:',
  sameSite: 'Lax' as const,
  path: '/',
  maxAge,
});

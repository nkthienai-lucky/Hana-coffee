import type { Env } from './env';

/** QR đã in trỏ địa chỉ cũ vẫn phải đến được bàn: chuyển sang địa chỉ mới, giữ nguyên mã. */
export function tablePage(request: Request, env: Env): Promise<Response> | Response {
  const url = new URL(request.url);
  const legacy = (env.LEGACY_HOSTS ?? '').split(',').map((host) => host.trim());
  if (env.APP_ORIGIN && legacy.includes(url.host)) {
    return Response.redirect(new URL(url.pathname + url.search, env.APP_ORIGIN).href, 301);
  }
  return env.ASSETS.fetch(request);
}

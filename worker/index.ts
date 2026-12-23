import { runHourly } from './cron';
import { tablePage } from './legacy';
import { ownerReports, webhooks } from './routes/reports';
import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { routePath } from 'hono/route';
import { AppError, ERRORS } from '../shared/errors';
import { loginSchema } from '../shared/schemas';
import { requireDevice, setDeviceCookie } from './auth/access';
import { randomToken, sha256 } from './auth/crypto';
import type { Env } from './env';
import { body, type App } from './http';
import { createDevDevice } from './repo/auth';
import { getMenu } from './repo/menu';
import { admin, device, owner } from './routes/admin';
import { counter } from './routes/counter';
import { backup } from './routes/backup';
import { google } from './routes/google';
import { imageAdmin, images } from './routes/images';
import { menuAdmin } from './routes/menuAdmin';
import { guest } from './routes/guest';
import { inventoryRoutes } from './routes/inventory';
import { verify } from './session';

export { ShopHub } from './hub/ShopHub';

const app = new Hono<App>().basePath('/api');

app.use(async (c, next) => {
  // Yêu cầu ghi và WebSocket phải cùng nguồn (SPEC-API-01 §1)
  const isSocket = c.req.header('Upgrade') === 'websocket';
  // Webhook do máy chủ bên ngoài gọi, được bảo vệ bằng khóa bí mật riêng.
  const isWebhook = c.req.path.startsWith('/api/webhooks/');
  if (!isWebhook && (isSocket || !['GET', 'HEAD'].includes(c.req.method))) {
    if (c.req.header('Origin') !== new URL(c.req.url).origin) throw new AppError('HC-SYS-904');
  }
  await next();
});

app.get('/health', async (c) => {
  await c.env.DB.prepare('SELECT 1').first();
  return c.json({ version: c.env.VERSION, db: 'ok' });
});

app.get('/menu', async (c) => {
  const text = JSON.stringify(await getMenu(c.env.DB));
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  const etag = `"${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')}"`;
  c.header('ETag', etag);
  c.header('Cache-Control', 'no-cache');
  if (c.req.header('If-None-Match') === etag) return c.body(null, 304);
  c.header('Content-Type', 'application/json');
  return c.body(text);
});

// Chỉ để phát triển và test cục bộ; máy thật kích hoạt bằng mã của admin (BR-20).
app.post('/dev/counter-login', async (c) => {
  const expected = c.env.COUNTER_DEV_TOKEN;
  if (!expected || !['local'].includes(c.env.ENVIRONMENT)) throw new AppError('HC-SYS-905');
  const { token } = await body(c, loginSchema);
  const [a, b] = await Promise.all(
    [token, expected].map((v) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))),
  );
  if (!a || !b || !crypto.subtle.timingSafeEqual(a, b)) throw new AppError('HC-AUTH-101');
  const deviceToken = randomToken();
  await createDevDevice(
    c.env.DB,
    `dev_${crypto.randomUUID()}`,
    await sha256(deviceToken),
    Date.now(),
  );
  setDeviceCookie(c, deviceToken);
  return c.json({ ok: true });
});

app.get('/ws', async (c) => {
  if (c.req.header('Upgrade') !== 'websocket') throw new AppError('HC-SYS-903');
  const secret = c.env.SESSION_SECRET;
  // Trang khách và quầy có thể mở trên cùng trình duyệt nên vai được chọn rõ ràng.
  const tags: string[] = [];
  if (c.req.query('role') === 'counter') {
    const current = await requireDevice(c);
    tags.push('counter', `device:${current.id}`);
  } else {
    const current = await verify(secret, getCookie(c, 'hc_guest'), 'guest');
    if (!current) throw new AppError('HC-AUTH-107');
    tags.push(`guest:${current.guestId}`);
  }
  const url = new URL(c.req.url);
  url.search = new URLSearchParams(tags.map((tag) => ['tag', tag])).toString();
  return c.env.SHOP_HUB.get(c.env.SHOP_HUB.idFromName('shop')).fetch(new Request(url, c.req.raw));
});

app.route('/guest', guest);
app.route('/counter', counter);
app.route('/owner', owner);
app.route('/owner', menuAdmin);
app.route('/owner', ownerReports);
app.route('/webhooks', webhooks);
app.route('/owner', inventoryRoutes);
app.route('/owner', imageAdmin);
app.route('/images', images);
app.route('/owner', backup);
app.route('/device', device);
app.route('/admin', admin);
app.route('/auth/google', google);

app.notFound((c) =>
  c.json({ error: { code: 'HC-SYS-905', message: ERRORS['HC-SYS-905'].message } }, 404),
);

app.onError((error, c) => {
  const known = error instanceof AppError ? error : new AppError('HC-SYS-901');
  if (known.status >= 500) {
    // Không ghi nội dung yêu cầu, cookie hay dữ liệu khách (SPEC-ERR-01 §3)
    console.error(
      JSON.stringify({
        ts: Date.now(),
        route: routePath(c),
        code: known.code,
        error: error.name,
      }),
    );
  }
  return c.json(
    { error: { code: known.code, message: known.message, details: known.details } },
    known.status,
  );
});

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return new URL(request.url).pathname.startsWith('/t/')
      ? tablePage(request, env)
      : app.fetch(request, env, ctx);
  },
  scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runHourly(env));
  },
};

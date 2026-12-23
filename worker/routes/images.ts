import { Hono } from 'hono';
import { AppError } from '../../shared/errors';
import { imageSchema } from '../../shared/schemas';
import { requireAdmin } from '../auth/access';
import { body, type App } from '../http';
import { notifyAll } from '../notify';
import * as repo from '../repo/images';

/** Loại ảnh theo chính nội dung, không tin lời máy gửi (BR-36). */
function mimeOf(bytes: Uint8Array): 'image/jpeg' | 'image/webp' | null {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

const decode = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));

/** Gắn dưới `/owner`. */
export const imageAdmin = new Hono<App>();

imageAdmin.put('/items/:id/image', async (c) => {
  const actor = await requireAdmin(c);
  const { data } = await body(c, imageSchema);
  const mime = mimeOf(decode(data.slice(0, 32)));
  if (!mime) throw new AppError('HC-SYS-903');
  if (!(await repo.saveImage(c.env.DB, c.req.param('id'), mime, data, actor, Date.now()))) {
    throw new AppError('HC-SYS-905');
  }
  c.executionCtx.waitUntil(notifyAll(c.env, 'menu.changed'));
  return c.json({ ok: true });
});

imageAdmin.delete('/items/:id/image', async (c) => {
  const actor = await requireAdmin(c);
  await repo.removeImage(c.env.DB, c.req.param('id'), actor, Date.now());
  c.executionCtx.waitUntil(notifyAll(c.env, 'menu.changed'));
  return c.json({ ok: true });
});

export const images = new Hono<App>();

images.get('/:id', async (c) => {
  const image = await repo.getImage(c.env.DB, c.req.param('id'));
  if (!image) throw new AppError('HC-SYS-905');
  // Địa chỉ đổi mỗi lần tải ảnh mới nên trình duyệt được giữ lâu.
  c.header('Content-Type', image.mime);
  c.header('Cache-Control', 'public, max-age=31536000, immutable');
  c.header('X-Content-Type-Options', 'nosniff');
  return c.body(decode(image.data));
});

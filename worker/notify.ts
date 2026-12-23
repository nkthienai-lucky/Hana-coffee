import type { LiveMessage } from '../shared/api';
import type { Env } from './env';

/** Phát sau khi D1 đã commit; lỗi chỉ ghi log, không làm hỏng yêu cầu. */
export async function notifyAll(env: Env, type: 'menu.changed' | 'shop.changed'): Promise<void> {
  try {
    const hub = env.SHOP_HUB.get(env.SHOP_HUB.idFromName('shop'));
    await hub.broadcastAll({ v: 1, type, version: Date.now() });
  } catch {
    console.warn(JSON.stringify({ ts: Date.now(), route: 'notify', code: 'HC-NET-502' }));
  }
}

export async function notify(
  env: Env,
  type: LiveMessage['type'],
  orderId: string,
  guestId: string | null,
): Promise<void> {
  try {
    const hub = env.SHOP_HUB.get(env.SHOP_HUB.idFromName('shop'));
    await hub.broadcast({ v: 1, type, orderId, version: Date.now() }, guestId);
  } catch {
    console.warn(JSON.stringify({ ts: Date.now(), route: 'notify', code: 'HC-NET-502' }));
  }
}

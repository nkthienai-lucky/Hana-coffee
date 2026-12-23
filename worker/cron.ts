/** Chạy mỗi giờ: chốt ngày (BR-16) rồi gửi báo cáo ngày vừa chốt (BR-30). */
import { businessDate } from '../shared/businessDate';
import type { Env } from './env';
import { getSetting } from './repo/menu';
import { closeDays, dailyReport } from './repo/reports';
import { chatIds } from './repo/zalo';
import { reportText, zaloCall } from './zalo';

const MAX_ATTEMPTS = 24;

export async function runHourly(env: Env, now = Date.now()): Promise<void> {
  const cutoff = await getSetting(env.DB, 'day_cutoff', '04:00');
  const today = businessDate(now, cutoff);
  await closeDays(env.DB, today, now);
  await sendReport(env, businessDate(now - 24 * 60 * 60 * 1000, cutoff), now);
}

async function sendReport(env: Env, date: string, now: number): Promise<void> {
  const chats = await chatIds(env.DB);
  if (!env.ZALO_BOT_TOKEN || chats.length === 0) return;
  // Giữ chỗ trước khi gửi: đã gửi hoặc quá số lần thử thì thôi.
  const claim = await env.DB.prepare(
    `INSERT INTO report_deliveries (business_date, attempts) VALUES (?1, 1)
     ON CONFLICT(business_date) DO UPDATE SET attempts = attempts + 1
     WHERE sent_at IS NULL AND attempts < ?2`,
  )
    .bind(date, MAX_ATTEMPTS)
    .run();
  if (!claim.meta.changes) return;
  const shop = await getSetting(env.DB, 'shop', { name: 'Hana Coffee' });
  const text = reportText(shop.name, await dailyReport(env.DB, date));
  let sent = true;
  for (const chat_id of chats)
    sent = (await zaloCall(env, 'sendMessage', { chat_id, text })) && sent;
  if (!sent) {
    console.warn(JSON.stringify({ ts: now, route: 'cron', code: 'HC-SYS-906' }));
    return;
  }
  await env.DB.prepare('UPDATE report_deliveries SET sent_at = ? WHERE business_date = ?')
    .bind(now, date)
    .run();
}

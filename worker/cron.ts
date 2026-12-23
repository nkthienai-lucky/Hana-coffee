/** Chạy mỗi giờ: chốt ngày (BR-16), tính món gọi nhiều (BR-38), gửi báo cáo ngày vừa chốt (BR-30). */
import { businessDate } from '../shared/businessDate';
import type { Env } from './env';
import { getSetting, saveBestsellers } from './repo/menu';
import { closeDays, dailyReport } from './repo/reports';
import { chatIds } from './repo/zalo';
import { reportText, zaloCall } from './zalo';

const MAX_ATTEMPTS = 24;
const DAY = 24 * 60 * 60 * 1000;
/** Dưới ngưỡng này thì chưa gọi là "được gọi nhiều". */
const BESTSELLER_MIN_CUPS = 5;

export async function runHourly(env: Env, now = Date.now()): Promise<void> {
  const cutoff = await getSetting(env.DB, 'day_cutoff', '04:00');
  const today = businessDate(now, cutoff);
  await closeDays(env.DB, today, now);
  await saveBestsellers(env.DB, businessDate(now - 13 * DAY, cutoff), BESTSELLER_MIN_CUPS, now);
  await sendReport(env, businessDate(now - DAY, cutoff), now);
}

async function sendReport(env: Env, date: string, now: number): Promise<void> {
  const chats = await chatIds(env.DB);
  if (!env.ZALO_BOT_TOKEN || chats.length === 0) return;
  // Giữ chỗ trước khi gửi (`sent_at` âm = giờ giữ chỗ) để hai lần cron chồng nhau không gửi đôi.
  // Chỗ giữ quá 10 phút là lần chạy đã chết giữa chừng, được giữ lại.
  const claim = await env.DB.prepare(
    `INSERT INTO report_deliveries (business_date, attempts, sent_at) VALUES (?1, 1, -?3)
     ON CONFLICT(business_date) DO UPDATE SET attempts = attempts + 1, sent_at = -?3
     WHERE (sent_at IS NULL OR (sent_at < 0 AND -sent_at < ?3 - 600000)) AND attempts < ?2`,
  )
    .bind(date, MAX_ATTEMPTS, now)
    .run();
  if (!claim.meta.changes) return;
  const shop = await getSetting(env.DB, 'shop', { name: 'HANA Coffee' });
  const text = reportText(shop.name, await dailyReport(env.DB, date));
  // Chỉ gửi lại khi không ai nhận được: một tài khoản chặn bot không làm người khác nhận lặp.
  let delivered = 0;
  for (const chat_id of chats) {
    if (await zaloCall(env, 'sendMessage', { chat_id, text })) delivered += 1;
  }
  if (delivered < chats.length) {
    console.warn(JSON.stringify({ ts: now, route: 'cron', code: 'HC-SYS-906' }));
  }
  await env.DB.prepare('UPDATE report_deliveries SET sent_at = ? WHERE business_date = ?')
    .bind(delivered > 0 ? now : null, date)
    .run();
}

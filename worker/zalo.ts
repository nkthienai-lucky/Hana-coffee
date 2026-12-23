/** Zalo Bot Platform (ADR-006). Không ghi token vào log. */
import type { DailyReport } from '../shared/api';
import type { Env } from './env';

export async function zaloCall(env: Env, method: string, body: unknown): Promise<boolean> {
  if (!env.ZALO_BOT_TOKEN) return false;
  try {
    const response = await fetch(
      `https://bot-api.zaloplatforms.com/bot${env.ZALO_BOT_TOKEN}/${method}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      },
    );
    const result = await response.json<{ ok?: boolean }>();
    return result.ok === true;
  } catch {
    return false;
  }
}

const vnd = (amount: number) => `${amount.toLocaleString('vi-VN')}đ`;

/** Chỉ số tổng hợp, không có dữ liệu khách (BR-30). */
export const reportText = (shop: string, r: DailyReport): string =>
  [
    `${shop} - ngày ${r.date}`,
    `Doanh thu: ${vnd(r.net)}`,
    `Tiền mặt: ${vnd(r.cash)}`,
    `Chuyển khoản: ${vnd(r.bank)}`,
    `Hoàn: ${vnd(r.refunded)}`,
    `Số đơn: ${String(r.orderCount)}, hủy: ${String(r.cancelledCount)}`,
    ...(r.topItems.length
      ? [`Bán chạy: ${r.topItems.map((i) => `${i.name} (${String(i.quantity)})`).join(', ')}`]
      : []),
  ].join('\n');

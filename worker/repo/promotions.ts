import type { Promotion } from '../../shared/promotion';

const COLUMNS = `id, name, kind, value, min_total AS minTotal, code, starts_at AS startsAt,
  ends_at AS endsAt, days_mask AS daysMask, from_minute AS fromMinute, to_minute AS toMinute`;

/** Biểu thức con trả mảng JSON các khuyến mãi đang bật, để đọc cùng thực đơn (ADR-008). */
export const PROMOTIONS_JSON = `(SELECT json_group_array(json_object('id', id, 'name', name,
  'kind', kind, 'value', value, 'minTotal', min_total, 'code', code, 'startsAt', starts_at,
  'endsAt', ends_at, 'daysMask', days_mask, 'fromMinute', from_minute, 'toMinute', to_minute))
  FROM promotions WHERE active = 1)`;

export async function activePromotions(db: D1Database): Promise<Promotion[]> {
  const { results } = await db
    .prepare(`SELECT ${COLUMNS} FROM promotions WHERE active = 1`)
    .all<Promotion>();
  return results;
}

export async function allPromotions(db: D1Database): Promise<(Promotion & { active: boolean })[]> {
  const { results } = await db
    .prepare(`SELECT ${COLUMNS}, active FROM promotions ORDER BY active DESC, name`)
    .all<Promotion & { active: number }>();
  return results.map((p) => ({ ...p, active: p.active === 1 }));
}

/* Mỗi lượt gọi D1 đều tốn CPU của Worker (RES-03, issue #19): giữ đường tạo đơn ở mức ít lượt. */
import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import { createGuestOrder } from '../../worker/domain/createOrder';

const testEnv = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
  TEST_SEED: string;
};

function counting(db: D1Database) {
  const trips = { count: 0 };
  const statement = (inner: D1PreparedStatement): D1PreparedStatement & { inner: unknown } =>
    ({
      inner,
      bind: (...values: unknown[]) => statement(inner.bind(...values)),
      first: (column?: string) => {
        trips.count += 1;
        return column === undefined ? inner.first() : inner.first(column);
      },
      all: () => {
        trips.count += 1;
        return inner.all();
      },
      run: () => {
        trips.count += 1;
        return inner.run();
      },
    }) as unknown as D1PreparedStatement & { inner: unknown };
  const wrapped = {
    prepare: (sql: string) => statement(db.prepare(sql)),
    batch: (statements: { inner: D1PreparedStatement }[]) => {
      trips.count += 1;
      return db.batch(statements.map((s) => s.inner));
    },
  } as unknown as D1Database;
  return { wrapped, trips };
}

it('tạo một đơn tốn tối đa 2 lượt gọi D1', async () => {
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
  const seed = testEnv.TEST_SEED.replace(/^--.*$/gm, '')
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  await testEnv.DB.batch(seed.map((s) => testEnv.DB.prepare(s)));

  const { wrapped, trips } = counting(testEnv.DB);
  const { order, created } = await createGuestOrder(
    wrapped,
    { guestId: 'gst_roundtrip', tableCode: 'dev-table-2-Lp4sVn8c' },
    crypto.randomUUID(),
    {
      items: [{ itemId: 'itm_tradao', optionIds: ['opt_size_l'], quantity: 1 }],
      expectedTotal: 42000,
    },
  );

  expect(created).toBe(true);
  expect(order.items).toHaveLength(1);
  expect(order.tableName).toBe('Bàn 2');
  expect(trips.count).toBeLessThanOrEqual(2);
});

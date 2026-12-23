import { describe, expect, it } from 'vitest';
import type { Env } from '../../worker/env';
import { tablePage } from '../../worker/legacy';

const env = {
  LEGACY_HOSTS: 'cu.example.com, cu2.example.com',
  APP_ORIGIN: 'https://moi.example.com',
  ASSETS: { fetch: () => Promise.resolve(new Response('trang')) },
} as unknown as Env;

describe('TC-05: QR đã in ở địa chỉ cũ (BR-22)', () => {
  it('chuyển đến địa chỉ mới, giữ nguyên mã', async () => {
    const response = await tablePage(new Request('https://cu.example.com/t/Ma-ban_123'), env);
    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('https://moi.example.com/t/Ma-ban_123');
  });

  it('địa chỉ hiện tại hoặc chưa cấu hình thì trả trang như thường', async () => {
    const same = await tablePage(new Request('https://moi.example.com/t/abc'), env);
    expect(await same.text()).toBe('trang');
    const unset = { ...env, APP_ORIGIN: undefined } as unknown as Env;
    expect((await tablePage(new Request('https://cu.example.com/t/abc'), unset)).status).toBe(200);
  });
});

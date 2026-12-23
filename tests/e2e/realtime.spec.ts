import { expect, test } from '@playwright/test';

test('TC-10: mất WebSocket, quầy cập nhật trong 6 giây và khách trong 11 giây', async ({
  browser,
}) => {
  const guestContext = await browser.newContext();
  const counterContext = await browser.newContext();
  const guest = await guestContext.newPage();
  const counter = await counterContext.newPage();
  for (const page of [guest, counter]) {
    await page.routeWebSocket(/\/api\/ws/, (socket) => void socket.close());
  }

  await counter.goto('/quay');
  await counter.getByLabel('Token quầy').fill('local-counter');
  await counter.getByRole('button', { name: 'Vào quầy' }).click();
  await expect(counter.getByText('Kết nối chậm')).toBeVisible();

  await guest.goto('/t/dev-table-1-9fK2mQ7x');
  await guest.getByRole('button', { name: 'Thêm Cà phê đen' }).click();
  await guest.getByRole('button', { name: /Xem giỏ/ }).click();
  await guest.getByRole('button', { name: /Gửi đơn/ }).click();
  await expect(guest.getByRole('status')).toHaveText('Đã gửi, chờ quán nhận');
  const heading = await guest.getByTestId('my-order').first().innerText();
  const orderNo = /#(\d+)/.exec(heading)?.[1] ?? '';

  const card = counter
    .getByRole('region', { name: 'Đơn mới' })
    .getByRole('article')
    .filter({ hasText: `#${orderNo} ` });
  await expect(card).toBeVisible({ timeout: 6_000 });
  await card.getByRole('button', { name: 'Nhận' }).click();

  await expect(guest.getByTestId('my-order').first()).toContainText('Quán đã nhận', {
    timeout: 11_000,
  });
  await expect(guest.getByRole('status')).toHaveCount(0);
  await guestContext.close();
  await counterContext.close();
});

test('WebSocket đẩy đơn mới tới quầy ngay', async ({ browser }) => {
  const counter = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();
  await counter.goto('/quay');
  await counter.getByLabel('Token quầy').fill('local-counter');
  await counter.getByRole('button', { name: 'Vào quầy' }).click();
  await expect(counter.getByText('Đã kết nối')).toBeVisible();

  await guest.goto('/t/dev-table-2-Lp4sVn8c');
  await guest.getByRole('button', { name: 'Thêm Bạc xỉu' }).click();
  await guest.getByRole('button', { name: /Xem giỏ/ }).click();
  await guest.getByRole('button', { name: 'Tăng Bạc xỉu' }).click();
  await guest.getByRole('button', { name: 'Thêm ghi chú Bạc xỉu' }).click();
  await guest.getByLabel('Ghi chú Bạc xỉu').fill('ít đá');
  await guest.getByRole('button', { name: /Gửi đơn/ }).click();
  const heading = await guest.getByTestId('my-order').first().innerText();
  const orderNo = /#(\d+)/.exec(heading)?.[1] ?? '';

  // Khi còn kết nối, quầy chỉ hỏi lại mỗi 60 giây nên đây là đường WebSocket.
  const card = counter.getByRole('article').filter({ hasText: `#${orderNo} ` });
  await expect(card).toBeVisible({ timeout: 4_000 });
  await expect(card).toContainText('2 Bạc xỉu');
  await expect(card).toContainText('Ghi chú: ít đá');
  await card.getByRole('button', { name: 'Từ chối' }).click();
  await card.getByRole('button', { name: 'Không có khách' }).click();
  await expect(guest.getByText('Đã hủy')).toBeVisible();
});

test('TC-07, TC-09: báo hết món và tạm ngừng nhận đơn hiện ngay trên máy khách', async ({
  browser,
}) => {
  const counter = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();
  await counter.goto('/quay');
  await counter.getByLabel('Token quầy').fill('local-counter');
  await counter.getByRole('button', { name: 'Vào quầy' }).click();
  await counter.getByRole('button', { name: 'Thực đơn' }).click();

  await guest.goto('/t/dev-table-3-Hq6tBd3w');
  const add = guest.getByRole('button', { name: 'Thêm Trà vải' });
  await expect(add).toBeEnabled();
  const soldOut = counter.getByRole('button', { name: /^Trà vải/ });
  await soldOut.click();
  await expect(add).toBeDisabled();
  await soldOut.click();
  await expect(add).toBeEnabled();

  await counter.getByRole('button', { name: /Đang nhận đơn QR/ }).click();
  await expect(guest.getByText('Quán đang tạm ngừng nhận đơn.')).toBeVisible();
  await counter.getByRole('button', { name: /Đã ngừng nhận đơn QR/ }).click();
  await expect(guest.getByText('Quán đang tạm ngừng nhận đơn.')).toBeHidden();
});

test('TC-18, TC-19: quầy tạo đơn mang đi và thu tiền mặt', async ({ page }) => {
  await page.goto('/quay');
  await page.getByLabel('Token quầy').fill('local-counter');
  await page.getByRole('button', { name: 'Vào quầy' }).click();
  await page.getByRole('button', { name: 'Tạo đơn', exact: true }).click();
  await page.getByRole('button', { name: /^Cà phê muối/ }).click();
  await page.getByRole('button', { name: /^Tạo đơn · / }).click();
  const created = await page.getByText(/Đã tạo đơn #\d+/).innerText();
  const orderNo = /#(\d+)/.exec(created)?.[1] ?? '';

  await page.getByRole('button', { name: 'Bàn và thu tiền' }).click();
  await page.getByRole('button', { name: /Mang đi cần xử lý/ }).click();
  await expect(page.getByText('Phiếu tạm tính — không phải hóa đơn')).toBeVisible();
  const bill = page.getByRole('region', { name: 'Bàn và thu tiền' });
  // Chỉ để đơn vừa tạo được chọn, các đơn mang đi khác bỏ qua.
  for (const box of await bill.getByRole('checkbox').all()) await box.uncheck();
  await bill
    .locator('label', { hasText: `Đơn #${orderNo}` })
    .getByRole('checkbox')
    .check();
  await bill.getByRole('button', { name: 'Tiền mặt' }).click();
  await bill.getByRole('button', { name: 'Đã nhận 30.000đ' }).click();
  await expect(
    bill.locator('label', { hasText: new RegExp(`Đơn #${orderNo}(?!\\d)`) }),
  ).toHaveCount(0);
});

test('TC-37, TC-38: khách gọi nhân viên; quầy xử lý và mở phiếu pha', async ({ browser }) => {
  const counter = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();
  await counter.goto('/quay');
  await counter.getByLabel('Token quầy').fill('local-counter');
  await counter.getByRole('button', { name: 'Vào quầy' }).click();
  await expect(counter.getByText('Đã kết nối')).toBeVisible();

  await guest.goto('/t/dev-table-3-Hq6tBd3w');
  await guest.getByRole('button', { name: 'Gọi quán' }).click();
  await guest.getByRole('button', { name: 'Xin tính tiền' }).click();
  await expect(guest.getByText('Đã báo quán')).toBeVisible();
  const call = counter.getByText('Bàn 3: xin tính tiền');
  await expect(call).toBeVisible({ timeout: 4_000 });
  await counter.getByRole('button', { name: 'Đã xử lý' }).click();
  await expect(call).toBeHidden();

  await guest.getByRole('button', { name: 'Thêm Trà chanh' }).click();
  await guest.getByRole('button', { name: /Xem giỏ/ }).click();
  await guest.getByRole('button', { name: /Gửi đơn/ }).click();
  const heading = await guest.getByTestId('my-order').first().innerText();
  const orderNo = /#(\d+)/.exec(heading)?.[1] ?? '';
  await counter.getByRole('button', { name: `In phiếu pha chế đơn ${orderNo}` }).click();
  const slip = counter.getByTestId('slip');
  await expect(slip).toContainText('PHIẾU PHA CHẾ');
  await expect(slip).toContainText('1 Trà chanh');
  await expect(slip).not.toContainText('đ ');
});

test('TC-22: khách tự hủy đơn đang chờ, quầy bỏ thẻ đơn', async ({ browser }) => {
  const counter = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();
  guest.on('dialog', (dialog) => void dialog.accept());
  await counter.goto('/quay');
  await counter.getByLabel('Token quầy').fill('local-counter');
  await counter.getByRole('button', { name: 'Vào quầy' }).click();
  await expect(counter.getByText('Đã kết nối')).toBeVisible();
  await guest.goto('/t/dev-table-2-Lp4sVn8c');
  await guest.getByRole('button', { name: 'Thêm Cà phê đen' }).click();
  await guest.getByRole('button', { name: /Xem giỏ/ }).click();
  await guest.getByRole('button', { name: /Gửi đơn/ }).click();
  const mine = guest.getByTestId('my-order').first();
  const orderNo = /#(\d+)/.exec(await mine.innerText())?.[1] ?? '';
  const card = counter.getByRole('article').filter({ hasText: `#${orderNo} ` });
  await expect(card).toBeVisible({ timeout: 4_000 });
  await mine.getByRole('button', { name: 'Chi tiết đơn' }).click();
  await mine.getByRole('button', { name: 'Hủy đơn' }).click();
  await expect(mine).toContainText('Đã hủy');
  await expect(card).toBeHidden({ timeout: 4_000 });
});

test('TC-42: quầy quét mã nhận món rồi giao đúng đơn', async ({ browser }) => {
  const counter = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();
  // Giả lập camera và bộ đọc QR: máy chạy test không có.
  // Truyền dạng chuỗi vì mã này chạy trong trình duyệt, test không có kiểu DOM.
  await counter.addInitScript(`
    navigator.mediaDevices.getUserMedia = () => {
      const canvas = document.createElement('canvas');
      canvas.getContext('2d').fillRect(0, 0, 1, 1);
      return Promise.resolve(canvas.captureStream(5));
    };
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.BarcodeDetector = class {
      detect() {
        const rawValue = localStorage.getItem('qr');
        return Promise.resolve(rawValue ? [{ rawValue }] : []);
      }
    };
  `);
  await counter.goto('/quay');
  await counter.getByLabel('Token quầy').fill('local-counter');
  await counter.getByRole('button', { name: 'Vào quầy' }).click();
  await expect(counter.getByText('Đã kết nối')).toBeVisible();
  await guest.goto('/t/dev-table-3-Hq6tBd3w');
  await guest.getByRole('button', { name: 'Thêm Cà phê đen' }).click();
  const sent = guest.waitForResponse(
    (r) => r.url().endsWith('/api/guest/orders') && r.status() === 201,
  );
  await guest.getByRole('button', { name: /Xem giỏ/ }).click();
  await guest.getByRole('button', { name: /Gửi đơn/ }).click();
  const { order } = (await (await sent).json()) as { order: { id: string; orderNo: number } };
  const mine = guest.getByTestId('my-order').filter({ hasText: `#${String(order.orderNo)}:` });
  await mine.getByRole('button', { name: 'Chi tiết đơn' }).click();
  await mine.getByText('Mã nhận món', { exact: true }).click();
  await expect(mine.getByRole('img', { name: 'Mã QR của đơn' })).toBeVisible();

  const card = counter.getByRole('article').filter({ hasText: `#${String(order.orderNo)} ` });
  for (const step of ['Nhận', 'Bắt đầu', 'Xong']) {
    await card.getByRole('button', { name: step, exact: true }).click();
  }
  await expect(card.getByRole('button', { name: 'Đã giao' })).toBeVisible();
  await counter.evaluate(`localStorage.setItem('qr', ${JSON.stringify(order.id)})`);
  await counter.getByRole('button', { name: 'Quét QR giao đơn' }).click();
  await expect(card).toBeVisible(); // quét chưa đổi gì
  await counter.getByRole('button', { name: `Đã giao đơn #${String(order.orderNo)}` }).click();
  await expect(card).toBeHidden({ timeout: 4_000 });
  await expect(mine).toContainText('Đã phục vụ');
});

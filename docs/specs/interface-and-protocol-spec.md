# Đặc tả API, realtime, webhook và VietQR

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `SPEC-API-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `Draft — Chờ duyệt` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [functional-spec.md](functional-spec.md) · [error-codes-and-logging-spec.md](error-codes-and-logging-spec.md) · [ADR-003](../adr/ADR-003-payment-manual-first.md) |

## 1. Quy ước chung
- JSON UTF-8, thời gian epoch ms, tiền số nguyên VND.
- Lỗi luôn có dạng `{"error":{"code":"HC-ORD-303","message":"…","details":{}}}`.
- Zod ở chế độ chặt: trường lạ bị từ chối.
- Yêu cầu ghi từ trình duyệt phải có `Origin` trùng nguồn.

| Phiên | Cookie | Thời hạn |
| :--- | :--- | :--- |
| Khách | `hc_guest`: mã bàn, mã khách, có chữ ký HMAC | 6 giờ |
| Máy quầy | `hc_device`: token ngẫu nhiên, DB chỉ lưu SHA-256 | Đến khi thu hồi |
| Nhân viên | `hc_staff`: gắn với máy, sau khi nhập PIN | 14 giờ |
| Chủ quán | `hc_owner`: sau Google OAuth | 7 ngày |

## 2. REST

| Phương thức | Đường dẫn | Quyền | Việc |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/guest/enter` | Mã bàn | Đổi mã bàn lấy phiên khách; không ghi DB |
| `GET` | `/api/menu` | Công khai | Thực đơn đang bán, có `ETag` |
| `POST` | `/api/guest/orders` | Khách | Tạo đơn |
| `GET` | `/api/guest/orders` | Khách | Đơn của chính máy này |
| `POST` | `/api/guest/orders/:id/cancel` | Khách | Hủy khi còn `PENDING` |
| `GET` | `/api/counter/board` | Nhân viên | Đơn đang xử lý và cờ cảnh báo |
| `POST` | `/api/counter/orders` | Nhân viên | Tạo đơn tại quầy |
| `POST` | `/api/counter/orders/:id/transition` | Nhân viên | `{from, to, reason?}` |
| `GET` | `/api/counter/tables` | Nhân viên | Bàn, phiên mở, số còn phải thu |
| `POST` | `/api/counter/payments` | Nhân viên | `{orderIds, method}` → `payCode`, chuỗi VietQR |
| `POST` | `/api/counter/payments/:id/confirm` | Nhân viên | Xác nhận đã nhận tiền |
| `POST` | `/api/counter/payments/:id/void` | Nhân viên | Hủy khoản đang chờ |
| `POST` | `/api/counter/orders/:id/refunded` | Chủ quán | Ghi nhận đã hoàn |
| `POST` | `/api/counter/sessions/:id/close` | Nhân viên | Đóng bàn |
| `PATCH` | `/api/counter/items/:id/sold-out` | Nhân viên | Bật tắt tạm hết |
| `*` | `/api/owner/menu`, `/tables`, `/staff`, `/devices`, `/settings` | Chủ quán | Quản lý |
| `GET` | `/api/owner/reports/daily?date=` | Chủ quán | Báo cáo; `&format=csv` để xuất |
| `POST` | `/api/device/pair`, `/api/staff/pin` | Mã ghép, máy | Ghép máy, nhập PIN |
| `GET` | `/api/auth/google/start`, `/callback` | — | Đăng nhập chủ quán |
| `GET` | `/api/health` | Công khai | Phiên bản và kết nối D1 |

### 2.1. Tạo đơn

```http
POST /api/guest/orders
Idempotency-Key: 0f0c3a52-6f0e-4c0e-9a55-3f0b1c1f7f11

{
  "items": [
    { "itemId": "itm_tradao", "optionIds": ["opt_size_l", "opt_duong_70"], "quantity": 1, "note": "ít đá" }
  ],
  "expectedTotal": 42000
}
```

- `201` khi tạo mới, `200` khi khóa đã dùng. Trả `{order: {id, orderNo, status, paymentStatus, total, items}}`.
- `expectedTotal` chỉ để so sánh. Khác tổng server tính thì trả `409` `HC-ORD-304` kèm tổng mới; server không bao giờ dùng số này để thu tiền.

## 3. WebSocket

`GET /api/ws`, phân quyền bằng cookie. Máy quầy nhận mọi thay đổi; máy khách chỉ nhận thay đổi của đơn do nó tạo.

```json
{ "v": 1, "type": "order.changed", "orderId": "ord_x", "version": 1766408520000 }
```

- `type`: `order.created`, `order.changed`, `payment.changed`, `menu.changed`, `shop.changed`.
- Client gửi chuỗi `ping` mỗi 30 giây; `ShopHub` trả `pong` bằng auto-response để không bị đánh thức.
- Mã đóng `4401`: hết quyền, phải đăng nhập lại. Các mã khác: nối lại theo `DOC-04`.

## 4. Chuỗi VietQR

Tự dựng theo cấu trúc EMVCo, mỗi trường gồm mã, độ dài 2 chữ số, giá trị. Không gọi dịch vụ tạo ảnh bên ngoài, nên không phụ thuộc và không lộ số tài khoản cho bên thứ ba.

| Trường | Giá trị |
| :--- | :--- |
| `00` | `01` |
| `01` | `12` (có số tiền) |
| `38` | `00` = `A000000727`; `01` = {`00` BIN, `01` số tài khoản}; `02` = `QRIBFTTA` |
| `53` | `704` |
| `54` | Số tiền |
| `58` | `VN` |
| `62` | `08` = mã thanh toán |
| `63` | CRC-16/CCITT-FALSE của toàn chuỗi, gồm cả `6304` |

Mẫu kiểm thử, dùng tài khoản giả (BIN `970436`, tài khoản `0123456789`, `55000`, `HC7K2M9Q`):

```text
00020101021238540010A00000072701240006970436011001234567890208QRIBFTTA53037045405550005802VN62120808HC7K2M9Q6304787A
```

Mã thanh toán: `HC` + 6 ký tự lấy từ `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (không có `I`, `O`, `0`, `1` để khỏi đọc nhầm). Chỉ dùng chữ in hoa và số để không bị ngân hàng đổi nội dung. **Bắt buộc quét thử bằng ít nhất 3 app ngân hàng ở `M0`.**

## 5. Webhook thanh toán (`M2`)

```ts
interface PaymentProvider {
  readonly id: 'PAYOS' | 'SEPAY';
  verify(rawBody: string, headers: Headers): Promise<boolean>;
  parse(rawBody: string): { txId: string; payCode: string | null; amount: number } | null;
}
```

Trình tự chung: đọc nội dung gốc → `verify` → `parse` → `INSERT OR IGNORE` vào `webhook_events` → đối chiếu → cập nhật trong một `batch()` → phát tin.

| | SePay (`/api/webhooks/sepay`) | payOS (`/api/webhooks/payos`) |
| :--- | :--- | :--- |
| Chữ ký | `X-SePay-Signature: sha256=<hex>`, HMAC-SHA256 của `{timestamp}.{raw_body}`; timestamp ở `X-SePay-Timestamp` | Trường `signature` trong JSON, tạo bằng checksum key; đọc lại tài liệu chính thức khi làm |
| Chống gửi lại | Từ chối khi lệch quá 300 giây | Dựa vào chống trùng |
| Khóa chống trùng | `id` | `reference` trong `data`; xác minh tính duy nhất ở spike `M2` |
| Tiền vào | `transferType = "in"`, `transferAmount` | `data.amount` |
| Đối chiếu | `code` hoặc tìm `HC……` trong `content` | `orderCode` đã lưu khi tạo link |
| Phản hồi | `200` với đúng `{"success": true}`, trong 30 giây | `2xx` |

payOS cần gọi API tạo link cho từng khoản và cho biết không có môi trường thử riêng, nên phải thử bằng giao dịch thật giá trị nhỏ. Cần thêm cột lưu `orderCode` bằng migration ở `M2`.

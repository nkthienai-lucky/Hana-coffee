# Đặc tả API, realtime, webhook và VietQR

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `SPEC-API-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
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
| Máy quầy | `hc_device`: token ngẫu nhiên, DB chỉ lưu SHA-256; không cần đăng nhập thêm | Đến khi thu hồi |
| Admin tại quầy | `hc_admin`: trên máy quầy, sau khi nhập mã admin | 5 phút |
| Admin từ xa | `hc_owner`: sau Google OAuth | 7 ngày |

## 2. REST

| Phương thức | Đường dẫn | Quyền | Việc |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/guest/enter` | Mã bàn | Đổi mã bàn lấy phiên khách; không ghi DB |
| `GET` | `/api/menu` | Công khai | Thực đơn đang bán, có `ETag` |
| `POST` | `/api/guest/orders` | Khách | Tạo đơn |
| `GET` | `/api/guest/orders` | Khách | Đơn của chính máy này |
| `POST` | `/api/guest/orders/:id/cancel` | Khách | Hủy khi còn `PENDING` |
| `GET` | `/api/counter/board` | Máy quầy | Đơn đang xử lý |
| `POST` | `/api/counter/orders` | Máy quầy | Tạo đơn tại quầy |
| `POST` | `/api/counter/orders/:id/transition` | Máy quầy | `{from, to, reason?}` |
| `GET` | `/api/counter/tables` | Máy quầy | Bàn kèm phiên mở và đơn, đơn mang đi chưa trả, khoản đang chờ |
| `POST` | `/api/counter/payments` | Máy quầy | `{orderIds, method}` → `payCode`, chuỗi VietQR |
| `POST` | `/api/counter/payments/:id/confirm` | Máy quầy | Xác nhận đã nhận tiền |
| `POST` | `/api/counter/payments/:id/void` | Máy quầy | Hủy khoản đang chờ |
| `POST` | `/api/counter/orders/:id/refunded` | Admin | Ghi nhận đã hoàn |
| `POST` | `/api/counter/sessions/:id/close` | Máy quầy | Đóng bàn |
| `PATCH` | `/api/counter/items/:id/sold-out` | Máy quầy | `{soldOut}` |
| `PATCH` | `/api/counter/options/:id/sold-out` | Máy quầy | `{soldOut}` (`BR-14`) |
| `PATCH` | `/api/counter/accepting-orders` | Máy quầy | `{accepting}` → ghi `settings.accepting_orders`, phát `shop.changed` (`BR-23`) |
| `GET` | `/api/owner/menu` | Admin | Toàn bộ thực đơn kể cả mục đang ẩn |
| `GET` `POST` `PATCH` | `/api/owner/categories`, `/items`, `/option-groups`, `/options`, `/tables` (kèm `/:id`) | Admin | Quản lý; xóa là `active=false` |
| `POST` | `/api/owner/tables/:id/rotate-code` | Admin | Đổi mã bàn (`BR-04`) |
| `GET` `POST` `PATCH` | `/api/owner/promotions` (kèm `/:id`) | Admin | Khuyến mãi (`BR-26`) |
| `PUT` | `/api/owner/admin-code` | `hc_owner` | Đặt mã admin, mở khóa |
| `GET` | `/api/owner/shifts` | Admin | Các ca, tiền phải có và chênh lệch |
| `GET` | `/api/owner/me` | `hc_owner` | Kiểm phiên admin cho trang `/chu` |
| `POST` | `/api/owner/devices/activation-codes` | `hc_owner` | Mã kích hoạt 8 ký tự ngẫu nhiên (bảng chữ như `pay_code`, khoảng 40 bit), một lần, hạn 5 phút; DB chỉ lưu SHA-256 |
| `POST` | `/api/device/activate` | Mã kích hoạt | `{code, label}` → đặt `hc_device` (`BR-20`) |
| `GET` | `/api/owner/devices` | Admin | Danh sách máy |
| `POST` | `/api/owner/devices/:id/revoke` | Admin | Thu hồi máy |
| `GET` `PATCH` | `/api/owner/settings` | Admin | Cài đặt (khóa ở `DOC-05` §3) |
| `GET` | `/api/owner/reports/daily?date=` | Admin | Báo cáo; `&format=csv` để xuất |
| `POST` | `/api/admin/elevate` | `hc_device` | `{code}` → đặt `hc_admin` (`BR-20`) |
| `POST` | `/api/admin/lock` | `hc_device` | Xóa `hc_admin` ngay |
| `POST` | `/api/guest/quote`, `/api/counter/quote` | Khách, Máy quầy | `{items, promoCode?}` → `{subtotal, discount, promotionName, total}`; không ghi DB |
| `POST` | `/api/counter/orders/:id/discount` | Admin | `{amount, reason}` (`BR-27`) |
| `POST` | `/api/counter/sessions/:id/move` | Máy quầy | `{tableId}` chuyển hoặc gộp bàn (`BR-28`) |
| `POST` | `/api/counter/shifts/open`, `/close` | Máy quầy | `{openingCash}`, `{countedCash}` → `{shift: {id, openedAt, closedAt}}`; không trả số phải có (`BR-29`) |
| `GET` | `/api/counter/shifts/current` | Máy quầy | `{shift: {id, openedAt, openingCash} \| null}` |
| `GET` | `/api/counter/print/orders/:id`, `/sessions/:id` | Máy quầy | Dữ liệu phiếu (`BR-31`) |
| `POST` | `/api/guest/calls` | Khách | `{kind: "STAFF" \| "BILL"}` (`BR-32`) |
| `POST` | `/api/counter/calls/:id/done` | Máy quầy | Đã xử lý |
| `POST` | `/api/owner/zalo/link-code` | `hc_owner` | Mã một lần, hạn 10 phút (`ADR-006`) |
| `GET` `DELETE` | `/api/owner/zalo/links` (kèm `/:chatId`) | `hc_owner` | Xem, gỡ tài khoản nhận báo cáo |
| `POST` | `/api/webhooks/zalo` | Token bí mật | Nhận tin liên kết từ admin (`ADR-006`) |
| `GET` | `/api/auth/google/start`, `/callback` | — | Đăng nhập chủ quán |
| `POST` | `/api/auth/google/logout` | — | Đăng xuất admin |
| `GET` | `/api/health` | Công khai | Phiên bản và kết nối D1 |

### 2.1. Tạo đơn

```http
POST /api/guest/orders
Idempotency-Key: <uuid-v4>

{
  "items": [
    { "itemId": "itm_tradao", "optionIds": ["opt_size_l", "opt_duong_70"], "quantity": 1, "note": "ít đá" }
  ],
  "note": "mang ra cùng lúc",
  "nickname": "Na",
  "promoCode": "HANA10",
  "expectedTotal": 42000
}
```

- `note` (đơn) tối đa 200 ký tự, `note` (món) tối đa 100, `nickname` tối đa 20 (`BR-16`); cả ba tùy chọn.
- `promoCode` tùy chọn; `expectedTotal` là số sau giảm. Phản hồi đơn có thêm `subtotal`, `discount`, `promotionName`.
- Đơn khách luôn là `source = QR`, `service_type = DINE_IN`; client không gửi hai trường này.

- `201` khi tạo mới, `200` khi khóa đã dùng bởi cùng máy khách (khác máy: `HC-ORD-308`; sau chốt ngày mã khách đã xóa nên cũng tính là khác máy). Trả `{order: {id, orderNo, status, paymentStatus, total, items}}`.
- `expectedTotal` chỉ để so sánh. Khác tổng server tính thì trả `409` `HC-ORD-304` kèm tổng mới; server không bao giờ dùng số này để thu tiền.

Không đăng nhập Google trên máy quầy. Trên yêu cầu có `hc_device`, server bỏ qua `hc_owner`; `POST /api/device/activate` xóa mọi `hc_owner` còn sót.

Quyền "Admin" chấp nhận `hc_owner`, hoặc `hc_device` kèm `hc_admin`; thiếu thì trả `HC-AUTH-104`. Admin có mọi quyền của Máy quầy. Chuyển sang `CANCELLED` từ `PREPARING` hoặc `READY` cần quyền Admin.

### 2.2. Thân yêu cầu và phản hồi

| Đường dẫn | Yêu cầu | Phản hồi |
| :--- | :--- | :--- |
| `guest/enter` | `{code}` | `{table: {id, name}}` |
| `GET guest/orders` | — | `{orders: [{id, orderNo, status, paymentStatus, total, items}]}` |
| `menu` | — | `{shop: {name}, acceptingOrders, bestsellers: [itemId], categories: [{id, name, items: [{id, name, description, imagePath, basePrice, soldOut, optionGroups: [{id, name, minSelect, maxSelect, options: [{id, name, priceDelta, isDefault, soldOut}]}]}]}]}` |
| `counter/board` | — | `{acceptingOrders, calls: [{id, tableName, kind, createdAt}], orders: [{id, orderNo, tableName, serviceType, status, paymentStatus, total, note, nickname, createdAt, updatedAt, items}]}` |
| `counter/orders` | `{serviceType, tableId?, items, note?, nickname?, promoCode?}` và `Idempotency-Key`; `tableId` bắt buộc khi `DINE_IN`, cấm khi `TAKEAWAY` | `{order}` |
| `GET counter/tables` | — | `{tables: [{id, name, session: {id, openedAt} \| null, orders}], takeaway: orders, payments: [{id, payCode, method, amount, status, vietQr, orderIds}]}` |
| `counter/sessions/:id/move` | `{tableId, merge?}`; bàn đích có khách mà thiếu `merge` thì `HC-TBL-203` | `{ok}` |
| `owner/items/:id/image` (PUT, DELETE, admin) | `{data}` base64 JPEG hoặc WebP | `{ok}` |
| `images/:id` (GET) | — | ảnh, cache một năm |
| `owner/export/:table?after=` (chủ quán) | — | `{rows, next}` |
| `owner/shop` (PUT, admin) | `{name, address?, phone?}` | `{ok}` |
| `owner/inventory` | — | `{ingredients: [{id, name, unit, stock, lowThreshold, active}], recipes: [{ownerType, ownerId, ingredientId, quantity}]}` |
| `owner/ingredients`, `owner/ingredients/:id` | `{name, unit, lowThreshold}`; PATCH `{name?, lowThreshold?, active?}` | `{id}` / `{ok}` |
| `owner/ingredients/:id/moves` | `{type: RECEIVE \| COUNT, quantity}` | `{ok}` |
| `owner/recipes/{items\|options}/:id` (PUT) | `{lines: [{ingredientId, quantity}]}` | `{ok}` |
| `owner/shifts` | — | `{shifts: [{id, openedAt, closedAt, openingCash, countedCash, expectedCash, difference}]}` |
| `owner/zalo/links` | — | `{links: [chatId]}` |
| `counter/print/*` | — | `{shopName, title, orders}` |
| `counter/orders/:id/discount` | `{amount, reason: "COMPLAINT" \| "REGULAR" \| "OTHER"}` | `{ok}` |
| `counter/orders/:id/transition` | `{from, to, reason?}` | `{order}` |
| `guest/orders/:id/cancel` | không có thân; server ghi `cancel_reason = 'GUEST_CANCELLED'` | `{order}` |
| `counter/payments` | `{orderIds, method: "CASH" \| "BANK_MANUAL"}` | `201 {payment: {id, payCode, method, amount, status, vietQr}}`; `vietQr` là `null` khi tiền mặt |
| `counter/payments/:id/confirm` | `{note?}` | `{payment}` |
| `owner/reports/daily` | `date=YYYY-MM-DD` | `{date, cash, bank, refunded, net, orderCount, cancelledCount, reviewCount, topItems: [{name, quantity, amount}]}` |
| `health` | — | `{version, db: "ok"}` |

- `reason` khi quầy từ chối hoặc hủy: `OUT_OF_STOCK`, `NO_CUSTOMER`, `SHOP_CLOSED`, `MISTAKE`, `CUSTOMER_CHANGED` hoặc `OTHER:<tối đa 200 ký tự>`.
- `pay_code` sinh cho cả tiền mặt. Một đơn chỉ nằm trong một khoản `WAITING` hoặc `PAID`: chèn có điều kiện, vi phạm trả `HC-PAY-401`.
- CSV: UTF-8 có BOM, cột `ngay,ma_don,cach_tra,so_tien,trang_thai,thoi_gian`.

`PATCH /api/owner/settings` không nhận khóa `zalo_chat_ids`; khóa này chỉ đổi qua các đường dẫn Zalo ở trên.

## 3. WebSocket

`GET /api/ws`, phân quyền bằng cookie. Máy quầy nhận mọi thay đổi; máy khách chỉ nhận thay đổi của đơn do nó tạo.

```json
{ "v": 1, "type": "order.changed", "orderId": "ord_x", "version": 1766408520000 }
```

- `type`: `order.created`, `order.changed`, `payment.changed`, `menu.changed`, `shop.changed`, `call.changed` (chỉ gửi máy quầy).
- `menu.changed` và `shop.changed` không có `orderId`; gửi cho cả khách và quầy.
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

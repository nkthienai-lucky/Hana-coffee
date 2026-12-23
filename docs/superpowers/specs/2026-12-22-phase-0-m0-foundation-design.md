# Phase 0 / M0 — Nền móng

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `SPEC-P0-M0` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [07-roadmap-and-risk-register.md](../../07-roadmap-and-risk-register.md) · [04-architecture-and-realtime.md](../../04-architecture-and-realtime.md) · [interface-and-protocol-spec.md](../../specs/interface-and-protocol-spec.md) |

## 1. Mục tiêu
Một đơn thật đi trọn đường **điện thoại → Worker → D1 → màn quầy** trên staging, cùng số đo quota. Code phần lõi được giữ lại cho `M1`; giao diện chỉ cần đủ để thử.

## 2. Trong phạm vi

| # | Việc | Kết quả |
| :--- | :--- | :--- |
| 1 | Khung Vite, React, TypeScript chặt, Tailwind, Hono, `wrangler.jsonc` | `npm run dev` chạy web và API cùng lúc |
| 2 | ESLint, Prettier, Vitest; thêm cổng `quality`, `unit`, `bundle` vào CI | CI xanh |
| 3 | `migrations/0001_init.sql` chép từ `docs/specs/schema-v1.sql`; dữ liệu mẫu 8 món, 3 bàn | Chạy được cục bộ và staging |
| 4 | `shared/`: máy trạng thái, tính giá, ngày kinh doanh, VietQR, `AppError` | Test đơn vị cho `TC-02` và chuỗi VietQR mẫu |
| 5 | API `enter`, `menu`, tạo đơn, `GET /api/guest/orders`, `board`, `transition`, `health` | Test `TC-01`, `TC-06`, `TC-12`, `TC-13` |
| 6 | Màn quầy hỏi lại mỗi 5 giây, **sau đó** thêm `ShopHub` với Hibernation API và `GET /api/ws`; trang khách tối giản xem trạng thái đơn, hỏi lại mỗi 10 giây | `TC-10` đạt; thêm cổng `e2e` (chỉ `TC-10`) vào CI |
| 7 | Deploy staging có bảo vệ | `/api/health` trả đúng phiên bản |

Màn quầy ở `M0` chưa có đăng nhập đầy đủ. Ở cục bộ và staging, `POST /api/dev/counter-login {token}` so với secret `COUNTER_DEV_TOKEN` rồi đặt cookie `hc_device` (`HttpOnly`); REST và WebSocket dùng cookie này. `order_events.actor` là `system`. Chỉ dùng dữ liệu giả; gỡ đường dẫn này ở `M1`.

## 3. Ngoài phạm vi
Google OAuth, kích hoạt máy, mã admin, khuyến mãi, quản lý thực đơn, thu tiền, báo cáo, PWA.

## 4. Đo và ghi lại

| Phép đo | Cách làm | Ngưỡng |
| :--- | :--- | :--- |
| Dòng đọc, ghi mỗi đơn trọn vòng đời | `meta.rows_read`, `meta.rows_written` của D1 | Ghi dưới 60 |
| CPU mỗi request | Bảng điều khiển Workers | p90 dưới 8 ms, không request nào bị cắt vì quá CPU ([ADR-008](../../adr/ADR-008-cpu-threshold.md)) |
| Trễ từ gửi đơn đến quầy | Dấu thời gian hai đầu, 4G thật | p95 dưới 2 giây |
| Thời gian chạy của `ShopHub` | Mở 3 kết nối, để yên 30 phút | Gần như không tăng khi không có sự kiện |

Ghi kết quả vào `docs/research/` kèm ngày, rồi cập nhật bảng quota ở `DOC-06`.

## 5. Cổng nghiệm thu

**Tự động**: CI xanh; các `TC` ở §2 đạt; JS trang khách dưới 100 KB gzip.

**Bằng tay, cần bạn làm**
- [ ] Mở link staging bằng 4G Viettel, VinaPhone, MobiFone.
- [ ] In một QR bàn và quét bằng iPhone lẫn Android.
- [ ] In thử một phiếu từ máy tính bảng Android ra máy in nhiệt của quán.
- [ ] Tạo Zalo Bot và nhận một tin thử gửi từ staging.
- [ ] Quét VietQR bằng 3 app ngân hàng, kiểm đúng số tiền và nội dung. Không cần bấm chuyển.
- [ ] QR in thử ở `M0` là tạm, bỏ sau khi thử. `OD-04` chốt trước khi in QR dùng thật; `OD-01`, `OD-02` chốt trước `M1`.

**Dừng và xem lại kiến trúc nếu**: `workers.dev` không mở được ở một nhà mạng lớn, hoặc mỗi đơn ghi quá 150 dòng.

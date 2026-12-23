# 06 — Stack, quota và triển khai

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `DOC-06` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [ADR-001](adr/ADR-001-zero-cost-platform.md) · [RES-01](research/2026-12-22-zero-cost-feasibility.md) · [sdlc-and-cicd-spec.md](specs/sdlc-and-cicd-spec.md) |

## 1. Stack

| Lớp | Chọn | Ghi chú |
| :--- | :--- | :--- |
| Giao diện | React 19, Vite, TypeScript, Tailwind CSS 4 | Cùng họ công nghệ với `lingo-live` |
| API | Cloudflare Worker, Hono | Một Worker phục vụ cả tài nguyên tĩnh |
| Dữ liệu | Cloudflare D1 | SQL thuần, không ORM |
| Realtime | Durable Object SQLite, Hibernation API | Gói Free chỉ dùng được loại SQLite |
| Kiểm dữ liệu | Zod | Dùng chung client và server |
| Sinh QR | Thư viện nhẹ, tải khi cần | Chuỗi VietQR tự dựng trong `shared/` |
| Kiểm thử | Vitest, Playwright | D1 và Durable Object chạy cục bộ |

Phiên bản chính xác được khóa bằng lockfile ở `M0`. Kiểm tra độ tương thích giữa TypeScript, `typescript-eslint` và Vite trước khi chọn bản mới nhất.

## 2. Danh sách dịch vụ và chi phí

| Dịch vụ | Dùng cho | Chi phí |
| :--- | :--- | :--- |
| Cloudflare Workers Free | Web, API, realtime, D1 | 0đ |
| GitHub Free | Mã nguồn, CI | 0đ (repo công khai) |
| Google OAuth | Chủ quán đăng nhập | 0đ |
| Zalo Bot Platform | Gửi báo cáo ngày cho admin | Gói miễn phí, xem `ADR-006` |
| payOS hoặc SePay | Tự xác nhận tiền (`M2`, tùy chọn) | 0đ có điều kiện, xem `ADR-003` |

Thêm dòng vào bảng này cần một ADR (`BR-21`).

## 3. Ngân sách quota cho 300 đơn mỗi ngày

Ước tính trước khi có code, **phải đo lại ở `M0`**. Giả định: mỗi đơn 3 dòng món, 2 máy quầy mở 14 giờ.

| Quota mỗi ngày | Giới hạn Free | Ước tính | Tỷ lệ |
| :--- | :--- | :--- | :--- |
| Worker request | 100.000 | 300 × 25 = 7.500, cộng 2 máy × 840 lần tải lại = 9.180 | 9% |
| — nếu realtime hỏng cả ngày | 100.000 | 2 máy × 14 giờ × 720 = 20.160, cộng khoảng 15.000 của khách và đơn | 35% |
| D1 dòng ghi | 100.000 | 300 × 40 = 12.000 | 12% |
| D1 dòng đọc | 5.000.000 | 600 lần thực đơn × 200, 20.160 lần bảng quầy × 60, cộng khác: khoảng 1,5 triệu | 30% |
| Durable Object request | 100.000 | 300 × 10 = 3.000 | 3% |

Quota làm mới lúc 00:00 UTC, tức **07:00 sáng giờ Việt Nam**. Nút thắt đầu tiên là dòng ghi D1: khoảng 100.000 ÷ 40 = 2.500 đơn mỗi ngày. Các quota này tính chung cho **cả tài khoản Cloudflare**, nên `lingo-live` nếu cùng tài khoản cũng dùng chung.

Số đo thật đầu tiên: [RES-03](research/2026-12-23-m0-staging-measurements.md). Dòng ghi mỗi đơn khớp ước tính; ngưỡng CPU đã chỉnh theo [ADR-008](adr/ADR-008-cpu-threshold.md).

## 4. Triển khai lần đầu (chạy ở `M0`)

```bash
npx wrangler login
npx wrangler d1 create hana-coffee --location apac   # chép database_id vào wrangler.jsonc
npx wrangler d1 migrations apply hana-coffee --remote
npx wrangler secret put SESSION_SECRET
npx wrangler secret put PIN_PEPPER
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put OWNER_EMAILS
npx wrangler secret put ZALO_BOT_TOKEN
npx wrangler secret put ZALO_WEBHOOK_SECRET
npx wrangler deploy
```

**Staging** deploy tự động từ CI khi vào `main`. Thiếu secret thì job đỏ. Sau deploy, `/api/health` phải trả đúng `<phiên bản>+<sha ngắn>`. Đặt ba secret ở GitHub (Settings → Secrets and variables → Actions):

| Secret | Giá trị |
| :--- | :--- |
| `CLOUDFLARE_API_TOKEN` | Token có quyền *Workers Scripts: Edit* và *D1: Edit* |
| `CLOUDFLARE_ACCOUNT_ID` | ID tài khoản Cloudflare |

- Đăng nhập admin cần một *OAuth client* loại **Web application** ở Google Cloud Console (miễn phí), rồi đặt 3 secret `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OWNER_EMAILS` cho Worker (dashboard → Worker → *Settings* → *Variables and Secrets*, loại **Secret**). Deploy sau đó giữ nguyên các secret này.
- URI chuyển hướng Google: `https://<host>/api/auth/google/callback`.
- Tạo thêm `hana-coffee-staging` với D1 (`--location apac`) và secret riêng. Không thử nghiệm trên dữ liệu thật.
- Chọn vùng D1 gần Việt Nam (`--location apac`) khi tạo; không đổi được về sau.
- Mở `*.workers.dev` bằng 4G của Viettel, VinaPhone, MobiFone trước khi in QR (`R-02`).

## 5. Khi quán lớn hơn
Dấu hiệu cần xem lại: vượt 50% một quota trong 3 ngày liên tiếp. Thứ tự xử lý: thêm cache thực đơn, giảm index, giảm tần suất hỏi lại, rồi mới cân nhắc Workers Paid (tối thiểu 5 USD mỗi tháng).

## Cron và Zalo Bot

- Staging không đặt cron (gói Free giới hạn 5 cron mỗi tài khoản).
- Worker có cron `7 * * * *`: chốt ngày (`BR-16`) rồi gửi báo cáo ngày vừa chốt (`BR-30`).
- Zalo: tạo bot ở Zalo Bot Platform, đặt secret `ZALO_BOT_TOKEN` cho Worker (`npx wrangler secret put ZALO_BOT_TOKEN`). `ZALO_WEBHOOK_SECRET` do script deploy tự sinh.
- Sau đó admin vào `/chu` → "Báo cáo qua Zalo" → tạo mã và nhắn mã cho bot. App tự đăng ký webhook.

## Đổi tên miền

QR đã in trỏ địa chỉ cũ nên phải giữ địa chỉ đó chạy (`BR-22`). Sau khi gắn tên miền mới, đặt 2 biến cho Worker: `APP_ORIGIN` (địa chỉ mới, dạng `https://…`) và `LEGACY_HOSTS` (host cũ, cách nhau bằng dấu phẩy) trong `vars` của `wrangler.jsonc` (staging đặt riêng ở `env.staging.vars`, Wrangler không kế thừa `vars`).

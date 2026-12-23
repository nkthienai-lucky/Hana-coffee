# CI/CD, sao lưu và vận hành

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `SPEC-OPS-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [06-tech-stack-and-deployment.md](../06-tech-stack-and-deployment.md) · [end-to-end-playbook.md](end-to-end-playbook.md) |

## 1. Môi trường

| Môi trường | Worker | D1 | Khi nào |
| :--- | :--- | :--- | :--- |
| Cục bộ | `wrangler dev` | SQLite cục bộ | Phát triển |
| Staging | `hana-coffee-staging` | `hana-coffee-staging` | Mỗi lần vào `main` |
| Production | `hana-coffee` | `hana-coffee` | Chạy tay workflow `Release` |

## 2. Phiên bản
SemVer, Conventional Commits. `0.1.0` là bản `M0`, `1.0.0` là ngày đầu bán thật sau cổng `M1`.

## 3. Các cổng CI

| Cổng | Có từ | Nội dung |
| :--- | :--- | :--- |
| `docs` | Bây giờ | `npm run validate` |
| `security` | Bây giờ | Gitleaks |
| `quality` | `M0` | ESLint, Prettier, `tsc`, `npm audit` mức cao |
| `unit` | `M0` | Vitest cho `shared/` và Worker |
| `bundle` | `M0` | JS trang khách dưới 100 KB gzip |
| `e2e` | `M0` | `M0`: Playwright Chromium, chỉ `TC-10`; từ `M1`: mọi ca E2E trên Chromium và WebKit |
| `deploy-staging` | `M0` | Migration, deploy; `/api/health` phải trả `<phiên bản>+<sha ngắn>`; thiếu secret thì đỏ |
| `deploy-production` | `M0` (dùng thật từ `M1`) | Workflow `Release`: chạy tay, có bước duyệt, tự tạo tag |

Token Cloudflare dùng cho CI chỉ có quyền Workers và D1 của dự án này.

## 4. Thứ tự phát hành
1. Ngoài giờ mở cửa.
2. Đổi `version` trong `package.json`, chuyển mục `[Unreleased]` của `CHANGELOG.md` thành `[X.Y.Z]`, merge qua PR.
3. Khi CI của `main` xanh, chạy workflow `Release` từ `main`, để trống ô tag, rồi duyệt. Workflow ghi bookmark D1 Time Travel, chạy migration (chỉ thêm), deploy, kiểm `/api/health`, rồi tạo tag `vX.Y.Z` cùng GitHub Release.
4. Đặt một đơn thử từ QR thật, rồi hủy với lý do "Đơn thử".

Trước lần đầu: tạo D1 `hana-coffee` và điền `database_id` vào `wrangler.jsonc` (`DOC-06` §4).

Nếu deploy xong mà job `GitHub Release` đỏ: bấm "Re-run failed jobs" (không chạy workflow mới, vì lượt mới sẽ lấy commit mới hơn). Vẫn đỏ thì tự đẩy tag vào đúng commit đã deploy theo lệnh in trong log, rồi "Re-run failed jobs".

## 5. Rollback
- **Code**: `npx wrangler rollback`. Vì migration chỉ thêm nên bản cũ vẫn chạy với schema mới.
- **Dữ liệu**: D1 Time Travel, tối đa 7 ngày ở gói Free. Bookmark trước mỗi lần phát hành nằm trong log của job `Deploy production`. Khôi phục ghi đè toàn bộ DB, nên xuất bản hiện tại trước và nhập lại các đơn phát sinh sau mốc khôi phục.

## 6. Sao lưu
- Hằng tuần: `npx wrangler d1 export hana-coffee --remote --output backup-YYYY-MM-DD.sql`, cất ngoài Git.
- Hằng tháng: chủ quán xuất CSV doanh thu.
- Mỗi quý: thử nạp một bản sao vào staging.

## 7. Theo dõi

| Tín hiệu | Ngưỡng | Hành động |
| :--- | :--- | :--- |
| Quota bất kỳ trong ngày | 70% | Tìm truy vấn quét bảng, tăng cache |
| Đơn `PENDING` lâu nhất | 2 phút | Kiểm chuông và máy quầy |
| Khoản `REVIEW` chưa xử lý | Cuối ngày | Đối soát với sao kê |
| Tỷ lệ lỗi 5xx | 1% trong 10 phút | Xem log, cân nhắc rollback |

## 8. Sự cố
`SEV-1`: không nhận được đơn hoặc sai tiền → bán bằng giấy, rollback, tìm nguyên nhân sau. `SEV-2`: chậm, mất realtime. Mỗi sự cố `SEV-1` phải để lại một `TC` mới.

Sau lần phát hành đầu, đặt biến repo `PRODUCTION_URL` (địa chỉ production) để workflow chặn tag cũ hơn bản đang chạy. Nếu production đang hỏng nên `/api/health` không trả lời mà cần phát hành bản sửa, tạm xóa biến này, phát hành, rồi đặt lại.

## Theo dõi và bản sao của chủ quán

- Workflow `Monitor` gọi `/api/health` của `PRODUCTION_URL` mỗi 15 phút (lịch của GitHub có thể trễ). Lỗi thì GitHub gửi email theo cài đặt thông báo Actions của chủ repo. GitHub tắt lịch sau 60 ngày repo không có hoạt động; khi đó bật lại ở tab Actions.
- Chủ quán tải bản sao dữ liệu ở `/chu` → "Sao lưu" (`BR-37`), nên làm hằng tuần. Đây là bản để giữ lâu và tra cứu; khôi phục trong 7 ngày vẫn dùng D1 Time Travel, app chưa có chức năng nạp lại tệp này.

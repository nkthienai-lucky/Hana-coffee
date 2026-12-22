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
| Production | `hana-coffee` | `hana-coffee` | Chạy tay từ tag |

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
| `deploy-staging` | `M0` | Migration, deploy, gọi `/api/health` |
| `deploy-production` | `M1` | Chạy tay, có bước duyệt |

Token Cloudflare dùng cho CI chỉ có quyền Workers và D1 của dự án này.

## 4. Thứ tự phát hành
1. Ngoài giờ mở cửa. 2. Xuất bản sao D1. 3. Chạy migration (chỉ thêm). 4. Deploy. 5. Đặt một đơn thử từ QR thật, rồi hủy với lý do "Đơn thử".

## 5. Rollback
- **Code**: `npx wrangler rollback`. Vì migration chỉ thêm nên bản cũ vẫn chạy với schema mới.
- **Dữ liệu**: D1 Time Travel, tối đa 7 ngày ở gói Free. Khôi phục ghi đè toàn bộ DB, nên xuất bản hiện tại trước và nhập lại các đơn phát sinh sau mốc khôi phục.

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

# Changelog

Theo [Keep a Changelog](https://keepachangelog.com/) và [SemVer](https://semver.org/).

## [Unreleased]

- Quầy: thu tiền mang đi theo từng đơn, thêm món từ phiếu bàn, nút "Pha xong", chống bấm đúp, thu tiền ngay trên thẻ, lý do hủy "Nhập nhầm" và "Khách đổi ý".
- Chủ quán: thêm nhiều món liên tiếp, tạo sẵn size M/L, tạo nhanh nhiều bàn, sắp xếp nhóm và món, danh sách việc cần cài lần đầu; sửa thứ tự size bị xáo.

- Trang khách: gọi lại món hoặc "Hủy & sửa lại", thẻ đơn thu gọn kèm số chưa trả và nút xin tính tiền, "Thêm 1 như trước", báo đỏ món không còn gửi được, và hàng "Được gọi nhiều" từ đơn thật (`BR-38`).
- Gỡ cron của staging để nhường chỗ cho production.
- Workflow `Release` tự lấy số phiên bản và tạo tag sau khi deploy.

## [0.1.0] - 2026-12-23

Bản phát hành production đầu tiên.

- Nâng cấp giao diện toàn bộ: khách chọn size/topping trong bảng riêng và theo dõi đơn theo bước; quầy có thanh bên, thẻ đơn theo màu và độ trễ; trang chủ quán có màn "Hôm nay", thanh điều hướng và biểu đồ 7 ngày.

- Làm lại giao diện theo phương án A: trang khách dạng lưới món, lọc theo nhóm, giỏ trượt từ dưới lên; mô tả món; ly minh họa khi chưa có ảnh; quầy và trang chủ quán cùng phong cách.

- Chủ quán tải bản sao lưu ở `/chu`; workflow `Monitor` báo khi app sập (cần biến `PRODUCTION_URL`).

- Ảnh món: admin tải lên từ màn quản lý, khách thấy trong thực đơn (migration `0004`).

- Giao diện theo logo và màu của quán; mục quản lý ở quầy chia tab; admin sửa tên, địa chỉ, số điện thoại (in trên phiếu tạm tính).

- `M3` `FR-19`: khách hiện mã nhận món, quầy quét để giao đúng đơn.

- `M2` `FR-18`: kho nguyên liệu, định lượng theo món và tùy chọn, tự trừ khi bắt đầu pha, cảnh báo sắp hết (migration `0003`).

- Hướng dẫn nhân viên (`DOC-08`); workflow `Release` chặn thêm tag cũ hơn bản đang chạy (biến `PRODUCTION_URL`).

### Added (M0)
- Workflow `Release`: phát hành production từ tag, có người duyệt, bookmark D1 trước migration.
- Hiệu năng: tạo đơn giảm từ 10 xuống 6 lượt gọi D1 để bớt CPU (#19).
- Khung React, Hono, D1, Durable Object `ShopHub`; luồng khách gọi món đến màn quầy.
- CI: lint, kiểm kiểu, audit, test, cổng bundle, e2e `TC-10`.
- Số đo staging đầu tiên (`RES-03`).
- Sửa: thu hồi máy thì màn quầy đổi ngay, không đợi vài giây.
- Chuyển hướng `/t/<mã>` từ tên miền cũ (`LEGACY_HOSTS`, `APP_ORIGIN`); bổ sung `TC-05`, `TC-08`, `TC-11`, `TC-30`.
- Admin ẩn/hiện được tùy chọn và nhóm tùy chọn (migration `0002`).
- `M1` lát 5: khách và quầy hủy đơn (đơn đã pha cần mã admin), mở và chốt ca, doanh thu ngày và CSV, chốt ngày tự xóa dữ liệu khách, gửi báo cáo qua Zalo Bot.
- `M1` lát 4: khuyến mãi (%, số tiền, mã, giờ vàng), giảm tay có mã admin, in phiếu tạm tính và phiếu pha 58/80 mm, khách gọi nhân viên hoặc xin tính tiền.
- `M1` lát 3: quầy tạo đơn tại bàn hoặc mang đi; bàn, chuyển và gộp bàn, đóng bàn; thu tiền mặt hoặc VietQR, đổi cách trả, ghi đã hoàn; cài tài khoản nhận tiền.
- `M1` lát 2: quản lý bàn, đổi mã, in QR khổ A4; chuông, giữ màn hình sáng, đồng hồ chờ, chọn lý do từ chối ở quầy; cài màn quầy lên máy tính bảng; khách chỉnh số ly và ghi chú.
- `M1` lát 1c: quản lý thực đơn (thêm, sửa, ẩn món; nhóm món; tùy chọn), báo hết món và tạm ngừng nhận đơn trên màn quầy; máy khách cập nhật ngay.
- Đổi: đăng nhập thử bằng token chỉ còn ở cục bộ; staging dùng mã kích hoạt.
- `M1` lát 1a: đăng nhập admin bằng Google, kích hoạt và thu hồi máy quầy, mã admin, trang `/chu`.
- Máy quầy dùng token lưu băm trong D1 thay cho cookie ký; máy đã đăng nhập bằng cách cũ phải vào lại.
- Chốt cho `M1`: chỉ trả sau (`OD-02`); ảnh món là tệp tĩnh trong repo, chưa tải từ app.
- Ngưỡng CPU của `M0` đổi thành p90 dưới 8 ms (`ADR-008`).
- Tạo đơn còn hai lượt gọi D1 và ít câu lệnh hơn để giảm CPU (#19).
- Sửa: đơn bị chặn không còn tiêu số đơn hay mở phiên bàn rỗng (#17).
- Sửa: thông báo "Đã gửi, chờ quán nhận" tự mất khi đơn đổi trạng thái (#20).
- Cổng `deploy-staging` chạy khi vào `main`: thiếu secret thì đỏ, deploy xong phải thấy đúng commit ở `/api/health`.

### Changed
- Phạm vi `M1` gồm khuyến mãi, quản lý bàn, ca, in phiếu, gọi nhân viên, báo cáo Zalo; một admin và máy quầy không đăng nhập (`ADR-006`, `ADR-007`).
- Chuẩn hoá tài liệu: trạng thái `DRAFT`, hợp đồng API và schema (`pairing_codes`, `payments.note`), mã lỗi mới, `TC-30`, `TC-31`, chốt ngày bằng cron, cổng `e2e` từ `M0`.

### Added
- `validate:docs` kiểm giá trị trạng thái của tài liệu; skill quy trình cho phép tự merge PR đạt luồng, kể cả PR thêm ADR.
- Bộ tài liệu nền `v1.0`: PRD, quy trình vận hành, UX, kiến trúc, dữ liệu, triển khai, lộ trình, 7 đặc tả, 5 ADR.
- Báo cáo nghiên cứu khả thi 0đ (`RES-01`).
- Schema D1 v1 và script kiểm ràng buộc, kiểm chuỗi VietQR mẫu.
- Skill quy trình giao việc, `LESSONS.md`, `CLAUDE.md`.
- CI: kiểm link, Doc ID, truy vết `FR/BR → TC`, quét secret.

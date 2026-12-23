# 07 — Lộ trình và sổ rủi ro

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `DOC-07` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [PROJECT_STATE.md](PROJECT_STATE.md) · [qa-and-test-spec.md](specs/qa-and-test-spec.md) |

## 1. Lộ trình

### M0 — Nền móng
Chứng minh các giả định rủi ro nhất trước khi làm giao diện. Chi tiết: [SPEC-P0-M0](superpowers/specs/2026-12-22-phase-0-m0-foundation-design.md).
- [ ] Khung dự án, CI, deploy staging.
- [ ] Một đơn đi từ điện thoại qua D1 tới màn quầy bằng WebSocket.
- [ ] Đo quota thật cho mỗi đơn; quét thử VietQR bằng app ngân hàng; mở link trên 4G ba nhà mạng.

### M1 — Bán được thật, đủ chức năng quán
Làm theo lát dọc, mỗi lát dùng thử được ngay:
1. [ ] Admin đăng nhập, kích hoạt máy quầy, mã admin, thực đơn (`FR-01`, `FR-09`).
2. [ ] QR bàn, khách gọi món, màn quầy, cài lên máy tính bảng (`FR-02` → `FR-05`, `FR-15`).
3. [ ] Đơn tại quầy, quản lý bàn, thu tiền (`FR-06` → `FR-08`, `FR-22`).
4. [ ] Khuyến mãi, in phiếu, gọi nhân viên (`FR-17`, `FR-16`, `FR-13`).
5. [ ] Hủy đơn, ca làm, báo cáo, gửi Zalo (`FR-10`, `FR-11`, `FR-14`, `FR-21`).
6. [ ] Chạy thử 3 ngày với 2–3 bàn, song song sổ giấy.

### M2 — Tự động hơn
- [ ] Tự xác nhận chuyển khoản (`FR-12`), trừ nguyên liệu (`FR-18`, đã viết), bật trả trước (`OD-02`).

### M3 — Mở rộng
- [ ] Chỉ làm `FR-19`, `FR-20` khi quán thật sự cần. Mỗi tính năng có đặc tả riêng.

## 2. Sổ rủi ro

| Mã | Rủi ro | Mức | Dấu hiệu | Xử lý |
| :--- | :--- | :--- | :--- | :--- |
| **R-01** | Hết quota miễn phí giữa giờ bán | Cao | `HC-SYS-902`, biểu đồ quota tăng nhanh | Ngân sách dưới 50%, cảnh báo ở 70%, index đúng chỗ, bán bằng giấy khi sự cố |
| **R-02** | `*.workers.dev` chậm hoặc bị chặn ở một số mạng | Cao | Khách quét không mở được | Thử 4G ba nhà mạng ở `M0`; nếu lỗi thì mua tên miền trước khi in QR |
| **R-03** | Đổi tên miền làm hỏng QR đã in | Cao | Khách gặp trang lỗi | Chốt `OD-04` trước khi in; giữ địa chỉ cũ chuyển hướng (`BR-22`) |
| **R-04** | Xác nhận nhầm tiền chưa vào | Cao | Sổ lệch với sao kê | `BR-10`, ghi tên người xác nhận, đối soát cuối ngày |
| **R-05** | Đơn phá từ ảnh chụp QR | Trung bình | Nhiều đơn bị từ chối từ một bàn | Quầy duyệt, giới hạn tần suất, đổi mã bàn |
| **R-06** | payOS hoặc SePay đổi chính sách miễn phí | Trung bình | Email thông báo, bảng giá mới | Interface thay thế được, luôn còn xác nhận tay |
| **R-07** | Không nghe chuông vì trình duyệt chặn hoặc máy ngủ | Cao | Đơn chờ quá 2 phút | Bật chuông đầu ca, giữ màn hình sáng, đơn thử mỗi sáng |
| **R-08** | Vướng quy định hóa đơn điện tử | Cao | Doanh thu gần 1 tỷ đồng mỗi năm | Chốt `OD-05`, phiếu ghi rõ không phải hóa đơn, hỏi kế toán |
| **R-09** | Mất dữ liệu do lệnh hoặc migration sai | Cao | Báo cáo thiếu | D1 khôi phục được trong 7 ngày, xuất CSV hằng tuần, staging riêng |
| **R-10** | Một người bảo trì, hỏng lúc đông khách | Trung bình | — | Rollback một lệnh, thực đơn giấy, không deploy trong giờ mở cửa |
| **R-11** | Máy in nhiệt không in được từ trình duyệt Android | Cao | Phiếu không ra hoặc tràn lề | Thử đúng máy ở `M0` trước khi mua thêm; chọn máy có dịch vụ in Android |
| **R-12** | Zalo Bot đổi hạn mức hoặc không gửi chủ động được | Trung bình | Lỗi 429, admin không nhận tin | Thử ở `M0`; báo cáo luôn xem được trong app |

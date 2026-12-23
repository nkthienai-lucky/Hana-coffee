# Đặc tả kiểm thử

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `SPEC-QA-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [functional-spec.md](functional-spec.md) · [07-roadmap-and-risk-register.md](../07-roadmap-and-risk-register.md) |

## 1. Các tầng

| Tầng | Công cụ | Phạm vi |
| :--- | :--- | :--- |
| Đơn vị | Vitest | Trạng thái, tính giá, ngày kinh doanh, VietQR, chữ ký |
| Worker | Vitest với D1 và Durable Object cục bộ | API, phân quyền, ghi đồng thời |
| E2E | Playwright (Chromium, WebKit) | Luồng khách – quầy – thu tiền |
| Tay | Máy thật | Quét QR giấy, chuông, app ngân hàng, 4G |

## 2. Ca kiểm thử

| Mã | Kịch bản | Kết quả mong đợi | Quy tắc | Tầng |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Gửi đơn kèm trường giá, hoặc sửa `expectedTotal` | Bị từ chối, hoặc trả `HC-ORD-304`; không bao giờ lưu giá của client | BR-01 | Worker |
| **TC-02** | Món 35.000, size L +7.000, topping +5.000, số lượng 3 | Tổng 141.000, kiểu số nguyên | BR-02 | Đơn vị |
| **TC-03** | Đặt đơn rồi đổi tên và giá món | Đơn cũ và báo cáo giữ nguyên | BR-03 | Worker |
| **TC-04** | Đổi mã bàn rồi dùng mã cũ, kể cả từ phiên khách đã mở | `HC-TBL-201`, không tạo đơn | BR-04 | Worker |
| **TC-05** | Mở `/t/<mã>` ở địa chỉ cũ sau khi đổi tên miền | Chuyển đến địa chỉ mới, giữ nguyên mã (thử bằng biến `LEGACY_HOSTS`) | BR-22 | E2E |
| **TC-06** | Gửi 5 yêu cầu đồng thời cùng `Idempotency-Key` | Đúng 1 đơn, 5 phản hồi cùng mã đơn; máy khác dùng lại khóa nhận `HC-ORD-308` | BR-06 | Worker |
| **TC-07** | Món hết sau khi khách đã bỏ vào giỏ | `HC-ORD-303` nêu tên món, giỏ còn nguyên | BR-14 | E2E |
| **TC-08** | Gửi đơn `PENDING` thứ 4 của bàn; đơn có 21 dòng món; đơn thứ 11 của bàn trong 10 phút; số lượng 21 | `HC-ORD-306`; `HC-ORD-302`; `HC-ORD-306`; `HC-ORD-302` | BR-13 | Worker |
| **TC-09** | Tắt nhận đơn | Khách xem được, không gửi được; quầy vẫn tạo được đơn | BR-23 | E2E |
| **TC-10** | Ngắt WebSocket ở quầy và khách, rồi tạo và đổi đơn | Quầy cập nhật trong 6 giây, khách trong 11 giây | BR-17 | E2E |
| **TC-11** | Máy B đọc đơn của máy A cùng bàn | `HC-ORD-307` và không nhận tin WebSocket | BR-25 | Worker |
| **TC-12** | Hai nhân viên cùng bấm Nhận | Một thành công, một `HC-ORD-305`, một dòng nhật ký | BR-07 | Worker |
| **TC-13** | Tạo 50 đơn đồng thời; đơn lúc 03:59 và 04:01 | Không trùng số; hai đơn thuộc hai ngày kinh doanh | BR-15 | Worker |
| **TC-14** | Quầy tạo đơn mang đi; đơn QR chưa được nhận | Đơn quầy ở `CONFIRMED`; đơn QR không vào hàng chờ pha | BR-05 | E2E |
| **TC-15** | Hai khách cùng gửi đơn đầu tiên của bàn | Một phiên mở, hai đơn cùng phiên | BR-24 | Worker |
| **TC-16** | Đóng bàn khi còn đơn chưa trả, rồi sau khi trả đủ | `HC-TBL-202`, rồi đóng được; khách sau không thấy đơn cũ | BR-24, BR-25 | E2E |
| **TC-17** | Trả tiền khi đơn đang pha; giao xong khi chưa trả | Hai trạng thái không ảnh hưởng nhau | BR-08 | Worker |
| **TC-18** | Xác nhận chuyển khoản tay | Lưu máy và giờ; nút có cảnh báo và số tiền | BR-10 | E2E |
| **TC-19** | Mở màn tính tiền và bản in | Có dòng "không phải hóa đơn" | BR-18 | E2E |
| **TC-20** | Sai mã admin 5 lần; nhập mã trên máy chưa kích hoạt | Khóa 15 phút; bị từ chối | BR-20 | Worker |
| **TC-21** | Thu hồi máy đang mở màn quầy; sửa giá không có mã admin; chờ quá 5 phút sau khi nhập mã | `HC-AUTH-105`, WebSocket đóng `4401`; `HC-AUTH-104`; `HC-AUTH-104` | BR-20 | Worker |
| **TC-22** | Khách, máy quầy, admin hủy ở từng trạng thái; hủy không lý do | Đúng bảng quyền; thiếu lý do bị từ chối | BR-09 | Worker |
| **TC-23** | Hủy đơn đã trả rồi ghi đã hoàn | `REFUND_DUE` rồi `REFUNDED`; nhật ký đủ các bước | BR-12, BR-19 | Worker |
| **TC-24** | Ngày có tiền mặt, chuyển khoản, hủy, hoàn | Báo cáo bằng tổng tính tay, CSV mở đúng tiếng Việt | BR-19 | Worker |
| **TC-25** | Cron chốt ngày chạy sau giờ chốt, rồi chạy lại | Biệt danh, ghi chú, mã khách bị xóa; doanh thu không đổi | BR-16 | Worker |
| **TC-26** | Webhook sai chữ ký, sai thời gian, hoặc gửi lặp 3 lần | Hai loại đầu bị từ chối; gửi lặp chỉ ghi một lần | BR-11 | Worker |
| **TC-27** | Webhook thiếu tiền, thừa tiền, sai mã | Vào `REVIEW`, đơn chưa `PAID` | BR-11 | Worker |
| **TC-28** | Webhook đúng, trùng lúc nhân viên bấm xác nhận tay | Một lần `PAID`, doanh thu không nhân đôi | BR-07, BR-11 | Worker |
| **TC-29** | Rà danh sách dịch vụ và gói Cloudflare trước mỗi bản phát hành | Vẫn Free, không có dịch vụ ngoài `DOC-06` | BR-21 | Tay |
| **TC-30** | Nhân viên tắt rồi bật nhận đơn | Khách nhận `shop.changed`; khi tắt, gửi đơn trả `HC-ORD-301` | BR-23 | Worker |
| **TC-31** | Đăng nhập Google bằng tài khoản ngoài danh sách cho phép | Bị từ chối, không cấp `hc_owner` | BR-20 | Worker |
| **TC-32** | Đơn trong và ngoài giờ vàng; hai khuyến mãi cùng đủ điều kiện; mã hết hạn | Giảm đúng một mức lớn nhất; `HC-PRM-601` | BR-26 | Worker |
| **TC-33** | Giảm tay không có mã admin, giảm đơn đã trả | Bị từ chối; có nhật ký khi hợp lệ | BR-27 | Worker |
| **TC-34** | Chuyển bàn, gộp bàn, gộp khi có khoản đang chờ | Đơn đi theo phiên; bị từ chối | BR-28 | Worker |
| **TC-35** | Mở hai ca; chốt ca có thu và hoàn tiền mặt | Chỉ một ca; chênh lệch khớp tính tay | BR-29 | Worker |
| **TC-36** | Cron báo cáo chạy hai lần; Zalo trả lỗi rồi chạy lại | Đúng một tin; gửi lại được; không có dữ liệu khách | BR-30 | Worker |
| **TC-37** | In phiếu 58 và 80 mm trên máy quầy, in lại | Không tràn lề; số tiền khớp đơn | BR-31 | Tay |
| **TC-38** | Bấm gọi nhân viên 5 lần | Một yêu cầu đang chờ | BR-32 | Worker |
| **TC-39** | Máy quầy gửi kèm `hc_owner` gọi API admin không nhập mã; dùng lại mã kích hoạt | `HC-AUTH-104`; `HC-AUTH-106` | BR-20 | Worker |
| **TC-40** | Bắt đầu pha đơn có định lượng theo món và tùy chọn; bấm lại; hủy sau đó | Trừ đúng một lần; không cộng lại | BR-33 | Worker |
| **TC-41** | Đếm lại kho; pha khi kho không đủ; máy quầy không có mã admin | Số tồn đúng số đếm; vẫn pha được và có cảnh báo; bị từ chối | BR-34 | Worker |
| **TC-42** | Khách mở mã nhận món; quầy quét đơn chờ giao | Hiện đúng đơn; chỉ sang `SERVED` khi nhân viên bấm | BR-35 | E2E |
| **TC-43** | Máy quầy không có mã admin tải ảnh; gửi tệp không phải ảnh; admin tải, xem rồi gỡ | Bị từ chối hai lần đầu; khách thấy ảnh rồi mất ảnh | BR-36 | Worker |
| **TC-44** | Máy quầy, kể cả có mã admin, tải bản sao; chủ quán tải; xin bảng bí mật | Bị từ chối; đủ dòng qua các trang; không có bảng bí mật | BR-37 | Worker |
| **TC-45** | Gọi 4 ly, rồi thêm 1 ly; một món 9 ly nhưng đơn bị hủy | Chưa đủ 5 ly thì danh sách rỗng; đủ thì chỉ có món đó, không có món của đơn hủy | BR-38 | Worker |

## 3. Kiểm trên máy thật

| Việc | Máy |
| :--- | :--- |
| Quét QR in giấy, dưới ánh sáng quán, có ép plastic | iPhone Safari, Android Chrome |
| Mở từ Zalo hoặc trình quét của app khác | Cả hai; cookie và giỏ hàng vẫn hoạt động |
| Trang khách trên 4G | Viettel, VinaPhone, MobiFone |
| In phiếu pha chế và tạm tính | Đúng máy tính bảng và máy in của quán |
| Nhận báo cáo Zalo | Điện thoại admin |
| Chuông sau 30 phút không chạm | Đúng máy dùng ở quầy |
| VietQR đúng số tiền và nội dung | Ít nhất 3 app ngân hàng |

## 4. Cổng nghiệm thu

**M1 được chạy thật khi**
- `TC-01` → `TC-25` và `TC-29` → `TC-39` đạt.
- §3 đạt trên máy thật.
- 100 đơn giả lập trong 10 phút: không mất, không trùng; quota ngoại suy cho 300 đơn dưới 50%.
- Đã thử khôi phục D1 trên staging và đã in thực đơn giấy dự phòng.

**M2 hoàn tất khi**
- `TC-26` → `TC-28` đạt, và 20 giao dịch thật khớp sao kê ngân hàng.

# Đặc tả giao diện

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `SPEC-UX-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [03-ux-and-wireframes.md](../03-ux-and-wireframes.md) · [error-codes-and-logging-spec.md](error-codes-and-logging-spec.md) |

## 1. Nguyên tắc
1. Khách: ít bước, chữ rõ, luôn biết đơn đang ở đâu.
2. Quầy: nhìn từ 1,5 mét vẫn đọc được số đơn và tên món; nút dùng được khi tay ướt.
3. Không truyền đạt chỉ bằng màu; trạng thái luôn có chữ.

## 2. Token khởi điểm

Tỷ lệ tương phản phải được kiểm tự động khi đưa vào code.

| Token | Sáng | Dùng cho |
| :--- | :--- | :--- |
| `--page` / nền thẻ | `#FBF7F0` / `#FFFFFF` | Nền, thẻ |
| `--text` / `--muted` | `#1C1917` / `#57534E` | Chữ chính, phụ |
| `--brand` / `--cream` | `#6E0D16` / `#FFFFDF` (màu logo quán) | Thanh đầu, nút chính |
| `--new` | `#B45309` | Đơn mới |
| `--danger` | `#B91C1C` | Hủy, lỗi |
| `--success` | `#15803D` | Đã trả, xong |

- Font hệ thống, không tải webfont. Trang khách tối thiểu 16px; số đơn ở quầy tối thiểu 28px.
- Khoảng cách theo bội số 4px, bo góc 12px. Chế độ tối để sau `M1`.

## 3. Kích thước và bố cục

| Bề mặt | Chuẩn thiết kế | Vùng chạm tối thiểu |
| :--- | :--- | :--- |
| Khách | 360 × 640 trở lên | 44 px |
| Quầy | 1024 × 768 ngang; điện thoại dùng tab | 56 px |
| Chủ quán | 360 px trở lên; máy tính là phụ | 44 px |

## 4. Trạng thái thành phần

| Thành phần | Trạng thái bắt buộc |
| :--- | :--- |
| Món | Bình thường, tạm hết (mờ, có chữ, không bấm được), không có ảnh |
| Nút gửi đơn | Sẵn sàng, đang gửi, thất bại có thử lại, bị khóa kèm lý do |
| Thẻ đơn ở quầy | Bình thường, chờ quá 2 phút, chờ quá 10 phút, đang cập nhật |
| Dải kết nối | Đang kết nối, đang tự cập nhật, mất mạng kèm giờ cập nhật cuối |
| Chuông | Chưa bật (cảnh báo), bật, tắt tạm |
| Danh sách | Đang tải, rỗng, lỗi |

## 5. Xác nhận thao tác

| Thao tác | Cách xác nhận |
| :--- | :--- |
| Nhận, bắt đầu, xong, đã giao | Một chạm |
| Từ chối, hủy | Chọn lý do |
| Đã nhận tiền | Nút ghi rõ số tiền, ví dụ "Đã nhận 110.000đ" |
| Đổi mã bàn, thu hồi máy | Hộp thoại nêu hậu quả |

## 6. Tiếp cận
- Tương phản chữ tối thiểu 4,5:1; dùng được bằng bàn phím; tiêu điểm nhìn thấy được.
- Trạng thái đơn của khách nằm trong vùng `aria-live="polite"`.
- Tôn trọng `prefers-reduced-motion`. Chuông luôn đi kèm tín hiệu hình ảnh.

## 7. Câu chữ
Ngắn, lịch sự, nói việc cần làm. Không đưa mã trạng thái hay thuật ngữ kỹ thuật ra giao diện; mã lỗi hiện nhỏ bên dưới để báo hỗ trợ. Tiền viết `42.000đ`, giờ viết `10:03`.

## Phong cách "A" (chủ dự án chọn 2026-12-23)

- Chữ: Be Vietnam Pro cho nội dung, Playfair Display cho tiêu đề; tự phục vụ từ app, không gọi máy chủ font ngoài.
- Trang khách: đầu trang gọn (nút chuông mở bảng "Gọi nhân viên / Xin tính tiền"), chip cuộn tới nhóm món, món dạng dòng; chạm món mở bảng chọn size, topping, ghi chú; thanh "Xem giỏ" nổi; thẻ đơn theo bước.
- Quầy: thanh bên trái (Đơn, Tạo đơn, Bàn và thu tiền, Thực đơn), cột đơn có màu riêng, thẻ ghi số phút chờ.
- Trang chủ quán: thanh dưới Hôm nay · Thực đơn · Doanh thu · Kho · Thêm; sửa trong bảng trượt.
- Tắt chuyển động khi máy bật "giảm chuyển động".
- Món chưa có ảnh hiện ly minh họa vẽ sẵn, màu đoán theo tên món.
- Thẻ bo 16–24px, đổ bóng nhẹ (thay quy định 12px ở trên).

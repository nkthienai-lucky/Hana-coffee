# 03 — UX và wireframe

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `DOC-03` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [ui-ux-spec.md](specs/ui-ux-spec.md) · [functional-spec.md](specs/functional-spec.md) |

## 1. Bản đồ màn hình

| Đường dẫn | Ai dùng | Màn hình |
| :--- | :--- | :--- |
| `/t/<mã bàn>` | Khách | Thực đơn, giỏ hàng, đơn của tôi |
| `/quay` | Máy quầy | Bảng đơn, yêu cầu gọi bàn, tạo đơn, bàn và thu tiền |
| `/quay/kich-hoat` | Mã kích hoạt | Kích hoạt máy quầy |
| `/chu` | Chủ quán | Thực đơn, bàn và QR, nhân viên và máy, báo cáo, cài đặt |

Khách quét bằng **camera có sẵn của điện thoại**, nên không cần xây màn quét và không phải xin quyền camera.

## 2. Khách

```text
┌──────────────────────────┐   ┌──────────────────────────┐   ┌──────────────────────────┐
│ Hana Coffee       Bàn 5  │   │ ‹  Trà đào cam sả        │   │ Đơn #27          Bàn 5   │
│ [Trà] [Cà phê] [Sữa]     │   │ [ảnh món]                │   │                          │
│ ┌────┐ Trà đào cam sả    │   │ Size *                   │   │ ● Đã gửi         10:02   │
│ │ảnh │ 35.000đ      [+]  │   │ (•) M      ( ) L +7.000  │   │ ● Quán đã nhận   10:03   │
│ └────┘                   │   │ Đường                    │   │ ◉ Đang pha               │
│ ┌────┐ Cà phê sữa        │   │ (•) 100% ( ) 70% ( ) 50% │   │ ○ Đã xong                │
│ │ảnh │ 25.000đ  Tạm hết  │   │ Topping                  │   │                          │
│ └────┘                   │   │ [ ] Trân châu +5.000     │   │ 1 Trà đào L, 70% đường   │
│                          │   │ Ghi chú [____________]   │   │ 1 Cà phê đen             │
│                          │   │      [−] 1 [+]           │   │ Tổng            62.000đ  │
│ [ Giỏ hàng · 2 · 62.000đ]│   │ [ Thêm · 42.000đ ]       │   │ [ Gọi thêm món ]         │
└──────────────────────────┘   └──────────────────────────┘   └──────────────────────────┘
```

- Màn giỏ hàng có ô tùy chọn "Ghi chú cho đơn" (200 ký tự) và "Biệt danh" (20 ký tự).
- Số bàn luôn hiện, để khách phát hiện ngay nếu quét nhầm.
- Giỏ hàng lưu trên máy theo mã bàn; tải lại trang không mất.
- Nút "Gửi đơn" khóa khi đang gửi. Mạng chập chờn thì thử lại bằng cùng khóa, không tạo đơn đôi (`BR-06`).
- Gửi xong phải nói rõ **"Đã gửi, chờ quán nhận"**, không nói "đặt thành công" khi quầy chưa nhận.

## 3. Quầy

```text
┌────────────────────────────────────────────────────────────────────────┐
│ Quầy   ● Đang kết nối   🔔 Bật   Nhận đơn: BẬT        [+ Tạo đơn] [Bàn] │
├──────────────────┬──────────────────┬──────────────────┬───────────────┤
│ ĐƠN MỚI (2)      │ CHỜ PHA (1)      │ ĐANG PHA (2)     │ CHỜ GIAO (1)  │
│ ┌──────────────┐ │ ┌──────────────┐ │ ┌──────────────┐ │ ┌───────────┐ │
│ │#27 Bàn 5 1:20│ │ │#26 Mang đi   │ │ │#24 Bàn 2 6:10│ │ │#23 Bàn 1  │ │
│ │1 Trà đào L   │ │ │2 Cà phê đen  │ │ │1 Bạc xỉu     │ │ │1 Sữa tươi │ │
│ │  70% đường   │ │ │              │ │ │  ít đá       │ │ │           │ │
│ │[Từ chối][Nhận]│ │ │   [Bắt đầu] │ │ │      [Xong]  │ │ │  [Đã giao]│ │
│ └──────────────┘ │ └──────────────┘ │ └──────────────┘ │ └───────────┘ │
└──────────────────┴──────────────────┴──────────────────┴───────────────┘
```

- Có danh sách "Mang đi chưa trả" cho đơn mang đi đã giao mà chưa thu tiền.
- Trên điện thoại, bốn cột thành bốn tab có số đếm.
- Trình duyệt chặn âm thanh khi chưa có thao tác, nên mỗi lần mở màn phải chạm "Bật chuông". Chưa bật thì hiện dải cảnh báo.
- Chuông lặp đến khi không còn đơn mới.
- Mất kết nối: đổi sang hỏi lại mỗi 5 giây và hiện giờ cập nhật cuối.

## 4. Thu tiền

```text
┌──────────────────────────────┐
│ Bàn 5 · 2 đơn      110.000đ  │
│ [Tiền mặt]  [Chuyển khoản]   │
│        ▓▓ ▓ ▓▓▓              │
│        ▓ VietQR ▓            │
│ Nội dung: HC7K2M9Q           │
│ Chỉ bấm khi app ngân hàng    │
│ của quán báo tiền vào.       │
│ [ Đã nhận 110.000đ ]         │
└──────────────────────────────┘
```

## 5. Chủ quán
Ưu tiên điện thoại. Trang đầu là doanh thu hôm nay, số đơn, mục cần đối soát. Bật tắt "tạm hết" ngay trong danh sách món, không phải mở form. Trang in QR xếp nhiều thẻ trên A4, mỗi thẻ có tên quán, tên bàn, QR và dòng "Mở camera, quét để gọi món".

- Trên máy quầy, mục quản lý mở bằng mã admin, tự khóa sau 5 phút.
- Có các màn: sơ đồ bàn (chuyển, gộp), khuyến mãi, mở và chốt ca, liên kết Zalo, nút in phiếu. Trang khách có ô mã giảm giá, nút "Gọi nhân viên" và "Tính tiền".

## 6. Trạng thái bắt buộc của mỗi màn
Đang tải, rỗng, lỗi có nút thử lại, mất mạng, hết quyền. Chi tiết ở [SPEC-UX-01](specs/ui-ux-spec.md).

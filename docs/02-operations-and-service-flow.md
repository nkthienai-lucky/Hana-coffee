# 02 — Quy trình vận hành ở quán

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `DOC-02` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [functional-spec.md](specs/functional-spec.md) · [03-ux-and-wireframes.md](03-ux-and-wireframes.md) · [RES-01](research/2026-12-22-zero-cost-feasibility.md) |

## 1. Một lượt khách, trả sau (mặc định)

```mermaid
sequenceDiagram
    actor K as Khách
    participant A as Hana Coffee
    actor Q as Quầy
    K->>A: Quét QR bàn, chọn món, gửi đơn
    A-->>Q: Chuông + đơn mới
    Q->>A: Nhận đơn
    A-->>K: "Quán đã nhận"
    Q->>A: Đang pha, rồi Xong
    A-->>K: "Đã xong"
    Q->>K: Mang ra bàn
    Q->>A: Đã giao
    K->>Q: Tính tiền
    Q->>A: Tiền mặt hoặc hiện VietQR
    Q->>A: Xác nhận đã nhận tiền, đóng bàn
```

**Trả trước** (bật trong cài đặt): sau khi gửi đơn, khách thấy VietQR ngay. Đơn chỉ vào hàng chờ pha khi đã trả. Ở `M1` nhân viên vẫn phải tự nhìn tiền vào, nên trả trước chỉ thật sự nhanh khi có `FR-12`. *(Chốt 2026-12-23: `M1` chỉ trả sau; trả trước làm ở `M2`, `OD-02`.)*

## 2. Việc trong ngày

| Lúc | Người | Việc |
| :--- | :--- | :--- |
| Mở cửa | Nhân viên | Mở màn quầy, bấm "Bật chuông", mở ca và nhập tiền đầu ca, đặt một đơn thử, bật nhận đơn |
| Trong ca | Quầy | Nhận hoặc từ chối đơn mới trong 2 phút; tắt món vừa hết |
| Khách về | Quầy | Thu tiền, đóng bàn |
| Đóng cửa | Nhân viên, admin | Chốt ca, tắt nhận đơn, xử lý "Cần đối soát"; admin nhận báo cáo Zalo sau giờ chốt ngày |

## 3. Tình huống thực tế

| Tình huống | Cách xử lý |
| :--- | :--- |
| Khách không có điện thoại hoặc hết pin | Nhân viên tạo đơn tại quầy (`FR-06`) |
| Người ở nhà dùng ảnh QR để đặt phá | Đơn chờ quầy nhận nên chưa ai pha; từ chối, rồi đổi mã bàn nếu lặp lại |
| Khách đổi bàn | Chuyển hoặc gộp bàn trên màn bàn (`BR-28`) |
| Khách đưa ảnh "chuyển khoản thành công" | Chỉ xác nhận khi app ngân hàng của quán báo tiền vào (`BR-10`) |
| Khách chuyển thiếu hoặc sai nội dung | Giữ chưa trả; thu phần thiếu hoặc tìm giao dịch, rồi xác nhận một khoản đủ số tiền kèm ghi chú cách thu |
| Hủy đơn đã trả tiền | Đánh dấu cần hoàn, hoàn tiền ngoài app, bấm "Đã hoàn" |
| Quán mất Internet | Máy quầy dùng 4G phát từ điện thoại; tệ hơn nữa thì ghi giấy và nhập lại sau |
| Cloudflare lỗi hoặc hết quota | Bán bằng thực đơn giấy và mã VietQR tĩnh in sẵn |

**Luôn có sẵn ở quầy**: thực đơn giấy, sổ ghi đơn, một mã VietQR tĩnh của ngân hàng.

## 4. Hóa đơn và thuế

> Tóm tắt để định hướng sản phẩm, không phải tư vấn pháp lý. Hỏi cơ quan thuế hoặc kế toán về trường hợp của quán.

- Từ 01/07/2026, hộ và cá nhân kinh doanh có doanh thu năm **trên 1 tỷ đồng** phải dùng hóa đơn điện tử có mã, hoặc hóa đơn khởi tạo từ máy tính tiền có kết nối cơ quan thuế.
- Với **doanh nghiệp** ngành ăn uống, một nguồn tư vấn cho rằng nghĩa vụ không phụ thuộc ngưỡng này. Cần tự kiểm chứng nếu quán là công ty.
- Hana Coffee **không phải** phần mềm hóa đơn điện tử. Phiếu in luôn ghi "Phiếu tạm tính — không phải hóa đơn" (`BR-18`). Nếu thuộc diện bắt buộc, quán cần thêm nhà cung cấp hóa đơn, thường có phí.

Nguồn ở [RES-01 §5](research/2026-12-22-zero-cost-feasibility.md).

## 5. Dữ liệu cá nhân
Luật Bảo vệ dữ liệu cá nhân có hiệu lực từ 01/01/2026. Cách đơn giản nhất để giảm rủi ro là **không thu**: khách không khai số điện thoại hay tên thật; biệt danh là tùy chọn và bị xóa khi chốt ngày (`BR-16`). Tính năng nào cần số điện thoại phải có đặc tả riêng về sự đồng ý và thời hạn lưu.

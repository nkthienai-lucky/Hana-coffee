# Đặc tả chức năng

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `SPEC-FUNC-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [01-product-prd.md](../01-product-prd.md) · [interface-and-protocol-spec.md](interface-and-protocol-spec.md) · [qa-and-test-spec.md](qa-and-test-spec.md) |

## 1. Quy tắc nghiệp vụ

| Mã | Quy tắc | Lý do |
| :--- | :--- | :--- |
| **BR-01** | Server tính mọi số tiền. Client chỉ gửi mã món, mã tùy chọn và số lượng; trường giá do client gửi bị từ chối. | Chống sửa giá |
| **BR-02** | Tiền là số nguyên VND, không âm. | Không sai số |
| **BR-03** | Đơn lưu bản chụp tên món, tùy chọn và giá lúc đặt. | Đổi thực đơn không đổi lịch sử |
| **BR-04** | Mã bàn do server sinh ngẫu nhiên, ít nhất 60 bit, không chứa số bàn. Đổi mã thì mã cũ hết hiệu lực ngay. | Không đoán được |
| **BR-05** | Đơn từ QR bắt đầu ở `PENDING`; quầy nhận rồi mới pha. Ngoại lệ: chế độ trả trước tự chuyển `CONFIRMED` khi đã trả đủ. | Chặn đơn phá |
| **BR-06** | Tạo đơn bắt buộc có `Idempotency-Key`. Gửi lại cùng khóa trả về đơn cũ, chỉ khi cùng máy khách (hoặc cùng nhân viên với đơn quầy); khác thì từ chối, không trả dữ liệu. | Mạng yếu không tạo đơn đôi |
| **BR-07** | Chỉ chuyển trạng thái theo §2, bằng cập nhật có điều kiện trên trạng thái cũ. | Hai người bấm cùng lúc |
| **BR-08** | Trạng thái đơn và trạng thái tiền độc lập. | Dùng chung cho trả trước và trả sau |
| **BR-09** | Khách chỉ hủy khi `PENDING` và chưa trả tiền. Nhân viên hủy đến hết `CONFIRMED`. Từ `PREPARING` chỉ chủ quán được hủy. Mọi lần hủy phải có lý do. | Giảm thất thoát |
| **BR-10** | Chỉ xác nhận chuyển khoản khi ngân hàng của quán báo tiền vào. Ảnh từ khách không phải bằng chứng. Lưu người xác nhận. | Ảnh giả rất phổ biến |
| **BR-11** | Webhook: kiểm chữ ký trên nội dung gốc; chống trùng bằng khóa duy nhất trong DB; chỉ tự chuyển `PAID` khi đúng mã và **đúng số tiền**; còn lại vào `REVIEW`. | Không mất và không nhân đôi tiền |
| **BR-12** | Đơn đã trả không sửa món. Hủy đơn đã trả chuyển tiền sang `REFUND_DUE`; hoàn ngoài app rồi ghi `REFUNDED`. | Sổ khớp |
| **BR-13** | Giới hạn đơn QR: tối đa 3 đơn `PENDING` mỗi bàn, 10 đơn mỗi bàn trong 10 phút, 20 dòng món mỗi đơn, 20 ly mỗi dòng. | Chống phá, bảo vệ quota |
| **BR-14** | Server từ chối đơn có món hoặc tùy chọn tạm hết, và nêu rõ món nào. | Thực đơn trên máy khách có thể cũ |
| **BR-15** | Số đơn tăng từ 1 theo ngày kinh doanh, cấp nguyên tử. Có thể có số bị bỏ trống, không bao giờ trùng. | Gọi số dễ |
| **BR-16** | Không thu tên thật hay số điện thoại khách. Biệt danh tùy chọn, tối đa 20 ký tự; biệt danh, ghi chú và mã khách bị xóa khi chốt ngày. | Ít dữ liệu, ít rủi ro |
| **BR-17** | D1 là nguồn chân lý. Mất WebSocket thì máy tự hỏi lại định kỳ; không thao tác nào phụ thuộc WebSocket. | Không mất đơn |
| **BR-18** | Mọi phiếu in và màn tính tiền ghi "Phiếu tạm tính — không phải hóa đơn". | Tránh hiểu nhầm về thuế |
| **BR-19** | Mọi thay đổi trạng thái, tiền và hủy đều thêm một dòng vào `order_events`. App không có chức năng sửa hoặc xóa nhật ký. | Truy trách nhiệm |
| **BR-20** | PIN 6 số lưu dạng HMAC với khóa bí mật của server. Sai 5 lần khóa 15 phút. PIN chỉ dùng được trên máy đã ghép; thu hồi máy có hiệu lực ngay. | PIN ngắn cần nhiều lớp |
| **BR-21** | Không thêm dịch vụ tính phí hoặc đòi thẻ nếu chưa có ADR được duyệt. | Giữ 0đ |
| **BR-22** | Đường dẫn QR `/t/<mã>` là vĩnh viễn. Đổi tên miền phải giữ chuyển hướng từ địa chỉ cũ. | QR đã in |
| **BR-23** | Khi tắt nhận đơn, khách vẫn xem thực đơn nhưng không gửi được; quầy vẫn tạo được đơn. | Hết giờ, quá tải |
| **BR-24** | Mỗi bàn tối đa một phiên mở, tạo khi có đơn đầu tiên. Chỉ đóng được khi mọi đơn đã `SERVED` hoặc `CANCELLED` và không còn khoản chưa trả hay chờ hoàn. | Bill đúng lượt khách |
| **BR-25** | Máy khách chỉ đọc được đơn do chính nó tạo. | Riêng tư giữa các khách |

## 2. Máy trạng thái

```mermaid
stateDiagram-v2
    [*] --> PENDING: khách gửi
    [*] --> CONFIRMED: quầy tạo
    PENDING --> CONFIRMED: quầy nhận / đã trả trước
    CONFIRMED --> PREPARING
    PREPARING --> READY
    READY --> SERVED
    PENDING --> CANCELLED: khách, quầy
    CONFIRMED --> CANCELLED: quầy
    PREPARING --> CANCELLED: chủ quán
    READY --> CANCELLED: chủ quán
    SERVED --> [*]
    CANCELLED --> [*]
```

Tiền: `UNPAID → PAID → REFUND_DUE → REFUNDED`. Hủy đơn chưa trả giữ nguyên `UNPAID` và không tính vào khoản phải thu.

## 3. Ca sử dụng

### UC-01: Khách vào thực đơn
- **Luồng chính**: quét QR bằng camera → mở `/t/<mã>` → server kiểm mã, đặt cookie khách → hiện tên bàn và thực đơn.
- **Ngoại lệ**: mã sai hoặc đã đổi → "Mã bàn không còn dùng, nhờ nhân viên hỗ trợ" (`HC-TBL-201`). Đang tắt nhận đơn → xem được, nút gửi bị khóa kèm lý do.
- **Quy tắc**: `BR-04`, `BR-22`, `BR-23`.

### UC-02: Khách gửi và theo dõi đơn
- **Luồng chính**: chọn món và tùy chọn → xem giỏ → gửi → thấy số đơn và "chờ quán nhận" → trạng thái tự cập nhật.
- **Ngoại lệ**: món vừa hết → giữ giỏ, đánh dấu món đó. Giá vừa đổi → server trả tổng mới, khách phải xác nhận lại. Mất mạng → thử lại cùng khóa.
- **Quy tắc**: `BR-01`, `BR-05`, `BR-06`, `BR-13`, `BR-14`, `BR-25`.

### UC-03: Quầy xử lý đơn
- **Luồng chính**: chuông → xem đơn → Nhận → Bắt đầu → Xong → Đã giao.
- **Ngoại lệ**: từ chối → chọn lý do (hết món, không có khách ở bàn, quán đóng, khác). Người khác đã xử lý → tự tải lại.
- **Quy tắc**: `BR-07`, `BR-15`, `BR-17`, `BR-19`.

### UC-04: Quầy tạo đơn
- **Luồng chính**: chọn tại bàn hoặc mang đi → chọn món → tạo; đơn bắt đầu ở `CONFIRMED`.
- **Quy tắc**: `BR-01`, `BR-06`, `BR-15`.

### UC-05: Thu tiền và đóng bàn
- **Luồng chính**: chọn bàn → chọn các đơn cần trả → tiền mặt hoặc VietQR → nhân viên xác nhận → các đơn thành `PAID` → đóng bàn.
- **Mang đi**: không có phiên bàn; đơn chưa trả nằm ở danh sách "Mang đi chưa trả" đến khi trả xong hoặc bị hủy.
- **Ngoại lệ**: khách đổi cách trả → hủy khoản đang chờ (`VOID`), tạo khoản mới. Một đơn chỉ nằm trong một khoản `WAITING` hoặc `PAID`.
- **Quy tắc**: `BR-08`, `BR-10`, `BR-18`, `BR-24`.

### UC-06: Hủy đơn và hoàn tiền
- **Lưu ý**: `order_events.reason` chỉ ghi mã lý do, không ghi chữ tự do.
- **Luồng chính**: chọn đơn → chọn lý do → xác nhận. Đã trả → hiện việc cần hoàn → hoàn ngoài app → "Đã hoàn".
- **Quy tắc**: `BR-09`, `BR-12`, `BR-19`.

### UC-07: Chủ quán quản lý thực đơn và bàn
- **Luồng chính**: thêm, sửa, sắp xếp món; bật tạm hết; tạo bàn; in QR; đổi mã.
- **Ngoại lệ**: xóa món hoặc bàn là ẩn đi, không xóa dữ liệu cũ.
- **Quy tắc**: `BR-02`, `BR-03`, `BR-04`, `BR-14`.

### UC-08: Đăng nhập và ghép máy
- **Chủ quán**: đăng nhập Google; chỉ tài khoản trong danh sách cho phép được vào.
- **Máy quầy**: chủ quán tạo QR ghép dùng một lần, hết hạn sau 5 phút → máy quét → đặt tên máy → nhân viên nhập PIN.
- **Quy tắc**: `BR-20`.

### UC-09: Chốt ngày và báo cáo
- **Luồng chính**: xem khoản cần đối soát → xem doanh thu theo tiền mặt và chuyển khoản → xuất CSV.
- **Cách tính**: thu trong ngày là tổng `payments.amount` đã `PAID`, xếp ngày theo `paid_at` và giờ chốt. Hoàn trong ngày là tổng `orders.total` của đơn có sự kiện `REFUND` sang `REFUNDED` trong ngày. Doanh thu = thu − hoàn.
- **Chốt ngày**: Cron Trigger chạy mỗi giờ, chạy lại không đổi kết quả. Với đơn `SERVED` hoặc `CANCELLED` thuộc ngày kinh doanh trước, xóa `nickname`, `note`, `guest_id`, ghi chú món, và phần chữ tự do sau `OTHER:` trong lý do hủy ở `orders`. Xóa `webhook_events` quá 180 ngày. `order_events` không bị sửa (`BR-19`).
- **Quy tắc**: `BR-15`, `BR-16`.

### UC-10: Tự xác nhận chuyển khoản (`M2`)
- **Luồng chính**: khách chuyển theo VietQR → nhà cung cấp gọi webhook → server đối chiếu → `PAID` → quầy và khách thấy ngay.
- **Ngoại lệ**: thiếu, thừa, sai mã hoặc khoản đã hết hạn → `REVIEW`, quầy xử lý tay.
- **Quy tắc**: `BR-11`, `BR-19`.

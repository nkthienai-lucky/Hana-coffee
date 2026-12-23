# 01 — Yêu cầu sản phẩm (PRD)

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `DOC-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [functional-spec.md](specs/functional-spec.md) · [02-operations-and-service-flow.md](02-operations-and-service-flow.md) · [RES-01](research/2026-12-22-zero-cost-feasibility.md) |

## 1. Tầm nhìn

Một quán nước nhỏ có hệ thống gọi món bằng QR của riêng mình, **không trả phí hằng tháng**, dữ liệu nằm trong tài khoản của chủ quán.

**Vấn đề cần giải quyết**: giờ đông khách phải chờ mới gọi được món; đơn ghi tay sai size, đường, đá; cuối ngày cộng sổ mất thời gian và dễ lệch.

**Không cạnh tranh ở đâu**: phần mềm thương mại như KiotViet, Sapo, iPOS đã có QR gọi món, hóa đơn điện tử, máy in và tổng đài hỗ trợ. Hana Coffee hợp khi quán nhỏ, muốn 0đ và tự làm chủ. Nếu quán bắt buộc xuất hóa đơn điện tử (`OD-05`), hãy cân nhắc kỹ phần mềm thương mại trước khi tự xây.

## 2. Người dùng

| Người dùng | Bối cảnh | Cần nhất |
| :--- | :--- | :--- |
| **Khách tại bàn** | Điện thoại cá nhân, 4G hoặc Wi-Fi quán, có thể không rành công nghệ | Quét là thấy thực đơn; biết đơn đã được nhận |
| **Nhân viên quầy, pha chế** | Tay ướt, ồn, một máy tính bảng Android dùng chung đặt tại quán, không đăng nhập | Nghe chuông, nhìn đơn từ xa, chạm nút lớn |
| **Admin (chủ quán, chỉ một người)** | Hay ở ngoài quán, tự quản lý thực đơn | Quản lý món, bàn, khuyến mãi; nhận doanh thu qua Zalo; biết đơn nào bị hủy |

## 3. Yêu cầu chức năng

Thứ tự làm chia theo lát ở `DOC-07`. `P0` bắt buộc để bán thật (`M1`) · `P1` làm sau khi quán đã chạy (`M2`) · `P2` khi có nhu cầu rõ (`M3`).

| Mã | Tính năng | Ưu tiên | Tiêu chí nghiệm thu |
| :--- | :--- | :--- | :--- |
| **FR-01** | Thực đơn: danh mục, món, ảnh, giá, nhóm tùy chọn (size, đường, đá, topping), tạm hết | `P0` | Chủ quán bật "tạm hết", khách tải lại thực đơn không đặt được món đó |
| **FR-02** | QR theo bàn: tạo, in hàng loạt khổ A4, đổi mã | `P0` | Đổi mã xong thì mã cũ báo hết hiệu lực và không tạo được đơn |
| **FR-03** | Khách quét QR và gọi món trong trình duyệt, không cài, không đăng nhập | `P0` | Người lần đầu dùng gửi được đơn 2 món trong 90 giây |
| **FR-04** | Khách theo dõi trạng thái đơn của mình | `P0` | Quầy đổi trạng thái, máy khách cập nhật trong 2 giây |
| **FR-05** | Màn quầy: đơn mới có chuông, chia cột theo trạng thái, đồng hồ chờ | `P0` | Đơn mới hiện và kêu trong 2 giây; mất mạng thì báo rõ |
| **FR-06** | Nhân viên tạo đơn tại quầy hoặc mang đi | `P0` | Tạo đơn 2 món trong 20 giây |
| **FR-07** | Phiên bàn: gom nhiều đơn, xem tổng, đóng bàn | `P0` | Khách mới ngồi vào không thấy đơn của khách trước |
| **FR-08** | Thu tiền mặt hoặc VietQR điền sẵn số tiền, nhân viên xác nhận | `P0` | App ngân hàng quét ra đúng số tiền và nội dung |
| **FR-09** | Một admin đăng nhập Google trên điện thoại; kích hoạt máy quầy bằng mã; nhân viên không đăng nhập; việc nhạy cảm cần mã admin | `P0` | Thu hồi máy bị mất và máy đó mất quyền ngay; sửa giá trên máy quầy bị hỏi mã |
| **FR-10** | Hủy đơn có lý do, nhật ký thao tác | `P0` | Xem được ai hủy, lúc nào, vì sao |
| **FR-11** | Báo cáo ngày: doanh thu theo cách trả, số đơn, món bán chạy, xuất CSV | `P0` | Tổng báo cáo bằng tổng các khoản đã thu, lệch 0đ |
| **FR-12** | Tự xác nhận chuyển khoản qua payOS hoặc SePay | `P1` | Tiền đúng mã, đúng số thì đơn chuyển "đã trả" trong 10 giây |
| **FR-13** | Khách bấm gọi nhân viên hoặc xin tính tiền | `P0` | Quầy thấy số bàn; bấm liên tục chỉ tạo một yêu cầu |
| **FR-14** | Mở ca, chốt két, so tiền mặt thực tế | `P0` | Hiện chênh lệch giữa sổ và két |
| **FR-15** | Cài app lên máy tính bảng ở quầy, báo đơn mới | `P0` | Mở từ màn hình chính, toàn màn hình, đơn mới có chuông |
| **FR-16** | In phiếu pha chế và phiếu tạm tính khổ 58/80 mm qua hộp thoại in | `P0` | Phiếu không tràn lề, có dòng "không phải hóa đơn" |
| **FR-17** | Khuyến mãi: giảm theo % hoặc số tiền, đơn tối thiểu, giờ vàng, mã giảm giá | `P0` | Đơn trong giờ vàng được giảm đúng số, phiếu in ghi rõ tiền giảm |
| **FR-18** | Trừ nguyên liệu theo định lượng | `P1` | Viết khi tới `M2` |
| **FR-19** | Quét QR trên đơn để giao đúng khách | `P2` | Viết khi tới `M3` |
| **FR-20** | Nhiều quán hoặc chi nhánh | `P2` | Viết khi tới `M3` |
| **FR-21** | Gửi báo cáo doanh thu ngày cho admin qua Zalo | `P0` | Sau giờ chốt ngày admin nhận đúng một tin có tổng khớp báo cáo |
| **FR-22** | Quản lý bàn: sơ đồ trạng thái, chuyển bàn, gộp bàn | `P0` | Chuyển bàn thì đơn và số phải thu đi theo |

## 4. Yêu cầu phi chức năng

| Mã | Yêu cầu | Cách đo |
| :--- | :--- | :--- |
| **NFR-01** | Chi phí dịch vụ 0đ mỗi tháng, không gắn thẻ | Trang thanh toán Cloudflare; danh sách dịch vụ ở `DOC-06` |
| **NFR-02** | JS trang khách dưới 100 KB gzip | Cổng bundle trong CI |
| **NFR-03** | Từ gửi đơn đến hiện ở quầy: p95 dưới 2 giây | Test trên 4G thật ở cổng `M1` |
| **NFR-04** | Từ mở link đến thấy thực đơn: dưới 2,5 giây trên 4G | Lighthouse mobile và máy thật |
| **NFR-05** | Đạt WCAG AA, dùng được với cỡ chữ 200% | axe và kiểm tay |
| **NFR-06** | 300 đơn mỗi ngày dùng dưới 50% mọi quota miễn phí | Đo ở `M0`, theo dõi ở `SPEC-OPS-01` |
| **NFR-07** | Không thu tên thật, số điện thoại hay tài khoản của khách ở `M1` và `M2` | Rà schema và form mỗi PR |

## 5. Ngoài phạm vi
Hóa đơn điện tử, giao hàng, app iOS/Android trên store, tích điểm bằng số điện thoại, thanh toán thẻ, kế toán và khai thuế.

## 6. Đo thành công sau 4 tuần chạy thật
- Ít nhất 50% đơn tại bàn đến từ QR.
- Dưới 2% đơn phải hủy do nhầm món.
- Chốt sổ cuối ngày dưới 10 phút.

Các ngưỡng này là giả định ban đầu, chỉnh lại sau tuần đo đầu tiên.

# Nghiên cứu: chạy app gọi nước với 0đ có khả thi không?

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `RES-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `Draft — Chờ duyệt` |
| **Ngày kiểm nguồn** | `2026-12-22` |
| **Tài liệu liên quan** | [ADR-001](../adr/ADR-001-zero-cost-platform.md) · [ADR-003](../adr/ADR-003-payment-manual-first.md) · [06-tech-stack-and-deployment.md](../06-tech-stack-and-deployment.md) |

## 1. Kết luận
**Khả thi cho một quán nhỏ.** 300 đơn mỗi ngày ước tính dùng khoảng 12% quota ghi, là quota chạm trần sớm nhất. Ba điều kiện:
1. Chấp nhận `*.workers.dev`, hoặc trả tiền tên miền.
2. Tự xác nhận chuyển khoản chỉ miễn phí nếu đi theo ngân hàng mà payOS hỗ trợ; nếu không thì xác nhận tay.
3. Doanh thu trên 1 tỷ đồng mỗi năm kéo theo nghĩa vụ hóa đơn điện tử, nằm ngoài app này.

## 2. Hạ tầng

| Giới hạn gói Free | Giá trị | Nguồn |
| :--- | :--- | :--- |
| Worker request | 100.000 mỗi ngày, 10 ms CPU mỗi request | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Tài nguyên tĩnh | Không tính phí; 20.000 file, 25 MiB mỗi file | [Pages → Workers](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/), Workers limits |
| D1 | 5 triệu dòng đọc, 100.000 dòng ghi mỗi ngày; 500 MB mỗi DB, 5 GB tổng | [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) |
| D1 khôi phục | 7 ngày | D1 limits |
| Durable Objects | 100.000 request, 13.000 GB-giây mỗi ngày; chỉ loại SQLite | [DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) |
| WebSocket | 20 tin đến tính 1 request; tin gửi đi không tính | DO pricing |

**Điểm mới cần chú ý**: từ 01/09/2026, D1 chặn truy vấn khi vượt quota ngày ở gói Free ([thông báo](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/)). Vì vậy thiết kế phải canh quota, không thể trông vào việc được du di.

Quota làm mới lúc 07:00 sáng giờ Việt Nam. Hết quota lúc 20 giờ nghĩa là ngừng đến sáng hôm sau.

## 3. Quét mã QR
- Khách dùng camera có sẵn để mở link, không cần thư viện quét và không xin quyền camera.
- Quét trong app chỉ cần cho `FR-19`. Khả năng hỗ trợ quét mã sẵn có của trình duyệt không đồng đều, nên phải khảo sát lại khi tới `M3`.

## 4. Thanh toán

| Dịch vụ | Miễn phí | Nguồn |
| :--- | :--- | :--- |
| payOS | Người dùng mới có 600 giao dịch. Cá nhân, hộ kinh doanh với KienlongBank hoặc MSB: gói 1.000, nhận lại nhiều lần. Ngoài ra từ 350đ mỗi giao dịch | [Giá payOS](https://payos.vn/tat-tan-tat-ve-payos-payos-la-gi-danh-cho-ai-va-gia-ca-bao-nhieu/), [hướng dẫn plugin](https://payos.vn/plugin-thanh-toan-woocommerce-tu-xac-nhan-don-chuyen-khoan-trong-5-phut/) |
| SePay | 50 giao dịch mỗi tháng, có webhook | [Bảng giá](https://sepay.vn/bang-gia.html) |
| VietQR tự dựng | Không giới hạn, không tự biết tiền vào | [SPEC-API-01 §4](../specs/interface-and-protocol-spec.md) |

**Nguồn chưa thống nhất**: có bài của payOS viết "không giới hạn" cho KienlongBank, bài khác mô tả gói 1.000 nhận lại nhiều lần; một số trang SePay cũ ghi 35 giao dịch thay vì 50. Docs này dùng con số thận trọng hơn cho payOS và bảng giá hiện hành cho SePay.

Định dạng webhook SePay: [nội dung](https://developer.sepay.vn/en/sepay-webhooks/tich-hop-webhook), [chữ ký](https://developer.sepay.vn/en/sepay-webhooks/xac-thuc).

## 5. Quy định

| Chủ đề | Tóm tắt | Nguồn |
| :--- | :--- | :--- |
| Hóa đơn điện tử | Từ 01/07/2026, hộ và cá nhân kinh doanh doanh thu trên 1 tỷ đồng mỗi năm phải dùng (Nghị định 141/2026 và 254/2026) | [Báo Gia Lai](https://baogialai.com.vn/ho-kinh-doanh-tren-1-ty-dong-doanh-thu-phai-dung-hoa-don-dien-tu-ra-sao-post600673.html), [Báo Pháp luật](https://doanhnhan.baophapluat.vn/ap-dung-hoa-don-dien-tu-voi-ho-kinh-doanh-tu-ngay-1-7-2026-phan-dinh-ro-truong-hop-bat-buoc-va-mien-tru.html) |
| Doanh nghiệp ăn uống | Một đơn vị tư vấn cho rằng áp dụng bất kể doanh thu; chưa đối chiếu văn bản gốc | [Kế toán Á Châu](https://dichvuketoanachau.com/hoa-don-dien-tu-may-tinh-tien-nha-hang-2026/) |
| Dữ liệu cá nhân | Luật 91/2025/QH15 có hiệu lực từ 01/01/2026 | [Thư viện Pháp luật](https://thuvienphapluat.vn/van-ban/Bo-may-hanh-chinh/Luat-Bao-ve-du-lieu-ca-nhan-2025-so-91-2025-QH15-625628.aspx) |

Phần này dựa trên báo chí và trang tư vấn, không phải ý kiến pháp lý.

## 6. Chưa kiểm chứng được

| Giả định | Kiểm ở đâu |
| :--- | :--- |
| `*.workers.dev` mở tốt trên 4G ba nhà mạng | `M0`, máy thật |
| Số dòng ghi mỗi đơn khoảng 40 | `M0`, số liệu D1 |
| Chuỗi VietQR tự dựng được mọi app ngân hàng đọc | `M0`, ít nhất 3 app |
| Điều kiện gói miễn phí payOS cho tài khoản của bạn | Trước `M2` |

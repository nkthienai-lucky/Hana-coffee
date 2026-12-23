# 00 — Thuật ngữ, quy ước và ma trận truy vết

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `DOC-00` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [PROJECT_STATE.md](PROJECT_STATE.md) · [functional-spec.md](specs/functional-spec.md) · [qa-and-test-spec.md](specs/qa-and-test-spec.md) |

## 1. Bốn tầng tài liệu

| Tầng | Thư mục | Trả lời câu hỏi |
| :--- | :--- | :--- |
| Tổng quan | `docs/` | Làm gì, cho ai, đang ở đâu |
| Đặc tả | `docs/specs/` | Chính xác phải chạy thế nào |
| Quyết định | `docs/adr/` | Vì sao chọn cách này |
| Theo giai đoạn và nghiên cứu | `docs/superpowers/specs/`, `docs/research/` | Làm gì ở cột mốc này, dựa trên bằng chứng nào |

Khi hai tài liệu mâu thuẫn: đặc tả thắng tổng quan, ADR đã duyệt thắng đặc tả. Sửa cả hai trong cùng PR.

## 2. Quy ước mã

| Mã | Ý nghĩa | Nơi định nghĩa |
| :--- | :--- | :--- |
| `FR-xx`, `NFR-xx` | Yêu cầu chức năng, phi chức năng | [DOC-01](01-product-prd.md) |
| `UC-xx`, `BR-xx` | Ca sử dụng, quy tắc nghiệp vụ | [SPEC-FUNC-01](specs/functional-spec.md) |
| `TC-xx` | Ca kiểm thử | [SPEC-QA-01](specs/qa-and-test-spec.md) |
| `HC-<MIỀN>-<NNN>` | Mã lỗi | [SPEC-ERR-01](specs/error-codes-and-logging-spec.md) |
| `ADR-xxx` | Quyết định kiến trúc | `docs/adr/` |
| `R-xx` | Rủi ro | [DOC-07](07-roadmap-and-risk-register.md) |
| `OD-xx` | Quyết định mở | [STATE-01](PROJECT_STATE.md) |
| `DOC-xx`, `SPEC-…`, `STATE-xx`, `RES-xx` | Mã tài liệu (`Doc ID`) | Bảng đầu mỗi file trong `docs/` |

`npm run validate:docs` báo lỗi khi một mã được nhắc mà chưa định nghĩa, khi một `BR` chưa có `TC`, hoặc khi một `FR` vắng mặt trong ma trận dưới đây.

## 3. Thuật ngữ

| Thuật ngữ | Trong code | Định nghĩa |
| :--- | :--- | :--- |
| Mã bàn | `qr_code` | Chuỗi ngẫu nhiên trong link QR dán trên bàn; không phải số bàn |
| Phiên bàn | `table_session` | Từ đơn đầu tiên của một lượt khách đến khi quầy đóng bàn |
| Khách | `guest` | Một trình duyệt ẩn danh đã quét QR |
| Đơn | `order` | Một lần bấm "Gửi đơn"; một phiên bàn có thể có nhiều đơn |
| Bản chụp | `snapshot` | Tên, tùy chọn và giá được chép vào đơn lúc đặt |
| Quầy | `counter` | Màn hình nhận đơn, pha chế và thu tiền |
| Mã thanh toán | `pay_code` | Nội dung chuyển khoản duy nhất, dạng `HC` + 6 ký tự |
| Cần đối soát | `REVIEW` | Tiền đã vào nhưng không khớp tự động; người phải xem |
| Ngày kinh doanh | `business_date` | Ngày tính theo giờ chốt, mặc định 04:00; đơn lúc 01:00 thuộc ngày hôm trước |
| Bấm lặp an toàn | `idempotency` | Gửi cùng một yêu cầu nhiều lần chỉ tạo một kết quả |

### Từ dùng trên giao diện

| Trạng thái trong code | Khách thấy | Quầy thấy |
| :--- | :--- | :--- |
| `PENDING` | Đã gửi, chờ quán nhận | Đơn mới |
| `CONFIRMED` | Quán đã nhận | Chờ pha |
| `PREPARING` | Đang pha | Đang pha |
| `READY` | Đã xong | Chờ giao |
| `SERVED` | Đã phục vụ | Đã giao |
| `CANCELLED` | Đã hủy | Đã hủy |

## 4. Ma trận truy vết

| FR | UC | BR chính | ADR | TC |
| :--- | :--- | :--- | :--- | :--- |
| FR-01 | UC-07 | BR-01, BR-02, BR-14 | — | TC-01, TC-02, TC-07 |
| FR-02 | UC-07 | BR-04, BR-22 | ADR-004 | TC-04, TC-05 |
| FR-03 | UC-01, UC-02 | BR-01, BR-03, BR-05, BR-06, BR-13, BR-23 | ADR-004 | TC-01, TC-03, TC-06, TC-08, TC-09, TC-14 |
| FR-04 | UC-02 | BR-17, BR-25 | ADR-002 | TC-10, TC-11 |
| FR-05 | UC-03 | BR-07, BR-15, BR-17, BR-23 | ADR-002 | TC-10, TC-12, TC-13, TC-30 |
| FR-06 | UC-04 | BR-01, BR-06, BR-15, BR-05 | — | TC-01, TC-06, TC-13, TC-14 |
| FR-07 | UC-05 | BR-24, BR-25 | ADR-004 | TC-15, TC-16 |
| FR-08 | UC-05 | BR-08, BR-10, BR-18 | ADR-003 | TC-17, TC-18, TC-19 |
| FR-09 | UC-08 | BR-20 | ADR-007 | TC-20, TC-21, TC-31, TC-39 |
| FR-10 | UC-06 | BR-09, BR-12, BR-19 | — | TC-22, TC-23 |
| FR-11 | UC-09 | BR-15, BR-16, BR-19 | — | TC-13, TC-24, TC-25 |
| FR-12 | UC-10 | BR-11, BR-07 | ADR-003 | TC-26, TC-27, TC-28 |
| FR-13 | UC-14 | BR-32 | ADR-002 | TC-38 |
| FR-14 | UC-13 | BR-29 | — | TC-35 |
| FR-15 | UC-03 | BR-17 | ADR-001 | TC-10 |
| FR-16 | UC-16 | BR-18, BR-31 | — | TC-19, TC-37 |
| FR-17 | UC-11 | BR-26, BR-27 | — | TC-32, TC-33 |
| FR-18 | UC-17 | BR-33, BR-34 | — | TC-40, TC-41 |
| FR-19 | UC-18 | BR-35 | — | TC-42 |
| FR-20 | Viết ở `M3` | — | — | Viết ở `M3` |
| FR-21 | UC-15 | BR-30 | ADR-006 | TC-36 |
| FR-22 | UC-12 | BR-24, BR-28 | — | TC-34 |
| NFR-01 | — | BR-21 | ADR-001 | TC-29 |

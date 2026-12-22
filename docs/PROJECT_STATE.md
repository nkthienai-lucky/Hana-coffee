# Trạng thái dự án — Hana Coffee

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `STATE-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [README.md](../README.md) · [07-roadmap-and-risk-register.md](07-roadmap-and-risk-register.md) |

## 1. Hiện trạng

| Trường | Giá trị |
| :--- | :--- |
| Giai đoạn | Đặc tả; chưa có mã ứng dụng |
| Cột mốc kế tiếp | `M0 — Nền móng` (`NOT_STARTED`) |
| Việc chặn `M0` | Không có ở tài liệu. Deploy staging cần tài khoản và token Cloudflare của chủ dự án. `OD-01` và `OD-02` cần chốt trước `M1` |
| Kênh deploy | Chưa tạo |

## 2. Giá trị trạng thái hợp lệ
- **Tài liệu**: `DRAFT` | `IN_REVIEW` | `APPROVED` | `DEPRECATED`
- **Tính năng**: `PLANNED` | `SPEC_READY` | `IN_SPIKE` | `IN_DEV` | `IN_QA` | `DONE` | `BLOCKED`
- **Cột mốc**: `NOT_STARTED` | `IN_PROGRESS` | `GATE_REVIEW` | `COMPLETED`

## 3. Cột mốc

| Cột mốc | Trạng thái | Cổng nghiệm thu |
| :--- | :--- | :--- |
| `M0` Nền móng | `NOT_STARTED` | [SPEC-P0-M0](superpowers/specs/2026-12-22-phase-0-m0-foundation-design.md) |
| `M1` Bán được thật | `NOT_STARTED` | [SPEC-QA-01 §4](specs/qa-and-test-spec.md) |
| `M2` Tự động và tiện hơn | `NOT_STARTED` | [SPEC-QA-01 §4](specs/qa-and-test-spec.md) |
| `M3` Mở rộng | `NOT_STARTED` | Đặc tả riêng khi tới |

## 4. Trạng thái tính năng

| Mã | Tính năng | Cột mốc | Trạng thái |
| :--- | :--- | :--- | :--- |
| FR-01 → FR-11 | Thực đơn, QR bàn, gọi món, theo dõi, quầy, tại quầy, gộp bill, thanh toán tay, đăng nhập, hủy đơn, báo cáo | `M1` | `SPEC_READY` |
| FR-12 → FR-16 | Tự xác nhận tiền, gọi nhân viên, ca làm, PWA và thông báo, in phiếu | `M2` | `PLANNED` |
| FR-17 → FR-20 | Khuyến mãi, tồn kho, quét QR đơn, nhiều quán | `M3` | `PLANNED` |

## 5. Quyết định mở

Cột "Mặc định" là giá trị docs đang dùng. Nếu bạn không đổi, dự án đi theo giá trị đó.

| Mã | Câu hỏi | Mặc định | Hạn chốt |
| :--- | :--- | :--- | :--- |
| **OD-01** | Mô hình có đúng là một quán có bàn, kèm mang đi? | Đúng | Trước `M1` |
| **OD-02** | Khách trả trước hay trả sau? | Trả sau; bật trả trước được trong cài đặt | Trước `M1` |
| **OD-03** | Ngân hàng nhận tiền và cách tự xác nhận? | Xác nhận tay ở `M1`; payOS nếu dùng được KienlongBank hoặc MSB | Trước `M2` |
| **OD-04** | Dùng `*.workers.dev` hay tên miền riêng? | `*.workers.dev` | **Trước khi in QR** |
| **OD-05** | Doanh thu năm có vượt 1 tỷ đồng? | Chưa; app không xuất hóa đơn điện tử | Trước khi chạy thật |
| **OD-06** | Tên và thương hiệu | Hana Coffee, lấy theo tên repo (2026-12-22) | Xác nhận trước khi in QR |
| **OD-07** | Giờ chốt ngày kinh doanh | 04:00 | Trước `M1` |

## 6. Số đo
Chỉ ghi số đã đo trực tiếp, kèm Git SHA và nơi lưu kết quả.

| Số đo | Mục tiêu | Kết quả | SHA |
| :--- | :--- | :--- | :--- |
| JS trang khách (gzip) | < 100 KB | TBD | TBD |

## 7. Trạng thái tài liệu
Toàn bộ `DOC-*`, `SPEC-*`, `ADR-*`, `RES-01` đang ở `DRAFT` phiên bản `v1.0`, chờ chủ dự án duyệt.

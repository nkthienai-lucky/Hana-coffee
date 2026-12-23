# Trạng thái dự án — Hana Coffee

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `STATE-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-23` |
| **Tài liệu liên quan** | [README.md](../README.md) · [07-roadmap-and-risk-register.md](07-roadmap-and-risk-register.md) |

## 1. Hiện trạng

| Trường | Giá trị |
| :--- | :--- |
| Giai đoạn | Đang làm `M0`; staging đã chạy |
| Cột mốc hiện tại | `M0 — Nền móng` (chờ kiểm tay) và `M1` (lát 2; lát 1 đã xong) |
| Việc chặn `M0` | Các phép kiểm tay (`SPEC-P0-M0` §5), đo trễ đơn đến quầy trên 4G (§4). `M1` được làm song song, theo quyết định của chủ dự án (2026-12-23) |
| Kênh deploy | Staging deploy tự động từ CI (2026-12-23). Workflow `Release` cho production đã có, chưa chạy lần nào |

## 2. Giá trị trạng thái hợp lệ
- **Tài liệu**: `DRAFT` | `IN_REVIEW` | `APPROVED` | `DEPRECATED`
- **Tính năng**: `PLANNED` | `SPEC_READY` | `IN_SPIKE` | `IN_DEV` | `IN_QA` | `DONE` | `BLOCKED`
- **Cột mốc**: `NOT_STARTED` | `IN_PROGRESS` | `GATE_REVIEW` | `COMPLETED`

## 3. Cột mốc

| Cột mốc | Trạng thái | Cổng nghiệm thu |
| :--- | :--- | :--- |
| `M0` Nền móng | `IN_PROGRESS` | [SPEC-P0-M0](superpowers/specs/2026-12-22-phase-0-m0-foundation-design.md) |
| `M1` Bán được thật | `IN_PROGRESS` | [SPEC-QA-01 §4](specs/qa-and-test-spec.md) |
| `M2` Tự động hơn | `NOT_STARTED` | [SPEC-QA-01 §4](specs/qa-and-test-spec.md) |
| `M3` Mở rộng | `NOT_STARTED` | Đặc tả riêng khi tới |

## 4. Trạng thái tính năng

| Mã | Tính năng | Cột mốc | Trạng thái |
| :--- | :--- | :--- | :--- |
| FR-01, FR-02, FR-03, FR-05, FR-09, FR-15 | Thực đơn, QR bàn, khách gọi món, màn quầy, đăng nhập, cài lên máy tính bảng | `M1` | `IN_QA` |
| FR-04, FR-06 → FR-08, FR-10, FR-11, FR-13, FR-14, FR-16, FR-17, FR-21, FR-22 | Theo dõi đơn, đơn tại quầy, bàn, thu tiền, khuyến mãi, in phiếu, ca, báo cáo, Zalo | `M1` | `SPEC_READY` |
| FR-12, FR-18 | Tự xác nhận tiền, trừ nguyên liệu | `M2` | `PLANNED` |
| FR-19, FR-20 | Quét QR đơn, nhiều quán | `M3` | `PLANNED` |

## 5. Quyết định mở

Cột "Mặc định" là giá trị docs đang dùng. Nếu bạn không đổi, dự án đi theo giá trị đó.

| Mã | Câu hỏi | Mặc định | Hạn chốt |
| :--- | :--- | :--- | :--- |
| **OD-01** | Mô hình có đúng là một quán có bàn, kèm mang đi? | Đã chốt 2026-12-22: khách gọi qua QR bàn và nhân viên nhập đơn tại quầy | Đã chốt |
| **OD-02** | Khách trả trước hay trả sau? | Đã chốt 2026-12-23: `M1` chỉ trả sau (`POSTPAY`); trả trước làm ở `M2` cùng `FR-12` | Đã chốt |
| **OD-03** | Ngân hàng nhận tiền và cách tự xác nhận? | Xác nhận tay ở `M1`; payOS nếu dùng được KienlongBank hoặc MSB | Trước `M2` |
| **OD-04** | Dùng `*.workers.dev` hay tên miền riêng? | `*.workers.dev` | **Trước khi in QR** |
| **OD-05** | Doanh thu năm có vượt 1 tỷ đồng? | Chưa; app không xuất hóa đơn điện tử | Trước khi chạy thật |
| **OD-06** | Tên và thương hiệu | Hana Coffee, lấy theo tên repo (2026-12-22) | Xác nhận trước khi in QR |
| **OD-07** | Giờ chốt ngày kinh doanh | 04:00 | Trước `M1` |

## 6. Số đo
Chỉ ghi số đã đo trực tiếp, kèm Git SHA và nơi lưu kết quả.

| Số đo | Mục tiêu | Kết quả | SHA |
| :--- | :--- | :--- | :--- |
| JS trang khách (gzip) | < 100 KB | 69,0 KB (`npm run check:bundle`, cục bộ) | PR của `M0` |
| Dòng ghi D1 mỗi đơn | < 60 | 34,5 ([RES-03](research/2026-12-23-m0-staging-measurements.md)) | `9fe3728` |
| CPU p90 mỗi request | < 8 ms, không request bị cắt | 5,9 và 6,1 ms, 0 lỗi — đạt (`ADR-008`) | `d064fc1` |
| `ShopHub` để yên 31 phút, 3 kết nối | Gần như không tăng | hoạt động 34 ms — đạt ([RES-03](research/2026-12-23-m0-staging-measurements.md)) | `d064fc1` |

## 7. Trạng thái tài liệu
Toàn bộ `DOC-*`, `SPEC-*`, `ADR-*`, `RES-01` đang ở `DRAFT` phiên bản `v1.0`, chờ chủ dự án duyệt.

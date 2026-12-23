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
| Giai đoạn | Đã đóng `M0` đến `M3` theo quyết định của chủ dự án (2026-12-23); tiếp theo là làm lại giao diện |
| Cột mốc hiện tại | Không có cột mốc đang mở |
| Chưa kiểm (đóng mà không làm) | Phép kiểm tay `SPEC-P0-M0` §5, trễ đơn trên 4G (§4), máy tính bảng, máy in, chuông, camera quét QR; màn chủ quán trên staging. Cần kiểm trước khi bán thật |
| Hoãn lại | `FR-12` (tự xác nhận tiền), báo cáo Zalo với bot thật |
| Kênh deploy | Staging deploy tự động từ CI (2026-12-23). Production: chủ dự án duyệt phát hành `v0.1.0` (2026-12-23), D1 `hana-coffee` đã tạo. Workflow `Monitor` đã có, chỉ kiểm khi đặt biến `PRODUCTION_URL` |
| Bổ sung ngoài `FR` (2026-12-23) | Giao diện theo logo quán, thông tin quán, ảnh món (`BR-36`), bản sao lưu do chủ quán tải (`BR-37`): đã lên staging, chờ kiểm tay |

## 2. Giá trị trạng thái hợp lệ
- **Tài liệu**: `DRAFT` | `IN_REVIEW` | `APPROVED` | `DEPRECATED`
- **Tính năng**: `PLANNED` | `SPEC_READY` | `IN_SPIKE` | `IN_DEV` | `IN_QA` | `DONE` | `BLOCKED`
- **Cột mốc**: `NOT_STARTED` | `IN_PROGRESS` | `GATE_REVIEW` | `COMPLETED`

## 3. Cột mốc

| Cột mốc | Trạng thái | Cổng nghiệm thu |
| :--- | :--- | :--- |
| `M0` Nền móng | `COMPLETED` | [SPEC-P0-M0](superpowers/specs/2026-12-22-phase-0-m0-foundation-design.md) |
| `M1` Bán được thật | `COMPLETED` | [SPEC-QA-01 §4](specs/qa-and-test-spec.md) |
| `M2` Tự động hơn | `COMPLETED` | [SPEC-QA-01 §4](specs/qa-and-test-spec.md) |
| `M3` Mở rộng | `COMPLETED` | Đặc tả riêng khi tới |

Các cột mốc đóng ngày 2026-12-23 theo quyết định của chủ dự án, **không qua đủ cổng nghiệm thu** (phần chưa kiểm ở §1). `FR-12` và `FR-20` không nằm trong phần đã đóng.

## 4. Trạng thái tính năng

| Mã | Tính năng | Cột mốc | Trạng thái |
| :--- | :--- | :--- | :--- |
| FR-01 → FR-11, FR-13 → FR-17, FR-21, FR-22 | Thực đơn, QR bàn, gọi món, màn quầy, đơn tại quầy, bàn, thu tiền, đăng nhập, cài lên máy tính bảng | `M1` | `DONE` |
| FR-12 | Tự xác nhận tiền (để sau, theo quyết định của chủ dự án) | `M2` | `PLANNED` |
| FR-18 | Trừ nguyên liệu | `M2` | `DONE` |
| FR-19 | Quét QR đơn | `M3` | `DONE` |
| FR-20 | Nhiều quán (đã bỏ: chủ dự án xác nhận chỉ 1 quán) | `M3` | `PLANNED` |

## 5. Quyết định mở

Cột "Mặc định" là giá trị docs đang dùng. Nếu bạn không đổi, dự án đi theo giá trị đó.

| Mã | Câu hỏi | Mặc định | Hạn chốt |
| :--- | :--- | :--- | :--- |
| **OD-01** | Mô hình có đúng là một quán có bàn, kèm mang đi? | Đã chốt 2026-12-22: khách gọi qua QR bàn và nhân viên nhập đơn tại quầy | Đã chốt |
| **OD-02** | Khách trả trước hay trả sau? | Đã chốt 2026-12-23: `M1` chỉ trả sau (`POSTPAY`); trả trước làm cùng `FR-12` (đang hoãn) | Đã chốt |
| **OD-03** | Ngân hàng nhận tiền và cách tự xác nhận? | Xác nhận tay ở `M1`; payOS nếu dùng được KienlongBank hoặc MSB | Khi làm `FR-12` |
| **OD-04** | Dùng `*.workers.dev` hay tên miền riêng? | `*.workers.dev` | **Trước khi in QR** |
| **OD-05** | Doanh thu năm có vượt 1 tỷ đồng? | Chưa; app không xuất hóa đơn điện tử | Trước khi chạy thật |
| **OD-06** | Tên và thương hiệu | Hana Coffee, lấy theo tên repo (2026-12-22) | Xác nhận trước khi in QR |
| **OD-07** | Giờ chốt ngày kinh doanh | 04:00 | Trước khi chạy thật |

## 6. Số đo
Chỉ ghi số đã đo trực tiếp, kèm Git SHA và nơi lưu kết quả.

| Số đo | Mục tiêu | Kết quả | SHA |
| :--- | :--- | :--- | :--- |
| JS trang khách (gzip) | < 100 KB | 69,0 KB (`npm run check:bundle`, cục bộ) | PR của `M0` |
| Dòng ghi D1 mỗi đơn | < 60 | 34,5 ([RES-03](research/2026-12-23-m0-staging-measurements.md)) | `9fe3728` |
| CPU p90 mỗi request | < 8 ms, không request bị cắt | 5,9 và 6,1 ms, 0 lỗi — đạt (`ADR-008`) | `d064fc1` |
| JS trang khách (gzip), sau giao diện mới | < 100 KB | 78,0 KB | `a9aa5bf` |
| 100 đơn trong 576 giây trên staging | Không mất, không trùng | 100/100, 0 lỗi; tạo đơn p50 560 ms, p95 706 ms (đo từ máy chạy thử) — đạt | `1083776` |
| Dòng ghi D1 khi chạy 100 đơn (tạo và nhận) | 300 đơn dưới 50% hạn mức | Khoảng 1.700 dòng; ngoại suy cả vòng đời 300 đơn khoảng 10% — đạt | `1083776` |
| Khôi phục D1 Time Travel trên staging | Về đúng mốc | Đạt, lệnh trả về sau 1,5 giây (2026-12-23) | `1083776` |
| `ShopHub` để yên 31 phút, 3 kết nối | Gần như không tăng | hoạt động 34 ms — đạt ([RES-03](research/2026-12-23-m0-staging-measurements.md)) | `d064fc1` |

## 7. Trạng thái tài liệu
Toàn bộ `DOC-*`, `SPEC-*`, `ADR-*`, `RES-01` đang ở `DRAFT` phiên bản `v1.0`, chờ chủ dự án duyệt.

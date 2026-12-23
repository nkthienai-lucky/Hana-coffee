# Số đo M0 trên staging

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `RES-03` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-23` |
| **Tài liệu liên quan** | [SPEC-P0-M0](../superpowers/specs/2026-12-22-phase-0-m0-foundation-design.md) · [DOC-06](../06-tech-stack-and-deployment.md) |

Mã ở commit `9fe3728`, D1 vùng APAC. 16 đơn trọn vòng đời (3 dòng món), gửi tuần tự từ máy ảo đặt ngoài Việt Nam. Nguồn: GraphQL Analytics của Cloudflare, cửa sổ 02:25:00–02:27:30 UTC.

| Phép đo | Kết quả | Ngưỡng | Đánh giá |
| :--- | :--- | :--- | :--- |
| Dòng ghi D1 mỗi đơn | 34,5 (552 / 16) | dưới 60 | Đạt |
| Dòng đọc D1 mỗi đơn | 163 (2.615 / 16) | — | Ghi nhận |
| CPU mỗi request | p50 5,3 · p75 8,0 · p90 16,4 · p99 25,7 ms | p99 dưới 8 ms | **Không đạt** (#19) |
| Request lỗi | 0 / 99 | — | |
| Trễ từ gửi đơn đến quầy | chưa đo trên 4G thật | p95 dưới 2 giây | Chưa đo |
| Thời gian chạy `ShopHub` để yên | chưa đo | gần như không tăng | Chưa đo |

Số đọc và ghi chưa gồm việc hỏi lại định kỳ của màn hình thật. Cỡ mẫu nhỏ nên p99 gần như là giá trị lớn nhất.

## Đo theo route và sau khi giảm lượt gọi D1 (2026-12-23)

`wrangler tail` trên staging, mỗi lượt gửi 24 đơn trọn vòng đời (3 dòng món) từ cùng một máy ngoài Việt Nam. `wrangler tail` không ghi đủ mọi request, nên `n` nhỏ hơn số request đã gửi. Cách đo khác bảng trên (GraphQL Analytics) nên không so trực tiếp với 25,7 ms.

| CPU (ms) | Trước, `0030e5a` | Sau, `20cb711` |
| :--- | :--- | :--- |
| `POST /api/guest/orders`: p50 · p90 · cao nhất | 7 · 10 · 12 (n=23) | 4 · 8 · 9 (n=21) |
| Chuyển trạng thái: cao nhất | 6 (n=57) | 6 (n=53) |
| Mọi request: p50 · p90 · p99 | 3 · 7 · 11 (n=125) | 2 · 4 · 8 (n=105) |

Ngưỡng là p99 **dưới** 8 ms, nên vẫn chưa đạt (`ADR-008`). Mỗi lượt đo chỉ có một lần chạy.

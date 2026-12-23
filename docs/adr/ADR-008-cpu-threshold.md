# ADR-008: Ngưỡng CPU mỗi request của M0

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `ADR-008` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `APPROVED` |
| **Cập nhật lần cuối** | `2026-12-23` |
| **Tài liệu liên quan** | [số đo](../research/2026-12-23-m0-staging-measurements.md) · [SPEC-P0-M0](../superpowers/specs/2026-12-22-phase-0-m0-foundation-design.md) |

## 1. Bối cảnh
M0 yêu cầu p99 CPU dưới 8 ms; gói Free giới hạn 10 ms. Sau khi giảm lượt gọi D1 khi tạo đơn, p99 đo bằng GraphQL Analytics là 8,1 ms, trước đó 10,5 ms (241 và 240 request, một lượt mỗi bên, issue #19). Theo mẫu `wrangler tail`, route duy nhất lên tới 8 ms trở lên là tạo đơn (cao nhất 9 ms). Chưa thấy request lỗi.

Sau đó số câu lệnh D1 mỗi đơn giảm tiếp (#31). Năm lượt đo (ba lượt trước #31, hai lượt sau; [số đo](../research/2026-12-23-m0-staging-measurements.md)) cho p99 từ 9,2 đến 22,4 ms, p90 từ 5,6 đến 7,0 ms, không request lỗi. p99 ở cỡ mẫu này dao động mạnh hơn phần code tối ưu được.

## 2. Phương án (chủ dự án chốt **D** ngày 2026-12-23)
| Phương án | Đánh đổi |
| :--- | :--- |
| **D (đã chọn):** đổi ngưỡng thành p90 dưới 8 ms và không request nào bị cắt vì quá CPU; đo lại ở cổng `M1` | Số đo ổn định và bám đúng rủi ro thật; không còn chặn phần đuôi chậm |
| **A:** đổi ngưỡng thành p99 dưới 10 ms | Các lượt mới phần lớn vẫn không đạt |
| **B:** tối ưu tiếp, ví dụ giữ thực đơn trong bộ nhớ Worker | Giữ được ngưỡng; thêm việc làm mới cache, dễ bán món đã hết |
| **C:** Workers Paid | Trái `BR-21`, loại |

## 3. Hệ quả
Ngưỡng của `M0`: p90 CPU mỗi request dưới 8 ms và không request nào bị cắt vì quá CPU. Số đo ở `d064fc1` (p90 5,9 và 6,1 ms, không request lỗi) đạt. Hai lượt này chỉ gồm request phía khách; chuyển trạng thái ở quầy đo trước đó cao nhất 6 ms. Đo lại ở cổng `M1`.

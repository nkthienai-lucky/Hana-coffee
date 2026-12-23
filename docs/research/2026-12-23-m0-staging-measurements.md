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
| Thời gian chạy `ShopHub` để yên | đo sau, xem cuối tài liệu | gần như không tăng | Đạt |

Số đọc và ghi chưa gồm việc hỏi lại định kỳ của màn hình thật. Cỡ mẫu nhỏ nên p99 gần như là giá trị lớn nhất.

## Đo theo route và sau khi giảm lượt gọi D1 (2026-12-23)

`wrangler tail` trên staging, mỗi lượt gửi 24 đơn trọn vòng đời (3 dòng món) từ cùng một máy ở Việt Nam (vào qua colo SIN). Bảng route dưới đây lấy từ `wrangler tail`, chỉ ghi được khoảng một nửa trong 241 request mỗi lượt.

| CPU (ms) | Trước, `0030e5a` | Sau, `20cb711` |
| :--- | :--- | :--- |
| `POST /api/guest/orders`: p50 · p90 · cao nhất | 7 · 10 · 12 (n=23) | 4 · 8 · 9 (n=21) |
| Chuyển trạng thái: cao nhất | 6 (n=57) | 6 (n=53) |
| Mọi request: p50 · p90 · p99 | 3 · 7 · 11 (n=125) | 2 · 4 · 8 (n=105) |

Cùng hai lượt đó đọc bằng GraphQL Analytics (cùng nguồn với bảng đầu trang, đủ request):

| CPU mọi request (ms) | Trước, `0030e5a` (240 request) | Sau, `20cb711` (241 request) |
| :--- | :--- | :--- |
| p50 · p75 · p90 · p99 | 2,9 · 3,6 · 6,3 · 10,5 | 2,0 · 2,6 · 4,0 · 8,1 |

Ngưỡng là p99 **dưới** 8 ms, nên vẫn chưa đạt (`ADR-008`). Mỗi lượt đo chỉ có một lần chạy.

## Đo sau khi giảm số câu lệnh D1 (2026-12-23)

Mỗi lượt 30 đơn (3 dòng món), chỉ phía khách: mỗi đơn kèm 1 lần tải thực đơn và 4 lần xem đơn (khoảng 182 request), các lượt cách nhau hơn 10 phút, gửi từ máy ảo đặt ngoài Việt Nam. Không chuyển trạng thái ở quầy nên không so thẳng được với các bảng trên. Lượt đầu của `d064fc1` bị `BR-13` chặn hết đơn nên không tính. Nguồn: GraphQL Analytics.

| CPU mọi request (ms) | p50 | p90 | p99 |
| :--- | :--- | :--- | :--- |
| `e5f45d3` (2 lượt gọi D1), lượt 1 | 2,2 | 7,0 | 22,4 |
| `e5f45d3`, lượt 2 | 1,9 | 5,7 | 9,8 |
| `e5f45d3`, lượt 3 | 2,0 | 5,6 | 9,2 |
| `d064fc1` (ít câu lệnh hơn), lượt 2 | 2,2 | 5,9 | 12,5 |
| `d064fc1`, lượt 3 | 2,0 | 6,1 | 13,6 |

Không request nào lỗi. Theo `wrangler tail` (một lượt mỗi bản), `POST /api/guest/orders` đi từ p50 5 · cao nhất 14 ms xuống p50 4 · cao nhất 11 ms. `GET /api/guest/orders` không đổi mã, p50 1 ms, vẫn có lúc 10 ms. p99 của mẫu khoảng 180 request chỉ là một, hai request chậm nhất và dao động giữa các lượt nhiều hơn phần tối ưu được.

## `ShopHub` để yên (2026-12-23, `d064fc1`)

3 kết nối WebSocket của khách, không có sự kiện, 05:31:54–06:02:54 UTC (31 phút). Không kết nối nào bị đóng.

| Phép đo | Kết quả |
| :--- | :--- |
| Lượt gọi Durable Object | 3 (mở kết nối) |
| Thời gian hoạt động | 34 ms |
| Duration | 0,0044 GB-giây |

Đạt ngưỡng "gần như không tăng khi không có sự kiện".

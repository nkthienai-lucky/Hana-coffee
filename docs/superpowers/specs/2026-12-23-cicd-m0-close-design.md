# Đường phát hành và chốt M0

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `SPEC-P0-OPS` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-23` |
| **Tài liệu liên quan** | [sdlc-and-cicd-spec.md](../../specs/sdlc-and-cicd-spec.md) · [2026-12-22-phase-0-m0-foundation-design.md](2026-12-22-phase-0-m0-foundation-design.md) |

## 1. Mục tiêu
Mỗi lần vào `main` thì staging nhận đúng commit đó, hoặc CI đỏ. Production phát hành được từ tag, có duyệt và đường lùi. Sau đó xử lý CPU để `M0` chỉ còn các phép kiểm tay.

Ngoài phạm vi: tính năng `M1`, issue #9, #10, #17. Không tạo tài nguyên production và không deploy production.

## 2. Cách làm
| Cách | Đánh đổi |
| :--- | :--- |
| **Mở rộng GitHub Actions + wrangler (chọn)** | Giữ nguyên các cổng đang có; phải tự giữ token Cloudflare trên GitHub |
| Cloudflare Workers Builds | Không cần token, nhưng deploy tách khỏi các cổng CI và không có bước duyệt |
| Script chạy tay | Đơn giản nhất, nhưng dễ quên bước và không có vết |

## 3. Ba PR, theo thứ tự

### PR 1: CD staging chạy thật
- Thiếu secret thì job **đỏ**, không còn bỏ qua.
- Deploy kèm `VERSION=<phiên bản>+<sha ngắn>`; sau deploy, `/api/health` phải trả đúng chuỗi đó, sai thì job đỏ.
- Chỉ merge sau khi đã đặt secret, để `main` không đỏ.

### PR 2: phát hành production
- Workflow chạy tay, nhập tag `vX.Y.Z`. Từ chối nếu tag không nằm trên `main`, không khớp `package.json`, hoặc commit đó chưa xanh CI.
- Chạy trong environment `production` có người duyệt.
- Trước migration: ghi bookmark D1 Time Travel vào log. **Không** tải bản sao D1 lên artifact, vì repo công khai và ai cũng tải được. Bản sao hằng tuần vẫn xuất tay, cất ngoài Git.
- Migration, deploy, kiểm `/api/health`, rồi tạo GitHub Release từ `CHANGELOG.md`.
- D1 production chưa tạo (`database_id` toàn số 0): workflow dừng với thông báo rõ ràng.
- Bản `M0` chưa đăng nhập được màn quầy trên production, nên lần phát hành thật đầu tiên chờ `M1`.
- Cập nhật `SPEC-OPS-01` (cổng, sao lưu, rollback bằng `wrangler rollback`).

### PR 3: CPU (issue #19)
- Đo theo từng route trên staging trước, rồi mới sửa chỗ số đo chỉ ra. Nghi phạm chưa kiểm: `getMenu`.
- Đạt khi p99 dưới 8 ms. Không đạt thì viết ADR nêu số đo và phương án, chủ dự án quyết. *(2026-12-23: ngưỡng đã đổi thành p90 dưới 8 ms, xem ADR-008.)*
- Ghi số đo vào `docs/research/` và `PROJECT_STATE.md`.

## 4. Đổi cài đặt repo (duyệt tài liệu này là đồng ý)
- Bảo vệ `main`: bắt buộc qua PR, sáu cổng CI phải xanh, cấm force-push.
- Tạo environment `production`, người duyệt là chủ dự án.

## 5. Việc của chủ dự án
- Tạo API token Cloudflare (*Workers Scripts: Edit*, *D1: Edit*) ở tài khoản đang chứa `hana-coffee-staging`, rồi đặt ba secret GitHub theo `DOC-06` §4.
- Các phép kiểm tay của `SPEC-P0-M0` §5. `M0` giữ `IN_PROGRESS` cho tới khi xong.

## 6. Kiểm chứng
Mỗi PR: `npm run verify`, `npm run e2e`, CI xanh, review độc lập. Đường lỗi (thiếu secret, tag sai, health sai phiên bản) phải được chạy thử, không chỉ đọc mã.

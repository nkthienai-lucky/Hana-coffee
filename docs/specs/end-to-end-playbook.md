# Quy trình toàn trình

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `SPEC-FLOW-01` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [AGENTS.md](../../AGENTS.md) · [CONTRIBUTING.md](../../CONTRIBUTING.md) · [PROJECT_STATE.md](../PROJECT_STATE.md) |

| # | Giai đoạn | Việc chính | Xong khi |
| :--- | :--- | :--- | :--- |
| 1 | Nghiên cứu, spike | Kiểm giới hạn và giá ở trang chính thức; thử phần rủi ro trên nhánh `spike/*` | Có ghi chú kèm ngày trong `docs/research/` |
| 2 | Đặc tả, ADR | Viết `UC`, `BR`, API; ghi lý do chọn | `npm run validate` xanh, `FR` thành `SPEC_READY` |
| 3 | Kế hoạch | Chia thành lát dọc, mỗi lát dùng thử được | Danh sách việc có tiêu chí nghiệm thu |
| 4 | Lập trình | Viết test cho `BR` trước, rồi code | Test xanh, spec khớp code |
| 5 | Tự kiểm | Đọc lại diff theo mẫu PR; rà tiền, quyền, quota | Mẫu PR điền đủ |
| 6 | Kiểm thử | CI, rồi máy thật nếu đụng QR, chuông, thanh toán | `FR` thành `IN_QA`, rồi `DONE` |
| 6b | Review và merge | Theo [skill quy trình](../../.claude/skills/project-delivery-workflow/SKILL.md) | PR đã squash merge |
| 7 | Phát hành | Theo `SPEC-OPS-01` §4 | Đơn thử thành công trên production |
| 8 | Vận hành | Xem quota, đối soát, nghe phản hồi ở quán | Sự cố có `TC`; ý tưởng có issue |

**Làm gọn khi được phép**: sửa chữ, sửa lỗi nhỏ không đổi hành vi có thể đi thẳng từ bước 4 đến 6, vẫn phải có issue, PR và review độc lập. Mọi thay đổi về tiền, quyền, trạng thái đơn hoặc schema phải đi đủ các bước.

# Quy chuẩn phát triển

## 1. Quy trình
1. Đọc [PROJECT_STATE.md](docs/PROJECT_STATE.md) và [AGENTS.md](AGENTS.md).
2. Tạo nhánh ngắn hạn từ `main`: `feat/…`, `fix/…`, `docs/…`, `perf/…`, `refactor/…`, `ci/…`, `spike/…`.
3. Làm theo [end-to-end-playbook.md](docs/specs/end-to-end-playbook.md). Đổi hành vi thì sửa spec trong cùng PR.
4. Commit theo Conventional Commits:
   - `feat(order): create order with idempotency key`
   - `fix(payment): send underpaid transfer to review`

5. Mỗi thay đổi có issue, đi qua PR, được review độc lập rồi mới squash merge. Chi tiết: [skill quy trình](.claude/skills/project-delivery-workflow/SKILL.md). Sự cố ghi vào [LESSONS.md](LESSONS.md).

## 2. Trước khi mở PR
- [ ] `npm run validate` xanh.
- [ ] Từ M0: lint, typecheck, unit, e2e và cổng bundle xanh.
- [ ] `CHANGELOG.md` có mục mới cho `feat`, `fix`, `perf`.
- [ ] `PROJECT_STATE.md` đúng với trạng thái `FR`, cột mốc và quyết định mở.

## 3. Không bao giờ commit
Secret, `.dev.vars`, số tài khoản thật, file xuất doanh thu, bản sao lưu D1, mã QR bàn đang dùng.

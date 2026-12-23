# Bài học

## Pre-Code Research
Nghiên cứu trước khi viết mã: [nghiên cứu khả thi 0đ](docs/research/2026-12-22-zero-cost-feasibility.md).

## Post-Execution Incidents
Mỗi mục: chuyện gì xảy ra, nguyên nhân, cơ chế chặn tái diễn (ưu tiên lint, test, CI hơn lời dặn).

### 2026-12-22 — CI đỏ trên `main` ở commit `4886cb5`
- **Chuyện gì:** quét secret báo `Idempotency-Key` ví dụ trong tài liệu API là khóa thật.
- **Sửa:** dùng giá trị giữ chỗ (`11b3e28`), ghi ngoại lệ trong `.gitleaksignore`.
- **Chặn tái diễn:** job `Secret Scan` đã chặn được. Đi qua PR thì lỗi này không vào `main`.

### 2026-12-23 — Bản mới nhất của công cụ không tương thích khi dựng M0
- **Chuyện gì:** TypeScript 7 nằm ngoài dải của `typescript-eslint`; `@cloudflare/vite-plugin` 2 không đọc `wrangler.jsonc`; npm lỗi `edgesOut` khi giải peer của Vitest.
- **Sửa:** ghim TypeScript 6, vite-plugin 1, Vitest 4; `.npmrc` đặt `legacy-peer-deps`.
- **Chặn tái diễn:** lockfile và `npm ci` trong CI; cổng `quality`, `bundle` đỏ khi nâng bản lỗi.

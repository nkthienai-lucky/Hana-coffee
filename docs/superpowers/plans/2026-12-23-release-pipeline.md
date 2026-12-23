# Kế hoạch: đường phát hành và chốt M0

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `PLAN-P0-OPS` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-23` |
| **Tài liệu liên quan** | [thiết kế](../specs/2026-12-23-cicd-m0-close-design.md) |

**Mục tiêu:** staging nhận đúng commit của `main` hoặc CI đỏ; production phát hành được từ tag có duyệt; CPU được đo theo route.

**Cách làm:** mở rộng GitHub Actions và wrangler. Logic cần test nằm trong `scripts/*.mjs` (kiểm bằng `node --test`), bash chỉ nối lệnh.

## Ràng buộc chung
- Chi phí 0đ (`BR-21`). Không tạo tài nguyên production, không deploy production.
- Token chỉ vào bước deploy, không vào `npm ci`. Không tải bản sao D1 lên artifact.
- PR đụng `.github/workflows/` phải được chủ dự án đồng ý trước khi merge.
- Mỗi PR: issue, review độc lập, `npm run verify`, `npm run e2e`, CI xanh.

## Lỗi dễ lọt, mỗi cái có test
1. Deploy xong nhưng health vẫn là bản cũ → `check-health` thất bại (Task 1).
2. Thiếu một trong các secret → thoát mã khác 0 (Task 1).
3. Tag sai dạng, lệch `package.json`, hoặc thiếu mục changelog → từ chối (Task 2).
4. `database_id` production còn toàn số 0 → từ chối trước mọi lệnh remote (Task 2).
5. Environment `production` chưa có người duyệt → từ chối (Task 2).

## Task 1: CD staging (PR 1)
**File:** tạo `scripts/check-health.mjs`, `scripts/deploy-lib.sh`, `scripts/release.test.mjs`; sửa `scripts/deploy-staging.sh`, `package.json` (`test` chạy thêm `node --test "scripts/*.test.mjs"`), `DOC-06` §4, `CHANGELOG.md`.

**Giao diện:**
- `checkHealth(url, expected, {fetch, attempts, delayMs}): Promise<void>`; CLI `node scripts/check-health.mjs <baseUrl> <version>`.
- `deploy-lib.sh`: `require_env TÊN...`, `release_version` (in `<package.version>+<7 ký tự sha>`), `deploy_and_verify <envName|""> <secretsFile>`.

- [ ] Test trước: health đúng phiên bản thì qua; phiên bản cũ hết số lần thử thì ném lỗi; chạy `deploy-staging.sh` không secret thì mã khác 0 và in `::error::`.
- [ ] Viết mã cho test qua; `wrangler deploy --dry-run --var` để kiểm `ENVIRONMENT` vẫn còn.
- [ ] Commit, mở PR.

## Task 2: phát hành production (PR 2, dựa trên PR 1)
**File:** tạo `scripts/release-check.mjs`, `scripts/deploy-production.sh`, `.github/workflows/release.yml`; sửa test ở Task 1, `SPEC-OPS-01`, `CHANGELOG.md`.

**Giao diện:**
- `checkRelease({tag, packageVersion, changelog, wranglerConfig}): {version, notes}`; ném lỗi nêu rõ lý do.
- `requireReviewers(environment): void` nhận JSON của `GET /repos/{repo}/environments/production`.
- Workflow `workflow_dispatch(tag)`, chỉ chạy từ `main`: job `check` (tag là tổ tiên của `main`, mọi check-run của commit đều `success`, hai hàm trên) → job `deploy` (environment `production`: ghi bookmark Time Travel, migration, deploy, health) → tạo GitHub Release từ `notes`.

- [ ] Test trước cho lỗi 3, 4, 5 và đường hợp lệ.
- [ ] Viết mã, `npm run verify`, commit, mở PR.

## Task 3: cài đặt repo (sau khi PR 1 và 2 vào `main`)
- [ ] Environment `production`, người duyệt là chủ dự án.
- [ ] Bảo vệ `main`: bắt buộc PR, sáu check `Docs & Spec`, `Secret Scan`, `Quality`, `Unit & Worker tests`, `Bundle size`, `E2E`; cấm force-push.
- [ ] Đọc lại bằng API để xác nhận.

## Task 4: CPU, issue #19 (PR 3)
- [ ] Đo CPU theo route trên staging (Workers observability hoặc GraphQL), ghi số trước khi sửa.
- [ ] Sửa đúng route vượt ngưỡng, có test giữ nguyên hành vi; lập mục riêng trong kế hoạch này khi đã có số.
- [ ] Đo lại; p99 dưới 8 ms hoặc viết ADR. Cập nhật `docs/research/` và `PROJECT_STATE.md`. *(Ngưỡng đã đổi, xem ADR-008.)*

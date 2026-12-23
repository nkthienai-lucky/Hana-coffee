# Hana Coffee — Gọi đồ uống bằng QR, chi phí vận hành 0đ

**Hana Coffee** là web app quản lý đặt đồ uống cho **một quán nhỏ**: khách quét QR trên bàn để gọi món ngay trong trình duyệt, quầy nhận đơn tức thì, chủ quán quản lý thực đơn, bàn, thanh toán và doanh thu. Khách không cài app, không đăng nhập.

> **Trạng thái**: đang làm `M0`: luồng gọi món → quầy đã chạy trên staging; còn số đo và kiểm tay. Tiến độ xem ở [PROJECT_STATE.md](docs/PROJECT_STATE.md).

## "0đ" nghĩa là gì

| Khoản | Cách đạt 0đ | Giới hạn cần biết |
| :--- | :--- | :--- |
| Hosting, API, database, realtime | Cloudflare Workers Free + D1 + Durable Objects | Vượt quota ngày thì **lỗi đến 07:00 sáng hôm sau**, không bị tính tiền |
| Tên miền | Dùng `*.workers.dev` | Muốn tên riêng thì phải mua |
| Thanh toán | VietQR tự sinh, nhân viên xác nhận tay | Tự xác nhận cần payOS hoặc SePay, có điều kiện miễn phí riêng |
| Thiết bị | Điện thoại, máy tính sẵn có | Giấy in QR, máy in bill là tùy chọn |

Số liệu, nguồn và phép tính: [nghiên cứu khả thi 0đ](docs/research/2026-12-22-zero-cost-feasibility.md).

## Bộ tài liệu

### 1. Trạng thái và tổng quan

| Mã | Tài liệu | Nội dung |
| :--- | :--- | :--- |
| `STATE-01` | [PROJECT_STATE.md](docs/PROJECT_STATE.md) | Nguồn duy nhất về tiến độ, trạng thái `FR`, quyết định mở |
| `DOC-00` | [00-glossary-and-conventions.md](docs/00-glossary-and-conventions.md) | Thuật ngữ, quy ước mã, ma trận truy vết |
| `DOC-01` | [01-product-prd.md](docs/01-product-prd.md) | Tầm nhìn, người dùng, 22 yêu cầu chức năng, NFR |
| `DOC-02` | [02-operations-and-service-flow.md](docs/02-operations-and-service-flow.md) | Quy trình vận hành ở quán, sự cố, hóa đơn và dữ liệu cá nhân |
| `DOC-03` | [03-ux-and-wireframes.md](docs/03-ux-and-wireframes.md) | Màn hình và wireframe khách, quầy, chủ quán |
| `DOC-04` | [04-architecture-and-realtime.md](docs/04-architecture-and-realtime.md) | Kiến trúc, luồng đơn, realtime và dự phòng |
| `DOC-05` | [05-data-models.md](docs/05-data-models.md) | Mô hình dữ liệu, giải thích [schema-v1.sql](docs/specs/schema-v1.sql) |
| `DOC-06` | [06-tech-stack-and-deployment.md](docs/06-tech-stack-and-deployment.md) | Stack, ngân sách quota, các bước deploy |
| `DOC-07` | [07-roadmap-and-risk-register.md](docs/07-roadmap-and-risk-register.md) | Lộ trình `M0` → `M3`, sổ rủi ro |
| `DOC-08` | [08-staff-guide.md](docs/08-staff-guide.md) | Hướng dẫn nhân viên tại quầy |

### 2. Đặc tả chính thức

| Mã | Tài liệu | Nội dung |
| :--- | :--- | :--- |
| `SPEC-FUNC-01` | [functional-spec.md](docs/specs/functional-spec.md) | 32 quy tắc nghiệp vụ, máy trạng thái, 16 ca sử dụng |
| `SPEC-API-01` | [interface-and-protocol-spec.md](docs/specs/interface-and-protocol-spec.md) | REST, WebSocket, webhook, chuỗi VietQR |
| `SPEC-ERR-01` | [error-codes-and-logging-spec.md](docs/specs/error-codes-and-logging-spec.md) | Mã lỗi `HC-*`, quy tắc log |
| `SPEC-UX-01` | [ui-ux-spec.md](docs/specs/ui-ux-spec.md) | Token giao diện, trạng thái, tiếp cận |
| `SPEC-QA-01` | [qa-and-test-spec.md](docs/specs/qa-and-test-spec.md) | Ca kiểm thử, thiết bị thật, cổng nghiệm thu |
| `SPEC-OPS-01` | [sdlc-and-cicd-spec.md](docs/specs/sdlc-and-cicd-spec.md) | CI/CD, sao lưu, rollback, giám sát quota |
| `SPEC-FLOW-01` | [end-to-end-playbook.md](docs/specs/end-to-end-playbook.md) | Quy trình 8 giai đoạn |
| `SPEC-P0-M0` | [phase-0-m0-foundation-design.md](docs/superpowers/specs/2026-12-22-phase-0-m0-foundation-design.md) | Phạm vi và cổng nghiệm thu `M0` |

### 3. Quyết định kiến trúc

| Mã | Quyết định |
| :--- | :--- |
| [ADR-001](docs/adr/ADR-001-zero-cost-platform.md) | Một Cloudflare Worker phục vụ cả web lẫn API |
| [ADR-002](docs/adr/ADR-002-d1-source-of-truth-do-broadcast.md) | D1 là nguồn chân lý, Durable Object chỉ phát tin |
| [ADR-003](docs/adr/ADR-003-payment-manual-first.md) | Xác nhận tay trước, tự động hóa sau một interface |
| [ADR-004](docs/adr/ADR-004-table-qr-and-guest-identity.md) | QR tĩnh theo bàn, khách ẩn danh, quầy duyệt đơn |
| [ADR-005](docs/adr/ADR-005-staff-auth.md) | (Đã thay) ghép máy và PIN cho nhân viên |
| [ADR-006](docs/adr/ADR-006-zalo-report.md) | Báo cáo doanh thu qua Zalo Bot |
| [ADR-007](docs/adr/ADR-007-single-admin.md) | Một admin, máy quầy không đăng nhập |
| [ADR-008](docs/adr/ADR-008-cpu-threshold.md) | (Đã chốt 2026-12-23) ngưỡng CPU mỗi request |

Quy tắc cho người và agent: [AGENTS.md](AGENTS.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [CHANGELOG.md](CHANGELOG.md)

## Chạy cục bộ

```bash
npm ci
node scripts/dev-setup.mjs   # secret giả, migration, dữ liệu mẫu
npm run dev
```

Khách: `/t/dev-table-1-9fK2mQ7x`. Quầy: `/quay`, token `local-counter`. Trước khi mở PR: `npm run verify` và `npm run e2e`.

## Kiểm tra tài liệu

Cần Node.js 22.13 trở lên, không phải cài thư viện nào.

```bash
npm run validate
```

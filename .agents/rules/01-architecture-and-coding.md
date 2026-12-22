# Architecture & Coding Rules

Governs `src/`, `worker/`, `shared/` and `migrations/`. Reference: `DOC-04`, `DOC-05`, `SPEC-ERR-01`, `ADR-001`, `ADR-002`.

## 1. Dependency Direction
```text
src/ (React)  ──>  shared/ (types, Zod, pure rules)  <──  worker/ (routes ──> domain ──> repo)
```
- `shared/` has no browser or Cloudflare imports. The state machine, price calculation and VietQR builder live here and are unit-tested.
- `worker/routes` parses input and maps errors; `worker/domain` holds rules; only `worker/repo` contains SQL.
- `src/` never computes an amount that is charged. Client totals are labelled as estimates.

## 2. Data Rules
- Always bind SQL parameters. Never build SQL by joining strings.
- Money is integer VND, time is epoch milliseconds UTC. Format only in the UI, with `vi-VN` and `Asia/Ho_Chi_Minh`.
- Migrations in `migrations/` are additive. Never edit one that has been applied.
- Every query on the counter screen must use an index; full scans consume the free daily read quota.

## 3. Errors & Logs
- Throw `AppError` with a `HC-<DOMAIN>-<NNN>` code. Never return a raw exception message.
- Never log tokens, cookies, PINs, bank account numbers, webhook bodies or table QR codes.

## 4. Bundle
- Customer entry JS stays under 100 KB gzip. Counter and admin screens are separate lazy chunks.
- Never use `dangerouslySetInnerHTML`; item names and notes are untrusted text.

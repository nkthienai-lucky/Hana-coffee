---
name: project-delivery-workflow
description: Use when starting a new project/repo or milestone, triaging/closing GitHub issues, auditing a codebase for AI readiness, setting up CI or verification workflows, fixing recurring agent mistakes, or deciding whether to add rules to AGENTS.md, skills, or prompts
---

# Project Delivery Workflow & Deterministic Guardrails

## Overview

A single end-to-end engineering standard uniting the **7-Layer Deterministic Guardrails Stack**, the **5-Phase Delivery Loop**, and the **GitHub Issue Lifecycle**. Synchronizes `brainstorming`, `writing-plans`, `test-driven-development`, `subagent-driven-development`, `systematic-debugging`, `verification-before-completion`, and `finishing-a-development-branch` into one leak-proof loop.

**Iron Rule:** Never solve a deterministic failure with Layer 7 prose. Push every constraint down to the lowest layer (`L1–L6`) that enforces it mechanically. Violating the letter (e.g., "just a quick bullet in `AGENTS.md`") violates its spirit.

## The 7-Layer Guardrails Stack (Strongest → Thinnest)

| Layer | Name | Core Goal | Tools & Techniques |
|---|---|---|---|
| **1** | **Codebase shape** | Make the right way the easiest way | Strict/refinement types, clear module boundaries, AST codemods, delete dead/deprecated code |
| **2** | **Static analysis** | Catch defects pre-execution | Strict typecheck (`mypy --strict`/`pyright`), custom lint + fix-it hints, formatter, import-boundary checks |
| **3** | **Testing** | Verify real behavior & invariants | Integration/E2E tests over mocked unit tests, snapshot/golden, property-based (`hypothesis`), contract & mutation tests |
| **4** | **Formal methods** | Mathematically prove critical cores | Model checking (TLA+), Lean/Coq, Z3, design by contract (high-stakes auth/consensus/ledgers only) |
| **5** | **Runtime checks** | Verify live execution boundaries | Schema validation, assertions/invariants, deterministic simulation, tracing, feature flags, canaries |
| **6** | **Feedback loop** | Let agents self-verify deterministically | Hard CI gates, hermetic builds/lockfiles, sandboxes, single fast local `verify` command (`< 30s`) |
| **7** | **Agent judgment** | Only non-mechanizable decisions | Minimal `AGENTS.md`, skills, code review — **backed by evals** proving measurable impact |

### Layer 7 Gate: Evals & Pruning
- **No eval, no rule:** Test any new prose rule against realistic baseline failures (`RED` without rule → `GREEN` with rule) or omit it.
- **Prune on automation:** When a rule moves into `L1–L6`, **delete** the matching prose from `AGENTS.md` and skills.

## 5-Phase Delivery Loop (with Issue Lifecycle)

### Phase 0 — Scope, Foundation Docs, Issue Triage & Audited Spec
1. Invoke **`brainstorming`** and inspect real external inputs (schemas, datasets, APIs, hardware) so zero assumptions rest on guesswork.
2. **Issue Triage Gate:** Run `gh issue list --state open`. For every open issue `#N`: pull into the spec/plan, defer with an explicit comment/label, or close if obsolete (citing the resolving commit SHA).
3. Initialize baseline docs: `README.md`, `STATUS.md` (benchmark ledger strictly initialized with `TBD`), `LESSONS.md` (`Pre-Code Research` separated from `Post-Execution Incidents`), `docs/`, and `docs/adr/`.
4. Write the **Design Spec** (`docs/superpowers/specs/...`) requiring **Layers 6 + 2 as Task 1**, strict types (`L1`), real-fixture/property tests (`L3`), and runtime boundary checks (`L5`).
5. Run a fresh **`Adversarial Spec Auditor` subagent** against M0 docs and real constraints; fix all Critical/Major findings on paper.
6. Commit & push docs/spec, then **stop and recommend a fresh session** for Phase 1/M1.

### Phase 1 — Guardrails First (Repo Audit & Rollout Order)
When starting a repo or hardening an existing codebase, roll out in this exact order:
1. **Layers 6 + 2 first:** Reproducible lockfile env (`uv`), formatter, strict typecheck, linter + import-boundary rules (e.g., `TID251`), and one fast local `./ops/verify.sh` mirrored 1-to-1 in CI.
2. **Layers 1 + 3 next:** Codemod off legacy APIs and delete dead code; replace raw primitives with strict unions/schemas; build Integration/E2E, contract, and property-based tests (ban mocking the layer under test).
3. **Layer 5 & Layer 4:** Validate all external boundaries at runtime + tracing; reserve formal methods strictly for critical cores.
4. **Layer 7 last:** Keep `AGENTS.md` `<= 30` lines (pointers to `./ops/verify.sh`, layout, and non-mechanizable rules only — never duplicate `L1–L6`).

### Phase 2 — Milestone Implementation (1 Milestone = 1 Fresh Session)
1. Start a fresh session per milestone referencing the committed Spec + triaged issues (`#N`).
2. Isolate via **`using-git-worktrees`**, plan via **`writing-plans`**, and execute via **`subagent-driven-development`** (or `executing-plans`) + **`test-driven-development`** (`RED -> GREEN -> REFACTOR`).
3. Prefer real-fixture, subprocess/E2E, and `hypothesis` property tests over heavy mocking; require two-stage independent review (spec compliance + code quality) per task commit.
4. **PR ↔ Issue Traceability:** Use `Closes #N` / `Fixes #N` in PR bodies for fully resolved issues, or `Refs #N` + comment listing remaining checkboxes for partial progress.

### Phase 3 — Bug Ratchet & Deferred Findings
1. Run **`systematic-debugging`** to isolate the root cause before patching.
2. Walk the **Ratchet Loop** and **stop at the first layer that mechanically blocks recurrence**:
   `L1 (shape/delete legacy) -> L2 (strict type/lint + fix-it hint) -> L3 (regression integration/property test) -> L5 (runtime boundary check) -> L4 (formal, if critical) -> L6 (add to verify/CI) -> L7 (LAST RESORT only)`.
3. **Hotfix pressure rule:** Ship the minimal safe fix + zero-risk type/lint check now, and file a tracked follow-up GitHub Issue for broader migration. Never "close" a deterministic gap with an `AGENTS.md` bullet.
4. **Deferred Follow-up Issue Rule:** Search `gh issue list` first to avoid duplicates; any non-blocking Minor or out-of-scope review/audit finding not fixed in the PR **must** become a GitHub Issue (file/line + acceptance criteria) before merge.
5. Record the incident and mechanical prevention in `LESSONS.md`.

### Phase 4 — Verify, Audit, Issue Hygiene & Close
1. Run full **`verification-before-completion`**: `./ops/verify.sh` + real integration tests / hardware benchmarks.
2. Run a **Post-Milestone Adversarial Whole-Branch Audit** subagent; fix all Critical/Major findings, file deferred Minor findings as Issues, and re-verify.
3. Record **only directly observed metrics** (with Git SHA and artifact paths) in `STATUS.md`.
4. **Issue Hygiene Gate:** Re-check `gh issue list --state open` — verify all scoped issues closed with `Closes #N` / SHA links and remaining issues have clear tracking.
5. Close cleanly via **`finishing-a-development-branch`** and prompt for a fresh session for the next milestone.

## Red Flags — STOP and Correct

| Rationalization | Required Correction |
|---|---|
| "Skip M0 `STATUS.md`/`LESSONS.md`, or start coding without Spec Audit" | Paper bugs are 10x cheaper than code bugs. Initialize `TBD` ledger + `LESSONS.md` and pass Adversarial Spec Audit first. |
| "Cram two milestones in one chat; we'll add mypy/CI after M1 works" | Enforce **1 Milestone = 1 Fresh Session** and **Layers 6 + 2 as Task 1**. |
| "Just add two bullets to `AGENTS.md` or leave `@deprecated` helpers" | Markdown drifts and agents copy nearby code. Walk the Ratchet Loop (`L1–L6`), delete dead code, and log postmortems in `LESSONS.md`. |
| "Mocked unit tests are fast enough; no need to eval prompt rules" | Use integration/contract/property tests at real boundaries; test prose rules with `RED -> GREEN` or drop them. |
| "We already noted that Minor review comment in chat, no need for an issue" | Chat compacts and vanishes. Search `gh issue list` and file non-duplicate follow-up issues before merge; re-verify open issues in Phase 4. |

## Áp dụng cho Hana Coffee

Khi mục này khác với phần chung ở trên, làm theo mục này.

| Phần chung | Trong repo này |
|---|---|
| `STATUS.md` | `docs/PROJECT_STATE.md` (không tạo file thứ hai) |
| `./ops/verify.sh` | `npm run validate` (từ M0 gộp thêm lint, typecheck, test, bundle) |
| `docs/superpowers/specs/` | Giữ nguyên |
| Skill `brainstorming`, `writing-plans`, ... | Dùng nếu đã cài; nếu chưa, tự làm đúng bước tương ứng |

### Luồng GitHub cho mọi thay đổi
1. **Issue:** tìm trùng trước, rồi tạo issue có tiêu chí nghiệm thu.
2. **Nhánh:** từ `main` mới nhất (`feat/…`, `fix/…`, `docs/…`, `ci/…`). Không push thẳng `main`.
3. **PR:** điền đủ template, ghi `Closes #N` hoặc `Refs #N`.
4. **Review:** một subagent mới (không kế thừa ngữ cảnh người viết) đọc diff, spec liên quan và issue. Ghi kết quả thành comment trong PR.
5. **Sửa:** hết Critical/Major. Minor chưa sửa thì mở issue mới.
6. **Merge:** tự squash merge khi CI của commit cuối xanh, **đúng head SHA đó** đã được review sạch và mọi review thread đã xử lý (`gh api repos/{owner}/{repo}/pulls/{n}/ccr/review_threads`). Push thêm commit thì review lại. Merge bằng `gh api -X PUT repos/{owner}/{repo}/pulls/{n}/merge -f merge_method=squash -f sha=<head>`, rồi xóa nhánh.
7. **Đóng:** kiểm lại issue đã đóng, cập nhật `PROJECT_STATE.md`, `LESSONS.md` nếu có sự cố.

`gh issue list` và `gh pr create` có thể bị chặn GraphQL trong phiên cloud; khi đó dùng `gh api repos/{owner}/{repo}/...`.

### Phải hỏi chủ dự án trước khi merge hoặc chạy
- Dịch vụ tính phí hoặc cần thẻ (`BR-21`).
- Deploy production, đổi đường dẫn QR `/t/<code>` (`BR-22`).
- Xóa dữ liệu, migration không tương thích ngược, đổi cài đặt repo.
- Chốt quyết định mở `OD-*`.
- Sửa rào chắn: `.github/workflows/`, `scripts/validate-*`, `.gitleaks*`, `package.json` (lệnh `validate*`), `.agents/rules/`, skill này, `AGENTS.md`, `CLAUDE.md` theo hướng nới lỏng hoặc bỏ kiểm tra.
- Chuyển tài liệu từ `DRAFT` sang `APPROVED`.

Không cần hỏi (chủ dự án chốt 2026-12-23): merge PR đã đạt luồng trên, kể cả PR thêm ADR, và thêm kiểm tra chặt hơn vào rào chắn.

Giới hạn 30 dòng và luật "xóa lời dặn" ở phần chung không áp dụng cho các bất biến ở `AGENTS.md` mục 2: không được cắt.

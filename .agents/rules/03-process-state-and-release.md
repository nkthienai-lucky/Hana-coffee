# Process, State & Release Rules

Reference: `SPEC-FLOW-01`, `SPEC-OPS-01`, `STATE-01`.

## 1. State Sync
Update `docs/PROJECT_STATE.md` in the same PR when a milestone, `FR` status, document status or open decision changes. Allowed values are listed in that file.

## 2. Docs Sync
- A change to `FR`, `UC`, `BR`, an error code, the API or the schema updates its spec in the same PR.
- Every new `BR` needs a `TC`. `npm run validate:docs` enforces this.
- Check provider limits and prices against official pages before relying on them, and record the date in `docs/research/`.

## 3. Release
- Trunk-based: short branches, Conventional Commits, squash merge into a green `main`.
- Apply D1 migrations before deploying code that needs them. Rolling back code must never require a down migration.
- Avoid deploying during opening hours; the PWA must not reload while a cart or an unsaved form is open.

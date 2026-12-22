# Hana Coffee — Repository Rules & Agent Orientation

This repository builds **Hana Coffee**, a zero-running-cost ordering app for a single drinks shop: customers scan a table QR and order from the browser, the counter receives orders in real time, the owner manages menu, tables, payments and reports. Stack: Cloudflare Workers + D1 + one Durable Object + React PWA.

## 1. Mandatory Orientation (Read First)
1. Read `docs/PROJECT_STATE.md` (`STATE-01`): active milestone, `FR` status, open decisions.
2. Follow `docs/specs/end-to-end-playbook.md` (`SPEC-FLOW-01`).
3. Read the matching file in `.agents/rules/` before changing code.
4. Look up exact rules in the authoritative doc, never from memory:
   - Glossary & traceability: `docs/00-glossary-and-conventions.md` (`DOC-00`)
   - Business rules & use cases: `docs/specs/functional-spec.md` (`SPEC-FUNC-01`)
   - API, realtime, webhooks, VietQR: `docs/specs/interface-and-protocol-spec.md` (`SPEC-API-01`)
   - Schema: `docs/specs/schema-v1.sql`, explained in `docs/05-data-models.md` (`DOC-05`)
   - Error codes: `docs/specs/error-codes-and-logging-spec.md` (`SPEC-ERR-01`)
   - UI tokens & states: `docs/specs/ui-ux-spec.md` (`SPEC-UX-01`)
   - Test cases & gates: `docs/specs/qa-and-test-spec.md` (`SPEC-QA-01`)
   - CI/CD, backup, rollback: `docs/specs/sdlc-and-cicd-spec.md` (`SPEC-OPS-01`)

5. Work through the delivery skill `.claude/skills/project-delivery-workflow/SKILL.md`: issue, branch, PR, independent review, squash merge. Never push to `main`. Record incidents in `LESSONS.md`.

## 2. Non-Negotiable Invariants
1. **Zero cost (`BR-21`, `ADR-001`)**: no service that charges or needs a payment card without a new ADR. Never enable Workers Paid.
2. **Server owns money (`BR-01`, `BR-02`, `BR-03`)**: clients send IDs and quantities only. Prices are integer VND, computed on the server and snapshotted into the order.
3. **Safe writes (`BR-06`, `BR-07`, `BR-15`)**: order creation needs an idempotency key; every status change is a conditional `UPDATE` on the previous status; multi-table writes go through one D1 `batch()`.
4. **D1 is the source of truth (`BR-17`, `ADR-002`)**: the Durable Object only broadcasts. If it is down, clients poll and nothing is lost. Always use the WebSocket Hibernation API.
5. **Payments (`BR-08`, `BR-10`, `BR-11`, `ADR-003`)**: order status and payment status are independent. A customer screenshot is never proof. Verify webhook signatures on the raw body, dedupe in the database, and send any amount mismatch to `REVIEW`.
6. **Privacy (`BR-16`, `BR-25`)**: no real names, phone numbers or accounts for customers. A guest device reads only its own orders.
7. **Permanent QR URL (`BR-22`)**: `/t/<code>` is printed on tables. Never change this path.

## 3. Definition of Done
- `npm run validate` passes, plus lint, typecheck, tests and the bundle gate once M0 lands.
- Behaviour, API, schema or error-code changes update the matching spec and `CHANGELOG.md`.
- `docs/PROJECT_STATE.md` reflects any change of milestone, `FR` status or open decision.

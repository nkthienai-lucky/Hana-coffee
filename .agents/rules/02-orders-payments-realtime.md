# Orders, Payments & Realtime Rules

Reference: `SPEC-FUNC-01`, `SPEC-API-01`, `ADR-002`, `ADR-003`, `ADR-004`.

## 1. Orders
- Creation sequence: validate → load prices from D1 → compute total → take the next counter → insert everything in one `batch()` → broadcast.
- A repeated `Idempotency-Key` returns the original order with `200`, never a second order.
- Status change: `UPDATE … WHERE id = ? AND status = ?`. Zero changed rows means `HC-ORD-305`; reload, do not retry blindly.
- Append to `order_events` in the same `batch()` as the change it describes.

## 2. Payments
- Read the raw body first, verify the signature in constant time, then parse.
- Insert into `webhook_events` with `INSERT OR IGNORE`. No inserted row means a duplicate: answer success and stop.
- Mark `PAID` only when the pay code matches a `WAITING` payment and the amount is equal. Anything else is `REVIEW` for a human.
- SePay requires the response body to be exactly `{"success": true}`.
- Provider code stays behind the `PaymentProvider` interface; domain code never mentions payOS or SePay.

## 3. Realtime
- Use `ctx.acceptWebSocket()` and `setWebSocketAutoResponse()` for ping. Never call `ws.accept()`: it blocks hibernation and consumes the daily duration quota.
- Messages are hints (`type`, `orderId`, `version`). Clients refetch from the API, so a lost message is harmless.
- Broadcast after the D1 commit. A failed broadcast is logged and never fails the request.

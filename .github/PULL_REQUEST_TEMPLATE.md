## Tóm tắt
<!-- Thay đổi gì, vì sao -->

## Truy vết
- **Issue**: <!-- Closes #N hoặc Refs #N -->
- **FR / UC / BR**: <!-- mã liên quan -->
- **Cột mốc**: <!-- M0 / M1 / M2 / M3 -->
- **Spec/ADR đã cập nhật**: <!-- đường dẫn, hoặc "Không đổi hành vi" -->

## Kiểm tra bắt buộc
- [ ] `npm run validate` xanh, cùng lint, typecheck và test (từ M0).
- [ ] Không có secret, số tài khoản thật hay dữ liệu bán hàng trong diff và log.
- [ ] Không thêm dịch vụ tính phí hoặc cần thẻ (nếu có: kèm ADR mới).
- [ ] Đã cập nhật `docs/PROJECT_STATE.md` và `CHANGELOG.md` nếu cần.

## Nếu đụng tới tiền, trạng thái đơn hoặc webhook
- [ ] Có test cho gửi lặp, bấm đồng thời và số tiền lệch.
- [ ] Mọi thao tác ghi vào `order_events` hoặc `audit_log` (`BR-19`).

## Nếu đụng tới giao diện khách hoặc quầy
- [ ] Đã thử trên một máy Android và một iPhone thật, quét từ mã QR in giấy.

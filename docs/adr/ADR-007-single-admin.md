# ADR-007: Một admin và một máy quầy không đăng nhập

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Doc ID** | `ADR-007` |
| **Phiên bản** | `v1.0` |
| **Trạng thái** | `DRAFT` |
| **Cập nhật lần cuối** | `2026-12-22` |
| **Tài liệu liên quan** | [functional-spec.md](../specs/functional-spec.md) · [ADR-005](ADR-005-staff-auth.md) |

## 1. Bối cảnh
Quán chỉ có một người quản lý; nhân viên dùng chung một máy tính bảng. Chủ dự án chọn không đăng nhập theo từng nhân viên.

## 2. Quyết định
- Admin đăng nhập Google (danh sách `OWNER_EMAILS`) trên điện thoại của mình và tạo mã kích hoạt dùng một lần cho máy quầy. Không đăng nhập Google và không thêm tài khoản admin vào máy tính bảng.
- Yêu cầu từ máy quầy không nhận quyền từ phiên Google.
- Máy quầy giữ token 256 bit, DB chỉ lưu SHA-256. Bán hàng không cần đăng nhập.
- Việc nhạy cảm cần mã admin 6 số, lưu HMAC với `PIN_PEPPER`, khóa sau 5 lần sai, quyền hết sau 5 phút.

## 3. Hệ quả
- Nhật ký ghi máy nào, không biết nhân viên nào thao tác.
- Người cầm máy quầy bán, xác nhận tiền và hủy đơn chưa pha được; đối soát bằng chốt ca và báo cáo ngày.
- Mất máy: admin thu hồi từ điện thoại.

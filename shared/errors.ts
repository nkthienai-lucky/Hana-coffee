// Danh mục theo SPEC-ERR-01. Chỉ khai báo mã đã dùng trong code.
export const ERRORS = {
  'HC-AUTH-101': { status: 401, message: 'Phiên đã hết, vui lòng đăng nhập lại.' },
  'HC-AUTH-102': { status: 401, message: 'Mã chưa đúng.' },
  'HC-AUTH-103': { status: 423, message: 'Tạm khóa 15 phút. Admin mở khóa bằng Google.' },
  'HC-AUTH-104': { status: 403, message: 'Thao tác này cần mã admin.' },
  'HC-AUTH-105': {
    status: 401,
    message: 'Máy này không còn quyền. Kích hoạt lại bằng mã mới của admin.',
  },
  'HC-AUTH-106': { status: 410, message: 'Mã không dùng được, tạo mã mới.' },
  'HC-AUTH-107': { status: 401, message: 'Quét lại mã QR trên bàn.' },
  'HC-AUTH-108': { status: 409, message: 'Chưa đặt mã admin. Chủ quán đặt ở trang /chu.' },
  'HC-TBL-201': { status: 410, message: 'Mã bàn không còn dùng, nhờ nhân viên hỗ trợ.' },
  'HC-TBL-202': { status: 409, message: 'Bàn còn đơn chưa xong hoặc chưa thanh toán.' },
  'HC-TBL-203': { status: 409, message: 'Chưa chuyển được bàn.' },
  'HC-PAY-401': { status: 409, message: 'Đơn này đã có khoản thanh toán.' },
  'HC-PAY-402': { status: 409, message: 'Chưa cài tài khoản nhận tiền.' },
  'HC-PAY-405': {
    status: 409,
    message: 'Khoản thu này đã bị hủy hoặc đã xử lý, chưa ghi nhận thêm. Kiểm tra lại phiếu.',
  },
  'HC-SHF-701': { status: 409, message: 'Đang có ca mở.' },
  'HC-SHF-702': { status: 409, message: 'Chưa mở ca.' },
  'HC-ORD-301': { status: 409, message: 'Quán đang tạm ngừng nhận đơn.' },
  'HC-ORD-302': { status: 400, message: 'Đơn chưa hợp lệ, kiểm tra lại lựa chọn.' },
  'HC-ORD-303': { status: 409, message: 'Có món vừa hết. Chọn món khác nhé.' },
  'HC-ORD-304': { status: 409, message: 'Giá vừa cập nhật.' },
  'HC-ORD-305': { status: 409, message: 'Đơn vừa được cập nhật ở máy khác.' },
  'HC-ORD-306': { status: 429, message: 'Bàn đang có nhiều đơn chờ, đợi quán nhận nhé.' },
  'HC-ORD-307': { status: 404, message: 'Không tìm thấy đơn.' },
  'HC-ORD-308': { status: 409, message: 'Đơn chưa gửi được, hãy thử lại từ giỏ hàng.' },
  'HC-ORD-309': { status: 409, message: 'Không giảm được đơn này.' },
  'HC-PRM-601': { status: 409, message: 'Mã giảm giá không dùng được.' },
  'HC-SYS-901': { status: 500, message: 'Có lỗi, vui lòng thử lại.' },
  'HC-SYS-903': { status: 400, message: 'Yêu cầu chưa hợp lệ.' },
  'HC-SYS-904': { status: 403, message: 'Yêu cầu bị từ chối.' },
  'HC-SYS-906': { status: 409, message: 'Chưa cài bot Zalo.' },
  'HC-SYS-905': { status: 404, message: 'Không tìm thấy.' },
} as const;

export type ErrorCode = keyof typeof ERRORS;
export type ErrorDetails = Record<string, string | number | boolean | string[]>;

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: (typeof ERRORS)[ErrorCode]['status'];
  readonly details: ErrorDetails | undefined;

  constructor(code: ErrorCode, details?: ErrorDetails) {
    super(ERRORS[code].message);
    this.code = code;
    this.status = ERRORS[code].status;
    this.details = details;
  }
}

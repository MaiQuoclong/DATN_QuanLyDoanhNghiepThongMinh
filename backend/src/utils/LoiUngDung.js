// Lỗi nghiệp vụ có mã HTTP, được middleware xuLyLoi chuyển thành JSON chuẩn
// Ví dụ: throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
// maLoi (tùy chọn, xem utils/maLoi.js): mã máy đọc để frontend không phải so khớp câu thông báo
class LoiUngDung extends Error {
  constructor(code, message, maLoi = null) {
    super(message);
    this.name = 'LoiUngDung';
    this.code = code;
    this.maLoi = maLoi;
  }
}

module.exports = LoiUngDung;

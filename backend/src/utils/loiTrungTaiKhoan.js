const LoiUngDung = require('./LoiUngDung');

// Hai người tạo/sửa tài khoản cùng lúc: bên sau qua được bước kiểm tra trùng nhưng bị khóa UNIQUE của nguoidung chặn.
// Dùng dạng .catch(doiLoiTrungTaiKhoan) để vẫn báo rõ trường nào trùng thay vì "Dữ liệu bị trùng" chung chung.
function doiLoiTrungTaiKhoan(loi) {
  if (loi.code !== 'ER_DUP_ENTRY') throw loi;
  throw new LoiUngDung(409, /for key '[^']*tenDangNhap'/.test(loi.sqlMessage) ? 'Tên đăng nhập đã tồn tại' : 'Email đã được sử dụng');
}

module.exports = doiLoiTrungTaiKhoan;

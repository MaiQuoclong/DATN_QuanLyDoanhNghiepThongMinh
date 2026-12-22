const LoiUngDung = require('../utils/LoiUngDung');
const { MA_LOI } = require('../utils/maLoi');

// Đa vai trò: quyền = hợp quyền các vai trò (docs/phan-quyen.md quy tắc 3).
// Dùng sau xacThucJwt: router.get('/nhanVien', xacThucJwt, phanQuyen(['HR', 'giamDoc', 'quanLy']), ...)
// Phạm vi dữ liệu (Mình / Phòng mình) kiểm tra tiếp ở service.
function phanQuyen(vaiTroChoPhep) {
  const kiemTra = (req, res, next) => {
    const vaiTro = req.nguoiDung?.vaiTro ?? [];
    if (!vaiTro.some((vt) => vaiTroChoPhep.includes(vt))) {
      // maLoi SAI_VAI_TRO: phân biệt 403 do sai vai trò với 403 do vượt phạm vi dữ liệu ở service
      throw new LoiUngDung(403, 'Bạn không có quyền thực hiện thao tác này', MA_LOI.SAI_VAI_TRO);
    }
    next();
  };
  // Metadata chỉ đọc cho test quét route (backend/tests/maTranQuyen.test.js) đối chiếu ma trận quyền
  kiemTra.vaiTroChoPhep = Object.freeze([...vaiTroChoPhep]);
  return kiemTra;
}

module.exports = phanQuyen;

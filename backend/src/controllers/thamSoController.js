const { thanhCong } = require('../utils/phanHoi');
const { THAM_SO_CHAM_CONG, THAM_SO_NGHI_PHEP, THAM_SO_LUONG, THAM_SO_KPI } = require('../config/thamSoNghiepVu');
const { NHAN_HANH_DONG } = require('../config/nhanHanhDong');
const { layThamSoThue } = require('../utils/tinhLuong');

// Tham số nghiệp vụ cho giao diện (rà soát C6, D1-D4): frontend không viết cứng nhãn hành động, tỷ lệ bảo hiểm,
// ngưỡng xếp loại KPI, mã loại phép theo sự kiện, giờ ca. Chỉ trả phần cần hiển thị, không lộ dữ liệu nhân sự.
function layThamSo(req, res) {
  return thanhCong(
    res,
    {
      nhanHanhDong: NHAN_HANH_DONG,
      chamCong: {
        gioVaoCa: THAM_SO_CHAM_CONG.gioVaoCa,
        gioRaCa: THAM_SO_CHAM_CONG.gioRaCa,
        batDauNghiTrua: THAM_SO_CHAM_CONG.batDauNghiTrua,
        ketThucNghiTrua: THAM_SO_CHAM_CONG.ketThucNghiTrua,
      },
      luong: {
        tyLeBaoHiem: THAM_SO_LUONG.tyLeBaoHiem,
        mucTranDongBaoHiem: THAM_SO_LUONG.mucTranDongBaoHiem,
        giamTruBanThan: layThamSoThue().giamTruBanThan, // quy định đang áp dụng; phiếu lương trả giảm trừ theo tháng của phiếu
        heSoLamThem: THAM_SO_LUONG.heSoLamThem,
        heSoLamThemCuoiTuan: THAM_SO_LUONG.heSoLamThemCuoiTuan,
        heSoLamThemNgayLe: THAM_SO_LUONG.heSoLamThemNgayLe,
      },
      kpi: { diemToiDa: THAM_SO_KPI.diemToiDa, nguongXepLoai: THAM_SO_KPI.nguongXepLoai },
      nghiPhep: {
        cacMaLoaiTheoSuKien: THAM_SO_NGHI_PHEP.cacMaLoaiTheoSuKien,
        cacMaLoaiOmDau: THAM_SO_NGHI_PHEP.cacMaLoaiOmDau,
      },
    },
    'Lấy tham số nghiệp vụ thành công',
  );
}

module.exports = { layThamSo };

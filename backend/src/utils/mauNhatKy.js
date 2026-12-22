// Mẫu chuỗi nhatkyhethong dùng chung giữa nơi GHI và nơi ĐỌC (rà soát C4, C5).
// Schema không có cột chốt công / mốc tính bảng / liên kết nhật ký - hợp đồng, nên một số nghiệp vụ suy ra
// từ chiTiet của nhật ký. Mọi nơi ghi và truy vấn phải dùng các hàm dưới đây để đổi câu chữ không làm hỏng việc suy ra.

const HANH_DONG_HOP_DONG = Object.freeze({
  TAO_MOI: 'THEM_HOP_DONG',
  GIA_HAN: 'GIA_HAN_HOP_DONG',
  DIEU_CHINH: 'DIEU_CHINH_HOP_DONG',
  CHAM_DUT: 'CHAM_DUT_HOP_DONG',
});

const HANH_DONG_BANG_LUONG = Object.freeze({
  LAP: 'LAP_BANG_LUONG',
  TINH_LAI: 'TINH_LAI_BANG_LUONG',
  SUA_PHIEU: 'SUA_PHIEU_LUONG',
  GUI_DUYET: 'GUI_DUYET_BANG_LUONG',
});
const HANH_DONG_TINH_BANG_LUONG = Object.freeze([HANH_DONG_BANG_LUONG.LAP, HANH_DONG_BANG_LUONG.TINH_LAI]);
const HANH_DONG_LAP_BANG_LUONG = Object.freeze(Object.values(HANH_DONG_BANG_LUONG));
const HANH_DONG_CHOT_CONG = Object.freeze({ CHOT: 'CHOT_CONG_THANG', MO_CHOT: 'MO_CHOT_CONG_THANG' });
const HANH_DONG_DOI_TRANG_THAI_LAM_VIEC = 'DOI_TRANG_THAI_LAM_VIEC';

// Hợp đồng: "<maHopDong> (<maNhanVien>): <noiDung>"
function chiTietHopDong(maHopDong, maNhanVien, noiDung) {
  return `${maHopDong} (${maNhanVien}): ${noiDung}`;
}
// Đuôi LIKE ghép sau maHopDong trong SQL: CONCAT(hd.maHopDong, ?)
const DUOI_TIM_HOP_DONG = ' (%';

// Bảng lương: lập / tính lại "<maBangLuong>: <noiDung>"; sửa phiếu "<maBangLuong> <maNhanVien>: <noiDung>"
function chiTietTinhBangLuong(maBangLuong, noiDung) {
  return `${maBangLuong}: ${noiDung}`;
}
function chiTietSuaPhieuLuong(maBangLuong, maNhanVien, noiDung) {
  return `${maBangLuong} ${maNhanVien}: ${noiDung}`;
}
// Gửi duyệt: chiTiet chỉ là mã bảng
const chiTietGuiDuyetBangLuong = (maBangLuong) => maBangLuong;
const mauTimBangLuong = (maBangLuong) => `${maBangLuong}%`;
const mauTimLanTinhBang = (maBangLuong) => `${maBangLuong}:%`;

// Chốt công: chiTiet bắt đầu bằng 'YYYY-MM' (7 ký tự), mở chốt có thể kèm " - <lý do>"
const DO_DAI_MA_THANG = 7;
function chiTietChotCong(thang, lyDo) {
  return lyDo ? `${thang} - ${lyDo}` : thang;
}

// Duyệt / từ chối OT: "BanGhi #<id> (<maNhanVien>, <ngay>, <gio>h)<ghiChu>[. <lyDo>]"; từ chối không có ghiChu
// nên lý do đọc lại được để báo cho nhân viên (schema không có cột lý do từ chối OT).
const HANH_DONG_TU_CHOI_OT = 'TU_CHOI_OT';
function chiTietDuyetOt(id, maNhanVien, ngay, soGio, ghiChu, lyDo) {
  return `BanGhi #${id} (${maNhanVien}, ${ngay}, ${soGio}h)${ghiChu}${lyDo ? `. ${lyDo}` : ''}`;
}
function docLyDoTuChoiOt(chiTiet) {
  const khop = /^BanGhi #(\d+) \([^)]*\)\. ([\s\S]+)$/.exec(chiTiet ?? '');
  return khop ? { id: Number(khop[1]), lyDo: khop[2] } : null;
}

// C3.4: Đổi trạng thái làm việc: "<maNhanVien>: <tu> -> <sang>[<ghiChu>]"
const mauTimDoiTrangThai = (maNhanVien) => `${maNhanVien}: `;
function tienToDoiTrangThai(maNhanVien, tu, sang) {
  return `${mauTimDoiTrangThai(maNhanVien)}${tu} -> ${sang}`;
}
function chiTietDoiTrangThaiLamViec(maNhanVien, tu, sang, ghiChu = '') {
  return `${tienToDoiTrangThai(maNhanVien, tu, sang)}${ghiChu}`;
}

module.exports = {
  HANH_DONG_HOP_DONG,
  HANH_DONG_BANG_LUONG,
  HANH_DONG_TINH_BANG_LUONG,
  HANH_DONG_LAP_BANG_LUONG,
  HANH_DONG_CHOT_CONG,
  HANH_DONG_DOI_TRANG_THAI_LAM_VIEC,
  HANH_DONG_TU_CHOI_OT,
  chiTietDuyetOt,
  docLyDoTuChoiOt,
  DUOI_TIM_HOP_DONG,
  DO_DAI_MA_THANG,
  chiTietHopDong,
  chiTietTinhBangLuong,
  chiTietSuaPhieuLuong,
  chiTietGuiDuyetBangLuong,
  chiTietChotCong,
  mauTimDoiTrangThai,
  tienToDoiTrangThai,
  chiTietDoiTrangThaiLamViec,
  mauTimBangLuong,
  mauTimLanTinhBang,
};

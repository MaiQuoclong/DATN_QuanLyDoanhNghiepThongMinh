const { THAM_SO_LUONG, THAM_SO_KPI } = require('../config/thamSoNghiepVu');
const { layNgayLamViec } = require('./tinhNgayNghi');
const { laCuoiTuan, laNgayLeBaoGomCuoiTuan } = require('./ngayLe');

// Date -> 'YYYY-MM-DD' theo giờ địa phương: toISOString() đổi sang UTC nên ở múi giờ +7 lùi một ngày khi tắt dateStrings
function chuoiNgayDiaPhuong(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Hệ số làm thêm theo loại ngày của bản ghi chấm công (Điều 98: lễ kể cả rơi cuối tuần vẫn tính 300%)
function heSoLamThemCuaNgay(ngay) {
  if (laNgayLeBaoGomCuoiTuan(ngay)) return THAM_SO_LUONG.heSoLamThemNgayLe;
  if (laCuoiTuan(ngay)) return THAM_SO_LUONG.heSoLamThemCuoiTuan;
  return THAM_SO_LUONG.heSoLamThem;
}

// Giờ làm thêm quy đổi = Σ giờ OT × hệ số của ngày; banGhi: [{ ngayChamCong, soGioLamThemOT }]
function tinhGioLamThemQuyDoi(banGhi) {
  return banGhi.reduce((tong, b) => tong + Number(b.soGioLamThemOT) * heSoLamThemCuaNgay(b.ngayChamCong), 0);
}
const { khoangNgayCuaThang } = require('./ngayThang');

const lamTronDong = (so) => Math.round(so);

// Số ngày công chuẩn của tháng = số ngày thứ 2 - thứ 6 trừ ngày lễ (cùng quy ước module chấm công)
function demNgayCongChuan(thang) {
  const { tuNgay, denNgay } = khoangNgayCuaThang(thang);
  return layNgayLamViec(tuNgay, denNgay).length;
}

// Quy đổi giờ làm thực tế của 1 ngày chấm công sang số công (0 / 0.5 / 1)
function quyDoiGioSangCong(soGio) {
  if (soGio === undefined || soGio === null) return 1;
  const g = Number(soGio);
  if (g >= THAM_SO_LUONG.nguongGioMotCong) return 1;
  if (g >= THAM_SO_LUONG.nguongGioNuaCong) return 0.5;
  return 0;
}

// Ngày công thực tế: duyệt từng ngày làm việc trong tháng
//  - có đơn nghỉ cả ngày DA_DUYET: loại có lương tính 1 công, không lương 0
//  - có đơn nghỉ nửa ngày: mỗi đơn 0.5 (có lương mới tính) + buổi còn lại theo giờ làm thực tế (tối đa 1 công/ngày)
//  - còn lại: có bản ghi chấm công tính theo số giờ làm thực tế (<2h: 0, 2h-<6h: 0.5, >=6h: 1)
// cacNgayChamCong: Set 'YYYY-MM-DD' hoặc Map<'YYYY-MM-DD', soGioLamThucTe>
function tinhNgayCong(thang, cacNgayChamCong, cacDonNghi) {
  const { tuNgay, denNgay } = khoangNgayCuaThang(thang);
  const ngayChuan = layNgayLamViec(tuNgay, denNgay);
  const laMap = cacNgayChamCong instanceof Map;
  let cong = 0;
  for (const ngay of ngayChuan) {
    const cacDon = cacDonNghi.filter((d) => d.ngayBatDau <= ngay && ngay <= d.ngayKetThuc);
    const coChamCong = cacNgayChamCong.has(ngay);
    const congChamCong = coChamCong ? quyDoiGioSangCong(laMap ? cacNgayChamCong.get(ngay) : undefined) : 0;
    const caNgay = cacDon.find((d) => Number(d.soNgayNghi) >= 1);
    if (caNgay) cong += caNgay.coLuong ? 1 : 0;
    else {
      // 0, 1 hoặc 2 đơn nửa ngày: mỗi đơn có lương 0.5; buổi còn lại (nếu còn) lấy tối đa buoiConLai
      const nuaNgayCoLuong = cacDon.filter((d) => d.coLuong).length * 0.5;
      const buoiConLai = Math.max(0, 1 - cacDon.length * 0.5);
      cong += nuaNgayCoLuong + (cacDon.length === 0 ? congChamCong : Math.min(buoiConLai, congChamCong));
    }
  }
  return Math.min(cong, ngayChuan.length);
}

// Số ngày không có công (nghỉ không lương, chưa vào làm, nghỉ việc) >= 14 thì không đóng bảo hiểm tháng đó.
// Luật BHXH: hợp đồng thử việc (THU_VIEC) không thuộc diện đóng BHXH bắt buộc.
function tinhBaoHiem(luongCoBan, soNgayCong, ngayCongChuan, loaiHopDong = null) {
  if (loaiHopDong === 'THU_VIEC') return 0;
  if (ngayCongChuan - soNgayCong >= THAM_SO_LUONG.soNgayNghiKhongDongBaoHiem) return 0;
  const { bhxh, bhyt, bhtn } = THAM_SO_LUONG.tyLeBaoHiem;
  const mucDong = Math.min(luongCoBan, THAM_SO_LUONG.mucTranDongBaoHiem);
  return lamTronDong(mucDong * (bhxh + bhyt + bhtn));
}

// Tham số thuế TNCN (giảm trừ bản thân + biểu thuế) áp cho tháng lương 'YYYY-MM'.
// Không truyền tháng: dùng quy định mới nhất (đang áp dụng).
function layThamSoThue(thangTinhThue) {
  const dsKy = THAM_SO_LUONG.thueTNCNTheoKy;
  if (!thangTinhThue) return dsKy[0][1];
  const thang = String(thangTinhThue).slice(0, 7);
  const ky = dsKy.find(([batDau]) => batDau <= thang) ?? dsKy[dsKy.length - 1];
  return ky[1];
}

// Thuế TNCN lũy tiến từng phần trên thu nhập tính thuế (đã trừ bảo hiểm và giảm trừ bản thân)
function tinhThueTNCN(thuNhapTinhThue, thangTinhThue = null) {
  if (thuNhapTinhThue <= 0) return 0;
  let thue = 0;
  let mucDuoi = 0;
  for (const [mucTren, thueSuat] of layThamSoThue(thangTinhThue).bieuThue) {
    if (thuNhapTinhThue <= mucDuoi) break;
    thue += (Math.min(thuNhapTinhThue, mucTren) - mucDuoi) * thueSuat;
    mucDuoi = mucTren;
  }
  return lamTronDong(thue);
}

// Phiếu lương lưu các khoản thành phần; các số dẫn xuất (lương theo công, tổng thu nhập, thực lĩnh)
// luôn tính lại từ đây để mọi màn hình/Excel thống nhất.
// thuongKPI: khoản thưởng/phạt trong tháng (thưởng KPI + khen thưởng − kỷ luật), có thể âm.
function tinhChiTietPhieu(phieu, ngayCongChuan) {
  const luongCoBan = Number(phieu.luongCoBan);
  const soNgayCong = Number(phieu.soNgayCongThucTe);
  const luongTheoCong = ngayCongChuan ? lamTronDong((luongCoBan * soNgayCong) / ngayCongChuan) : 0;
  const luongLamThemOT = Number(phieu.luongLamThemOT);
  const thuongKPI = Number(phieu.thuongKPI);
  const tongPhuCap = Number(phieu.tongPhuCap);
  const khauTruBaoHiem = Number(phieu.khauTruBaoHiem);
  const khauTruThueTNCN = Number(phieu.khauTruThueTNCN);
  const tongThuNhap = luongTheoCong + luongLamThemOT + thuongKPI + tongPhuCap;
  return {
    ngayCongChuan,
    luongTheoCong,
    tongThuNhap,
    thucLinh: tongThuNhap - khauTruBaoHiem - khauTruThueTNCN,
  };
}

// Tính tổng tiền OT và phần OT miễn thuế TNCN theo đúng mức lương của hợp đồng có hiệu lực tại từng ngày OT (Điều 98 BLLĐ 2019).
// Nếu tháng có >= 2 hợp đồng (VD: thử việc -> chính thức giữa tháng), ngày OT thuộc giai đoạn nào tính theo lương HĐ giai đoạn đó.
function tinhOtTheoHopDong(banGhiChamCong, dsHopDong, luongMacDinh, ngayCongChuan) {
  if (!ngayCongChuan || !banGhiChamCong?.length) return { luongLamThemOT: 0, luongOtMienThue: 0 };
  // layChamCongTrongThang đã lọc gioVao IS NOT NULL nên không trả cột gioVao (undefined); chỉ loại khi gioVao === null
  const banGhiHopLe = banGhiChamCong.filter(
    (b) => b.gioVao !== null && b.trangThai !== 'CHO_DUYET_OT' && Number(b.soGioLamThemOT || 0) > 0,
  );
  if (!banGhiHopLe.length) return { luongLamThemOT: 0, luongOtMienThue: 0 };
  const hopDong = Array.isArray(dsHopDong) ? dsHopDong : [];
  let tongTienOt = 0;
  let tongTienOt100 = 0;
  for (const b of banGhiHopLe) {
    const gio = Number(b.soGioLamThemOT || 0);
    const ngay = b.ngayChamCong instanceof Date ? chuoiNgayDiaPhuong(b.ngayChamCong) : String(b.ngayChamCong).slice(0, 10);
    const hdNgay = hopDong.find((h) => h.ngayBatDau <= ngay && (!h.ngayKetThuc || ngay <= h.ngayKetThuc));
    const luongNgay = Number(hdNgay?.luongCoBan ?? luongMacDinh);
    const donGiaGio = luongNgay / ngayCongChuan / THAM_SO_LUONG.soGioCongMotNgay;
    tongTienOt += donGiaGio * gio * heSoLamThemCuaNgay(ngay);
    tongTienOt100 += donGiaGio * gio;
  }
  const luongLamThemOT = lamTronDong(tongTienOt);
  return {
    luongLamThemOT,
    luongOtMienThue: Math.max(0, luongLamThemOT - lamTronDong(tongTienOt100)),
  };
}

// C5.2: Tính phần tiền làm thêm giờ miễn thuế TNCN từ bản ghi chấm công thực tế (phân biệt OT 150% / 200% / 300%).
// Bỏ qua bản ghi thiếu giờ vào hoặc OT chưa duyệt (CHO_DUYET_OT); trả null nếu không khớp tiền OT trên phiếu (HR đã sửa tay)
// để tinhThueChoPhieu rơi về ước lượng 1/3 nhất quán. Hỗ trợ tách theo dsHopDong khi tháng có >= 2 hợp đồng.
function tinhLuongOtMienThue(luongCoBan, ngayCongChuan, banGhiChamCong, luongLamThemOT = null, dsHopDong = null) {
  if (!ngayCongChuan || !banGhiChamCong?.length) return null;
  const banGhiHopLe = banGhiChamCong.filter(
    (b) => b.gioVao !== null && b.trangThai !== 'CHO_DUYET_OT' && Number(b.soGioLamThemOT || 0) > 0,
  );
  if (!banGhiHopLe.length) return null;
  if (Array.isArray(dsHopDong) && dsHopDong.length >= 2) {
    const { luongLamThemOT: otTuChamCong, luongOtMienThue } = tinhOtTheoHopDong(banGhiHopLe, dsHopDong, luongCoBan, ngayCongChuan);
    if (luongLamThemOT !== null && luongLamThemOT !== undefined && Number(luongLamThemOT) !== otTuChamCong) {
      return null;
    }
    return luongOtMienThue;
  }
  const donGiaGio = Number(luongCoBan) / ngayCongChuan / THAM_SO_LUONG.soGioCongMotNgay;
  const tongGioLamThem = banGhiHopLe.reduce((s, b) => s + Number(b.soGioLamThemOT || 0), 0);
  const otTuChamCong = lamTronDong(tinhGioLamThemQuyDoi(banGhiHopLe) * donGiaGio);
  if (luongLamThemOT !== null && luongLamThemOT !== undefined && Number(luongLamThemOT) !== otTuChamCong) {
    return null;
  }
  return Math.max(0, otTuChamCong - lamTronDong(tongGioLamThem * donGiaGio));
}

// Thuế tính trên tổng thu nhập hiện tại của phiếu (TT 111/2013/TT-BTC: miễn phần chênh lệch tiền làm thêm giờ > 100%).
// C5.1: Khấu trừ kỷ luật trích từ lương sau thuế, không làm giảm thu nhập chịu thuế TNCN.
// Cột thuongKPI lưu số ròng (thưởng − phạt) nên truyền phatDaApDung (tiền phạt kỷ luật thực trừ, số dương) để
// thu nhập chịu thuế gồm đủ phần thưởng: thưởng chịu thuế = max(0, thuongKPI + phatDaApDung) (kịch bản SL-G-05).
// Khi không truyền luongOtMienThue (vd. HR nhập tay tiền OT), ước lượng theo hệ số OT ngày thường (150% -> miễn 1/3 tiền OT).
function tinhThueChoPhieu(phieu, ngayCongChuan, luongOtMienThue = null, phatDaApDung = 0) {
  const thuongChiuThue = Math.max(0, Number(phieu.thuongKPI ?? 0) + Math.max(0, Number(phatDaApDung) || 0));
  const { tongThuNhap } = tinhChiTietPhieu({ ...phieu, thuongKPI: thuongChiuThue, khauTruThueTNCN: 0 }, ngayCongChuan);
  const mienThueOt =
    luongOtMienThue !== null
      ? Number(luongOtMienThue || 0)
      : lamTronDong((Number(phieu.luongLamThemOT ?? 0) * (THAM_SO_LUONG.heSoLamThem - 1)) / THAM_SO_LUONG.heSoLamThem);
  // phieu.thangTinhThue ('YYYY-MM'): tháng của bảng lương, quyết định giảm trừ và biểu thuế áp dụng
  const { giamTruBanThan } = layThamSoThue(phieu.thangTinhThue);
  return tinhThueTNCN(tongThuNhap - mienThueOt - Number(phieu.khauTruBaoHiem) - giamTruBanThan, phieu.thangTinhThue);
}

// Phụ cấp theo hợp đồng chia theo ngày công thực tế
function tinhPhuCap(mucPhuCap, soNgayCong, ngayCongChuan) {
  return ngayCongChuan ? lamTronDong((mucPhuCap * soNgayCong) / ngayCongChuan) : 0;
}

// Đặt khoản thưởng/phạt (cột thuongKPI) cho phiếu rồi tính lại thuế. Dùng khi lập phiếu và khi cộng dồn vào phiếu nháp.
// Điều 102 & 127 BLLĐ 2019: khấu trừ kỷ luật/bồi thường tối đa 30% tiền lương thực trả sau BHXH & thuế TNCN;
// phần phạt vượt trần bị bỏ, ghi ở phatBiCat (số dương) để service ghi nhật ký/cảnh báo.
// phatKyLuat: tổng tiền phạt kỷ luật (số dương) đã nằm trong thuongPhat, để thưởng vẫn chịu thuế đủ (SL-G-05).
function apThuongPhat(phieu, thuongPhat, ngayCongChuan, luongOtMienThue = null, phatKyLuat = 0) {
  const thuongPhatLamTron = lamTronDong(thuongPhat);
  const phat = Math.max(0, lamTronDong(Number(phatKyLuat) || 0));
  let thuongKPI = thuongPhatLamTron;
  if (thuongPhatLamTron < 0) {
    const phieuKhongThuong = { ...phieu, thuongKPI: 0, khauTruThueTNCN: 0 };
    const thueTruocThuong = tinhThueChoPhieu(phieuKhongThuong, ngayCongChuan, luongOtMienThue);
    const thucTraTruocPhat = Math.max(
      0,
      tinhChiTietPhieu({ ...phieuKhongThuong, khauTruThueTNCN: thueTruocThuong }, ngayCongChuan).thucLinh,
    );
    const tranKhauTru = lamTronDong(thucTraTruocPhat * THAM_SO_LUONG.tyLeKhauTruKyLuatToiDa);
    thuongKPI = Math.max(thuongPhatLamTron, -tranKhauTru);
  }
  const ketQua = { ...phieu, thuongKPI, phatBiCat: thuongKPI - thuongPhatLamTron };
  // Phạt thực trừ = phạt − phần bị cắt do vượt trần 30%
  const phatDaApDung = Math.max(0, phat - ketQua.phatBiCat);
  ketQua.khauTruThueTNCN = tinhThueChoPhieu(ketQua, ngayCongChuan, luongOtMienThue, phatDaApDung);
  return ketQua;
}

// Sinh phiếu nháp từ hợp đồng + công + OT + thưởng/phạt.
// gioLamThemQuyDoi (đã nhân hệ số theo loại ngày, xem tinhGioLamThemQuyDoi); không truyền thì tongGioLamThem × 150%
function lapPhieu(
  {
    luongCoBan,
    luongDongBaoHiem = luongCoBan,
    mucPhuCap,
    loaiHopDong = null,
    soNgayCongThucTe,
    soNgayCongTinhBaoHiem = soNgayCongThucTe,
    tongGioLamThem = 0,
    gioLamThemQuyDoi,
    luongLamThemOT: otTinhSan = null,
    luongOtMienThue: otMienThueTinhSan = null,
    thuongPhat,
    phatKyLuat = 0,
    thangTinhThue = null,
  },
  ngayCongChuan,
) {
  const donGiaGio = ngayCongChuan ? luongCoBan / ngayCongChuan / THAM_SO_LUONG.soGioCongMotNgay : 0;
  const luongLamThemOT =
    otTinhSan !== null && otTinhSan !== undefined
      ? lamTronDong(otTinhSan)
      : lamTronDong((gioLamThemQuyDoi ?? tongGioLamThem * THAM_SO_LUONG.heSoLamThem) * donGiaGio);
  // Phần miễn thuế TNCN của OT = tổng tiền OT − tiền OT tính theo hệ số 100% (TT 111/2013/TT-BTC)
  const gioThucOt = tongGioLamThem > 0 ? tongGioLamThem : gioLamThemQuyDoi ? gioLamThemQuyDoi / THAM_SO_LUONG.heSoLamThem : 0;
  const luongOtMienThue =
    otMienThueTinhSan !== null && otMienThueTinhSan !== undefined
      ? Math.max(0, lamTronDong(otMienThueTinhSan))
      : Math.max(0, luongLamThemOT - lamTronDong(gioThucOt * donGiaGio));
  const phieu = {
    soNgayCongThucTe,
    luongCoBan,
    luongLamThemOT,
    thuongKPI: 0,
    tongPhuCap: tinhPhuCap(mucPhuCap, soNgayCongThucTe, ngayCongChuan),
    khauTruBaoHiem: tinhBaoHiem(luongDongBaoHiem, soNgayCongTinhBaoHiem, ngayCongChuan, loaiHopDong),
    thangTinhThue,
  };
  return apThuongPhat(phieu, thuongPhat, ngayCongChuan, luongOtMienThue, phatKyLuat);
}

// Số tháng dương lịch kỳ KPI trải qua (quý 01/01-31/03 -> 3).
// Nếu nhân viên vào làm giữa kỳ (ngayBatDau < ngayVaoLam <= ngayKetThuc), tính theo tỷ lệ tháng làm việc thực tế trong kỳ.
function demSoThangKy(ngayBatDau, ngayKetThuc, ngayVaoLam = null) {
  const vao = ngayVaoLam ? String(ngayVaoLam).slice(0, 10) : null;
  const ketThuc = String(ngayKetThuc).slice(0, 10);
  if (vao && vao > ketThuc) return 0;
  const batDau = vao && vao > String(ngayBatDau) && vao <= ketThuc ? vao : String(ngayBatDau);
  const [n1, t1] = batDau.split('-').map(Number);
  const [n2, t2] = String(ngayKetThuc).split('-').map(Number);
  return Math.max(1, (n2 - n1) * 12 + (t2 - t1) + 1);
}

// Thưởng KPI một phiếu đã nghiệm thu: K(xếp loại) × lương HĐ × tỷ lệ mục tiêu × số tháng kỳ, làm tròn đồng
function tinhThuongKpi(xepLoai, luongCoBan, soThangKy) {
  const heSo = THAM_SO_KPI.heSoThuong[xepLoai] ?? 0;
  return lamTronDong(heSo * Number(luongCoBan) * THAM_SO_KPI.tyLeThuongMucTieu * soThangKy);
}

module.exports = {
  demSoThangKy,
  tinhThuongKpi,
  demNgayCongChuan,
  tinhNgayCong,
  tinhBaoHiem,
  tinhPhuCap,
  tinhThueTNCN,
  layThamSoThue,
  tinhChiTietPhieu,
  tinhThueChoPhieu,
  tinhLuongOtMienThue,
  tinhOtTheoHopDong,
  lapPhieu,
  apThuongPhat,
  heSoLamThemCuaNgay,
  tinhGioLamThemQuyDoi,
};

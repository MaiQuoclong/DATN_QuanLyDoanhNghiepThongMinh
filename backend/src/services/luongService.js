const LoiUngDung = require('../utils/LoiUngDung');
const { MA_LOI } = require('../utils/maLoi');
const { chayTransaction, pool } = require('../config/ketNoiCsdl');
const luongRepository = require('../repositories/luongRepository');
const chamCongRepository = require('../repositories/chamCongRepository');
const nhatKyRepository = require('../repositories/nhatKyRepository');
const { khoangNgayCuaThang, thangHienTai } = require('../utils/ngayThang');
const { layNgayLamViec } = require('../utils/tinhNgayNghi');
const { taoNoiDungCsv } = require('../utils/xuatCsv');
const { THAM_SO_KPI, THAM_SO_LUONG } = require('../config/thamSoNghiepVu');
const { HANH_DONG_BANG_LUONG, chiTietTinhBangLuong, chiTietSuaPhieuLuong, chiTietGuiDuyetBangLuong } = require('../utils/mauNhatKy');
const {
  demNgayCongChuan,
  tinhNgayCong,
  tinhChiTietPhieu,
  tinhThueChoPhieu,
  layThamSoThue,
  tinhLuongOtMienThue,
  tinhOtTheoHopDong,
  lapPhieu,
  apThuongPhat,
  tinhPhuCap,
  tinhBaoHiem,
  demSoThangKy,
  tinhThuongKpi,
  tinhGioLamThemQuyDoi,
} = require('../utils/tinhLuong');

// Quyền theo docs/phan-quyen.md mục 7
const xemToanBo = (vaiTro) => vaiTro.includes('HR') || vaiTro.includes('giamDoc');
const maThang = (thang, nam) => `${nam}-${String(thang).padStart(2, '0')}`;
const SO_TIEN_TOI_DA = 9999999999999.99; // DECIMAL(15,2)

function canHoSo(nguoiDung) {
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Tài khoản chưa có hồ sơ nhân viên nên không thể thao tác bảng lương');
}

// thang ('YYYY-MM'): kèm giảm trừ bản thân áp cho tháng đó để phiếu hiển thị đúng quy định của kỳ tính thuế
function themChiTiet(phieu, ngayCongChuan, thang) {
  return { ...phieu, ...tinhChiTietPhieu(phieu, ngayCongChuan), giamTruBanThan: layThamSoThue(thang).giamTruBanThan };
}

// Tổng thưởng KPI theo nhân viên từ các phiếu KPI nghiệm thu trong tháng (lương HĐ lấy từ phiếu lương / hợp đồng).
// Tính theo số tháng làm việc thực tế trong kỳ (từ MAX(ngayBatDau, ngayVaoLam)); thử việc nhân hệ số heSoThuongThuViec.
function tongThuongKpiTheoNhanVien(cacPhieuKpi, luongCoBanTheoNhanVien) {
  const tong = new Map();
  for (const k of cacPhieuKpi) {
    const luongCoBan = luongCoBanTheoNhanVien.get(k.nhanVienId);
    if (luongCoBan === undefined) continue;
    const heSoTrangThai = k.trangThaiLamViec === 'THU_VIEC' ? THAM_SO_KPI.heSoThuongThuViec : 1;
    if (!heSoTrangThai) continue;
    const soThang = demSoThangKy(k.ngayBatDau, k.ngayKetThuc, k.ngayVaoLam);
    const tien = Math.round(tinhThuongKpi(k.xepLoaiChung, luongCoBan, soThang) * heSoTrangThai);
    tong.set(k.nhanVienId, (tong.get(k.nhanVienId) ?? 0) + tien);
  }
  return tong;
}

// Tách cột thuongKPI (schema chỉ có một cột) thành thưởng KPI + phần còn lại (khen thưởng − kỷ luật, điều chỉnh tay của HR).
// Tính lại khi đọc từ phiếu KPI nghiệm thu trong tháng của từng phiếu lương; một truy vấn cho mọi tháng (tránh N+1).
async function themTachThuong(cacPhieu) {
  if (!cacPhieu.length) return cacPhieu;
  const cacThang = cacPhieu.map((p) => maThang(p.thang, p.nam)).sort();
  const tuNgay = khoangNgayCuaThang(cacThang[0]).tuNgay;
  const denNgay = khoangNgayCuaThang(cacThang[cacThang.length - 1]).denNgay;
  const nhanVienIds = [...new Set(cacPhieu.map((p) => p.nhanVienId))];
  const [kpi, quyetDinh] = await Promise.all([
    luongRepository.layKpiNghiemThuTrongThang(tuNgay, denNgay, { nhanVienIds }),
    luongRepository.layQuyetDinhTheoNhanVienTrongThang(nhanVienIds, tuNgay, denNgay),
  ]);
  return cacPhieu.map((p) => {
    const thang = maThang(p.thang, p.nam);
    const kpiThang = kpi.filter((k) => k.nhanVienId === p.nhanVienId && String(k.ngayNghiemThu).slice(0, 7) === thang);
    const thuongKpi = tongThuongKpiTheoNhanVien(kpiThang, new Map([[p.nhanVienId, p.luongCoBan]])).get(p.nhanVienId) ?? 0;
    // Quyết định KT/KL ban hành trong tháng của phiếu: tổng có thể khác thuongPhatKhac khi HR chỉnh tay phiếu nháp
    const cacQuyetDinhKtkl = quyetDinh
      .filter((q) => q.nhanVienId === p.nhanVienId && String(q.ngayBanHanh).slice(0, 7) === thang)
      .map(({ soQuyetDinh, loaiQuyetDinh, tieuDe, soTien, ngayBanHanh }) => ({ soQuyetDinh, loaiQuyetDinh, tieuDe, soTien, ngayBanHanh }));
    return { ...p, thuongKpi, thuongPhatKhac: Number(p.thuongKPI) - thuongKpi, cacQuyetDinhKtkl };
  });
}

function themChiTietBang(bang) {
  return { ...bang, thangNam: maThang(bang.thang, bang.nam), ngayCongChuan: demNgayCongChuan(maThang(bang.thang, bang.nam)) };
}

// ===================== Sinh phiếu từ dữ liệu chấm công / nghỉ phép / hợp đồng =====================

// Tạo toàn bộ phiếu của bảng trong cùng transaction rồi cập nhật tổng chi phí lương (= tổng thu nhập trước khấu trừ)
// Nơi gọi phải khóa hợp đồng (khoaHopDongTheoThang) TRƯỚC mọi câu đọc thường của transaction: REPEATABLE READ chốt
// snapshot ở câu đọc thường đầu tiên, khóa sau đó vẫn đọc hợp đồng cũ.
async function sinhPhieu(bangId, thang, ketNoi) {
  const { tuNgay, denNgay } = khoangNgayCuaThang(thang);
  const ngayCongChuan = demNgayCongChuan(thang);
  const [cacNhanVien, tatCaHopDong, chamCong, donNghi, thuongPhat, phieuKpi, phatKyLuat] = await Promise.all([
    luongRepository.layNhanVienTinhLuong(tuNgay, denNgay, ketNoi),
    luongRepository.layTatCaHopDongTrongThang(tuNgay, denNgay, ketNoi),
    luongRepository.layChamCongTrongThang(tuNgay, denNgay, ketNoi),
    luongRepository.layDonNghiDaDuyetTrongThang(tuNgay, denNgay, ketNoi),
    luongRepository.layThuongPhatTrongThang(tuNgay, denNgay, ketNoi),
    luongRepository.layKpiNghiemThuTrongThang(tuNgay, denNgay, { ketNoi, khoa: true }),
    luongRepository.layPhatKyLuatTrongThang(tuNgay, denNgay, ketNoi),
  ]);
  if (!cacNhanVien.length) throw new LoiUngDung(409, `Tháng ${thang} không có nhân viên nào có hợp đồng hiệu lực để tính lương`);

  const hopDongTheoNv = new Map();
  for (const hd of tatCaHopDong) {
    if (!hopDongTheoNv.has(hd.nhanVienId)) hopDongTheoNv.set(hd.nhanVienId, []);
    hopDongTheoNv.get(hd.nhanVienId).push(hd);
  }

  // D5: Tính trước soNgayCongThucTe, luongCoBanAp và mucPhuCapAp cho từng nhân viên để thưởng KPI dùng chung luongCoBanAp
  const duLieuNv = cacNhanVien.map((nv) => {
    // TH-H-10: chỉ tính công / OT / đơn nghỉ nằm trong thời gian có hợp đồng của tháng
    // (nghỉ việc ngày 15 thì công sót lại sau ngày 15 không được trả lương)
    const khoangHd = (hopDongTheoNv.get(nv.nhanVienId) ?? []).map((hd) => ({
      dau: hd.ngayBatDau > tuNgay ? hd.ngayBatDau : tuNgay,
      cuoi: hd.ngayKetThuc && hd.ngayKetThuc < denNgay ? hd.ngayKetThuc : denNgay,
    }));
    const trongHopDong = (ngay) => !khoangHd.length || khoangHd.some((k) => ngay >= k.dau && ngay <= k.cuoi);
    const banGhi = chamCong.filter((c) => c.nhanVienId === nv.nhanVienId && trongHopDong(c.ngayChamCong));
    const donNghiNv = donNghi
      .filter((d) => d.nhanVienId === nv.nhanVienId)
      .flatMap((d) =>
        khoangHd.length
          ? khoangHd
              .filter((k) => d.ngayBatDau <= k.cuoi && d.ngayKetThuc >= k.dau)
              .map((k) => ({
                ...d,
                ngayBatDau: d.ngayBatDau < k.dau ? k.dau : d.ngayBatDau,
                ngayKetThuc: d.ngayKetThuc > k.cuoi ? k.cuoi : d.ngayKetThuc,
              }))
          : [d],
      );
    const soNgayCongThucTe = tinhNgayCong(thang, new Map(banGhi.map((c) => [c.ngayChamCong, c.soGioLamThucTe])), donNghiNv);
    const tongGioLamThem = banGhi.reduce((s, b) => s + Number(b.soGioLamThemOT || 0), 0);

    let luongCoBanAp = nv.luongCoBan;
    let luongDongBaoHiem = nv.luongCoBan;
    let mucPhuCapAp = nv.mucPhuCap;
    let soNgayCongTinhBaoHiem = soNgayCongThucTe;
    const dsHd = hopDongTheoNv.get(nv.nhanVienId) ?? [];
    if (dsHd.length >= 2 && soNgayCongThucTe > 0) {
      let tongLuongTheoCong = 0;
      let tongPhuCapPhanBo = 0;
      let tongCongDaPhanBo = 0;
      let congDoanChinhThuc = 0;
      let coHopDongThuViec = false;
      let coHopDongChinhThuc = false;
      for (const hd of dsHd) {
        const dau = hd.ngayBatDau > tuNgay ? hd.ngayBatDau : tuNgay;
        const cuoi = hd.ngayKetThuc && hd.ngayKetThuc < denNgay ? hd.ngayKetThuc : denNgay;
        if (dau > cuoi) continue;
        if (hd.loaiHopDong === 'THU_VIEC') coHopDongThuViec = true;
        else coHopDongChinhThuc = true;
        const bgDoan = banGhi.filter((c) => c.ngayChamCong >= dau && c.ngayChamCong <= cuoi);
        const dnDoan = donNghiNv
          .filter((d) => d.ngayBatDau <= cuoi && d.ngayKetThuc >= dau)
          .map((d) => ({
            ...d,
            ngayBatDau: d.ngayBatDau < dau ? dau : d.ngayBatDau,
            ngayKetThuc: d.ngayKetThuc > cuoi ? cuoi : d.ngayKetThuc,
          }));
        const congDoan = tinhNgayCong(thang, new Map(bgDoan.map((c) => [c.ngayChamCong, c.soGioLamThucTe])), dnDoan);
        tongLuongTheoCong += hd.luongCoBan * congDoan;
        tongPhuCapPhanBo += hd.mucPhuCap * congDoan;
        tongCongDaPhanBo += congDoan;
        if (hd.loaiHopDong !== 'THU_VIEC') congDoanChinhThuc += congDoan;
      }
      if (tongCongDaPhanBo > 0) {
        // Giữ 2 số lẻ (khớp DECIMAL(15,2)) thay vì làm tròn đồng ở đây: lương theo công chỉ làm tròn một lần
        // ở tinhChiTietPhieu, nên bằng round(Σ lương HĐ × công từng đoạn / công chuẩn) (kịch bản SL-G-12).
        luongCoBanAp = Math.round((tongLuongTheoCong / tongCongDaPhanBo) * 100) / 100;
        mucPhuCapAp = Math.round((tongPhuCapPhanBo / tongCongDaPhanBo) * 100) / 100;
      }
      // C5.3: Chuyển từ THU_VIEC sang chính thức giữa tháng -> quy tắc 14 ngày BHXH chỉ tính trên đoạn HĐ chính thức, mức đóng theo lương HĐ chính thức
      if (coHopDongThuViec && coHopDongChinhThuc) {
        soNgayCongTinhBaoHiem = congDoanChinhThuc;
        luongDongBaoHiem = nv.luongCoBan;
      } else {
        luongDongBaoHiem = luongCoBanAp;
      }
    }
    const otTheoHd = dsHd.length >= 2 ? tinhOtTheoHopDong(banGhi, dsHd, luongCoBanAp, ngayCongChuan) : null;
    return {
      nv,
      banGhi,
      soNgayCongThucTe,
      soNgayCongTinhBaoHiem,
      tongGioLamThem,
      luongCoBanAp,
      luongDongBaoHiem,
      mucPhuCapAp,
      otTheoHd,
    };
  });

  // Thưởng KPI cộng chung với khen thưởng − kỷ luật vào cột thuongKPI (dùng luongCoBanAp khớp với themTachThuong)
  const thuongKpi = tongThuongKpiTheoNhanVien(phieuKpi, new Map(duLieuNv.map((d) => [d.nv.nhanVienId, d.luongCoBanAp])));
  let tong = 0;
  const biCat = [];
  for (const {
    nv,
    banGhi,
    soNgayCongThucTe,
    soNgayCongTinhBaoHiem,
    tongGioLamThem,
    luongCoBanAp,
    luongDongBaoHiem,
    mucPhuCapAp,
    otTheoHd,
  } of duLieuNv) {
    const phieu = lapPhieu(
      {
        luongCoBan: luongCoBanAp,
        luongDongBaoHiem,
        mucPhuCap: mucPhuCapAp,
        loaiHopDong: nv.loaiHopDong,
        soNgayCongThucTe,
        soNgayCongTinhBaoHiem,
        tongGioLamThem,
        gioLamThemQuyDoi: tinhGioLamThemQuyDoi(banGhi),
        luongLamThemOT: otTheoHd?.luongLamThemOT ?? null,
        luongOtMienThue: otTheoHd?.luongOtMienThue ?? null,
        thuongPhat: (thuongPhat.get(nv.nhanVienId) ?? 0) + (thuongKpi.get(nv.nhanVienId) ?? 0),
        phatKyLuat: phatKyLuat.get(nv.nhanVienId) ?? 0,
        thangTinhThue: thang,
      },
      ngayCongChuan,
    );
    if (phieu.phatBiCat) biCat.push(`${nv.maNhanVien} ${phieu.phatBiCat}`);
    await luongRepository.themPhieu(bangId, nv.nhanVienId, phieu, ketNoi);
    tong += tinhChiTietPhieu(phieu, ngayCongChuan).tongThuNhap;
  }
  await luongRepository.capNhatTongChiPhi(bangId, tong, ketNoi);
  // Mô tả cho nhật ký: số phiếu + phần phạt bị bỏ để thực lĩnh không âm
  return `${cacNhanVien.length} phiếu${biCat.length ? `; phạt vượt thu nhập bị bỏ: ${biCat.join(', ')}` : ''}`;
}

async function capNhatLaiTong(bang, ketNoi) {
  const ngayCongChuan = demNgayCongChuan(maThang(bang.thang, bang.nam));
  const cacPhieu = await luongRepository.layTatCaPhieuCuaBang(bang.id, ketNoi);
  const tong = cacPhieu.reduce((s, p) => s + tinhChiTietPhieu(p, ngayCongChuan).tongThuNhap, 0);
  await luongRepository.capNhatTongChiPhi(bang.id, tong, ketNoi);
}

async function khoaHopDongTheoThang(thang, ketNoi) {
  const { tuNgay, denNgay } = khoangNgayCuaThang(thang);
  await luongRepository.khoaHopDongTrongThang(tuNgay, denNgay, ketNoi);
}

async function chanThangChuaChot(thang, ketNoi) {
  if (!(await chamCongRepository.layThongTinChot(thang, ketNoi))) {
    throw new LoiUngDung(409, `Tháng ${thang} chưa chốt công, chưa thể thực hiện thao tác bảng lương`);
  }
}

async function khoaBangTonTai(id, ketNoi) {
  const bang = await luongRepository.khoaBang(id, ketNoi);
  if (!bang) throw new LoiUngDung(404, 'Không tìm thấy bảng lương');
  return bang;
}

function chanKhacTrangThai(bang, trangThai, thongBao) {
  if (bang.trangThai !== trangThai) throw new LoiUngDung(409, thongBao);
}

// Người lập ≠ người duyệt: chặn cả người lập bảng lẫn người đã tính lại / sửa phiếu / gửi duyệt bảng (tài khoản vừa HR vừa giamDoc)
async function chanNguoiLapDuyet(nguoiDung, bang, ketNoi, hanhDong) {
  if (
    bang.nguoiLapId === nguoiDung.nhanVienId ||
    (await luongRepository.daThamGiaLapBang(nguoiDung.nguoiDungId, bang.maBangLuong, bang.ngayTao, ketNoi))
  ) {
    throw new LoiUngDung(403, `Người lập hoặc đã chỉnh sửa bảng lương không được tự ${hanhDong}`);
  }
}

// Rà soát A4: cùng điều kiện với chanNguoiLapDuyet (không phải người lập, chưa tham gia chỉnh sửa) để chuông
// chỉ báo bảng giamDoc thực sự duyệt được
async function duocDuyetBang(nguoiDung, bang) {
  if (bang.nguoiLapId === nguoiDung.nhanVienId) return false;
  return !(await luongRepository.daThamGiaLapBang(nguoiDung.nguoiDungId, bang.maBangLuong, bang.ngayTao, pool));
}

// ===================== Bảng lương =====================

async function layDanhSachBang({ nam, trangThai }) {
  return (await luongRepository.layDanhSachBang({ nam, trangThai })).map(themChiTietBang);
}

async function layChiTietBang(id, boLoc, nguoiDung) {
  const bang = await luongRepository.layBangTheoId(id);
  if (!bang) throw new LoiUngDung(404, 'Không tìm thấy bảng lương');
  const chiTiet = themChiTietBang(bang);
  // M1: khi bảng lương đang ở BAN_NHAP, tra lý do trả lại gần nhất của Giám đốc để HR thấy ngay
  // Lỗi 6 (rà soát đợt 2): chỉ hiện lý do trả lại phát sinh SAU lần lập bảng hiện tại (tránh dính lý do của bảng đã xóa lập lại)
  let lyDoTraLaiGanNhat = null;
  if (bang.trangThai === 'BAN_NHAP') {
    const [nkTraLai, nkLap] = await Promise.all([
      nhatKyRepository.layChiTietHanhDongGanNhat('TRA_LAI_BANG_LUONG', `${bang.maBangLuong}: `, undefined, bang.ngayTao),
      nhatKyRepository.layChiTietHanhDongGanNhat(HANH_DONG_BANG_LUONG.LAP, `${bang.maBangLuong}: `, undefined, bang.ngayTao),
    ]);
    if (nkTraLai?.chiTiet && (!nkLap || nkTraLai.id > nkLap.id)) {
      lyDoTraLaiGanNhat = nkTraLai.chiTiet.slice(`${bang.maBangLuong}: `.length).trim() || null;
    }
  }
  const duocDuyet =
    Boolean(nguoiDung?.nhanVienId) &&
    Boolean(nguoiDung?.vaiTro?.includes('giamDoc')) &&
    bang.trangThai === 'CHO_DUYET' &&
    (await duocDuyetBang(nguoiDung, bang));
  const { items, tongSo } = await luongRepository.layPhieuTheoBang(id, boLoc);
  return {
    bangLuong: { ...chiTiet, lyDoTraLaiGanNhat, duocDuyet },
    items: (await themTachThuong(items)).map((p) => themChiTiet(p, chiTiet.ngayCongChuan, chiTiet.thangNam)),
    phanTrang: { trang: boLoc.trang, kichThuoc: boLoc.kichThuoc, tongSo },
  };
}

// HR lập bảng BAN_NHAP cho tháng đã chốt công và đã kết thúc; mỗi tháng một bảng (UNIQUE thang, nam)
async function lapBang(nguoiDung, thang, diaChiIP) {
  canHoSo(nguoiDung);
  if (thang >= thangHienTai()) throw new LoiUngDung(409, 'Chỉ lập bảng lương cho tháng đã kết thúc');
  const [nam, soThang] = thang.split('-').map(Number);
  const maBangLuong = `BL${nam}-${String(soThang).padStart(2, '0')}`;
  const id = await chayTransaction(async (ketNoi) => {
    // Khóa nhân viên như chốt / mở chốt công: không để tháng bị mở chốt giữa lúc đang lập bảng (CCG-C-31)
    await chamCongRepository.khoaTatCaNhanVien(ketNoi);
    await khoaHopDongTheoThang(thang, ketNoi); // trước mọi câu đọc thường (xem sinhPhieu)
    // Lỗi 1 (rà soát đợt 2): kiểm tra chốt công ngay sau khóa hợp đồng để bảo toàn snapshot REPEATABLE READ và chặn tháng chưa chốt
    await chanThangChuaChot(thang, ketNoi);
    let bangId;
    try {
      bangId = await luongRepository.themBang({ maBangLuong, thang: soThang, nam, nguoiLapId: nguoiDung.nhanVienId }, ketNoi);
    } catch (loi) {
      if (loi.code === 'ER_DUP_ENTRY') throw new LoiUngDung(409, `Tháng ${thang} đã có bảng lương`);
      throw loi;
    }
    const soPhieu = await sinhPhieu(bangId, thang, ketNoi);
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      HANH_DONG_BANG_LUONG.LAP,
      diaChiIP ?? null,
      chiTietTinhBangLuong(maBangLuong, soPhieu).slice(0, 1000),
      ketNoi,
    );
    return bangId;
  });
  return themChiTietBang(await luongRepository.layBangTheoId(id));
}

// Tính lại toàn bộ phiếu từ dữ liệu gốc (bỏ các chỉnh sửa tay), chỉ khi còn nháp
async function tinhLaiBang(nguoiDung, id, diaChiIP) {
  canHoSo(nguoiDung);
  await chayTransaction(async (ketNoi) => {
    const bang = await khoaBangTonTai(id, ketNoi);
    chanKhacTrangThai(bang, 'BAN_NHAP', 'Chỉ tính lại được bảng lương đang ở bản nháp');
    await khoaHopDongTheoThang(maThang(bang.thang, bang.nam), ketNoi); // khoaBang là FOR UPDATE nên chưa chốt snapshot
    await chanThangChuaChot(maThang(bang.thang, bang.nam), ketNoi);
    await luongRepository.xoaPhieuTheoBang(id, ketNoi);
    const soPhieu = await sinhPhieu(id, maThang(bang.thang, bang.nam), ketNoi);
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      HANH_DONG_BANG_LUONG.TINH_LAI,
      diaChiIP ?? null,
      chiTietTinhBangLuong(bang.maBangLuong, soPhieu).slice(0, 1000),
      ketNoi,
    );
  });
  return themChiTietBang(await luongRepository.layBangTheoId(id));
}

// Áp một khoản thưởng (+) / phạt (−) mới vào phiếu của MỘT nhân viên trong bảng nháp, trong transaction của nơi gọi
// (bảng đã khóa FOR UPDATE; quyết định KTKL / phiếu KPI mới đã được ghi trước khi gọi).
// Dùng khi ban hành quyết định KTKL / nghiệm thu KPI vào tháng đang có bảng nháp: chỉ chạm đúng phiếu liên quan
// nên giữ nguyên chỉnh sửa tay của HR (thay cho sinh lại cả bảng).
// Tính theo nguồn để khớp "Tính lại" (sinhPhieu), kể cả khi phạt từng bị cắt do vượt thu nhập:
//   nguồn = khen − kỷ luật + thưởng KPI của nhân viên trong tháng (đã gồm khoản mới); nguồn trước = nguồn − khoản mới
//   chỉnh tay = thuongKPI đang lưu − giá trị tự động theo nguồn trước;  thuongKPI mới = áp(nguồn + chỉnh tay)
// Ngày công, OT, phụ cấp, bảo hiểm không đổi; thuế TNCN tính lại.
// soTienThem: số hoặc hàm (phieu) => số (thưởng KPI cần lương HĐ của phiếu). Không có phiếu hoặc khoản = 0 -> null.
async function congThuongPhatVaoPhieuNhap(bang, nhanVienId, soTienThem, ketNoi) {
  const phieuDb = await luongRepository.khoaPhieuCuaNhanVienTrongBang(bang.id, nhanVienId, ketNoi);
  if (!phieuDb) return null;
  // Thuế theo quy định của tháng bảng lương (giảm trừ, biểu thuế đổi theo kỳ tính thuế)
  const phieu = { ...phieuDb, thangTinhThue: maThang(bang.thang, bang.nam) };
  const them = typeof soTienThem === 'function' ? soTienThem(phieu) : soTienThem;
  if (!them) return null;
  const thang = maThang(bang.thang, bang.nam);
  const { tuNgay, denNgay } = khoangNgayCuaThang(thang);
  const ngayCongChuan = demNgayCongChuan(thang);
  const [thuongPhat, phieuKpi, banGhiNv, tatCaHd, phatKyLuat] = await Promise.all([
    luongRepository.layThuongPhatTrongThang(tuNgay, denNgay, ketNoi),
    luongRepository.layKpiNghiemThuTrongThang(tuNgay, denNgay, { ketNoi, khoa: true }),
    chamCongRepository.layBanGhiTrongKhoang(nhanVienId, tuNgay, denNgay, ketNoi),
    luongRepository.layTatCaHopDongTrongThang(tuNgay, denNgay, ketNoi),
    luongRepository.layPhatKyLuatTrongThang(tuNgay, denNgay, ketNoi),
  ]);
  const dsHdNv = tatCaHd.filter((h) => h.nhanVienId === nhanVienId);
  const phatSau = phatKyLuat.get(nhanVienId) ?? 0;
  // C5.2: Giữ đúng phần miễn thuế OT 200%/300% từ chấm công đã duyệt (tách theo từng HĐ nếu có >= 2 HĐ; null nếu HR đã sửa tay tiền OT -> rơi về ước lượng 1/3)
  const luongOtMienThue = tinhLuongOtMienThue(phieu.luongCoBan, ngayCongChuan, banGhiNv, phieu.luongLamThemOT, dsHdNv);
  const thuongKpi = tongThuongKpiTheoNhanVien(phieuKpi, new Map([[nhanVienId, phieu.luongCoBan]]));
  const nguonSau = (thuongPhat.get(nhanVienId) ?? 0) + (thuongKpi.get(nhanVienId) ?? 0);
  const chinhTay = phieu.thuongKPI - apThuongPhat(phieu, nguonSau - them, ngayCongChuan, luongOtMienThue).thuongKPI;
  // Khoản mới có thể là thêm/gỡ khen thưởng hoặc kỷ luật nên phạt trước đó là phatSau hoặc phatSau ± |them|:
  // thuế đang lưu khớp một trong các mức tự động thì coi như chưa bị HR ghi đè tay.
  const cacThueTuDongTruoc = [phatSau, phatSau + Math.abs(them), Math.max(0, phatSau - Math.abs(them))].map((phat) =>
    tinhThueChoPhieu(phieu, ngayCongChuan, luongOtMienThue, phat),
  );
  const sau = apThuongPhat(phieu, nguonSau + chinhTay, ngayCongChuan, luongOtMienThue, phatSau);
  const daGhiDeThueTay =
    !cacThueTuDongTruoc.includes(Number(phieu.khauTruThueTNCN)) && sau.khauTruThueTNCN !== Number(phieu.khauTruThueTNCN);
  await luongRepository.capNhatPhieu(phieu.id, { thuongKPI: sau.thuongKPI, khauTruThueTNCN: sau.khauTruThueTNCN }, ketNoi);
  await capNhatLaiTong(bang, ketNoi);
  const { maNhanVien } = await luongRepository.layPhieuTheoId(phieu.id, ketNoi);
  return { maNhanVien, thuongCu: phieu.thuongKPI, thuongMoi: sau.thuongKPI, phatBiCat: sau.phatBiCat, daGhiDeThueTay };
}

async function xoaBang(nguoiDung, id, diaChiIP) {
  canHoSo(nguoiDung);
  await chayTransaction(async (ketNoi) => {
    const bang = await khoaBangTonTai(id, ketNoi);
    chanKhacTrangThai(bang, 'BAN_NHAP', 'Chỉ xóa được bảng lương đang ở bản nháp');
    await luongRepository.xoaBang(id, ketNoi);
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, 'XOA_BANG_LUONG', diaChiIP ?? null, bang.maBangLuong, ketNoi);
  });
}

// Hợp đồng bị sửa sau lần tính bảng gần nhất (vd. HR khác tăng lương, chấm dứt, gia hạn) -> chặn gửi duyệt cho tới khi
// bấm "Tính lại", để giamDoc không bao giờ duyệt bảng tính từ hợp đồng cũ. Chỉ tính nhân viên đang có phiếu trong bảng
// hoặc nay đủ điều kiện tính lương tháng đó.
async function chanBangCuHonHopDong(bang, ketNoi) {
  const { tuNgay, denNgay } = khoangNgayCuaThang(maThang(bang.thang, bang.nam));
  await luongRepository.khoaHopDongTrongThang(tuNgay, denNgay, ketNoi);
  const moc = await luongRepository.layMocTinhBangGanNhat(bang, ketNoi);
  const thayDoi = await luongRepository.layThayDoiHopDongSauMoc(moc, tuNgay, denNgay, ketNoi);
  if (!thayDoi.length) return;
  const coPhieu = await luongRepository.layNhanVienCoPhieu(bang.id, ketNoi);
  const duDieuKien = new Set((await luongRepository.layNhanVienTinhLuong(tuNgay, denNgay, ketNoi)).map((n) => n.nhanVienId));
  const anhHuong = [...new Set(thayDoi.filter((t) => coPhieu.has(t.nhanVienId) || duDieuKien.has(t.nhanVienId)).map((t) => t.maNhanVien))];
  if (anhHuong.length) {
    throw new LoiUngDung(
      409,
      `Hợp đồng của nhân viên ${anhHuong.join(', ')} đã thay đổi sau lần tính bảng, vui lòng bấm "Tính lại" trước khi gửi duyệt`,
    );
  }
}

// Cảnh báo cho HR sau khi đổi hợp đồng: các bảng lương của tháng trong khoảng ảnh hưởng [tuNgay, denNgay] (denNgay null =
// không giới hạn) mà nhân viên có phiếu hoặc nay đủ điều kiện tính lương. Gọi trong transaction hợp đồng (chỉ đọc,
// không khóa bảng lương -> không tạo vòng khóa với lập/tính lại bảng). Không có bảng nào -> null.
async function canhBaoBangLuongAnhHuong(nhanVienId, tuNgay, denNgay, ketNoi, { boQuaDaDuyetQuaKhu = false } = {}) {
  if (denNgay && denNgay < tuNgay) return null;
  const nhap = [];
  const choDuyet = [];
  const daDuyet = [];
  const thangNay = thangHienTai();
  const cacBang = await luongRepository.layBangGiaoKhoang(tuNgay, denNgay, ketNoi);
  const coPhieu = await luongRepository.layBangCoPhieuCuaNhanVien(
    nhanVienId,
    cacBang.map((b) => b.id),
    ketNoi,
  );
  for (const bang of cacBang) {
    const thangChuoi = maThang(bang.thang, bang.nam);
    if (boQuaDaDuyetQuaKhu && bang.trangThai === 'DA_DUYET' && thangChuoi < thangNay) continue;
    const thang = khoangNgayCuaThang(thangChuoi);
    // Chưa có phiếu thì mới cần xét nay có đủ điều kiện tính lương không
    const lienQuan =
      coPhieu.has(bang.id) || (await luongRepository.layNhanVienTinhLuong(thang.tuNgay, thang.denNgay, ketNoi, nhanVienId)).length > 0;
    if (!lienQuan) continue;
    if (bang.trangThai === 'BAN_NHAP') nhap.push(bang.maBangLuong);
    else if (bang.trangThai === 'CHO_DUYET') choDuyet.push(bang.maBangLuong);
    else daDuyet.push(bang.maBangLuong);
  }
  const cau = [];
  if (nhap.length) cau.push(`Bảng lương nháp ${nhap.join(', ')} bị ảnh hưởng, hãy vào Bảng lương bấm "Tính lại" trước khi gửi duyệt`);
  if (choDuyet.length) {
    cau.push(`Bảng lương ${choDuyet.join(', ')} đang chờ duyệt không tự cập nhật, cần giám đốc trả lại để tính lại`);
  }
  if (daDuyet.length) cau.push(`Bảng lương ${daDuyet.join(', ')} đã duyệt không tự cập nhật, cần điều chỉnh ở kỳ lương sau`);
  return cau.length ? cau.join('. ') : null;
}

async function guiDuyet(nguoiDung, id, diaChiIP) {
  canHoSo(nguoiDung);
  await chayTransaction(async (ketNoi) => {
    const bang = await khoaBangTonTai(id, ketNoi);
    chanKhacTrangThai(bang, 'BAN_NHAP', 'Chỉ gửi duyệt được bảng lương đang ở bản nháp');
    await khoaHopDongTheoThang(maThang(bang.thang, bang.nam), ketNoi);
    await chanThangChuaChot(maThang(bang.thang, bang.nam), ketNoi);
    await chanBangCuHonHopDong(bang, ketNoi);
    await luongRepository.capNhatTrangThaiBang(id, 'CHO_DUYET', null, ketNoi);
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      HANH_DONG_BANG_LUONG.GUI_DUYET,
      diaChiIP ?? null,
      chiTietGuiDuyetBangLuong(bang.maBangLuong),
      ketNoi,
    );
  });
  return themChiTietBang(await luongRepository.layBangTheoId(id));
}

// Lỗi 2 (rà soát đợt 2): HR thu hồi bảng CHO_DUYET về BAN_NHAP (tránh kẹt vĩnh viễn khi chỉ còn 1 Giám đốc kiêm HR)
async function thuHoiBang(nguoiDung, id, lyDo, diaChiIP) {
  canHoSo(nguoiDung);
  await chayTransaction(async (ketNoi) => {
    const bang = await khoaBangTonTai(id, ketNoi);
    chanKhacTrangThai(bang, 'CHO_DUYET', 'Chỉ thu hồi được bảng lương đang chờ duyệt');
    await luongRepository.capNhatTrangThaiBang(id, 'BAN_NHAP', null, ketNoi);
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'THU_HOI_BANG_LUONG',
      diaChiIP ?? null,
      `${bang.maBangLuong}: ${lyDo.trim()}`.slice(0, 1000),
      ketNoi,
    );
  });
  return themChiTietBang(await luongRepository.layBangTheoId(id));
}

// giamDoc duyệt (người lập ≠ người duyệt) -> DA_DUYET, phiếu công bố cho nhân viên
async function duyetBang(nguoiDung, id, diaChiIP) {
  canHoSo(nguoiDung);
  await chayTransaction(async (ketNoi) => {
    const bang = await khoaBangTonTai(id, ketNoi);
    chanKhacTrangThai(bang, 'CHO_DUYET', 'Chỉ duyệt được bảng lương đang chờ duyệt');
    // Khóa chia sẻ hợp đồng TRƯỚC câu SELECT thường đầu tiên (chanThangChuaChot) để REPEATABLE READ không đọc snapshot cũ
    await khoaHopDongTheoThang(maThang(bang.thang, bang.nam), ketNoi);
    await chanThangChuaChot(maThang(bang.thang, bang.nam), ketNoi);
    await chanNguoiLapDuyet(nguoiDung, bang, ketNoi, 'duyệt');
    await chanBangCuHonHopDong(bang, ketNoi);
    await luongRepository.capNhatTrangThaiBang(id, 'DA_DUYET', nguoiDung.nhanVienId, ketNoi);
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, 'DUYET_BANG_LUONG', diaChiIP ?? null, bang.maBangLuong, ketNoi);
  });
  return themChiTietBang(await luongRepository.layBangTheoId(id));
}

// Trả lại về BAN_NHAP để HR sửa; lý do lưu trong nhật ký (schema không có cột lý do)
async function traLaiBang(nguoiDung, id, lyDo, diaChiIP) {
  canHoSo(nguoiDung);
  await chayTransaction(async (ketNoi) => {
    const bang = await khoaBangTonTai(id, ketNoi);
    chanKhacTrangThai(bang, 'CHO_DUYET', 'Chỉ trả lại được bảng lương đang chờ duyệt');
    await chanNguoiLapDuyet(nguoiDung, bang, ketNoi, 'trả lại');
    await luongRepository.capNhatTrangThaiBang(id, 'BAN_NHAP', null, ketNoi);
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'TRA_LAI_BANG_LUONG',
      diaChiIP ?? null,
      `${bang.maBangLuong}: ${lyDo.trim()}`.slice(0, 1000),
      ketNoi,
    );
  });
  return themChiTietBang(await luongRepository.layBangTheoId(id));
}

// ===================== Phiếu lương =====================

// Kiểm tra theo dạng chuỗi để không lệch do số thực (0.29 * 100 = 28.999...)
function laySoTien(giaTri, nhan, choPhepAm = false) {
  const chuoi = typeof giaTri === 'number' || typeof giaTri === 'string' ? String(giaTri).trim() : '';
  const so = /^-?\d{1,13}(\.\d{1,2})?$/.test(chuoi) ? Number(chuoi) : NaN;
  if (!Number.isFinite(so) || Math.abs(so) > SO_TIEN_TOI_DA) {
    throw new LoiUngDung(400, `${nhan} phải là số tiền hợp lệ, tối đa 2 chữ số thập phân`);
  }
  if (!choPhepAm && so < 0) throw new LoiUngDung(400, `${nhan} không được âm`);
  return so;
}

// HR sửa phiếu khi bảng còn nháp, không sửa phiếu của chính mình; thuế TNCN tự tính lại
async function suaPhieu(nguoiDung, id, body, diaChiIP) {
  canHoSo(nguoiDung);
  const moi = {};
  if (body.soNgayCongThucTe !== undefined) {
    const so = laySoTien(body.soNgayCongThucTe, 'Số ngày công');
    if (so * 2 !== Math.round(so * 2)) throw new LoiUngDung(400, 'Số ngày công phải theo bước 0.5 ngày');
    moi.soNgayCongThucTe = so;
  }
  if (body.luongLamThemOT !== undefined) moi.luongLamThemOT = laySoTien(body.luongLamThemOT, 'Lương làm thêm');
  if (body.thuongKPI !== undefined) moi.thuongKPI = laySoTien(body.thuongKPI, 'Thưởng/phạt', true);
  if (body.tongPhuCap !== undefined) moi.tongPhuCap = laySoTien(body.tongPhuCap, 'Phụ cấp');
  if (body.khauTruBaoHiem !== undefined) moi.khauTruBaoHiem = laySoTien(body.khauTruBaoHiem, 'Khấu trừ bảo hiểm');
  if (body.khauTruThueTNCN !== undefined) moi.khauTruThueTNCN = laySoTien(body.khauTruThueTNCN, 'Thuế TNCN');
  if (!Object.keys(moi).length) throw new LoiUngDung(400, 'Không có thông tin nào thay đổi', MA_LOI.KHONG_CO_THAY_DOI);

  const banDau = await luongRepository.layPhieuTheoId(id);
  if (!banDau) throw new LoiUngDung(404, 'Không tìm thấy phiếu lương');
  if (banDau.nhanVienId === nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Bạn không được tự sửa phiếu lương của chính mình');

  await chayTransaction(async (ketNoi) => {
    // Khóa bảng trước phiếu (cùng thứ tự với tính lại / gửi duyệt) để không sửa được khi bảng vừa chuyển trạng thái
    const bang = await khoaBangTonTai(banDau.bangTongHopLuongId, ketNoi);
    chanKhacTrangThai(bang, 'BAN_NHAP', 'Chỉ sửa được phiếu khi bảng lương đang ở bản nháp');
    const phieuDb = await luongRepository.layPhieuTheoId(id, ketNoi, true);
    if (!phieuDb) throw new LoiUngDung(404, 'Không tìm thấy phiếu lương');
    const phieu = { ...phieuDb, thangTinhThue: maThang(bang.thang, bang.nam) };
    const ngayCongChuan = demNgayCongChuan(maThang(bang.thang, bang.nam));
    if (moi.soNgayCongThucTe !== undefined && moi.soNgayCongThucTe > ngayCongChuan) {
      throw new LoiUngDung(400, `Số ngày công không được vượt quá số ngày công chuẩn (${ngayCongChuan})`);
    }
    const thayDoi = Object.keys(moi).filter((c) => moi[c] !== phieu[c]);
    if (!thayDoi.length) throw new LoiUngDung(400, 'Không có thông tin nào thay đổi', MA_LOI.KHONG_CO_THAY_DOI);
    const thangChuoi = maThang(bang.thang, bang.nam);
    const { tuNgay, denNgay } = khoangNgayCuaThang(thangChuoi);
    // Đổi ngày công -> chia lại phụ cấp và bảo hiểm (C5.3: nếu có ≥ 2 HĐ trong tháng thì tỷ lệ theo phụ cấp đang phân bổ)
    if (moi.soNgayCongThucTe !== undefined && (moi.tongPhuCap === undefined || moi.khauTruBaoHiem === undefined)) {
      const [[hopDong], tatCaHd] = await Promise.all([
        luongRepository.layNhanVienTinhLuong(tuNgay, denNgay, ketNoi, phieu.nhanVienId),
        luongRepository.layTatCaHopDongTrongThang(tuNgay, denNgay, ketNoi),
      ]);
      const dsHdNv = tatCaHd.filter((hd) => hd.nhanVienId === phieu.nhanVienId);
      if (moi.tongPhuCap === undefined && hopDong) {
        if (dsHdNv.length >= 2 && Number(phieu.soNgayCongThucTe) > 0) {
          moi.tongPhuCap = Math.round((Number(phieu.tongPhuCap) * moi.soNgayCongThucTe) / Number(phieu.soNgayCongThucTe));
        } else {
          moi.tongPhuCap = tinhPhuCap(hopDong.mucPhuCap, moi.soNgayCongThucTe, ngayCongChuan);
        }
        if (moi.tongPhuCap !== phieu.tongPhuCap) thayDoi.push('tongPhuCap');
      }
      if (moi.khauTruBaoHiem === undefined) {
        const coThuViecVaChinhThuc = dsHdNv.some((h) => h.loaiHopDong === 'THU_VIEC') && dsHdNv.some((h) => h.loaiHopDong !== 'THU_VIEC');
        let soNgayCongBh = moi.soNgayCongThucTe;
        let luongDongBh = phieu.luongCoBan;
        if (coThuViecVaChinhThuc) {
          const congChinhThucToiDa = dsHdNv
            .filter((h) => h.loaiHopDong !== 'THU_VIEC')
            .reduce((tongNgay, h) => {
              const dau = h.ngayBatDau > tuNgay ? h.ngayBatDau : tuNgay;
              const cuoi = h.ngayKetThuc && h.ngayKetThuc < denNgay ? h.ngayKetThuc : denNgay;
              return dau <= cuoi ? tongNgay + layNgayLamViec(dau, cuoi).length : tongNgay;
            }, 0);
          // Lỗi 3 (rà soát đợt 2): loại trừ số ngày công thuộc đoạn hợp đồng THU_VIEC khỏi soNgayCongBh
          const [banGhiNv, donNghiThang] = await Promise.all([
            chamCongRepository.layBanGhiTrongKhoang(phieu.nhanVienId, tuNgay, denNgay, ketNoi),
            luongRepository.layDonNghiDaDuyetTrongThang(tuNgay, denNgay, ketNoi),
          ]);
          const donNghiNv = donNghiThang.filter((d) => d.nhanVienId === phieu.nhanVienId);
          const congThuViec = dsHdNv
            .filter((h) => h.loaiHopDong === 'THU_VIEC')
            .reduce((tongNgay, h) => {
              const dau = h.ngayBatDau > tuNgay ? h.ngayBatDau : tuNgay;
              const cuoi = h.ngayKetThuc && h.ngayKetThuc < denNgay ? h.ngayKetThuc : denNgay;
              if (dau > cuoi) return tongNgay;
              const bgDoan = banGhiNv.filter((c) => c.ngayChamCong >= dau && c.ngayChamCong <= cuoi);
              const dnDoan = donNghiNv
                .filter((d) => d.ngayBatDau <= cuoi && d.ngayKetThuc >= dau)
                .map((d) => ({
                  ...d,
                  ngayBatDau: d.ngayBatDau < dau ? dau : d.ngayBatDau,
                  ngayKetThuc: d.ngayKetThuc > cuoi ? cuoi : d.ngayKetThuc,
                }));
              return tongNgay + tinhNgayCong(thangChuoi, new Map(bgDoan.map((c) => [c.ngayChamCong, c.soGioLamThucTe])), dnDoan);
            }, 0);
          soNgayCongBh = Math.min(Math.max(0, moi.soNgayCongThucTe - congThuViec), congChinhThucToiDa);
          luongDongBh = hopDong?.luongCoBan ?? phieu.luongCoBan;
        }
        moi.khauTruBaoHiem = tinhBaoHiem(luongDongBh, soNgayCongBh, ngayCongChuan, hopDong?.loaiHopDong);
        if (moi.khauTruBaoHiem !== phieu.khauTruBaoHiem) thayDoi.push('khauTruBaoHiem');
      }
    }
    const sauSua = { ...phieu, ...moi };
    // C5.2: Khi HR không nhập tay tiền OT mới, dùng chấm công đã duyệt để giữ đúng phần miễn thuế OT 200%/300% (tách theo từng HĐ nếu có >= 2 HĐ)
    let luongOtMienThue = null;
    if (moi.luongLamThemOT === undefined && Number(sauSua.luongLamThemOT) > 0) {
      const [banGhiNv, tatCaHd] = await Promise.all([
        chamCongRepository.layBanGhiTrongKhoang(phieu.nhanVienId, tuNgay, denNgay, ketNoi),
        luongRepository.layTatCaHopDongTrongThang(tuNgay, denNgay, ketNoi),
      ]);
      const dsHdNv = tatCaHd.filter((h) => h.nhanVienId === phieu.nhanVienId);
      luongOtMienThue = tinhLuongOtMienThue(phieu.luongCoBan, ngayCongChuan, banGhiNv, sauSua.luongLamThemOT, dsHdNv);
    }
    // Nếu HR không tự nhập thuế TNCN (vd giảm trừ người phụ thuộc) thì tự tính lại theo thu nhập mới
    // Phạt kỷ luật trong tháng không làm giảm thu nhập chịu thuế (SL-G-05); không vượt phần đang trừ trong thuongKPI ròng.
    const [phatTheoNv, thuongPhatThang, phieuKpiThang] = await Promise.all([
      luongRepository.layPhatKyLuatTrongThang(tuNgay, denNgay, ketNoi),
      luongRepository.layThuongPhatTrongThang(tuNgay, denNgay, ketNoi),
      luongRepository.layKpiNghiemThuTrongThang(tuNgay, denNgay, { ketNoi }),
    ]);
    const phatKyLuat = phatTheoNv.get(phieu.nhanVienId) ?? 0;
    // Phần phạt bị cắt do trần 30% không thực trừ nên không cộng lại vào thu nhập chịu thuế (hạn chế F/G 5):
    // thưởng gốc = nguồn thưởng/phạt ròng + phạt; phạt thực áp dụng = thưởng gốc − thưởngKPI ròng trên phiếu, kẹp [0, phạt].
    const thuongKpiThang = tongThuongKpiTheoNhanVien(phieuKpiThang, new Map([[phieu.nhanVienId, phieu.luongCoBan]]));
    const thuongGoc = (thuongPhatThang.get(phieu.nhanVienId) ?? 0) + (thuongKpiThang.get(phieu.nhanVienId) ?? 0) + phatKyLuat;
    const phatDaApDung = Math.min(phatKyLuat, Math.max(0, thuongGoc - Number(sauSua.thuongKPI)));
    if (moi.khauTruThueTNCN === undefined) {
      sauSua.khauTruThueTNCN = tinhThueChoPhieu(sauSua, ngayCongChuan, luongOtMienThue, phatDaApDung);
    }
    if (tinhChiTietPhieu(sauSua, ngayCongChuan).thucLinh < 0) {
      throw new LoiUngDung(400, 'Các khoản khấu trừ vượt quá thu nhập: thực lĩnh không được âm');
    }
    // C5.4: Kiểm tra trần khấu trừ kỷ luật 30% thực lĩnh trước phạt khi phiếu có thuongKPI âm (Điều 102 BLLĐ 2019)
    if (Number(sauSua.thuongKPI) < 0) {
      const phieuKhongThuong = { ...sauSua, thuongKPI: 0, khauTruThueTNCN: 0 };
      const thueTruocPhat =
        moi.khauTruThueTNCN !== undefined ? moi.khauTruThueTNCN : tinhThueChoPhieu(phieuKhongThuong, ngayCongChuan, luongOtMienThue);
      const thucTraTruocPhat = Math.max(
        0,
        tinhChiTietPhieu({ ...phieuKhongThuong, khauTruThueTNCN: thueTruocPhat }, ngayCongChuan).thucLinh,
      );
      const tranKhauTru = Math.round(thucTraTruocPhat * THAM_SO_LUONG.tyLeKhauTruKyLuatToiDa);
      if (Math.abs(Number(sauSua.thuongKPI)) > tranKhauTru) {
        throw new LoiUngDung(
          400,
          `Mức khấu trừ kỷ luật không được vượt quá 30% thực lĩnh trước phạt (${tranKhauTru.toLocaleString('vi-VN')} đ) theo Điều 102 BLLĐ 2019`,
        );
      }
    }
    await luongRepository.capNhatPhieu(id, { ...moi, khauTruThueTNCN: sauSua.khauTruThueTNCN }, ketNoi);
    await capNhatLaiTong(bang, ketNoi);
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      HANH_DONG_BANG_LUONG.SUA_PHIEU,
      diaChiIP ?? null,
      chiTietSuaPhieuLuong(phieu.maBangLuong, phieu.maNhanVien, thayDoi.map((c) => `${c} ${phieu[c]} -> ${moi[c]}`).join(', ')),
      ketNoi,
    );
  });
  return layPhieu(nguoiDung, id);
}

// Xem phiếu: của mình (chỉ khi bảng đã duyệt); HR, giamDoc xem mọi phiếu
async function layPhieu(nguoiDung, id) {
  const phieu = await luongRepository.layPhieuTheoId(id);
  const laCuaMinh = phieu && phieu.nhanVienId === nguoiDung.nhanVienId;
  if (!phieu || (!xemToanBo(nguoiDung.vaiTro) && !(laCuaMinh && phieu.trangThaiBangLuong === 'DA_DUYET'))) {
    throw new LoiUngDung(404, 'Không tìm thấy phiếu lương');
  }
  const [coTach] = await themTachThuong([phieu]);
  const thangStr = maThang(phieu.thang, phieu.nam);
  const { tuNgay, denNgay } = khoangNgayCuaThang(thangStr);
  const chiTietCong = await luongRepository.layChiTietCongPhieu(phieu.nhanVienId, tuNgay, denNgay);
  return { ...themChiTiet(coTach, demNgayCongChuan(thangStr), thangStr), chiTietCong };
}

async function layPhieuCuaToi(nguoiDung, nam) {
  if (!nguoiDung.nhanVienId) return [];
  const cacPhieu = await luongRepository.layPhieuDaDuyetCuaNhanVien(nguoiDung.nhanVienId, nam);
  return (await themTachThuong(cacPhieu)).map((p) => themChiTiet(p, demNgayCongChuan(maThang(p.thang, p.nam)), maThang(p.thang, p.nam)));
}

// ===================== Báo cáo & xuất Excel =====================

// Quỹ lương năm theo tháng và theo phòng ban (chỉ bảng đã duyệt)
async function layBaoCaoQuyLuong(nam) {
  const cacPhieu = await luongRepository.layPhieuDaDuyetTheoNam(nam);
  const theoThang = new Map();
  const theoPhongBan = new Map();
  const cong = (bang, khoa, macDinh, p) => {
    const muc = bang.get(khoa) ?? { ...macDinh, soNhanVien: 0, tongThuNhap: 0, tongBaoHiem: 0, tongThue: 0, tongThucLinh: 0 };
    muc.soNhanVien += 1;
    muc.tongThuNhap += p.tongThuNhap;
    muc.tongBaoHiem += p.khauTruBaoHiem;
    muc.tongThue += p.khauTruThueTNCN;
    muc.tongThucLinh += p.thucLinh;
    bang.set(khoa, muc);
  };
  for (const goc of cacPhieu) {
    const p = themChiTiet(goc, demNgayCongChuan(maThang(goc.thang, goc.nam)), maThang(goc.thang, goc.nam));
    cong(theoThang, p.thang, { thang: p.thang }, p);
    cong(theoPhongBan, p.phongBanId, { phongBanId: p.phongBanId, tenPhongBan: p.tenPhongBan }, p);
  }
  const danhSachThang = [...theoThang.values()].sort((a, b) => a.thang - b.thang);
  return {
    nam,
    tongNam: danhSachThang.reduce((s, t) => s + t.tongThuNhap, 0),
    theoThang: danhSachThang,
    // Phòng ban hiện tại của nhân viên (schema không lưu lịch sử điều chuyển); số nhân viên = số phiếu trong năm
    theoPhongBan: [...theoPhongBan.values()].sort((a, b) => b.tongThuNhap - a.tongThuNhap),
  };
}

async function xuatExcel(id, nguoiDung, diaChiIP) {
  const bang = await luongRepository.layBangTheoId(id);
  if (!bang) throw new LoiUngDung(404, 'Không tìm thấy bảng lương');
  const { ngayCongChuan, thangNam } = themChiTietBang(bang);
  const { items } = await luongRepository.layPhieuTheoBang(id);
  if (nguoiDung?.nguoiDungId) {
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'XUAT_EXCEL_BANG_LUONG',
      diaChiIP ?? null,
      `${bang.maBangLuong} (${thangNam}, ${items.length} phiếu)`,
    );
  }
  const tieuDe = [
    'Mã NV',
    'Họ và tên',
    'Phòng ban',
    'Chức danh',
    'Ngày công chuẩn',
    'Ngày công thực tế',
    'Lương cơ bản',
    'Lương theo công',
    'Lương làm thêm',
    'Thưởng/Khấu trừ',
    'Trong đó thưởng KPI',
    'Trong đó khen thưởng - kỷ luật',
    'Quyết định KT/KL trong tháng',
    'Phụ cấp',
    'Tổng thu nhập',
    'Bảo hiểm',
    'Thuế TNCN',
    'Thực lĩnh',
  ];
  const dong = (await themTachThuong(items)).map((goc) => {
    const p = themChiTiet(goc, ngayCongChuan, thangNam);
    return [
      p.maNhanVien,
      p.hoVaTen,
      p.tenPhongBan,
      p.tenChucDanh,
      ngayCongChuan,
      p.soNgayCongThucTe,
      p.luongCoBan,
      p.luongTheoCong,
      p.luongLamThemOT,
      p.thuongKPI,
      p.thuongKpi,
      p.thuongPhatKhac,
      p.cacQuyetDinhKtkl.map((q) => `${q.soQuyetDinh} (${q.loaiQuyetDinh === 'KHEN_THUONG' ? '+' : '-'}${q.soTien})`).join('; '),
      p.tongPhuCap,
      p.tongThuNhap,
      p.khauTruBaoHiem,
      p.khauTruThueTNCN,
      p.thucLinh,
    ];
  });
  return { tenFile: `${bang.maBangLuong}_${thangNam}.csv`, noiDung: taoNoiDungCsv(tieuDe, dong) };
}

module.exports = {
  duocDuyetBang,
  layDanhSachBang,
  layChiTietBang,
  lapBang,
  tinhLaiBang,
  congThuongPhatVaoPhieuNhap,
  canhBaoBangLuongAnhHuong,
  xoaBang,
  guiDuyet,
  thuHoiBang,
  duyetBang,
  traLaiBang,
  suaPhieu,
  layPhieu,
  layPhieuCuaToi,
  layBaoCaoQuyLuong,
  xuatExcel,
};

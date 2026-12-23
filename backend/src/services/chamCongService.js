const LoiUngDung = require('../utils/LoiUngDung');
const { chayTransaction } = require('../config/ketNoiCsdl');
const { THAM_SO_CHAM_CONG, THAM_SO_LAM_THEM } = require('../config/thamSoNghiepVu');
const {
  HANH_DONG_CHOT_CONG,
  HANH_DONG_DOI_TRANG_THAI_LAM_VIEC,
  HANH_DONG_TU_CHOI_OT,
  chiTietChotCong,
  chiTietDuyetOt,
  docLyDoTuChoiOt,
  mauTimDoiTrangThai,
} = require('../utils/mauNhatKy');
const chamCongRepository = require('../repositories/chamCongRepository');
const nhanVienRepository = require('../repositories/nhanVienRepository');
const phongBanRepository = require('../repositories/phongBanRepository');
const nhatKyRepository = require('../repositories/nhatKyRepository');
const nghiPhepRepository = require('../repositories/nghiPhepRepository');
const { tinhChiSoCongCoDonNghi } = require('../utils/tinhCong');
const { laNgayNghiChung } = require('../utils/ngayLe');
const { congNgay } = require('../utils/tinhNgayNghi');
// Công chuẩn dùng chung với lương (T2-T6 trừ ngày lễ)
const { demNgayCongChuan } = require('../utils/tinhLuong');
const { ngayHomNay, khoangNgayCuaThang } = require('../utils/ngayThang');
const { kiemTraDoiTuong } = require('../middlewares/kiemTraDuLieu');

const TRANG_THAI_KHONG_CHAM_CONG = ['TAM_NGHI', 'DA_NGHI_VIEC'];

// Ngày/giờ theo giờ Việt Nam cố định (không nhận từ client, không phụ thuộc TZ máy chủ)
// Lấy ngày và giờ từ cùng một thời điểm: đọc đồng hồ hai lần quanh nửa đêm sẽ ghi 00:00:00 vào ngày hôm trước
function bayGio() {
  const [ngay, gio] = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).split(' ');
  return { ngay, gio };
}
const thangCua = (ngay) => ngay.slice(0, 7);
const chuanHoaGio = (gio) => (gio ? `${gio.slice(0, 5)}:00` : null);

function tongHopCong(banGhi) {
  const lamTron = (so) => Math.round(so * 100) / 100;
  return {
    soNgayChamCong: banGhi.length,
    soNgayThieuCheckOut: banGhi.filter((b) => !b.gioRa && b.ngayChamCong < ngayHomNay()).length,
    tongGioLamThucTe: lamTron(banGhi.reduce((tong, b) => tong + b.soGioLamThucTe, 0)),
    tongGioLamThem: lamTron(banGhi.reduce((tong, b) => tong + b.soGioLamThemOT, 0)),
    tongGioLamThemDaDuyet: lamTron(banGhi.reduce((tong, b) => tong + (b.trangThai === 'CHO_DUYET_OT' ? 0 : b.soGioLamThemOT), 0)),
    soLanDiMuon: banGhi.filter((b) => b.diMuon).length,
    soLanVeSom: banGhi.filter((b) => b.veSom).length,
  };
}

function xemToanCongTy(vaiTro) {
  return vaiTro.includes('HR') || vaiTro.includes('giamDoc');
}

// null = toàn công ty (HR, giamDoc); mảng = phòng ban quanLy phụ trách (docs/phan-quyen.md quy tắc 4)
async function layPhamVi(nguoiDung, ketNoi) {
  if (xemToanCongTy(nguoiDung.vaiTro)) return null;
  return phongBanRepository.layPhongBanQuanLy(nguoiDung.nhanVienId ?? 0, ketNoi);
}

async function chanThangDaChot(ngay, ketNoi) {
  const thang = thangCua(ngay);
  if (await chamCongRepository.layThongTinChot(thang, ketNoi)) {
    throw new LoiUngDung(409, `Công tháng ${thang} đã chốt, không thể chấm công hoặc điều chỉnh`);
  }
}

// Khóa dòng nhân viên (thứ tự khóa: nhanvien -> banghichamcong -> yeucaudieuchinhchamcong, giống thao tác chốt công)
// rồi kiểm tra người đó còn được chấm công
function canHoSo(nguoiDung) {
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Tài khoản chưa có hồ sơ nhân viên nên không thể chấm công');
}

async function khoaNhanVienTonTai(nhanVienId, ketNoi) {
  await nhanVienRepository.khoaNhanVien(nhanVienId, ketNoi);
  const hoSo = await nhanVienRepository.layTheoId(nhanVienId, ketNoi);
  if (!hoSo) throw new LoiUngDung(404, 'Không tìm thấy hồ sơ nhân viên');
  return hoSo;
}

// Check-in/out: chặn thêm người tạm nghỉ/đã nghỉ việc (gửi điều chỉnh cho ngày đã làm thì vẫn được)
async function khoaHoSoChamCong(nhanVienId, ketNoi) {
  if (!nhanVienId) throw new LoiUngDung(403, 'Tài khoản chưa có hồ sơ nhân viên nên không thể chấm công');
  const hoSo = await khoaNhanVienTonTai(nhanVienId, ketNoi);
  if (TRANG_THAI_KHONG_CHAM_CONG.includes(hoSo.trangThaiLamViec)) {
    throw new LoiUngDung(409, 'Nhân viên đang tạm nghỉ hoặc đã nghỉ việc nên không thể chấm công');
  }
  return hoSo;
}

// ===================== Chấm công cá nhân =====================

async function layHomNay(nguoiDung) {
  canHoSo(nguoiDung);
  const { ngay, gio: gioMayChu } = bayGio();
  const banGhi = await chamCongRepository.layBanGhiTheoNgay(nguoiDung.nhanVienId, ngay);
  // C4.1: khung 00:00-06:00 nếu hôm nay chưa check-in, hôm qua còn ca mở và tháng hôm qua chưa chốt công -> trả về để UI hiện nút chốt ca qua đêm
  let caQuaDemChuaChot = null;
  if (!banGhi && gioMayChu <= '06:00:00') {
    const homQua = congNgay(ngay, -1);
    const banGhiHomQua = await chamCongRepository.layBanGhiTheoNgay(nguoiDung.nhanVienId, homQua);
    if (banGhiHomQua && !banGhiHomQua.gioRa && !(await chamCongRepository.layThongTinChot(homQua.slice(0, 7)))) {
      caQuaDemChuaChot = banGhiHomQua;
    }
  }
  return { ngay, gioMayChu, banGhi, caQuaDemChuaChot, thamSo: THAM_SO_CHAM_CONG };
}

async function checkIn(nguoiDung) {
  return chayTransaction(async (ketNoi) => {
    const hoSo = await khoaHoSoChamCong(nguoiDung.nhanVienId, ketNoi);
    const { ngay, gio: gioVao } = bayGio();
    if (ngay < hoSo.ngayVaoLam) throw new LoiUngDung(409, 'Chưa đến ngày vào làm nên chưa thể chấm công');
    await chanThangDaChot(ngay, ketNoi);
    const donNghiHomNay = await chamCongRepository.layDonNghiDaDuyetTheoNgay(hoSo.id, ngay, ketNoi);
    const tongNgayNghiHomNay = donNghiHomNay.reduce((s, d) => s + Number(d.soNgayNghi || 0), 0);
    if (tongNgayNghiHomNay >= 1) {
      const maCacDon = donNghiHomNay.map((d) => d.maDon).join(', ');
      throw new LoiUngDung(409, `Hôm nay bạn đã có đơn nghỉ phép cả ngày (${maCacDon}) đã duyệt, cần hủy đơn nghỉ trước khi chấm công`);
    }
    const daCo = await chamCongRepository.layBanGhiTheoNgay(hoSo.id, ngay, ketNoi, true);
    if (daCo) throw new LoiUngDung(409, `Hôm nay bạn đã check-in lúc ${daCo.gioVao.slice(0, 5)}`);
    const chiSo = tinhChiSoCongCoDonNghi(ngay, gioVao, null, donNghiHomNay);
    const id = await chamCongRepository.themBanGhi(
      {
        nhanVienId: hoSo.id,
        ngayChamCong: ngay,
        gioVao,
        gioRa: null,
        ...chiSo,
        trangThai: 'HOP_LE',
      },
      ketNoi,
    );
    return chamCongRepository.layBanGhiTheoId(id, ketNoi);
  });
}

async function checkOut(nguoiDung) {
  return chayTransaction(async (ketNoi) => {
    const hoSo = await khoaHoSoChamCong(nguoiDung.nhanVienId, ketNoi);
    const { ngay, gio: gioHienTaiStr } = bayGio();
    let ngayChot = ngay;
    let gioRa = gioHienTaiStr;
    let canhBao = null;
    await chanThangDaChot(ngay, ketNoi);
    let banGhi = await chamCongRepository.layBanGhiTheoNgay(hoSo.id, ngay, ketNoi, true);
    // D8: Hỗ trợ chốt ca làm qua đêm (sau 00:00 đến 06:00 sáng hôm sau) cho bản ghi hôm qua còn mở
    if (!banGhi && gioHienTaiStr <= '06:00:00') {
      const homQua = congNgay(ngay, -1);
      const banGhiHomQua = await chamCongRepository.layBanGhiTheoNgay(hoSo.id, homQua, ketNoi, true);
      if (banGhiHomQua && !banGhiHomQua.gioRa) {
        await chanThangDaChot(homQua, ketNoi);
        banGhi = banGhiHomQua;
        ngayChot = homQua;
        gioRa = banGhiHomQua.gioVao > '23:59:00' ? '23:59:59' : '23:59:00';
        canhBao =
          'Đã chốt giờ ra ngày hôm qua lúc 23:59 (ca hành chính ghi nhận trong ngày đến 23:59). Phần làm sau 00:00 hệ thống không tự ghi nhận, vui lòng báo quản lý và HR. Đừng quên check-in khi bắt đầu ca hôm nay.';
      }
    }
    if (!banGhi) throw new LoiUngDung(409, 'Hôm nay bạn chưa check-in');
    if (banGhi.gioRa)
      throw new LoiUngDung(409, `Hôm nay bạn đã check-out lúc ${banGhi.gioRa.slice(0, 5)}, cần sửa giờ thì gửi yêu cầu điều chỉnh`);
    const donNghiNgay = await chamCongRepository.layDonNghiDaDuyetTheoNgay(hoSo.id, ngayChot, ketNoi);
    const chiSo = tinhChiSoCongCoDonNghi(ngayChot, banGhi.gioVao, gioRa, donNghiNgay);
    const trangThai = chiSo.soGioLamThemOT > 0 ? 'CHO_DUYET_OT' : banGhi.trangThai;
    await chamCongRepository.capNhatBanGhi(banGhi.id, { gioRa, ...chiSo, trangThai }, ketNoi);
    const kq = await chamCongRepository.layBanGhiTheoId(banGhi.id, ketNoi);
    return canhBao ? { ...kq, canhBao } : kq;
  });
}

// OT bị từ chối: giờ OT về 0, trạng thái HOP_LE nên nhìn như chưa từng làm thêm -> gắn lại lý do từ nhật ký cho chính chủ thấy.
// Ngày đã điều chỉnh lại sau đó (DA_DIEU_CHINH, CHO_DUYET_OT hoặc có OT đã duyệt) thì không còn áp dụng.
async function ganLyDoTuChoiOt(items, maNhanVien) {
  if (!items.some((b) => b.trangThai === 'HOP_LE' && b.gioRa && !b.soGioLamThemOT)) return items;
  const cacChiTiet = await nhatKyRepository.layChiTietTheoNhanVien(HANH_DONG_TU_CHOI_OT, maNhanVien);
  const lyDoTheoId = new Map(cacChiTiet.map(docLyDoTuChoiOt).map((d) => [d?.id, d?.lyDo]));
  return items.map((b) =>
    b.trangThai === 'HOP_LE' && !b.soGioLamThemOT && lyDoTheoId.has(b.id) ? { ...b, lyDoTuChoiOt: lyDoTheoId.get(b.id) } : b,
  );
}

async function layCongTheoThang({ id: nhanVienId, maNhanVien }, thang) {
  const { tuNgay, denNgay } = khoangNgayCuaThang(thang);
  const items = await ganLyDoTuChoiOt(await chamCongRepository.layBanGhiTrongKhoang(nhanVienId, tuNgay, denNgay), maNhanVien);
  const chot = await chamCongRepository.layThongTinChot(thang);
  return {
    thang,
    soNgayCongChuan: demNgayCongChuan(thang),
    daChot: Boolean(chot),
    chot,
    items,
    tongHop: tongHopCong(items),
    tranLamThemThang: THAM_SO_LAM_THEM.toiDaThang,
  };
}

async function layCuaToi(nguoiDung, thang = thangCua(ngayHomNay())) {
  canHoSo(nguoiDung);
  return layCongTheoThang(await nhanVienRepository.layTheoId(nguoiDung.nhanVienId), thang);
}

// ===================== Bảng công tháng & chốt công =====================

async function layBangCong(nguoiDung, { thang = thangCua(ngayHomNay()), phongBanId, tuKhoa, trang, kichThuoc, kemTong = true }) {
  const { tuNgay, denNgay } = khoangNgayCuaThang(thang);
  const { items, tongSo, tongToanBo } = await chamCongRepository.layBangCongThang({
    tuNgay,
    denNgay,
    homNay: ngayHomNay(),
    phamViPhongBanIds: await layPhamVi(nguoiDung),
    phongBanId,
    tuKhoa,
    viTri: (trang - 1) * kichThuoc,
    soLuong: kichThuoc,
    kemTong,
  });
  const chot = await chamCongRepository.layThongTinChot(thang);
  return {
    thang,
    soNgayCongChuan: demNgayCongChuan(thang),
    daChot: Boolean(chot),
    chot,
    // null khi kemTong = false (giao diện giữ tổng của lần tải trước)
    tongToanBo,
    items,
    phanTrang: { trang, kichThuoc, tongSo },
  };
}

// Chi tiết công từng ngày của một nhân viên: chính chủ, HR, giamDoc, quanLy (PM)
async function layCongNhanVien(nguoiDung, nhanVienId, thang = thangCua(ngayHomNay())) {
  const hoSo = await nhanVienRepository.layTheoId(nhanVienId);
  if (!hoSo) throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
  let duocXem = nguoiDung.nhanVienId === hoSo.id || xemToanCongTy(nguoiDung.vaiTro);
  if (!duocXem && nguoiDung.vaiTro.includes('quanLy')) {
    duocXem = (await layPhamVi(nguoiDung)).includes(hoSo.phongBanId);
  }
  // Ngoài phạm vi trả 404 như id không tồn tại: không để lộ id nào là hồ sơ có thật
  if (!duocXem) throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
  const cong = await layCongTheoThang(hoSo, thang);
  const duyetDuocOt = !cong.daChot && (await coQuyenDuyetOt(nguoiDung, hoSo));
  const xuLyDuocThieuCheckOut =
    !cong.daChot && Boolean(nguoiDung.nhanVienId) && nguoiDung.vaiTro.includes('HR') && nguoiDung.nhanVienId !== hoSo.id;
  return {
    nhanVien: { id: hoSo.id, maNhanVien: hoSo.maNhanVien, hoVaTen: hoSo.hoVaTen, tenPhongBan: hoSo.tenPhongBan },
    ...cong,
    items: cong.items.map((b) => ({
      ...b,
      duocDuyetOt: duyetDuocOt && b.trangThai === 'CHO_DUYET_OT',
      duocXuLyThieuCheckOut: xuLyDuocThieuCheckOut && !b.gioRa && b.ngayChamCong < ngayHomNay(),
    })),
  };
}

// Cùng quy tắc với duyetOt (chỉ để giao diện biết dòng nào bấm được; duyetOt vẫn kiểm lại trong transaction)
async function coQuyenDuyetOt(nguoiDung, hoSo) {
  if (!nguoiDung.nhanVienId) return false;
  const laGiamDoc = nguoiDung.vaiTro.includes('giamDoc');
  if (nguoiDung.nhanVienId === hoSo.id) {
    return laGiamDoc && (await nghiPhepRepository.demGiamDocHoatDongKhac(nguoiDung.nhanVienId)) === 0;
  }
  if (laGiamDoc) return true;
  if (!nguoiDung.vaiTro.includes('quanLy')) return false;
  return (await phongBanRepository.layPhongBanQuanLy(nguoiDung.nhanVienId)).includes(hoSo.phongBanId);
}

function layDanhSachThangDaChot() {
  return chamCongRepository.layDanhSachThangDaChot();
}

// Chốt công tháng (HR): chỉ tháng đã kết thúc, không còn yêu cầu điều chỉnh chờ duyệt.
// Sau khi chốt, tháng đó bị chặn chấm công/gửi/duyệt điều chỉnh (409) và là điều kiện để lập bảng lương.
async function chotCong(nguoiDung, thang, diaChiIP) {
  canHoSo(nguoiDung);
  if (thang >= thangCua(ngayHomNay())) throw new LoiUngDung(409, 'Chỉ được chốt công tháng đã kết thúc');
  const ngayVaoLamSomNhat = await chamCongRepository.layNgayVaoLamSomNhat();
  if (!ngayVaoLamSomNhat || thang < thangCua(ngayVaoLamSomNhat)) {
    throw new LoiUngDung(409, 'Tháng này trước khi công ty có nhân viên, không cần chốt công');
  }
  const { tuNgay, denNgay } = khoangNgayCuaThang(thang);
  await chayTransaction(async (ketNoi) => {
    await chamCongRepository.khoaTatCaNhanVien(ketNoi);
    if (await chamCongRepository.layThongTinChot(thang, ketNoi)) throw new LoiUngDung(409, `Công tháng ${thang} đã được chốt trước đó`);
    const soChoDuyet = await chamCongRepository.demYeuCauChoDuyetTrongKhoang(tuNgay, denNgay, ketNoi);
    if (soChoDuyet > 0) {
      throw new LoiUngDung(409, `Tháng ${thang} còn ${soChoDuyet} yêu cầu điều chỉnh công chờ duyệt, cần xử lý trước khi chốt`);
    }
    // Đơn nghỉ chờ duyệt trong tháng không duyệt được sau khi chốt -> bảng công/lương thiếu ngày nghỉ
    const donChoDuyet = await nghiPhepRepository.layDonChoDuyetTrongKhoang(tuNgay, denNgay, ketNoi);
    if (donChoDuyet.length > 0) {
      const danhSach = donChoDuyet
        .slice(0, 5)
        .map((d) => `${d.maDon} (${d.maNhanVien})`)
        .join(', ');
      throw new LoiUngDung(
        409,
        `Tháng ${thang} còn ${donChoDuyet.length} đơn nghỉ phép chờ duyệt: ${danhSach}${donChoDuyet.length > 5 ? ', ...' : ''}. Cần duyệt, từ chối hoặc người gửi hủy trước khi chốt`,
      );
    }
    // Ngày thiếu check-out bị khóa ở 0 giờ công sau khi chốt -> lương sai, bắt buộc xử lý trước
    const soThieuCheckOut = await chamCongRepository.demNgayThieuCheckOutTrongKhoang(tuNgay, denNgay, ketNoi);
    if (soThieuCheckOut > 0) {
      throw new LoiUngDung(
        409,
        `Tháng ${thang} còn ${soThieuCheckOut} ngày công thiếu check-out, cần nhân viên gửi điều chỉnh hoặc HR xử lý trước khi chốt`,
      );
    }
    const soChoDuyetOt = await chamCongRepository.demNgayChoDuyetOtTrongKhoang(tuNgay, denNgay, ketNoi);
    if (soChoDuyetOt > 0) {
      throw new LoiUngDung(409, `Tháng ${thang} còn ${soChoDuyetOt} ngày làm thêm (OT) chờ duyệt, cần duyệt hoặc từ chối trước khi chốt`);
    }
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, HANH_DONG_CHOT_CONG.CHOT, diaChiIP ?? null, chiTietChotCong(thang), ketNoi);
  });
  return { thang, chot: await chamCongRepository.layThongTinChot(thang) };
}

// Mở lại chốt công tháng (HR): chỉ khi tháng đó đang chốt và chưa lập bảng lương
async function moChotCong(nguoiDung, thang, diaChiIP, lyDo) {
  canHoSo(nguoiDung);
  const [namSo, thangSo] = thang.split('-').map(Number);
  const lyDoSach = typeof lyDo === 'string' ? lyDo.trim() : '';
  await chayTransaction(async (ketNoi) => {
    await chamCongRepository.khoaTatCaNhanVien(ketNoi);
    if (!(await chamCongRepository.layThongTinChot(thang, ketNoi))) {
      throw new LoiUngDung(409, `Công tháng ${thang} chưa được chốt`);
    }
    const bang = await chamCongRepository.coBangLuongThang(thangSo, namSo, ketNoi);
    if (bang) {
      if (bang.trangThai === 'DA_DUYET') {
        throw new LoiUngDung(409, `Tháng ${thang} đã có bảng lương ${bang.maBangLuong} đã duyệt, không thể mở lại chốt công`);
      }
      if (bang.trangThai === 'CHO_DUYET') {
        throw new LoiUngDung(
          409,
          `Tháng ${thang} đã có bảng lương ${bang.maBangLuong} đang chờ duyệt, cần trả lại về bản nháp và xóa trước khi mở chốt công`,
        );
      }
      throw new LoiUngDung(409, `Tháng ${thang} đã có bảng lương ${bang.maBangLuong}, cần xóa bảng lương nháp trước khi mở chốt công`);
    }
    if (!lyDoSach) throw new LoiUngDung(400, 'Lý do mở chốt công không được để trống');
    const chiTiet = chiTietChotCong(thang, lyDoSach).slice(0, 1000);
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, HANH_DONG_CHOT_CONG.MO_CHOT, diaChiIP ?? null, chiTiet, ketNoi);
  });
  return { thang, daChot: false };
}

// HR xử lý ngày thiếu check-out (tránh dead-end chốt công khi nhân viên nghỉ việc/tạm nghỉ quên check-out)
async function xuLyThieuCheckOut(nguoiDung, id, { gioRa, khongHopLe = false, lyDo }, diaChiIP) {
  canHoSo(nguoiDung);
  // Chuỗi "false" là truthy: không kiểm kiểu thì chốt giờ ra bình thường lại thành 0 giờ công
  if (typeof khongHopLe !== 'boolean') throw new LoiUngDung(400, 'Đánh dấu không hợp lệ (khongHopLe) phải là true hoặc false');
  if (!lyDo) throw new LoiUngDung(400, 'Lý do xử lý không được để trống');
  const gioRaChuan = chuanHoaGio(gioRa);
  if (!khongHopLe && !gioRaChuan) {
    throw new LoiUngDung(400, 'Cần nhập giờ ra hoặc chọn đánh dấu không hợp lệ (0 giờ công)');
  }
  const banGhiBanDau = await chamCongRepository.layBanGhiTheoId(id);
  if (!banGhiBanDau) throw new LoiUngDung(404, 'Không tìm thấy bản ghi chấm công');
  if (banGhiBanDau.nhanVienId === nguoiDung.nhanVienId) {
    throw new LoiUngDung(403, 'Không được tự xử lý bản ghi chấm công của chính mình');
  }
  await chayTransaction(async (ketNoi) => {
    await khoaNhanVienTonTai(banGhiBanDau.nhanVienId, ketNoi);
    const banGhi = await chamCongRepository.layBanGhiTheoId(id, ketNoi);
    if (!banGhi) throw new LoiUngDung(404, 'Không tìm thấy bản ghi chấm công');
    await chanThangDaChot(banGhi.ngayChamCong, ketNoi);
    const khoa = await chamCongRepository.layBanGhiTheoNgay(banGhi.nhanVienId, banGhi.ngayChamCong, ketNoi, true);
    if (!khoa || khoa.id !== banGhi.id) throw new LoiUngDung(404, 'Không tìm thấy bản ghi chấm công');
    if (khoa.ngayChamCong >= ngayHomNay()) throw new LoiUngDung(409, 'Chỉ xử lý thiếu check-out cho các ngày trước hôm nay');
    if (khoa.gioRa) throw new LoiUngDung(409, 'Bản ghi này đã có giờ ra');

    let capNhat;
    if (khongHopLe) {
      capNhat = { gioRa: khoa.gioVao, soGioLamThucTe: 0, soGioLamThemOT: 0, diMuon: khoa.diMuon, veSom: false, trangThai: 'DA_DIEU_CHINH' };
    } else {
      if (gioRaChuan <= khoa.gioVao) throw new LoiUngDung(400, 'Giờ ra phải sau giờ vào');
      const donNghiNgay = await chamCongRepository.layDonNghiDaDuyetTheoNgay(khoa.nhanVienId, khoa.ngayChamCong, ketNoi);
      const chiSo = tinhChiSoCongCoDonNghi(khoa.ngayChamCong, khoa.gioVao, gioRaChuan, donNghiNgay);
      const trangThai = chiSo.soGioLamThemOT > 0 ? 'CHO_DUYET_OT' : 'DA_DIEU_CHINH';
      capNhat = { gioRa: gioRaChuan, ...chiSo, trangThai };
    }
    await chamCongRepository.capNhatBanGhi(id, capNhat, ketNoi);
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'XU_LY_THIEU_CHECK_OUT',
      diaChiIP ?? null,
      `BanGhi #${id} (${khoa.ngayChamCong}): ${khongHopLe ? '0h không hợp lệ' : `gioRa=${gioRaChuan}`}. ${lyDo}`.slice(0, 1000),
      ketNoi,
    );
  });
  return chamCongRepository.layBanGhiTheoId(id);
}

// Các trần làm thêm (THAM_SO_LAM_THEM) bị vượt nếu tính cả ngày đang duyệt; gọi sau khi bản ghi đã chuyển sang đã duyệt
async function timTranLamThemBiVuot({ nhanVienId, ngayChamCong, soGioLamThemOT }, ketNoi) {
  const ts = THAM_SO_LAM_THEM;
  const { tuNgay, denNgay } = khoangNgayCuaThang(thangCua(ngayChamCong));
  const nam = ngayChamCong.slice(0, 4);
  const gioThang = await chamCongRepository.tongGioOtDaDuyet(nhanVienId, tuNgay, denNgay, ketNoi);
  const gioNam = await chamCongRepository.tongGioOtDaDuyet(nhanVienId, `${nam}-01-01`, `${nam}-12-31`, ketNoi);
  const tranNgay = laNgayNghiChung(ngayChamCong) ? ts.toiDaNgayNghi : ts.toiDaNgayThuong;
  return [
    [`trong ngày ${soGioLamThemOT}/${tranNgay} giờ`, soGioLamThemOT > tranNgay],
    [`trong tháng ${gioThang}/${ts.toiDaThang} giờ`, gioThang > ts.toiDaThang],
    [`trong năm ${gioNam}/${ts.toiDaNam} giờ`, gioNam > ts.toiDaNam],
  ]
    .filter(([, vuot]) => vuot)
    .map(([noiDung]) => noiDung);
}

// Duyệt / từ chối làm thêm giờ (OT): giamDoc toàn công ty, quanLy phòng mình, không tự duyệt
// Lỗi 1 (rà soát đợt 2): nếu chỉ còn 1 giamDoc hoạt động duy nhất thì cho phép tự xử lý OT của chính mình để không kẹt chốt công
async function duyetOt(nguoiDung, id, { chapNhan, lyDo }, diaChiIP) {
  canHoSo(nguoiDung);
  if (typeof chapNhan !== 'boolean') throw new LoiUngDung(400, 'Thiếu quyết định duyệt OT (chapNhan: true/false)');
  if (!chapNhan && !lyDo) throw new LoiUngDung(400, 'Cần nhập lý do khi từ chối làm thêm giờ');
  const banGhiBanDau = await chamCongRepository.layBanGhiTheoId(id);
  if (!banGhiBanDau) throw new LoiUngDung(404, 'Không tìm thấy bản ghi chấm công');
  const laCuaMinh = banGhiBanDau.nhanVienId === nguoiDung.nhanVienId;
  if (laCuaMinh && !nguoiDung.vaiTro.includes('giamDoc')) {
    throw new LoiUngDung(403, 'Không được tự duyệt làm thêm giờ của chính mình');
  }
  const canhBao = await chayTransaction(async (ketNoi) => {
    const hoSo = await khoaNhanVienTonTai(banGhiBanDau.nhanVienId, ketNoi);
    const banGhi = await chamCongRepository.layBanGhiTheoId(id, ketNoi);
    if (!banGhi) throw new LoiUngDung(404, 'Không tìm thấy bản ghi chấm công');
    let tuDuyetGiamDocDuyNhat = false;
    if (laCuaMinh) {
      const soGiamDocKhac = await nghiPhepRepository.demGiamDocHoatDongKhac(nguoiDung.nhanVienId, ketNoi);
      if (soGiamDocKhac > 0) {
        throw new LoiUngDung(403, 'Không được tự duyệt làm thêm giờ của chính mình');
      }
      tuDuyetGiamDocDuyNhat = true;
    } else {
      // Chỉ giamDoc có phạm vi toàn công ty khi duyệt OT; tài khoản kiêm HR + quanLy vẫn chỉ duyệt trong phòng ban mình phụ trách
      const phamVi = nguoiDung.vaiTro.includes('giamDoc')
        ? null
        : await phongBanRepository.layPhongBanQuanLy(nguoiDung.nhanVienId ?? 0, ketNoi);
      if (phamVi && !phamVi.includes(hoSo.phongBanId)) {
        throw new LoiUngDung(403, 'Bạn chỉ được duyệt OT cho nhân viên thuộc phòng ban mình phụ trách');
      }
    }
    await chanThangDaChot(banGhi.ngayChamCong, ketNoi);
    const khoa = await chamCongRepository.layBanGhiTheoNgay(banGhi.nhanVienId, banGhi.ngayChamCong, ketNoi, true);
    if (!khoa || khoa.trangThai !== 'CHO_DUYET_OT') {
      throw new LoiUngDung(409, 'Bản ghi này không ở trạng thái chờ duyệt OT');
    }
    const capNhat = chapNhan ? { trangThai: 'HOP_LE' } : { soGioLamThemOT: 0, trangThai: 'HOP_LE' };
    await chamCongRepository.capNhatBanGhi(id, capNhat, ketNoi);
    const vuotTran = chapNhan ? await timTranLamThemBiVuot(khoa, ketNoi) : [];
    const ghiChuVuotTran = vuotTran.length ? ` [vượt trần: ${vuotTran.join('; ')}]` : '';
    const ghiChuTuDuyet = tuDuyetGiamDocDuyNhat ? ' (tự duyệt: không còn giám đốc khác)' : '';
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      chapNhan ? 'DUYET_OT' : HANH_DONG_TU_CHOI_OT,
      diaChiIP ?? null,
      chiTietDuyetOt(id, hoSo.maNhanVien, khoa.ngayChamCong, khoa.soGioLamThemOT, `${ghiChuTuDuyet}${ghiChuVuotTran}`, lyDo).slice(0, 1000),
      ketNoi,
    );
    return vuotTran.length ? `Đã duyệt nhưng vượt trần làm thêm giờ (Điều 107 Bộ luật Lao động 2019): ${vuotTran.join('; ')}` : null;
  });
  const kq = await chamCongRepository.layBanGhiTheoId(id);
  return canhBao ? { ...kq, canhBao } : kq;
}

// OT của người dùng duyệt được: giamDoc toàn công ty, quanLy phòng mình; của mình thì chỉ giamDoc duy nhất còn hoạt động
// (cùng quy tắc duyetOt). Trả số ngày OT chờ duyệt và tháng cũ nhất để chuông mở đúng tháng.
async function demOtChoDuyet(nguoiDung) {
  const laGiamDoc = nguoiDung.vaiTro.includes('giamDoc');
  const duocTuDuyet = laGiamDoc && (await nghiPhepRepository.demGiamDocHoatDongKhac(nguoiDung.nhanVienId)) === 0;
  return chamCongRepository.demOtChoDuyet({
    phamViPhongBanIds: laGiamDoc ? null : await phongBanRepository.layPhongBanQuanLy(nguoiDung.nhanVienId),
    boQuaNhanVienId: duocTuDuyet ? null : nguoiDung.nhanVienId,
  });
}

// ===================== Yêu cầu điều chỉnh công =====================

// Luật dữ liệu yêu cầu điều chỉnh công: route dùng làm middleware, service kiểm tra lại cho mọi nguồn gọi
// (form và Trợ lý AI tạo đơn) để không bỏ sót định dạng ngày/giờ, độ dài lý do.
const LUAT_TAO_YEU_CAU = {
  ngayCanDieuChinh: { nhan: 'Ngày cần điều chỉnh', batBuoc: true, kieu: 'ngay' },
  gioVaoDeXuat: { nhan: 'Giờ vào đề xuất', kieu: 'gio' },
  gioRaDeXuat: { nhan: 'Giờ ra đề xuất', kieu: 'gio' },
  lyDoGiaiTrinh: { nhan: 'Lý do giải trình', batBuoc: true, toiThieu: 5, toiDa: 1000 },
};

// Lỗi 3 (rà soát đợt 2): nhân viên đang TAM_NGHI/DA_NGHI_VIEC chỉ được điều chỉnh công cho ngày quá khứ trước thời điểm nghỉ
async function chanDieuChinhTrongThoiGianNghi(hoSo, ngayCanDieuChinh, ketNoi) {
  if (!TRANG_THAI_KHONG_CHAM_CONG.includes(hoSo.trangThaiLamViec)) return;
  if (ngayCanDieuChinh >= ngayHomNay()) {
    throw new LoiUngDung(409, 'Nhân viên đang tạm nghỉ hoặc đã nghỉ việc, không thể điều chỉnh công cho ngày hôm nay');
  }
  const nk = await nhatKyRepository.layChiTietHanhDongGanNhat(
    HANH_DONG_DOI_TRANG_THAI_LAM_VIEC,
    mauTimDoiTrangThai(hoSo.maNhanVien),
    ketNoi,
  );
  const trangThaiDich = nk?.chiTiet?.match(/ -> ([A-Z_]+)/)?.[1];
  const ngayChuyen = trangThaiDich === hoSo.trangThaiLamViec && nk?.thoiGianTao ? String(nk.thoiGianTao).slice(0, 10) : null;
  if (ngayChuyen && ngayCanDieuChinh >= ngayChuyen) {
    throw new LoiUngDung(409, 'Nhân viên đang tạm nghỉ hoặc đã nghỉ việc, không thể điều chỉnh công cho ngày trong thời gian nghỉ');
  }
}

async function taoYeuCau(nguoiDung, duLieu) {
  const { ngayCanDieuChinh, gioVaoDeXuat, gioRaDeXuat, lyDoGiaiTrinh } = kiemTraDoiTuong(LUAT_TAO_YEU_CAU, {
    ngayCanDieuChinh: duLieu?.ngayCanDieuChinh,
    gioVaoDeXuat: duLieu?.gioVaoDeXuat,
    gioRaDeXuat: duLieu?.gioRaDeXuat,
    lyDoGiaiTrinh: duLieu?.lyDoGiaiTrinh,
  });
  const gioVao = chuanHoaGio(gioVaoDeXuat);
  const gioRa = chuanHoaGio(gioRaDeXuat);
  if (!gioVao && !gioRa) throw new LoiUngDung(400, 'Cần đề xuất ít nhất giờ vào hoặc giờ ra');
  const { ngay: homNay, gio: gioMayChu } = bayGio();
  if (ngayCanDieuChinh > homNay) throw new LoiUngDung(400, 'Không thể điều chỉnh công cho ngày trong tương lai');
  if (ngayCanDieuChinh === homNay && [gioVao, gioRa].some((gio) => gio && gio > gioMayChu)) {
    throw new LoiUngDung(400, 'Giờ đề xuất không được sau thời điểm hiện tại');
  }

  const id = await chayTransaction(async (ketNoi) => {
    canHoSo(nguoiDung);
    const hoSo = await khoaNhanVienTonTai(nguoiDung.nhanVienId, ketNoi);
    if (ngayCanDieuChinh < hoSo.ngayVaoLam) throw new LoiUngDung(400, 'Ngày cần điều chỉnh trước ngày vào làm');
    await chanDieuChinhTrongThoiGianNghi(hoSo, ngayCanDieuChinh, ketNoi);
    await chanThangDaChot(ngayCanDieuChinh, ketNoi);
    const donNghiNgay = await chamCongRepository.layDonNghiDaDuyetTheoNgay(hoSo.id, ngayCanDieuChinh, ketNoi);
    if (donNghiNgay.reduce((s, d) => s + Number(d.soNgayNghi || 0), 0) >= 1) {
      const maCacDon = donNghiNgay.map((d) => d.maDon).join(', ');
      throw new LoiUngDung(409, `Ngày ${ngayCanDieuChinh} đã có đơn nghỉ phép cả ngày (${maCacDon}) đã duyệt, không thể điều chỉnh công`);
    }
    if (await chamCongRepository.timYeuCauChoDuyetTheoNgay(hoSo.id, ngayCanDieuChinh, ketNoi)) {
      throw new LoiUngDung(409, 'Ngày này đã có yêu cầu điều chỉnh đang chờ duyệt');
    }
    const banGhi = await chamCongRepository.layBanGhiTheoNgay(hoSo.id, ngayCanDieuChinh, ketNoi, true);
    const gioVaoMoi = gioVao ?? banGhi?.gioVao;
    const gioRaMoi = gioRa ?? banGhi?.gioRa;
    if (!gioVaoMoi) throw new LoiUngDung(400, 'Ngày này chưa có bản ghi chấm công nên cần đề xuất giờ vào');
    // Lỗi 2 (rà soát đợt 2): ngày quá khứ phải có đủ giờ vào và giờ ra, tránh sinh bản ghi thiếu check-out chặn chốt công
    if (ngayCanDieuChinh < homNay && !gioRaMoi) {
      throw new LoiUngDung(400, 'Điều chỉnh công cho ngày trước hôm nay cần có đủ giờ vào và giờ ra');
    }
    if (gioRaMoi && gioRaMoi <= gioVaoMoi) throw new LoiUngDung(400, 'Giờ ra phải sau giờ vào');
    if (banGhi && gioVaoMoi === banGhi.gioVao && gioRaMoi === banGhi.gioRa) {
      throw new LoiUngDung(400, 'Giờ đề xuất trùng với bản ghi chấm công hiện tại');
    }
    return chamCongRepository.themYeuCau(
      {
        banGhiChamCongId: banGhi?.id,
        nhanVienId: hoSo.id,
        ngayCanDieuChinh,
        gioVaoDeXuat: gioVao,
        gioRaDeXuat: gioRa,
        lyDoGiaiTrinh: lyDoGiaiTrinh.trim(),
      },
      ketNoi,
    );
  });
  return chamCongRepository.layYeuCauTheoId(id);
}

function themQuyenDuyet(nguoiDung, yeuCau) {
  return {
    ...yeuCau,
    duocDuyet: Boolean(nguoiDung.nhanVienId) && yeuCau.trangThai === 'CHO_DUYET' && yeuCau.nhanVienId !== nguoiDung.nhanVienId,
  };
}

async function layYeuCauCuaToi(nguoiDung, boLoc) {
  canHoSo(nguoiDung);
  return layDanhSachYeuCauTheoBoLoc({ ...boLoc, nhanVienId: nguoiDung.nhanVienId }, (yc) => ({ ...yc, duocDuyet: false }));
}

async function layDanhSachYeuCau(nguoiDung, { chiDuocDuyet, ...boLoc }) {
  if (chiDuocDuyet && !nguoiDung.nhanVienId) {
    return { items: [], phanTrang: { trang: boLoc.trang, kichThuoc: boLoc.kichThuoc, tongSo: 0 } };
  }
  const phamViPhongBanIds = await layPhamVi(nguoiDung);
  // Rà soát B5: chỉ yêu cầu CHO_DUYET duyệt được (cùng quy tắc duocDuyet: không phải của mình), lọc bằng SQL
  const locDuyet = chiDuocDuyet ? { trangThai: 'CHO_DUYET', boQuaNhanVienId: nguoiDung.nhanVienId } : {};
  return layDanhSachYeuCauTheoBoLoc({ ...boLoc, ...locDuyet, phamViPhongBanIds }, (yc) => themQuyenDuyet(nguoiDung, yc));
}

// Đếm yêu cầu CHO_DUYET người dùng duyệt được (cùng phạm vi + quy tắc duocDuyet: không phải của mình) bằng COUNT
async function demYeuCauChoDuyet(nguoiDung) {
  if (!nguoiDung.nhanVienId) return 0;
  const phamViPhongBanIds = await layPhamVi(nguoiDung);
  return chamCongRepository.demYeuCau({ trangThai: 'CHO_DUYET', boQuaNhanVienId: nguoiDung.nhanVienId, phamViPhongBanIds });
}

async function layDanhSachYeuCauTheoBoLoc({ thang, trang, kichThuoc, ...boLoc }, chuyenDoi) {
  const khoang = thang ? khoangNgayCuaThang(thang) : {};
  const { items, tongSo } = await chamCongRepository.layDanhSachYeuCau({
    ...boLoc,
    tuNgay: khoang.tuNgay,
    denNgay: khoang.denNgay,
    viTri: (trang - 1) * kichThuoc,
    soLuong: kichThuoc,
  });
  return { items: items.map(chuyenDoi), phanTrang: { trang, kichThuoc, tongSo } };
}

// Quyền duyệt (docs/phan-quyen.md mục 5): giamDoc, HR toàn công ty; quanLy phòng mình; không ai tự duyệt
async function kiemTraQuyenDuyet(nguoiDung, id) {
  const yeuCau = await chamCongRepository.layYeuCauTheoId(id);
  if (!yeuCau) throw new LoiUngDung(404, 'Không tìm thấy yêu cầu điều chỉnh công');
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Tài khoản chưa có hồ sơ nhân viên nên không thể duyệt');
  if (yeuCau.nhanVienId === nguoiDung.nhanVienId) {
    throw new LoiUngDung(403, 'Bạn không được tự duyệt yêu cầu điều chỉnh công của chính mình');
  }
  const phamVi = await layPhamVi(nguoiDung);
  if (phamVi && !phamVi.includes(yeuCau.phongBanId)) {
    throw new LoiUngDung(403, 'Bạn chỉ được duyệt yêu cầu của nhân viên thuộc phòng ban mình phụ trách');
  }
  return yeuCau;
}

// Kiểm tra lại phạm vi trên hồ sơ đã khóa: nhân viên có thể vừa bị điều chuyển sau lần kiểm tra ngoài transaction
async function khoaYeuCauChoDuyet(nguoiDung, id, nhanVienId, ketNoi) {
  const hoSo = await khoaNhanVienTonTai(nhanVienId, ketNoi);
  const phamVi = await layPhamVi(nguoiDung, ketNoi);
  if (phamVi && !phamVi.includes(hoSo.phongBanId)) {
    throw new LoiUngDung(403, 'Bạn chỉ được duyệt yêu cầu của nhân viên thuộc phòng ban mình phụ trách');
  }
  const yeuCau = await chamCongRepository.khoaYeuCau(id, ketNoi);
  if (!yeuCau) throw new LoiUngDung(404, 'Không tìm thấy yêu cầu điều chỉnh công');
  if (yeuCau.trangThai !== 'CHO_DUYET') throw new LoiUngDung(409, 'Yêu cầu này đã được xử lý trước đó');
  return { yeuCau, hoSo };
}

// Duyệt: transaction cập nhật/tạo banghichamcong theo giờ đề xuất (tính lại chỉ số) + chuyển yêu cầu DA_DUYET
async function duyetYeuCau(nguoiDung, id, diaChiIP) {
  const { nhanVienId, maNhanVien } = await kiemTraQuyenDuyet(nguoiDung, id);
  await chayTransaction(async (ketNoi) => {
    const { yeuCau, hoSo } = await khoaYeuCauChoDuyet(nguoiDung, id, nhanVienId, ketNoi);
    await chanDieuChinhTrongThoiGianNghi(hoSo, yeuCau.ngayCanDieuChinh, ketNoi);
    await chanThangDaChot(yeuCau.ngayCanDieuChinh, ketNoi);
    const donNghiNgay = await chamCongRepository.layDonNghiDaDuyetTheoNgay(nhanVienId, yeuCau.ngayCanDieuChinh, ketNoi);
    if (donNghiNgay.reduce((s, d) => s + Number(d.soNgayNghi || 0), 0) >= 1) {
      const maCacDon = donNghiNgay.map((d) => d.maDon).join(', ');
      throw new LoiUngDung(
        409,
        `Ngày ${yeuCau.ngayCanDieuChinh} đã có đơn nghỉ phép cả ngày (${maCacDon}) đã duyệt, không thể duyệt điều chỉnh công`,
      );
    }
    const banGhi = await chamCongRepository.layBanGhiTheoNgay(nhanVienId, yeuCau.ngayCanDieuChinh, ketNoi, true);
    // Bản ghi có thể đã thay đổi sau khi gửi yêu cầu (vd. đã check-out) nên kiểm tra lại trên dữ liệu đã khóa
    const gioVao = yeuCau.gioVaoDeXuat ?? banGhi?.gioVao;
    const gioRa = yeuCau.gioRaDeXuat ?? banGhi?.gioRa ?? null;
    if (!gioVao) throw new LoiUngDung(409, 'Ngày này không có giờ vào, không thể duyệt yêu cầu chỉ sửa giờ ra');
    if (yeuCau.ngayCanDieuChinh < ngayHomNay() && !gioRa) {
      throw new LoiUngDung(409, 'Điều chỉnh công cho ngày trước hôm nay cần có đủ giờ vào và giờ ra');
    }
    if (gioRa && gioRa <= gioVao) throw new LoiUngDung(409, 'Sau khi điều chỉnh giờ ra không sau giờ vào, không thể duyệt');
    const chiSo = tinhChiSoCongCoDonNghi(yeuCau.ngayCanDieuChinh, gioVao, gioRa, donNghiNgay);
    const trangThai = chiSo.soGioLamThemOT > 0 ? 'CHO_DUYET_OT' : 'DA_DIEU_CHINH';
    const truong = { gioVao, gioRa, ...chiSo, trangThai };
    let banGhiId = banGhi?.id;
    if (banGhi) {
      await chamCongRepository.capNhatBanGhi(banGhi.id, truong, ketNoi);
    } else {
      banGhiId = await chamCongRepository.themBanGhi({ nhanVienId, ngayChamCong: yeuCau.ngayCanDieuChinh, ...truong }, ketNoi);
    }
    await chamCongRepository.capNhatKetQuaDuyet(
      id,
      {
        trangThai: 'DA_DUYET',
        nguoiDuyetId: nguoiDung.nhanVienId,
        banGhiChamCongId: banGhiId,
      },
      ketNoi,
    );
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'DUYET_DIEU_CHINH_CONG',
      diaChiIP ?? null,
      `Yêu cầu #${id} của ${maNhanVien}`,
      ketNoi,
    );
  });
  return themQuyenDuyet(nguoiDung, await chamCongRepository.layYeuCauTheoId(id));
}

async function tuChoiYeuCau(nguoiDung, id, { lyDoTuChoi }, diaChiIP) {
  const { nhanVienId, maNhanVien } = await kiemTraQuyenDuyet(nguoiDung, id);
  await chayTransaction(async (ketNoi) => {
    const { yeuCau } = await khoaYeuCauChoDuyet(nguoiDung, id, nhanVienId, ketNoi);
    await chanThangDaChot(yeuCau.ngayCanDieuChinh, ketNoi);
    await chamCongRepository.capNhatKetQuaDuyet(
      id,
      {
        trangThai: 'TU_CHOI',
        nguoiDuyetId: nguoiDung.nhanVienId,
        lyDoTuChoi: lyDoTuChoi.trim(),
      },
      ketNoi,
    );
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'TU_CHOI_DIEU_CHINH_CONG',
      diaChiIP ?? null,
      `Yêu cầu #${id} của ${maNhanVien}`,
      ketNoi,
    );
  });
  return themQuyenDuyet(nguoiDung, await chamCongRepository.layYeuCauTheoId(id));
}

// M7: Nhân viên tự hủy yêu cầu điều chỉnh công của mình khi còn ở trạng thái CHO_DUYET
async function huyYeuCau(nguoiDung, id, diaChiIP) {
  canHoSo(nguoiDung);
  const ycBanDau = await chamCongRepository.layYeuCauTheoId(id);
  if (!ycBanDau || ycBanDau.nhanVienId !== nguoiDung.nhanVienId) {
    throw new LoiUngDung(404, 'Không tìm thấy yêu cầu điều chỉnh công của bạn');
  }
  await chayTransaction(async (ketNoi) => {
    await khoaNhanVienTonTai(nguoiDung.nhanVienId, ketNoi);
    const yeuCau = await chamCongRepository.khoaYeuCau(id, ketNoi);
    if (!yeuCau || yeuCau.nhanVienId !== nguoiDung.nhanVienId) {
      throw new LoiUngDung(404, 'Không tìm thấy yêu cầu điều chỉnh công của bạn');
    }
    if (yeuCau.trangThai !== 'CHO_DUYET') {
      throw new LoiUngDung(409, 'Chỉ hủy được yêu cầu đang chờ duyệt');
    }
    await chanThangDaChot(yeuCau.ngayCanDieuChinh, ketNoi);
    await chamCongRepository.capNhatKetQuaDuyet(id, { trangThai: 'DA_HUY', nguoiDuyetId: null }, ketNoi);
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, 'HUY_DIEU_CHINH_CONG', diaChiIP ?? null, `Yêu cầu #${id}`, ketNoi);
  });
  return themQuyenDuyet(nguoiDung, await chamCongRepository.layYeuCauTheoId(id));
}

module.exports = {
  LUAT_TAO_YEU_CAU,
  layHomNay,
  checkIn,
  checkOut,
  layCuaToi,
  layBangCong,
  layCongNhanVien,
  layDanhSachThangDaChot,
  chotCong,
  moChotCong,
  xuLyThieuCheckOut,
  duyetOt,
  taoYeuCau,
  layYeuCauCuaToi,
  layDanhSachYeuCau,
  demYeuCauChoDuyet,
  demOtChoDuyet,
  duyetYeuCau,
  tuChoiYeuCau,
  huyYeuCau,
};

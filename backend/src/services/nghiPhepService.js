const LoiUngDung = require('../utils/LoiUngDung');
const { chayTransaction } = require('../config/ketNoiCsdl');
const { THAM_SO_NGHI_PHEP } = require('../config/thamSoNghiepVu');
const nghiPhepRepository = require('../repositories/nghiPhepRepository');
const chamCongRepository = require('../repositories/chamCongRepository');
const nhanVienRepository = require('../repositories/nhanVienRepository');
const phongBanRepository = require('../repositories/phongBanRepository');
const nhatKyRepository = require('../repositories/nhatKyRepository');
const { congNgay, layNgayLamViec, tinhSoNgayNghi, layCacThang, tinhSoNgayPhepNam } = require('../utils/tinhNgayNghi');
const { tinhChiSoCongCoDonNghi } = require('../utils/tinhCong');
const { laNgayHopLe } = require('../middlewares/kiemTraDuLieu');
const { ngayHomNay, khoangNgayCuaThang } = require('../utils/ngayThang');
const { TRANG_THAI_LOAI_NGHI_PHEP } = require('../utils/trangThai');
const { tinhMucNgayNam, kiemTraVuotMucNam } = require('../utils/gioiHanNghiPhep');
const { HANH_DONG_DOI_TRANG_THAI_LAM_VIEC, mauTimDoiTrangThai } = require('../utils/mauNhatKy');

const TRANG_THAI_KHONG_NGHI_PHEP = ['TAM_NGHI', 'DA_NGHI_VIEC'];
const SO_NGAY_TOI_DA_CUA_O = 180; // S4: nâng trần lên 180 ngày cho loại nghỉ Thai sản (cột DECIMAL(4,1) chứa tới 999.9), bước 0.5 ngày

const namHienTai = () => Number(ngayHomNay().slice(0, 4));

function xemToanCongTy(vaiTro) {
  return vaiTro.includes('HR') || vaiTro.includes('giamDoc');
}

async function layPhamVi(nguoiDung, ketNoi) {
  if (xemToanCongTy(nguoiDung.vaiTro)) return null;
  return phongBanRepository.layPhongBanQuanLy(nguoiDung.nhanVienId ?? 0, ketNoi);
}

// Chuỗi không bắt buộc: null/rỗng -> null; không phải chuỗi -> 400 (tránh TypeError 500 khi gọi trim)
function layChuoiTuyChon(giaTri, nhan) {
  if (giaTri === undefined || giaTri === null) return null;
  if (typeof giaTri !== 'string') throw new LoiUngDung(400, `${nhan} phải là chuỗi ký tự`);
  return giaTri.trim() || null;
}

function canHoSo(nguoiDung) {
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Tài khoản chưa có hồ sơ nhân viên nên không thể dùng chức năng nghỉ phép');
}

// Khóa dòng nhân viên trước mọi bảng nghiệp vụ (quy ước thứ tự khóa ở chamCongRepository)
async function khoaNhanVienTonTai(nhanVienId, ketNoi) {
  await nhanVienRepository.khoaNhanVien(nhanVienId, ketNoi);
  const hoSo = await nhanVienRepository.layTheoId(nhanVienId, ketNoi);
  if (!hoSo) throw new LoiUngDung(404, 'Không tìm thấy hồ sơ nhân viên');
  return hoSo;
}

// Số ngày dạng DECIMAL(4,1) theo bước 0.5 (quỹ phép, số ngày tối đa của loại nghỉ)
function laySoNgay(giaTri, nhan) {
  const so = typeof giaTri === 'string' && giaTri.trim() !== '' ? Number(giaTri) : giaTri;
  if (typeof so !== 'number' || !Number.isFinite(so) || so < 0 || so > SO_NGAY_TOI_DA_CUA_O || (so * 2) % 1 !== 0) {
    throw new LoiUngDung(400, `${nhan} phải là số từ 0 đến ${SO_NGAY_TOI_DA_CUA_O}, bước 0.5 ngày`);
  }
  return so;
}

function layLogic(giaTri, nhan) {
  if (typeof giaTri !== 'boolean') throw new LoiUngDung(400, `${nhan} phải là true hoặc false`);
  return giaTri;
}

function layNam(giaTri, macDinh = namHienTai()) {
  if (giaTri === undefined || giaTri === '') return macDinh;
  if (!/^\d{4}$/.test(String(giaTri))) throw new LoiUngDung(400, 'Năm phải có dạng YYYY');
  return Number(giaTri);
}

// ===================== Chuỗi duyệt (docs/phan-quyen.md quy tắc 5) =====================

// Người duyệt dự kiến của đơn:
// 1. Đơn dài hơn N ngày (THAM_SO_NGHI_PHEP.soNgayChuyenGiamDoc) -> giamDoc.
// 2. Trưởng bộ phận phòng của người gửi; nếu phòng không có trưởng, người gửi chính là trưởng, hoặc trưởng
//    đang tạm nghỉ/đã nghỉ việc, trưởng không có vai trò quanLy (không duyệt được) hoặc phòng đã ngừng hoạt động
//    -> đi lên phòng ban cha (lặp lại).
// 3. Hết cây (phòng gốc) -> giamDoc (cấp cao nhất; giamDoc duyệt được mọi đơn trừ đơn của mình).
function xacDinhNguoiDuyet({ nhanVienId, phongBanId, soNgayNghi }, cayPhongBan) {
  if (soNgayNghi > THAM_SO_NGHI_PHEP.soNgayChuyenGiamDoc) return { loai: 'GIAM_DOC', lyDo: 'DON_DAI_NGAY' };
  const theoId = new Map(cayPhongBan.map((pb) => [pb.id, pb]));
  const daDi = new Set();
  let phong = theoId.get(phongBanId);
  while (phong && !daDi.has(phong.id)) {
    daDi.add(phong.id);
    const truongDuyetDuoc =
      phong.truongBoPhanId &&
      phong.truongBoPhanId !== nhanVienId &&
      phong.truongCoQuanLy &&
      phong.trangThai === 'DANG_HOAT_DONG' &&
      !TRANG_THAI_KHONG_NGHI_PHEP.includes(phong.trangThaiTruong);
    if (truongDuyetDuoc) {
      return {
        loai: 'TRUONG_BO_PHAN',
        nhanVienId: phong.truongBoPhanId,
        maNhanVien: phong.maTruong,
        hoVaTen: phong.tenTruong,
        phongBanId: phong.id,
      };
    }
    phong = theoId.get(phong.phongBanChaId);
  }
  return { loai: 'GIAM_DOC', lyDo: 'CAP_CAO_NHAT' };
}

// nguoiDung.tuDuyetDuoc: giamDoc khi công ty không còn giamDoc nào khác đang hoạt động (xem kemQuyenTuDuyet)
function duocDuyetDon(nguoiDung, don, nguoiDuyet) {
  if (don.trangThai !== 'CHO_DUYET' || !nguoiDung.nhanVienId) return false;
  if (don.nhanVienId === nguoiDung.nhanVienId) return Boolean(nguoiDung.tuDuyetDuoc);
  if (nguoiDung.vaiTro.includes('giamDoc')) return true;
  return nguoiDung.vaiTro.includes('quanLy') && nguoiDuyet.loai === 'TRUONG_BO_PHAN' && nguoiDuyet.nhanVienId === nguoiDung.nhanVienId;
}

// Rà soát A3: HR/giamDoc hủy được mọi đơn đã duyệt (trong phạm vi); quanLy chỉ hủy đơn do chính mình duyệt,
// không hủy được đơn Ban Giám đốc/HR đã duyệt. Không ai tự hủy đơn đã duyệt của chính mình.
function duocHuyDonDaDuyet(nguoiDung, don) {
  if (don.trangThai !== 'DA_DUYET' || !nguoiDung.nhanVienId || don.nhanVienId === nguoiDung.nhanVienId) return false;
  const vaiTro = nguoiDung.vaiTro ?? [];
  if (vaiTro.includes('HR') || vaiTro.includes('giamDoc')) return true;
  return vaiTro.includes('quanLy') && don.nguoiDuyetId === nguoiDung.nhanVienId;
}

function themThongTinDuyet(nguoiDung, don, cayPhongBan) {
  if (don.trangThai !== 'CHO_DUYET') {
    return { ...don, nguoiDuyetDuKien: null, duocDuyet: false, duocHuyDaDuyet: duocHuyDonDaDuyet(nguoiDung, don) };
  }
  const nguoiDuyet = xacDinhNguoiDuyet(don, cayPhongBan);
  return { ...don, nguoiDuyetDuKien: nguoiDuyet, duocDuyet: duocDuyetDon(nguoiDung, don, nguoiDuyet) };
}

function moTaNguoiDuyet(nguoiDuyet) {
  return nguoiDuyet.loai === 'GIAM_DOC' ? 'Ban Giám đốc' : `${nguoiDuyet.hoVaTen} (${nguoiDuyet.maNhanVien})`;
}

function kiemTraQuyenTrenDon(nguoiDung, don, cayPhongBan) {
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Tài khoản chưa có hồ sơ nhân viên nên không thể duyệt');
  if (don.nhanVienId === nguoiDung.nhanVienId && !nguoiDung.tuDuyetDuoc) {
    throw new LoiUngDung(403, 'Bạn không được tự duyệt đơn nghỉ phép của chính mình');
  }
  const nguoiDuyet = xacDinhNguoiDuyet(don, cayPhongBan);
  if (!duocDuyetDon(nguoiDung, { ...don, trangThai: 'CHO_DUYET' }, nguoiDuyet)) {
    throw new LoiUngDung(403, `Đơn này thuộc quyền duyệt của ${moTaNguoiDuyet(nguoiDuyet)}`);
  }
}

// Đơn của giamDoc đi lên cấp cao nhất là giamDoc khác; nếu không còn giamDoc nào khác đang hoạt động thì không ai
// duyệt được (đơn kẹt CHO_DUYET và chặn chốt công) -> cho chính giamDoc đó tự duyệt, có ghi nhật ký.
async function kemQuyenTuDuyet(nguoiDung, ketNoi) {
  if (!nguoiDung.vaiTro.includes('giamDoc') || !nguoiDung.nhanVienId) return { ...nguoiDung, tuDuyetDuoc: false };
  const soKhac = await nghiPhepRepository.demGiamDocHoatDongKhac(nguoiDung.nhanVienId, ketNoi);
  return { ...nguoiDung, tuDuyetDuoc: soKhac === 0 };
}

// ===================== Loại nghỉ phép (HR) =====================

function layDanhSachLoai(boLoc) {
  return nghiPhepRepository.layDanhSachLoai(boLoc);
}

async function themLoai(nguoiDung, body, diaChiIP) {
  const maLoai = body.maLoai.trim().toUpperCase();
  if (!/^[A-Z0-9_]{2,30}$/.test(maLoai)) throw new LoiUngDung(400, 'Mã loại chỉ gồm chữ in hoa, số, dấu gạch dưới (2-30 ký tự)');
  const loai = {
    maLoai,
    tenLoai: body.tenLoai.trim(),
    soNgayToiDa:
      body.soNgayToiDa === undefined || body.soNgayToiDa === '' || body.soNgayToiDa === null
        ? null
        : laySoNgay(body.soNgayToiDa, 'Số ngày tối đa'),
    coLuong: body.coLuong === undefined ? true : layLogic(body.coLuong, 'Có lương'),
    truVaoQuyPhepNam: body.truVaoQuyPhepNam === undefined ? true : layLogic(body.truVaoQuyPhepNam, 'Trừ vào quỹ phép năm'),
    moTa: layChuoiTuyChon(body.moTa, 'Mô tả'),
  };
  if (loai.soNgayToiDa === 0) throw new LoiUngDung(400, 'Số ngày tối đa phải lớn hơn 0 (để trống nếu không giới hạn)');
  const id = await chayTransaction(async (ketNoi) => {
    try {
      const idMoi = await nghiPhepRepository.themLoai(loai, ketNoi);
      await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, 'THEM_LOAI_NGHI_PHEP', diaChiIP ?? null, maLoai, ketNoi);
      return idMoi;
    } catch (loi) {
      if (loi.code === 'ER_DUP_ENTRY') throw new LoiUngDung(409, `Mã loại nghỉ phép ${maLoai} đã tồn tại`);
      throw loi;
    }
  });
  return nghiPhepRepository.layLoaiTheoId(id);
}

// Sửa loại: đổi cờ coLuong / truVaoQuyPhepNam khi đã có đơn sẽ làm sai quỹ phép và lương đã tính -> 409
async function suaLoai(nguoiDung, id, body, diaChiIP) {
  await chayTransaction(async (ketNoi) => {
    const loai = await nghiPhepRepository.layLoaiTheoId(id, ketNoi, 'FOR UPDATE');
    if (!loai) throw new LoiUngDung(404, 'Không tìm thấy loại nghỉ phép');
    const moi = {};
    if (body.tenLoai !== undefined) {
      if (typeof body.tenLoai !== 'string' || body.tenLoai.trim().length < 2)
        throw new LoiUngDung(400, 'Tên loại nghỉ phép phải có ít nhất 2 ký tự');
      moi.tenLoai = body.tenLoai.trim();
    }
    if (body.soNgayToiDa !== undefined) {
      moi.soNgayToiDa = body.soNgayToiDa === '' || body.soNgayToiDa === null ? null : laySoNgay(body.soNgayToiDa, 'Số ngày tối đa');
      if (moi.soNgayToiDa === 0) throw new LoiUngDung(400, 'Số ngày tối đa phải lớn hơn 0 (để trống nếu không giới hạn)');
    }
    if (body.coLuong !== undefined) moi.coLuong = layLogic(body.coLuong, 'Có lương');
    if (body.truVaoQuyPhepNam !== undefined) moi.truVaoQuyPhepNam = layLogic(body.truVaoQuyPhepNam, 'Trừ vào quỹ phép năm');
    if (body.moTa !== undefined) moi.moTa = layChuoiTuyChon(body.moTa, 'Mô tả');
    if (body.trangThai !== undefined) {
      if (!TRANG_THAI_LOAI_NGHI_PHEP.includes(body.trangThai)) throw new LoiUngDung(400, 'Trạng thái loại nghỉ phép không hợp lệ');
      moi.trangThai = body.trangThai;
    }

    const thayDoi = Object.keys(moi).filter((cot) => moi[cot] !== loai[cot]);
    if (!thayDoi.length) throw new LoiUngDung(400, 'Không có thông tin nào thay đổi');
    if (thayDoi.some((cot) => ['coLuong', 'truVaoQuyPhepNam'].includes(cot)) && (await nghiPhepRepository.demDonTheoLoai(id, ketNoi)) > 0) {
      throw new LoiUngDung(409, 'Loại nghỉ phép đã có đơn, không thể đổi chế độ hưởng lương hoặc trừ quỹ phép');
    }
    await nghiPhepRepository.capNhatLoai(id, Object.fromEntries(thayDoi.map((cot) => [cot, moi[cot]])), ketNoi);
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'SUA_LOAI_NGHI_PHEP',
      diaChiIP ?? null,
      `${loai.maLoai}: ${thayDoi.join(', ')}`,
      ketNoi,
    );
  });
  return nghiPhepRepository.layLoaiTheoId(id);
}

// ===================== Quỹ phép năm =====================

function themSoNgayConLai(dong) {
  if (dong.tongSoNgayPhep === null || dong.tongSoNgayPhep === undefined) return { ...dong, soNgayConLai: null };
  return { ...dong, soNgayConLai: dong.tongSoNgayPhep - dong.soNgayDaNghi - dong.soNgayChoDuyet };
}

// Hạn mức năm của các loại không trừ quỹ đang áp dụng (chỉ của chính người hỏi)
async function layHanMucTheoLoai(nhanVienId, nam) {
  const [hoSo, cacLoai, tongTheoLoai] = await Promise.all([
    nhanVienRepository.layTheoId(nhanVienId),
    nghiPhepRepository.layDanhSachLoai({ trangThai: 'DANG_AP_DUNG' }),
    nghiPhepRepository.layTongTheoLoaiTrongNam(nhanVienId, nam),
  ]);
  if (!hoSo) return [];
  return cacLoai.flatMap((loai) => {
    const hanMuc = tinhMucNgayNam(loai, hoSo.ngayVaoLam, nam);
    if (!hanMuc) return [];
    const { daDuyet, choDuyet } = tongTheoLoai.get(loai.id) ?? { daDuyet: 0, choDuyet: 0 };
    const { conLai } = kiemTraVuotMucNam({ mucNam: hanMuc.mucNam, daDuyet, choDuyet, soNgayMoi: 0 });
    return [
      {
        loaiNghiPhepId: loai.id,
        maLoai: loai.maLoai,
        tenLoai: loai.tenLoai,
        mucNam: hanMuc.mucNam,
        soNgayDaDuyet: daDuyet,
        soNgayChoDuyet: choDuyet,
        soNgayConLai: conLai,
        thamNienNam: hanMuc.thamNienNam,
      },
    ];
  });
}

async function layQuyCuaToi(nguoiDung, namTruyVan) {
  canHoSo(nguoiDung);
  const nam = layNam(namTruyVan);
  const quy = await nghiPhepRepository.layQuy(nguoiDung.nhanVienId, nam);
  const soNgayChoDuyet = await nghiPhepRepository.demNgayChoDuyetTrongNam(nguoiDung.nhanVienId, nam, null);
  const hanMucTheoLoai = await layHanMucTheoLoai(nguoiDung.nhanVienId, nam);
  if (!quy) return { nam, quy: null, soNgayChoDuyet, soNgayConLai: null, hanMucTheoLoai };
  return { nam, quy, soNgayChoDuyet, soNgayConLai: quy.tongSoNgayPhep - quy.soNgayDaNghi - soNgayChoDuyet, hanMucTheoLoai };
}

async function layDanhSachQuy(nguoiDung, { nam, phongBanId, tuKhoa, trang, kichThuoc }) {
  const namLoc = layNam(nam);
  const { items, tongSo } = await nghiPhepRepository.layDanhSachQuy({
    nam: namLoc,
    phamViPhongBanIds: await layPhamVi(nguoiDung),
    phongBanId,
    tuKhoa,
    viTri: (trang - 1) * kichThuoc,
    soLuong: kichThuoc,
  });
  return { nam: namLoc, items: items.map(themSoNgayConLai), phanTrang: { trang, kichThuoc, tongSo } };
}

// HR cấp quỹ phép năm cho mọi nhân viên chưa có quỹ (năm trước, năm nay hoặc năm sau)
async function capQuyNam(nguoiDung, body, diaChiIP) {
  const nam = layNam(body?.nam);
  const hienTai = namHienTai();
  if (nam < hienTai - 1 || nam > hienTai + 1) throw new LoiUngDung(400, `Chỉ cấp quỹ phép cho năm ${hienTai - 1} đến ${hienTai + 1}`);
  // HR nhập số ngày -> áp chung cho mọi người; để trống -> tính theo Bộ luật Lao động từng người
  const theoLuat = body?.tongSoNgayPhep === undefined || body.tongSoNgayPhep === '' || body.tongSoNgayPhep === null;
  const tongSoNgayPhep = theoLuat ? null : laySoNgay(body.tongSoNgayPhep, 'Số ngày phép');
  // INSERT ... SELECT khóa chia sẻ nhiều dòng nhanvien, có thể deadlock với tạo đơn -> thử lại
  const { soNhanVien, soNhanVienTamNghi } = await chayVoiThuLai(() =>
    chayTransaction(async (ketNoi) => {
      const cacNhanVien = await nghiPhepRepository.layNhanVienChuaCoQuy(nam, ketNoi);
      const soTamNghi = cacNhanVien.filter((nv) => nv.trangThaiLamViec === 'TAM_NGHI').length;
      const cacQuy = cacNhanVien.map((nv) => ({
        nhanVienId: nv.id,
        tongSoNgayPhep: theoLuat ? tinhSoNgayPhepNam(nv.ngayVaoLam, nam) : tongSoNgayPhep,
      }));
      const soLuong = await nghiPhepRepository.capQuyHangLoat(nam, cacQuy, ketNoi);
      if (soLuong > 0) {
        await nhatKyRepository.themNhatKy(
          nguoiDung.nguoiDungId,
          'CAP_QUY_PHEP_NAM',
          diaChiIP ?? null,
          `Năm ${nam}: ${soLuong} nhân viên x ${theoLuat ? 'theo Bộ luật Lao động (thâm niên, tỷ lệ tháng làm việc)' : `${tongSoNgayPhep} ngày`}${soTamNghi > 0 ? ` (${soTamNghi} tạm nghỉ)` : ''}`,
          ketNoi,
        );
      }
      return { soNhanVien: soLuong, soNhanVienTamNghi: soTamNghi };
    }),
  );
  return { nam, tongSoNgayPhep, theoLuat, soNhanVien, soNhanVienTamNghi };
}

// HR sửa tổng số ngày phép của một người (trừ quỹ của mình); không được thấp hơn số đã nghỉ + đang chờ duyệt
async function suaQuy(nguoiDung, id, body, diaChiIP) {
  const tongMoi = laySoNgay(body.tongSoNgayPhep, 'Tổng số ngày phép');
  const lyDo = layChuoiTuyChon(body.lyDo, 'Lý do');
  const quyBanDau = await nghiPhepRepository.layQuyTheoId(id);
  if (!quyBanDau) throw new LoiUngDung(404, 'Không tìm thấy quỹ phép');
  if (quyBanDau.nhanVienId === nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Bạn không được tự sửa quỹ phép của chính mình');
  await chayTransaction(async (ketNoi) => {
    const hoSo = await khoaNhanVienTonTai(quyBanDau.nhanVienId, ketNoi);
    if (hoSo.trangThaiLamViec === 'DA_NGHI_VIEC') throw new LoiUngDung(409, 'Nhân viên đã nghỉ việc, không thể sửa quỹ phép');
    const quy = await nghiPhepRepository.layQuyTheoId(id, ketNoi, true);
    if (!quy) throw new LoiUngDung(404, 'Không tìm thấy quỹ phép');
    if (tongMoi === quy.tongSoNgayPhep) throw new LoiUngDung(400, 'Không có thông tin nào thay đổi');
    const choDuyet = await nghiPhepRepository.demNgayChoDuyetTrongNam(quy.nhanVienId, quy.namHieuLuc, null, ketNoi);
    if (tongMoi < quy.soNgayDaNghi + choDuyet) {
      throw new LoiUngDung(409, `Tổng số ngày phép không được nhỏ hơn số ngày đã nghỉ và đang chờ duyệt (${quy.soNgayDaNghi + choDuyet})`);
    }
    await nghiPhepRepository.capNhatTongQuy(id, tongMoi, ketNoi);
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'SUA_QUY_PHEP',
      diaChiIP ?? null,
      `${hoSo.maNhanVien} năm ${quy.namHieuLuc}: ${quy.tongSoNgayPhep} -> ${tongMoi}${lyDo ? ` (${lyDo})` : ''}`,
      ketNoi,
    );
  });
  return nghiPhepRepository.layQuyTheoId(id);
}

// ===================== Đơn nghỉ phép =====================

async function chanThangDaChot(tuNgay, denNgay, ketNoi) {
  for (const thang of layCacThang(tuNgay, denNgay)) {
    if (await chamCongRepository.layThongTinChot(thang, ketNoi)) {
      throw new LoiUngDung(409, `Công tháng ${thang} đã chốt, không thể tạo, duyệt hoặc hủy đơn nghỉ trong tháng này`);
    }
  }
}

// Mã DNPyyyy-xxxx: năm chưa có đơn thì FOR UPDATE chỉ đặt gap lock, hai người tạo cùng lúc có thể trùng mã
// hoặc chờ vòng nhau -> chạy lại transaction (tối đa 3 lần)
const SO_LAN_THU = 3;
async function chayVoiThuLai(congViec) {
  for (let lan = 1; ; lan += 1) {
    try {
      return await congViec();
    } catch (loi) {
      if (!['ER_DUP_ENTRY', 'ER_LOCK_DEADLOCK'].includes(loi.code) || lan >= SO_LAN_THU) throw loi;
    }
  }
}

// Tạo đơn CHO_DUYET cho chính mình. phuongThucTao: FORM_GIAO_DIEN (web) | AI_CHAT (Function Calling dùng lại hàm này)
function kiemTraDuLieuDon(body) {
  if (!body || typeof body !== 'object') throw new LoiUngDung(400, 'Dữ liệu đơn nghỉ phép không hợp lệ');
  // Luồng AI không qua kiemTraDuLieu: chặn cả số vượt INT (2147483647) cho thống nhất với middleware
  const loaiId = String(body.loaiNghiPhepId ?? '');
  if (!/^[1-9]\d{0,9}$/.test(loaiId) || Number(loaiId) > 2147483647) throw new LoiUngDung(400, 'Loại nghỉ phép phải là số nguyên dương');
  for (const [truong, nhan] of [
    ['ngayBatDau', 'Ngày bắt đầu'],
    ['ngayKetThuc', 'Ngày kết thúc'],
  ]) {
    if (typeof body[truong] !== 'string' || !laNgayHopLe(body[truong]))
      throw new LoiUngDung(400, `${nhan} phải là ngày hợp lệ dạng YYYY-MM-DD`);
  }
  const lyDo = typeof body.lyDo === 'string' ? body.lyDo.trim() : '';
  if (lyDo.length < 5 || lyDo.length > 1000) throw new LoiUngDung(400, 'Lý do phải từ 5 đến 1000 ký tự');
  return lyDo;
}

// Loại không trừ quỹ (ốm đau, kết hôn, tang): tổng đã duyệt + chờ duyệt + đơn mới trong năm không vượt mức năm
// (BLLĐ 2019 Điều 115; Luật BHXH 2024 Điều 43). Đơn TU_CHOI/DA_HUY không tính.
async function kiemTraHanMucNam(nhanVienId, loai, { mucNam, thamNienNam }, nam, soNgayMoi, ketNoi) {
  const { daDuyet, choDuyet } = await nghiPhepRepository.tongNgayTheoLoaiTrongNam(nhanVienId, loai.id, nam, ketNoi);
  const { conLai, vuot } = kiemTraVuotMucNam({ mucNam, daDuyet, choDuyet, soNgayMoi });
  if (!vuot) return;
  const ghiChuThamNien = thamNienNam !== null ? ` (mức theo thâm niên ${thamNienNam} năm)` : '';
  throw new LoiUngDung(
    409,
    `Loại "${loai.tenLoai}" chỉ được nghỉ tối đa ${mucNam} ngày mỗi năm${ghiChuThamNien}; ` +
      `năm ${nam} bạn còn ${conLai} ngày (đã duyệt ${daDuyet}, đang chờ duyệt ${choDuyet})`,
  );
}

async function taoDon(nguoiDung, body, phuongThucTao = 'FORM_GIAO_DIEN') {
  const lyDo = kiemTraDuLieuDon(body);
  const { ngayBatDau, ngayKetThuc } = body;
  const loaiNghiPhepId = Number(body.loaiNghiPhepId);
  const nuaNgay = body.nuaNgay === undefined ? false : layLogic(body.nuaNgay, 'Nghỉ nửa ngày');
  if (ngayKetThuc < ngayBatDau) throw new LoiUngDung(400, 'Ngày kết thúc không được trước ngày bắt đầu');
  if (ngayBatDau.slice(0, 4) !== ngayKetThuc.slice(0, 4)) {
    throw new LoiUngDung(400, 'Đơn nghỉ không được kéo dài sang năm khác, hãy tách thành hai đơn');
  }
  if (nuaNgay && ngayBatDau !== ngayKetThuc) throw new LoiUngDung(400, 'Chỉ nghỉ nửa ngày khi ngày bắt đầu trùng ngày kết thúc');
  if (ngayBatDau > congNgay(ngayHomNay(), THAM_SO_NGHI_PHEP.soNgayDatTruocToiDa)) {
    throw new LoiUngDung(400, `Chỉ được tạo đơn bắt đầu trong vòng ${THAM_SO_NGHI_PHEP.soNgayDatTruocToiDa} ngày tới`);
  }
  const soNgayNghi = tinhSoNgayNghi(ngayBatDau, ngayKetThuc, nuaNgay);
  if (soNgayNghi === 0) throw new LoiUngDung(400, 'Khoảng ngày chỉ gồm thứ 7, Chủ nhật hoặc ngày lễ nên không cần xin nghỉ');
  canHoSo(nguoiDung);

  const id = await chayVoiThuLai(() =>
    chayTransaction(async (ketNoi) => {
      const hoSo = await khoaNhanVienTonTai(nguoiDung.nhanVienId, ketNoi);
      if (TRANG_THAI_KHONG_NGHI_PHEP.includes(hoSo.trangThaiLamViec)) {
        throw new LoiUngDung(409, 'Nhân viên đang tạm nghỉ hoặc đã nghỉ việc nên không thể tạo đơn nghỉ phép');
      }
      if (ngayBatDau < hoSo.ngayVaoLam) throw new LoiUngDung(400, 'Ngày bắt đầu nghỉ không được trước ngày vào làm');
      const loai = await nghiPhepRepository.layLoaiTheoId(loaiNghiPhepId, ketNoi, 'LOCK IN SHARE MODE');
      if (!loai) throw new LoiUngDung(400, 'Loại nghỉ phép không tồn tại');
      if (loai.trangThai !== 'DANG_AP_DUNG') throw new LoiUngDung(409, `Loại "${loai.tenLoai}" đã ngừng áp dụng`);
      // Loại không trừ quỹ có soNgayToiDa: mức năm (ốm đau tăng theo thâm niên) cũng là mức tối đa mỗi đơn;
      // loại trừ quỹ: soNgayToiDa (nếu có) là mức mỗi đơn, còn theo năm đã chặn bằng quỹ phép
      const hanMucNam = tinhMucNgayNam(loai, hoSo.ngayVaoLam, Number(ngayBatDau.slice(0, 4)));
      const mucMoiDon = hanMucNam ? hanMucNam.mucNam : loai.soNgayToiDa;
      if (mucMoiDon !== null && soNgayNghi > mucMoiDon) {
        throw new LoiUngDung(400, `Loại "${loai.tenLoai}" chỉ được nghỉ tối đa ${mucMoiDon} ngày mỗi đơn`);
      }
      await chanThangDaChot(ngayBatDau, ngayKetThuc, ketNoi);
      const cacDonTrung = await nghiPhepRepository.timDonChongLan(hoSo.id, ngayBatDau, ngayKetThuc, ketNoi);
      // Schema không có cột buổi: cho tối đa 2 đơn nửa ngày (sáng + chiều) cùng một ngày, tổng không quá 1 ngày
      const ghepNuaNgay = soNgayNghi === 0.5 && cacDonTrung.length === 1 && cacDonTrung[0].soNgayNghi === 0.5;
      if (cacDonTrung.length > 0 && !ghepNuaNgay) {
        const donTrung = cacDonTrung[0];
        throw new LoiUngDung(
          409,
          soNgayNghi === 0.5 && donTrung.soNgayNghi === 0.5
            ? `Ngày ${ngayBatDau} đã có đủ hai đơn nghỉ nửa ngày (${cacDonTrung.map((d) => d.maDon).join(', ')})`
            : `Khoảng ngày nghỉ trùng với đơn ${donTrung.maDon} đang chờ duyệt hoặc đã duyệt`,
        );
      }
      // C4, A4 & C4.2: đơn cả ngày hoặc ghép đủ 2 đơn nửa ngày (= 1 ngày) không được trùng ngày làm việc đã có chấm công (không chặn OT T7/CN/Lễ)
      if (!nuaNgay || ghepNuaNgay) {
        const cacNgayLamViec = layNgayLamViec(ngayBatDau, ngayKetThuc);
        const ngayDaChamCong = await chamCongRepository.coBanGhiChamCongTrongKhoang(
          hoSo.id,
          ngayBatDau,
          ngayKetThuc,
          ketNoi,
          cacNgayLamViec,
        );
        if (ngayDaChamCong) {
          throw new LoiUngDung(409, `Ngày ${ngayDaChamCong} đã có bản ghi chấm công, không thể tạo đơn nghỉ cả ngày`);
        }
      }

      const nam = Number(ngayBatDau.slice(0, 4));
      const soMa = (await nghiPhepRepository.laySoMaLonNhat(nam, ketNoi)) + 1;
      if (loai.truVaoQuyPhepNam) {
        // Quỹ còn lại = tổng - đã nghỉ - các đơn đang chờ duyệt (giữ chỗ để không xin vượt quỹ bằng nhiều đơn)
        const quy = await nghiPhepRepository.layQuy(hoSo.id, nam, ketNoi, true);
        if (!quy) throw new LoiUngDung(409, `Bạn chưa được cấp quỹ phép năm ${nam}, liên hệ phòng Nhân sự`);
        const choDuyet = await nghiPhepRepository.demNgayChoDuyetTrongNam(hoSo.id, nam, null, ketNoi);
        const conLai = quy.tongSoNgayPhep - quy.soNgayDaNghi - choDuyet;
        if (soNgayNghi > conLai) {
          throw new LoiUngDung(409, `Quỹ phép năm ${nam} chỉ còn ${conLai} ngày (đã trừ ${choDuyet} ngày đang chờ duyệt)`);
        }
      } else if (hanMucNam) {
        // Đếm trong transaction sau khoaNhanVienTonTai: hai đơn đồng thời của cùng người chạy nối tiếp, không vượt mức
        await kiemTraHanMucNam(hoSo.id, loai, hanMucNam, nam, soNgayNghi, ketNoi);
      }
      return nghiPhepRepository.themDon(
        {
          maDon: `DNP${nam}-${String(soMa).padStart(4, '0')}`,
          nhanVienId: hoSo.id,
          loaiNghiPhepId,
          ngayBatDau,
          ngayKetThuc,
          soNgayNghi,
          lyDo,
          phuongThucTao,
        },
        ketNoi,
      );
    }),
  );
  const cay = await phongBanRepository.layCayPhongBan();
  return themThongTinDuyet(await kemQuyenTuDuyet(nguoiDung), await nghiPhepRepository.layDonTheoId(id), cay);
}

// Người gửi tự hủy đơn khi còn chờ duyệt (đơn chưa trừ quỹ nên không cần hoàn)
async function huyDon(nguoiDung, id, diaChiIP) {
  canHoSo(nguoiDung);
  await chayTransaction(async (ketNoi) => {
    await khoaNhanVienTonTai(nguoiDung.nhanVienId, ketNoi);
    const don = await nghiPhepRepository.khoaDon(id, ketNoi);
    if (!don || don.nhanVienId !== nguoiDung.nhanVienId) throw new LoiUngDung(404, 'Không tìm thấy đơn nghỉ phép của bạn');
    if (don.trangThai !== 'CHO_DUYET') throw new LoiUngDung(409, 'Chỉ hủy được đơn đang chờ duyệt');
    await chanThangDaChot(don.ngayBatDau, don.ngayKetThuc, ketNoi);
    await nghiPhepRepository.capNhatTrangThaiDon(id, { trangThai: 'DA_HUY' }, ketNoi);
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, 'HUY_DON_NGHI_PHEP', diaChiIP ?? null, `Đơn #${id}`, ketNoi);
  });
  return { ...(await nghiPhepRepository.layDonTheoId(id)), nguoiDuyetDuKien: null, duocDuyet: false };
}

function layBoLocKhoang({ thang, trang, kichThuoc, ...boLoc }) {
  const khoang = thang ? khoangNgayCuaThang(thang) : {};
  return { ...boLoc, tuNgay: khoang.tuNgay, denNgay: khoang.denNgay, viTri: (trang - 1) * kichThuoc, soLuong: kichThuoc };
}

async function layDonCuaToi(nguoiDung, boLoc) {
  canHoSo(nguoiDung);
  const { items, tongSo } = await nghiPhepRepository.layDanhSachDon(layBoLocKhoang({ ...boLoc, nhanVienId: nguoiDung.nhanVienId }));
  const cay = await phongBanRepository.layCayPhongBan();
  const nguoiXem = await kemQuyenTuDuyet(nguoiDung);
  return {
    items: items.map((d) => themThongTinDuyet(nguoiXem, d, cay)),
    phanTrang: { trang: boLoc.trang, kichThuoc: boLoc.kichThuoc, tongSo },
  };
}

// HR, giamDoc toàn công ty; quanLy phòng mình phụ trách. Mỗi dòng có duocDuyet theo chuỗi duyệt
const SO_DON_TOI_DA_LOC_DUYET = 1000;
async function layDanhSachDon(nguoiDung, { chiDuocDuyet, ...boLoc }) {
  const phamViPhongBanIds = await layPhamVi(nguoiDung);
  const cay = await phongBanRepository.layCayPhongBan();
  const nguoiXem = await kemQuyenTuDuyet(nguoiDung);
  if (chiDuocDuyet) {
    // Rà soát B5: duocDuyet phụ thuộc chuỗi duyệt theo cây phòng ban (không lọc được bằng SQL) → lấy hết đơn
    // CHO_DUYET trong phạm vi, lọc rồi mới phân trang để khung Tổng quan khớp số chuông.
    // Rà soát N1: đọc theo lô SO_DON_TOI_DA_LOC_DUYET đến hết, không cắt ở lô đầu nên tongSo luôn đủ.
    const duocDuyet = [];
    for (let trangLo = 1; ; trangLo += 1) {
      const { items, tongSo } = await nghiPhepRepository.layDanhSachDon(
        layBoLocKhoang({ ...boLoc, trangThai: 'CHO_DUYET', phamViPhongBanIds, trang: trangLo, kichThuoc: SO_DON_TOI_DA_LOC_DUYET }),
      );
      duocDuyet.push(...items.map((d) => themThongTinDuyet(nguoiXem, d, cay)).filter((d) => d.duocDuyet));
      if (!items.length || trangLo * SO_DON_TOI_DA_LOC_DUYET >= tongSo) break;
    }
    const viTri = (boLoc.trang - 1) * boLoc.kichThuoc;
    return {
      items: duocDuyet.slice(viTri, viTri + boLoc.kichThuoc),
      phanTrang: { trang: boLoc.trang, kichThuoc: boLoc.kichThuoc, tongSo: duocDuyet.length },
    };
  }
  const { items, tongSo } = await nghiPhepRepository.layDanhSachDon(layBoLocKhoang({ ...boLoc, phamViPhongBanIds }));
  return {
    items: items.map((d) => themThongTinDuyet(nguoiXem, d, cay)),
    phanTrang: { trang: boLoc.trang, kichThuoc: boLoc.kichThuoc, tongSo },
  };
}

// Lịch nghỉ tháng: đơn đã duyệt + chờ duyệt có ngày nghỉ trong tháng
const SO_DON_TOI_DA_LICH = 1000;
async function layLichNghi(nguoiDung, { thang, phongBanId }) {
  const { tuNgay, denNgay } = khoangNgayCuaThang(thang);
  const { items, tongSo } = await nghiPhepRepository.layDanhSachDon({
    phamViPhongBanIds: await layPhamVi(nguoiDung),
    phongBanId,
    cacTrangThai: ['CHO_DUYET', 'DA_DUYET'],
    tuNgay,
    denNgay,
    viTri: 0,
    soLuong: SO_DON_TOI_DA_LICH,
  });
  const cay = await phongBanRepository.layCayPhongBan();
  const nguoiXem = await kemQuyenTuDuyet(nguoiDung);
  return { thang, tuNgay, denNgay, items: items.map((d) => themThongTinDuyet(nguoiXem, d, cay)), biCat: tongSo > items.length };
}

async function kiemTraTruocKhiDuyet(nguoiDung, id) {
  const don = await nghiPhepRepository.layDonTheoId(id);
  if (!don) throw new LoiUngDung(404, 'Không tìm thấy đơn nghỉ phép');
  const phamVi = await layPhamVi(nguoiDung);
  if (phamVi && !phamVi.includes(don.phongBanId)) throw new LoiUngDung(404, 'Không tìm thấy đơn nghỉ phép');
  kiemTraQuyenTrenDon(nguoiDung, don, await phongBanRepository.layCayPhongBan());
  return don;
}

// Hạn mức còn lại của người gửi trong năm của đơn, cho người duyệt xem trước khi quyết định (hạn chế "người duyệt
// chưa xem hạn mức"). Chỉ người đang có quyền duyệt đơn CHO_DUYET này mới xem được (cùng kiểm tra như duyệt).
async function layHanMucChoDuyet(nguoiDung, id) {
  // Giám đốc duy nhất được tự duyệt: gắn tuDuyetDuoc như duyetDon
  const don = await kiemTraTruocKhiDuyet(await kemQuyenTuDuyet(nguoiDung), id);
  if (don.trangThai !== 'CHO_DUYET') throw new LoiUngDung(409, 'Chỉ xem hạn mức của đơn đang chờ duyệt');
  const nam = Number(String(don.ngayBatDau).slice(0, 4));
  const [quy, soNgayChoDuyet, hanMucTheoLoai] = await Promise.all([
    nghiPhepRepository.layQuy(don.nhanVienId, nam),
    nghiPhepRepository.demNgayChoDuyetTrongNam(don.nhanVienId, nam, null),
    layHanMucTheoLoai(don.nhanVienId, nam),
  ]);
  return {
    nam,
    quyPhepNam: quy
      ? {
          tongSoNgayPhep: quy.tongSoNgayPhep,
          soNgayDaNghi: quy.soNgayDaNghi,
          soNgayChoDuyet,
          soNgayConLai: quy.tongSoNgayPhep - quy.soNgayDaNghi - soNgayChoDuyet,
        }
      : null,
    hanMucLoaiCuaDon: hanMucTheoLoai.find((h) => h.loaiNghiPhepId === don.loaiNghiPhepId) ?? null,
  };
}

// Trong transaction: kiểm tra lại chuỗi duyệt trên hồ sơ đã khóa (người gửi có thể vừa bị điều chuyển,
// trưởng bộ phận có thể vừa thay đổi) rồi mới khóa đơn
async function khoaDonChoDuyet(nguoiDungGoc, don, ketNoi) {
  const hoSo = await khoaNhanVienTonTai(don.nhanVienId, ketNoi);
  const nguoiDung = await kemQuyenTuDuyet(nguoiDungGoc, ketNoi);
  kiemTraQuyenTrenDon(nguoiDung, { ...don, phongBanId: hoSo.phongBanId }, await phongBanRepository.layCayPhongBan(ketNoi, true));
  const donKhoa = await nghiPhepRepository.khoaDon(don.id, ketNoi);
  if (!donKhoa) throw new LoiUngDung(404, 'Không tìm thấy đơn nghỉ phép');
  if (donKhoa.trangThai !== 'CHO_DUYET') throw new LoiUngDung(409, 'Đơn này đã được xử lý hoặc đã bị hủy');
  return { hoSo, donKhoa };
}

async function traVeSauXuLy(nguoiDung, id) {
  return themThongTinDuyet(nguoiDung, await nghiPhepRepository.layDonTheoId(id), await phongBanRepository.layCayPhongBan());
}

// Tính lại cờ đi muộn/về sớm của ngày đã chấm công theo các đơn nghỉ đang DA_DUYET (gọi sau khi đổi trạng thái đơn)
async function tinhLaiDiMuonVeSom(nhanVienId, ngay, ketNoi) {
  const banGhi = await chamCongRepository.layBanGhiTheoNgay(nhanVienId, ngay, ketNoi, true);
  if (!banGhi?.gioVao) return;
  const donNghi = await chamCongRepository.layDonNghiDaDuyetTheoNgay(nhanVienId, ngay, ketNoi);
  const { diMuon, veSom } = tinhChiSoCongCoDonNghi(ngay, banGhi.gioVao, banGhi.gioRa, donNghi);
  await chamCongRepository.capNhatBanGhi(banGhi.id, { diMuon, veSom }, ketNoi);
}

// Ngày nghỉ việc suy ra từ nhật ký đổi trạng thái gần nhất sang DA_NGHI_VIEC (schema không lưu cột này)
async function layNgayNghiViec(maNhanVien, ketNoi) {
  const dong = await nhatKyRepository.layChiTietHanhDongGanNhat(HANH_DONG_DOI_TRANG_THAI_LAM_VIEC, mauTimDoiTrangThai(maNhanVien), ketNoi);
  if (!dong || !/-> DA_NGHI_VIEC/.test(dong.chiTiet ?? '')) return null;
  return String(dong.thoiGianTao).slice(0, 10);
}

// Duyệt (transaction): đơn DA_DUYET + cộng quyngayphep.soNgayDaNghi nếu loại trừ quỹ phép năm
async function duyetDon(nguoiDungGoc, id, diaChiIP) {
  const nguoiDung = await kemQuyenTuDuyet(nguoiDungGoc);
  const don = await kiemTraTruocKhiDuyet(nguoiDung, id);
  // Khóa chia sẻ cây phòng ban có thể deadlock với HR đang bổ nhiệm -> chạy lại transaction
  await chayVoiThuLai(() =>
    chayTransaction(async (ketNoi) => {
      const { hoSo, donKhoa } = await khoaDonChoDuyet(nguoiDung, don, ketNoi);
      // TH-H-09: người đã nghỉ việc chỉ còn đơn trước hoặc đúng ngày nghỉ việc được duyệt
      if (hoSo.trangThaiLamViec === 'DA_NGHI_VIEC') {
        const ngayNghiViec = await layNgayNghiViec(hoSo.maNhanVien, ketNoi);
        if (!ngayNghiViec || donKhoa.ngayBatDau > ngayNghiViec) {
          throw new LoiUngDung(409, 'Nhân viên đã nghỉ việc, chỉ có thể từ chối đơn');
        }
      }
      await chanThangDaChot(donKhoa.ngayBatDau, donKhoa.ngayKetThuc, ketNoi);
      // C4 & A4: đơn nghỉ cả ngày (hoặc đơn 0.5 ngày thứ 2 ghép đủ 1 ngày) không được duyệt nếu đã check-in ngày đó
      const laNuaNgay = donKhoa.ngayBatDau === donKhoa.ngayKetThuc && donKhoa.soNgayNghi === 0.5;
      let ghepDuCaNgay = !laNuaNgay;
      if (laNuaNgay) {
        const donDaDuyetCungNgay = await chamCongRepository.layDonNghiDaDuyetTheoNgay(hoSo.id, donKhoa.ngayBatDau, ketNoi);
        if (donDaDuyetCungNgay.some((d) => d.id !== donKhoa.id && d.soNgayNghi >= 0.5)) {
          ghepDuCaNgay = true;
        }
      }
      if (ghepDuCaNgay) {
        const cacNgayLamViec = layNgayLamViec(donKhoa.ngayBatDau, donKhoa.ngayKetThuc);
        const ngayDaChamCong = await chamCongRepository.coBanGhiChamCongTrongKhoang(
          hoSo.id,
          donKhoa.ngayBatDau,
          donKhoa.ngayKetThuc,
          ketNoi,
          cacNgayLamViec,
        );
        if (ngayDaChamCong) {
          throw new LoiUngDung(409, `Nhân viên đã chấm công ngày ${ngayDaChamCong}, không thể duyệt đơn nghỉ cả ngày trùng ngày này`);
        }
      }
      const loai = await nghiPhepRepository.layLoaiTheoId(donKhoa.loaiNghiPhepId, ketNoi);
      // Cố ý KHÔNG kiểm lại mức năm (ốm/kết hôn/tang) khi duyệt (thiết kế gioi-han-don-nghi, quyết định 5):
      // đơn CHO_DUYET đã được tính vào mức năm lúc tạo; HR hạ soNgayToiDa chỉ áp cho đơn tạo sau đó.
      if (loai.truVaoQuyPhepNam) {
        const nam = Number(donKhoa.ngayBatDau.slice(0, 4));
        const quy = await nghiPhepRepository.layQuy(hoSo.id, nam, ketNoi, true);
        if (!quy) throw new LoiUngDung(409, `Nhân viên chưa được cấp quỹ phép năm ${nam}`);
        const conLai = quy.tongSoNgayPhep - quy.soNgayDaNghi;
        if (donKhoa.soNgayNghi > conLai) throw new LoiUngDung(409, `Quỹ phép năm ${nam} của nhân viên chỉ còn ${conLai} ngày`);
        await nghiPhepRepository.congNgayDaNghi(quy.id, donKhoa.soNgayNghi, ketNoi);
      }
      await nghiPhepRepository.capNhatTrangThaiDon(id, { trangThai: 'DA_DUYET', nguoiDuyetId: nguoiDung.nhanVienId }, ketNoi);
      // Đơn nửa ngày duyệt sau khi đã chấm công: gỡ cờ đi muộn/về sớm của buổi nghỉ
      if (laNuaNgay) await tinhLaiDiMuonVeSom(hoSo.id, donKhoa.ngayBatDau, ketNoi);
      await nhatKyRepository.themNhatKy(
        nguoiDung.nguoiDungId,
        'DUYET_DON_NGHI_PHEP',
        diaChiIP ?? null,
        `${don.maDon} của ${hoSo.maNhanVien}${hoSo.id === nguoiDung.nhanVienId ? ' (tự duyệt: không còn giám đốc khác)' : ''}`,
        ketNoi,
      );
    }),
  );
  return traVeSauXuLy(nguoiDung, id);
}

async function tuChoiDon(nguoiDungGoc, id, { lyDoTuChoi }, diaChiIP) {
  const nguoiDung = await kemQuyenTuDuyet(nguoiDungGoc);
  const don = await kiemTraTruocKhiDuyet(nguoiDung, id);
  // Khóa chia sẻ cây phòng ban có thể deadlock với HR đang bổ nhiệm -> chạy lại transaction
  await chayVoiThuLai(() =>
    chayTransaction(async (ketNoi) => {
      const { donKhoa, hoSo } = await khoaDonChoDuyet(nguoiDung, don, ketNoi);
      await chanThangDaChot(donKhoa.ngayBatDau, donKhoa.ngayKetThuc, ketNoi);
      await nghiPhepRepository.capNhatTrangThaiDon(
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
        'TU_CHOI_DON_NGHI_PHEP',
        diaChiIP ?? null,
        `${don.maDon} của ${hoSo.maNhanVien}`,
        ketNoi,
      );
    }),
  );
  return traVeSauXuLy(nguoiDung, id);
}

// N2: HR / Giám đốc / Quản lý (trong phạm vi) hủy đơn đã duyệt khi công tháng chưa chốt -> hoàn quỹ phép năm nếu có
async function huyDonDaDuyet(nguoiDung, id, body, diaChiIP) {
  const lyDo = typeof body?.lyDo === 'string' ? body.lyDo.trim() : '';
  if (lyDo.length < 5 || lyDo.length > 500) {
    throw new LoiUngDung(400, 'Lý do hủy đơn phải từ 5 đến 500 ký tự');
  }
  const donBanDau = await nghiPhepRepository.layDonTheoId(id);
  if (!donBanDau) throw new LoiUngDung(404, 'Không tìm thấy đơn nghỉ phép');
  const phamVi = await layPhamVi(nguoiDung);
  if (phamVi && !phamVi.includes(donBanDau.phongBanId)) {
    throw new LoiUngDung(404, 'Không tìm thấy đơn nghỉ phép');
  }
  if (!nguoiDung.nhanVienId) {
    throw new LoiUngDung(403, 'Tài khoản chưa liên kết hồ sơ nhân viên, không thể hủy đơn đã duyệt');
  }
  if (donBanDau.nhanVienId === nguoiDung.nhanVienId) {
    throw new LoiUngDung(403, 'Bạn không được tự hủy đơn đã duyệt của chính mình');
  }
  if (donBanDau.trangThai !== 'DA_DUYET') {
    throw new LoiUngDung(409, 'Chỉ hủy được đơn ở trạng thái đã duyệt');
  }

  await chayVoiThuLai(() =>
    chayTransaction(async (ketNoi) => {
      const hoSo = await khoaNhanVienTonTai(donBanDau.nhanVienId, ketNoi);
      const phamViTx = await layPhamVi(nguoiDung, ketNoi);
      if (phamViTx && !phamViTx.includes(hoSo.phongBanId)) {
        throw new LoiUngDung(404, 'Không tìm thấy đơn nghỉ phép');
      }
      const donKhoa = await nghiPhepRepository.khoaDon(id, ketNoi);
      if (!donKhoa) throw new LoiUngDung(404, 'Không tìm thấy đơn nghỉ phép');
      if (donKhoa.trangThai !== 'DA_DUYET') {
        throw new LoiUngDung(409, 'Chỉ hủy được đơn ở trạng thái đã duyệt');
      }
      if (!duocHuyDonDaDuyet(nguoiDung, { ...donKhoa, nhanVienId: hoSo.id })) {
        throw new LoiUngDung(403, 'Quản lý chỉ được hủy đơn đã duyệt do chính mình duyệt');
      }
      await chanThangDaChot(donKhoa.ngayBatDau, donKhoa.ngayKetThuc, ketNoi);
      const loai = await nghiPhepRepository.layLoaiTheoId(donKhoa.loaiNghiPhepId, ketNoi);
      if (loai && loai.truVaoQuyPhepNam) {
        const nam = Number(donKhoa.ngayBatDau.slice(0, 4));
        const quy = await nghiPhepRepository.layQuy(hoSo.id, nam, ketNoi, true);
        if (quy) {
          await nghiPhepRepository.congNgayDaNghi(quy.id, -donKhoa.soNgayNghi, ketNoi);
        }
      }
      await nghiPhepRepository.capNhatTrangThaiDon(
        id,
        {
          trangThai: 'DA_HUY',
          nguoiDuyetId: nguoiDung.nhanVienId ?? null,
          lyDoTuChoi: `Hủy đơn đã duyệt: ${lyDo}`,
        },
        ketNoi,
      );
      // Lỗi 4 (rà soát đợt 2): hủy đơn nghỉ nửa ngày đã duyệt -> tính lại cờ diMuon/veSom trên bản ghi chấm công cùng ngày
      if (Number(donKhoa.soNgayNghi) === 0.5) await tinhLaiDiMuonVeSom(hoSo.id, donKhoa.ngayBatDau, ketNoi);
      await nhatKyRepository.themNhatKy(
        nguoiDung.nguoiDungId,
        'HUY_DON_NGHI_PHEP_DA_DUYET',
        diaChiIP ?? null,
        `${donBanDau.maDon} của ${hoSo.maNhanVien}: ${lyDo}`,
        ketNoi,
      );
    }),
  );
  return traVeSauXuLy(nguoiDung, id);
}

module.exports = {
  xacDinhNguoiDuyet,
  layDanhSachLoai,
  themLoai,
  suaLoai,
  layQuyCuaToi,
  layDanhSachQuy,
  capQuyNam,
  suaQuy,
  taoDon,
  huyDon,
  layDonCuaToi,
  layDanhSachDon,
  layLichNghi,
  duyetDon,
  tuChoiDon,
  huyDonDaDuyet,
  layHanMucChoDuyet,
};

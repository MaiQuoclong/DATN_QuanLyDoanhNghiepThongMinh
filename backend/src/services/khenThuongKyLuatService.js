const LoiUngDung = require('../utils/LoiUngDung');
const { MA_LOI } = require('../utils/maLoi');
const { chayTransaction } = require('../config/ketNoiCsdl');
const ktklRepository = require('../repositories/khenThuongKyLuatRepository');
const phongBanRepository = require('../repositories/phongBanRepository');
const nhatKyRepository = require('../repositories/nhatKyRepository');
const { laNgayHopLe } = require('../middlewares/kiemTraDuLieu');
const { LOAI_QUYET_DINH } = require('../utils/trangThai');
const { ngayHomNay, khoangNgayCuaThang } = require('../utils/ngayThang');
const luongRepository = require('../repositories/luongRepository');
const luongService = require('./luongService');

// Luồng theo docs/phan-quyen.md mục 9:
// quanLy (PM, trừ mình) / giamDoc tạo đề xuất CHO_DUYET -> HR từ chối (TU_CHOI) hoặc lập quyết định
// (INSERT quyết định + đề xuất DA_DUYET trong một transaction) với người ký là một giamDoc.
// Schema không có cột trạng thái cho quyết định: bản ghi quyết định là quyết định đã ký, có hiệu lực
// và được cộng (+)/trừ (−) vào lương tháng có ngày ban hành.

const TRANG_THAI_DUOC_KTKL = ['THU_VIEC', 'CHINH_THUC'];
// E6: Khen thưởng cho phép cả nhân viên đang tạm nghỉ (thai sản/nghỉ dài hạn); kỷ luật chỉ áp dụng khi đang làm việc (Điều 122 BLLĐ 2019)
function kiemTraTrangThaiNhanVienKtkl(nv, loai, hanhDong = 'thực hiện') {
  if (nv.trangThaiLamViec === 'DA_NGHI_VIEC') {
    throw new LoiUngDung(409, `Nhân viên ${nv.maNhanVien} không còn làm việc, không thể ${hanhDong}`);
  }
  if (nv.trangThaiLamViec === 'TAM_NGHI' && loai === 'KY_LUAT') {
    throw new LoiUngDung(409, `Nhân viên ${nv.maNhanVien} đang tạm nghỉ, không thể xử lý kỷ luật theo quy định`);
  }
}
const SO_TIEN_TOI_DA = 9999999999999.99; // DECIMAL(15,2)

const laHR = (nd) => nd.vaiTro.includes('HR');
const laGiamDoc = (nd) => nd.vaiTro.includes('giamDoc');
const laQuanLy = (nd) => nd.vaiTro.includes('quanLy');

function canHoSo(nguoiDung) {
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Tài khoản chưa gắn hồ sơ nhân viên');
}

function layChuoi(giaTri, nhan, { batBuoc = false, toiThieu = 0, toiDa = 255 } = {}) {
  if (giaTri === undefined || giaTri === null || (typeof giaTri === 'string' && giaTri.trim() === '')) {
    if (batBuoc) throw new LoiUngDung(400, `${nhan} không được để trống`);
    return null;
  }
  if (typeof giaTri !== 'string') throw new LoiUngDung(400, `${nhan} phải là chuỗi ký tự`);
  const kq = giaTri.trim().normalize('NFC');
  if (kq.length < toiThieu) throw new LoiUngDung(400, `${nhan} phải có ít nhất ${toiThieu} ký tự`);
  if (kq.length > toiDa) throw new LoiUngDung(400, `${nhan} không được vượt quá ${toiDa} ký tự`);
  return kq;
}

function laySoTien(giaTri, nhan, macDinh = 0) {
  if (giaTri === undefined || giaTri === null || giaTri === '') return macDinh;
  const chuoi = typeof giaTri === 'string' ? giaTri.trim() : String(giaTri);
  if (chuoi === '') return macDinh;
  if ((typeof giaTri !== 'number' && typeof giaTri !== 'string') || !/^\d{1,13}(\.\d{1,2})?$/.test(chuoi)) {
    throw new LoiUngDung(400, `${nhan} phải là số tiền không âm, tối đa 2 chữ số thập phân`);
  }
  const so = Number(chuoi);
  if (so > SO_TIEN_TOI_DA) throw new LoiUngDung(400, `${nhan} vượt quá giới hạn`);
  return so;
}

function layLoai(giaTri, nhan) {
  if (!LOAI_QUYET_DINH.includes(giaTri)) throw new LoiUngDung(400, `${nhan} phải là KHEN_THUONG hoặc KY_LUAT`);
  return giaTri;
}

function layIdNhanVien(giaTri, nhan) {
  if (!/^[1-9]\d{0,9}$/.test(String(giaTri ?? ''))) throw new LoiUngDung(400, `${nhan} phải là số nguyên dương`);
  return Number(giaTri);
}

const phamViQuanLy = (nguoiDung, ketNoi) => phongBanRepository.layPhongBanQuanLy(nguoiDung.nhanVienId ?? 0, ketNoi);

// ===================== Đề xuất =====================

// HR, giamDoc xem mọi đề xuất; quanLy chỉ đề xuất do mình tạo
function boLocDeXuatTheoQuyen(nguoiDung) {
  if (laHR(nguoiDung) || laGiamDoc(nguoiDung)) return {};
  return { nguoiDeXuatId: nguoiDung.nhanVienId ?? 0 };
}

async function layDanhSachDeXuat(nguoiDung, boLoc, phanTrang) {
  const { items, tongSo } = await ktklRepository.layDanhSachDeXuat({ ...boLoc, ...boLocDeXuatTheoQuyen(nguoiDung) }, phanTrang);
  return { items, phanTrang: { trang: phanTrang.trang, kichThuoc: phanTrang.kichThuoc, tongSo } };
}

// Đếm bằng COUNT, cùng phạm vi với layDanhSachDeXuat (boLoc nội bộ, không nhận từ request)
function demDeXuat(nguoiDung, boLoc) {
  return ktklRepository.demDeXuat({ ...boLoc, ...boLocDeXuatTheoQuyen(nguoiDung) });
}

function duocXemDeXuat(nguoiDung, deXuat) {
  return laHR(nguoiDung) || laGiamDoc(nguoiDung) || deXuat.nguoiDeXuatId === nguoiDung.nhanVienId;
}

async function layChiTietDeXuat(nguoiDung, id) {
  const deXuat = await ktklRepository.layDeXuatTheoId(id);
  if (!deXuat || !duocXemDeXuat(nguoiDung, deXuat)) throw new LoiUngDung(404, 'Không tìm thấy đề xuất');
  return deXuat;
}

// Kiểm tra nhân viên được đề xuất: đang làm việc (hoặc tạm nghỉ với khen thưởng), không phải chính mình, quanLy chỉ trong phòng mình
async function kiemTraNhanVienDuocDeXuat(nguoiDung, nhanVienId, ketNoi, loaiDeXuat = 'KY_LUAT') {
  const nv = await ktklRepository.layNhanVienCoBan(nhanVienId, ketNoi, true);
  if (!nv) throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
  // HR / giamDoc toàn công ty (kể cả khi kiêm quanLy); quanLy thuần chỉ trong phòng mình phụ trách
  if (laQuanLy(nguoiDung) && !laGiamDoc(nguoiDung) && !laHR(nguoiDung)) {
    const phamVi = await phamViQuanLy(nguoiDung, ketNoi);
    if (nv.phongBanId == null || !phamVi.includes(nv.phongBanId)) throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
  }
  if (nv.id === nguoiDung.nhanVienId) throw new LoiUngDung(400, 'Không thể đề xuất khen thưởng/kỷ luật cho chính mình');
  kiemTraTrangThaiNhanVienKtkl(nv, loaiDeXuat, 'đề xuất');
  return nv;
}

function docNoiDungDeXuat(body, cu = null) {
  const moi = {};
  if (!cu || body.loaiDeXuat !== undefined) moi.loaiDeXuat = layLoai(body.loaiDeXuat, 'Loại đề xuất');
  if (!cu || body.tieuDe !== undefined) moi.tieuDe = layChuoi(body.tieuDe, 'Tiêu đề', { batBuoc: true, toiThieu: 3, toiDa: 200 });
  if (!cu || body.lyDo !== undefined) moi.lyDo = layChuoi(body.lyDo, 'Lý do', { batBuoc: true, toiThieu: 3, toiDa: 5000 });
  if (!cu || body.soTienDeXuat !== undefined) moi.soTienDeXuat = laySoTien(body.soTienDeXuat, 'Số tiền đề xuất');
  return moi;
}

// quanLy / giamDoc tạo đề xuất CHO_DUYET chờ HR xem xét.
// HR lập trực tiếp (không qua đề xuất của quản lý): tạo đề xuất do HR đứng tên ở thẳng CHO_KY, trình Giám đốc được chọn ký.
async function taoDeXuat(nguoiDung, body, diaChiIP) {
  canHoSo(nguoiDung);
  const nhanVienId = layIdNhanVien(body.nhanVienId, 'Nhân viên');
  const noiDung = docNoiDungDeXuat(body);
  const hrLapTrucTiep = laHR(nguoiDung);
  const nguoiKyDuyetId = hrLapTrucTiep ? layIdNhanVien(body.nguoiKyDuyetId, 'Giám đốc ký') : null;
  return chayTransaction(async (ketNoi) => {
    const nv = await kiemTraNhanVienDuocDeXuat(nguoiDung, nhanVienId, ketNoi, noiDung.loaiDeXuat);
    const nk = hrLapTrucTiep ? await kiemTraNguoiKyDuocTrinh(nguoiDung, nguoiKyDuyetId, nhanVienId, ketNoi) : null;
    const id = await ktklRepository.themDeXuat(
      {
        nguoiDeXuatId: nguoiDung.nhanVienId,
        nhanVienId,
        ...noiDung,
        ...(hrLapTrucTiep ? { trangThai: 'CHO_KY', nguoiXuLyId: nguoiKyDuyetId } : {}),
      },
      ketNoi,
    );
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      hrLapTrucTiep ? 'TRINH_KY_KTKL' : 'TAO_DE_XUAT_KTKL',
      diaChiIP,
      (nk
        ? `Đề xuất #${id} (${noiDung.loaiDeXuat} ${nv.maNhanVien}) trình ${nk.maNhanVien} ký: ${noiDung.tieuDe}`
        : `${noiDung.loaiDeXuat} ${nv.maNhanVien}: ${noiDung.tieuDe}`
      ).slice(0, 1000),
      ketNoi,
    );
    return ktklRepository.layDeXuatTheoId(id, ketNoi);
  });
}

// Khóa đề xuất còn CHO_DUYET do chính người dùng tạo (sửa/thu hồi)
async function khoaDeXuatCuaMinh(nguoiDung, id, ketNoi) {
  const dx = await ktklRepository.khoaDeXuat(id, ketNoi);
  if (!dx || !duocXemDeXuat(nguoiDung, dx)) throw new LoiUngDung(404, 'Không tìm thấy đề xuất');
  if (dx.nguoiDeXuatId !== nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Chỉ người tạo được sửa hoặc thu hồi đề xuất');
  if (dx.trangThai !== 'CHO_DUYET') throw new LoiUngDung(409, 'Đề xuất đã được xử lý, không thể thay đổi');
  return dx;
}

async function suaDeXuat(nguoiDung, id, body, diaChiIP) {
  canHoSo(nguoiDung);
  const thayDoi = docNoiDungDeXuat(body, true);
  if (!Object.keys(thayDoi).length) throw new LoiUngDung(400, 'Không có thông tin nào thay đổi', MA_LOI.KHONG_CO_THAY_DOI);
  return chayTransaction(async (ketNoi) => {
    const dx = await khoaDeXuatCuaMinh(nguoiDung, id, ketNoi);
    const thucSuDoi = Object.fromEntries(
      Object.entries(thayDoi).filter(([k, v]) => (k === 'soTienDeXuat' ? Number(v) !== Number(dx[k]) : v !== dx[k])),
    );
    if (!Object.keys(thucSuDoi).length) throw new LoiUngDung(400, 'Không có thông tin nào thay đổi', MA_LOI.KHONG_CO_THAY_DOI);
    // Nhân viên có thể đã chuyển phòng/nghỉ việc sau khi tạo đề xuất: kiểm tra lại phạm vi
    await kiemTraNhanVienDuocDeXuat(nguoiDung, dx.nhanVienId, ketNoi, thucSuDoi.loaiDeXuat ?? dx.loaiDeXuat);
    await ktklRepository.capNhatDeXuat(id, thucSuDoi, ketNoi);
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, 'SUA_DE_XUAT_KTKL', diaChiIP, `Đề xuất #${dx.id}`, ketNoi);
    return ktklRepository.layDeXuatTheoId(id, ketNoi);
  });
}

async function xoaDeXuat(nguoiDung, id, diaChiIP) {
  canHoSo(nguoiDung);
  return chayTransaction(async (ketNoi) => {
    const dx = await khoaDeXuatCuaMinh(nguoiDung, id, ketNoi);
    await ktklRepository.xoaDeXuat(id, ketNoi);
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, 'XOA_DE_XUAT_KTKL', diaChiIP, `Đề xuất #${dx.id}: ${dx.tieuDe}`, ketNoi);
  });
}

// HR khóa đề xuất để xử lý (mặc định CHO_DUYET; trình ký lại được khi CHO_KY để đổi Giám đốc ký);
// không tự xử lý đề xuất về chính mình
async function khoaDeXuatChoXuLy(nguoiDung, id, ketNoi, trangThaiChoPhep = ['CHO_DUYET']) {
  const dx = await ktklRepository.khoaDeXuat(id, ketNoi);
  if (!dx) throw new LoiUngDung(404, 'Không tìm thấy đề xuất');
  if (!trangThaiChoPhep.includes(dx.trangThai)) throw new LoiUngDung(409, 'Đề xuất đã được xử lý');
  if (dx.nhanVienId === nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Không thể tự xử lý đề xuất về chính mình');
  return dx;
}

// Giám đốc khóa đề xuất CHO_KY được trình cho chính mình (ký / trả lại / từ chối)
async function khoaDeXuatChoKy(nguoiDung, id, ketNoi) {
  const dx = await ktklRepository.khoaDeXuat(id, ketNoi);
  if (!dx) throw new LoiUngDung(404, 'Không tìm thấy đề xuất');
  if (dx.trangThai !== 'CHO_KY') throw new LoiUngDung(409, 'Đề xuất không ở trạng thái chờ ký');
  if (dx.nguoiXuLyId !== nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Đề xuất được trình cho Giám đốc khác ký');
  if (dx.nhanVienId === nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Không thể tự ký quyết định về chính mình');
  return dx;
}

// Nhân viên nhận quyết định phải còn làm việc (hoặc tạm nghỉ với khen thưởng) tại thời điểm xử lý
async function kiemTraNhanVienConLamViec(nhanVienId, ketNoi, loaiDeXuat = 'KY_LUAT') {
  const nv = await ktklRepository.layNhanVienCoBan(nhanVienId, ketNoi, true);
  if (!nv) throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
  kiemTraTrangThaiNhanVienKtkl(nv, loaiDeXuat, 'xử lý, hãy từ chối đề xuất');
  return nv;
}

// Từ chối: HR khi đề xuất CHO_DUYET; Giám đốc được trình ký khi CHO_KY
async function tuChoiDeXuat(nguoiDung, id, body, diaChiIP) {
  canHoSo(nguoiDung);
  const ghiChuXuLy = layChuoi(body?.ghiChuXuLy, 'Lý do từ chối', { batBuoc: true, toiThieu: 3, toiDa: 500 });
  return chayTransaction(async (ketNoi) => {
    const hienTai = await ktklRepository.khoaDeXuat(id, ketNoi);
    if (!hienTai) throw new LoiUngDung(404, 'Không tìm thấy đề xuất');
    let dx;
    if (hienTai.trangThai === 'CHO_KY' && laGiamDoc(nguoiDung)) dx = await khoaDeXuatChoKy(nguoiDung, id, ketNoi);
    else if (laHR(nguoiDung)) dx = await khoaDeXuatChoXuLy(nguoiDung, id, ketNoi);
    else if (['CHO_DUYET', 'CHO_KY'].includes(hienTai.trangThai)) throw new LoiUngDung(403, 'Bạn không thể từ chối đề xuất này');
    else throw new LoiUngDung(409, 'Đề xuất đã được xử lý');
    await ktklRepository.capNhatDeXuat(id, { trangThai: 'TU_CHOI', nguoiXuLyId: nguoiDung.nhanVienId, ghiChuXuLy }, ketNoi);
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, 'TU_CHOI_DE_XUAT_KTKL', diaChiIP, `Đề xuất #${dx.id}`, ketNoi);
    return ktklRepository.layDeXuatTheoId(id, ketNoi);
  });
}

// HR trình Giám đốc ký: CHO_DUYET -> CHO_KY (nguoiXuLyId = Giám đốc được trình). HR có thể chỉnh tiêu đề / lý do / số tiền;
// nội dung gốc ghi vào nhật ký. Đang CHO_KY thì trình lại được để đổi Giám đốc ký (VD Giám đốc vắng mặt).
async function trinhKy(nguoiDung, id, body, diaChiIP) {
  canHoSo(nguoiDung);
  const nguoiKyDuyetId = layIdNhanVien(body?.nguoiKyDuyetId, 'Giám đốc ký');
  const chinhSua = docNoiDungDeXuat(body ?? {}, true);
  delete chinhSua.loaiDeXuat; // loại khen thưởng/kỷ luật giữ theo đề xuất
  const ghiChuXuLy = layChuoi(body?.ghiChuXuLy, 'Ghi chú trình ký', { toiDa: 500 });
  return chayTransaction(async (ketNoi) => {
    const dx = await khoaDeXuatChoXuLy(nguoiDung, id, ketNoi, ['CHO_DUYET', 'CHO_KY']);
    const nv = await kiemTraNhanVienConLamViec(dx.nhanVienId, ketNoi, dx.loaiDeXuat);
    const nk = await kiemTraNguoiKyDuocTrinh(nguoiDung, nguoiKyDuyetId, dx.nhanVienId, ketNoi);
    // Ghi lại nội dung gốc của các trường HR đã chỉnh để tra cứu (C6.5: ẩn giá trị số tiền nhạy cảm trong nhật ký)
    const daDoi = Object.keys(chinhSua).filter((k) => String(chinhSua[k]) !== String(dx[k]));
    // Lỗi 5 (rà soát đợt 2): chặn no-op khi đề xuất đã CHO_KY đúng Giám đốc đó và không có trường nào thay đổi
    if (dx.trangThai === 'CHO_KY' && dx.nguoiXuLyId === nguoiKyDuyetId && !daDoi.length && (!ghiChuXuLy || ghiChuXuLy === dx.ghiChuXuLy)) {
      throw new LoiUngDung(400, 'Không có thông tin nào thay đổi', MA_LOI.KHONG_CO_THAY_DOI);
    }
    // Ghi chú trống thì giữ ghi chú cũ (VD lý do Giám đốc trả lại)
    await ktklRepository.capNhatDeXuat(
      id,
      { ...chinhSua, trangThai: 'CHO_KY', nguoiXuLyId: nguoiKyDuyetId, ...(ghiChuXuLy ? { ghiChuXuLy } : {}) },
      ketNoi,
    );
    const goc = daDoi.length
      ? `; nội dung gốc: ${daDoi.map((k) => (k === 'soTienDeXuat' ? 'soTienDeXuat=(đã chỉnh)' : `${k}=${dx[k]}`)).join(' | ')}`
      : '';
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'TRINH_KY_KTKL',
      diaChiIP,
      `Đề xuất #${dx.id} (${dx.loaiDeXuat} ${nv.maNhanVien}) trình ${nk.maNhanVien} ký${goc}`.slice(0, 1000),
      ketNoi,
    );
    return ktklRepository.layDeXuatTheoId(id, ketNoi);
  });
}

// Giám đốc được trình ký: INSERT quyết định (ngày ban hành = ngày ký, số QĐ tự sinh nếu không nhập)
// + đề xuất DA_DUYET + cộng/trừ vào bảng lương nháp tháng ban hành, một transaction
async function kyDeXuat(nguoiDung, id, body, diaChiIP) {
  canHoSo(nguoiDung);
  const soQuyetDinh = layChuoi(body?.soQuyetDinh, 'Số quyết định', { toiThieu: 3, toiDa: 50 });
  const ghiChuXuLy = layChuoi(body?.ghiChuXuLy, 'Ghi chú', { toiDa: 500 });
  const banDaXem = body?.ngayCapNhat; // ngayCapNhat của đề xuất lúc Giám đốc mở xem
  return chayTransaction(async (ketNoi) => {
    const dx = await khoaDeXuatChoKy(nguoiDung, id, ketNoi);
    // HR có thể trình lại (đổi nội dung) sau khi Giám đốc mở xem: không cho ký nội dung chưa xem.
    // Bắt buộc gửi phiên bản đã xem (kiểm tra sau quyền/trạng thái để giữ đúng mã 403/404/409)
    if (banDaXem === undefined || banDaXem === null || banDaXem === '') {
      throw new LoiUngDung(400, 'Thiếu phiên bản đề xuất đã xem (ngayCapNhat), vui lòng tải lại trước khi ký');
    }
    if (String(banDaXem) !== String(dx.ngayCapNhat)) {
      throw new LoiUngDung(409, 'Đề xuất vừa được HR chỉnh sửa, vui lòng tải lại và xem nội dung trước khi ký');
    }
    // C6.1: Khắc phục độ phân giải 1 giây của DATETIME: đối chiếu thêm các trường nội dung nếu client gửi kèm
    if (
      (body?.soTienDaXem !== undefined &&
        (body.soTienDaXem === null || body.soTienDaXem === '' || Number(body.soTienDaXem) !== Number(dx.soTienDeXuat))) ||
      (body?.tieuDeDaXem !== undefined && String(body.tieuDeDaXem) !== String(dx.tieuDe)) ||
      (body?.loaiDeXuatDaXem !== undefined && String(body.loaiDeXuatDaXem) !== String(dx.loaiDeXuat))
    ) {
      throw new LoiUngDung(409, 'Nội dung đề xuất vừa thay đổi so với bản đã xem, vui lòng tải lại trước khi ký');
    }
    const nv = await kiemTraNhanVienConLamViec(dx.nhanVienId, ketNoi, dx.loaiDeXuat);
    // TH-H-07 (chốt 2026-12-23): Giám đốc là người được đề xuất -> xung đột lợi ích, 403; Giám đốc khác vẫn ký được
    if (nguoiDung.nhanVienId === dx.nhanVienId) throw new LoiUngDung(403, 'Bạn là người được đề xuất nên không thể tự ký quyết định này');
    await kiemTraNguoiKy(nguoiDung.nhanVienId, dx.nhanVienId, ketNoi);
    // M8 & D7: cho phép Giám đốc chọn ngày ban hành tùy chọn khi ký (mặc định hôm nay), không trước ngày vào làm
    const ngayBanHanh = body?.ngayBanHanh ? String(body.ngayBanHanh).trim() : ngayHomNay();
    if (!laNgayHopLe(ngayBanHanh)) throw new LoiUngDung(400, 'Ngày ban hành phải là ngày hợp lệ dạng YYYY-MM-DD');
    kiemTraNgayBanHanh(ngayBanHanh, nv.ngayVaoLam);
    const noiDung = {
      soQuyetDinh,
      loaiQuyetDinh: dx.loaiDeXuat,
      tieuDe: dx.tieuDe,
      lyDo: dx.lyDo,
      soTien: dx.soTienDeXuat,
      ngayBanHanh,
    };
    const kq = await ghiQuyetDinh(nguoiDung, noiDung, dx.nhanVienId, nguoiDung.nhanVienId, diaChiIP, ketNoi, {
      thongBaoThangKhoa: (thang, nam) =>
        `Bảng lương tháng ${thang}/${nam} đã gửi duyệt hoặc đã duyệt: hãy chọn ngày ban hành ở tháng chưa khóa, hoặc trả lại / từ chối đề xuất`,
    });
    await ktklRepository.capNhatDeXuat(
      id,
      { trangThai: 'DA_DUYET', quyetDinhId: kq.id, nguoiXuLyId: nguoiDung.nhanVienId, ...(ghiChuXuLy ? { ghiChuXuLy } : {}) },
      ketNoi,
    );
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'KY_QUYET_DINH_KTKL',
      diaChiIP,
      `${kq.soQuyetDinh} (${noiDung.loaiQuyetDinh} ${nv.maNhanVien}) từ đề xuất #${dx.id}`,
      ketNoi,
    );
    return { quyetDinh: await ktklRepository.layQuyetDinhTheoId(kq.id, ketNoi), canhBao: kq.canhBao };
  });
}

// Giám đốc trả lại để HR / người đề xuất xem xét lại: CHO_KY -> CHO_DUYET, lý do ở ghiChuXuLy
async function traLaiDeXuat(nguoiDung, id, body, diaChiIP) {
  canHoSo(nguoiDung);
  const lyDo = layChuoi(body?.ghiChuXuLy, 'Lý do trả lại', { batBuoc: true, toiThieu: 3, toiDa: 480 });
  return chayTransaction(async (ketNoi) => {
    const dx = await khoaDeXuatChoKy(nguoiDung, id, ketNoi);
    await ktklRepository.capNhatDeXuat(
      id,
      { trangThai: 'CHO_DUYET', nguoiXuLyId: nguoiDung.nhanVienId, ghiChuXuLy: `Trả lại: ${lyDo}` },
      ketNoi,
    );
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, 'TRA_LAI_DE_XUAT_KTKL', diaChiIP, `Đề xuất #${dx.id}: ${lyDo}`, ketNoi);
    return ktklRepository.layDeXuatTheoId(id, ketNoi);
  });
}

// M8: HR tự thu hồi đề xuất đang CHO_KY về CHO_DUYET để chỉnh sửa/chọn lại Giám đốc ký (không thao tác đề xuất về chính mình)
async function thuHoiDeXuat(nguoiDung, id, diaChiIP) {
  canHoSo(nguoiDung);
  return chayTransaction(async (ketNoi) => {
    const dx = await ktklRepository.khoaDeXuat(id, ketNoi);
    if (!dx) throw new LoiUngDung(404, 'Không tìm thấy đề xuất');
    if (dx.nhanVienId === nguoiDung.nhanVienId) {
      throw new LoiUngDung(403, 'Bạn không được thao tác đề xuất khen thưởng - kỷ luật về chính mình');
    }
    if (dx.trangThai !== 'CHO_KY') {
      throw new LoiUngDung(409, 'Chỉ thu hồi được đề xuất đang ở trạng thái chờ ký');
    }
    await ktklRepository.capNhatDeXuat(id, { trangThai: 'CHO_DUYET', nguoiXuLyId: null, ghiChuXuLy: 'HR thu hồi để chỉnh sửa' }, ketNoi);
    await nhatKyRepository.themNhatKy(nguoiDung.nguoiDungId, 'THU_HOI_DE_XUAT_KTKL', diaChiIP, `Đề xuất #${dx.id}`, ketNoi);
    return ktklRepository.layDeXuatTheoId(id, ketNoi);
  });
}

// ===================== Quyết định =====================

// null = toàn công ty (HR, giamDoc); quanLy: PM + của mình; nhanVien/Admin: chỉ của mình
async function layPhamViQuyetDinh(nguoiDung) {
  if (laHR(nguoiDung) || laGiamDoc(nguoiDung)) return null;
  const phongBanIds = laQuanLy(nguoiDung) ? await phamViQuanLy(nguoiDung) : [];
  return { phongBanIds, nhanVienId: nguoiDung.nhanVienId ?? 0 };
}

async function layDanhSachQuyetDinh(nguoiDung, boLoc, phanTrang) {
  const phamVi = await layPhamViQuyetDinh(nguoiDung);
  const { items, tongSo, thongKe } = await ktklRepository.layDanhSachQuyetDinh({ ...boLoc, phamVi }, phanTrang);
  return { items, thongKe, phanTrang: { trang: phanTrang.trang, kichThuoc: phanTrang.kichThuoc, tongSo } };
}

async function layChiTietQuyetDinh(nguoiDung, id) {
  const qd = await ktklRepository.layQuyetDinhTheoId(id);
  const phamVi = await layPhamViQuyetDinh(nguoiDung);
  const duocXem =
    qd && (phamVi === null || qd.nhanVienId === phamVi.nhanVienId || (qd.phongBanId != null && phamVi.phongBanIds.includes(qd.phongBanId)));
  if (!duocXem) throw new LoiUngDung(404, 'Không tìm thấy quyết định');
  return qd;
}

const layDanhSachNguoiKy = () => ktklRepository.layDanhSachNguoiKy();

// Quyết định cộng/trừ vào lương tháng ban hành: khóa bảng lương của tháng (nếu có) để chặn gửi duyệt đồng thời.
// Tháng đã gửi/duyệt lương thì không ban hành được nữa; bảng còn nháp được tính lại sau khi ghi quyết định.
async function khoaThangLuong(ngayBanHanh, ketNoi, thongBaoThangKhoa = null) {
  const [nam, thang] = ngayBanHanh.split('-').map(Number);
  const bang = await ktklRepository.khoaBangLuongTheoThang(thang, nam, ketNoi);
  if (bang && bang.trangThai !== 'BAN_NHAP') {
    throw new LoiUngDung(
      409,
      thongBaoThangKhoa
        ? thongBaoThangKhoa(thang, nam)
        : `Bảng lương tháng ${thang}/${nam} đã gửi duyệt hoặc đã duyệt, hãy chọn ngày ban hành ở tháng sau`,
    );
  }
  return bang;
}

// Ngày ban hành không vượt quá cuối tháng hiện tại và không trước ngày vào làm (D7).
// Rà soát F6: cận dưới là ngayVaoLam — mọi đường GHI quyết định (ký đề xuất, lập trực tiếp) đều gọi lại hàm này
// với ngayVaoLam trong transaction; lần gọi không có ngayVaoLam (docNoiDungQuyetDinh) chỉ là kiểm tra sớm.
// Tháng có bảng lương đã gửi/duyệt bị khoaThangLuong chặn (409). Không đặt cận theo số tháng vì giám đốc được
// lập quyết định lùi ngày cho kỳ lương cũ còn nháp.
function kiemTraNgayBanHanh(ngayBanHanh, ngayVaoLam = null) {
  const homNay = ngayHomNay();
  const [nam, thang] = homNay.split('-').map(Number);
  const cuoiThang = new Date(Date.UTC(nam, thang, 0)).toISOString().slice(0, 10);
  if (ngayBanHanh > cuoiThang) throw new LoiUngDung(400, 'Ngày ban hành không được sau tháng hiện tại');
  if (ngayVaoLam && ngayBanHanh < ngayVaoLam) {
    throw new LoiUngDung(400, `Ngày ban hành không được trước ngày vào làm của nhân viên (${ngayVaoLam})`);
  }
}

// Người ký phải là giamDoc đang làm việc và không phải người nhận quyết định
async function kiemTraNguoiKy(nguoiKyDuyetId, nhanVienId, ketNoi) {
  // Khóa chia sẻ dòng người ký: Giám đốc vừa nghỉ việc đồng thời thì chờ rồi đọc trạng thái mới (hạn chế NS 3)
  const nk = await ktklRepository.layNhanVienCoBan(nguoiKyDuyetId, ketNoi, true);
  if (!nk || !nk.laGiamDoc || !TRANG_THAI_DUOC_KTKL.includes(nk.trangThaiLamViec) || nk.trangThaiTaiKhoan !== 'DANG_HOAT_DONG') {
    throw new LoiUngDung(400, 'Người ký phải là Giám đốc đang làm việc');
  }
  if (nk.id === nhanVienId) throw new LoiUngDung(400, 'Người ký không được là người nhận quyết định');
  return nk;
}

// Giám đốc được HR trình ký: hợp lệ như người ký và không phải chính người trình (tách người trình / người ký)
async function kiemTraNguoiKyDuocTrinh(nguoiDung, nguoiKyDuyetId, nhanVienId, ketNoi) {
  if (nguoiKyDuyetId === nguoiDung.nhanVienId) throw new LoiUngDung(400, 'Không thể trình chính mình ký');
  return kiemTraNguoiKy(nguoiKyDuyetId, nhanVienId, ketNoi);
}

function docNoiDungQuyetDinh(body, macDinh = {}) {
  const ngayBanHanh = body.ngayBanHanh;
  if (typeof ngayBanHanh !== 'string' || !laNgayHopLe(ngayBanHanh)) {
    throw new LoiUngDung(400, 'Ngày ban hành phải là ngày hợp lệ dạng YYYY-MM-DD');
  }
  kiemTraNgayBanHanh(ngayBanHanh);
  const soQuyetDinh = layChuoi(body.soQuyetDinh, 'Số quyết định', { toiThieu: 3, toiDa: 50 });
  return {
    soQuyetDinh,
    loaiQuyetDinh: macDinh.loaiQuyetDinh ?? layLoai(body.loaiQuyetDinh, 'Loại quyết định'),
    tieuDe: layChuoi(body.tieuDe ?? macDinh.tieuDe, 'Tiêu đề', { batBuoc: true, toiThieu: 3, toiDa: 200 }),
    lyDo: layChuoi(body.lyDo ?? macDinh.lyDo, 'Lý do', { batBuoc: true, toiThieu: 3, toiDa: 5000 }),
    soTien: laySoTien(body.soTien, 'Số tiền', macDinh.soTien ?? 0),
    ngayBanHanh,
  };
}

// Ghi quyết định (dùng chung cho lập từ đề xuất và lập trực tiếp), trong transaction của người gọi
// Số tự sinh trùng do hai request đồng thời (năm chưa có số nào nên FOR UPDATE không khóa được dòng): sinh lại vài lần.
// Mỗi lần INSERT lỗi trùng khóa chỉ hủy câu lệnh đó, transaction vẫn tiếp tục được.
const SO_LAN_THU_SINH_SO = 3;

async function ghiQuyetDinh(nguoiDung, noiDung, nhanVienId, nguoiKyDuyetId, diaChiIP, ketNoi, { thongBaoThangKhoa = null } = {}) {
  const bangNhap = await khoaThangLuong(noiDung.ngayBanHanh, ketNoi, thongBaoThangKhoa);
  let id;
  let soQuyetDinh;
  for (let lan = 1; !id; lan += 1) {
    soQuyetDinh = noiDung.soQuyetDinh ?? (await ktklRepository.laySoQuyetDinhTiepTheo(noiDung.ngayBanHanh.slice(0, 4), ketNoi));
    try {
      id = await ktklRepository.themQuyetDinh({ ...noiDung, soQuyetDinh, nhanVienId, nguoiKyDuyetId }, ketNoi);
    } catch (loi) {
      if (loi.code !== 'ER_DUP_ENTRY') throw loi;
      if (noiDung.soQuyetDinh || lan >= SO_LAN_THU_SINH_SO) throw new LoiUngDung(409, `Số quyết định ${soQuyetDinh} đã tồn tại`);
    }
  }
  // Bảng lương tháng ban hành còn nháp: cộng/trừ ngay khoản tiền vào phiếu của người nhận (giữ chỉnh sửa tay của HR)
  let canhBao = null;
  if (bangNhap) {
    const soTienThem = noiDung.loaiQuyetDinh === 'KY_LUAT' ? -noiDung.soTien : noiDung.soTien;
    const kq = await luongService.congThuongPhatVaoPhieuNhap(bangNhap, nhanVienId, soTienThem, ketNoi);
    if (kq) {
      // Hành động riêng: không tính là "tham gia lập bảng" (daThamGiaLapBang), giamDoc lập quyết định vẫn duyệt được bảng
      await nhatKyRepository.themNhatKy(
        nguoiDung.nguoiDungId,
        'TINH_LAI_BANG_LUONG_KTKL',
        diaChiIP,
        `${bangNhap.maBangLuong} ${kq.maNhanVien}: thuongKPI ${kq.thuongCu} -> ${kq.thuongMoi} (áp dụng ${soQuyetDinh})`.slice(0, 1000),
        ketNoi,
      );
      canhBao = `Đã cập nhật phiếu lương của ${kq.maNhanVien} trong bảng lương nháp ${bangNhap.maBangLuong}`;
      // Phạt vượt trần 30% thực trả (BLLĐ 2019) / vượt thu nhập
      if (kq.phatBiCat) canhBao += `. Lưu ý phạt vượt trần 30% (phạt vượt thu nhập bị bỏ): ${kq.maNhanVien} ${kq.phatBiCat}`;
      if (kq.daGhiDeThueTay) {
        canhBao += '. Lưu ý: thuế TNCN trước đó đã được HR chỉnh tay và vừa được tính lại tự động, HR cần kiểm tra lại';
      }
    } else if (noiDung.soTien > 0) {
      canhBao = `Nhân viên chưa có phiếu trong bảng lương nháp ${bangNhap.maBangLuong}, HR cần bấm "Tính lại" để áp dụng khoản tiền này`;
    }
  }
  // Lương chỉ tính cho người có hợp đồng hiệu lực trong tháng: không có thì khoản tiền không vào phiếu nào
  if (noiDung.soTien > 0) {
    const { tuNgay, denNgay } = khoangNgayCuaThang(noiDung.ngayBanHanh.slice(0, 7));
    const dsHd = await luongRepository.layNhanVienTinhLuong(tuNgay, denNgay, ketNoi, nhanVienId);
    if (!dsHd.length) {
      canhBao = [canhBao, 'Nhân viên không có hợp đồng hiệu lực trong tháng ban hành nên số tiền sẽ không được tính vào lương']
        .filter(Boolean)
        .join('. ');
    } else if (!bangNhap && noiDung.loaiQuyetDinh === 'KY_LUAT') {
      // E6 & Lỗi 4 (rà soát đợt 2): cộng dồn tổng mức phạt KY_LUAT trong tháng để cảnh báo sớm trần 30% BLLĐ 2019
      const tongKyLuatThang = await ktklRepository.tongKyLuatTrongThang(nhanVienId, tuNgay, denNgay, ketNoi);
      if (tongKyLuatThang > 0.3 * dsHd[0].luongCoBan) {
        canhBao = [
          canhBao,
          'Lưu ý: tổng mức phạt trong tháng vượt 30% lương cơ bản — khi tính lương hệ thống sẽ giới hạn khấu trừ tối đa 30% lương thực trả theo BLLĐ 2019',
        ]
          .filter(Boolean)
          .join('. ');
      }
    }
  }
  return { id, soQuyetDinh, canhBao };
}

// Giám đốc lập quyết định trực tiếp và tự ký (HR lập trực tiếp thì đi qua đề xuất CHO_KY, xem taoDeXuat)
async function taoQuyetDinh(nguoiDung, body, diaChiIP) {
  canHoSo(nguoiDung);
  const nhanVienId = layIdNhanVien(body?.nhanVienId, 'Nhân viên');
  const noiDung = docNoiDungQuyetDinh(body ?? {});
  const nguoiKyDuyetId = nguoiDung.nhanVienId;
  return chayTransaction(async (ketNoi) => {
    const nv = await ktklRepository.layNhanVienCoBan(nhanVienId, ketNoi, true);
    if (!nv) throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
    if (nv.id === nguoiDung.nhanVienId) throw new LoiUngDung(400, 'Không thể lập quyết định cho chính mình');
    kiemTraTrangThaiNhanVienKtkl(nv, noiDung.loaiQuyetDinh, 'lập quyết định');
    kiemTraNgayBanHanh(noiDung.ngayBanHanh, nv.ngayVaoLam);
    await kiemTraNguoiKy(nguoiKyDuyetId, nhanVienId, ketNoi);
    const { id, soQuyetDinh, canhBao } = await ghiQuyetDinh(nguoiDung, noiDung, nhanVienId, nguoiKyDuyetId, diaChiIP, ketNoi);
    await nhatKyRepository.themNhatKy(
      nguoiDung.nguoiDungId,
      'LAP_QUYET_DINH_KTKL',
      diaChiIP,
      `${soQuyetDinh} (${noiDung.loaiQuyetDinh} ${nv.maNhanVien})`,
      ketNoi,
    );
    return { quyetDinh: await ktklRepository.layQuyetDinhTheoId(id, ketNoi), canhBao };
  });
}

// M8: Giám đốc hủy quyết định ký nhầm khi bảng lương tháng ban hành chưa khóa (CHO_DUYET/DA_DUYET).
// Nếu tháng đó có bảng lương BAN_NHAP thì tự trừ lại khoản thưởng/phạt đã cộng; gỡ liên kết đề xuất về CHO_DUYET.
async function huyQuyetDinh(nguoiDung, id, body, diaChiIP) {
  canHoSo(nguoiDung);
  const lyDo = layChuoi(body?.lyDo, 'Lý do hủy quyết định', { batBuoc: true, toiThieu: 3, toiDa: 500 });
  // Đọc ngayBanHanh trước transaction trên cùng kết nối (docTruoc) để khóa bangtonghopluong TRƯỚC quyetdinhkhenthuongkyluat (khớp thứ tự khóa của luongService.tinhLaiBang, tránh deadlock)
  return chayTransaction(
    async (ketNoi, qdBanDau) => {
      if (!qdBanDau) throw new LoiUngDung(404, 'Không tìm thấy quyết định');
      const bangNhap = await khoaThangLuong(
        qdBanDau.ngayBanHanh,
        ketNoi,
        (thang, nam) => `Bảng lương tháng ${thang}/${nam} đã gửi duyệt hoặc đã duyệt, không thể hủy quyết định thuộc tháng này`,
      );
      const qd = await ktklRepository.khoaQuyetDinh(id, ketNoi);
      if (!qd) throw new LoiUngDung(404, 'Không tìm thấy quyết định');
      if (qd.nhanVienId === nguoiDung.nhanVienId) {
        throw new LoiUngDung(403, 'Bạn không được tự hủy quyết định khen thưởng - kỷ luật của chính mình');
      }
      // Rà soát A2: chỉ người ký được hủy; người ký đã nghỉ/mất vai trò giamDoc/khóa tài khoản thì Giám đốc khác hủy thay
      if (qd.nguoiKyDuyetId !== nguoiDung.nhanVienId) {
        const nguoiKy = await ktklRepository.layNhanVienCoBan(qd.nguoiKyDuyetId, ketNoi, true);
        const nguoiKyConHieuLuc =
          nguoiKy?.laGiamDoc && TRANG_THAI_DUOC_KTKL.includes(nguoiKy.trangThaiLamViec) && nguoiKy.trangThaiTaiKhoan === 'DANG_HOAT_DONG';
        if (nguoiKyConHieuLuc) {
          throw new LoiUngDung(403, 'Chỉ Giám đốc đã ký quyết định này mới được hủy');
        }
      }
      // Xóa quyết định & gỡ liên kết đề xuất TRƯỚC khi gọi congThuongPhatVaoPhieuNhap để layThuongPhatTrongThang thấy trạng thái sau xóa
      await ktklRepository.goLienKetDeXuatTheoQuyetDinh(id, `Hủy quyết định ${qd.soQuyetDinh}: ${lyDo}`.slice(0, 500), ketNoi);
      await ktklRepository.xoaQuyetDinh(id, ketNoi);
      let canhBao = null;
      if (bangNhap && qd.soTien > 0) {
        const soTienHoan = qd.loaiQuyetDinh === 'KY_LUAT' ? qd.soTien : -qd.soTien;
        const kq = await luongService.congThuongPhatVaoPhieuNhap(bangNhap, qd.nhanVienId, soTienHoan, ketNoi);
        if (kq) {
          await nhatKyRepository.themNhatKy(
            nguoiDung.nguoiDungId,
            'TINH_LAI_BANG_LUONG_KTKL',
            diaChiIP,
            `${bangNhap.maBangLuong} ${kq.maNhanVien}: thuongKPI ${kq.thuongCu} -> ${kq.thuongMoi} (hủy ${qd.soQuyetDinh})`.slice(0, 1000),
            ketNoi,
          );
          canhBao = `Đã cập nhật lại phiếu lương của ${kq.maNhanVien} trong bảng lương nháp ${bangNhap.maBangLuong}`;
          if (kq.daGhiDeThueTay) {
            canhBao += '. Lưu ý: thuế TNCN trước đó đã được HR chỉnh tay và vừa được tính lại tự động, HR cần kiểm tra lại';
          }
        }
      }
      await nhatKyRepository.themNhatKy(
        nguoiDung.nguoiDungId,
        'HUY_QUYET_DINH_KTKL',
        diaChiIP,
        `${qd.soQuyetDinh} (${qd.loaiQuyetDinh}): ${lyDo}`.slice(0, 1000),
        ketNoi,
      );
      return { soQuyetDinh: qd.soQuyetDinh, canhBao };
    },
    (ketNoi) => ktklRepository.layQuyetDinhTheoId(id, ketNoi),
  );
}

module.exports = {
  layDanhSachDeXuat,
  demDeXuat,
  layChiTietDeXuat,
  taoDeXuat,
  suaDeXuat,
  xoaDeXuat,
  tuChoiDeXuat,
  trinhKy,
  kyDeXuat,
  traLaiDeXuat,
  thuHoiDeXuat,
  layDanhSachQuyetDinh,
  layChiTietQuyetDinh,
  layDanhSachNguoiKy,
  taoQuyetDinh,
  huyQuyetDinh,
};

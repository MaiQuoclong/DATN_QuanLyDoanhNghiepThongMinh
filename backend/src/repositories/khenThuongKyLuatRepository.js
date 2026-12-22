const { pool } = require('../config/ketNoiCsdl');

// Người dùng của nhân viên có vai trò giamDoc (người được ký quyết định)
const SQL_LA_GIAM_DOC = `EXISTS (SELECT 1 FROM nguoidungvaitro ndvt JOIN vaitro vt ON vt.id = ndvt.vaiTroId
  WHERE ndvt.nguoiDungId = nv.nguoiDungId AND vt.maVaiTro = 'giamDoc')`;

const thoatLike = (tuKhoa) => `%${String(tuKhoa).replace(/[\\%_]/g, '\\$&')}%`;

function themDieuKienIn(dieuKien, thamSo, cot, danhSach) {
  if (!danhSach) return;
  if (!danhSach.length) {
    dieuKien.push('1 = 0');
    return;
  }
  dieuKien.push(`${cot} IN (${danhSach.map(() => '?').join(', ')})`);
  thamSo.push(...danhSach);
}

// Nhân viên kèm phòng ban hiện tại và cờ giamDoc (kiểm tra phạm vi, người ký).
// khoa = true: khóa chia sẻ dòng nhanvien (current read) để tránh đọc snapshot cũ (REPEATABLE READ) khi đổi trạng thái đồng thời.
async function layNhanVienCoBan(id, ketNoi = pool, khoa = false) {
  let nvKhoa = null;
  if (khoa && ketNoi !== pool) {
    const [d] = await ketNoi.execute(
      `SELECT nv.id, nv.trangThaiLamViec, cdpb.phongBanId
         FROM nhanvien nv LEFT JOIN chucdanhphongban cdpb ON cdpb.id = nv.chucDanhPhongBanId
        WHERE nv.id = ? LOCK IN SHARE MODE`,
      [id],
    );
    nvKhoa = d[0] ?? null;
    if (!nvKhoa) return null;
  }
  const [dong] = await ketNoi.execute(
    `SELECT nv.id, nv.maNhanVien, nv.hoVaTen, nv.ngayVaoLam, nv.trangThaiLamViec, cdpb.phongBanId, ${SQL_LA_GIAM_DOC} AS laGiamDoc,
            nd.trangThai AS trangThaiTaiKhoan
       FROM nhanvien nv LEFT JOIN chucdanhphongban cdpb ON cdpb.id = nv.chucDanhPhongBanId
       LEFT JOIN nguoidung nd ON nd.id = nv.nguoiDungId
      WHERE nv.id = ?`,
    [id],
  );
  if (!dong[0]) return null;
  return {
    ...dong[0],
    ...(nvKhoa ? { trangThaiLamViec: nvKhoa.trangThaiLamViec, phongBanId: nvKhoa.phongBanId } : {}),
    laGiamDoc: Boolean(dong[0].laGiamDoc),
  };
}

// Giám đốc đang làm việc, tài khoản hoạt động (danh sách người ký)
async function layDanhSachNguoiKy() {
  const [dong] = await pool.execute(
    `SELECT nv.id, nv.maNhanVien, nv.hoVaTen FROM nhanvien nv
       JOIN nguoidung nd ON nd.id = nv.nguoiDungId
      WHERE ${SQL_LA_GIAM_DOC} AND nv.trangThaiLamViec IN ('THU_VIEC', 'CHINH_THUC') AND nd.trangThai = 'DANG_HOAT_DONG'
      ORDER BY nv.maNhanVien`,
  );
  return dong;
}

// Bảng lương của tháng (khóa để chặn chốt lương đồng thời khi ban hành quyết định)
async function khoaBangLuongTheoThang(thang, nam, ketNoi) {
  const [dong] = await ketNoi.execute(
    'SELECT id, maBangLuong, thang, nam, trangThai, ngayTao FROM bangtonghopluong WHERE thang = ? AND nam = ? FOR UPDATE',
    [thang, nam],
  );
  return dong[0] ?? null;
}

// ===================== Đề xuất =====================

const COT_DE_XUAT = `dx.id, dx.nguoiDeXuatId, ndx.maNhanVien AS maNguoiDeXuat, ndx.hoVaTen AS tenNguoiDeXuat,
       dx.nhanVienId, nv.maNhanVien, nv.hoVaTen, pb.tenPhongBan,
       dx.loaiDeXuat, dx.tieuDe, dx.lyDo, dx.soTienDeXuat, dx.trangThai,
       dx.nguoiXuLyId, nxl.hoVaTen AS tenNguoiXuLy, dx.ghiChuXuLy,
       dx.quyetDinhId, qd.soQuyetDinh, dx.ngayTao, dx.ngayCapNhat`;
const NOI_DE_XUAT = `FROM dexuatkhenthuongkyluat dx
       JOIN nhanvien ndx ON ndx.id = dx.nguoiDeXuatId
       JOIN nhanvien nv ON nv.id = dx.nhanVienId
       LEFT JOIN chucdanhphongban cdpb ON cdpb.id = nv.chucDanhPhongBanId
       LEFT JOIN phongban pb ON pb.id = cdpb.phongBanId
       LEFT JOIN nhanvien nxl ON nxl.id = dx.nguoiXuLyId
       LEFT JOIN quyetdinhkhenthuongkyluat qd ON qd.id = dx.quyetDinhId`;

const chuanHoaDeXuat = (d) => d && { ...d, soTienDeXuat: Number(d.soTienDeXuat ?? 0) };

function dieuKienDeXuat({ trangThai, loaiDeXuat, nguoiDeXuatId, nguoiXuLyId, boQuaNhanVienId, tuKhoa }) {
  const dieuKien = [];
  const thamSo = [];
  if (boQuaNhanVienId) {
    dieuKien.push('dx.nhanVienId <> ?');
    thamSo.push(boQuaNhanVienId);
  }
  if (trangThai) {
    dieuKien.push('dx.trangThai = ?');
    thamSo.push(trangThai);
  }
  if (loaiDeXuat) {
    dieuKien.push('dx.loaiDeXuat = ?');
    thamSo.push(loaiDeXuat);
  }
  if (nguoiDeXuatId) {
    dieuKien.push('dx.nguoiDeXuatId = ?');
    thamSo.push(nguoiDeXuatId);
  }
  if (nguoiXuLyId) {
    dieuKien.push('dx.nguoiXuLyId = ?');
    thamSo.push(nguoiXuLyId);
  }
  if (tuKhoa) {
    const mau = thoatLike(tuKhoa);
    dieuKien.push('(nv.maNhanVien LIKE ? OR nv.hoVaTen LIKE ? OR dx.tieuDe LIKE ?)');
    thamSo.push(mau, mau, mau);
  }
  return { where: dieuKien.length ? `WHERE ${dieuKien.join(' AND ')}` : '', thamSo };
}

async function layDanhSachDeXuat(boLoc, { viTri, soLuong }) {
  const { where, thamSo } = dieuKienDeXuat(boLoc);
  const [dong] = await pool.query(
    `SELECT ${COT_DE_XUAT} ${NOI_DE_XUAT} ${where}
      ORDER BY FIELD(dx.trangThai, 'CHO_KY', 'CHO_DUYET') DESC, dx.ngayTao DESC, dx.id DESC LIMIT ? OFFSET ?`,
    [...thamSo, Number(soLuong), Number(viTri)],
  );
  const [[dem]] = await pool.query(`SELECT COUNT(*) AS tongSo ${NOI_DE_XUAT} ${where}`, thamSo);
  return { items: dong.map(chuanHoaDeXuat), tongSo: Number(dem.tongSo) };
}

async function demDeXuat(boLoc) {
  const { where, thamSo } = dieuKienDeXuat(boLoc);
  const [[dem]] = await pool.query(`SELECT COUNT(*) AS tongSo ${NOI_DE_XUAT} ${where}`, thamSo);
  return Number(dem.tongSo);
}

async function layDeXuatTheoId(id, ketNoi = pool) {
  const [dong] = await ketNoi.execute(`SELECT ${COT_DE_XUAT} ${NOI_DE_XUAT} WHERE dx.id = ?`, [id]);
  return chuanHoaDeXuat(dong[0]) ?? null;
}

async function khoaDeXuat(id, ketNoi) {
  const [dong] = await ketNoi.execute(
    `SELECT id, nguoiDeXuatId, nhanVienId, loaiDeXuat, tieuDe, lyDo, soTienDeXuat, trangThai, nguoiXuLyId, ghiChuXuLy, ngayCapNhat
       FROM dexuatkhenthuongkyluat WHERE id = ? FOR UPDATE`,
    [id],
  );
  return dong[0] ? { ...dong[0], soTienDeXuat: Number(dong[0].soTienDeXuat ?? 0) } : null;
}

// trangThai CHO_DUYET (quanLy/giamDoc đề xuất) hoặc CHO_KY (HR lập trực tiếp, nguoiXuLyId = giamDoc được trình ký)
async function themDeXuat(
  { nguoiDeXuatId, nhanVienId, loaiDeXuat, tieuDe, lyDo, soTienDeXuat, trangThai = 'CHO_DUYET', nguoiXuLyId = null },
  ketNoi,
) {
  const [kq] = await ketNoi.execute(
    `INSERT INTO dexuatkhenthuongkyluat (nguoiDeXuatId, nhanVienId, loaiDeXuat, tieuDe, lyDo, soTienDeXuat, trangThai, nguoiXuLyId)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [nguoiDeXuatId, nhanVienId, loaiDeXuat, tieuDe, lyDo, soTienDeXuat, trangThai, nguoiXuLyId],
  );
  return kq.insertId;
}

const COT_SUA_DE_XUAT = ['loaiDeXuat', 'tieuDe', 'lyDo', 'soTienDeXuat', 'trangThai', 'nguoiXuLyId', 'ghiChuXuLy', 'quyetDinhId'];

async function capNhatDeXuat(id, thayDoi, ketNoi) {
  const cot = Object.keys(thayDoi).filter((k) => COT_SUA_DE_XUAT.includes(k));
  if (!cot.length) return;
  await ketNoi.execute(`UPDATE dexuatkhenthuongkyluat SET ${cot.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [
    ...cot.map((k) => thayDoi[k]),
    id,
  ]);
}

async function xoaDeXuat(id, ketNoi) {
  await ketNoi.execute('DELETE FROM dexuatkhenthuongkyluat WHERE id = ?', [id]);
}

// ===================== Quyết định =====================

const COT_QUYET_DINH = `qd.id, qd.soQuyetDinh, qd.nhanVienId, nv.maNhanVien, nv.hoVaTen, pb.id AS phongBanId, pb.tenPhongBan,
       qd.loaiQuyetDinh, qd.tieuDe, qd.soTien, qd.lyDo, qd.ngayBanHanh,
       qd.nguoiKyDuyetId, nk.maNhanVien AS maNguoiKy, nk.hoVaTen AS tenNguoiKy,
       (${SQL_LA_GIAM_DOC.replaceAll('nv.nguoiDungId', 'nk.nguoiDungId')} AND nk.trangThaiLamViec IN ('THU_VIEC', 'CHINH_THUC')
         AND EXISTS (SELECT 1 FROM nguoidung ndk WHERE ndk.id = nk.nguoiDungId AND ndk.trangThai = 'DANG_HOAT_DONG')) AS nguoiKyConHieuLuc,
       (SELECT dx.id FROM dexuatkhenthuongkyluat dx WHERE dx.quyetDinhId = qd.id LIMIT 1) AS deXuatId`;
const NOI_QUYET_DINH = `FROM quyetdinhkhenthuongkyluat qd
       JOIN nhanvien nv ON nv.id = qd.nhanVienId
       LEFT JOIN chucdanhphongban cdpb ON cdpb.id = nv.chucDanhPhongBanId
       LEFT JOIN phongban pb ON pb.id = cdpb.phongBanId
       JOIN nhanvien nk ON nk.id = qd.nguoiKyDuyetId`;

const chuanHoaQuyetDinh = (d) =>
  d && {
    ...d,
    soTien: Number(d.soTien ?? 0),
    ...(d.nguoiKyConHieuLuc !== undefined ? { nguoiKyConHieuLuc: Boolean(Number(d.nguoiKyConHieuLuc)) } : {}),
  };

// phamVi: null = toàn công ty; { phongBanIds, nhanVienId } = phòng ban quản lý + của chính mình
function dieuKienQuyetDinh({ loaiQuyetDinh, nhanVienId, phongBanId, nam, tuKhoa, phamVi }) {
  const dieuKien = [];
  const thamSo = [];
  if (loaiQuyetDinh) {
    dieuKien.push('qd.loaiQuyetDinh = ?');
    thamSo.push(loaiQuyetDinh);
  }
  if (nhanVienId) {
    dieuKien.push('qd.nhanVienId = ?');
    thamSo.push(nhanVienId);
  }
  if (phongBanId) {
    dieuKien.push('cdpb.phongBanId = ?');
    thamSo.push(phongBanId);
  }
  if (nam) {
    dieuKien.push('qd.ngayBanHanh BETWEEN ? AND ?'); // rà soát F3: không bọc YEAR() quanh cột
    thamSo.push(`${nam}-01-01`, `${nam}-12-31`);
  }
  if (tuKhoa) {
    const mau = thoatLike(tuKhoa);
    dieuKien.push('(qd.soQuyetDinh LIKE ? OR nv.maNhanVien LIKE ? OR nv.hoVaTen LIKE ? OR qd.tieuDe LIKE ?)');
    thamSo.push(mau, mau, mau, mau);
  }
  if (phamVi) {
    const trong = [];
    themDieuKienIn(trong, thamSo, 'cdpb.phongBanId', phamVi.phongBanIds);
    dieuKien.push(`(${trong[0]} OR qd.nhanVienId = ?)`);
    thamSo.push(phamVi.nhanVienId ?? 0);
  }
  return { where: dieuKien.length ? `WHERE ${dieuKien.join(' AND ')}` : '', thamSo };
}

async function layDanhSachQuyetDinh(boLoc, { viTri, soLuong }) {
  const { where, thamSo } = dieuKienQuyetDinh(boLoc);
  const [dong] = await pool.query(
    `SELECT ${COT_QUYET_DINH} ${NOI_QUYET_DINH} ${where}
      ORDER BY qd.ngayBanHanh DESC, qd.id DESC LIMIT ? OFFSET ?`,
    [...thamSo, Number(soLuong), Number(viTri)],
  );
  const [[tong]] = await pool.query(
    `SELECT COUNT(*) AS tongSo,
            COALESCE(SUM(CASE WHEN qd.loaiQuyetDinh = 'KHEN_THUONG' THEN qd.soTien END), 0) AS tongKhenThuong,
            COALESCE(SUM(CASE WHEN qd.loaiQuyetDinh = 'KY_LUAT' THEN qd.soTien END), 0) AS tongKyLuat,
            SUM(qd.loaiQuyetDinh = 'KHEN_THUONG') AS soKhenThuong, SUM(qd.loaiQuyetDinh = 'KY_LUAT') AS soKyLuat
       ${NOI_QUYET_DINH} ${where}`,
    thamSo,
  );
  return {
    items: dong.map(chuanHoaQuyetDinh),
    tongSo: Number(tong.tongSo),
    thongKe: {
      soKhenThuong: Number(tong.soKhenThuong ?? 0),
      soKyLuat: Number(tong.soKyLuat ?? 0),
      tongKhenThuong: Number(tong.tongKhenThuong),
      tongKyLuat: Number(tong.tongKyLuat),
    },
  };
}

async function layQuyetDinhTheoId(id, ketNoi = pool) {
  const [dong] = await ketNoi.execute(`SELECT ${COT_QUYET_DINH} ${NOI_QUYET_DINH} WHERE qd.id = ?`, [id]);
  return chuanHoaQuyetDinh(dong[0]) ?? null;
}

// Số quyết định tự sinh QD<năm>-NNNN: khóa số lớn nhất của năm để hai request không lấy trùng.
// C6.3: Đối chiếu thêm nhật ký HUY_QUYET_DINH_KTKL để không cấp trùng lại số QĐ vừa bị hủy xóa cứng.
async function laySoQuyetDinhTiepTheo(nam, ketNoi) {
  const tienTo = `QD${nam}-`;
  const [dong] = await ketNoi.execute(
    `SELECT soQuyetDinh FROM quyetdinhkhenthuongkyluat
      WHERE soQuyetDinh LIKE ? AND soQuyetDinh REGEXP ? ORDER BY CHAR_LENGTH(soQuyetDinh) DESC, soQuyetDinh DESC LIMIT 1 FOR UPDATE`,
    [`${tienTo}%`, `^QD${nam}-[0-9]+$`],
  );
  let soLonNhat = dong[0] ? Number(dong[0].soQuyetDinh.slice(tienTo.length)) : 0;
  const [dongHuy] = await ketNoi.execute(
    `SELECT chiTiet FROM nhatkyhethong
      WHERE hanhDong = 'HUY_QUYET_DINH_KTKL' AND chiTiet LIKE ?`,
    [`${tienTo}%`],
  );
  const mau = new RegExp(`^QD${nam}-([0-9]+)\\b`);
  for (const r of dongHuy) {
    const khop = String(r.chiTiet ?? '').match(mau);
    if (khop) soLonNhat = Math.max(soLonNhat, Number(khop[1]));
  }
  return `${tienTo}${String(soLonNhat + 1).padStart(4, '0')}`;
}

async function themQuyetDinh({ soQuyetDinh, nhanVienId, loaiQuyetDinh, tieuDe, soTien, lyDo, ngayBanHanh, nguoiKyDuyetId }, ketNoi) {
  const [kq] = await ketNoi.execute(
    `INSERT INTO quyetdinhkhenthuongkyluat (soQuyetDinh, nhanVienId, loaiQuyetDinh, tieuDe, soTien, lyDo, ngayBanHanh, nguoiKyDuyetId)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [soQuyetDinh, nhanVienId, loaiQuyetDinh, tieuDe, soTien, lyDo, ngayBanHanh, nguoiKyDuyetId],
  );
  return kq.insertId;
}

async function khoaQuyetDinh(id, ketNoi) {
  const [dong] = await ketNoi.execute(
    `SELECT id, soQuyetDinh, nhanVienId, loaiQuyetDinh, tieuDe, soTien,
            DATE_FORMAT(ngayBanHanh, '%Y-%m-%d') AS ngayBanHanh, nguoiKyDuyetId
       FROM quyetdinhkhenthuongkyluat WHERE id = ? FOR UPDATE`,
    [id],
  );
  return chuanHoaQuyetDinh(dong[0]) ?? null;
}

// Hủy quyết định: đề xuất về CHO_DUYET (không phải CHO_KY) có chủ đích (rà soát F7) — quyết định đã bị người ký hủy,
// HR phải xem xét lại nội dung và trình ký lại (chọn lại giamDoc), tránh đề xuất tự quay về hàng chờ ký của người vừa hủy.
async function goLienKetDeXuatTheoQuyetDinh(quyetDinhId, ghiChuXuLy, ketNoi) {
  await ketNoi.execute(
    `UPDATE dexuatkhenthuongkyluat
        SET trangThai = 'CHO_DUYET', quyetDinhId = NULL, nguoiXuLyId = NULL, ghiChuXuLy = ?
      WHERE quyetDinhId = ?`,
    [ghiChuXuLy, quyetDinhId],
  );
}

async function xoaQuyetDinh(id, ketNoi) {
  await ketNoi.execute('DELETE FROM quyetdinhkhenthuongkyluat WHERE id = ?', [id]);
}

// Đề xuất về nhân viên còn chờ xử lý / chờ ký
async function demDeXuatDangXuLyCuaNhanVien(nhanVienId, ketNoi = pool) {
  const [[d]] = await ketNoi.execute(
    "SELECT COUNT(*) AS so FROM dexuatkhenthuongkyluat WHERE nhanVienId = ? AND trangThai IN ('CHO_DUYET', 'CHO_KY')",
    [nhanVienId],
  );
  return Number(d.so);
}

// Lỗi 4 (rà soát đợt 2): tổng mức phạt kỷ luật của nhân viên trong tháng (phục vụ cảnh báo sớm trần 30% BLLĐ 2019)
async function tongKyLuatTrongThang(nhanVienId, tuNgay, denNgay, ketNoi = pool) {
  const [[d]] = await ketNoi.execute(
    `SELECT COALESCE(SUM(soTien), 0) AS tong
       FROM quyetdinhkhenthuongkyluat
      WHERE nhanVienId = ? AND loaiQuyetDinh = 'KY_LUAT' AND ngayBanHanh BETWEEN ? AND ?`,
    [nhanVienId, tuNgay, denNgay],
  );
  return Number(d?.tong ?? 0);
}

module.exports = {
  layNhanVienCoBan,
  layDanhSachNguoiKy,
  khoaBangLuongTheoThang,
  layDanhSachDeXuat,
  demDeXuat,
  layDeXuatTheoId,
  khoaDeXuat,
  themDeXuat,
  capNhatDeXuat,
  xoaDeXuat,
  layDanhSachQuyetDinh,
  layQuyetDinhTheoId,
  khoaQuyetDinh,
  goLienKetDeXuatTheoQuyetDinh,
  xoaQuyetDinh,
  laySoQuyetDinhTiepTheo,
  themQuyetDinh,
  demDeXuatDangXuLyCuaNhanVien,
  tongKyLuatTrongThang,
};

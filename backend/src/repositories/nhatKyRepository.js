const { pool } = require('../config/ketNoiCsdl');
const { TIEN_TO_MAT_KHAU_TAM_TAO_MOI } = require('../utils/matKhauTam');
const { HANH_DONG_DOI_TRANG_THAI_LAM_VIEC, tienToDoiTrangThai } = require('../utils/mauNhatKy');

// ketNoi: truyền connection khi cần ghi chung transaction với nghiệp vụ
async function themNhatKy(nguoiDungId, hanhDong, diaChiIP, chiTiet = null, ketNoi = pool) {
  await ketNoi.execute('INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, diaChiIP, chiTiet) VALUES (?, ?, ?, ?)', [
    nguoiDungId,
    hanhDong,
    diaChiIP ?? null,
    chiTiet ?? null,
  ]);
}

// Mốc mật khẩu của người dùng, tính trong SQL để tránh lệch múi giờ giữa Node và CSDL.
// idThayDoiGanNhat tính cả lần khóa tài khoản: token cấp trước khi khóa bị thu hồi, kể cả khi sau đó được mở khóa.
// So thứ tự bằng id (datetime chỉ chính xác tới giây); số giây trôi qua dùng TIMESTAMPDIFF với NOW() của CSDL.
// M3: nếu RESET_MAT_KHAU_TAM mới nhất là lúc HR tạo nhân viên mới, trả thêm cờ laTaoMoiTaiKhoan và
// giayTuMocTaoMoi = giây kể từ GREATEST(thoiGianTao, ngayVaoLam 00:00:00) để áp hạn 72 giờ,
// nhưng mốc không muộn hơn thoiGianTao + 4 ngày: mật khẩu tạm sống tối đa 7 ngày kể từ lúc cấp
// (ngayVaoLam ở xa trong tương lai hoặc bị sửa lùi không kéo dài được hạn; OWASP ASVS V2.3.1).
async function layMocMatKhau(nguoiDungId) {
  const [dong] = await pool.execute(
    `SELECT
        MAX(CASE WHEN nk.hanhDong = 'RESET_MAT_KHAU_TAM' THEN nk.id END) AS idReset,
        MAX(CASE WHEN nk.hanhDong = 'DOI_MAT_KHAU' THEN nk.id END) AS idDoi,
        MAX(nk.id) AS idThayDoiGanNhat,
        TIMESTAMPDIFF(SECOND, MAX(CASE WHEN nk.hanhDong = 'RESET_MAT_KHAU_TAM' THEN nk.thoiGianTao END), NOW()) AS giayTuReset
       FROM nhatkyhethong nk
      WHERE nk.nguoiDungId = ?
        AND nk.hanhDong IN ('RESET_MAT_KHAU_TAM', 'DOI_MAT_KHAU', 'KHOA_TAI_KHOAN', 'KHOA_TAI_KHOAN_NGHI_VIEC')`,
    [nguoiDungId],
  );
  const moc = dong[0];
  if (moc?.idReset) {
    const [resetMoi] = await pool.execute(
      `SELECT nk.chiTiet,
              TIMESTAMPDIFF(
                SECOND,
                LEAST(
                  GREATEST(nk.thoiGianTao, COALESCE(CAST(nv.ngayVaoLam AS DATETIME), nk.thoiGianTao)),
                  nk.thoiGianTao + INTERVAL 4 DAY
                ),
                NOW()
              ) AS giayTuMocTaoMoi
         FROM nhatkyhethong nk
         LEFT JOIN nhanvien nv ON nv.nguoiDungId = nk.nguoiDungId
        WHERE nk.id = ? LIMIT 1`,
      [moc.idReset],
    );
    const chiTiet = resetMoi[0]?.chiTiet ?? '';
    moc.laTaoMoiTaiKhoan = chiTiet.startsWith(TIEN_TO_MAT_KHAU_TAM_TAO_MOI);
    moc.giayTuMocTaoMoi = resetMoi[0]?.giayTuMocTaoMoi ?? moc.giayTuReset;
  } else {
    moc.laTaoMoiTaiKhoan = false;
    moc.giayTuMocTaoMoi = null;
  }
  return moc;
}

// chiTiet của bản ghi DANG_XUAT: mã phiên (jti) của token bị thu hồi
function chiTietDangXuat(maPhien) {
  return `maPhien=${maPhien}`;
}

async function ghiDangXuatPhien(nguoiDungId, maPhien, diaChiIP) {
  await themNhatKy(nguoiDungId, 'DANG_XUAT', diaChiIP, chiTietDangXuat(maPhien));
}

async function layIdNhatKyLonNhat() {
  const [dong] = await pool.execute('SELECT COALESCE(MAX(id), 0) AS moc FROM nhatkyhethong');
  return Number(dong[0].moc);
}

// Token có mã phiên này đã đăng xuất chưa. Chỉ xét bản ghi sau mocNhatKy (id lúc cấp token, nằm trong token đã ký):
// quét theo khoảng khóa chính thay vì toàn bộ lịch sử nhật ký của người dùng ở mỗi request.
async function daDangXuatPhien(nguoiDungId, maPhien, mocNhatKy) {
  const [dong] = await pool.execute(
    `SELECT 1 FROM nhatkyhethong
      WHERE id > ? AND nguoiDungId = ? AND hanhDong = 'DANG_XUAT' AND chiTiet = ?
      LIMIT 1`,
    [mocNhatKy, nguoiDungId, chiTietDangXuat(maPhien)],
  );
  return dong.length > 0;
}

// C2.2: Đếm số lần đăng nhập thất bại liên tiếp (và cờ đã ghi DANG_NHAP_TAM_KHOA) của 1 tài khoản trong `soPhut` phút
// gần nhất kể từ sau mốc reset gần nhất để chống brute-force đổi IP và chống spam nhật ký.
async function demDangNhapThatBaiGanDay(nguoiDungId, soPhut = 15, ketNoi = pool) {
  const [[moc]] = await ketNoi.execute(
    `SELECT COALESCE(MAX(id), 0) AS idReset
       FROM nhatkyhethong
      WHERE nguoiDungId = ?
        AND hanhDong IN ('DANG_NHAP', 'DOI_MAT_KHAU', 'RESET_MAT_KHAU_TAM', 'MO_KHOA_TAI_KHOAN', 'MO_KHOA_TAI_KHOAN_NGHI_VIEC')`,
    [nguoiDungId],
  );
  const [[dem]] = await ketNoi.execute(
    `SELECT COALESCE(SUM(hanhDong = 'DANG_NHAP_THAT_BAI'), 0) AS soLanSai,
            COALESCE(SUM(hanhDong = 'DANG_NHAP_TAM_KHOA'), 0) AS daGhiTamKhoa
       FROM nhatkyhethong
      WHERE nguoiDungId = ?
        AND hanhDong IN ('DANG_NHAP_THAT_BAI', 'DANG_NHAP_TAM_KHOA')
        AND id > ?
        AND thoiGianTao >= NOW() - INTERVAL ? MINUTE`,
    [nguoiDungId, Number(moc?.idReset ?? 0), soPhut],
  );
  return { soLanSai: Number(dem?.soLanSai ?? 0), daGhiTamKhoa: Number(dem?.daGhiTamKhoa ?? 0) > 0 };
}

// Hành động mới nhất (theo id) của một người dùng trong danh sách cho trước
async function layHanhDongGanNhat(nguoiDungId, cacHanhDong, ketNoi = pool) {
  const [dong] = await ketNoi.execute(
    `SELECT hanhDong FROM nhatkyhethong
      WHERE nguoiDungId = ? AND hanhDong IN (${cacHanhDong.map(() => '?').join(', ')})
      ORDER BY id DESC LIMIT 1`,
    [nguoiDungId, ...cacHanhDong],
  );
  return dong[0]?.hanhDong ?? null;
}

// Xem nhật ký hệ thống (Admin, giamDoc): lọc theo người dùng, hành động, từ khóa, khoảng ngày
async function layDanhSachNhatKy({ nguoiDungId, hanhDong, tuKhoa, timChiTiet = true, tuNgay, denNgay, viTri, soLuong }) {
  const dieuKien = [];
  const thamSo = [];
  if (nguoiDungId) {
    dieuKien.push('nk.nguoiDungId = ?');
    thamSo.push(nguoiDungId);
  }
  if (hanhDong) {
    dieuKien.push('nk.hanhDong = ?');
    thamSo.push(hanhDong);
  }
  if (tuKhoa) {
    const mau = `%${String(tuKhoa).replace(/[\\%_]/g, '\\$&')}%`;
    if (timChiTiet) {
      dieuKien.push('(nd.tenDangNhap LIKE ? OR nk.chiTiet LIKE ?)');
      thamSo.push(mau, mau);
    } else {
      dieuKien.push('nd.tenDangNhap LIKE ?');
      thamSo.push(mau);
    }
  }
  if (tuNgay) {
    dieuKien.push('nk.thoiGianTao >= ?');
    thamSo.push(`${tuNgay} 00:00:00`);
  }
  if (denNgay) {
    dieuKien.push('nk.thoiGianTao <= ?');
    thamSo.push(`${denNgay} 23:59:59`);
  }
  const where = dieuKien.length ? `WHERE ${dieuKien.join(' AND ')}` : '';
  const [[dem]] = await pool.query(
    `SELECT COUNT(*) AS tongSo FROM nhatkyhethong nk LEFT JOIN nguoidung nd ON nd.id = nk.nguoiDungId ${where}`,
    thamSo,
  );
  const [items] = await pool.query(
    `SELECT nk.id, nk.nguoiDungId, nd.tenDangNhap, nk.hanhDong, nk.diaChiIP, nk.chiTiet, nk.thoiGianTao
       FROM nhatkyhethong nk
       LEFT JOIN nguoidung nd ON nd.id = nk.nguoiDungId
       ${where}
      ORDER BY nk.id DESC LIMIT ? OFFSET ?`,
    [...thamSo, soLuong, viTri],
  );
  return { items, tongSo: Number(dem.tongSo) };
}

// Chi tiết của bản ghi nhật ký mới nhất theo hành động và tiền tố chi tiết (vd. tra trạng thái trước TAM_NGHI, lý do trả lại bảng lương)
async function layChiTietHanhDongGanNhat(hanhDong, tienToChiTiet, ketNoi = pool, tuThoiDiem = null) {
  const tienToAnToan = String(tienToChiTiet).replace(/[\\%_]/g, '\\$&');
  const dieuKienThoiDiem = tuThoiDiem ? ' AND thoiGianTao >= ?' : '';
  const thamSo = [hanhDong, `${tienToAnToan}%`, ...(tuThoiDiem ? [tuThoiDiem] : [])];
  const [dong] = await ketNoi.execute(
    `SELECT id, chiTiet, thoiGianTao FROM nhatkyhethong
      WHERE hanhDong = ? AND chiTiet LIKE ?${dieuKienThoiDiem}
      ORDER BY id DESC LIMIT 1`,
    thamSo,
  );
  return dong[0] ?? null;
}

// Chi tiết các nhật ký của một hành động liên quan một nhân viên ("(<maNhanVien>, "), cũ trước mới sau
async function layChiTietTheoNhanVien(hanhDong, maNhanVien, ketNoi = pool) {
  const ma = String(maNhanVien).replace(/[\\%_]/g, '\\$&');
  const [dong] = await ketNoi.execute('SELECT chiTiet FROM nhatkyhethong WHERE hanhDong = ? AND chiTiet LIKE ? ORDER BY id', [
    hanhDong,
    `%(${ma}, %`,
  ]);
  return dong.map((d) => d.chiTiet);
}

// Thời điểm nghỉ việc gần nhất của nhân viên ('YYYY-MM-DD HH:mm:ss', null nếu chưa từng nghỉ việc): tách các đợt làm việc khi tái tuyển.
// Schema không có cột ngày nghỉ việc nên suy ra từ nhật ký đổi trạng thái.
async function layThoiDiemNghiViecGanNhat(maNhanVien, ketNoi = pool) {
  const tienTo = ['THU_VIEC', 'CHINH_THUC', 'TAM_NGHI'].map(
    (tu) => `${tienToDoiTrangThai(maNhanVien, tu, 'DA_NGHI_VIEC').replace(/[\\%_]/g, '\\$&')}%`,
  );
  const [dong] = await ketNoi.execute(
    `SELECT DATE_FORMAT(thoiGianTao, '%Y-%m-%d %H:%i:%s') AS thoiDiem FROM nhatkyhethong
      WHERE hanhDong = ? AND (chiTiet LIKE ? OR chiTiet LIKE ? OR chiTiet LIKE ?)
      ORDER BY id DESC LIMIT 1`,
    [HANH_DONG_DOI_TRANG_THAI_LAM_VIEC, ...tienTo],
  );
  return dong[0]?.thoiDiem ?? null;
}

module.exports = {
  layThoiDiemNghiViecGanNhat,
  themNhatKy,
  layMocMatKhau,
  demDangNhapThatBaiGanDay,
  layHanhDongGanNhat,
  layChiTietHanhDongGanNhat,
  layChiTietTheoNhanVien,
  layDanhSachNhatKy,
  ghiDangXuatPhien,
  daDangXuatPhien,
  layIdNhatKyLonNhat,
};

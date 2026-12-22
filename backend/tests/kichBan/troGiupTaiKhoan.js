// Tiện ích dùng chung cho kịch bản XT (Xác thực) và TK (Tài khoản, nhật ký).
// Chụp trạng thái tài khoản seed trước khi chạy, trả lại sau mỗi test (mật khẩu, trạng thái, email, vai trò,
// trưởng bộ phận, ngày vào làm), dọn bản ghi mới theo MAX(id) + đặt lại AUTO_INCREMENT.
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');

const MAT_KHAU = 'MatKhau@123';
const ND = {
  admin: 1,
  giamdoc: 2,
  quanly: 3,
  hr: 4,
  nhanvien: 5,
  nhanvien2: 6,
  hr2: 7,
  giamdoc2: 8,
  quanly2: 9,
  nhanvien3: 10,
  nhanvien4: 11,
  nhanvien5: 12,
};
const BANG_DAT_LAI = ['nhatkyhethong', 'nhanvien', 'nguoidung'];

let anhChup;
let mocNhatKy = 0;
let demTam = 0;

const dangNhap = (tenDangNhap, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });

async function layToken(tenDangNhap, matKhau = MAT_KHAU) {
  const res = await dangNhap(tenDangNhap, matKhau);
  if (res.status !== 200) throw new Error(`Đăng nhập ${tenDangNhap} lỗi ${res.status}: ${res.body.message}`);
  return res.body.data.token;
}

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

async function chupAnh() {
  const lay = async (bang) => (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
  anhChup = {
    maxNd: await lay('nguoidung'),
    maxNv: await lay('nhanvien'),
    maxNk: await lay('nhatkyhethong'),
    nd: (await pool.query('SELECT id, matKhauMaHoa, trangThai, email FROM nguoidung'))[0],
    ndvt: (await pool.query('SELECT nguoiDungId, vaiTroId FROM nguoidungvaitro'))[0],
    nv: (await pool.query('SELECT id, trangThaiLamViec, ngayVaoLam FROM nhanvien'))[0],
    pb: (await pool.query('SELECT id, truongBoPhanId FROM phongban'))[0],
  };
  return anhChup;
}

async function datMocNhatKy() {
  const [[m]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong');
  mocNhatKy = m.m;
  return mocNhatKy;
}

const layMoc = () => mocNhatKy;

async function khoiPhuc() {
  delete process.env.BAT_KHOA_TAM_DANG_NHAP;
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [anhChup.maxNk]);
  await pool.execute('DELETE FROM nhanvien WHERE id > ?', [anhChup.maxNv]);
  await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anhChup.maxNd]);
  await pool.execute('DELETE FROM nguoidung WHERE id > ?', [anhChup.maxNd]);
  for (const nd of anhChup.nd) {
    await pool.execute('UPDATE nguoidung SET matKhauMaHoa = ?, trangThai = ?, email = ? WHERE id = ?', [
      nd.matKhauMaHoa,
      nd.trangThai,
      nd.email,
      nd.id,
    ]);
  }
  await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId <= ?', [anhChup.maxNd]);
  if (anhChup.ndvt.length) {
    await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) VALUES ?', [
      anhChup.ndvt.map((x) => [x.nguoiDungId, x.vaiTroId]),
    ]);
  }
  for (const nv of anhChup.nv) {
    await pool.execute('UPDATE nhanvien SET trangThaiLamViec = ? WHERE id = ?', [nv.trangThaiLamViec, nv.id]);
  }
  for (const pb of anhChup.pb) await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [pb.truongBoPhanId, pb.id]);
  for (const bang of BANG_DAT_LAI) await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
}

// Tài khoản tạm (tự tạo, tự dọn): vaiTro là mảng maVaiTro; ngayVaoLam != null thì tạo kèm hồ sơ nhân viên
async function taoTaiKhoanTam({ vaiTro = ['nhanVien'], ngayVaoLam = null, matKhau = MAT_KHAU } = {}) {
  demTam += 1;
  const ten = `qaxt${Date.now() % 100000}${demTam}`;
  const hash = await bcrypt.hash(matKhau, 10);
  const [kq] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
    ten,
    `${ten}@qa.local`,
    hash,
  ]);
  const id = kq.insertId;
  if (vaiTro.length) {
    await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro IN (?)', [id, vaiTro]);
  }
  let nhanVienId = null;
  if (ngayVaoLam) {
    const [nv] = await pool.execute(
      `INSERT INTO nhanvien (maNhanVien, nguoiDungId, hoVaTen, gioiTinh, ngaySinh, chucDanhPhongBanId, ngayVaoLam, trangThaiLamViec)
       VALUES (?, ?, 'Nhân viên QA tạm', 'NAM', '1999-01-01', 5, ?, 'THU_VIEC')`,
      [`QA${Date.now() % 1000000}${demTam}`.slice(0, 20), id, ngayVaoLam],
    );
    nhanVienId = nv.insertId;
  }
  return { id, ten, nhanVienId };
}

// Chèn nhật ký với thời gian lùi `luiGio` giờ (giả lập hết hạn mật khẩu tạm, đếm sai...)
async function chenNhatKy(nguoiDungId, hanhDong, chiTiet = null, luiGio = 0) {
  const [kq] = await pool.execute(
    `INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, diaChiIP, chiTiet, thoiGianTao)
     VALUES (?, ?, '127.0.0.1', ?, NOW() - INTERVAL ? HOUR)`,
    [nguoiDungId, hanhDong, chiTiet, luiGio],
  );
  return kq.insertId;
}

async function layNhatKy(hanhDong, nguoiDungId = null) {
  const [d] = await pool.execute(
    `SELECT id, nguoiDungId, hanhDong, diaChiIP, chiTiet FROM nhatkyhethong
      WHERE id > ? AND hanhDong = ? ${nguoiDungId === null ? '' : 'AND nguoiDungId = ?'} ORDER BY id`,
    nguoiDungId === null ? [mocNhatKy, hanhDong] : [mocNhatKy, hanhDong, nguoiDungId],
  );
  return d;
}

async function layTaiKhoanCsdl(id) {
  const [[d]] = await pool.execute('SELECT id, tenDangNhap, email, matKhauMaHoa, trangThai FROM nguoidung WHERE id = ?', [id]);
  return d;
}

async function layVaiTroCsdl(id) {
  const [d] = await pool.execute(
    'SELECT v.maVaiTro FROM nguoidungvaitro x JOIN vaitro v ON v.id = x.vaiTroId WHERE x.nguoiDungId = ? ORDER BY v.id',
    [id],
  );
  return d.map((x) => x.maVaiTro);
}

module.exports = {
  app,
  pool,
  MAT_KHAU,
  ND,
  dangNhap,
  layToken,
  goi,
  chupAnh,
  datMocNhatKy,
  layMoc,
  khoiPhuc,
  taoTaiKhoanTam,
  chenNhatKy,
  layNhatKy,
  layTaiKhoanCsdl,
  layVaiTroCsdl,
};

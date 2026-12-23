// Tiện ích dùng chung cho bộ test hành trình liên module theo 5 vai trò (backend/tests/hanhTrinh/).
// Chụp MAX(id) của các bảng và trạng thái seed trước khi chạy, dọn sạch sau mỗi test để không phụ thuộc thứ tự (--randomize).
// Lưu ý: các test thu hồi phiên (khóa tài khoản, reset mật khẩu, đăng xuất) phải gọi layToken() mới trong thân test,
// không tái dùng token tạo ở beforeAll để tránh lệch mocNhatKy sau khi afterEach reset AUTO_INCREMENT bảng nhatkyhethong.
const request = require('supertest');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');

const MAT_KHAU = 'MatKhau@123';
let demMa = 0;

// Thứ tự xóa đảm bảo con trước cha theo khóa ngoại
const BANG_XOA = [
  'chitietdanhgiakpi',
  'phieudanhgiakpi',
  'chitieukpi',
  'kydanhgiakpi',
  'dexuatkhenthuongkyluat',
  'quyetdinhkhenthuongkyluat',
  'phieuluongnhanvien',
  'bangtonghopluong',
  'yeucaudieuchinhchamcong',
  'banghichamcong',
  'dondexuatnghiphep',
  'loainghiphep',
  'quyngayphep',
  'lichsuhopdong',
  'hopdonglaodong',
  'phientrochuyenai',
  'tailieuquyche',
  'nhatkyhethong',
  'nhanvien',
  'chucdanhphongban',
  'chucdanh',
  'phongban',
  'nguoidung',
];

const maMoi = (tienTo) => {
  demMa += 1;
  return `${tienTo}${Date.now() % 100000}${demMa}`;
};

// Định dạng YYYY-MM-DD theo múi giờ Việt Nam (UTC+7)
function dinhDangNgayVn(ngay = new Date()) {
  const vn = new Date(ngay.getTime() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

// Cộng/trừ số ngày trên chuỗi YYYY-MM-DD (không phụ thuộc timezone máy chủ)
function congNgay(ngayChuoi, soNgay) {
  const [y, m, d] = ngayChuoi.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + soNgay));
  return dt.toISOString().slice(0, 10);
}

// Tránh các ngày lễ dương lịch cố định (01-01, 04-30, 05-01, 09-02)
const LE_CO_DINH = new Set(['01-01', '04-30', '05-01', '09-02']);

// Tìm ngày thứ hai an toàn (không trùng lễ cố định) cách hôm nay tối thiểu `soNgayToiThieu` ngày (luôn < 365 ngày)
function thuHaiTuongLai(soNgayToiThieu = 14) {
  const homNay = dinhDangNgayVn();
  for (let i = soNgayToiThieu; i < soNgayToiThieu + 60; i += 1) {
    const ngay = congNgay(homNay, i);
    const [y, m, d] = ngay.split('-').map(Number);
    const thu = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const ngaySau = congNgay(ngay, 1);
    if (thu === 1 && !LE_CO_DINH.has(ngay.slice(5)) && !LE_CO_DINH.has(ngaySau.slice(5))) {
      return ngay;
    }
  }
  return congNgay(homNay, soNgayToiThieu);
}

// Trả về tháng quá khứ cách hiện tại `soThangTruoc` tháng (luôn đã kết thúc và nằm trong hạn HĐ seed NV 5)
function thangQuaKhu(soThangTruoc = 3) {
  const homNay = dinhDangNgayVn();
  const [y, m] = homNay.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 - soThangTruoc, 1));
  const nam = dt.getUTCFullYear();
  const thang = dt.getUTCMonth() + 1;
  const thangChuoi = `${nam}-${String(thang).padStart(2, '0')}`;
  // Tìm ngày thứ hai an toàn trong khoảng ngày 5..20 của tháng đó (tránh lễ dương lịch cố định)
  let ngayThuHai = `${thangChuoi}-08`;
  for (let d = 5; d <= 20; d += 1) {
    const cand = `${thangChuoi}-${String(d).padStart(2, '0')}`;
    const sau = congNgay(cand, 1);
    if (new Date(Date.UTC(nam, thang - 1, d)).getUTCDay() === 1 && !LE_CO_DINH.has(cand.slice(5)) && !LE_CO_DINH.has(sau.slice(5))) {
      ngayThuHai = cand;
      break;
    }
  }
  return { nam, thang, thangChuoi, ngayThuHai, ngayThuBa: congNgay(ngayThuHai, 1) };
}

const dangNhap = (tenDangNhap, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });

async function layToken(tenDangNhap, matKhau = MAT_KHAU) {
  const res = await dangNhap(tenDangNhap, matKhau);
  if (res.status !== 200) {
    throw new Error(`Đăng nhập ${tenDangNhap} lỗi ${res.status}: ${res.body?.message}`);
  }
  return res.body.data.token;
}

const goi = (phuongThuc, duongDan, tk) => {
  const req = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? req.set('Authorization', `Bearer ${tk}`) : req;
};

async function chupTrangThai() {
  const maxId = {};
  for (const bang of BANG_XOA) {
    const [[dong]] = await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`);
    maxId[bang] = dong.m;
  }
  const [nd] = await pool.query('SELECT id, email, matKhauMaHoa, trangThai FROM nguoidung');
  const [ndvt] = await pool.query('SELECT nguoiDungId, vaiTroId FROM nguoidungvaitro');
  const [nv] = await pool.query(
    'SELECT id, chucDanhPhongBanId, trangThaiLamViec, soDienThoai, diaChi, soTaiKhoanNganHang, tenNganHang, ngayVaoLam FROM nhanvien',
  );
  const [pb] = await pool.query('SELECT id, phongBanChaId, truongBoPhanId, trangThai FROM phongban');
  const [cd] = await pool.query('SELECT id, trangThai FROM chucdanh');
  const [cdpb] = await pool.query('SELECT id, trangThai, dinhBien FROM chucdanhphongban');
  const [qp] = await pool.query('SELECT id, tongSoNgayPhep, soNgayDaNghi FROM quyngayphep');
  // TH-H-03: điều chuyển NV seed đổi chỉ tiêu phiếu KPI nháp (xóa + thêm chi tiết) -> chụp nguyên chi tiết để trả lại
  const [ctKpi] = await pool.query('SELECT * FROM chitietdanhgiakpi');
  return { maxId, nd, ndvt, nv, pb, cd, cdpb, qp, ctKpi };
}

async function khoiPhucTrangThai(anh) {
  // Gỡ truongBoPhanId trỏ vào nhân viên tạo mới và khôi phục chucDanhPhongBanId của NV seed trước khi xóa vị trí/phòng mới
  await pool.execute('UPDATE phongban SET truongBoPhanId = NULL WHERE truongBoPhanId > ? OR id > ?', [
    anh.maxId.nhanvien,
    anh.maxId.phongban,
  ]);
  for (const r of anh.nv) {
    await pool.execute('UPDATE nhanvien SET chucDanhPhongBanId = ? WHERE id = ?', [r.chucDanhPhongBanId, r.id]);
  }
  // Xóa theo thứ tự an toàn khóa ngoại
  for (const bang of BANG_XOA) {
    if (bang === 'nguoidung') {
      await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anh.maxId.nguoidung]);
    }
    if (bang === 'phongban') {
      // Gỡ tự tham chiếu phòng ban cha trước khi xóa phòng con
      await pool.execute('UPDATE phongban SET phongBanChaId = NULL WHERE id > ?', [anh.maxId.phongban]);
    }
    await pool.execute(`DELETE FROM ${bang} WHERE id > ?`, [anh.maxId[bang]]);
  }
  // Khôi phục bản ghi seed bị chỉnh sửa tạm
  for (const r of anh.nd) {
    await pool.execute('UPDATE nguoidung SET email = ?, matKhauMaHoa = ?, trangThai = ? WHERE id = ?', [
      r.email,
      r.matKhauMaHoa,
      r.trangThai,
      r.id,
    ]);
  }
  await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId <= ?', [anh.maxId.nguoidung]);
  if (anh.ndvt.length) {
    await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) VALUES ?', [anh.ndvt.map((x) => [x.nguoiDungId, x.vaiTroId])]);
  }
  for (const r of anh.pb) {
    await pool.execute('UPDATE phongban SET phongBanChaId = ?, truongBoPhanId = ?, trangThai = ? WHERE id = ?', [
      r.phongBanChaId,
      r.truongBoPhanId,
      r.trangThai,
      r.id,
    ]);
  }
  for (const r of anh.cd) {
    await pool.execute('UPDATE chucdanh SET trangThai = ? WHERE id = ?', [r.trangThai, r.id]);
  }
  for (const r of anh.cdpb) {
    await pool.execute('UPDATE chucdanhphongban SET trangThai = ?, dinhBien = ? WHERE id = ?', [r.trangThai, r.dinhBien, r.id]);
  }
  for (const r of anh.nv) {
    await pool.execute(
      'UPDATE nhanvien SET chucDanhPhongBanId = ?, trangThaiLamViec = ?, soDienThoai = ?, diaChi = ?, soTaiKhoanNganHang = ?, tenNganHang = ?, ngayVaoLam = ? WHERE id = ?',
      [r.chucDanhPhongBanId, r.trangThaiLamViec, r.soDienThoai, r.diaChi, r.soTaiKhoanNganHang, r.tenNganHang, r.ngayVaoLam, r.id],
    );
  }
  for (const r of anh.qp) {
    await pool.execute('UPDATE quyngayphep SET tongSoNgayPhep = ?, soNgayDaNghi = ? WHERE id = ?', [
      r.tongSoNgayPhep,
      r.soNgayDaNghi,
      r.id,
    ]);
  }
  for (const r of anh.ctKpi) await pool.query('INSERT IGNORE INTO chitietdanhgiakpi SET ?', [r]);
  for (const bang of BANG_XOA) {
    await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
  }
}

async function luc(thoiDiem, viec) {
  jest.useFakeTimers({
    doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'performance'],
    now: new Date(`${thoiDiem}+07:00`),
  });
  try {
    return await viec();
  } finally {
    jest.useRealTimers();
  }
}

module.exports = {
  MAT_KHAU,
  maMoi,
  dinhDangNgayVn,
  congNgay,
  thuHaiTuongLai,
  thangQuaKhu,
  dangNhap,
  layToken,
  goi,
  chupTrangThai,
  khoiPhucTrangThai,
  luc,
};

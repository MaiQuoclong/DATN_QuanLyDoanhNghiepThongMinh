const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const phongBanRepository = require('../src/repositories/phongBanRepository');

const MAT_KHAU = 'MatKhau@123';
const token = {};
let mocNhatKy = 0;

function dangNhap(tenDangNhap, matKhau = MAT_KHAU) {
  return request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
}

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

describe('Rà soát đợt 2 — Module Xác thực & Phân quyền (5 lỗi)', () => {
  beforeAll(async () => {
    const [[maxNk]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS maxId FROM nhatkyhethong');
    mocNhatKy = Number(maxNk.maxId);
    const kq = await dangNhap('admin');
    expect(kq.status).toBe(200);
    token.admin = kq.body.data.token;
  });

  afterAll(async () => {
    delete process.env.BAT_KHOA_TAM_DANG_NHAP;
    await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
    await pool.end();
  });

  test('Lỗi 1: taoTaiKhoan chuẩn hóa tenDangNhap chữ thường, trùng hoa/thường báo đúng 409 "Tên đăng nhập đã tồn tại"', async () => {
    const kq = await goi('post', '/nguoiDung', token.admin).send({
      tenDangNhap: 'Admin',
      email: 'khongtrung.ra2@congty.vn',
      vaiTro: ['Admin'],
    });
    expect(kq.status).toBe(409);
    expect(kq.body.message).toBe('Tên đăng nhập đã tồn tại');
  });

  test('Lỗi 2: layCayPhongBan nhận diện truongCoQuanLy = true khi trưởng phòng ban con mang vai trò giamDoc (không ảnh hưởng gốc Ban Giám đốc)', async () => {
    const [[phongCon]] = await pool.query(
      "SELECT id, truongBoPhanId FROM phongban WHERE phongBanChaId IS NOT NULL AND trangThai = 'DANG_HOAT_DONG' LIMIT 1",
    );
    await pool.execute('UPDATE phongban SET truongBoPhanId = 2 WHERE id = ?', [phongCon.id]);
    try {
      const cay = await phongBanRepository.layCayPhongBan();
      const pb = cay.find((p) => p.id === phongCon.id);
      expect(pb.truongCoQuanLy).toBe(true);
      const pbGoc = cay.find((p) => p.phongBanChaId === null && p.truongBoPhanId === 2);
      if (pbGoc) expect(pbGoc.truongCoQuanLy).toBe(false);
    } finally {
      await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [phongCon.truongBoPhanId, phongCon.id]);
    }
  });

  test('Lỗi 3: Admin mở khóa tài khoản đang bị khóa tạm 15 phút (10 lần sai) không cần reset mật khẩu', async () => {
    process.env.BAT_KHOA_TAM_DANG_NHAP = '1';
    try {
      // Tạo 10 bản ghi DANG_NHAP_THAT_BAI cho giamdoc (nguoiDungId = 2)
      for (let i = 0; i < 10; i += 1) {
        await pool.execute(
          "INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (2, 'DANG_NHAP_THAT_BAI', 'tenDangNhap=giamdoc')",
        );
      }
      // Đăng nhập bị chặn 429
      const kq429 = await dangNhap('giamdoc');
      expect(kq429.status).toBe(429);

      // Admin gọi moKhoa -> thành công 200 giải tỏa khóa tạm
      const kqMo = await goi('post', '/nguoiDung/2/moKhoa', token.admin).send({ lyDo: 'Mở khóa tạm cho Giám đốc' });
      expect(kqMo.status).toBe(200);

      // Đăng nhập lại thành công 200 với mật khẩu cũ
      const kqOk = await dangNhap('giamdoc');
      expect(kqOk.status).toBe(200);
    } finally {
      delete process.env.BAT_KHOA_TAM_DANG_NHAP;
    }
  });

  test('Lỗi 5: suaTaiKhoan bỏ qua no-op update khi email không thay đổi, không ghi nhật ký thừa', async () => {
    const [[tkHr]] = await pool.execute("SELECT id, email FROM nguoidung WHERE tenDangNhap = 'hr'");
    const [[demTruoc]] = await pool.execute("SELECT COUNT(*) AS so FROM nhatkyhethong WHERE hanhDong = 'SUA_TAI_KHOAN' AND id > ?", [
      mocNhatKy,
    ]);
    const kq = await goi('patch', `/nguoiDung/${tkHr.id}`, token.admin).send({ email: tkHr.email });
    expect(kq.status).toBe(200);
    const [[demSau]] = await pool.execute("SELECT COUNT(*) AS so FROM nhatkyhethong WHERE hanhDong = 'SUA_TAI_KHOAN' AND id > ?", [
      mocNhatKy,
    ]);
    expect(Number(demSau.so)).toBe(Number(demTruoc.so));
  });
});

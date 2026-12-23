// Kịch bản phi chức năng (docs/kich-ban-kiem-thu/PCN.md), loại K: bảo mật (K-04..09) và khả năng phục hồi (K-12..14).
// Hiệu năng K-01..03 đo bằng script riêng (scripts/doHieuNang.js), không chạy trong Jest.
// Mỗi test tự tạo và dọn dữ liệu theo MAX(id) + đặt lại AUTO_INCREMENT; lương dùng tháng cô lập 2021-05.
const http = require('http');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const luongRepository = require('../../src/repositories/luongRepository');
const { oCsv } = require('../../src/utils/xuatCsv');

jest.setTimeout(120000);

const MAT_KHAU = 'MatKhau@123';
const BANG_XOA = ['phieuluongnhanvien', 'bangtonghopluong', 'banghichamcong', 'hopdonglaodong', 'nhatkyhethong', 'dondexuatnghiphep'];
const anhChup = {};
const token = {};

const dangNhap = (ten, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau });
const lay = (duongDan, tk) => request(app).get(`/api/v1${duongDan}`).set('Authorization', `Bearer ${tk}`);
const gui = (duongDan, tk, body = {}) => request(app).post(`/api/v1${duongDan}`).set('Authorization', `Bearer ${tk}`).send(body);

async function donDuLieu() {
  for (const bang of BANG_XOA) {
    await pool.query(`DELETE FROM ${bang} WHERE id > ?`, [anhChup[bang]]);
    await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
  }
}

beforeAll(async () => {
  for (const bang of BANG_XOA) anhChup[bang] = (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
  for (const ten of ['hr', 'nhanvien', 'admin']) {
    const res = await dangNhap(ten);
    token[ten] = res.body.data.token;
  }
});
afterEach(donDuLieu);
afterAll(async () => {
  await donDuLieu();
  await pool.end();
});

describe('PCN-K Bảo mật', () => {
  test('[PCN-K-04] JWT hết hạn, sai chữ ký, alg none, sửa vaiTro trong payload -> 401', async () => {
    const goc = jwt.decode(token.nhanvien);
    const payload = { ...goc };
    delete payload.iat;
    delete payload.exp;
    const biMat = process.env.JWT_BI_MAT;
    const hetHan = jwt.sign({ ...payload, exp: Math.floor(Date.now() / 1000) - 60 }, biMat);
    const saiChuKy = jwt.sign(payload, 'khoa-gia-mao', { expiresIn: '1h' });
    const algNone = jwt.sign(payload, null, { algorithm: 'none' });
    // Sửa payload (thêm vai trò HR) nhưng giữ chữ ký cũ
    const [dau, , chuKy] = token.nhanvien.split('.');
    const than = Buffer.from(JSON.stringify({ ...goc, vaiTro: ['HR'], nguoiDungId: 1 })).toString('base64url');
    const suaPayload = `${dau}.${than}.${chuKy}`;
    for (const tk of [hetHan, saiChuKy, algNone, suaPayload]) {
      const res = await lay('/nhanVien', tk);
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    }
    // Đối chứng: token thật của nhanVien bị chặn bằng 403 (sai vai trò), không phải 401
    expect((await lay('/nhanVien', token.nhanvien)).status).toBe(403);
  });

  test('[PCN-K-05] đăng nhập sai liên tục bị giới hạn, trả 429 tiếng Việt', async () => {
    // Bộ giới hạn bỏ qua khi NODE_ENV=test: bật tạm cho test này, dùng tên đăng nhập riêng để không khóa lây
    const cu = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const ten = `khongtontai${Date.now()}`;
      const ma = [];
      for (let i = 0; i < 11; i += 1) ma.push((await dangNhap(ten, 'SaiMatKhau1')).status);
      expect(ma.slice(0, 10).every((m) => m === 401)).toBe(true);
      const res = await dangNhap(ten, 'SaiMatKhau1');
      expect(res.status).toBe(429);
      expect(res.body.message).toMatch(/thử sai quá nhiều lần/);
    } finally {
      process.env.NODE_ENV = cu;
    }
  });

  test('[PCN-K-06] XSS lưu trong lý do đơn trả về nguyên văn (React tự escape), CSV chặn chèn công thức', async () => {
    const xss = '<img src=x onerror=alert(1)>';
    const nam = new Date().getFullYear() + 3;
    const nv = { id: 5 };
    const [kq] = await pool.query(
      "INSERT INTO dondexuatnghiphep SET maDon = ?, nhanVienId = ?, loaiNghiPhepId = 1, ngayBatDau = ?, ngayKetThuc = ?, soNgayNghi = 1, lyDo = ?, trangThai = 'CHO_DUYET'",
      [`KBPCN${Date.now() % 100000}`, nv.id, `${nam}-03-03`, `${nam}-03-03`, xss],
    );
    const res = await lay('/donNghiPhep?trangThai=CHO_DUYET&kichThuoc=100', token.hr);
    expect(res.status).toBe(200);
    expect(res.body.data.items.find((d) => d.id === kq.insertId).lyDo).toBe(xss);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    // CSV: ô bắt đầu bằng ký tự công thức bị thêm dấu nháy, số âm vẫn giữ nguyên
    expect(oCsv('=cmd|"/c calc"!A1')).toBe(`"'=cmd|""/c calc""!A1"`);
    expect(oCsv('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(oCsv('-500000.00')).toBe('-500000.00');
    expect(oCsv(xss)).toBe(xss);
  });

  test('[PCN-K-07] tải tệp quy chế: sai đuôi, giả nội dung, quá 10MB, tên ../../x -> 400', async () => {
    const tai = (ten, noiDung) =>
      request(app)
        .post('/api/v1/taiLieuQuyChe')
        .set('Authorization', `Bearer ${token.hr}`)
        .field('maTaiLieu', `QC-PCN-${Date.now()}`)
        .field('tenTaiLieu', 'Tài liệu kiểm thử')
        .attach('tep', noiDung, ten);
    expect((await tai('maDoc.exe', Buffer.from('MZ'))).status).toBe(400);
    expect((await tai('gia.pdf', Buffer.from('khong phai pdf'))).status).toBe(400);
    expect((await tai('lon.md', Buffer.alloc(10 * 1024 * 1024 + 1, 'a'))).status).toBe(400);
    const res = await tai('../../x.sh', Buffer.from('#!/bin/sh'));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/\.pdf, \.docx hoặc \.md/);
  });

  test('[PCN-K-08] SQL injection ở tìm kiếm/phân trang: 400 hoặc rỗng, không lộ lỗi SQL', async () => {
    const cacDuongDan = [
      `/nhanVien?tuKhoa=${encodeURIComponent("' OR 1=1 -- ")}`,
      `/nhanVien?tuKhoa=${encodeURIComponent("x'; DROP TABLE nhanvien; --")}`,
      '/nhanVien?trang=1%20OR%201=1',
      '/nhanVien?kichThuoc=20;DELETE',
      `/donNghiPhep?trangThai=${encodeURIComponent("CHO_DUYET' OR '1'='1")}`,
    ];
    for (const duongDan of cacDuongDan) {
      const res = await lay(duongDan, token.hr);
      expect([200, 400]).toContain(res.status);
      if (res.status === 200) expect(res.body.data.items).toHaveLength(0);
      expect(JSON.stringify(res.body)).not.toMatch(/SQL|syntax|ER_/i);
    }
    const [[dem]] = await pool.query('SELECT COUNT(*) AS n FROM nhanvien');
    expect(dem.n).toBeGreaterThan(0);
  });

  test('[PCN-K-09] header bảo mật, CORS chỉ origin frontend, cookie HttpOnly + SameSite, lỗi không lộ stack', async () => {
    const res = await request(app).get('/api/v1/sucKhoe').set('Origin', 'http://localhost:5173');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['content-security-policy']).toMatch(/default-src 'none'/);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const la = await request(app).get('/api/v1/sucKhoe').set('Origin', 'http://ke-xau.example');
    expect(la.headers['access-control-allow-origin']).toBeUndefined();
    // Ghi dữ liệu từ origin lạ bị chặn
    const ghi = await request(app).post('/api/v1/xacThuc/dangNhap').set('Origin', 'http://ke-xau.example').send({});
    expect(ghi.status).toBe(403);
    const dn = await request(app).post('/api/v1/xacThuc/dangNhap').send({ tenDangNhap: 'hr', matKhau: MAT_KHAU });
    const cookie = dn.headers['set-cookie'].join(';');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    // JSON hỏng: thông báo tiếng Việt, không có stack trace
    const hong = await request(app).post('/api/v1/xacThuc/dangNhap').set('Content-Type', 'application/json').send('{"a":');
    expect(hong.status).toBe(400);
    expect(JSON.stringify(hong.body)).not.toMatch(/at \w+ \(|node_modules|stack/);
  });
});

describe('PCN-K Khả năng phục hồi', () => {
  test('[PCN-K-12] AI service treo: backend trả 503 thân thiện trong thời gian chờ, không sập', async () => {
    const cacKetNoi = [];
    const mayTreo = http.createServer((req) => cacKetNoi.push(req)); // nhận request nhưng không bao giờ trả lời
    await new Promise((xong) => mayTreo.listen(0, xong));
    const cu = { url: process.env.AI_SERVICE_URL, cho: process.env.AI_TIMEOUT_MS };
    process.env.AI_SERVICE_URL = `http://127.0.0.1:${mayTreo.address().port}`;
    process.env.AI_TIMEOUT_MS = '800';
    try {
      const batDau = Date.now();
      const res = await gui('/troLyAi/hoiDap', token.nhanvien, { cauHoi: 'Nghỉ phép năm bao nhiêu ngày?' });
      const thoiGian = Date.now() - batDau;
      expect(res.status).toBe(503);
      expect(res.body.message).toMatch(/[Tt]rợ lý AI|tạm thời|thử lại/);
      expect(thoiGian).toBeLessThan(5000);
      // Backend vẫn phục vụ request khác bình thường
      expect((await lay('/nhanVien/toi', token.nhanvien)).status).toBe(200);
    } finally {
      process.env.AI_SERVICE_URL = cu.url;
      if (cu.cho === undefined) delete process.env.AI_TIMEOUT_MS;
      else process.env.AI_TIMEOUT_MS = cu.cho;
      for (const r of cacKetNoi) r.socket.destroy();
      await new Promise((xong) => mayTreo.close(xong));
    }
  });

  test('[PCN-K-13] mất kết nối MariaDB giữa chừng: lỗi quy về 503 tiếng Việt, pool tự kết nối lại', async () => {
    // Chỉ giết các kết nối của chính pool trong test (không đụng backend dev hay tiến trình khác cùng tài khoản):
    // mượn 3 kết nối để lấy CONNECTION_ID, trả lại pool rồi KILL từ một kết nối riêng ngoài pool
    const muon = await Promise.all([1, 2, 3].map(() => pool.getConnection()));
    const ids = [];
    for (const kn of muon) ids.push((await kn.query('SELECT CONNECTION_ID() AS id'))[0][0].id);
    muon.forEach((kn) => kn.release());
    const mysql = require('mysql2/promise');
    const rieng = await mysql.createConnection({ ...pool.pool.config.connectionConfig });
    for (const id of ids) await rieng.query(`KILL ${Number(id)}`).catch(() => {});
    await rieng.end();
    const ketQua = [];
    for (let i = 0; i < 12; i += 1) ketQua.push((await lay('/nhanVien/toi', token.nhanvien)).status);
    // Request rơi vào kết nối chết có thể nhận 503; sau đó pool tạo kết nối mới, không cần khởi động lại backend
    expect(ketQua.every((m) => [200, 503].includes(m))).toBe(true);
    expect(ketQua.slice(-3)).toEqual([200, 200, 200]);
    // Middleware lỗi: mã mất kết nối -> 503 tiếng Việt
    const { xuLyLoi } = require('../../src/middlewares/xuLyLoi');
    const loi = Object.assign(new Error('mat ket noi'), { code: 'PROTOCOL_CONNECTION_LOST' });
    let traVe;
    const res = { status: (c) => ({ json: (b) => (traVe = { c, b }) }) };
    jest.spyOn(console, 'error').mockImplementation(() => {});
    xuLyLoi(loi, {}, res, () => {});
    console.error.mockRestore();
    expect(traVe.c).toBe(503);
    expect(traVe.b.message).toMatch(/Không kết nối được cơ sở dữ liệu/);
  });

  test('[PCN-K-14] lỗi ở phiếu thứ N khi lập bảng lương: rollback toàn bộ, không còn bảng/phiếu dở dang', async () => {
    const thang = '2021-05';
    await pool.query(
      "INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, luongCoBan, mucPhuCap, trangThai) SELECT CONCAT('KBPCN', id), id, 'KHONG_XAC_DINH_THOI_HAN', '2021-04-01', 10000000, 0, 'HIEU_LUC' FROM nhanvien WHERE id IN (5, 6, 7)",
    );
    await pool.query("INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (4, 'CHOT_CONG_THANG', ?)", [thang]);
    const goc = luongRepository.themPhieu;
    let dem = 0;
    const gia = jest.spyOn(luongRepository, 'themPhieu').mockImplementation(async (...thamSo) => {
      dem += 1;
      if (dem === 2) throw new Error('Lỗi giả lập ở phiếu thứ 2');
      return goc(...thamSo);
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await gui('/bangLuong', token.hr, { thang });
      expect(res.status).toBe(500);
      expect(res.body.message).toBe('Lỗi hệ thống, vui lòng thử lại sau');
    } finally {
      gia.mockRestore();
      console.error.mockRestore();
    }
    expect(dem).toBeGreaterThanOrEqual(2);
    const [[bang]] = await pool.query('SELECT COUNT(*) AS n FROM bangtonghopluong WHERE thang = 5 AND nam = 2021');
    expect(bang.n).toBe(0);
    const [[phieu]] = await pool.query('SELECT COUNT(*) AS n FROM phieuluongnhanvien WHERE id > ?', [anhChup.phieuluongnhanvien]);
    expect(phieu.n).toBe(0);
    // Sau khi hết lỗi, lập lại được bình thường
    const lai = await gui('/bangLuong', token.hr, { thang });
    expect(lai.status).toBe(201);
  });
});

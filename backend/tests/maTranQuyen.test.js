/**
 * Ma trận quyền toàn bộ route /api/v1 × 5 vai trò + chưa đăng nhập (loại A, docs/kich-ban-kiem-thu/).
 * Nguồn kỳ vọng: tests/maTran/maTranQuyen.js (đối chiếu docs/phan-quyen.md).
 *  1. Quét router: mọi route có trong ma trận và ngược lại; vai trò trong phanQuyen khớp ma trận.
 *  2. Gọi HTTP thật: chưa đăng nhập -> 401; tài khoản không có vai trò được phép -> 403 maLoi SAI_VAI_TRO;
 *     GET với tài khoản được phép -> không bị chặn ở tầng vai trò (phạm vi dữ liệu kiểm ở loại B).
 *     Route ghi với tài khoản được phép KHÔNG gọi ở đây (tránh tác dụng phụ), đã có test nghiệp vụ riêng.
 */
const { layDanhSachRoute } = require('./maTran/quetRoute'); // phải nạp trước app
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const { MA_TRAN_QUYEN } = require('./maTran/maTranQuyen');

const MAT_KHAU = 'MatKhau@123';
const TAI_KHOAN = ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien'];
const ID_KHONG_TON_TAI = '999999999';
const phien = {}; // tenDangNhap -> { token, vaiTro }
let idNhatKyMoc;

const thayThamSo = (duongDan) => duongDan.replace(/:(\w+)/g, (_, ten) => (/thang/i.test(ten) ? '2099-12' : ID_KHONG_TON_TAI));

const goi = (method, duongDan, token) => {
  const req = request(app)[method.toLowerCase()](`/api/v1${thayThamSo(duongDan)}`);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

const duocPhep = (cho, vaiTro) => Array.isArray(cho) && vaiTro.some((vt) => cho.includes(vt));

afterAll(async () => {
  await pool.end();
});

describe('1. Quét router đối chiếu ma trận quyền', () => {
  const thucTe = layDanhSachRoute(app).map((r) => ({ ...r, duongDan: r.duongDan.replace(/^\/api\/v1/, '') }));
  const khoa = (method, duongDan) => `${method.toUpperCase()} ${duongDan}`;
  const banDoThucTe = new Map(thucTe.map((r) => [khoa(r.method, r.duongDan), r]));
  const banDoMaTran = new Map(MA_TRAN_QUYEN.map(([, m, d, cho]) => [khoa(m, d), cho]));

  test('[XT-A-00] mọi route trong code đều có dòng trong ma trận (route mới phải khai báo quyền)', () => {
    const thieu = [...banDoThucTe.keys()].filter((k) => !banDoMaTran.has(k));
    expect(thieu).toEqual([]);
  });

  test('[XT-A-00] mọi dòng ma trận đều trỏ tới route còn tồn tại', () => {
    const thua = [...banDoMaTran.keys()].filter((k) => !banDoThucTe.has(k));
    expect(thua).toEqual([]);
  });

  test('[XT-A-00] mã kịch bản không trùng', () => {
    const ma = MA_TRAN_QUYEN.map(([m]) => m);
    expect(ma.length).toBe(new Set(ma).size);
  });

  test.each(MA_TRAN_QUYEN)('[%s] %s %s — phanQuyen khớp ma trận', (ma, method, duongDan, cho) => {
    const r = banDoThucTe.get(khoa(method, duongDan));
    expect(r).toBeDefined();
    if (Array.isArray(cho)) expect(r.vaiTroChoPhep).toEqual([...cho].sort());
    else expect(r.vaiTroChoPhep).toBeNull();
  });
});

describe('2. Gọi HTTP theo 5 vai trò + chưa đăng nhập', () => {
  beforeAll(async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const [[nk]] = await pool.execute('SELECT COALESCE(MAX(id), 0) AS moc FROM nhatkyhethong');
    idNhatKyMoc = nk.moc;
    for (const ten of TAI_KHOAN) {
      const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
      expect(res.status).toBe(200);
      phien[ten] = { token: res.body.data.token, vaiTro: res.body.data.nguoiDung.vaiTro };
    }
  });

  afterAll(async () => {
    await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [idNhatKyMoc]);
    await pool.query('ALTER TABLE nhatkyhethong AUTO_INCREMENT = 1');
    jest.restoreAllMocks();
  });

  test.each(MA_TRAN_QUYEN)('[%s] %s %s', async (ma, method, duongDan, cho) => {
    // Chưa đăng nhập
    const khach = await goi(method, duongDan);
    if (cho === 'CONG_KHAI') expect(khach.status).not.toBe(401);
    else expect(khach.status).toBe(401);
    if (!Array.isArray(cho)) return;

    for (const ten of TAI_KHOAN) {
      const { token, vaiTro } = phien[ten];
      if (duocPhep(cho, vaiTro)) {
        if (method !== 'GET') continue;
        const res = await goi(method, duongDan, token);
        expect({ ten, status: res.status, maLoi: res.body.maLoi }).not.toMatchObject({ maLoi: 'SAI_VAI_TRO' });
        expect({ ten, status: res.status }).not.toEqual({ ten, status: 401 });
      } else {
        const res = await goi(method, duongDan, token).send({});
        expect({ ten, status: res.status, maLoi: res.body.maLoi }).toEqual({ ten, status: 403, maLoi: 'SAI_VAI_TRO' });
      }
    }
  });
});

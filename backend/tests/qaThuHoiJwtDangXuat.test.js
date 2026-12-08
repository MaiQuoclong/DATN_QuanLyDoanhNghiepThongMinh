const { randomUUID } = require('crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const aiClientService = require('../src/services/aiClientService');
const LoiUngDung = require('../src/utils/LoiUngDung');
const { gioiHanBaoCao } = require('../src/routes/baoCaoAiRoutes');
const { gioiHanHoiDap, gioiHanXacNhan } = require('../src/routes/troLyAiRoutes');

// QA sau feature thu hồi JWT khi đăng xuất: 5 vai trò, đặc biệt các endpoint AI.
// ai-service luôn mock. Dữ liệu tự tạo, dọn theo mốc MAX(id) từng bảng.
const MAT_KHAU = 'MatKhau@123';
const NGUOI_DUNG_ID = { admin: 1, giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5 };
const VAI_TRO = Object.keys(NGUOI_DUNG_ID);
const NAM = new Date().getFullYear() - 2;
const BANG = ['dondexuatnghiphep', 'yeucaudieuchinhchamcong', 'quyngayphep', 'nhatkyhethong', 'phientrochuyenai', 'nguoidung'];
let moc;
let goiAi;
let kho;
let phanHoiXuLy;

function thuHai(nam, thang, tuan = 0) {
  const ngay = new Date(Date.UTC(nam, thang - 1, 1));
  ngay.setUTCDate(1 + ((8 - ngay.getUTCDay()) % 7) + tuan * 7);
  return ngay.toISOString().slice(0, 10);
}
const NGAY_NGHI = thuHai(NAM, 10, 2);
const NGHI = { maLoaiNghiPhep: 'PHEP_NAM', ngayBatDau: NGAY_NGHI, ngayKetThuc: NGAY_NGHI, nuaNgay: false, lyDo: 'QA thu hồi JWT' };

const goi = (pt, dd, tk) => {
  const r = request(app)[pt](`/api/v1${dd}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};
const dangXuat = (tk) => goi('post', '/xacThuc/dangXuat', tk);
const goiToi = (tk) => goi('get', '/xacThuc/toi', tk);
const maPhien = (tk) => `maPhien=${jwt.decode(tk).jti}`;

function aiGia() {
  goiAi.mockImplementation(async (duongDan, { method = 'GET', body } = {}) => {
    if (duongDan === '/noiBo/troLy/xuLy' && method === 'POST') {
      const { banNhap, ...r } = phanHoiXuLy(body);
      const ketQua = { phienId: body.phienId, traLoi: 'ok', nguonTrichDan: [], cheDo: 'LLM', thoiGian: 'x', ...r };
      if (!banNhap) return ketQua;
      const bn = {
        id: randomUUID(),
        phienId: body.phienId,
        dauPhien: body.dauPhien,
        nguoiDungId: body.nguoiDungId,
        trangThai: 'CHO_XAC_NHAN',
        ketQua: null,
        hetHan: Date.now() + 30 * 60 * 1000,
        ...banNhap,
      };
      kho.set(bn.id, bn);
      return { ...ketQua, banNhap: bn };
    }
    let m = duongDan.match(/^\/noiBo\/banNhap\/([^/?]+)\?nguoiDungId=(\d+)$/);
    if (m) {
      const bn = kho.get(decodeURIComponent(m[1]));
      if (!bn || bn.nguoiDungId !== Number(m[2])) throw new LoiUngDung(404, 'Không tìm thấy bản nháp đơn');
      return bn;
    }
    m = duongDan.match(/^\/noiBo\/banNhap\/([^/?]+)\/chuyenTrangThai$/);
    if (m) {
      const bn = kho.get(decodeURIComponent(m[1]));
      if (!bn || bn.nguoiDungId !== body.nguoiDungId) throw new LoiUngDung(404, 'Không tìm thấy bản nháp đơn');
      const daChuyen = bn.trangThai === body.tu;
      if (daChuyen) {
        bn.trangThai = body.sang;
        if (body.ketQua) bn.ketQua = body.ketQua;
      }
      return { daChuyen, banNhap: bn };
    }
    if (duongDan.startsWith('/noiBo/lichSu/')) return { tinNhan: [] };
    if (duongDan === '/noiBo/baoCao/truyVan') {
      return {
        loaiPhanHoi: 'KET_QUA',
        sql: 'SELECT 1 LIMIT 200',
        cot: [{ ten: 'x', kieu: 'SO' }],
        dong: [[1]],
        soDong: 1,
        biCatBot: false,
        bieuDo: { loai: 'BANG', x: null, y: [] },
        giaiThich: 'x',
        lyDo: null,
      };
    }
    return {};
  });
}

async function dangNhapRes(ten, matKhau = MAT_KHAU) {
  return request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau });
}
async function dangNhap(ten) {
  const res = await dangNhapRes(ten);
  expect(res.status).toBe(200);
  return res.body.data.token;
}
async function taoTaiKhoanTam(maVaiTro = 'nhanVien') {
  const [[mau]] = await pool.execute("SELECT matKhauMaHoa FROM nguoidung WHERE tenDangNhap = 'nhanvien'");
  const ten = `qajti${Date.now() % 1e8}${Math.floor(Math.random() * 1000)}`;
  const [kq] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
    ten,
    `${ten}@vd.local`,
    mau.matKhauMaHoa,
  ]);
  await pool.execute('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = ?', [
    kq.insertId,
    maVaiTro,
  ]);
  return { id: kq.insertId, ten };
}
async function demNhatKy(hanhDong, chiTiet) {
  const [[d]] = await pool.execute('SELECT COUNT(*) AS n FROM nhatkyhethong WHERE id > ? AND hanhDong = ? AND (? IS NULL OR chiTiet = ?)', [
    moc.nhatkyhethong,
    hanhDong,
    chiTiet ?? null,
    chiTiet ?? null,
  ]);
  return Number(d.n);
}
const demBang = async (b) => Number((await pool.query(`SELECT COUNT(*) AS n FROM ${b} WHERE id > ?`, [moc[b]]))[0][0].n);

beforeEach(async () => {
  moc = {};
  for (const b of BANG) moc[b] = (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${b}`))[0][0].m;
  kho = new Map();
  phanHoiXuLy = () => ({ loaiPhanHoi: 'TRA_LOI' });
  goiAi = jest.spyOn(aiClientService, 'goiAiService');
  aiGia();
  for (const id of Object.values(NGUOI_DUNG_ID)) {
    await gioiHanHoiDap.resetKey(`nguoiDung:${id}`);
    await gioiHanXacNhan.resetKey(`nguoiDung:${id}`);
    await gioiHanBaoCao.resetKey(`nguoiDung:${id}`);
  }
});

afterEach(async () => {
  jest.restoreAllMocks();
  for (const b of BANG) await pool.execute(`DELETE FROM ${b} WHERE id > ?`, [moc[b]]);
  for (const b of BANG) await pool.query(`ALTER TABLE ${b} AUTO_INCREMENT = 1`);
});

afterAll(async () => {
  await pool.end();
});

// ---------------------------------------------------------------------------
describe('QA thu hồi JWT: endpoint AI với token đã đăng xuất (5 vai trò)', () => {
  const ENDPOINT = [
    ['get', '/troLyAi/phien'],
    ['post', '/troLyAi/phien'],
    ['patch', '/troLyAi/phien/1'],
    ['delete', '/troLyAi/phien/1'],
    ['get', '/troLyAi/phien/1/tinNhan'],
    ['post', '/troLyAi/hoiDap'],
    ['post', '/troLyAi/banNhap/abc/xacNhan'],
    ['post', '/troLyAi/banNhap/abc/huy'],
    ['get', '/baoCaoAi/phamVi'],
    ['post', '/baoCaoAi/truyVan'],
  ];

  test.each(VAI_TRO)('%s: mọi endpoint AI trả 401 chuẩn, không tạo dữ liệu, không gọi ai-service, không ghi nhật ký AI', async (ten) => {
    const tk = await dangNhap(ten);
    expect((await dangXuat(tk)).status).toBe(200);
    for (const [pt, dd] of ENDPOINT) {
      const res = await goi(pt, dd, tk).send({ cauHoi: 'Có bao nhiêu nhân viên?', tieuDePhien: 'x' });
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ success: false, code: 401, message: 'Phiên đăng nhập đã đăng xuất, vui lòng đăng nhập lại', data: null });
    }
    expect(goiAi).not.toHaveBeenCalled();
    expect(await demBang('phientrochuyenai')).toBe(0);
    expect(await demBang('dondexuatnghiphep')).toBe(0);
    expect(await demNhatKy('AI_TEXT_TO_SQL')).toBe(0);
    expect(await demNhatKy('AI_TAO_DON')).toBe(0);
  });

  test('bản nháp tạo bởi token A: A đăng xuất thì xác nhận/hủy 401, token B đăng nhập lại xác nhận được', async () => {
    const [[nv]] = await pool.execute('SELECT id FROM nhanvien WHERE nguoiDungId = 5');
    // Quỹ phép năm test (dọn theo mốc id); bỏ qua nếu đã có
    await pool.execute(
      'INSERT INTO quyngayphep (nhanVienId, namHieuLuc, tongSoNgayPhep, soNgayDaNghi) SELECT ?, ?, 12, 0 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM quyngayphep WHERE nhanVienId = ? AND namHieuLuc = ?)',
      [nv.id, NAM, nv.id, NAM],
    );
    const a = await dangNhap('nhanvien');
    phanHoiXuLy = () => ({ loaiPhanHoi: 'XEM_TRUOC_DON', banNhap: { loai: 'NGHI_PHEP', thamSo: NGHI } });
    const hoi = await goi('post', '/troLyAi/hoiDap', a).send({ cauHoi: 'tạo đơn nghỉ phép giúp tôi' });
    expect(hoi.status).toBe(200);
    const id = hoi.body.data.banNhap.id;

    await dangXuat(a);
    goiAi.mockClear();
    expect((await goi('post', `/troLyAi/banNhap/${id}/xacNhan`, a)).status).toBe(401);
    expect((await goi('post', `/troLyAi/banNhap/${id}/huy`, a)).status).toBe(401);
    expect(goiAi).not.toHaveBeenCalled();
    expect(kho.get(id).trangThai).toBe('CHO_XAC_NHAN');

    // Bản nháp gắn với người dùng, không với phiên token: B (cùng tài khoản) xác nhận theo nghiệp vụ hiện tại
    const b = await dangNhap('nhanvien');
    const res = await goi('post', `/troLyAi/banNhap/${id}/xacNhan`, b);
    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    const [[don]] = await pool.execute('SELECT trangThai FROM dondexuatnghiphep WHERE id > ? ORDER BY id DESC LIMIT 1', [
      moc.dondexuatnghiphep,
    ]);
    expect(don.trangThai).toBe('CHO_DUYET');
    // Token A vẫn không xác nhận lại được
    expect((await goi('post', `/troLyAi/banNhap/${id}/xacNhan`, a)).status).toBe(401);
    expect(await demBang('dondexuatnghiphep')).toBe(1);
  });

  test('đăng xuất giữa chừng: request kế tiếp bằng token A 401, phiên khác cùng tài khoản vẫn dùng AI được', async () => {
    const a = await dangNhap('hr');
    const b = await dangNhap('hr');
    expect((await goi('get', '/baoCaoAi/phamVi', a)).status).toBe(200);
    await dangXuat(a);
    expect((await goi('post', '/baoCaoAi/truyVan', a).send({ cauHoi: 'Có bao nhiêu nhân viên?' })).status).toBe(401);
    const res = await goi('post', '/baoCaoAi/truyVan', b).send({ cauHoi: 'Có bao nhiêu nhân viên?' });
    expect(res.status).toBe(200);
    expect((await goi('post', '/troLyAi/phien', b).send({ tieuDePhien: 'QA' })).status).toBe(201);
  });
});

// ---------------------------------------------------------------------------
describe('QA thu hồi JWT: tình huống biên của đăng xuất', () => {
  test('đăng xuất đồng thời 5 lần cùng token: tất cả 200, token bị thu hồi', async () => {
    const tk = await dangNhap('quanly');
    const kq = await Promise.all(Array.from({ length: 5 }, () => dangXuat(tk)));
    for (const r of kq) expect(r.status).toBe(200);
    expect((await goiToi(tk)).status).toBe(401);
    // Có thể ghi trùng vài dòng DANG_XUAT (đua giữa kiểm tra và ghi) nhưng ít nhất 1
    expect(await demNhatKy('DANG_XUAT', maPhien(tk))).toBeGreaterThanOrEqual(1);
  });

  test('tài khoản đang dùng mật khẩu tạm vẫn đăng xuất (thu hồi) được', async () => {
    const tam = await taoTaiKhoanTam();
    await pool.execute("INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (?, 'RESET_MAT_KHAU_TAM', 'qa')", [tam.id]);
    const tk = await dangNhap(tam.ten);
    expect((await goiToi(tk)).body.data.batBuocDoiMatKhau).toBe(true);
    expect((await dangXuat(tk)).status).toBe(200);
    expect(await demNhatKy('DANG_XUAT', maPhien(tk))).toBe(1);
    expect((await goiToi(tk)).status).toBe(401);
  });

  test('đăng xuất khi tài khoản bị khóa: 200, xóa cookie, không ghi DANG_XUAT, token vẫn 401', async () => {
    const tam = await taoTaiKhoanTam();
    const tk = await dangNhap(tam.ten);
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = ?", [tam.id]);
    const res = await dangXuat(tk);
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie'].join(';')).toMatch(/smartHrmToken=;/);
    expect(await demNhatKy('DANG_XUAT', maPhien(tk))).toBe(0);
    expect((await goiToi(tk)).status).toBe(401);
  });

  test.each([
    ['jti của token khác đã đăng xuất', 'jti'],
    ['nguoiDungId khác', 'nguoiDungId'],
  ])('token sửa payload (%s) mà không ký lại → 401', async (_t, truong) => {
    const daThuHoi = await dangNhap('nhanvien');
    await dangXuat(daThuHoi);
    const tk = await dangNhap('nhanvien');
    const [h, p, s] = tk.split('.');
    const noiDung = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (truong === 'jti') noiDung.jti = jwt.decode(daThuHoi).jti;
    else noiDung.nguoiDungId = 1;
    const gia = `${h}.${Buffer.from(JSON.stringify(noiDung)).toString('base64url')}.${s}`;
    const res = await goiToi(gia);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Token không hợp lệ');
    // Đăng xuất bằng token giả không thu hồi token thật
    expect((await dangXuat(gia)).status).toBe(200);
    expect((await goiToi(tk)).status).toBe(200);
  });

  test('Cookie và Bearer cùng lúc: Bearer ưu tiên, đăng xuất thu hồi đúng token Bearer', async () => {
    const resCookie = await dangNhapRes('giamdoc');
    const cookie = resCookie.headers['set-cookie'].find((c) => c.startsWith('smartHrmToken=')).split(';')[0];
    const tkCookie = decodeURIComponent(cookie.split('=')[1]);
    const tkBearer = await dangNhap('giamdoc');
    const res = await request(app).post('/api/v1/xacThuc/dangXuat').set('Cookie', cookie).set('Authorization', `Bearer ${tkBearer}`);
    expect(res.status).toBe(200);
    expect(await demNhatKy('DANG_XUAT', maPhien(tkBearer))).toBe(1);
    expect(await demNhatKy('DANG_XUAT', maPhien(tkCookie))).toBe(0);
    expect((await goiToi(tkBearer)).status).toBe(401);
    expect((await request(app).get('/api/v1/xacThuc/toi').set('Cookie', cookie)).status).toBe(200);
  });

  test('Admin xem nhật ký hệ thống thấy bản ghi DANG_XUAT đúng mã phiên', async () => {
    const tk = await dangNhap('nhanvien');
    await dangXuat(tk);
    const admin = await dangNhap('admin');
    const res = await goi('get', '/nhatKyHeThong?hanhDong=DANG_XUAT&nguoiDungId=5', admin);
    expect(res.status).toBe(200);
    expect(res.body.data.items.some((d) => d.chiTiet === maPhien(tk) && d.hanhDong === 'DANG_XUAT')).toBe(true);
  });

  test('lỗi ghi nhật ký khi đăng xuất: không trả 200 giả, cookie vẫn bị xóa, token chưa bị thu hồi', async () => {
    const tk = await dangNhap('nhanvien');
    const execGoc = pool.execute.bind(pool);
    jest.spyOn(pool, 'execute').mockImplementation((sql, ...r) => {
      if (/INSERT INTO nhatkyhethong/.test(sql) && r[0]?.[1] === 'DANG_XUAT') return Promise.reject(new Error('mat ket noi'));
      return execGoc(sql, ...r);
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await dangXuat(tk);
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ success: false, code: 500, data: null });
    expect((res.headers['set-cookie'] || []).join(';')).toMatch(/smartHrmToken=;/);
    jest.restoreAllMocks();
    expect((await goiToi(tk)).status).toBe(200);
  });
});

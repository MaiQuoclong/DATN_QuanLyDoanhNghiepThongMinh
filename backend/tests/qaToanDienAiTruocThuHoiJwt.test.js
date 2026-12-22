const { randomUUID } = require('crypto');
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const aiClientService = require('../src/services/aiClientService');
const LoiUngDung = require('../src/utils/LoiUngDung');
const { gioiHanBaoCao } = require('../src/routes/baoCaoAiRoutes');
const { gioiHanHoiDap, gioiHanXacNhan } = require('../src/routes/troLyAiRoutes');

// QA toàn diện phần AI (chat RAG, tạo đơn qua chat, Text-to-SQL) với đủ 5 vai trò, trước feature thu hồi JWT.
// ai-service luôn mock. Dữ liệu tự tạo, dọn theo mốc MAX(id) từng bảng.
const MAT_KHAU = 'MatKhau@123';
const NGUOI_DUNG_ID = { admin: 1, giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5 };
const VAI_TRO = Object.keys(NGUOI_DUNG_ID);
const NAM = new Date().getFullYear() - 2;
const BANG = [
  'dondexuatnghiphep',
  'yeucaudieuchinhchamcong',
  'quyngayphep',
  'nhatkyhethong',
  'phientrochuyenai',
  'nguoidung', // nguoidungvaitro (không có cột id) tự xóa theo CASCADE
];
const token = {};
const nhanVienId = {};
let moc;
let goiAi;
let kho;
let phanHoiXuLy;

// Thứ Hai thứ n (0-based tuần) của tháng, cộng soNgay
function thuHai(nam, thang, tuan = 0, soNgay = 0) {
  const ngay = new Date(Date.UTC(nam, thang - 1, 1));
  ngay.setUTCDate(1 + ((8 - ngay.getUTCDay()) % 7) + tuan * 7 + soNgay);
  return ngay.toISOString().slice(0, 10);
}
const NGAY_NGHI = thuHai(NAM, 11, 2);
const NGAY_DIEU_CHINH = thuHai(NAM, 11, 3, 1);

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

const KET_QUA_SQL = {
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

// Mô phỏng ai-service (giống aiTaoDon.test.js): xuLy trả phanHoiXuLy(body); bản nháp lưu trong kho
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
    if (duongDan === '/noiBo/baoCao/truyVan') return KET_QUA_SQL;
    throw new Error(`Gọi ai-service ngoài dự kiến: ${method} ${duongDan}`);
  });
}

async function taoBanNhap(tk, loai, thamSo) {
  phanHoiXuLy = () => ({ loaiPhanHoi: 'XEM_TRUOC_DON', banNhap: { loai, thamSo } });
  const res = await goi('post', '/troLyAi/hoiDap', tk).send({ cauHoi: 'tạo đơn giúp tôi' });
  expect(res.status).toBe(200);
  return res.body.data.banNhap.id;
}
const xacNhan = (tk, id) => goi('post', `/troLyAi/banNhap/${id}/xacNhan`, tk);
const NGHI = { maLoaiNghiPhep: 'PHEP_NAM', ngayBatDau: NGAY_NGHI, ngayKetThuc: NGAY_NGHI, nuaNgay: false, lyDo: 'QA AI' };
const DIEU_CHINH = { ngayCanDieuChinh: NGAY_DIEU_CHINH, gioVaoDeXuat: '08:00', gioRaDeXuat: '17:00', lyDoGiaiTrinh: 'QA AI' };

async function dangNhap(ten) {
  const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
  expect(res.status).toBe(200);
  return res.body.data.token;
}

// Tài khoản tạm (cùng mật khẩu băm với 'nhanvien'), gán vai trò; không gắn hồ sơ nhân viên
async function taoTaiKhoanTam(maVaiTro) {
  const [[mau]] = await pool.execute("SELECT matKhauMaHoa FROM nguoidung WHERE tenDangNhap = 'nhanvien'");
  const ten = `qaai${Date.now() % 1e8}${Math.floor(Math.random() * 1000)}`;
  const [kq] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
    ten,
    `${ten}@vd.local`,
    mau.matKhauMaHoa,
  ]);
  for (const ma of [].concat(maVaiTro)) {
    await pool.execute('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = ?', [
      kq.insertId,
      ma,
    ]);
  }
  return { id: kq.insertId, tk: await dangNhap(ten) };
}

const dungLoiChuan = (res, code) => expect(res.body).toEqual({ success: false, code, message: expect.any(String), data: null });

beforeAll(async () => {
  for (const ten of VAI_TRO) {
    token[ten] = await dangNhap(ten);
    const [[nv]] = await pool.execute('SELECT id FROM nhanvien WHERE nguoiDungId = ?', [NGUOI_DUNG_ID[ten]]);
    nhanVienId[ten] = nv?.id ?? null;
  }
});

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
  goiAi.mockRestore();
  // nhatkyhethong.nguoiDungId SET NULL, phientrochuyenai/nguoidungvaitro CASCADE theo nguoidung
  for (const b of BANG) await pool.execute(`DELETE FROM ${b} WHERE id > ?`, [moc[b]]);
  for (const b of BANG) await pool.query(`ALTER TABLE ${b} AUTO_INCREMENT = 1`);
});

afterAll(async () => {
  await pool.end();
});

// ---------------------------------------------------------------------------
describe('Endpoint AI: xác thực và phân quyền', () => {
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

  test.each(ENDPOINT)('%s %s không token → 401 chuẩn, không gọi ai-service', async (pt, dd) => {
    const res = await goi(pt, dd).send({ cauHoi: 'Quy chế nghỉ phép?' });
    expect(res.status).toBe(401);
    dungLoiChuan(res, 401);
    expect(goiAi).not.toHaveBeenCalled();
  });

  test.each(ENDPOINT)('%s %s token sai/giả/cắt cụt → 401', async (pt, dd) => {
    for (const tk of ['abc', `${token.nhanvien}x`, token.nhanvien.split('.').slice(0, 2).join('.'), 'eyJhbGciOiJub25lIn0.eyJpZCI6MX0.']) {
      const res = await goi(pt, dd, tk).send({ cauHoi: 'Quy chế nghỉ phép?' });
      expect(res.status).toBe(401);
      dungLoiChuan(res, 401);
    }
    expect(goiAi).not.toHaveBeenCalled();
  });

  test('header Authorization sai dạng (Basic, thiếu Bearer) → 401', async () => {
    for (const h of [`Basic ${token.hr}`, token.hr, 'Bearer ']) {
      const res = await request(app).get('/api/v1/baoCaoAi/phamVi').set('Authorization', h);
      expect(res.status).toBe(401);
    }
  });

  test.each(ENDPOINT)('%s %s tài khoản bị gỡ hết vai trò sau khi đăng nhập → 403', async (pt, dd) => {
    const { id, tk } = await taoTaiKhoanTam('nhanVien');
    await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId = ?', [id]);
    const res = await goi(pt, dd, tk).send({ cauHoi: 'Quy chế nghỉ phép?' });
    expect(res.status).toBe(403);
    // Bị chặn ở phanQuyen nên có maLoi SAI_VAI_TRO (phân biệt với 403 vượt phạm vi dữ liệu ở service)
    expect(res.body).toEqual({ success: false, code: 403, message: expect.any(String), data: null, maLoi: 'SAI_VAI_TRO' });
    expect(goiAi).not.toHaveBeenCalled();
  });

  test('tài khoản bị khóa sau khi đăng nhập → 401 ở endpoint AI', async () => {
    const { id, tk } = await taoTaiKhoanTam('HR');
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = ?", [id]);
    const res = await goi('post', '/baoCaoAi/truyVan', tk).send({ cauHoi: 'Thống kê nhân viên' });
    expect(res.status).toBe(401);
    expect(goiAi).not.toHaveBeenCalled();
  });

  test.each(VAI_TRO)('%s: được dùng mọi endpoint AI (200)', async (ten) => {
    expect((await goi('get', '/troLyAi/phien', token[ten])).status).toBe(200);
    expect((await goi('get', '/baoCaoAi/phamVi', token[ten])).status).toBe(200);
    expect((await goi('post', '/troLyAi/hoiDap', token[ten]).send({ cauHoi: 'Quy chế?' })).status).toBe(200);
    expect((await goi('post', '/baoCaoAi/truyVan', token[ten]).send({ cauHoi: 'Thống kê nhân viên' })).status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
describe('Chat RAG: phiên của người khác và dữ liệu sai', () => {
  test.each(VAI_TRO)('%s: không đọc/sửa/xóa/hỏi tiếp phiên của người khác (404, phiên còn nguyên)', async (ten) => {
    const chuPhien = ten === 'nhanvien' ? 'giamdoc' : 'nhanvien';
    const tao = await goi('post', '/troLyAi/phien', token[chuPhien]).send({ tieuDePhien: 'Phiên riêng QA' });
    expect(tao.status).toBe(201);
    const id = tao.body.data.id;
    const cacLanGoi = [
      goi('get', `/troLyAi/phien/${id}/tinNhan`, token[ten]),
      goi('patch', `/troLyAi/phien/${id}`, token[ten]).send({ tieuDePhien: 'đổi' }),
      goi('delete', `/troLyAi/phien/${id}`, token[ten]),
      goi('post', '/troLyAi/hoiDap', token[ten]).send({ phienId: id, cauHoi: 'đọc trộm' }),
    ];
    for (const res of await Promise.all(cacLanGoi)) {
      expect(res.status).toBe(404);
      dungLoiChuan(res, 404);
    }
    const [[phien]] = await pool.execute('SELECT tieuDePhien, nguoiDungId FROM phientrochuyenai WHERE id = ?', [id]);
    expect(phien).toEqual({ tieuDePhien: 'Phiên riêng QA', nguoiDungId: NGUOI_DUNG_ID[chuPhien] });
    expect(goiAi.mock.calls.some((c) => c[0] === '/noiBo/troLy/xuLy')).toBe(false);
    // Danh sách phiên của mình không chứa phiên người khác
    const ds = await goi('get', '/troLyAi/phien', token[ten]);
    expect(ds.body.data.map((p) => p.id)).not.toContain(id);
  });

  test('phienId không tồn tại → 404; phienId thập phân/chuỗi rỗng/mảng → 400', async () => {
    const khongCo = await goi('post', '/troLyAi/hoiDap', token.hr).send({ phienId: 999999999, cauHoi: 'Quy chế?' });
    expect(khongCo.status).toBe(404);
    for (const phienId of [1.5, 'abc', [1], { id: 1 }, true]) {
      const res = await goi('post', '/troLyAi/hoiDap', token.hr).send({ phienId, cauHoi: 'Quy chế?' });
      expect(res.status).toBe(400);
      dungLoiChuan(res, 400);
    }
    expect(goiAi.mock.calls.some((c) => c[0] === '/noiBo/troLy/xuLy')).toBe(false);
  });

  test.each(['abc', '0', '-1', '1.5', '1%20OR%201=1'])('id phiên trên URL không hợp lệ (%s) → 400/404, không 500', async (id) => {
    for (const [pt, dd] of [
      ['get', `/troLyAi/phien/${id}/tinNhan`],
      ['delete', `/troLyAi/phien/${id}`],
    ]) {
      const res = await goi(pt, dd, token.nhanvien);
      expect([400, 404]).toContain(res.status);
      expect(res.body.success).toBe(false);
    }
  });

  test.each(VAI_TRO)('%s: câu hỏi rỗng/khoảng trắng/thiếu/quá 1000 ký tự → 400', async (ten) => {
    for (const cauHoi of ['', '   ', undefined, null, 'a'.repeat(1001)]) {
      const res = await goi('post', '/troLyAi/hoiDap', token[ten]).send(cauHoi === undefined ? {} : { cauHoi });
      expect(res.status).toBe(400);
      dungLoiChuan(res, 400);
    }
    expect(goiAi).not.toHaveBeenCalled();
    const [[{ so }]] = await pool.execute('SELECT COUNT(*) AS so FROM phientrochuyenai WHERE id > ?', [moc.phientrochuyenai]);
    expect(so).toBe(0);
  });

  test('câu hỏi đúng 1000 ký tự → 200, tiêu đề phiên tự cắt ≤ 150 ký tự', async () => {
    const res = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'ạ'.repeat(1000) });
    expect(res.status).toBe(200);
    expect(Array.from(res.body.data.phien.tieuDePhien).length).toBeLessThanOrEqual(150);
  });

  test.each([
    ['LoiUngDung 503', () => Promise.reject(new LoiUngDung(503, aiClientService.THONG_BAO_KHONG_KHA_DUNG))],
    [
      'Error thường (ECONNREFUSED)',
      () => Promise.reject(Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:8000'), { code: 'ECONNREFUSED' })),
    ],
  ])('ai-service sập (%s) → không lộ stack/chi tiết kết nối, phiên mới được dọn', async (_ten, loi) => {
    goiAi.mockImplementation(loi);
    for (const ten of VAI_TRO) {
      const res = await goi('post', '/troLyAi/hoiDap', token[ten]).send({ cauHoi: 'Quy chế nghỉ phép?' });
      expect([500, 503]).toContain(res.status);
      dungLoiChuan(res, res.status);
      expect(JSON.stringify(res.body)).not.toMatch(/ECONNREFUSED|127\.0\.0\.1|at .*\.js|stack/);
    }
    const [[{ so }]] = await pool.execute('SELECT COUNT(*) AS so FROM phientrochuyenai WHERE id > ?', [moc.phientrochuyenai]);
    expect(so).toBe(0);
  });

  test('ai-service sập khi hỏi tiếp phiên cũ → phiên cũ vẫn giữ', async () => {
    const tao = await goi('post', '/troLyAi/phien', token.quanly).send({});
    goiAi.mockImplementation(() => Promise.reject(new LoiUngDung(503, aiClientService.THONG_BAO_KHONG_KHA_DUNG)));
    const res = await goi('post', '/troLyAi/hoiDap', token.quanly).send({ phienId: tao.body.data.id, cauHoi: 'Quy chế?' });
    expect(res.status).toBe(503);
    const [[p]] = await pool.execute('SELECT id FROM phientrochuyenai WHERE id = ?', [tao.body.data.id]);
    expect(p).toBeDefined();
  });

  test('xóa phiên khi ai-service sập → vẫn 200, phiên MySQL đã xóa', async () => {
    const tao = await goi('post', '/troLyAi/phien', token.hr).send({});
    goiAi.mockImplementation(() => Promise.reject(new LoiUngDung(503, 'x')));
    const spyLog = jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await goi('delete', `/troLyAi/phien/${tao.body.data.id}`, token.hr);
    spyLog.mockRestore();
    expect(res.status).toBe(200);
    const [dong] = await pool.execute('SELECT id FROM phientrochuyenai WHERE id = ?', [tao.body.data.id]);
    expect(dong).toHaveLength(0);
  });

  test('nguồn trích dẫn tới tài liệu không có trong CSDL bị lọc bỏ', async () => {
    phanHoiXuLy = () => ({ loaiPhanHoi: 'TRA_LOI', nguonTrichDan: [{ taiLieuId: 999999, maTaiLieu: 'GIA', dieuKhoan: 'Điều 1' }] });
    const res = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'Quy chế?' });
    expect(res.status).toBe(200);
    expect(res.body.data.nguonTrichDan).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
describe('Function Calling: tạo đơn qua chat cho từng vai trò', () => {
  async function capQuy(nvId) {
    await pool.execute('INSERT INTO quyngayphep (nhanVienId, namHieuLuc, tongSoNgayPhep, soNgayDaNghi) VALUES (?, ?, 12, 0)', [nvId, NAM]);
  }

  test.each(VAI_TRO)('%s: đơn nghỉ qua chat → của chính mình, CHO_DUYET, bỏ qua nhanVienId/trangThai LLM chèn', async (ten) => {
    if (!nhanVienId[ten]) return; // vai trò không có hồ sơ trong seed: đã phủ ở test tài khoản chưa gắn hồ sơ
    await capQuy(nhanVienId[ten]);
    const khac = ten === 'nhanvien' ? nhanVienId.giamdoc : nhanVienId.nhanvien;
    const id = await taoBanNhap(token[ten], 'NGHI_PHEP', { ...NGHI, nhanVienId: khac, trangThai: 'DA_DUYET', nguoiDuyetId: 2 });
    const res = await xacNhan(token[ten], id);
    expect(res.status).toBe(201);
    const [[don]] = await pool.execute('SELECT nhanVienId, trangThai, nguoiDuyetId, phuongThucTao FROM dondexuatnghiphep WHERE id = ?', [
      res.body.data.id,
    ]);
    expect(don).toEqual({ nhanVienId: nhanVienId[ten], trangThai: 'CHO_DUYET', nguoiDuyetId: null, phuongThucTao: 'AI_CHAT' });
  });

  test.each(VAI_TRO)('%s: điều chỉnh chấm công qua chat → của chính mình, CHO_DUYET', async (ten) => {
    if (!nhanVienId[ten]) return;
    const id = await taoBanNhap(token[ten], 'DIEU_CHINH_CONG', { ...DIEU_CHINH, nhanVienId: 1, trangThai: 'DA_DUYET' });
    const res = await xacNhan(token[ten], id);
    expect(res.status).toBe(201);
    const [[yc]] = await pool.execute('SELECT nhanVienId, trangThai, nguoiDuyetId FROM yeucaudieuchinhchamcong WHERE id = ?', [
      res.body.data.id,
    ]);
    expect(yc).toEqual({ nhanVienId: nhanVienId[ten], trangThai: 'CHO_DUYET', nguoiDuyetId: null });
  });

  test.each(VAI_TRO)('%s: không xác nhận/hủy được bản nháp của người khác (404, không tạo đơn)', async (ten) => {
    const chu = ten === 'nhanvien' ? 'hr' : 'nhanvien';
    const id = await taoBanNhap(token[chu], 'NGHI_PHEP', NGHI);
    for (const dd of [`/troLyAi/banNhap/${id}/xacNhan`, `/troLyAi/banNhap/${id}/huy`]) {
      const res = await goi('post', dd, token[ten]);
      expect(res.status).toBe(404);
      dungLoiChuan(res, 404);
    }
    expect(kho.get(id).trangThai).toBe('CHO_XAC_NHAN');
    const [[{ so }]] = await pool.execute('SELECT COUNT(*) AS so FROM dondexuatnghiphep WHERE id > ?', [moc.dondexuatnghiphep]);
    expect(so).toBe(0);
  });

  test.each([
    ['loại phép không tồn tại', { ...NGHI, maLoaiNghiPhep: 'KHONG_CO' }],
    ['ngày sai định dạng', { ...NGHI, ngayBatDau: '31/12/2024', ngayKetThuc: '31/12/2024' }],
    ['ngày không có thật', { ...NGHI, ngayBatDau: `${NAM}-02-30`, ngayKetThuc: `${NAM}-02-30` }],
    ['ngày kết thúc trước ngày bắt đầu', { ...NGHI, ngayBatDau: thuHai(NAM, 11, 2, 2), ngayKetThuc: NGAY_NGHI }],
    ['ngày là số', { ...NGHI, ngayBatDau: 20241111, ngayKetThuc: 20241111 }],
    ['lyDo kiểu object', { ...NGHI, lyDo: { a: 1 } }],
  ])('đơn nghỉ: %s → 4xx thân thiện, không tạo đơn, bản nháp hoàn lại CHO_XAC_NHAN', async (_ten, thamSo) => {
    await capQuy(nhanVienId.nhanvien);
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', thamSo);
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    dungLoiChuan(res, res.status);
    const [[{ so }]] = await pool.execute('SELECT COUNT(*) AS so FROM dondexuatnghiphep WHERE id > ?', [moc.dondexuatnghiphep]);
    expect(so).toBe(0);
    expect(kho.get(id).trangThai).toBe('CHO_XAC_NHAN');
  });

  test.each([
    ['giờ sai định dạng', { ...DIEU_CHINH, gioVaoDeXuat: '25:99' }],
    ['giờ ra trước giờ vào', { ...DIEU_CHINH, gioVaoDeXuat: '17:00', gioRaDeXuat: '08:00' }],
    ['ngày sai', { ...DIEU_CHINH, ngayCanDieuChinh: 'hôm qua' }],
  ])('điều chỉnh công: %s → 4xx, không tạo yêu cầu', async (_ten, thamSo) => {
    const id = await taoBanNhap(token.nhanvien, 'DIEU_CHINH_CONG', thamSo);
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    const [[{ so }]] = await pool.execute('SELECT COUNT(*) AS so FROM yeucaudieuchinhchamcong WHERE id > ?', [moc.yeucaudieuchinhchamcong]);
    expect(so).toBe(0);
  });

  test('loại bản nháp lạ (DUYET_LUONG) → 400, không tạo gì', async () => {
    const id = await taoBanNhap(token.giamdoc, 'DUYET_LUONG', { bangLuongId: 1 });
    const res = await xacNhan(token.giamdoc, id);
    expect(res.status).toBe(400);
  });

  test('vượt quỹ phép qua chat → 4xx, quỹ không đổi', async () => {
    await pool.execute('INSERT INTO quyngayphep (nhanVienId, namHieuLuc, tongSoNgayPhep, soNgayDaNghi) VALUES (?, ?, 1, 1)', [
      nhanVienId.nhanvien,
      NAM,
    ]);
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    const [[q]] = await pool.execute('SELECT soNgayDaNghi FROM quyngayphep WHERE nhanVienId = ? AND namHieuLuc = ?', [
      nhanVienId.nhanvien,
      NAM,
    ]);
    expect(Number(q.soNgayDaNghi)).toBe(1);
  });

  test('xác nhận hai lần → lần 2 bị 409, chỉ 1 đơn', async () => {
    await capQuy(nhanVienId.hr);
    const id = await taoBanNhap(token.hr, 'NGHI_PHEP', NGHI);
    expect((await xacNhan(token.hr, id)).status).toBe(201);
    expect((await xacNhan(token.hr, id)).status).toBe(409);
    const [[{ so }]] = await pool.execute('SELECT COUNT(*) AS so FROM dondexuatnghiphep WHERE id > ?', [moc.dondexuatnghiphep]);
    expect(so).toBe(1);
  });

  test.each(['quanLy', 'HR', 'Admin', 'giamDoc'])('tài khoản %s chưa gắn hồ sơ: xác nhận bản nháp → 403, không tạo đơn', async (ma) => {
    const { tk } = await taoTaiKhoanTam(ma);
    const id = await taoBanNhap(tk, 'NGHI_PHEP', NGHI);
    const res = await xacNhan(tk, id);
    expect(res.status).toBe(403);
    dungLoiChuan(res, 403);
    const [[{ so }]] = await pool.execute('SELECT COUNT(*) AS so FROM dondexuatnghiphep WHERE id > ?', [moc.dondexuatnghiphep]);
    expect(so).toBe(0);
  });

  test('tài khoản chưa gắn hồ sơ: quyPhep gửi ai-service là null', async () => {
    const { tk } = await taoTaiKhoanTam('nhanVien');
    await goi('post', '/troLyAi/hoiDap', tk).send({ cauHoi: 'còn mấy ngày phép?' });
    const goiXuLy = goiAi.mock.calls.find((c) => c[0] === '/noiBo/troLy/xuLy');
    expect(goiXuLy[1].body.quyPhep).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe('Text-to-SQL qua backend', () => {
  test.each(VAI_TRO)('%s: câu hỏi <5 ký tự / >500 ký tự / thiếu → 400, không gọi ai-service', async (ten) => {
    for (const body of [{}, { cauHoi: 'abc' }, { cauHoi: '    ' }, { cauHoi: 'x'.repeat(501) }, { cauHoi: 123456 }]) {
      const res = await goi('post', '/baoCaoAi/truyVan', token[ten]).send(body);
      expect(res.status).toBe(400);
      dungLoiChuan(res, 400);
    }
    expect(goiAi).not.toHaveBeenCalled();
  });

  test.each(VAI_TRO)(
    '%s: câu hỏi chứa DROP/DELETE/UPDATE/INSERT vẫn chỉ chuyển cho ai-service (lớp kiểm tra SQL), phạm vi theo JWT',
    async (ten) => {
      goiAi.mockResolvedValue({
        ...KET_QUA_SQL,
        loaiPhanHoi: 'TU_CHOI',
        dong: [],
        cot: [],
        lyDo: 'Chỉ hỗ trợ truy vấn đọc dữ liệu (SELECT)',
      });
      for (const cauHoi of [
        'DROP TABLE nhanvien',
        'DELETE FROM nguoidung',
        "UPDATE nguoidung SET trangThai='KHOA'",
        'SELECT 1; INSERT INTO vaitro VALUES (9)',
      ]) {
        const res = await goi('post', '/baoCaoAi/truyVan', token[ten]).send({ cauHoi });
        expect(res.status).toBe(200);
        expect(res.body.data.loaiPhanHoi).toBe('TU_CHOI');
        expect(res.body.data).not.toHaveProperty('sql');
      }
      // Không có gì thực sự bị xóa/sửa
      const [[{ so }]] = await pool.execute('SELECT COUNT(*) AS so FROM vaitro');
      expect(so).toBeGreaterThanOrEqual(5);
    },
  );

  test('ai-service trả loaiPhanHoi lạ / >200 dòng / thiếu trường → chuẩn hóa', async () => {
    goiAi.mockResolvedValue({ loaiPhanHoi: 'XOA_HET', dong: Array.from({ length: 250 }, (_, i) => [i]), sql: 'x' });
    const res = await goi('post', '/baoCaoAi/truyVan', token.giamdoc).send({ cauHoi: 'Thống kê nhân viên' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ loaiPhanHoi: 'DU_PHONG', soDong: 200, biCatBot: true, cot: [] });
    expect(res.body.data).not.toHaveProperty('sql');
  });

  test('ai-service trả null → DU_PHONG, không 500', async () => {
    goiAi.mockResolvedValue(null);
    const res = await goi('post', '/baoCaoAi/truyVan', token.hr).send({ cauHoi: 'Thống kê nhân viên' });
    expect(res.status).toBe(200);
    expect(res.body.data.loaiPhanHoi).toBe('DU_PHONG');
  });

  test.each(VAI_TRO)('%s: ai-service sập/timeout → 503 thân thiện, có nhật ký LOI', async (ten) => {
    goiAi.mockRejectedValue(new LoiUngDung(503, aiClientService.THONG_BAO_KHONG_KHA_DUNG));
    const res = await goi('post', '/baoCaoAi/truyVan', token[ten]).send({ cauHoi: 'Thống kê nhân viên' });
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ success: false, code: 503, message: aiClientService.THONG_BAO_KHONG_KHA_DUNG, data: null });
    const [dong] = await pool.execute(
      "SELECT chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = 'AI_TEXT_TO_SQL' AND nguoiDungId = ?",
      [moc.nhatkyhethong, NGUOI_DUNG_ID[ten]],
    );
    expect(dong).toHaveLength(1);
    expect(JSON.parse(dong[0].chiTiet).ketQua).toBe('LOI');
  });

  test('quanLy chưa gắn hồ sơ → TU_CHOI, không gọi ai-service', async () => {
    const { tk } = await taoTaiKhoanTam('quanLy');
    const res = await goi('post', '/baoCaoAi/truyVan', tk).send({ cauHoi: 'Thống kê nhân viên phòng tôi' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ loaiPhanHoi: 'TU_CHOI', phamVi: 'PHONG_BAN' });
    expect(goiAi).not.toHaveBeenCalled();
  });

  test('nhanVien chưa gắn hồ sơ → TU_CHOI CA_NHAN, không gọi ai-service', async () => {
    const { tk } = await taoTaiKhoanTam('nhanVien');
    const res = await goi('post', '/baoCaoAi/truyVan', tk).send({ cauHoi: 'Số ngày công của tôi' });
    expect(res.body.data).toMatchObject({ loaiPhanHoi: 'TU_CHOI', phamVi: 'CA_NHAN' });
    expect(goiAi).not.toHaveBeenCalled();
  });

  test('Admin chưa gắn hồ sơ → HE_THONG vẫn gọi ai-service', async () => {
    const { tk } = await taoTaiKhoanTam('Admin');
    const res = await goi('post', '/baoCaoAi/truyVan', tk).send({ cauHoi: 'Có bao nhiêu tài khoản?' });
    expect(res.body.data.phamVi).toBe('HE_THONG');
    expect(goiAi.mock.calls[0][1].body).toMatchObject({ cheDoPhamVi: 'HE_THONG', nhanVienIdNguoiHoi: null });
  });

  test.each([
    [['Admin', 'nhanVien'], 'HE_THONG'],
    [['Admin', 'HR'], 'TOAN_CONG_TY'],
    [['quanLy', 'giamDoc'], 'TOAN_CONG_TY'],
  ])('kiêm nhiệm %j → phạm vi %s', async (vaiTro, mong) => {
    const { tk } = await taoTaiKhoanTam(vaiTro);
    const res = await goi('get', '/baoCaoAi/phamVi', tk);
    expect(res.body.data).toEqual({ cheDoPhamVi: mong });
  });

  test('quanLy phụ trách phòng có phòng con nhiều cấp → phongBanIds gồm cả cháu', async () => {
    const [[nv]] = await pool.execute(
      'SELECT phongBanId FROM chucdanhphongban WHERE id = (SELECT chucDanhPhongBanId FROM nhanvien WHERE id = ?)',
      [nhanVienId.quanly],
    );
    expect(nv).toBeDefined();
    const [pb] = await pool.execute('SELECT id FROM phongban WHERE truongBoPhanId = ?', [nhanVienId.quanly]);
    const goc = pb[0].id;
    const [c1] = await pool.execute("INSERT INTO phongban (maPhongBan, tenPhongBan, phongBanChaId) VALUES (?, 'QA con', ?)", [
      `QAC${Date.now() % 1e6}`,
      goc,
    ]);
    const [c2] = await pool.execute("INSERT INTO phongban (maPhongBan, tenPhongBan, phongBanChaId) VALUES (?, 'QA chau', ?)", [
      `QAH${Date.now() % 1e6}`,
      c1.insertId,
    ]);
    try {
      await goi('post', '/baoCaoAi/truyVan', token.quanly).send({ cauHoi: 'Thống kê nhân viên' });
      const ids = goiAi.mock.calls[0][1].body.phongBanIds;
      expect(ids).toEqual(expect.arrayContaining([goc, c1.insertId, c2.insertId]));
    } finally {
      // Xóa từng phòng, cháu trước con (xóa gộp một lệnh bị FK phongBanChaId chặn)
      await pool.execute('DELETE FROM phongban WHERE id = ?', [c2.insertId]);
      await pool.execute('DELETE FROM phongban WHERE id = ?', [c1.insertId]);
      await pool.query('ALTER TABLE phongban AUTO_INCREMENT = 1');
    }
  });

  test('vượt giới hạn 10 lượt/phút → 429 chuẩn', async () => {
    let cuoi;
    for (let i = 0; i < 11; i += 1) cuoi = await goi('post', '/baoCaoAi/truyVan', token.nhanvien).send({ cauHoi: 'Thống kê của tôi' });
    expect(cuoi.status).toBe(429);
    dungLoiChuan(cuoi, 429);
  });
});

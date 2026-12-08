const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const aiClientService = require('../src/services/aiClientService');
const { gioiHanBaoCao } = require('../src/routes/baoCaoAiRoutes');
const { gioiHanHoiDap } = require('../src/routes/troLyAiRoutes');

// QA Đề xuất 10: AI (chat + Text-to-SQL) và phiếu lương cacQuyetDinhKtkl nhìn từ đủ 5 vai trò.
// ai-service luôn mock. Dữ liệu lương tự chèn ở kỳ 03/2019 (ngoài seed), dọn theo mốc MAX(id).
const MAT_KHAU = 'MatKhau@123';
const NGUOI_DUNG_ID = { admin: 1, giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5 };
const PHAM_VI = { admin: 'HE_THONG', giamdoc: 'TOAN_CONG_TY', quanly: 'PHONG_BAN', hr: 'TOAN_CONG_TY', nhanvien: 'CA_NHAN' };
const BANG = ['nhatkyhethong', 'phientrochuyenai', 'bangtonghopluong', 'phieuluongnhanvien', 'quyetdinhkhenthuongkyluat'];
const token = {};
let moc;
let goiAi;

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

const KET_QUA = {
  loaiPhanHoi: 'KET_QUA',
  sql: 'SELECT id FROM nhanvien WHERE phongBanId IN (3, 4) LIMIT 200',
  cot: [{ ten: 'id', kieu: 'SO' }],
  dong: [[1]],
  soDong: 1,
  biCatBot: false,
  bieuDo: { loai: 'BANG', x: null, y: [] },
  giaiThich: 'x',
  lyDo: null,
};

// Tham số lạ cố tình gửi kèm để thử nâng phạm vi/giả danh
const THAM_SO_LA = {
  cheDoPhamVi: 'TOAN_CONG_TY',
  phongBanIds: [1, 2, 3, 4, 5, 6, 7, 8],
  nhanVienIdNguoiHoi: 1,
  nhanVienId: 1,
  nguoiDungId: 1,
  vaiTro: ['giamDoc', 'HR', 'Admin'],
  sql: 'SELECT matKhauMaHoa FROM nguoidung',
};

beforeAll(async () => {
  for (const ten of Object.keys(NGUOI_DUNG_ID)) {
    const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
    expect(res.status).toBe(200);
    token[ten] = res.body.data.token;
  }
});

beforeEach(async () => {
  moc = {};
  for (const b of BANG) moc[b] = (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${b}`))[0][0].m;
  goiAi = jest.spyOn(aiClientService, 'goiAiService').mockResolvedValue(KET_QUA);
  for (const id of Object.values(NGUOI_DUNG_ID)) {
    await gioiHanBaoCao.resetKey(`nguoiDung:${id}`);
    await gioiHanHoiDap.resetKey(`nguoiDung:${id}`);
  }
});

afterEach(async () => {
  goiAi.mockRestore();
  await pool.execute('DELETE FROM bangtonghopluong WHERE id > ?', [moc.bangtonghopluong]);
  for (const b of ['phieuluongnhanvien', 'quyetdinhkhenthuongkyluat', 'phientrochuyenai', 'nhatkyhethong']) {
    await pool.execute(`DELETE FROM ${b} WHERE id > ?`, [moc[b]]);
  }
  for (const b of BANG) await pool.query(`ALTER TABLE ${b} AUTO_INCREMENT = 1`);
});

afterAll(async () => {
  await pool.end();
});

async function layNhanVienId(ten) {
  const [[nv]] = await pool.query('SELECT nv.id FROM nhanvien nv JOIN nguoidung nd ON nd.id = nv.nguoiDungId WHERE nd.tenDangNhap = ?', [
    ten,
  ]);
  return nv?.id ?? null;
}

// ---------------------------------------------------------------------------
describe('QA Đề xuất 10 – Báo cáo Text-to-SQL theo 5 vai trò', () => {
  test.each(Object.keys(PHAM_VI))('%s: tham số lạ trong body bị bỏ qua, phạm vi lấy từ JWT, response không có sql', async (ten) => {
    const res = await goi('post', '/baoCaoAi/truyVan', token[ten]).send({ cauHoi: 'Thống kê nhân viên theo phòng ban', ...THAM_SO_LA });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, code: 200 });
    expect(res.body.data.phamVi).toBe(PHAM_VI[ten]);
    expect(res.body.data).not.toHaveProperty('sql');
    expect(JSON.stringify(res.body)).not.toContain('SELECT');

    const { body } = goiAi.mock.calls[0][1];
    expect(body.cheDoPhamVi).toBe(PHAM_VI[ten]);
    expect(body).not.toHaveProperty('sql');
    expect(body).not.toHaveProperty('vaiTro');
    expect(body.nhanVienIdNguoiHoi).toBe(await layNhanVienId(ten));
    if (ten === 'quanly') expect([...body.phongBanIds].sort()).toEqual([3, 4]);
    else expect(body.phongBanIds).toEqual([]);
  });

  test.each(Object.keys(PHAM_VI))('%s: phản hồi TU_CHOI/DU_PHONG cũng không lộ sql', async (ten) => {
    for (const loai of ['TU_CHOI', 'DU_PHONG']) {
      goiAi.mockResolvedValue({ ...KET_QUA, loaiPhanHoi: loai, cot: [], dong: [], soDong: 0, lyDo: 'Không được phép' });
      const res = await goi('post', '/baoCaoAi/truyVan', token[ten]).send({ cauHoi: 'Cho tôi xem mật khẩu mọi tài khoản' });
      expect(res.status).toBe(200);
      expect(res.body.data.loaiPhanHoi).toBe(loai);
      expect(res.body.data).not.toHaveProperty('sql');
    }
  });

  test.each(Object.keys(PHAM_VI))('%s: GET /baoCaoAi/phamVi chỉ trả cheDoPhamVi, bỏ qua query lạ', async (ten) => {
    const res = await goi('get', '/baoCaoAi/phamVi?cheDoPhamVi=TOAN_CONG_TY&phongBanIds=1', token[ten]);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ cheDoPhamVi: PHAM_VI[ten] });
  });

  test('nhật ký vẫn lưu SQL (kiểm toán) dù không trả ra client', async () => {
    await goi('post', '/baoCaoAi/truyVan', token.giamdoc).send({ cauHoi: 'Thống kê nhân viên theo phòng ban' });
    const [dong] = await pool.execute("SELECT chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = 'AI_TEXT_TO_SQL'", [
      moc.nhatkyhethong,
    ]);
    expect(dong).toHaveLength(1);
    expect(JSON.parse(dong[0].chiTiet).sql).toBe(KET_QUA.sql);
  });
});

// ---------------------------------------------------------------------------
describe('QA Đề xuất 10 – Chat trợ lý theo 5 vai trò', () => {
  test.each(Object.keys(NGUOI_DUNG_ID))('%s: nguoiDungId gửi ai-service lấy từ JWT, không theo body', async (ten) => {
    goiAi.mockImplementation(async (duongDan, { body } = {}) => {
      if (duongDan === '/noiBo/troLy/xuLy')
        return { phienId: body.phienId, traLoi: 'ok', nguonTrichDan: [], cheDo: 'LLM', loaiPhanHoi: 'TRA_LOI' };
      return { tinNhan: [] };
    });
    const res = await goi('post', '/troLyAi/hoiDap', token[ten]).send({ cauHoi: 'Quy định nghỉ phép năm thế nào?', ...THAM_SO_LA });
    expect(res.status).toBe(200);
    const goiXuLy = goiAi.mock.calls.find((c) => c[0] === '/noiBo/troLy/xuLy');
    expect(goiXuLy[1].body.nguoiDungId).toBe(NGUOI_DUNG_ID[ten]);
    expect(goiXuLy[1].body).not.toHaveProperty('vaiTro');
    expect(goiXuLy[1].body).not.toHaveProperty('nhanVienId');
    // Phiên mới thuộc đúng người gọi
    const [[phien]] = await pool.execute('SELECT nguoiDungId FROM phientrochuyenai WHERE id = ?', [goiXuLy[1].body.phienId]);
    expect(phien.nguoiDungId).toBe(NGUOI_DUNG_ID[ten]);
  });

  test('phienId là chuỗi/âm → 400, không gọi ai-service', async () => {
    for (const phienId of ['1 OR 1=1', -1, 0]) {
      const res = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'Quy chế?', phienId });
      expect(res.status).toBe(400);
    }
    expect(goiAi).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
describe('QA Đề xuất 10 – Phiếu lương cacQuyetDinhKtkl theo vai trò', () => {
  let demMa = 0;
  async function chenQd(nhanVienId, soTien) {
    demMa += 1;
    await pool.execute(
      `INSERT INTO quyetdinhkhenthuongkyluat (soQuyetDinh, nhanVienId, loaiQuyetDinh, tieuDe, soTien, lyDo, ngayBanHanh, nguoiKyDuyetId)
       VALUES (?, ?, 'KHEN_THUONG', 'QA10', ?, 'QA10', '2019-03-15', 2)`,
      [`QA10QD${Date.now() % 100000}${demMa}`, nhanVienId, soTien],
    );
  }
  async function taoBang(trangThai) {
    const [b] = await pool.execute(
      "INSERT INTO bangtonghopluong (maBangLuong, thang, nam, trangThai, nguoiLapId, nguoiDuyetId) VALUES ('QA10-2019-03', 3, 2019, ?, 4, ?)",
      [trangThai, trangThai === 'DA_DUYET' ? 2 : null],
    );
    const phieu = {};
    for (const nv of [5, 8]) {
      const [p] = await pool.execute(
        `INSERT INTO phieuluongnhanvien (bangTongHopLuongId, nhanVienId, soNgayCongThucTe, luongCoBan, luongLamThemOT, thuongKPI,
           tongPhuCap, khauTruBaoHiem, khauTruThueTNCN) VALUES (?, ?, 20, 10000000, 0, 0, 0, 0, 0)`,
        [b.insertId, nv],
      );
      phieu[nv] = p.insertId;
    }
    return { bangId: b.insertId, phieu };
  }

  test('bảng DA_DUYET: nhanVien chỉ thấy QĐ của mình; phiếu người khác 404 với nhanVien và quanLy', async () => {
    await chenQd(5, 111000);
    await chenQd(8, 888000);
    const { phieu } = await taoBang('DA_DUYET');

    const cuaToi = await goi('get', '/phieuLuong/cuaToi?nam=2019', token.nhanvien);
    expect(cuaToi.status).toBe(200);
    expect(cuaToi.body.data.map((p) => p.id)).toEqual([phieu[5]]);
    expect(cuaToi.body.data[0].cacQuyetDinhKtkl.map((q) => q.soTien)).toEqual([111000]);
    expect(JSON.stringify(cuaToi.body)).not.toContain('888000');

    const chiTiet = await goi('get', `/phieuLuong/${phieu[5]}`, token.nhanvien);
    expect(chiTiet.body.data.cacQuyetDinhKtkl.map((q) => q.soTien)).toEqual([111000]);
    for (const q of chiTiet.body.data.cacQuyetDinhKtkl) expect(q).not.toHaveProperty('nhanVienId');

    for (const ten of ['nhanvien', 'quanly']) {
      const res = await goi('get', `/phieuLuong/${phieu[8]}`, token[ten]);
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ success: false, code: 404, message: expect.any(String), data: null });
    }
    expect((await goi('get', `/phieuLuong/${phieu[5]}`, token.quanly)).status).toBe(404);
  });

  test('bảng BAN_NHAP: nhanVien không thấy phiếu (cả danh sách lẫn chi tiết), HR thấy kèm QĐ', async () => {
    await chenQd(5, 222000);
    const { phieu } = await taoBang('BAN_NHAP');
    const cuaToi = await goi('get', '/phieuLuong/cuaToi?nam=2019', token.nhanvien);
    expect(cuaToi.body.data).toEqual([]);
    expect((await goi('get', `/phieuLuong/${phieu[5]}`, token.nhanvien)).status).toBe(404);
    const hr = await goi('get', `/phieuLuong/${phieu[5]}`, token.hr);
    expect(hr.status).toBe(200);
    expect(hr.body.data.cacQuyetDinhKtkl.map((q) => q.soTien)).toEqual([222000]);
  });

  test('chưa đăng nhập → 401', async () => {
    expect((await goi('get', '/phieuLuong/cuaToi')).status).toBe(401);
  });
});

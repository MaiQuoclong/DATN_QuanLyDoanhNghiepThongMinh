// QA bổ sung cho "giới hạn độ dài đơn nghỉ" (docs/thiet-ke/gioi-han-don-nghi.md), không trùng nghiPhepGioiHanNam.test.js.
// Phủ: luồng AI thật qua API (mock ai-service) cho 5 vai trò, loại do HR tự tạo, đổi cờ truVaoQuyPhepNam, nhân viên vào làm
// giữa năm, nửa ngày sáng + chiều cùng ngày, khoảng chỉ gồm ngày lễ, quyPhep/cuaToi (không hồ sơ, năm khác, không quỹ,
// không xem được người khác), từ chối rồi tạo lại, giamDoc/HR duyệt khi mức bị hạ, 5 request đồng thời.
// Năm quá khứ 2021/2025; 03/5/2021 là nghỉ bù. Mỗi test dọn theo ảnh chụp MAX(id).
const { randomUUID } = require('crypto');
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const aiClientService = require('../src/services/aiClientService');
const LoiUngDung = require('../src/utils/LoiUngDung');
const { gioiHanHoiDap, gioiHanXacNhan } = require('../src/routes/troLyAiRoutes');

const MAT_KHAU = 'MatKhau@123';
const LOAI_PHEP_NAM = 1;
const LOAI_KET_HON = 3;
let LOAI_NAM_3; // Loại không trừ quỹ giới hạn 3 ngày/năm (tạo tạm trong beforeAll để kiểm thử cơ chế cộng dồn năm)
const MA_LOAI_NAM_3 = 'NGHI_NAM_QA';
let maxLoaiTruocAll = 0;
const NGUOI_DUNG = { admin: 1, giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5 };
const BANG = ['dondexuatnghiphep', 'quyngayphep', 'nhatkyhethong', 'phientrochuyenai', 'loainghiphep', 'nhanvien', 'nguoidung'];

const token = {};
let anhChup;
let loaiGoc;
let demTen = 0;
let kho;

const dangNhap = (tenDangNhap, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};
const taoDon = (tk, loaiNghiPhepId, ngayBatDau, ngayKetThuc, them = {}) =>
  goi('post', '/donNghiPhep', tk).send({ loaiNghiPhepId, ngayBatDau, ngayKetThuc, lyDo: 'Kiểm thử QA giới hạn', ...them });
async function taoDonOk(...thamSo) {
  const res = await taoDon(...thamSo);
  expect(res.status).toBe(201);
  return res.body.data;
}
const layHanMuc = async (tk, nam, them = '') => goi('get', `/quyPhep/cuaToi?nam=${nam}${them}`, tk);

async function taoNhanVien(ngayVaoLam = '2020-01-06') {
  demTen += 1;
  const ten = `qagd${Date.now() % 100000}${demTen}`;
  const res = await goi('post', '/nhanVien', token.hr).send({
    hoVaTen: 'Trần Hạn Mức',
    gioiTinh: 'NAM',
    ngaySinh: '1965-05-20',
    ngayVaoLam,
    chucDanhPhongBanId: 5,
    tenDangNhap: ten,
    email: `${ten}@smarthrm.local`,
  });
  expect(res.status).toBe(201);
  const { nhanVien, taiKhoan } = res.body.data;
  const dn = await dangNhap(taiKhoan.tenDangNhap, taiKhoan.matKhauTam);
  const doi = await goi('post', '/xacThuc/doiMatKhau', dn.body.data.token).send({
    matKhauCu: taiKhoan.matKhauTam,
    matKhauMoi: 'HanMuc12345',
  });
  expect(doi.status).toBe(200);
  const dn2 = await dangNhap(taiKhoan.tenDangNhap, 'HanMuc12345');
  return { nhanVien, tk: dn2.body.data.token };
}

async function taoLoai(them) {
  const res = await goi('post', '/loaiNghiPhep', token.hr).send({
    maLoai: `QA_GH_${Date.now() % 100000}${(demTen += 1)}`,
    tenLoai: 'Loại QA hạn mức',
    ...them,
  });
  expect(res.status).toBe(201);
  return res.body.data;
}

// ---- Mock ai-service: kho bản nháp trong bộ nhớ, chuyển trạng thái nguyên tử ----
function aiGia(goiAi) {
  goiAi.mockImplementation(async (duongDan, { method = 'GET', body } = {}) => {
    if (duongDan === '/noiBo/troLy/xuLy' && method === 'POST') {
      const bn = {
        id: randomUUID(),
        phienId: body.phienId,
        dauPhien: body.dauPhien,
        nguoiDungId: body.nguoiDungId,
        trangThai: 'CHO_XAC_NHAN',
        ketQua: null,
        hetHan: Date.now() + 30 * 60 * 1000,
        ...kho.banNhapKeTiep,
      };
      kho.map.set(bn.id, bn);
      return {
        phienId: body.phienId,
        traLoi: 'ok',
        nguonTrichDan: [],
        cheDo: 'LLM',
        thoiGian: 'x',
        loaiPhanHoi: 'XEM_TRUOC_DON',
        banNhapId: bn.id,
        banNhap: { ...bn },
      };
    }
    const lay = (id, nd) => {
      const bn = kho.map.get(id);
      if (!bn || bn.nguoiDungId !== Number(nd)) throw new LoiUngDung(404, 'Không tìm thấy bản nháp đơn');
      return bn;
    };
    let m = duongDan.match(/^\/noiBo\/banNhap\/([^/?]+)\?nguoiDungId=(\d+)$/);
    if (m && method === 'GET') return { ...lay(decodeURIComponent(m[1]), m[2]) };
    m = duongDan.match(/^\/noiBo\/banNhap\/([^/?]+)\/chuyenTrangThai$/);
    if (m && method === 'POST') {
      const bn = lay(decodeURIComponent(m[1]), body.nguoiDungId);
      const daChuyen = bn.trangThai === body.tu;
      if (daChuyen) {
        bn.trangThai = body.sang;
        if (body.ketQua) bn.ketQua = body.ketQua;
      }
      return { daChuyen, banNhap: { ...bn } };
    }
    if (duongDan.startsWith('/noiBo/lichSu/')) return { tinNhan: [] };
    throw new Error(`Gọi ai-service ngoài dự kiến: ${method} ${duongDan}`);
  });
}

beforeAll(async () => {
  maxLoaiTruocAll = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM loainghiphep'))[0][0].m;
  const [ins] = await pool.execute(
    `INSERT INTO loainghiphep (maLoai, tenLoai, soNgayToiDa, coLuong, truVaoQuyPhepNam, trangThai)
     VALUES (?, 'Nghỉ hạn mức năm QA', 3, 1, 0, 'DANG_AP_DUNG')`,
    [MA_LOAI_NAM_3],
  );
  LOAI_NAM_3 = ins.insertId;
  for (const ten of Object.keys(NGUOI_DUNG)) {
    const res = await dangNhap(ten);
    expect(res.status).toBe(200);
    token[ten] = res.body.data.token;
  }
});

beforeEach(async () => {
  anhChup = {};
  for (const b of BANG) anhChup[b] = (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${b}`))[0][0].m;
  loaiGoc = (await pool.query('SELECT id, soNgayToiDa, trangThai FROM loainghiphep'))[0];
  kho = { map: new Map(), banNhapKeTiep: null };
  aiGia(jest.spyOn(aiClientService, 'goiAiService'));
  for (const id of Object.values(NGUOI_DUNG)) {
    await gioiHanHoiDap.resetKey(`nguoiDung:${id}`);
    await gioiHanXacNhan.resetKey(`nguoiDung:${id}`);
  }
});

afterEach(async () => {
  jest.restoreAllMocks();
  await pool.execute('DELETE FROM dondexuatnghiphep WHERE id > ?', [anhChup.dondexuatnghiphep]);
  await pool.execute('DELETE FROM quyngayphep WHERE id > ?', [anhChup.quyngayphep]);
  await pool.execute('DELETE FROM phientrochuyenai WHERE id > ?', [anhChup.phientrochuyenai]);
  await pool.execute('DELETE FROM loainghiphep WHERE id > ?', [anhChup.loainghiphep]);
  for (const l of loaiGoc) {
    await pool.execute('UPDATE loainghiphep SET soNgayToiDa = ?, trangThai = ? WHERE id = ?', [l.soNgayToiDa, l.trangThai, l.id]);
  }
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [anhChup.nhatkyhethong]);
  await pool.execute('DELETE FROM quyngayphep WHERE nhanVienId > ?', [anhChup.nhanvien]);
  await pool.execute('DELETE FROM nhanvien WHERE id > ?', [anhChup.nhanvien]);
  await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anhChup.nguoidung]);
  await pool.execute('DELETE FROM nguoidung WHERE id > ?', [anhChup.nguoidung]);
  for (const b of BANG) await pool.query(`ALTER TABLE ${b} AUTO_INCREMENT = 1`);
});

afterAll(async () => {
  await pool.execute('DELETE FROM loainghiphep WHERE id > ?', [maxLoaiTruocAll]);
  await pool.query('ALTER TABLE loainghiphep AUTO_INCREMENT = 1');
  await pool.end();
});

describe('AI tạo đơn qua API khi đã hết hạn mức năm (5 vai trò)', () => {
  test.each(Object.keys(NGUOI_DUNG))('%s: bản nháp loại hạn mức năm vượt mức -> 409, bản nháp LOI, không tạo đơn', async (ten) => {
    await taoDonOk(token[ten], LOAI_NAM_3, '2025-06-09', '2025-06-11');
    kho.banNhapKeTiep = {
      loai: 'NGHI_PHEP',
      thamSo: {
        maLoaiNghiPhep: MA_LOAI_NAM_3,
        ngayBatDau: '2025-06-16',
        ngayKetThuc: '2025-06-16',
        nuaNgay: false,
        lyDo: 'Nghỉ việc riêng',
      },
    };
    const hoi = await goi('post', '/troLyAi/hoiDap', token[ten]).send({ cauHoi: 'xin nghỉ ngày 16/6/2025' });
    expect(hoi.status).toBe(200);
    const banNhapId = hoi.body.data.banNhap.id;
    const [[truoc]] = await pool.execute('SELECT COUNT(*) AS n FROM dondexuatnghiphep WHERE id > ?', [anhChup.dondexuatnghiphep]);

    const res = await goi('post', `/troLyAi/banNhap/${banNhapId}/xacNhan`, token[ten]);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      success: false,
      code: 409,
      message: 'Loại "Nghỉ hạn mức năm QA" chỉ được nghỉ tối đa 3 ngày mỗi năm; năm 2025 bạn còn 0 ngày (đã duyệt 0, đang chờ duyệt 3)',
      data: null,
    });
    expect(kho.map.get(banNhapId).trangThai).toBe('LOI');
    expect(kho.map.get(banNhapId).ketQua).toEqual({ loi: res.body.message });
    const [[sau]] = await pool.execute('SELECT COUNT(*) AS n FROM dondexuatnghiphep WHERE id > ?', [anhChup.dondexuatnghiphep]);
    expect(sau.n).toBe(truoc.n);
    const [nk] = await pool.execute("SELECT id FROM nhatkyhethong WHERE id > ? AND hanhDong = 'AI_TAO_DON'", [anhChup.nhatkyhethong]);
    expect(nk).toHaveLength(0);
  });

  test('AI còn đủ hạn mức (nửa ngày cuối) -> tạo được đơn AI_CHAT, bản nháp DA_TAO', async () => {
    const { tk } = await taoNhanVien();
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-02');
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-03', '2021-03-03', { nuaNgay: true });
    kho.banNhapKeTiep = {
      loai: 'NGHI_PHEP',
      thamSo: { maLoaiNghiPhep: MA_LOAI_NAM_3, ngayBatDau: '2021-03-04', ngayKetThuc: '2021-03-04', nuaNgay: true, lyDo: 'Nghỉ nửa ngày' },
    };
    const hoi = await goi('post', '/troLyAi/hoiDap', tk).send({ cauHoi: 'xin nghỉ nửa ngày' });
    const id = hoi.body.data.banNhap.id;
    const res = await goi('post', `/troLyAi/banNhap/${id}/xacNhan`, tk);
    expect(res.status).toBe(201);
    expect(kho.map.get(id).trangThai).toBe('DA_TAO');
    const [[d]] = await pool.execute('SELECT phuongThucTao, soNgayNghi, trangThai FROM dondexuatnghiphep WHERE id = ?', [
      kho.map.get(id).ketQua.id,
    ]);
    expect(d).toMatchObject({ phuongThucTao: 'AI_CHAT', trangThai: 'CHO_DUYET' });
    expect(Number(d.soNgayNghi)).toBe(0.5);
  });
});

describe('Loại nghỉ do HR tự tạo', () => {
  test('không trừ quỹ, soNgayToiDa 2: chặn mỗi đơn (400) và theo năm (409), có trong hanMucTheoLoai', async () => {
    const loai = await taoLoai({ soNgayToiDa: 2, truVaoQuyPhepNam: false, coLuong: true });
    const { tk } = await taoNhanVien();
    expect((await taoDon(tk, loai.id, '2021-03-01', '2021-03-03')).status).toBe(400);
    await taoDonOk(tk, loai.id, '2021-03-01', '2021-03-02');
    const res = await taoDon(tk, loai.id, '2021-06-07', '2021-06-07', { nuaNgay: true });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      'Loại "Loại QA hạn mức" chỉ được nghỉ tối đa 2 ngày mỗi năm; năm 2021 bạn còn 0 ngày (đã duyệt 0, đang chờ duyệt 2)',
    );
    // Năm khác vẫn được
    await taoDonOk(tk, loai.id, '2022-03-01', '2022-03-02');
    const hm = (await layHanMuc(tk, 2021)).body.data.hanMucTheoLoai.find((h) => h.loaiNghiPhepId === loai.id);
    expect(hm).toMatchObject({ mucNam: 2, soNgayChoDuyet: 2, soNgayConLai: 0, thamNienNam: null });
  });

  test('trừ quỹ, soNgayToiDa 2: chỉ chặn mỗi đơn + quỹ phép, không có trong hanMucTheoLoai', async () => {
    const loai = await taoLoai({ soNgayToiDa: 2, truVaoQuyPhepNam: true });
    const { nhanVien, tk } = await taoNhanVien();
    // Chưa có quỹ -> 409 chưa cấp quỹ
    expect((await taoDon(tk, loai.id, '2021-03-01', '2021-03-01')).status).toBe(409);
    await pool.execute('INSERT INTO quyngayphep (nhanVienId, namHieuLuc, tongSoNgayPhep, soNgayDaNghi) VALUES (?, 2021, 5, 0)', [
      nhanVien.id,
    ]);
    expect((await taoDon(tk, loai.id, '2021-03-01', '2021-03-03')).status).toBe(400);
    // Nhiều đơn 2 ngày vẫn được tới khi hết quỹ 5 (không có mức năm riêng 2 ngày)
    await taoDonOk(tk, loai.id, '2021-03-01', '2021-03-02');
    await taoDonOk(tk, loai.id, '2021-03-08', '2021-03-09');
    const res = await taoDon(tk, loai.id, '2021-03-15', '2021-03-16');
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('Quỹ phép năm 2021 chỉ còn 1 ngày');
    // Phép năm dùng chung quỹ: còn 1 ngày
    expect((await taoDon(tk, LOAI_PHEP_NAM, '2021-03-15', '2021-03-16')).status).toBe(409);
    await taoDonOk(tk, LOAI_PHEP_NAM, '2021-03-15', '2021-03-15');
    const ds = (await layHanMuc(tk, 2021)).body.data.hanMucTheoLoai.map((h) => h.loaiNghiPhepId);
    expect(ds).not.toContain(loai.id);
  });

  test('HR đổi cờ truVaoQuyPhepNam khi chưa có đơn thì hạn mức đổi theo; đã có đơn thì 409', async () => {
    const loai = await taoLoai({ soNgayToiDa: 2, truVaoQuyPhepNam: true });
    const { tk } = await taoNhanVien();
    let hm = (await layHanMuc(tk, 2021)).body.data.hanMucTheoLoai.map((h) => h.loaiNghiPhepId);
    expect(hm).not.toContain(loai.id);
    const sua = await goi('patch', `/loaiNghiPhep/${loai.id}`, token.hr).send({ truVaoQuyPhepNam: false });
    expect(sua.status).toBe(200);
    hm = (await layHanMuc(tk, 2021)).body.data.hanMucTheoLoai.map((h) => h.loaiNghiPhepId);
    expect(hm).toContain(loai.id);
    // Không còn trừ quỹ: tạo được dù chưa có quỹ, nhưng bị chặn theo năm
    await taoDonOk(tk, loai.id, '2021-03-01', '2021-03-02');
    expect((await taoDon(tk, loai.id, '2021-03-08', '2021-03-08')).status).toBe(409);
    const doiLai = await goi('patch', `/loaiNghiPhep/${loai.id}`, token.hr).send({ truVaoQuyPhepNam: true });
    expect(doiLai.status).toBe(409);
    // HR bỏ giới hạn (NULL) -> không còn chặn năm
    const boGioiHan = await goi('patch', `/loaiNghiPhep/${loai.id}`, token.hr).send({ soNgayToiDa: null });
    expect(boGioiHan.status).toBe(200);
    await taoDonOk(tk, loai.id, '2021-03-08', '2021-03-12');
  });

  test('nhanVien / quanLy không được tạo hoặc sửa loại (403)', async () => {
    for (const ten of ['nhanvien', 'quanly', 'giamdoc', 'admin']) {
      const them = await goi('post', '/loaiNghiPhep', token[ten]).send({ maLoai: 'QA_X', tenLoai: 'Thử', soNgayToiDa: 1 });
      expect(them.status).toBe(403);
      const sua = await goi('patch', `/loaiNghiPhep/${LOAI_KET_HON}`, token[ten]).send({ soNgayToiDa: 9 });
      expect(sua.status).toBe(403);
    }
  });
});

describe('Thâm niên qua API và nhân viên vào làm giữa năm', () => {
  test('vào làm 2006-01-02 -> mức 30 (14 năm); 2006-01-01 -> mức 40 (15 năm) qua quyPhep/cuaToi 2021', async () => {
    const a = await taoNhanVien('2006-01-02');
    const b = await taoNhanVien('2006-01-01');
    const omA = (await layHanMuc(a.tk, 2021)).body.data.hanMucTheoLoai.find((h) => h.maLoai === 'OM_DAU');
    const omB = (await layHanMuc(b.tk, 2021)).body.data.hanMucTheoLoai.find((h) => h.maLoai === 'OM_DAU');
    expect(omA).toMatchObject({ mucNam: 30, thamNienNam: 14, soNgayConLai: 30 });
    expect(omB).toMatchObject({ mucNam: 40, thamNienNam: 15, soNgayConLai: 40 });
    // Năm 2022: 02/01/2006 -> 01/01/2022 đã tròn 15 năm (tính cả năm 2021) -> 40
    const omA2022 = (await layHanMuc(a.tk, 2022)).body.data.hanMucTheoLoai.find((h) => h.maLoai === 'OM_DAU');
    expect(omA2022).toMatchObject({ mucNam: 40, thamNienNam: 15 });
  });

  test('vào làm 15/06/2021: đơn ốm trước ngày vào làm -> 400; sau đó mức 30, thâm niên 0', async () => {
    const { tk } = await taoNhanVien('2021-06-15');
    expect((await taoDon(tk, 2, '2021-06-07', '2021-06-08')).status).toBe(400);
    await taoDonOk(tk, 2, '2021-06-21', '2021-06-25');
    const om = (await layHanMuc(tk, 2021)).body.data.hanMucTheoLoai.find((h) => h.maLoai === 'OM_DAU');
    expect(om).toMatchObject({ mucNam: 30, thamNienNam: 0, soNgayChoDuyet: 5, soNgayConLai: 25 });
  });
});

describe('Nửa ngày và ngày lễ', () => {
  test('sáng + chiều cùng một ngày cộng đủ 1 ngày vào hạn mức; đơn nửa ngày thứ ba cùng ngày -> 409', async () => {
    const { tk } = await taoNhanVien();
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-02');
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-03', '2021-03-03', { nuaNgay: true });
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-03', '2021-03-03', { nuaNgay: true });
    expect((await taoDon(tk, LOAI_NAM_3, '2021-03-03', '2021-03-03', { nuaNgay: true })).status).toBe(409);
    const hm = (await layHanMuc(tk, 2021)).body.data.hanMucTheoLoai.find((h) => h.maLoai === MA_LOAI_NAM_3);
    expect(hm).toMatchObject({ soNgayChoDuyet: 3, soNgayConLai: 0 });
  });

  test('nửa ngày sáng hết mức thì nửa ngày chiều cùng ngày bị 409 hạn mức năm', async () => {
    const { tk } = await taoNhanVien();
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-02');
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-04', '2021-03-04', { nuaNgay: true });
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-03', '2021-03-03', { nuaNgay: true });
    const res = await taoDon(tk, LOAI_NAM_3, '2021-03-03', '2021-03-03', { nuaNgay: true });
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('năm 2021 bạn còn 0 ngày');
  });

  test.each([
    ['nghỉ bù 03/5/2021', '2021-05-03', '2021-05-03'],
    ['Tết Dương lịch + cuối tuần 01-03/01/2021', '2021-01-01', '2021-01-03'],
    ['thứ 7, Chủ nhật', '2021-03-06', '2021-03-07'],
  ])('khoảng chỉ gồm %s -> 400, không trừ hạn mức', async (_, tu, den) => {
    const { tk } = await taoNhanVien();
    const res = await taoDon(tk, LOAI_KET_HON, tu, den);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Khoảng ngày chỉ gồm thứ 7, Chủ nhật hoặc ngày lễ nên không cần xin nghỉ');
  });

  test('đơn kết hôn vắt qua ngày nghỉ bù chỉ tính ngày làm việc: 30/4 - 05/5/2021 = 2 ngày', async () => {
    const { tk } = await taoNhanVien();
    // 30/4 lễ, 1-2/5 cuối tuần, 3/5 nghỉ bù -> 04, 05/5 = 2 ngày
    const don = await taoDonOk(tk, LOAI_KET_HON, '2021-04-30', '2021-05-05');
    expect(Number(don.soNgayNghi)).toBe(2);
    await taoDonOk(tk, LOAI_KET_HON, '2021-05-06', '2021-05-06');
  });
});

describe('GET /quyPhep/cuaToi', () => {
  test('chưa đăng nhập -> 401', async () => {
    expect((await goi('get', '/quyPhep/cuaToi?nam=2021')).status).toBe(401);
  });

  test('tài khoản chưa gắn hồ sơ nhân viên -> 403', async () => {
    const [[mau]] = await pool.query("SELECT matKhauMaHoa FROM nguoidung WHERE tenDangNhap = 'nhanvien'");
    const ten = `qagdKhs${Date.now() % 100000}`;
    const [kq] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
      ten,
      `${ten}@vd.local`,
      mau.matKhauMaHoa,
    ]);
    await pool.execute("INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = 'nhanVien'", [
      kq.insertId,
    ]);
    const dn = await dangNhap(ten);
    expect(dn.status).toBe(200);
    const res = await layHanMuc(dn.body.data.token, 2021);
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ success: false, code: 403, data: null });
  });

  test('không có quỹ: quy null, soNgayConLai null nhưng vẫn có hanMucTheoLoai; năm khác không lẫn số liệu', async () => {
    const { tk } = await taoNhanVien();
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-02');
    const r2021 = await layHanMuc(tk, 2021);
    expect(r2021.status).toBe(200);
    expect(r2021.body).toMatchObject({ success: true, code: 200 });
    expect(r2021.body.data).toMatchObject({ nam: 2021, quy: null, soNgayConLai: null });
    expect(r2021.body.data.hanMucTheoLoai.find((h) => h.maLoai === MA_LOAI_NAM_3).soNgayChoDuyet).toBe(2);
    const r2022 = await layHanMuc(tk, 2022);
    expect(r2022.body.data.hanMucTheoLoai.find((h) => h.maLoai === MA_LOAI_NAM_3)).toMatchObject({
      soNgayChoDuyet: 0,
      soNgayDaDuyet: 0,
      soNgayConLai: 3,
    });
  });

  test('nhanVien truyền nhanVienId của người khác vẫn chỉ nhận dữ liệu của mình', async () => {
    const khac = await taoNhanVien();
    await taoDonOk(khac.tk, LOAI_NAM_3, '2025-06-09', '2025-06-11');
    const res = await layHanMuc(token.nhanvien, 2025, `&nhanVienId=${khac.nhanVien.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.hanMucTheoLoai.find((h) => h.maLoai === MA_LOAI_NAM_3)).toMatchObject({ soNgayChoDuyet: 0, soNgayConLai: 3 });
  });
});

describe('Từ chối, duyệt và đồng thời', () => {
  test('đơn bị quản lý từ chối thì trả lại hạn mức, tạo lại được', async () => {
    const { tk } = await taoNhanVien();
    const don = await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-03');
    expect((await taoDon(tk, LOAI_NAM_3, '2021-03-08', '2021-03-08')).status).toBe(409);
    const tc = await goi('post', `/donNghiPhep/${don.id}/tuChoi`, token.quanly).send({ lyDoTuChoi: 'Thiếu giấy tờ' });
    expect(tc.status).toBe(200);
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-08', '2021-03-10');
  });

  test('giamDoc duyệt đơn của quản lý đã giữ chỗ dù HR vừa hạ mức; HR không có quyền duyệt (403)', async () => {
    const don = await taoDonOk(token.quanly, LOAI_NAM_3, '2025-06-09', '2025-06-11');
    await pool.execute('UPDATE loainghiphep SET soNgayToiDa = 1 WHERE id = ?', [LOAI_NAM_3]);
    expect((await goi('post', `/donNghiPhep/${don.id}/duyet`, token.hr)).status).toBe(403);
    const res = await goi('post', `/donNghiPhep/${don.id}/duyet`, token.giamdoc);
    expect(res.status).toBe(200);
    expect(res.body.data.trangThai).toBe('DA_DUYET');
    const hm = (await layHanMuc(token.quanly, 2025)).body.data.hanMucTheoLoai.find((h) => h.maLoai === MA_LOAI_NAM_3);
    expect(hm).toMatchObject({ mucNam: 1, soNgayDaDuyet: 3, soNgayConLai: 0 });
  });

  test('5 đơn 1 ngày gửi đồng thời với mức 3: đúng 3 đơn 201, còn lại 409, tổng không vượt', async () => {
    const { tk } = await taoNhanVien();
    const ngay = ['2021-03-01', '2021-03-02', '2021-03-03', '2021-03-04', '2021-03-05'];
    const kq = await Promise.all(ngay.map((n) => taoDon(tk, LOAI_NAM_3, n, n)));
    const ma = kq.map((r) => r.status).sort();
    expect(ma).toEqual([201, 201, 201, 409, 409]);
    const [[d]] = await pool.execute(
      "SELECT COALESCE(SUM(soNgayNghi), 0) AS tong FROM dondexuatnghiphep WHERE id > ? AND loaiNghiPhepId = ? AND trangThai = 'CHO_DUYET'",
      [anhChup.dondexuatnghiphep, LOAI_NAM_3],
    );
    expect(Number(d.tong)).toBe(3);
  });
});

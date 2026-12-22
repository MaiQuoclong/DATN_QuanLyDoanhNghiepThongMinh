// Kịch bản kiểm thử module Hợp đồng lao động (docs/kich-ban-kiem-thu/HD.md), loại B, C.
// Tài khoản seed (mật khẩu MatKhau@123): NV0001 admin, NV0002 giamdoc, NV0003 quanly (trưởng PKT, phòng con PKT-PT),
// NV0004 hr, NV0005 nhanvien (PKT-PT, HĐ 6), NV0006 nhanvien2, NV0007 hr2. Nhân viên và hợp đồng cần thao tác do test tự tạo.
// afterEach xóa mọi dòng mới theo MAX(id), trả lại hợp đồng seed và đặt lại AUTO_INCREMENT. Ngày tính theo hôm nay.
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const hopDongRepository = require('../../src/repositories/hopDongRepository');
const { THAM_SO_HOP_DONG } = require('../../src/config/thamSoNghiepVu');
const { ngayHomNay, ngayHomNayCong, congThang } = require('../../src/utils/ngayThang');
const { layNgayLamViec } = require('../../src/utils/tinhNgayNghi');

jest.setTimeout(60000);

const MAT_KHAU = 'MatKhau@123';
const VT_LTV = 5; // vị trí Lập trình viên - PKT-PT
const NV = { admin: 1, giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5, nhanvien2: 6, hr2: 7 };
const VAI = ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien'];
const XD = 'XAC_DINH_THOI_HAN';
const KXD = 'KHONG_XAC_DINH_THOI_HAN';
const TV = 'THU_VIEC';
const LY_DO = 'Kịch bản HD';
const SO_LAN_LAP = 3;
const HAN_CHO_SONG_SONG = 30000;
const HN = ngayHomNay();
const ngay = ngayHomNayCong;

const BANG_XOA = ['lichsuhopdong', 'hopdonglaodong', 'phieuluongnhanvien', 'bangtonghopluong', 'banghichamcong', 'quyngayphep'];
const BANG_NGUOI = ['nhanvien', 'nguoidung'];
const token = {};
const maxId = {};
let anhHopDong;
let mocDauFile;
let mocNhatKy;
let hashMatKhau;
let dem = 0;

// ----- Gọi API -----
async function layToken(ten) {
  const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
  if (res.status !== 200) throw new Error(`Đăng nhập ${ten} lỗi ${res.status}: ${res.body.message}`);
  return res.body.data.token;
}
const goi = (pt, duongDan, tk) => {
  const r = request(app)[pt](`/api/v1${duongDan}`);
  return r.set('Authorization', `Bearer ${tk}`);
};
const lay = (duongDan, tk = token.hr) => goi('get', duongDan, tk);
const lap = (body, tk = token.hr) => goi('post', '/hopDong', tk).send(body);
const thaoTac = (id, ten, body, tk = token.hr) => goi('post', `/hopDong/${id}/${ten}`, tk).send(body);
const chamDut = (id, ngayChamDut, tk) => thaoTac(id, 'chamDut', { ngayChamDut, lyDo: LY_DO }, tk);
const giaHan = (id, ngayKetThucMoi, tk) => thaoTac(id, 'giaHan', { ngayKetThucMoi, lyDo: LY_DO }, tk);
const dieuChinh = (id, body, tk) => thaoTac(id, 'dieuChinh', { lyDo: LY_DO, ...body }, tk);
const doiTrangThai = (id, trangThaiLamViec) =>
  goi('post', `/nhanVien/${id}/doiTrangThai`, token.hr).send({ trangThaiLamViec, lyDo: LY_DO });
const bodyHd = (nhanVienId, ghiDe = {}) => ({
  nhanVienId,
  loaiHopDong: KXD,
  ngayBatDau: HN,
  luongCoBan: 15000000,
  mucPhuCap: 500000,
  ...ghiDe,
});
async function lapOk(nhanVienId, ghiDe, tk) {
  const res = await lap(bodyHd(nhanVienId, ghiDe), tk);
  if (res.status !== 201) throw new Error(`Lập HĐ lỗi ${res.status}: ${res.body.message}`);
  return res.body.data;
}
function choToiDa(viec) {
  let hen;
  const hetGio = new Promise((_, tuChoi) => {
    hen = setTimeout(() => tuChoi(new Error('Quá hạn chưa có đủ phản hồi (backend treo?)')), HAN_CHO_SONG_SONG);
  });
  return Promise.race([viec, hetGio]).finally(() => clearTimeout(hen));
}

// ----- Dữ liệu tạm -----
const maMoi = (tienTo) => {
  dem += 1;
  return `${tienTo}${Date.now() % 1000000}${dem}`;
};
const chen = async (bang, dong) => (await pool.query(`INSERT INTO ${bang} SET ?`, [dong]))[0].insertId;
async function taoTaiKhoan(vaiTro = ['nhanVien']) {
  const ten = maMoi('kbhd');
  const id = await chen('nguoidung', { tenDangNhap: ten, email: `${ten}@qa.local`, matKhauMaHoa: hashMatKhau });
  await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro IN (?)', [id, vaiTro]);
  return { id, ten };
}
async function taoNhanVien({ vaiTro, ...ghiDe } = {}) {
  const tk = await taoTaiKhoan(vaiTro);
  const ma = maMoi('KBH');
  const id = await chen('nhanvien', {
    maNhanVien: ma,
    nguoiDungId: tk.id,
    hoVaTen: 'Nhân viên kịch bản',
    gioiTinh: 'NAM',
    ngaySinh: '1990-01-01',
    chucDanhPhongBanId: VT_LTV,
    ngayVaoLam: '2019-01-02',
    trangThaiLamViec: 'CHINH_THUC',
    ...ghiDe,
  });
  return { id, ma, ten: tk.ten };
}
// Chèn thẳng (trạng thái quá khứ không tạo được qua API)
const chenHd = (nhanVienId, ghiDe = {}) =>
  chen('hopdonglaodong', {
    maHopDong: maMoi('KBHD'),
    nhanVienId,
    loaiHopDong: KXD,
    ngayBatDau: '2024-01-02',
    ngayKetThuc: null,
    luongCoBan: 10000000,
    ...ghiDe,
  });
const chenLichSu = (hd, ghiDe = {}) =>
  chen('lichsuhopdong', {
    hopDongLaoDongId: hd,
    hanhDong: 'CHAM_DUT',
    loaiHopDongMoi: KXD,
    luongCoBanMoi: 1,
    mucPhuCapMoi: 0,
    ngayBatDauMoi: '2024-01-02',
    trangThaiMoi: 'DA_CHAM_DUT',
    nguoiThucHienId: NV.hr,
    ...ghiDe,
  });

// ----- Đọc CSDL -----
const layDong = async (bang, id) => (await pool.query(`SELECT * FROM ${bang} WHERE id = ?`, [id]))[0][0];
const layHd = (id) => layDong('hopdonglaodong', id);
const layLichSu = async (id) => (await pool.query('SELECT * FROM lichsuhopdong WHERE hopDongLaoDongId = ? ORDER BY id', [id]))[0];
const layTrangThaiNv = async (id) => (await layDong('nhanvien', id)).trangThaiLamViec;
const layMax = async (bang) => (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
const demDong = async (bang, dieuKien = '1 = 1', thamSo = []) =>
  Number((await pool.query(`SELECT COUNT(*) AS n FROM ${bang} WHERE ${dieuKien}`, thamSo))[0][0].n);
const layNhatKy = async (hanhDong) =>
  (await pool.query('SELECT * FROM nhatkyhethong WHERE id > ? AND hanhDong = ? ORDER BY id', [mocNhatKy, hanhDong]))[0];
const demTatCa = async () => [await demDong('hopdonglaodong'), await demDong('lichsuhopdong'), await layMax('nhatkyhethong')];
const soChuaCoHd = async () => (await lay('/hopDong/sapHetHan')).body.data.soNhanVienChuaCoHopDong;
const idSapHetHan = async () => (await lay('/hopDong/sapHetHan')).body.data.items.map((x) => x.id);
const soViecChuong = async (loai, tk = token.hr) => (await lay('/viecCanChuY', tk)).body.data.theoLoai[loai];
const datLaiTuTang = (bang) => pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);

beforeAll(async () => {
  hashMatKhau = await bcrypt.hash(MAT_KHAU, 10);
  mocDauFile = await layMax('nhatkyhethong');
  for (const bang of [...BANG_XOA, ...BANG_NGUOI]) maxId[bang] = await layMax(bang);
  anhHopDong = (await pool.query('SELECT * FROM hopdonglaodong'))[0];
  for (const ten of [...VAI, 'hr2']) token[ten] = await layToken(ten);
});
beforeEach(async () => {
  mocNhatKy = await layMax('nhatkyhethong');
});
afterEach(async () => {
  jest.restoreAllMocks();
  await pool.query('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
  await datLaiTuTang('nhatkyhethong');
  const [nay] = await pool.query('SELECT * FROM hopdonglaodong WHERE id <= ?', [maxId.hopdonglaodong]);
  const theoId = new Map(nay.map((d) => [d.id, JSON.stringify(d)]));
  for (const d of anhHopDong) {
    if (theoId.get(d.id) !== JSON.stringify(d)) await pool.query('UPDATE hopdonglaodong SET ? WHERE id = ?', [d, d.id]);
  }
  for (const bang of [...BANG_XOA, ...BANG_NGUOI]) {
    const [kq] = await pool.query(`DELETE FROM ${bang} WHERE id > ?`, [maxId[bang]]);
    if (kq.affectedRows) await datLaiTuTang(bang);
  }
});
afterAll(async () => {
  await pool.query('DELETE FROM nhatkyhethong WHERE id > ?', [mocDauFile]);
  for (const bang of ['nhatkyhethong', ...BANG_XOA, ...BANG_NGUOI]) await datLaiTuTang(bang);
  await pool.end();
});

// =========================================================================== B
describe('HD-B: phạm vi dữ liệu', () => {
  test.each(['hr', 'giamdoc'])('[HD-B-01] %s xem danh sách toàn công ty, không có cột nhạy cảm', async (vai) => {
    const res = await lay('/hopDong?kichThuoc=100', token[vai]);
    expect(res.status).toBe(200);
    expect(res.body.data.phanTrang.tongSo).toBe(await demDong('hopdonglaodong'));
    for (const cot of ['matKhauMaHoa', 'soTaiKhoanNganHang', 'tenNganHang']) expect(JSON.stringify(res.body)).not.toContain(cot);
  });

  test.each(['quanly', 'admin', 'nhanvien'])('[HD-B-02] %s không xem được danh sách, cảnh báo hết hạn', async (vai) => {
    for (const dd of ['/hopDong', '/hopDong/sapHetHan']) {
      const res = await lay(dd, token[vai]);
      expect([res.status, res.body.maLoi]).toEqual([403, 'SAI_VAI_TRO']);
    }
  });

  test('[HD-B-03] quanly xem HĐ của nhân viên trong phòng mình → 404 giống id không tồn tại', async () => {
    const cuaNhanVien = await lay('/hopDong/6', token.quanly);
    const khongCo = await lay('/hopDong/99999', token.quanly);
    expect([cuaNhanVien.status, khongCo.status]).toEqual([404, 404]);
    expect(cuaNhanVien.body).toEqual(khongCo.body);
  });

  test.each([
    ['nhanvien', 6],
    ['admin', 5],
  ])('[HD-B-04] %s xem chi tiết HĐ của mình kèm lịch sử, của người khác 404', async (vai, id) => {
    const res = await lay(`/hopDong/${id}`, token[vai]);
    expect(res.status).toBe(200);
    expect(res.body.data.lichSu.length).toBeGreaterThan(0);
    expect((await lay('/hopDong/1', token[vai])).status).toBe(404);
  });

  test.each(VAI)('[HD-B-05] %s xem /cuaToi → chỉ HĐ của mình, mới nhất trước', async (vai) => {
    const res = await lay('/hopDong/cuaToi', token[vai]);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(await demDong('hopdonglaodong', 'nhanVienId = ?', [NV[vai]]));
    expect(res.body.data.every((x) => x.nhanVienId === NV[vai])).toBe(true);
    const ds = res.body.data.map((x) => x.ngayBatDau);
    expect(ds).toEqual([...ds].sort().reverse());
  });

  test.each(['nhanvien', 'quanly', 'admin'])('[HD-B-06] %s truyền nhanVienId người khác vào lịch sử lương → chỉ của mình', async (vai) => {
    const res = await lay('/hopDong/lichSuLuong?nhanVienId=2', token[vai]);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual((await lay('/hopDong/lichSuLuong', token[vai])).body.data);
    expect(res.body.data.map((x) => x.maHopDong)).not.toContain('HD2018-0001');
  });

  test.each(['hr', 'giamdoc'])('[HD-B-07] %s xem lịch sử lương của NV khác và của mình', async (vai) => {
    const cua5 = (await lay('/hopDong/lichSuLuong?nhanVienId=5', token[vai])).body.data;
    expect(cua5.length).toBeGreaterThan(0);
    expect(cua5.every((x) => x.maHopDong === 'HD2024-0001')).toBe(true);
    const cuaMinh = (await lay('/hopDong/lichSuLuong', token[vai])).body.data;
    expect(cuaMinh.map((x) => x.maHopDong)).not.toContain('HD2024-0001');
  });

  const CAC_THAO_TAC_GHI = (id, nhanVienId) => [
    ['post', '/hopDong', bodyHd(nhanVienId)],
    ['post', `/hopDong/${id}/giaHan`, { ngayKetThucMoi: ngay(60) }],
    ['post', `/hopDong/${id}/dieuChinh`, { luongCoBan: 9999999, lyDo: LY_DO }],
    ['post', `/hopDong/${id}/chamDut`, { ngayChamDut: HN, lyDo: LY_DO }],
  ];

  test.each(['giamdoc', 'quanly', 'admin', 'nhanvien'])('[HD-B-08] %s không ghi được hợp đồng', async (vai) => {
    const truoc = await demTatCa();
    for (const [pt, dd, body] of CAC_THAO_TAC_GHI(6, NV.nhanvien)) {
      const res = await goi(pt, dd, token[vai]).send(body);
      expect([res.status, res.body.maLoi]).toEqual([403, 'SAI_VAI_TRO']);
    }
    expect(await demTatCa()).toEqual(truoc);
  });

  test.each([
    ['hr', 4],
    ['hr2', 8],
  ])('[HD-B-09] %s không tự thao tác HĐ của mình', async (vai, id) => {
    const truoc = [await demTatCa(), await layHd(id)];
    for (const [pt, dd, body] of CAC_THAO_TAC_GHI(id, NV[vai])) {
      const res = await goi(pt, dd, token[vai]).send(body);
      expect(res.status).toBe(403);
      expect(res.body).not.toHaveProperty('maLoi');
    }
    expect([await demTatCa(), await layHd(id)]).toEqual(truoc);
  });

  test('[HD-B-10] HR chưa có hồ sơ nhân viên → xem được danh sách, không thao tác được', async () => {
    const tk = await layToken((await taoTaiKhoan(['HR'])).ten);
    expect((await lay('/hopDong', tk)).status).toBe(200);
    expect((await lay('/hopDong/cuaToi', tk)).status).toBe(404);
    for (const [pt, dd, body] of CAC_THAO_TAC_GHI(6, NV.nhanvien)) {
      const res = await goi(pt, dd, tk).send(body);
      expect(res.status).toBe(403);
      expect(res.body.message).toContain('chưa có hồ sơ');
    }
  });

  test('[HD-B-11] tài khoản kiêm quanLy + HR → xem toàn công ty, vẫn không tự sửa HĐ của mình', async () => {
    const nv = await taoNhanVien({ vaiTro: ['nhanVien', 'quanLy', 'HR'] });
    const hd = await chenHd(nv.id);
    const tk = await layToken(nv.ten);
    expect((await lay('/hopDong/11', tk)).status).toBe(200);
    expect((await dieuChinh(hd, { luongCoBan: 20000000 }, tk)).status).toBe(403);
  });

  test('[HD-B-12] nhật ký điều chỉnh lương: không có số tiền; admin không thấy chi tiết', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id);
    expect((await dieuChinh(hd.id, { luongCoBan: 23456789 })).status).toBe(200);
    const xem = async (tk) => (await lay('/nhatKyHeThong?hanhDong=DIEU_CHINH_HOP_DONG', tk)).body.data.items[0];
    const cuaGiamDoc = await xem(token.giamdoc);
    expect(cuaGiamDoc.chiTiet).toContain('luongCoBan: đã thay đổi');
    expect(cuaGiamDoc.chiTiet).not.toContain('23456789');
    expect((await xem(token.admin)).chiTiet ?? '').not.toContain('luongCoBan');
  });

  test('[HD-B-13] trường lạ bị bỏ qua khi lập và điều chỉnh', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id, { maHopDong: 'HD0000-0001', trangThai: 'DA_CHAM_DUT', id: 1 });
    expect(hd).toMatchObject({ trangThai: 'HIEU_LUC', nhanVienId: nv.id });
    expect(hd.maHopDong).toMatch(new RegExp(`^HD${HN.slice(0, 4)}-\\d{4}$`));
    const res = await dieuChinh(hd.id, { luongCoBan: 16000000, loaiHopDong: XD, ngayBatDau: '2020-01-01', nhanVienId: 2 });
    expect(res.status).toBe(200);
    expect(await layHd(hd.id)).toMatchObject({ loaiHopDong: KXD, ngayBatDau: HN, nhanVienId: nv.id });
  });
});

// =========================================================================== C: lập
describe('HD-C: lập hợp đồng', () => {
  test.each([
    [TV, ngay(59), 'THU_VIEC'],
    [XD, ngay(364), 'CHINH_THUC'],
    [KXD, null, 'CHINH_THUC'],
  ])('[HD-C-01] lập %s → mã theo năm, lịch sử, nhật ký có IP', async (loaiHopDong, ngayKetThuc, trangThaiLamViec) => {
    const nv = await taoNhanVien({ trangThaiLamViec });
    const hd = await lapOk(nv.id, { loaiHopDong, ngayKetThuc });
    expect(hd.maHopDong).toMatch(new RegExp(`^HD${HN.slice(0, 4)}-\\d{4}$`));
    expect(await layLichSu(hd.id)).toMatchObject([{ hanhDong: 'TAO_MOI', trangThaiMoi: 'HIEU_LUC', nguoiThucHienId: NV.hr }]);
    const [nk] = await layNhatKy('THEM_HOP_DONG');
    expect(nk.chiTiet).toContain(hd.maHopDong);
    expect(nk.diaChiIP).toBeTruthy();
  });

  test.each([
    ['thử việc 180 ngày', TV, HN, ngay(179), 201],
    ['thử việc 181 ngày', TV, HN, ngay(180), 400],
    ['XĐTH đúng 36 tháng', XD, '2025-01-01', '2027-12-31', 201],
    ['XĐTH thêm 1 ngày', XD, '2025-01-01', '2028-01-01', 400],
    ['bắt đầu hôm nay+180', KXD, ngay(180), null, 201],
    ['bắt đầu hôm nay+181', KXD, ngay(181), null, 400],
  ])('[HD-C-02] %s', async (_ten, loaiHopDong, ngayBatDau, ngayKetThuc, ma) => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    expect((await lap(bodyHd(nv.id, { loaiHopDong, ngayBatDau, ngayKetThuc }))).status).toBe(ma);
  });

  test.each([
    ['2027-02-28', 201],
    ['2027-03-01', 400],
  ])('[HD-C-03] XĐTH bắt đầu 29/02/2024 kết thúc %s → %i', async (ngayKetThuc, ma) => {
    const nv = await taoNhanVien();
    expect((await lap(bodyHd(nv.id, { loaiHopDong: XD, ngayBatDau: '2024-02-29', ngayKetThuc }))).status).toBe(ma);
  });

  test('[HD-C-04, HD-C-05] thời hạn, số tiền sai → 400, không ghi DB', async () => {
    const nv = await taoNhanVien();
    const truoc = await demTatCa();
    for (const sai of [
      { loaiHopDong: XD },
      { loaiHopDong: TV },
      { ngayKetThuc: ngay(100) },
      { loaiHopDong: XD, ngayKetThuc: HN },
      { ngayBatDau: '2026-02-30' },
      { luongCoBan: 0 },
      { luongCoBan: -1 },
      { luongCoBan: '1.234' },
      { luongCoBan: true },
      { luongCoBan: [1] },
      { luongCoBan: '12345678901234' },
      { luongCoBan: ' ' },
    ]) {
      const res = await lap(bodyHd(nv.id, sai));
      expect([sai, res.status]).toEqual([sai, 400]);
    }
    expect(await demTatCa()).toEqual(truoc);
    expect(Number((await lapOk(nv.id, { mucPhuCap: null })).mucPhuCap)).toBe(0);
  });

  test('[HD-C-07] không body, body mảng, id sai', async () => {
    for (const dd of ['', '/6/giaHan', '/6/dieuChinh', '/6/chamDut']) {
      expect((await goi('post', `/hopDong${dd}`, token.hr)).status).toBe(400);
      expect((await goi('post', `/hopDong${dd}`, token.hr).send([])).status).toBe(400);
    }
    for (const [id, ma] of [
      ['abc', 400],
      ['0', 400],
      ['2147483648', 400],
      ['99999', 404],
    ]) {
      expect((await lay(`/hopDong/${id}`)).status).toBe(ma);
      expect((await giaHan(id, ngay(60))).status).toBe(ma);
      expect((await dieuChinh(id, { luongCoBan: 1 })).status).toBe(ma);
      expect((await chamDut(id, HN)).status).toBe(ma);
    }
  });

  test('[HD-C-08] lý do: NFD lưu NFC, giới hạn 500 ký tự, khoảng trắng, kiểu số', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id);
    const thu = (lyDo, luongCoBan) => thaoTac(hd.id, 'dieuChinh', { luongCoBan, lyDo });
    expect((await thu('Tăng lương định kỳ'.normalize('NFD'), 16000000)).status).toBe(200);
    expect((await layLichSu(hd.id)).at(-1).lyDoThayDoi).toBe('Tăng lương định kỳ'.normalize('NFC'));
    expect((await thu('a'.repeat(500), 17000000)).status).toBe(200);
    expect((await thu('a'.repeat(501), 18000000)).status).toBe(400);
    expect((await thu('   ', 18000000)).status).toBe(400);
    expect((await thu(123, 18000000)).status).toBe(400);
    expect((await thaoTac(hd.id, 'chamDut', { ngayChamDut: HN, lyDo: '  ' })).status).toBe(400);
  });

  test('[HD-C-09] đường dẫn file: chặn giao thức lạ, nhận https và đường dẫn tương đối', async () => {
    const nv = await taoNhanVien();
    for (const sai of ['javascript:alert(1)', 'data:text/html,x', '//evil.vn/a', '/a/../b', `https://a.vn/${'a'.repeat(244)}`]) {
      expect((await lap(bodyHd(nv.id, { duongDanFileHopDong: sai }))).status).toBe(400);
    }
    const hd = await lapOk(nv.id, { duongDanFileHopDong: 'https://a.vn/hd.pdf' });
    expect((await dieuChinh(hd.id, { duongDanFileHopDong: '/files/a.pdf' })).status).toBe(200);
  });

  test('[HD-C-10] trước ngày vào làm 400; NV không tồn tại 404; đã nghỉ việc 409', async () => {
    const nv = await taoNhanVien({ ngayVaoLam: HN });
    const nghi = await taoNhanVien({ trangThaiLamViec: 'DA_NGHI_VIEC' });
    expect((await lap(bodyHd(nv.id, { ngayBatDau: ngay(-1) }))).status).toBe(400);
    expect((await lap(bodyHd(99999))).status).toBe(404);
    expect((await lap(bodyHd(nghi.id))).status).toBe(409);
  });

  test('[HD-C-11, HD-C-12] chồng lấn: trùng ngày cuối 409, ngày kế tiếp 201; HĐ chấm dứt tương lai vẫn chặn', async () => {
    const nv = await taoNhanVien();
    const cu = await lapOk(nv.id, { loaiHopDong: XD, ngayBatDau: ngay(-30), ngayKetThuc: ngay(100) });
    const trung = await lap(bodyHd(nv.id, { ngayBatDau: ngay(100) }));
    expect(trung.status).toBe(409);
    expect(trung.body.message).toContain(cu.maHopDong);
    expect((await chamDut(cu.id, ngay(60))).status).toBe(200);
    expect((await lap(bodyHd(nv.id, { ngayBatDau: ngay(60) }))).status).toBe(409);
    expect((await lap(bodyHd(nv.id, { ngayBatDau: ngay(61) }))).status).toBe(201);
  });

  test('[HD-C-18] HĐ thử việc cho người đã chính thức 409; tạm nghỉ từ thử việc 201', async () => {
    const tv = (nv) => lap(bodyHd(nv.id, { loaiHopDong: TV, ngayKetThuc: ngay(59) }));
    expect((await tv(await taoNhanVien())).status).toBe(409);
    const chinhThuc = await taoNhanVien();
    await doiTrangThai(chinhThuc.id, 'TAM_NGHI');
    expect((await tv(chinhThuc)).status).toBe(409);
    const thuViec = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    await doiTrangThai(thuViec.id, 'TAM_NGHI');
    expect((await tv(thuViec)).status).toBe(201);
  });
});

describe('HD-C: chuyển chính thức khi ký', () => {
  test('[HD-C-19] HĐ chính thức từ hôm nay → CHINH_THUC, nhật ký đổi trạng thái', async () => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    await lapOk(nv.id, { chuyenChinhThuc: true });
    expect(await layTrangThaiNv(nv.id)).toBe('CHINH_THUC');
    expect(await layNhatKy('DOI_TRANG_THAI_LAM_VIEC')).toHaveLength(1);
  });

  test.each([
    ['bắt đầu ngày mai', { ngayBatDau: ngay(1) }],
    ['đã hết hạn', { loaiHopDong: XD, ngayBatDau: '2025-01-01', ngayKetThuc: '2025-06-30' }],
  ])('[HD-C-20] HĐ %s kèm chuyển chính thức → 400, giữ THU_VIEC', async (_ten, ghiDe) => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    const truoc = await demTatCa();
    expect((await lap(bodyHd(nv.id, { ...ghiDe, chuyenChinhThuc: true }))).status).toBe(400);
    expect(await demTatCa()).toEqual(truoc);
    expect(await layTrangThaiNv(nv.id)).toBe('THU_VIEC');
  });

  test.each(['true', 1])('[HD-C-21] chuyenChinhThuc = %p (sai kiểu) → 400', async (chuyenChinhThuc) => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    expect((await lap(bodyHd(nv.id, { chuyenChinhThuc }))).status).toBe(400);
  });

  test('[HD-C-22] NV tạm nghỉ ký HĐ chính thức → giữ TAM_NGHI', async () => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'TAM_NGHI' });
    await lapOk(nv.id, { chuyenChinhThuc: true });
    expect(await layTrangThaiNv(nv.id)).toBe('TAM_NGHI');
  });

  test('[HD-C-43] HĐ chính thức chưa bắt đầu → nhắc chuyển; đã bắt đầu mà còn THU_VIEC → chuông của HR đếm', async () => {
    const truoc = await soViecChuong('CHO_CHUYEN_CHINH_THUC');
    const a = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    const hd = await lapOk(a.id, { ngayBatDau: ngay(5) });
    expect(hd.canhBao).toContain('nhớ chuyển sang Chính thức');
    expect(await soViecChuong('CHO_CHUYEN_CHINH_THUC')).toBe(truoc);
    const b = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    await lapOk(b.id);
    expect(await soViecChuong('CHO_CHUYEN_CHINH_THUC')).toBe(truoc + 1);
    expect(await soViecChuong('CHO_CHUYEN_CHINH_THUC', token.giamdoc)).toBeUndefined();
    await doiTrangThai(b.id, 'CHINH_THUC');
    expect(await soViecChuong('CHO_CHUYEN_CHINH_THUC')).toBe(truoc);
  });
});

describe('HD-C: đối chiếu Bộ luật Lao động', () => {
  const qk = (nv, tu, den, ghiDe) => chenHd(nv.id, { loaiHopDong: XD, ngayBatDau: tu, ngayKetThuc: den, ...ghiDe });
  const xdMoi = (nv, ghiDe) => lap(bodyHd(nv.id, { loaiHopDong: XD, ngayKetThuc: ngay(364), ...ghiDe }));

  test('[HD-C-44] XĐTH lần 2 được, lần 3 → 409 nêu Điều 20; không xác định thời hạn vẫn được', async () => {
    const nv = await taoNhanVien();
    await qk(nv, '2020-01-01', '2020-12-31');
    const lan2 = await xdMoi(nv, { ngayBatDau: '2021-01-01', ngayKetThuc: '2021-12-31' });
    expect(lan2.status).toBe(201);
    const lan3 = await xdMoi(nv);
    expect(lan3.status).toBe(409);
    expect(lan3.body.message).toContain('Điều 20');
    expect((await lap(bodyHd(nv.id))).status).toBe(201);
  });

  test('[HD-C-45] gia hạn tính là một lần ký: mỗi HĐ gia hạn 1 lần, sau đó không ký XĐTH nữa', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id, { loaiHopDong: XD, ngayBatDau: ngay(-10), ngayKetThuc: ngay(30) });
    expect((await lay(`/hopDong/${hd.id}`)).body.data).toMatchObject({ duocGiaHan: true, conLuotKyXacDinh: true });
    const res = await giaHan(hd.id, ngay(60));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ duocGiaHan: false, conLuotKyXacDinh: false });
    expect((await giaHan(hd.id, ngay(90))).status).toBe(409);
    expect((await xdMoi(nv, { ngayBatDau: ngay(61) })).status).toBe(409);
  });

  test('[HD-C-46] HĐ XĐTH thứ 2 không gia hạn được', async () => {
    const nv = await taoNhanVien();
    await qk(nv, '2020-01-01', '2020-12-31');
    const hd = (await xdMoi(nv)).body.data;
    const res = await giaHan(hd.id, ngay(400));
    expect(res.status).toBe(409);
    expect(await layHd(hd.id)).toMatchObject({ ngayKetThuc: ngay(364) });
  });

  test('[HD-C-47] không tính HĐ hủy trước ngày bắt đầu; tái tuyển đếm lại từ đầu', async () => {
    const nv = await taoNhanVien();
    await qk(nv, '2020-01-01', '2020-12-31');
    const huy = await lapOk(nv.id, { loaiHopDong: XD, ngayBatDau: ngay(20), ngayKetThuc: ngay(200) });
    expect((await chamDut(huy.id, ngay(20))).status).toBe(200);
    const hd = await xdMoi(nv, { ngayBatDau: ngay(20) });
    expect(hd.status).toBe(201);
    expect((await xdMoi(nv, { ngayBatDau: ngay(365), ngayKetThuc: ngay(500) })).status).not.toBe(201);

    expect((await doiTrangThai(nv.id, 'DA_NGHI_VIEC')).status).toBe(200);
    expect((await doiTrangThai(nv.id, 'CHINH_THUC')).status).toBe(200);
    expect((await xdMoi(nv, { ngayBatDau: ngay(1), ngayKetThuc: ngay(300) })).status).toBe(201);
  });

  test('[HD-C-48] thử việc lần hai → vẫn lập được, cảnh báo nêu HĐ thử việc trước', async () => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    const lan1 = await lapOk(nv.id, { loaiHopDong: TV, ngayBatDau: '2025-01-02', ngayKetThuc: '2025-02-28' });
    expect(lan1.canhBao).toBeUndefined();
    const lan2 = await lapOk(nv.id, { loaiHopDong: TV, ngayKetThuc: ngay(59) });
    expect(lan2.canhBao).toContain(lan1.maHopDong);
    expect(lan2.canhBao).toContain('Điều 25');
  });

  test.each([
    [8500000, false],
    [8499999, true],
  ])('[HD-C-49] lương thử việc %i so với lương chính thức 10tr → cảnh báo: %p', async (luongCoBan, coCanhBao) => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    await chenHd(nv.id, { loaiHopDong: TV, ngayBatDau: ngay(-60), ngayKetThuc: ngay(-1), luongCoBan });
    const hd = await lapOk(nv.id, { luongCoBan: 10000000, chuyenChinhThuc: true });
    expect((hd.canhBao ?? '').includes('Điều 26')).toBe(coCanhBao);
  });

  test('[HD-C-50] lương dưới tối thiểu vùng → cảnh báo theo mức tại ngày áp dụng, không chặn', async () => {
    const mucLuc = (n) => THAM_SO_HOP_DONG.luongToiThieuThang.find(([hieuLuc]) => hieuLuc <= n)[1];
    const nv = await taoNhanVien();
    const muc = mucLuc(HN);
    const hd = await lapOk(nv.id, { luongCoBan: muc });
    expect(hd.canhBao).toBeUndefined();
    const giam = await dieuChinh(hd.id, { luongCoBan: muc - 1 });
    expect(giam.status).toBe(200);
    expect(giam.body.data.canhBao).toContain('lương tối thiểu Vùng II');
    // Chỉ đổi phụ cấp thì không nhắc lại
    expect((await dieuChinh(hd.id, { mucPhuCap: 1 })).body.data.canhBao).toBeUndefined();

    const tuongLai = await taoNhanVien();
    const batDau = ngay(170);
    const hdSau = await lapOk(tuongLai.id, { ngayBatDau: batDau, luongCoBan: mucLuc(batDau) - 1 });
    expect(hdSau.canhBao).toContain(mucLuc(batDau).toLocaleString('vi-VN'));

    const thuViec = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    const duMuc = await lapOk(thuViec.id, { loaiHopDong: TV, ngayKetThuc: ngay(20), luongCoBan: Math.round(muc * 0.85) });
    expect(duMuc.canhBao).toBeUndefined();
  });

  const lamViecThu = (n) => layNgayLamViec(ngay(1), ngay(30))[n - 1];
  test.each([
    ['KXĐ đủ 45 ngày', { loaiHopDong: KXD }, ngay(45), false],
    ['KXĐ thiếu 1 ngày', { loaiHopDong: KXD }, ngay(44), true],
    ['XĐTH 24 tháng đủ 30 ngày', { loaiHopDong: XD, ngayKetThuc: congThang(ngay(-10), 24) }, ngay(30), false],
    ['XĐTH 24 tháng thiếu 1 ngày', { loaiHopDong: XD, ngayKetThuc: congThang(ngay(-10), 24) }, ngay(29), true],
    ['XĐTH 6 tháng đủ 3 ngày làm việc', { loaiHopDong: XD, ngayKetThuc: congThang(ngay(-10), 6) }, lamViecThu(3), false],
    ['XĐTH 6 tháng thiếu ngày làm việc', { loaiHopDong: XD, ngayKetThuc: congThang(ngay(-10), 6) }, lamViecThu(2), true],
    ['đúng ngày hết hạn', { loaiHopDong: XD, ngayKetThuc: ngay(5) }, ngay(5), false],
    ['thử việc', { loaiHopDong: TV, ngayKetThuc: ngay(40) }, HN, false],
  ])('[HD-C-51] báo trước khi chấm dứt: %s', async (_ten, ghiDe, ngayChamDut, coCanhBao) => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    const hd = await lapOk(nv.id, { ngayBatDau: ngay(-10), ...ghiDe });
    const res = await chamDut(hd.id, ngayChamDut);
    expect(res.status).toBe(200);
    expect((res.body.data.canhBao ?? '').includes('báo trước')).toBe(coCanhBao);
  });
});

// =========================================================================== C: gia hạn, điều chỉnh, chấm dứt
describe('HD-C: gia hạn và điều chỉnh', () => {
  test('[HD-C-23] gia hạn hợp lệ ghi lịch sử; ngày không sau ngày cũ, vượt 36 tháng → 400', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id, { loaiHopDong: XD, ngayBatDau: '2025-01-01', ngayKetThuc: ngay(50) });
    expect((await giaHan(hd.id, ngay(50))).status).toBe(400);
    expect((await giaHan(hd.id, '2028-01-01')).status).toBe(400);
    expect((await giaHan(hd.id, '2027-12-31')).status).toBe(200);
    expect((await layLichSu(hd.id)).at(-1)).toMatchObject({
      hanhDong: 'GIA_HAN',
      ngayKetThucCu: ngay(50),
      ngayKetThucMoi: '2027-12-31',
    });
  });

  test('[HD-C-24] thử việc, KXĐ, hết hạn, đã chấm dứt, chồng HĐ kế tiếp → 409, DB không đổi', async () => {
    const tao = async (ghiDe) => chenHd((await taoNhanVien()).id, ghiDe);
    const ds = [
      await tao({ loaiHopDong: TV, ngayKetThuc: ngay(20) }),
      await tao({}),
      await tao({ loaiHopDong: XD, ngayKetThuc: ngay(-1) }),
      await tao({ loaiHopDong: XD, ngayKetThuc: ngay(20), trangThai: 'DA_CHAM_DUT' }),
    ];
    const nv = await taoNhanVien();
    ds.push(await chenHd(nv.id, { loaiHopDong: XD, ngayBatDau: ngay(-30), ngayKetThuc: ngay(20) }));
    await chenHd(nv.id, { ngayBatDau: ngay(25) });
    for (const id of ds) {
      const truoc = await layHd(id);
      expect((await giaHan(id, ngay(40))).status).toBe(409);
      expect(await layHd(id)).toEqual(truoc);
    }
  });

  test('[HD-C-25, HD-C-26] điều chỉnh ghi lịch sử cũ/mới; không đổi gì 400; HĐ hết hạn, đã chấm dứt 409', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id);
    expect((await dieuChinh(hd.id, { luongCoBan: 18000000, mucPhuCap: 0 })).status).toBe(200);
    expect((await layLichSu(hd.id)).at(-1)).toMatchObject({
      hanhDong: 'DIEU_CHINH',
      luongCoBanCu: '15000000.00',
      luongCoBanMoi: '18000000.00',
      mucPhuCapCu: '500000.00',
      mucPhuCapMoi: '0.00',
    });
    for (const body of [{ luongCoBan: '18000000.00', mucPhuCap: 0 }, {}]) {
      const res = await dieuChinh(hd.id, body);
      expect([res.status, res.body.maLoi]).toEqual([400, 'KHONG_CO_THAY_DOI']);
    }
    const hetHan = await chenHd((await taoNhanVien()).id, { loaiHopDong: XD, ngayKetThuc: ngay(-1) });
    expect((await dieuChinh(hetHan, { luongCoBan: 1 })).status).toBe(409);
    await chamDut(hd.id, HN);
    expect((await dieuChinh(hd.id, { luongCoBan: 1 })).status).toBe(409);
  });

  test.each(['luongCoBan', 'mucPhuCap'])('[HD-C-06] điều chỉnh %s = khoảng trắng → coi như không gửi, không về 0', async (cot) => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id);
    expect((await dieuChinh(hd.id, { [cot]: ' ' })).status).toBe(400);
    expect(await layHd(hd.id)).toMatchObject({ luongCoBan: '15000000.00', mucPhuCap: '500000.00' });
  });

  test('[HD-C-27] thay file hợp đồng bằng phụ lục → nhật ký còn đường dẫn cũ', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id, { duongDanFileHopDong: '/files/goc.pdf' });
    expect((await dieuChinh(hd.id, { duongDanFileHopDong: '/files/phuLuc.pdf' })).status).toBe(200);
    const [nk] = await layNhatKy('DIEU_CHINH_HOP_DONG');
    expect(nk.chiTiet).toContain('/files/goc.pdf -> /files/phuLuc.pdf');
  });

  test('[HD-C-28] hr2 chỉ gửi phụ cấp sau khi hr tăng lương → lương mới được giữ', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id);
    await dieuChinh(hd.id, { luongCoBan: 17000000 });
    expect((await dieuChinh(hd.id, { mucPhuCap: 700000 }, token.hr2)).status).toBe(200);
    expect(await layHd(hd.id)).toMatchObject({ luongCoBan: '17000000.00', mucPhuCap: '700000.00' });
  });
});

describe('HD-C: chấm dứt', () => {
  test.each([
    ['trước ngày bắt đầu', ngay(-31), 400],
    ['đúng ngày bắt đầu', ngay(-30), 200],
    ['hôm nay', HN, 200],
    ['đúng ngày kết thúc', ngay(100), 200],
    ['sau ngày kết thúc', ngay(101), 400],
  ])('[HD-C-29] XĐTH chấm dứt %s', async (_ten, ngayChamDut, ma) => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id, { loaiHopDong: XD, ngayBatDau: ngay(-30), ngayKetThuc: ngay(100) });
    expect((await chamDut(hd.id, ngayChamDut)).status).toBe(ma);
    if (ma === 200) expect(await layHd(hd.id)).toMatchObject({ trangThai: 'DA_CHAM_DUT', ngayKetThuc: ngayChamDut });
  });

  test('[HD-C-30, HD-C-31] KXĐ tối đa hôm nay+180; HĐ hết hạn, đã chấm dứt → 409', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id);
    expect((await chamDut(hd.id, ngay(181))).status).toBe(400);
    expect((await chamDut(hd.id, ngay(180))).status).toBe(200);
    const daXong = await chenHd((await taoNhanVien()).id, { ngayKetThuc: HN, trangThai: 'DA_CHAM_DUT' });
    const hetHan = await chenHd((await taoNhanVien()).id, { loaiHopDong: XD, ngayKetThuc: ngay(-1) });
    for (const id of [daXong, hetHan]) expect((await chamDut(id, HN)).status).toBe(409);
  });

  test('[HD-C-52] sửa ngày chấm dứt khi ngày cũ chưa tới: ghi lịch sử, giới hạn theo ngày kết thúc ban đầu', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id, { loaiHopDong: XD, ngayBatDau: ngay(-30), ngayKetThuc: ngay(100) });
    expect((await chamDut(hd.id, ngay(40))).body.data).toMatchObject({ duocSuaNgayChamDut: true, duocGiaHan: false });
    const y = await chamDut(hd.id, ngay(40));
    expect([y.status, y.body.maLoi]).toEqual([400, 'KHONG_CO_THAY_DOI']);
    expect((await chamDut(hd.id, ngay(101))).status).toBe(400);
    expect((await chamDut(hd.id, ngay(60))).status).toBe(200);
    expect((await layLichSu(hd.id)).at(-1)).toMatchObject({
      hanhDong: 'CHAM_DUT',
      trangThaiCu: 'DA_CHAM_DUT',
      ngayKetThucCu: ngay(40),
      ngayKetThucMoi: ngay(60),
    });
    expect((await layNhatKy('CHAM_DUT_HOP_DONG')).at(-1).chiTiet).toContain(`sửa ngày chấm dứt ${ngay(40)} -> ${ngay(60)}`);
    // Đã có HĐ kế tiếp thì không dời chồng lên được
    await lapOk(nv.id, { ngayBatDau: ngay(61) });
    expect((await chamDut(hd.id, ngay(70))).status).toBe(409);
    // Lùi về hôm nay: ngày đã tới nên không sửa được nữa
    expect((await chamDut(hd.id, HN)).body.data.duocSuaNgayChamDut).toBe(false);
    expect((await chamDut(hd.id, ngay(10))).status).toBe(409);
  });

  test('[HD-C-15] chấm dứt ngày +60 → nói rõ từ ngày nào, chưa bị đếm là không có HĐ', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id);
    const truoc = await soChuaCoHd();
    const { canhBao } = (await chamDut(hd.id, ngay(60))).body.data;
    expect(canhBao).toContain(`Từ ngày ${ngay(61).split('-').reverse().join('/')}`);
    expect(canhBao).not.toContain('hiện không còn');
    expect(await soChuaCoHd()).toBe(truoc);
    expect((await chamDut(hd.id, ngay(-1))).status).toBe(400); // trước ngày bắt đầu
  });

  test('[HD-C-16] NV đang làm chỉ có HĐ bắt đầu sau 60 ngày → được đếm; NV chưa vào làm thì không', async () => {
    const truoc = await soChuaCoHd();
    const nv = await taoNhanVien();
    await chenHd(nv.id, { ngayBatDau: ngay(60) });
    expect(await soChuaCoHd()).toBe(truoc + 1);
    await taoNhanVien({ ngayVaoLam: ngay(10) });
    expect(await soChuaCoHd()).toBe(truoc + 1);
  });

  test('[HD-C-17] HĐ hết hạn đã có HĐ nối tiếp bị chấm dứt → không báo quá hạn; nối tiếp bị hủy trước khi bắt đầu → vẫn báo', async () => {
    const a = await taoNhanVien();
    const cuA = await chenHd(a.id, { loaiHopDong: XD, ngayKetThuc: ngay(-40) });
    const sauA = await lapOk(a.id, { ngayBatDau: ngay(-39) });
    await chamDut(sauA.id, ngay(-1));
    const b = await taoNhanVien();
    const cuB = await chenHd(b.id, { loaiHopDong: XD, ngayKetThuc: ngay(10) });
    const sauB = await lapOk(b.id, { ngayBatDau: ngay(11) });
    expect(await idSapHetHan()).not.toContain(cuB);
    await chamDut(sauB.id, ngay(11));
    const ds = await idSapHetHan();
    expect(ds).not.toContain(cuA);
    expect(ds).toContain(cuB);
  });

  test('[HD-C-14] nghỉ việc khi HĐ đã chấm dứt ở ngày tương lai → rút về hôm nay, tái tuyển lập HĐ được', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id, { ngayBatDau: ngay(-30) });
    await chamDut(hd.id, ngay(60));
    expect((await doiTrangThai(nv.id, 'DA_NGHI_VIEC')).status).toBe(200);
    expect(await layHd(hd.id)).toMatchObject({ trangThai: 'DA_CHAM_DUT', ngayKetThuc: HN });
    expect((await layLichSu(hd.id)).at(-1)).toMatchObject({ ngayKetThucCu: ngay(60), ngayKetThucMoi: HN });
    expect((await chamDut(hd.id, ngay(5))).status).toBe(409);
    expect((await doiTrangThai(nv.id, 'CHINH_THUC')).status).toBe(200);
    expect((await lap(bodyHd(nv.id, { ngayBatDau: ngay(1) }))).status).toBe(201);
  });
});

describe('HD-C: chấm dứt kết hợp nghỉ việc, tái tuyển', () => {
  test('[HD-C-55] HĐ đã hủy trước ngày bắt đầu không mở lại được bằng sửa ngày chấm dứt', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id, { loaiHopDong: XD, ngayBatDau: ngay(20), ngayKetThuc: ngay(200) });
    expect((await chamDut(hd.id, ngay(20))).body.data.duocSuaNgayChamDut).toBe(false);
    expect((await chamDut(hd.id, ngay(150))).status).toBe(409);
    expect(await layHd(hd.id)).toMatchObject({ ngayKetThuc: ngay(20) });
    // Tái tuyển trước ngày bắt đầu của HĐ tự hủy lúc nghỉ việc: cũng không mở lại được
    const nv2 = await taoNhanVien();
    const hd2 = await lapOk(nv2.id, { ngayBatDau: ngay(20) });
    await doiTrangThai(nv2.id, 'DA_NGHI_VIEC');
    await doiTrangThai(nv2.id, 'CHINH_THUC');
    expect((await chamDut(hd2.id, ngay(100))).status).toBe(409);
  });

  test('[HD-C-56] nghỉ việc và tái tuyển cùng ngày → HĐ ký hôm nay vẫn được đếm là một lần ký', async () => {
    const nv = await taoNhanVien();
    await chenHd(nv.id, { loaiHopDong: XD, ngayBatDau: '2020-01-01', ngayKetThuc: '2020-12-31', ngayTao: '2020-01-01 08:00:00' });
    await doiTrangThai(nv.id, 'DA_NGHI_VIEC');
    await doiTrangThai(nv.id, 'CHINH_THUC');
    // Lùi mốc nghỉ việc vài giây để không trùng giây với lúc lập HĐ (cột chỉ chính xác tới giây)
    await pool.query(
      "UPDATE nhatkyhethong SET thoiGianTao = CONCAT(CURDATE(), ' 00:00:00') WHERE id > ? AND hanhDong = 'DOI_TRANG_THAI_LAM_VIEC'",
      [mocNhatKy],
    );
    const ky = (tu, den) => lap(bodyHd(nv.id, { loaiHopDong: XD, ngayBatDau: tu, ngayKetThuc: den }));
    expect((await ky(HN, ngay(30))).status).toBe(201);
    expect((await ky(ngay(31), ngay(60))).status).toBe(201);
    expect((await ky(ngay(61), ngay(90))).status).toBe(409);
  });

  test('[HD-C-57] HĐ đã chạy, nghỉ việc đúng ngày bắt đầu → vẫn là HĐ có hiệu lực, chặn chồng lấn', async () => {
    const nv = await taoNhanVien();
    const hd = await chenHd(nv.id, { ngayBatDau: HN, ngayKetThuc: ngay(60), trangThai: 'DA_CHAM_DUT' });
    await chenLichSu(hd, { ngayBatDauMoi: HN, ngayKetThucMoi: ngay(60), ngayGhiNhan: '2026-01-05 09:00:00' });
    const nghi = await doiTrangThai(nv.id, 'DA_NGHI_VIEC');
    expect(nghi.body.data.canhBao).toContain('theo ngày nghỉ việc');
    expect(await layHd(hd)).toMatchObject({ ngayKetThuc: HN });
    await doiTrangThai(nv.id, 'CHINH_THUC');
    expect((await lap(bodyHd(nv.id))).status).toBe(409);
  });

  test('[HD-C-58] chuyển chính thức khi HĐ chính thức đang chạy đã hẹn ngày chấm dứt → không báo thiếu HĐ', async () => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    const hd = await lapOk(nv.id);
    await chamDut(hd.id, ngay(60));
    const res = await doiTrangThai(nv.id, 'CHINH_THUC');
    expect(res.status).toBe(200);
    expect(res.body.data.canhBao ?? '').not.toContain('chưa có hợp đồng');
  });
});

// =========================================================================== C: lương
describe('HD-C: liên kết bảng lương', () => {
  const THANG = '2019-03'; // seed không có bảng lương, chấm công tháng này
  const chotCong = () => chen('nhatkyhethong', { nguoiDungId: 4, hanhDong: 'CHOT_CONG_THANG', chiTiet: THANG });
  const taoBang = async (trangThai) => {
    await chotCong();
    return chen('bangtonghopluong', { maBangLuong: `BL${THANG}`, thang: 3, nam: 2019, trangThai, nguoiLapId: NV.hr });
  };

  test('[HD-C-13] HĐ hủy trước ngày bắt đầu không vào lương: phiếu theo đúng HĐ thay thế, kể cả OT', async () => {
    const nv = await taoNhanVien();
    const [d] = layNgayLamViec('2019-03-01', '2019-03-31');
    const huy = await chenHd(nv.id, { ngayBatDau: d, ngayKetThuc: d, trangThai: 'DA_CHAM_DUT', luongCoBan: 10000000 });
    await chenLichSu(huy, { ngayBatDauMoi: d, ngayKetThucMoi: d, ngayGhiNhan: '2019-02-20 09:00:00' });
    await chenHd(nv.id, { ngayBatDau: d, luongCoBan: 20000000 });
    for (const n of layNgayLamViec('2019-03-01', '2019-03-31')) {
      await chen('banghichamcong', {
        nhanVienId: nv.id,
        ngayChamCong: n,
        gioVao: '08:00:00',
        gioRa: '17:00:00',
        soGioLamThucTe: 8,
        soGioLamThemOT: n === d ? 2 : 0,
      });
    }
    await chotCong();
    const res = await goi('post', '/bangLuong', token.hr).send({ thang: THANG });
    expect([res.status, res.body.message]).toEqual([201, expect.any(String)]);
    const [[phieu]] = await pool.query('SELECT * FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
      res.body.data.id,
      nv.id,
    ]);
    expect(Number(phieu.luongCoBan)).toBe(20000000);
    const congChuan = layNgayLamViec('2019-03-01', '2019-03-31').length;
    expect(Math.abs(Number(phieu.luongLamThemOT) - (20000000 / congChuan / 8) * 2 * 1.5)).toBeLessThanOrEqual(1);
  });

  test('[HD-C-13] HĐ hủy là HĐ duy nhất → nhân viên không được tính lương', async () => {
    const nv = await taoNhanVien();
    const huy = await chenHd(nv.id, { ngayBatDau: '2019-03-04', ngayKetThuc: '2019-03-04', trangThai: 'DA_CHAM_DUT' });
    await chenLichSu(huy, { ngayBatDauMoi: '2019-03-04', ngayKetThucMoi: '2019-03-04', ngayGhiNhan: '2019-02-20 09:00:00' });
    await chotCong();
    const res = await goi('post', '/bangLuong', token.hr).send({ thang: THANG });
    expect(res.status).toBe(201);
    expect(await demDong('phieuluongnhanvien', 'bangTongHopLuongId = ? AND nhanVienId = ?', [res.body.data.id, nv.id])).toBe(0);
  });

  test.each([
    ['BAN_NHAP', /bảng lương nháp BL2019-03/i],
    ['CHO_DUYET', /đang chờ duyệt/],
    ['DA_DUYET', /đã duyệt không tự cập nhật/],
  ])('[HD-C-38] bảng %s: chấm dứt giữa tháng cảnh báo đúng trạng thái; chỉ đổi file không cảnh báo', async (trangThai, mau) => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id, { ngayBatDau: '2019-01-02' });
    const bang = await taoBang(trangThai);
    expect((await dieuChinh(hd.id, { duongDanFileHopDong: '/files/x.pdf' })).body.data.canhBao).toBeUndefined();
    await chen('nhatkyhethong', { nguoiDungId: 4, hanhDong: 'LAP_BANG_LUONG', chiTiet: `BL${THANG}: 1 phiếu` });
    expect((await chamDut(hd.id, '2019-03-15')).body.data.canhBao).toMatch(mau);
    const gui = await goi('post', `/bangLuong/${bang}/guiDuyet`, token.hr);
    expect(gui.status).toBe(409);
  });

  test('[HD-C-53] sửa ngày chấm dứt ra xa hơn → cảnh báo cả các tháng được kéo thêm', async () => {
    const nv = await taoNhanVien();
    const hd = await lapOk(nv.id);
    await chamDut(hd.id, ngay(35));
    const thang = congThang(HN, 3).slice(0, 7);
    await chen('bangtonghopluong', {
      maBangLuong: `BL${thang}`,
      thang: Number(thang.slice(5)),
      nam: Number(thang.slice(0, 4)),
      trangThai: 'BAN_NHAP',
      nguoiLapId: NV.hr,
    });
    expect((await chamDut(hd.id, ngay(150))).body.data.canhBao).toContain(`BL${thang}`);
  });
});

// =========================================================================== C: đọc danh sách
describe('HD-C: danh sách và cảnh báo', () => {
  test('[HD-C-32] kết thúc hôm qua → HET_HAN (DB vẫn HIEU_LUC); hôm nay → HIEU_LUC', async () => {
    const nv = await taoNhanVien();
    const qua = await chenHd(nv.id, { loaiHopDong: XD, ngayBatDau: '2025-01-02', ngayKetThuc: ngay(-1) });
    const nay = await chenHd((await taoNhanVien()).id, { loaiHopDong: XD, ngayBatDau: '2025-01-02', ngayKetThuc: HN });
    const loc = async (tt) => (await lay(`/hopDong?trangThai=${tt}&kichThuoc=100`)).body.data.items.map((x) => x.id);
    expect((await lay(`/hopDong/${qua}`)).body.data).toMatchObject({ trangThai: 'HET_HAN', trangThaiLuu: 'HIEU_LUC' });
    expect(await loc('HET_HAN')).toContain(qua);
    expect(await loc('HET_HAN')).not.toContain(nay);
    expect(await loc('HIEU_LUC')).toContain(nay);
  });

  test('[HD-C-40] chi tiết trả laHopDongMoiNhat để web chỉ hiện "Ký tiếp" ở HĐ mới nhất', async () => {
    expect((await lay('/hopDong/2')).body.data.laHopDongMoiNhat).toBe(false);
    expect((await lay('/hopDong/3')).body.data.laHopDongMoiNhat).toBe(true);
  });

  test('[HD-C-41] tham số sai 400; ký tự đặc biệt coi như chữ; giới hạn kích thước và số ngày', async () => {
    for (const q of ['trang=0', 'trangThai=PENDING', 'tuKhoa=a&tuKhoa=b', 'loaiHopDong=X']) {
      expect((await lay(`/hopDong?${q}`)).status).toBe(400);
    }
    expect((await lay('/hopDong?tuKhoa=%25')).body.data.items).toEqual([]);
    expect((await lay('/hopDong?kichThuoc=1000')).body.data.phanTrang.kichThuoc).toBe(100);
    expect((await lay('/hopDong/sapHetHan?soNgay=0')).status).toBe(400);
    expect((await lay('/hopDong/sapHetHan?soNgay=1000')).body.data.soNgay).toBe(365);
  });

  test('[HD-C-42] còn 30 ngày có cảnh báo, 31 ngày không; người nghỉ việc không; HR không đếm HĐ của mình', async () => {
    const han = async (soNgay, nvGhiDe) =>
      chenHd((await taoNhanVien(nvGhiDe)).id, { loaiHopDong: XD, ngayBatDau: '2025-01-02', ngayKetThuc: ngay(soNgay) });
    const truoc = await soViecChuong('HOP_DONG_SAP_HET_HAN');
    const [ba0, ba1, nghi] = [await han(30), await han(31), await han(10, { trangThaiLamViec: 'DA_NGHI_VIEC' })];
    const ds = await idSapHetHan();
    expect(ds).toContain(ba0);
    expect(ds).not.toContain(ba1);
    expect(ds).not.toContain(nghi);
    expect(await soViecChuong('HOP_DONG_SAP_HET_HAN')).toBe(truoc + 1);
    await pool.query('UPDATE hopdonglaodong SET loaiHopDong = ?, ngayKetThuc = ? WHERE id = 4', [XD, ngay(10)]);
    expect(await soViecChuong('HOP_DONG_SAP_HET_HAN')).toBe(truoc + 1);
    expect(await soViecChuong('HOP_DONG_SAP_HET_HAN', token.hr2)).toBe(truoc + 2);
  });
});

// =========================================================================== C: đồng thời, rollback
describe('HD-C: đồng thời và rollback', () => {
  const maTraLoi = (ds) => ds.map((r) => r.status).sort();

  test('[HD-C-33] lập chồng lấn song song; gia hạn song song với lập HĐ kế tiếp → đúng một thành công', async () => {
    for (let lan = 0; lan < SO_LAN_LAP; lan += 1) {
      const a = await taoNhanVien();
      expect(maTraLoi(await Promise.all([lap(bodyHd(a.id)), lap(bodyHd(a.id), token.hr2)]))).toEqual([201, 409]);
      const b = await taoNhanVien();
      const hd = await lapOk(b.id, { loaiHopDong: XD, ngayKetThuc: ngay(30) });
      const [gh, moi] = await Promise.all([giaHan(hd.id, ngay(60)), lap(bodyHd(b.id, { ngayBatDau: ngay(31) }), token.hr2)]);
      expect([gh.status === 200, moi.status === 201].filter(Boolean)).toHaveLength(1);
      expect([gh.status, moi.status]).toContain(409);
    }
  });

  test('[HD-C-54] hai lần ký XĐTH thứ hai song song (không chồng ngày) → chỉ một lần được', async () => {
    const nv = await taoNhanVien();
    await chenHd(nv.id, { loaiHopDong: XD, ngayBatDau: '2020-01-01', ngayKetThuc: '2020-12-31' });
    const ky = (tu, den, tk) => lap(bodyHd(nv.id, { loaiHopDong: XD, ngayBatDau: tu, ngayKetThuc: den }), tk);
    const kq = await Promise.all([ky('2021-01-01', '2021-12-31', token.hr), ky('2022-01-01', '2022-12-31', token.hr2)]);
    expect(maTraLoi(kq)).toEqual([201, 409]);
  });

  test('[HD-C-34] năm chưa có mã HĐ nào, lập song song cho hai NV → mã khác nhau', async () => {
    const [a, b] = [await taoNhanVien({ ngayVaoLam: '2016-01-04' }), await taoNhanVien({ ngayVaoLam: '2016-01-04' })];
    const kq = await Promise.all([
      lap(bodyHd(a.id, { ngayBatDau: '2016-02-01' })),
      lap(bodyHd(b.id, { ngayBatDau: '2016-02-01' }), token.hr2),
    ]);
    expect(maTraLoi(kq)).toEqual([201, 201]);
    expect(kq.map((r) => r.body.data.maHopDong).sort()).toEqual(['HD2016-0001', 'HD2016-0002']);
  });

  test('[HD-C-35] chấm dứt song song với điều chỉnh, hai lần chấm dứt → tuần tự, lịch sử nối đúng', async () => {
    for (let lan = 0; lan < SO_LAN_LAP; lan += 1) {
      const nv = await taoNhanVien();
      const hd = await lapOk(nv.id);
      const [cd, dc] = await Promise.all([chamDut(hd.id, HN), dieuChinh(hd.id, { luongCoBan: 19000000 }, token.hr2)]);
      expect(cd.status).toBe(200);
      expect([200, 409]).toContain(dc.status);
      const dong = await layHd(hd.id);
      expect(dong).toMatchObject({ trangThai: 'DA_CHAM_DUT', luongCoBan: dc.status === 200 ? '19000000.00' : '15000000.00' });
      expect((await layLichSu(hd.id)).at(-1)).toMatchObject({ hanhDong: 'CHAM_DUT', luongCoBanMoi: dong.luongCoBan });

      const hd2 = await lapOk((await taoNhanVien()).id);
      expect(maTraLoi(await Promise.all([chamDut(hd2.id, HN), chamDut(hd2.id, HN, token.hr2)]))).toEqual([200, 409]);
    }
  });

  test('[HD-C-36] 15 thao tác song song trên các NV khác nhau → đều có phản hồi', async () => {
    const ds = [];
    for (let i = 0; i < 15; i += 1) ds.push(await chenHd((await taoNhanVien()).id));
    const kq = await choToiDa(Promise.all(ds.map((id, i) => dieuChinh(id, { luongCoBan: 12000000 + i }))));
    expect(kq.map((r) => r.status)).toEqual(Array(15).fill(200));
  });

  test('[HD-C-37] lỗi khi ghi lịch sử → 500, không thao tác nào để lại dữ liệu', async () => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    const hd = await chenHd(nv.id, { loaiHopDong: XD, ngayBatDau: ngay(-100), ngayKetThuc: ngay(20) });
    const truoc = [await demTatCa(), await layHd(hd)];
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(hopDongRepository, 'themLichSu').mockRejectedValue(new Error('giả lập'));
    const kq = [
      await lap(
        bodyHd(nv.id, { ngayBatDau: HN, chuyenChinhThuc: true, nhanVienId: (await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' })).id }),
      ),
      await giaHan(hd, ngay(40)),
      await dieuChinh(hd, { luongCoBan: 11000000 }),
      await chamDut(hd, HN),
    ];
    expect(kq.map((r) => r.status)).toEqual([500, 500, 500, 500]);
    expect([await demTatCa(), await layHd(hd)]).toEqual(truoc);
    expect(await demDong('nhanvien', "id > ? AND trangThaiLamViec = 'CHINH_THUC'", [maxId.nhanvien])).toBe(0);
  });
});

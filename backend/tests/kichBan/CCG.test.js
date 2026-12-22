// Kịch bản kiểm thử module Chấm công (docs/kich-ban-kiem-thu/CCG.md), loại B, C.
// Tài khoản seed (mật khẩu MatKhau@123): NV0001 admin, NV0002 giamdoc, NV0003 quanly (trưởng PKT, phòng con PKT-PT), NV0004 hr,
// NV0005 nhanvien (PKT-PT), NV0007 hr2, NV0008 giamdoc2, NV0009 quanly2 (trưởng PKD). Nhân viên cần thao tác do test tự tạo.
// Ngày công dùng năm 2021 (trước mọi dữ liệu seed); check-in/out giả lập đồng hồ tháng 6/2026.
// afterEach xóa mọi dòng mới theo MAX(id), trả lại hồ sơ seed và đặt lại AUTO_INCREMENT.
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const nhatKyRepository = require('../../src/repositories/nhatKyRepository');
const { tinhChiSoCong } = require('../../src/utils/tinhCong');
const { ngayHomNay, ngayHomNayCong } = require('../../src/utils/ngayThang');

jest.setTimeout(60000);

const MAT_KHAU = 'MatKhau@123';
const VT_PKT_PT = 5; // Lập trình viên - PKT-PT
const VT_PKD = 8; // Nhân viên kinh doanh - PKD
const NV = { admin: 1, giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5, giamdoc2: 8 };
const THANG = '2021-06';
const NGAY = '2021-06-15'; // thứ ba
const NGAY_2 = '2021-06-16';
const LY_DO = 'Kịch bản chấm công';
const HAN_CHO_SONG_SONG = 30000;

const BANG_XOA = [
  'yeucaudieuchinhchamcong',
  'banghichamcong',
  'dondexuatnghiphep',
  'phieuluongnhanvien',
  'bangtonghopluong',
  'quyngayphep',
  'nhatkyhethong',
];
const BANG_NGUOI = ['nhanvien', 'nguoidung'];
const token = {};
const maxId = {};
let nvSeed;
let hashMatKhau;
let dem = 0;

// ----- Gọi API -----
async function layToken(ten) {
  const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
  if (res.status !== 200) throw new Error(`Đăng nhập ${ten} lỗi ${res.status}: ${res.body.message}`);
  return res.body.data.token;
}
const goi = (pt, duongDan, tk) => request(app)[pt](`/api/v1${duongDan}`).set('Authorization', `Bearer ${tk}`);
const lay = (duongDan, tk) => goi('get', duongDan, tk);
const gui = (duongDan, tk, body = {}) => goi('post', duongDan, tk).send(body);
const guiDieuChinh = (tk, ghiDe = {}) =>
  gui('/dieuChinhCong', tk, { ngayCanDieuChinh: NGAY, gioVaoDeXuat: '08:00', gioRaDeXuat: '17:00', lyDoGiaiTrinh: LY_DO, ...ghiDe });
const duyetOt = (id, tk, body = { chapNhan: true }) => gui(`/chamCong/${id}/duyetOt`, tk, body);
const xuLy = (id, body, tk = token.hr) => gui(`/chamCong/${id}/xuLyThieuCheckOut`, tk, body);
const chot = (thang = THANG) => gui('/chamCong/chotCong', token.hr, { thang });
const moChot = (body, thang = THANG) => goi('delete', `/chamCong/chotCong/${thang}`, token.hr).send(body);
function choToiDa(viec) {
  let hen;
  const hetGio = new Promise((_, tuChoi) => {
    hen = setTimeout(() => tuChoi(new Error('Quá hạn chưa có đủ phản hồi (backend treo?)')), HAN_CHO_SONG_SONG);
  });
  return Promise.race([viec, hetGio]).finally(() => clearTimeout(hen));
}
const maTrangThai = (cacRes) => cacRes.map((r) => r.status).sort();

// Chạy với đồng hồ máy chủ đứng yên ở giờ Việt Nam cho trước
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

// ----- Dữ liệu tạm -----
const maMoi = (tienTo) => {
  dem += 1;
  return `${tienTo}${Date.now() % 1000000}${dem}`;
};
const chen = async (bang, dong) => (await pool.query(`INSERT INTO ${bang} SET ?`, [dong]))[0].insertId;
async function taoTaiKhoan(vaiTro = ['nhanVien']) {
  const ten = maMoi('kbcc');
  const id = await chen('nguoidung', { tenDangNhap: ten, email: `${ten}@qa.local`, matKhauMaHoa: hashMatKhau });
  await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro IN (?)', [id, vaiTro]);
  return { id, ten };
}
async function taoNhanVien({ vaiTro, coToken = false, ...ghiDe } = {}) {
  const tk = await taoTaiKhoan(vaiTro);
  const ma = maMoi('KBC');
  const id = await chen('nhanvien', {
    maNhanVien: ma,
    nguoiDungId: tk.id,
    hoVaTen: 'Nhân viên kịch bản',
    gioiTinh: 'NAM',
    ngaySinh: '1990-01-01',
    chucDanhPhongBanId: VT_PKT_PT,
    ngayVaoLam: '2019-01-02',
    trangThaiLamViec: 'CHINH_THUC',
    ...ghiDe,
  });
  return { id, ma, tk: coToken ? await layToken(tk.ten) : null };
}
const chenCong = (nhanVienId, ngay, gioVao, gioRa, ghiDe = {}) => {
  const cs = tinhChiSoCong(ngay, gioVao, gioRa);
  return chen('banghichamcong', {
    nhanVienId,
    ngayChamCong: ngay,
    gioVao,
    gioRa,
    ...cs,
    trangThai: cs.soGioLamThemOT > 0 ? 'CHO_DUYET_OT' : 'HOP_LE',
    ...ghiDe,
  });
};
const chenYeuCau = (nhanVienId, ghiDe = {}) =>
  chen('yeucaudieuchinhchamcong', {
    nhanVienId,
    ngayCanDieuChinh: NGAY,
    gioVaoDeXuat: '08:00:00',
    gioRaDeXuat: '17:00:00',
    lyDoGiaiTrinh: LY_DO,
    ...ghiDe,
  });
async function chenDon(nhanVienId, ngay, soNgayNghi, trangThai = 'DA_DUYET') {
  // Loại không trừ quỹ phép năm để không cần cấp quỹ
  const [[loai]] = await pool.query(
    "SELECT id FROM loainghiphep WHERE truVaoQuyPhepNam = 0 AND trangThai = 'DANG_AP_DUNG' ORDER BY id LIMIT 1",
  );
  return chen('dondexuatnghiphep', {
    maDon: maMoi('KBD'),
    nhanVienId,
    loaiNghiPhepId: loai.id,
    ngayBatDau: ngay,
    ngayKetThuc: ngay,
    soNgayNghi,
    lyDo: LY_DO,
    trangThai,
    nguoiDuyetId: trangThai === 'DA_DUYET' ? NV.quanly : null,
  });
}
const chenChot = (thang = THANG) => chen('nhatkyhethong', { nguoiDungId: 4, hanhDong: 'CHOT_CONG_THANG', chiTiet: thang });

// ----- Đọc CSDL -----
const docDong = async (bang, id) => (await pool.query(`SELECT * FROM ${bang} WHERE id = ?`, [id]))[0][0];
const docCong = (id) => docDong('banghichamcong', id);
const docYeuCau = (id) => docDong('yeucaudieuchinhchamcong', id);
const docNhatKy = async (hanhDong) =>
  (
    await pool.query('SELECT nguoiDungId, chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = ? ORDER BY id', [
      maxId.nhatkyhethong,
      hanhDong,
    ])
  )[0];
const docChuong = async (tk) => (await lay('/viecCanChuY', tk)).body.data;

beforeAll(async () => {
  for (const bang of [...BANG_XOA, ...BANG_NGUOI]) {
    maxId[bang] = (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
  }
  [nvSeed] = await pool.query('SELECT id, trangThaiLamViec FROM nhanvien');
  hashMatKhau = await bcrypt.hash(MAT_KHAU, 4);
  for (const ten of ['admin', 'giamdoc', 'quanly', 'quanly2', 'hr', 'hr2', 'nhanvien']) token[ten] = await layToken(ten);
});

afterEach(async () => {
  jest.restoreAllMocks();
  for (const bang of BANG_XOA) await pool.query(`DELETE FROM ${bang} WHERE id > ?`, [maxId[bang]]);
  await pool.query('DELETE FROM nhanvien WHERE id > ?', [maxId.nhanvien]);
  await pool.query('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [maxId.nguoidung]);
  await pool.query('DELETE FROM nguoidung WHERE id > ?', [maxId.nguoidung]);
  for (const nv of nvSeed) await pool.query('UPDATE nhanvien SET trangThaiLamViec = ? WHERE id = ?', [nv.trangThaiLamViec, nv.id]);
  for (const bang of [...BANG_XOA, ...BANG_NGUOI]) await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
});

afterAll(() => pool.end());

describe('CCG loại B: phạm vi dữ liệu', () => {
  test('[CCG-B-01] nhanvien gọi cuaToi kèm nhanVienId người khác: chỉ nhận dữ liệu của mình', async () => {
    const khac = await taoNhanVien();
    const minh = await taoNhanVien({ coToken: true });
    await chenCong(khac.id, NGAY, '08:00:00', '17:00:00');
    await chenYeuCau(khac.id);
    const id = await chenCong(minh.id, NGAY_2, '08:00:00', '17:00:00');
    const cong = await lay(`/chamCong/cuaToi?thang=${THANG}&nhanVienId=${khac.id}`, minh.tk);
    expect(cong.body.data.items.map((d) => d.id)).toEqual([id]);
    const yc = await lay(`/dieuChinhCong/cuaToi?nhanVienId=${khac.id}`, minh.tk);
    expect(yc.body.data.items).toEqual([]);
  });

  test('[CCG-B-02] nhanvien và admin xem bangCong/:id: của mình 200, của người khác 404 giống id không tồn tại', async () => {
    for (const [ten, id] of [
      ['nhanvien', NV.nhanvien],
      ['admin', NV.admin],
    ]) {
      expect((await lay(`/chamCong/bangCong/${id}`, token[ten])).status).toBe(200);
      const khac = await lay(`/chamCong/bangCong/${NV.hr}`, token[ten]);
      const khongCo = await lay('/chamCong/bangCong/2147483647', token[ten]);
      expect([khac.status, khongCo.status]).toEqual([404, 404]);
      expect(khac.body).toEqual(khongCo.body);
    }
  });

  test('[CCG-B-03] quanly chỉ thấy bảng công phòng mình và phòng con; lọc phòng khác trả rỗng', async () => {
    const trong = await taoNhanVien();
    const ngoai = await taoNhanVien({ chucDanhPhongBanId: VT_PKD });
    const ds = await lay('/chamCong/bangCong?kichThuoc=100', token.quanly);
    const ids = ds.body.data.items.map((d) => d.nhanVienId);
    expect(ids).toContain(trong.id);
    expect(ids).not.toContain(ngoai.id);
    const [[pkd]] = await pool.query('SELECT phongBanId FROM chucdanhphongban WHERE id = ?', [VT_PKD]);
    const loc = await lay(`/chamCong/bangCong?phongBanId=${pkd.phongBanId}`, token.quanly);
    expect(loc.body.data.items).toEqual([]);
    expect((await lay(`/chamCong/bangCong/${trong.id}`, token.quanly)).status).toBe(200);
    expect((await lay(`/chamCong/bangCong/${ngoai.id}`, token.quanly)).status).toBe(404);
  });

  test('[CCG-B-04] quanly2 duyệt / từ chối yêu cầu của phòng khác: 403 không có maLoi, yêu cầu giữ nguyên', async () => {
    const nv = await taoNhanVien();
    const id = await chenYeuCau(nv.id);
    const kq = [
      await gui(`/dieuChinhCong/${id}/duyet`, token.quanly2),
      await gui(`/dieuChinhCong/${id}/tuChoi`, token.quanly2, { lyDoTuChoi: LY_DO }),
    ];
    for (const r of kq) {
      expect(r.status).toBe(403);
      expect(r.body.maLoi).toBeUndefined();
    }
    expect((await docYeuCau(id)).trangThai).toBe('CHO_DUYET');
  });

  test('[CCG-B-05] duyệt OT: quanly2 ngoài phạm vi 403; quanly duyệt nhân viên phòng con 200, ghi nhật ký', async () => {
    const nv = await taoNhanVien();
    const id = await chenCong(nv.id, NGAY, '08:00:00', '19:00:00');
    expect((await duyetOt(id, token.quanly2)).status).toBe(403);
    expect((await docCong(id)).trangThai).toBe('CHO_DUYET_OT');
    const ok = await duyetOt(id, token.quanly);
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ trangThai: 'HOP_LE', soGioLamThemOT: 2 });
    const nk = await docNhatKy('DUYET_OT');
    expect(nk).toHaveLength(1);
    expect(nk[0].chiTiet).toContain(nv.ma);
  });

  test('[CCG-B-06] không tự xử lý của chính mình: thiếu check-out (hr), OT (quanly), điều chỉnh (hr, quanly, giamdoc)', async () => {
    const thieu = await chenCong(NV.hr, NGAY, '08:00:00', null);
    expect((await xuLy(thieu, { gioRa: '17:00', lyDo: LY_DO })).status).toBe(403);
    const ot = await chenCong(NV.quanly, NGAY, '08:00:00', '19:00:00');
    expect((await duyetOt(ot, token.quanly)).status).toBe(403);
    for (const ten of ['hr', 'quanly', 'giamdoc']) {
      const yc = await chenYeuCau(NV[ten], { ngayCanDieuChinh: NGAY_2 });
      expect((await gui(`/dieuChinhCong/${yc}/duyet`, token[ten])).status).toBe(403);
      expect((await docYeuCau(yc)).trangThai).toBe('CHO_DUYET');
    }
    expect((await docCong(thieu)).gioRa).toBeNull();
    expect((await docCong(ot)).trangThai).toBe('CHO_DUYET_OT');
  });

  test('[CCG-B-07] giamdoc tự duyệt OT: còn giám đốc khác 403; là giám đốc duy nhất 200 và nhật ký ghi rõ', async () => {
    const id = await chenCong(NV.giamdoc, NGAY, '08:00:00', '19:00:00');
    expect((await duyetOt(id, token.giamdoc)).status).toBe(403);
    await pool.query("UPDATE nhanvien SET trangThaiLamViec = 'TAM_NGHI' WHERE id = ?", [NV.giamdoc2]);
    expect((await duyetOt(id, token.giamdoc)).status).toBe(200);
    expect((await docNhatKy('DUYET_OT'))[0].chiTiet).toContain('tự duyệt');
  });

  test('[CCG-B-08] hủy yêu cầu của người khác: 404, yêu cầu giữ nguyên (kể cả HR)', async () => {
    const nv = await taoNhanVien();
    const id = await chenYeuCau(nv.id);
    for (const ten of ['nhanvien', 'hr', 'quanly']) expect((await gui(`/dieuChinhCong/${id}/huy`, token[ten])).status).toBe(404);
    expect((await docYeuCau(id)).trangThai).toBe('CHO_DUYET');
  });

  test('[CCG-B-09] danh sách yêu cầu: quanly chỉ thấy phạm vi mình, chiDuocDuyet bỏ yêu cầu của chính mình', async () => {
    const trong = await taoNhanVien();
    const ngoai = await taoNhanVien({ chucDanhPhongBanId: VT_PKD });
    const idTrong = await chenYeuCau(trong.id);
    const idNgoai = await chenYeuCau(ngoai.id);
    const idMinh = await chenYeuCau(NV.quanly);
    const layIds = async (q) => (await lay(`/dieuChinhCong?kichThuoc=100${q}`, token.quanly)).body.data.items;
    const ds = await layIds('');
    expect(ds.map((d) => d.id)).toEqual(expect.arrayContaining([idTrong, idMinh]));
    expect(ds.map((d) => d.id)).not.toContain(idNgoai);
    expect(ds.find((d) => d.id === idMinh).duocDuyet).toBe(false);
    expect(ds.find((d) => d.id === idTrong).duocDuyet).toBe(true);
    expect((await layIds('&chiDuocDuyet=1')).map((d) => d.id)).not.toContain(idMinh);
  });

  test('[CCG-B-10] tài khoản không có hồ sơ nhân viên: thao tác cá nhân và xử lý công 403', async () => {
    const tkTam = await taoTaiKhoan(['HR']);
    const tk = await layToken(tkTam.ten);
    const nv = await taoNhanVien();
    const thieu = await chenCong(nv.id, NGAY, '08:00:00', null);
    const yc = await chenYeuCau(nv.id, { ngayCanDieuChinh: NGAY_2 });
    const kq = [
      await lay('/chamCong/homNay', tk),
      await lay('/chamCong/cuaToi', tk),
      await gui('/chamCong/checkIn', tk),
      await gui('/chamCong/checkOut', tk),
      await guiDieuChinh(tk),
      await gui('/chamCong/chotCong', tk, { thang: THANG }),
      await xuLy(thieu, { gioRa: '17:00', lyDo: LY_DO }, tk),
      await gui(`/dieuChinhCong/${yc}/duyet`, tk),
    ];
    expect(kq.map((r) => r.status)).toEqual(Array(8).fill(403));
    expect((await lay('/chamCong/bangCong', tk)).status).toBe(200);
  });

  test('[CCG-B-11] nhân viên bị điều chuyển sau khi gửi yêu cầu: trưởng phòng cũ 403, trưởng phòng mới 200', async () => {
    const nv = await taoNhanVien();
    const id = await chenYeuCau(nv.id);
    await pool.query('UPDATE nhanvien SET chucDanhPhongBanId = ? WHERE id = ?', [VT_PKD, nv.id]);
    expect((await gui(`/dieuChinhCong/${id}/duyet`, token.quanly)).status).toBe(403);
    expect((await gui(`/dieuChinhCong/${id}/duyet`, token.quanly2)).status).toBe(200);
  });

  test('[CCG-B-12] kiêm HR + quanLy không phụ trách phòng nào: xem toàn công ty nhưng không duyệt được OT', async () => {
    const kiem = await taoNhanVien({ vaiTro: ['HR', 'quanLy', 'nhanVien'], coToken: true });
    const nv = await taoNhanVien();
    const id = await chenCong(nv.id, NGAY, '08:00:00', '19:00:00');
    expect((await lay(`/chamCong/bangCong/${nv.id}?thang=${THANG}`, kiem.tk)).status).toBe(200);
    expect((await duyetOt(id, kiem.tk)).status).toBe(403);
    expect((await docChuong(kiem.tk)).theoLoai.OT_CHO_DUYET).toBe(0);
  });
});

describe('CCG loại C: trạng thái và ca biên', () => {
  test('[CCG-C-01] 5 lượt check-in đồng thời: đúng một 201, một bản ghi', async () => {
    const nv = await taoNhanVien({ coToken: true });
    const kq = await luc('2026-06-16T08:00:00', () => choToiDa(Promise.all([1, 2, 3, 4, 5].map(() => gui('/chamCong/checkIn', nv.tk)))));
    expect(maTrangThai(kq)).toEqual([201, 409, 409, 409, 409]);
    const [ds] = await pool.query('SELECT gioVao FROM banghichamcong WHERE nhanVienId = ?', [nv.id]);
    expect(ds).toEqual([{ gioVao: '08:00:00' }]);
  });

  test('[CCG-C-02] check-out khi chưa check-in 409; check-out 2 lần 409, giờ ra không đổi', async () => {
    const nv = await taoNhanVien({ coToken: true });
    expect((await luc('2026-06-16T09:00:00', () => gui('/chamCong/checkOut', nv.tk))).status).toBe(409);
    await luc('2026-06-16T08:10:00', () => gui('/chamCong/checkIn', nv.tk));
    const ra = await luc('2026-06-16T17:05:00', () => gui('/chamCong/checkOut', nv.tk));
    expect(ra.body.data).toMatchObject({ gioRa: '17:05:00', soGioLamThucTe: 7.83, soGioLamThemOT: 0, diMuon: true, veSom: false });
    expect((await luc('2026-06-16T18:00:00', () => gui('/chamCong/checkOut', nv.tk))).status).toBe(409);
    expect((await docCong(ra.body.data.id)).gioRa).toBe('17:05:00');
  });

  test('[CCG-C-03] ca qua đêm: check-out 00:30 chốt ngày hôm qua 23:59, OT chờ duyệt, vẫn check-in được ca hôm nay', async () => {
    const nv = await taoNhanVien({ coToken: true });
    const id = await chenCong(nv.id, '2026-06-15', '08:00:00', null);
    const ra = await luc('2026-06-16T00:30:00', () => gui('/chamCong/checkOut', nv.tk));
    expect(ra.status).toBe(200);
    expect(ra.body.data).toMatchObject({
      id,
      ngayChamCong: '2026-06-15',
      gioRa: '23:59:00',
      soGioLamThemOT: 6.98,
      trangThai: 'CHO_DUYET_OT',
    });
    // Điều chỉnh công ngày hôm nay cho phần sau 00:00 cho OT = 0 và chiếm mất bản ghi của ca hôm nay: không được hướng dẫn như vậy
    expect(ra.body.data.canhBao).not.toMatch(/điều chỉnh công/);
    expect((await luc('2026-06-16T08:00:00', () => gui('/chamCong/checkIn', nv.tk))).status).toBe(201);
  });

  test('[CCG-C-04] sau 06:00 không chốt được ca hôm qua nữa: 409, bản ghi hôm qua vẫn mở', async () => {
    const nv = await taoNhanVien({ coToken: true });
    const id = await chenCong(nv.id, '2026-06-15', '08:00:00', null);
    expect((await luc('2026-06-16T06:00:01', () => gui('/chamCong/checkOut', nv.tk))).status).toBe(409);
    expect((await docCong(id)).gioRa).toBeNull();
  });

  test('[CCG-C-05] check-in ngày có đơn nghỉ cả ngày 409; hai đơn nửa ngày 409; một đơn nửa ngày 201 không tính đi muộn', async () => {
    const [caNgay, haiNua, motNua] = [
      await taoNhanVien({ coToken: true }),
      await taoNhanVien({ coToken: true }),
      await taoNhanVien({ coToken: true }),
    ];
    await chenDon(caNgay.id, '2026-06-16', 1);
    await chenDon(haiNua.id, '2026-06-16', 0.5);
    await chenDon(haiNua.id, '2026-06-16', 0.5);
    await chenDon(motNua.id, '2026-06-16', 0.5);
    await luc('2026-06-16T13:00:00', async () => {
      expect((await gui('/chamCong/checkIn', caNgay.tk)).status).toBe(409);
      expect((await gui('/chamCong/checkIn', haiNua.tk)).status).toBe(409);
      const vao = await gui('/chamCong/checkIn', motNua.tk);
      expect(vao.status).toBe(201);
      expect(vao.body.data.diMuon).toBe(false);
    });
    const ra = await luc('2026-06-16T17:00:00', () => gui('/chamCong/checkOut', motNua.tk));
    expect(ra.body.data).toMatchObject({ soGioLamThucTe: 4, diMuon: false, veSom: false });
  });

  test('[CCG-C-06] check-in khi TAM_NGHI hoặc trước ngày vào làm: 409, không có bản ghi', async () => {
    const tamNghi = await taoNhanVien({ coToken: true, trangThaiLamViec: 'TAM_NGHI' });
    const chuaVao = await taoNhanVien({ coToken: true, ngayVaoLam: ngayHomNayCong(5) });
    for (const nv of [tamNghi, chuaVao]) {
      expect((await gui('/chamCong/checkIn', nv.tk)).status).toBe(409);
      expect((await pool.query('SELECT id FROM banghichamcong WHERE nhanVienId = ?', [nv.id]))[0]).toEqual([]);
    }
  });

  test('[CCG-C-07] HR xử lý thiếu check-out với khongHopLe sai kiểu ("false", 1, null): 400, không bị ghi thành 0 giờ công', async () => {
    const nv = await taoNhanVien();
    const id = await chenCong(nv.id, NGAY, '08:00:00', null);
    for (const khongHopLe of ['false', 'true', 1, null, []]) {
      expect((await xuLy(id, { gioRa: '17:00', khongHopLe, lyDo: LY_DO })).status).toBe(400);
    }
    expect((await docCong(id)).gioRa).toBeNull();
    const ok = await xuLy(id, { gioRa: '17:00', khongHopLe: false, lyDo: LY_DO });
    expect(ok.body.data).toMatchObject({ gioRa: '17:00:00', soGioLamThucTe: 8, trangThai: 'DA_DIEU_CHINH' });
  });

  test('[CCG-C-08] HR xử lý thiếu check-out: thiếu lý do / giờ ra 400, giờ ra không sau giờ vào 400, đã có giờ ra 409, hôm nay 409', async () => {
    const nv = await taoNhanVien();
    const id = await chenCong(nv.id, NGAY, '08:00:00', null);
    expect((await xuLy(id, { gioRa: '17:00' })).status).toBe(400);
    expect((await xuLy(id, { gioRa: '17:00', lyDo: '   ' })).status).toBe(400);
    expect((await xuLy(id, { lyDo: LY_DO })).status).toBe(400);
    expect((await xuLy(id, { gioRa: '08:00', lyDo: LY_DO })).status).toBe(400);
    const homNay = await chenCong(nv.id, ngayHomNay(), '00:00:01', null);
    expect((await xuLy(homNay, { gioRa: '17:00', lyDo: LY_DO })).status).toBe(409);
    expect((await xuLy(2147483647, { gioRa: '17:00', lyDo: LY_DO })).status).toBe(404);
    const khongHopLe = await xuLy(id, { khongHopLe: true, lyDo: LY_DO });
    expect(khongHopLe.body.data).toMatchObject({ gioRa: '08:00:00', soGioLamThucTe: 0, soGioLamThemOT: 0 });
    expect((await docNhatKy('XU_LY_THIEU_CHECK_OUT'))[0].chiTiet).toContain(LY_DO);
    expect((await xuLy(id, { gioRa: '17:00', lyDo: LY_DO })).status).toBe(409);
  });

  test('[CCG-C-09] HR chốt giờ ra có làm thêm: OT vẫn phải chờ quản lý duyệt', async () => {
    const nv = await taoNhanVien();
    const id = await chenCong(nv.id, NGAY, '08:00:00', null);
    const res = await xuLy(id, { gioRa: '19:00', lyDo: LY_DO });
    expect(res.body.data).toMatchObject({ soGioLamThemOT: 2, trangThai: 'CHO_DUYET_OT' });
  });

  test('[CCG-C-10] duyệt OT: thiếu / sai kiểu chapNhan 400; từ chối không lý do 400; từ chối có lý do đưa OT về 0', async () => {
    const nv = await taoNhanVien();
    const id = await chenCong(nv.id, NGAY, '08:00:00', '19:00:00');
    for (const body of [{}, { chapNhan: 'true' }, { chapNhan: 1 }, { chapNhan: false }, { chapNhan: false, lyDo: '  ' }]) {
      expect((await duyetOt(id, token.quanly, body)).status).toBe(400);
    }
    expect(await docCong(id)).toMatchObject({ trangThai: 'CHO_DUYET_OT', soGioLamThemOT: '2.00' });
    const res = await duyetOt(id, token.quanly, { chapNhan: false, lyDo: LY_DO });
    expect(res.body.data).toMatchObject({ trangThai: 'HOP_LE', soGioLamThemOT: 0, gioRa: '19:00:00' });
    expect((await docNhatKy('TU_CHOI_OT'))[0].chiTiet).toContain(LY_DO);
    expect((await duyetOt(id, token.quanly)).status).toBe(409);
  });

  test('[CCG-C-11] duyệt và từ chối cùng một OT đồng thời: đúng một 200, một 409, một nhật ký', async () => {
    const nv = await taoNhanVien();
    const id = await chenCong(nv.id, NGAY, '08:00:00', '19:00:00');
    const kq = await choToiDa(Promise.all([duyetOt(id, token.quanly), duyetOt(id, token.giamdoc, { chapNhan: false, lyDo: LY_DO })]));
    expect(maTrangThai(kq)).toEqual([200, 409]);
    expect([...(await docNhatKy('DUYET_OT')), ...(await docNhatKy('TU_CHOI_OT'))]).toHaveLength(1);
  });

  test('[CCG-C-12] duyệt OT vượt trần ngày / tháng / năm: vẫn 200, có canhBao và nhật ký; trong trần thì không cảnh báo', async () => {
    const nv = await taoNhanVien();
    const daDuyet = (ngay, gio) => chenCong(nv.id, ngay, '08:00:00', '20:00:00', { soGioLamThemOT: gio, trangThai: 'HOP_LE' });
    const trongTran = await chenCong(nv.id, '2021-06-01', '08:00:00', '21:00:00'); // đúng 4 giờ
    expect((await duyetOt(trongTran, token.quanly)).body.data.canhBao).toBeUndefined();
    const vuotNgay = await chenCong(nv.id, '2021-06-02', '08:00:00', '22:00:00'); // 5 giờ
    expect((await duyetOt(vuotNgay, token.quanly)).body.data.canhBao).toContain('trong ngày 5/4 giờ');
    for (const n of ['07', '08', '09', '10', '11', '14', '17', '18']) await daDuyet(`2021-06-${n}`, 4); // tổng tháng 41
    const vuotThang = await chenCong(nv.id, '2021-06-21', '08:00:00', '18:00:00');
    const kqThang = await duyetOt(vuotThang, token.quanly);
    expect(kqThang.status).toBe(200);
    expect(kqThang.body.data.canhBao).toContain('trong tháng 42/40 giờ');
    expect(kqThang.body.data.canhBao).not.toContain('trong ngày');
    expect((await docNhatKy('DUYET_OT')).at(-1).chiTiet).toContain('vượt trần');
    for (const n of ['05', '06', '07', '08']) await daDuyet(`2021-07-${n}`, 39.5); // tổng năm 200
    const vuotNam = await chenCong(nv.id, '2021-08-02', '08:00:00', '18:00:00');
    expect((await duyetOt(vuotNam, token.quanly)).body.data.canhBao).toContain('trong năm 201/200 giờ');
  });

  test('[CCG-C-13] OT cuối tuần dùng trần 12 giờ/ngày; từ chối OT không cảnh báo', async () => {
    const nv = await taoNhanVien();
    const t7 = await chenCong(nv.id, '2021-06-12', '08:00:00', '19:00:00'); // thứ bảy, 10 giờ
    expect((await duyetOt(t7, token.quanly)).body.data).toMatchObject({ soGioLamThemOT: 10 });
    const cn = await chenCong(nv.id, '2021-06-13', '08:00:00', '22:00:00'); // chủ nhật, 13 giờ
    expect((await duyetOt(cn, token.quanly)).body.data.canhBao).toContain('trong ngày 13/12 giờ');
    const tuChoi = await chenCong(nv.id, NGAY, '08:00:00', '23:00:00');
    expect((await duyetOt(tuChoi, token.quanly, { chapNhan: false, lyDo: LY_DO })).body.data.canhBao).toBeUndefined();
  });

  test('[CCG-C-14] lỗi ghi nhật ký khi duyệt OT / xử lý thiếu check-out: 500 và rollback', async () => {
    const nv = await taoNhanVien();
    const ot = await chenCong(nv.id, NGAY, '08:00:00', '19:00:00');
    const thieu = await chenCong(nv.id, NGAY_2, '08:00:00', null);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(nhatKyRepository, 'themNhatKy').mockRejectedValue(new Error('giả lập lỗi nhật ký'));
    expect((await duyetOt(ot, token.quanly)).status).toBe(500);
    expect((await xuLy(thieu, { gioRa: '17:00', lyDo: LY_DO })).status).toBe(500);
    expect((await docCong(ot)).trangThai).toBe('CHO_DUYET_OT');
    expect((await docCong(thieu)).gioRa).toBeNull();
  });

  test('[CCG-C-15] duyệt đơn nửa ngày sau khi đã chấm công: gỡ cờ đi muộn; hủy đơn thì tính lại đi muộn', async () => {
    const nv = await taoNhanVien();
    const id = await chenCong(nv.id, NGAY, '13:00:00', '17:00:00');
    expect((await docCong(id)).diMuon).toBe(1);
    const don = await chenDon(nv.id, NGAY, 0.5, 'CHO_DUYET');
    expect((await gui(`/donNghiPhep/${don}/duyet`, token.quanly)).status).toBe(200);
    expect(await docCong(id)).toMatchObject({ diMuon: 0, veSom: 0, soGioLamThucTe: '4.00' });
    expect((await gui(`/donNghiPhep/${don}/huyDaDuyet`, token.quanly, { lyDo: LY_DO })).status).toBe(200);
    expect((await docCong(id)).diMuon).toBe(1);
  });

  test('[CCG-C-16] hai người duyệt cùng yêu cầu đồng thời: đúng một 200, một 409, một bản ghi công', async () => {
    const nv = await taoNhanVien();
    const id = await chenYeuCau(nv.id);
    const kq = await choToiDa(
      Promise.all([gui(`/dieuChinhCong/${id}/duyet`, token.quanly), gui(`/dieuChinhCong/${id}/tuChoi`, token.hr, { lyDoTuChoi: LY_DO })]),
    );
    expect(maTrangThai(kq)).toEqual([200, 409]);
    const [cong] = await pool.query('SELECT id FROM banghichamcong WHERE nhanVienId = ?', [nv.id]);
    expect(cong).toHaveLength((await docYeuCau(id)).trangThai === 'DA_DUYET' ? 1 : 0);
  });

  test('[CCG-C-17] 12 yêu cầu của 12 người được duyệt cùng lúc: tất cả 200, backend không treo', async () => {
    const ids = [];
    for (let i = 0; i < 12; i += 1) ids.push(await chenYeuCau((await taoNhanVien()).id));
    const kq = await choToiDa(Promise.all(ids.map((id) => gui(`/dieuChinhCong/${id}/duyet`, token.hr))));
    expect(kq.map((r) => r.status)).toEqual(Array(12).fill(200));
  });

  test('[CCG-C-18] duyệt yêu cầu khi dữ liệu đã đổi: giờ ra không còn sau giờ vào 409; ngày đã có đơn nghỉ cả ngày 409', async () => {
    const nv = await taoNhanVien();
    const cong = await chenCong(nv.id, NGAY, '08:00:00', '17:00:00');
    const chiGioRa = await chenYeuCau(nv.id, { banGhiChamCongId: cong, gioVaoDeXuat: null, gioRaDeXuat: '12:00:00' });
    await pool.query("UPDATE banghichamcong SET gioVao = '13:00:00' WHERE id = ?", [cong]);
    expect((await gui(`/dieuChinhCong/${chiGioRa}/duyet`, token.quanly)).status).toBe(409);
    const ngayNghi = await chenYeuCau(nv.id, { ngayCanDieuChinh: NGAY_2 });
    await chenDon(nv.id, NGAY_2, 1);
    expect((await gui(`/dieuChinhCong/${ngayNghi}/duyet`, token.quanly)).status).toBe(409);
    for (const id of [chiGioRa, ngayNghi]) expect((await docYeuCau(id)).trangThai).toBe('CHO_DUYET');
  });

  test('[CCG-C-19] yêu cầu đã xử lý: duyệt / từ chối / hủy lại đều 409; từ chối thiếu lý do 400', async () => {
    const nv = await taoNhanVien({ coToken: true });
    const id = await chenYeuCau(nv.id);
    expect((await gui(`/dieuChinhCong/${id}/tuChoi`, token.quanly)).status).toBe(400);
    expect((await gui(`/dieuChinhCong/${id}/huy`, nv.tk)).body.data.trangThai).toBe('DA_HUY');
    expect((await gui(`/dieuChinhCong/${id}/duyet`, token.quanly)).status).toBe(409);
    expect((await gui(`/dieuChinhCong/${id}/tuChoi`, token.quanly, { lyDoTuChoi: LY_DO })).status).toBe(409);
    expect((await gui(`/dieuChinhCong/${id}/huy`, nv.tk)).status).toBe(409);
    // Hủy rồi thì gửi lại được cho cùng ngày
    expect((await guiDieuChinh(nv.tk)).status).toBe(201);
    expect((await guiDieuChinh(nv.tk)).status).toBe(409);
  });

  test('[CCG-C-20] gửi yêu cầu dữ liệu sai: không giờ nào, tương lai, trước ngày vào làm, thiếu giờ ra ngày cũ, ra trước vào, trùng giờ', async () => {
    const nv = await taoNhanVien({ coToken: true });
    await chenCong(nv.id, NGAY_2, '08:00:00', '17:00:00');
    const sai = [
      { gioVaoDeXuat: undefined, gioRaDeXuat: undefined },
      { ngayCanDieuChinh: ngayHomNayCong(1) },
      { ngayCanDieuChinh: '2018-12-28' },
      { gioRaDeXuat: undefined },
      { gioVaoDeXuat: '17:00', gioRaDeXuat: '08:00' },
      { ngayCanDieuChinh: NGAY_2 },
      { ngayCanDieuChinh: '2021-02-30' },
      { gioVaoDeXuat: '24:00' },
      { gioVaoDeXuat: ['08:00'] },
      { lyDoGiaiTrinh: '    ' },
    ];
    for (const ghiDe of sai) expect((await guiDieuChinh(nv.tk, ghiDe)).status).toBe(400);
    const homNay = await luc('2026-06-16T10:00:00', () => guiDieuChinh(nv.tk, { ngayCanDieuChinh: '2026-06-16', gioRaDeXuat: '10:01' }));
    expect(homNay.status).toBe(400);
    expect((await lay('/dieuChinhCong/cuaToi', nv.tk)).body.data.items).toEqual([]);
  });

  test('[CCG-C-21] duyệt điều chỉnh làm phát sinh OT: ngày đó chuyển CHO_DUYET_OT, chưa tính là OT đã duyệt', async () => {
    const nv = await taoNhanVien();
    const id = await chenYeuCau(nv.id, { gioRaDeXuat: '19:00:00' });
    expect((await gui(`/dieuChinhCong/${id}/duyet`, token.hr)).status).toBe(200);
    const doc = async () => (await lay(`/chamCong/bangCong/${nv.id}?thang=${THANG}`, token.quanly)).body.data;
    const truoc = await doc();
    expect(truoc.items[0].trangThai).toBe('CHO_DUYET_OT');
    expect(truoc.tongHop).toMatchObject({ tongGioLamThem: 2, tongGioLamThemDaDuyet: 0 });
    expect(truoc.tranLamThemThang).toBe(40);
    await duyetOt(truoc.items[0].id, token.quanly);
    expect((await doc()).tongHop).toMatchObject({ tongGioLamThem: 2, tongGioLamThemDaDuyet: 2 });
  });

  test('[CCG-C-22] chốt công bị chặn khi tháng còn yêu cầu, đơn nghỉ, thiếu check-out, OT chờ duyệt; sạch thì 200', async () => {
    const nv = await taoNhanVien();
    const viec = [
      ['yeucaudieuchinhchamcong', () => chenYeuCau(nv.id), /điều chỉnh công chờ duyệt/],
      ['dondexuatnghiphep', () => chenDon(nv.id, NGAY, 1, 'CHO_DUYET'), /đơn nghỉ phép chờ duyệt/],
      ['banghichamcong', () => chenCong(nv.id, NGAY, '08:00:00', null), /thiếu check-out/],
      ['banghichamcong', () => chenCong(nv.id, NGAY, '08:00:00', '19:00:00'), /OT\) chờ duyệt/],
    ];
    for (const [bang, tao, thongBao] of viec) {
      const id = await tao();
      const res = await chot();
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(thongBao);
      await pool.query(`DELETE FROM ${bang} WHERE id = ?`, [id]);
    }
    expect((await chot()).status).toBe(200);
    expect((await chot()).status).toBe(409);
    expect((await docNhatKy('CHOT_CONG_THANG')).map((d) => d.chiTiet)).toEqual([THANG]);
  });

  test('[CCG-C-23] tháng đã chốt: gửi, duyệt, từ chối, hủy, duyệt OT, xử lý thiếu check-out đều 409, dữ liệu không đổi', async () => {
    const nv = await taoNhanVien({ coToken: true });
    const yc = await chenYeuCau(nv.id);
    const ot = await chenCong(nv.id, '2021-06-17', '08:00:00', '19:00:00');
    const thieu = await chenCong(nv.id, '2021-06-18', '08:00:00', null);
    await chenChot();
    const kq = [
      await guiDieuChinh(nv.tk, { ngayCanDieuChinh: NGAY_2 }),
      await gui(`/dieuChinhCong/${yc}/duyet`, token.quanly),
      await gui(`/dieuChinhCong/${yc}/tuChoi`, token.quanly, { lyDoTuChoi: LY_DO }),
      await gui(`/dieuChinhCong/${yc}/huy`, nv.tk),
      await duyetOt(ot, token.quanly),
      await xuLy(thieu, { gioRa: '17:00', lyDo: LY_DO }),
    ];
    expect(kq.map((r) => r.status)).toEqual(Array(6).fill(409));
    expect((await docYeuCau(yc)).trangThai).toBe('CHO_DUYET');
    expect((await docCong(ot)).trangThai).toBe('CHO_DUYET_OT');
    expect((await docCong(thieu)).gioRa).toBeNull();
  });

  test('[CCG-C-24] chốt công đồng thời với gửi yêu cầu: không bao giờ vừa chốt vừa còn yêu cầu chờ duyệt', async () => {
    const nv = await taoNhanVien({ coToken: true });
    const [rChot, rGui] = await choToiDa(Promise.all([chot(), guiDieuChinh(nv.tk)]));
    expect([
      [200, 409],
      [409, 201],
    ]).toContainEqual([rChot.status, rGui.status]);
  });

  test('[CCG-C-25] mở chốt: chưa chốt 409; thiếu lý do 400 và vẫn đang chốt; có lý do 200, nhật ký ghi lý do', async () => {
    expect((await moChot({ lyDo: LY_DO })).status).toBe(409);
    await chenChot();
    for (const body of [undefined, {}, { lyDo: '   ' }, { lyDo: ['a'] }]) expect((await moChot(body)).status).toBe(400);
    const layDaChot = async () => (await lay(`/chamCong/bangCong?thang=${THANG}`, token.hr)).body.data.daChot;
    expect(await layDaChot()).toBe(true);
    expect((await moChot({ lyDo: LY_DO })).status).toBe(200);
    expect(await layDaChot()).toBe(false);
    expect((await docNhatKy('MO_CHOT_CONG_THANG'))[0].chiTiet).toBe(`${THANG} - ${LY_DO}`);
  });

  test('[CCG-C-26] mở chốt khi tháng đã có bảng lương (nháp, chờ duyệt, đã duyệt): 409', async () => {
    await chenChot();
    const bang = await chen('bangtonghopluong', { maBangLuong: maMoi('KBL'), thang: 6, nam: 2021, nguoiLapId: NV.hr });
    for (const trangThai of ['BAN_NHAP', 'CHO_DUYET', 'DA_DUYET']) {
      await pool.query('UPDATE bangtonghopluong SET trangThai = ? WHERE id = ?', [trangThai, bang]);
      expect((await moChot({ lyDo: LY_DO })).status).toBe(409);
    }
  });

  test('[CCG-C-27] tham số sai định dạng hoặc quá lớn: 400 / 404 / 409, không bao giờ 500', async () => {
    const goiSai = [
      ['/chamCong/cuaToi?thang=2021-13', 400],
      ['/chamCong/cuaToi?thang=2021-06&thang=2021-07', 400],
      ['/chamCong/bangCong?trang=0', 400],
      ['/chamCong/bangCong?tuKhoa=a&tuKhoa=b', 400],
      ['/chamCong/bangCong/99999999999', 400],
      ['/chamCong/bangCong/abc', 400],
      ['/dieuChinhCong?trangThai=PENDING', 400],
      ['/chamCong/bangCong?thang=0000-01', 400],
      ['/chamCong/cuaToi?thang=9999-12', 400],
    ];
    for (const [duongDan, ma] of goiSai) expect([duongDan, (await lay(duongDan, token.hr)).status]).toEqual([duongDan, ma]);
    for (const thang of [undefined, '2021-6', 202106, ['2021-06']]) {
      expect((await gui('/chamCong/chotCong', token.hr, { thang })).status).toBe(400);
    }
    for (const thang of ['0000-01', '2018-01', ngayHomNay().slice(0, 7), '9999-12']) expect((await chot(thang)).status).toBe(409);
  });

  test('[CCG-C-28] chuông OT chờ duyệt: đúng phạm vi, mở tháng cũ nhất, bỏ OT của chính mình, duyệt xong thì giảm', async () => {
    const truoc = {};
    for (const ten of ['quanly', 'quanly2', 'giamdoc']) truoc[ten] = (await docChuong(token[ten])).theoLoai.OT_CHO_DUYET;
    const nv = await taoNhanVien();
    const id = await chenCong(nv.id, NGAY, '08:00:00', '19:00:00');
    await chenCong(NV.quanly, NGAY, '08:00:00', '19:00:00');
    await chenCong(NV.giamdoc, NGAY, '08:00:00', '19:00:00');
    const ql = await docChuong(token.quanly);
    expect(ql.theoLoai.OT_CHO_DUYET).toBe(truoc.quanly + 1);
    expect(ql.items.find((m) => m.loai === 'OT_CHO_DUYET').duongDan).toBe(`/chamCong/bangCong?thang=${THANG}`);
    expect((await docChuong(token.quanly2)).theoLoai.OT_CHO_DUYET).toBe(truoc.quanly2);
    expect((await docChuong(token.giamdoc)).theoLoai.OT_CHO_DUYET).toBe(truoc.giamdoc + 2);
    for (const ten of ['hr', 'nhanvien', 'admin']) expect((await docChuong(token[ten])).theoLoai.OT_CHO_DUYET).toBeUndefined();
    await duyetOt(id, token.quanly);
    expect((await docChuong(token.quanly)).theoLoai.OT_CHO_DUYET).toBe(truoc.quanly);
  });

  test('[CCG-C-30] 20 người check-in cùng lúc đầu ca: tất cả 201, không ai bị báo "dữ liệu đang được cập nhật"', async () => {
    const ds = [];
    for (let i = 0; i < 20; i += 1) ds.push(await taoNhanVien({ coToken: true }));
    const kq = await luc('2026-06-16T08:00:00', () => choToiDa(Promise.all(ds.map((nv) => gui('/chamCong/checkIn', nv.tk)))));
    expect(kq.map((r) => r.status)).toEqual(Array(20).fill(201));
  });

  test('[CCG-C-31] mở chốt công đồng thời với lập bảng lương: không bao giờ vừa mở chốt vừa có bảng lương', async () => {
    await taoNhanVien();
    for (let lan = 0; lan < 5; lan += 1) {
      const idChot = await chenChot();
      const [rMo, rLap] = await choToiDa(Promise.all([moChot({ lyDo: LY_DO }), gui('/bangLuong', token.hr2, { thang: THANG })]));
      expect([
        [200, 409],
        [409, 201],
      ]).toContainEqual([rMo.status, rLap.status]);
      await pool.query('DELETE FROM bangtonghopluong WHERE id > ?', [maxId.bangtonghopluong]);
      await pool.query('DELETE FROM nhatkyhethong WHERE id >= ?', [idChot]);
    }
  });

  test('[CCG-C-32] cờ duocDuyetOt / duocXuLyThieuCheckOut khớp kết quả API theo vai trò; tháng đã chốt thì tắt hết', async () => {
    const kiem = await taoNhanVien({ vaiTro: ['HR', 'quanLy', 'nhanVien'], coToken: true });
    const nv = await taoNhanVien();
    const layCo = async (nhanVienId, tk) => (await lay(`/chamCong/bangCong/${nhanVienId}?thang=${THANG}`, tk)).body.data.items;
    const cacCa = [
      [nv.id, token.quanly, true, false],
      [nv.id, token.giamdoc, true, false],
      [nv.id, token.hr, false, true],
      [nv.id, kiem.tk, false, true],
      [NV.quanly, token.quanly, false, false],
      [NV.giamdoc, token.giamdoc, false, false],
      [NV.hr, token.hr, false, false],
    ];
    for (const [id, tk, duyet, xuLyDuoc] of cacCa) {
      const ot = await chenCong(id, NGAY, '08:00:00', '19:00:00');
      const thieu = await chenCong(id, NGAY_2, '08:00:00', null);
      const [dongOt, dongThieu] = await layCo(id, tk);
      expect([dongOt.duocDuyetOt, dongThieu.duocXuLyThieuCheckOut]).toEqual([duyet, xuLyDuoc]);
      expect([dongOt.duocXuLyThieuCheckOut, dongThieu.duocDuyetOt]).toEqual([false, false]);
      expect((await duyetOt(ot, tk)).status).toBe(duyet ? 200 : 403);
      expect((await xuLy(thieu, { gioRa: '17:00', lyDo: LY_DO }, tk)).status).toBe(xuLyDuoc ? 200 : 403);
      await pool.query('DELETE FROM banghichamcong WHERE id IN (?)', [[ot, thieu]]);
    }
    await chenCong(nv.id, NGAY, '08:00:00', '19:00:00');
    await chenChot();
    expect((await layCo(nv.id, token.quanly))[0].duocDuyetOt).toBe(false);
  });

  test('[CCG-C-33] OT bị từ chối: nhân viên thấy lý do trong lịch công; được duyệt điều chỉnh lại thì hết', async () => {
    const nv = await taoNhanVien({ coToken: true });
    const lyDo = 'Chưa đăng ký (trước 16:00). Lần sau báo trước';
    const id = await chenCong(nv.id, NGAY, '08:00:00', '19:00:00');
    await chenCong(nv.id, NGAY_2, '08:00:00', '17:00:00');
    await duyetOt(id, token.quanly, { chapNhan: false, lyDo });
    const layCong = async () => (await lay(`/chamCong/cuaToi?thang=${THANG}`, nv.tk)).body.data.items;
    const [tuChoi, binhThuong] = await layCong();
    expect(tuChoi).toMatchObject({ soGioLamThemOT: 0, lyDoTuChoiOt: lyDo });
    expect(binhThuong.lyDoTuChoiOt).toBeUndefined();
    const yc = await guiDieuChinh(nv.tk, { gioVaoDeXuat: undefined, gioRaDeXuat: '17:00' });
    expect((await gui(`/dieuChinhCong/${yc.body.data.id}/duyet`, token.quanly)).status).toBe(200);
    expect((await layCong())[0].lyDoTuChoiOt).toBeUndefined();
  });

  test('[CCG-C-29] nhân viên TAM_NGHI: gửi điều chỉnh cho ngày đã làm 201, cho ngày từ lúc nghỉ trở đi 409', async () => {
    const nv = await taoNhanVien({ coToken: true });
    const doi = await gui(`/nhanVien/${nv.id}/doiTrangThai`, token.hr, { trangThaiLamViec: 'TAM_NGHI', lyDo: LY_DO });
    expect(doi.status).toBe(200);
    await pool.query("UPDATE nhatkyhethong SET thoiGianTao = '2021-06-16 09:00:00' WHERE id > ? AND hanhDong = 'DOI_TRANG_THAI_LAM_VIEC'", [
      maxId.nhatkyhethong,
    ]);
    expect((await guiDieuChinh(nv.tk)).status).toBe(201);
    expect((await guiDieuChinh(nv.tk, { ngayCanDieuChinh: NGAY_2 })).status).toBe(409);
  });
});

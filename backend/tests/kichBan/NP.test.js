// Kịch bản kiểm thử module Nghỉ phép (docs/kich-ban-kiem-thu/NP.md), loại B, C, E.
// Đóng vai tài khoản seed (database/seed.sql, mật khẩu MatKhau@123):
//   NV0002 giamdoc, NV0003 quanly (trưởng PKT, có phòng con PKT-PT), NV0004 hr, NV0005 nhanvien / NV0006 nhanvien2
//   (PKT-PT), NV0008 giamdoc2, NV0009 quanly2 (trưởng PKD).
// Dữ liệu ngày:
//   - Đơn chèn thẳng bằng SQL (để kiểm duyệt/hủy) dùng năm cô lập 2031.
//   - Đơn tạo qua API bị giới hạn "bắt đầu trong vòng 365 ngày tới" nên không dùng được 2031; dùng năm 2024
//     (sau ngày vào làm NV0005 2024-06-03, ngoài khoảng quỹ/đơn/chốt công của seed: seed chỉ có năm hiện tại ± 1).
// Mỗi test tự tạo, tự dọn (MAX(id) + AUTO_INCREMENT); mọi thay đổi tạm trên seed trả lại trong finally/afterEach.
const request = require('supertest');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const nghiPhepRepository = require('../../src/repositories/nghiPhepRepository');
const nghiPhepService = require('../../src/services/nghiPhepService');
const LoiUngDung = require('../../src/utils/LoiUngDung');
const { THAM_SO_NGHI_PHEP } = require('../../src/config/thamSoNghiepVu');
const { tinhSoNgayNghi, tinhSoNgayPhepNam } = require('../../src/utils/tinhNgayNghi');

jest.setTimeout(30000);

const MAT_KHAU = 'MatKhau@123';
const NV = { giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5, nhanvien2: 6, giamdoc2: 8, quanly2: 9 };
const ND_GIAMDOC2 = 8;
const LOAI = { PHEP_NAM: 1, OM_DAU: 2, KHONG_LUONG: 5 };
const PB = { PKT: 3, PKT_PT: 4, PKD: 5 };
const CDPB_PKT_PT = 5;
const CDPB_PKD = 8;
const LY_DO = 'Giải quyết việc gia đình';

const token = {};
let anhChup;
let mocNhatKy;
let demMa = 0;

const homNay = () => new Date().toLocaleDateString('sv-SE');
function congNgayTuHomNay(soNgay) {
  const d = new Date();
  d.setDate(d.getDate() + soNgay);
  return d.toLocaleDateString('sv-SE');
}

const dangNhap = (tenDangNhap, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

// Chèn đơn trực tiếp (tiền điều kiện); số ngày tính đúng như service (bỏ T7/CN/lễ)
async function chenDon({
  nhanVienId = NV.nhanvien,
  loai = LOAI.PHEP_NAM,
  tu,
  den = tu,
  nuaNgay = false,
  trangThai = 'CHO_DUYET',
  nguoiDuyetId = null,
}) {
  demMa += 1;
  const soNgay = tinhSoNgayNghi(tu, den, nuaNgay);
  const [kq] = await pool.execute(
    `INSERT INTO dondexuatnghiphep (maDon, nhanVienId, loaiNghiPhepId, ngayBatDau, ngayKetThuc, soNgayNghi, lyDo, trangThai, nguoiDuyetId)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [`QANPKB-${Date.now() % 100000}-${demMa}`, nhanVienId, loai, tu, den, soNgay, LY_DO, trangThai, nguoiDuyetId],
  );
  return { id: kq.insertId, soNgay };
}
async function chenQuy(nhanVienId, nam, tong = 12, daNghi = 0) {
  const [kq] = await pool.execute('INSERT INTO quyngayphep (nhanVienId, namHieuLuc, tongSoNgayPhep, soNgayDaNghi) VALUES (?, ?, ?, ?)', [
    nhanVienId,
    nam,
    tong,
    daNghi,
  ]);
  return kq.insertId;
}
async function layQuy(id) {
  const [[d]] = await pool.execute('SELECT tongSoNgayPhep, soNgayDaNghi FROM quyngayphep WHERE id = ?', [id]);
  return { tong: Number(d.tongSoNgayPhep), daNghi: Number(d.soNgayDaNghi) };
}
async function layDon(id) {
  const [[d]] = await pool.execute('SELECT trangThai, nguoiDuyetId FROM dondexuatnghiphep WHERE id = ?', [id]);
  return d;
}
async function layNhatKy(hanhDong) {
  const [d] = await pool.execute('SELECT nguoiDungId, chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = ? ORDER BY id', [
    mocNhatKy,
    hanhDong,
  ]);
  return d;
}
async function chenChot(thang) {
  await pool.execute("INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (4, 'CHOT_CONG_THANG', ?)", [thang]);
}
const taoDonApi = (tk, body = {}) =>
  goi('post', '/donNghiPhep', tk).send({
    loaiNghiPhepId: LOAI.PHEP_NAM,
    ngayBatDau: '2024-10-07',
    ngayKetThuc: '2024-10-08',
    lyDo: LY_DO,
    ...body,
  });
const duyet = (tk, id) => goi('post', `/donNghiPhep/${id}/duyet`, tk).send({});
const tuChoi = (tk, id) => goi('post', `/donNghiPhep/${id}/tuChoi`, tk).send({ lyDoTuChoi: 'Không phù hợp kế hoạch' });
const huyDaDuyet = (tk, id) => goi('post', `/donNghiPhep/${id}/huyDaDuyet`, tk).send({ lyDo: 'Nhân viên đi làm lại' });

// Phòng ban hiện tại của các nhân viên
async function layPhongBanCua(cacNhanVienId) {
  if (!cacNhanVienId.length) return [];
  const [d] = await pool.query(
    `SELECT DISTINCT cdpb.phongBanId FROM nhanvien nv JOIN chucdanhphongban cdpb ON cdpb.id = nv.chucDanhPhongBanId WHERE nv.id IN (?)`,
    [cacNhanVienId],
  );
  return d.map((x) => x.phongBanId);
}

const BANG_DAT_LAI = ['dondexuatnghiphep', 'quyngayphep', 'loainghiphep', 'banghichamcong', 'nhanvien', 'nguoidung', 'nhatkyhethong'];

beforeAll(async () => {
  const lay = async (bang) => (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
  anhChup = {
    maxDon: await lay('dondexuatnghiphep'),
    maxQuy: await lay('quyngayphep'),
    maxLoai: await lay('loainghiphep'),
    maxCc: await lay('banghichamcong'),
    maxNv: await lay('nhanvien'),
    maxNd: await lay('nguoidung'),
    maxNk: await lay('nhatkyhethong'),
    loai: (await pool.query('SELECT * FROM loainghiphep'))[0],
    quy: (await pool.query('SELECT id, tongSoNgayPhep, soNgayDaNghi FROM quyngayphep'))[0],
    nv: (await pool.query('SELECT id, trangThaiLamViec, chucDanhPhongBanId FROM nhanvien'))[0],
    nd: (await pool.query('SELECT id, trangThai FROM nguoidung'))[0],
    pb: (await pool.query('SELECT id, truongBoPhanId FROM phongban'))[0],
    don: (await pool.query('SELECT id, trangThai, nguoiDuyetId FROM dondexuatnghiphep'))[0],
  };
  for (const ten of ['giamdoc', 'quanly', 'quanly2', 'hr', 'nhanvien']) {
    const res = await dangNhap(ten);
    expect(res.status).toBe(200);
    token[ten] = res.body.data.token;
  }
});

beforeEach(async () => {
  const [[m]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong');
  mocNhatKy = m.m;
});

afterEach(async () => {
  jest.restoreAllMocks();
  await pool.execute('DELETE FROM dondexuatnghiphep WHERE id > ?', [anhChup.maxDon]);
  await pool.execute('DELETE FROM quyngayphep WHERE id > ?', [anhChup.maxQuy]);
  await pool.execute('DELETE FROM banghichamcong WHERE id > ?', [anhChup.maxCc]);
  await pool.execute('DELETE FROM loainghiphep WHERE id > ?', [anhChup.maxLoai]);
  for (const l of anhChup.loai) {
    await pool.execute(
      'UPDATE loainghiphep SET tenLoai = ?, soNgayToiDa = ?, coLuong = ?, truVaoQuyPhepNam = ?, moTa = ?, trangThai = ? WHERE id = ?',
      [l.tenLoai, l.soNgayToiDa, l.coLuong, l.truVaoQuyPhepNam, l.moTa, l.trangThai, l.id],
    );
  }
  for (const q of anhChup.quy) {
    await pool.execute('UPDATE quyngayphep SET tongSoNgayPhep = ?, soNgayDaNghi = ? WHERE id = ?', [
      q.tongSoNgayPhep,
      q.soNgayDaNghi,
      q.id,
    ]);
  }
  for (const d of anhChup.don) {
    await pool.execute('UPDATE dondexuatnghiphep SET trangThai = ?, nguoiDuyetId = ? WHERE id = ?', [d.trangThai, d.nguoiDuyetId, d.id]);
  }
  for (const nv of anhChup.nv) {
    await pool.execute('UPDATE nhanvien SET trangThaiLamViec = ?, chucDanhPhongBanId = ? WHERE id = ?', [
      nv.trangThaiLamViec,
      nv.chucDanhPhongBanId,
      nv.id,
    ]);
  }
  for (const nd of anhChup.nd) await pool.execute('UPDATE nguoidung SET trangThai = ? WHERE id = ?', [nd.trangThai, nd.id]);
  for (const pb of anhChup.pb) await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [pb.truongBoPhanId, pb.id]);
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
  await pool.execute('DELETE FROM quyngayphep WHERE nhanVienId > ?', [anhChup.maxNv]);
  await pool.execute('DELETE FROM nhanvien WHERE id > ?', [anhChup.maxNv]);
  await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anhChup.maxNd]);
  await pool.execute('DELETE FROM nguoidung WHERE id > ?', [anhChup.maxNd]);
  for (const bang of BANG_DAT_LAI) await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
});

afterAll(async () => {
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [anhChup.maxNk]);
  for (const bang of BANG_DAT_LAI) await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
  await pool.end();
});

// ===================== B. Phạm vi dữ liệu / IDOR =====================
describe('NP loại B: phạm vi dữ liệu', () => {
  test('[NP-B-01] nhanvien hủy đơn CHO_DUYET của nhanvien2 → 404, đơn không đổi', async () => {
    const don = await chenDon({ nhanVienId: NV.nhanvien2, loai: LOAI.KHONG_LUONG, tu: '2031-03-03' });
    const res = await goi('post', `/donNghiPhep/${don.id}/huy`, token.nhanvien).send({});
    expect([403, 404]).toContain(res.status);
    expect((await layDon(don.id)).trangThai).toBe('CHO_DUYET');
    expect(await layNhatKy('HUY_DON_NGHI_PHEP')).toHaveLength(0);
  });

  test('[NP-B-02] nhanvien xem quỹ kèm ?nhanVienId=6 → chỉ trả quỹ của NV0005', async () => {
    const res = await goi('get', `/quyPhep/cuaToi?nhanVienId=${NV.nhanvien2}`, token.nhanvien);
    expect(res.status).toBe(200);
    expect(res.body.data.quy).not.toBeNull();
    expect(res.body.data.quy.nhanVienId).toBe(NV.nhanvien);
  });

  test('[NP-B-03] quanly2 (PKD) duyệt đơn của nhanvien (PKT-PT) → 404, đơn vẫn CHO_DUYET', async () => {
    const don = await chenDon({ loai: LOAI.KHONG_LUONG, tu: '2031-03-03' });
    const res = await duyet(token.quanly2, don.id);
    expect(res.status).toBe(404);
    expect((await layDon(don.id)).trangThai).toBe('CHO_DUYET');
  });

  test('[NP-B-04] quanly (PKT) duyệt đơn PHEP_NAM của nhân viên phòng con PKT-PT → 200, quỹ cộng đúng, có nhật ký', async () => {
    const quyId = await chenQuy(NV.nhanvien, 2031);
    const don = await chenDon({ tu: '2031-03-03', den: '2031-03-04' });
    expect(don.soNgay).toBe(2);
    const res = await duyet(token.quanly, don.id);
    expect(res.status).toBe(200);
    expect(await layDon(don.id)).toEqual({ trangThai: 'DA_DUYET', nguoiDuyetId: NV.quanly });
    expect((await layQuy(quyId)).daNghi).toBe(2);
    const nk = await layNhatKy('DUYET_DON_NGHI_PHEP');
    expect(nk).toHaveLength(1);
    expect(nk[0].nguoiDungId).toBe(3);
  });

  test('[NP-B-05] quanly xem danh sách đơn, lịch nghỉ, quỹ → chỉ nhân viên PKT/PKT-PT, không có PKD', async () => {
    await chenDon({ nhanVienId: NV.quanly2, loai: LOAI.KHONG_LUONG, tu: '2031-03-03' }); // đơn PKD làm mồi
    await chenDon({ loai: LOAI.KHONG_LUONG, tu: '2031-03-05' });
    const hopLe = [PB.PKT, PB.PKT_PT];

    const ds = await goi('get', '/donNghiPhep?kichThuoc=100', token.quanly);
    expect(ds.status).toBe(200);
    expect(ds.body.data.items.length).toBeGreaterThan(0);
    for (const pb of await layPhongBanCua(ds.body.data.items.map((d) => d.nhanVienId))) expect(hopLe).toContain(pb);

    const lich = await goi('get', '/donNghiPhep/lich?thang=2031-03', token.quanly);
    expect(lich.status).toBe(200);
    expect(lich.body.data.items.length).toBeGreaterThan(0);
    const idsLich = lich.body.data.items.map((d) => d.nhanVienId);
    expect(idsLich).not.toContain(NV.quanly2);
    for (const pb of await layPhongBanCua(idsLich)) expect(hopLe).toContain(pb);

    const quy = await goi('get', '/quyPhep?kichThuoc=100', token.quanly);
    expect(quy.status).toBe(200);
    expect(quy.body.data.items.length).toBeGreaterThan(0);
    for (const pb of await layPhongBanCua(quy.body.data.items.map((q) => q.nhanVienId))) expect(hopLe).toContain(pb);
  });

  test('[NP-B-06] quanly hủy đơn đã duyệt do giamdoc duyệt → 403', async () => {
    const don = await chenDon({ loai: LOAI.KHONG_LUONG, tu: '2031-03-03', trangThai: 'DA_DUYET', nguoiDuyetId: NV.giamdoc });
    const res = await huyDaDuyet(token.quanly, don.id);
    expect(res.status).toBe(403);
    expect(res.body.maLoi).toBeUndefined();
    expect((await layDon(don.id)).trangThai).toBe('DA_DUYET');
  });

  test('[NP-B-07] quanly tự duyệt đơn của mình → 403; người duyệt dự kiến là Ban Giám đốc, giamdoc duyệt được', async () => {
    const don = await chenDon({ nhanVienId: NV.quanly, loai: LOAI.KHONG_LUONG, tu: '2031-03-03' });
    const res = await duyet(token.quanly, don.id);
    expect([403, 404]).toContain(res.status);
    expect((await layDon(don.id)).trangThai).toBe('CHO_DUYET');

    const cuaToi = await goi('get', '/donNghiPhep/cuaToi?trangThai=CHO_DUYET&kichThuoc=100', token.quanly);
    const dong = cuaToi.body.data.items.find((d) => d.id === don.id);
    expect(dong.nguoiDuyetDuKien.loai).toBe('GIAM_DOC');

    expect((await duyet(token.giamdoc, don.id)).status).toBe(200);
    expect((await layDon(don.id)).trangThai).toBe('DA_DUYET');
  });

  test('[NP-B-09] giamdoc tự duyệt đơn của mình khi giamdoc2 đang hoạt động → bị chặn', async () => {
    const don = await chenDon({ nhanVienId: NV.giamdoc, loai: LOAI.KHONG_LUONG, tu: '2031-03-03' });
    const res = await duyet(token.giamdoc, don.id);
    expect(res.status).toBe(403);
    expect((await layDon(don.id)).trangThai).toBe('CHO_DUYET');
  });

  test('[NP-B-10] giamdoc2 bị khóa tạm → giamdoc tự duyệt đơn của mình 200 + nhật ký ghi "tự duyệt"', async () => {
    const don = await chenDon({ nhanVienId: NV.giamdoc, loai: LOAI.KHONG_LUONG, tu: '2031-03-03' });
    try {
      await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = ?", [ND_GIAMDOC2]);
      const res = await duyet(token.giamdoc, don.id);
      expect(res.status).toBe(200);
      expect(await layDon(don.id)).toEqual({ trangThai: 'DA_DUYET', nguoiDuyetId: NV.giamdoc });
      const nk = await layNhatKy('DUYET_DON_NGHI_PHEP');
      expect(nk).toHaveLength(1);
      expect(nk[0].chiTiet).toMatch(/tự duyệt/);
    } finally {
      await pool.execute("UPDATE nguoidung SET trangThai = 'DANG_HOAT_DONG' WHERE id = ?", [ND_GIAMDOC2]);
    }
  });

  test('[NP-B-11] NV0005 tạm làm trưởng PKT-PT tạo đơn → người duyệt là quanly (trưởng phòng cha)', async () => {
    try {
      await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [NV.nhanvien, PB.PKT_PT]);
      const res = await taoDonApi(token.nhanvien, {
        loaiNghiPhepId: LOAI.KHONG_LUONG,
        ngayBatDau: '2024-10-07',
        ngayKetThuc: '2024-10-07',
      });
      expect(res.status).toBe(201);
      expect(res.body.data.nguoiDuyetDuKien).toMatchObject({ loai: 'TRUONG_BO_PHAN', nhanVienId: NV.quanly });
    } finally {
      await pool.execute('UPDATE phongban SET truongBoPhanId = NULL WHERE id = ?', [PB.PKT_PT]);
    }
  });

  test('[NP-B-12] quanly2 (PKD) hủy đơn DA_DUYET của nhanvien (PKT-PT) → 404, quỹ không đổi', async () => {
    const quyId = await chenQuy(NV.nhanvien, 2031, 12, 2);
    const don = await chenDon({ tu: '2031-03-03', den: '2031-03-04', trangThai: 'DA_DUYET', nguoiDuyetId: NV.quanly });
    const res = await huyDaDuyet(token.quanly2, don.id);
    expect(res.status).toBe(404);
    expect((await layDon(don.id)).trangThai).toBe('DA_DUYET');
    expect((await layQuy(quyId)).daNghi).toBe(2);
  });

  test('[NP-B-13] quanly2 xem hạn mức đơn của nhân viên phòng khác → 404, không lộ quỹ', async () => {
    const don = await chenDon({ loai: LOAI.KHONG_LUONG, tu: '2031-03-03' });
    const res = await goi('get', `/donNghiPhep/${don.id}/hanMuc`, token.quanly2);
    expect(res.status).toBe(404);
    expect(res.body.data).toBeNull();
  });

  test('[NP-B-14] quanly lọc ?phongBanId=<PKD> → rỗng', async () => {
    await chenDon({ nhanVienId: NV.quanly2, loai: LOAI.KHONG_LUONG, tu: '2031-03-03' });
    const res = await goi('get', `/donNghiPhep?phongBanId=${PB.PKD}`, token.quanly);
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(0);
    expect(res.body.data.phanTrang.tongSo).toBe(0);
  });

  test('[NP-B-15] hr sửa quỹ phép của chính mình → 403, quỹ không đổi', async () => {
    const [[quy]] = await pool.execute('SELECT id, tongSoNgayPhep FROM quyngayphep WHERE nhanVienId = ? ORDER BY id LIMIT 1', [NV.hr]);
    const res = await goi('patch', `/quyPhep/${quy.id}`, token.hr).send({ tongSoNgayPhep: Number(quy.tongSoNgayPhep) + 1 });
    expect(res.status).toBe(403);
    expect((await layQuy(quy.id)).tong).toBe(Number(quy.tongSoNgayPhep));
  });

  test('[NP-B-16] nhanvien gửi đơn rồi bị điều chuyển sang PKD → quanly duyệt bị chặn', async () => {
    const don = await chenDon({ loai: LOAI.KHONG_LUONG, tu: '2031-03-03' });
    try {
      await pool.execute('UPDATE nhanvien SET chucDanhPhongBanId = ? WHERE id = ?', [CDPB_PKD, NV.nhanvien]);
      const res = await duyet(token.quanly, don.id);
      expect([403, 404]).toContain(res.status);
      expect((await layDon(don.id)).trangThai).toBe('CHO_DUYET');
    } finally {
      await pool.execute('UPDATE nhanvien SET chucDanhPhongBanId = ? WHERE id = ?', [CDPB_PKT_PT, NV.nhanvien]);
    }
  });
});

// ===================== C. Trạng thái & ca biên =====================
describe('NP loại C: trạng thái và ca biên', () => {
  test('[NP-C-01] quanly duyệt lại đơn DA_DUYET / TU_CHOI / DA_HUY → 409, trạng thái và quỹ không đổi', async () => {
    const quyId = await chenQuy(NV.nhanvien, 2031, 12, 1);
    const cacDon = [
      await chenDon({ tu: '2031-03-03', trangThai: 'DA_DUYET', nguoiDuyetId: NV.quanly }),
      await chenDon({ tu: '2031-03-04', trangThai: 'TU_CHOI', nguoiDuyetId: NV.quanly }),
      await chenDon({ tu: '2031-03-05', trangThai: 'DA_HUY' }),
    ];
    const trangThaiCu = ['DA_DUYET', 'TU_CHOI', 'DA_HUY'];
    for (const [i, don] of cacDon.entries()) {
      const res = await duyet(token.quanly, don.id);
      expect(res.status).toBe(409);
      expect((await layDon(don.id)).trangThai).toBe(trangThaiCu[i]);
    }
    expect((await layQuy(quyId)).daNghi).toBe(1);
  });

  test('[NP-C-02] nhanvien tự hủy đơn của mình đã DA_DUYET → 409', async () => {
    const don = await chenDon({ loai: LOAI.KHONG_LUONG, tu: '2031-03-03', trangThai: 'DA_DUYET', nguoiDuyetId: NV.quanly });
    const res = await goi('post', `/donNghiPhep/${don.id}/huy`, token.nhanvien).send({});
    expect(res.status).toBe(409);
    expect((await layDon(don.id)).trangThai).toBe('DA_DUYET');
  });

  test('[NP-C-03] 2 request duyệt đồng thời cùng một đơn → đúng một 200, một 409; quỹ cộng một lần', async () => {
    const quyId = await chenQuy(NV.nhanvien, 2031);
    const don = await chenDon({ tu: '2031-03-03', den: '2031-03-04' });
    const kq = await Promise.all([duyet(token.quanly, don.id), duyet(token.quanly, don.id)]);
    expect(kq.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await layQuy(quyId)).daNghi).toBe(2);
    expect(await layNhatKy('DUYET_DON_NGHI_PHEP')).toHaveLength(1);
  });

  test('[NP-C-04] 2 đơn hợp lệ, quỹ bị hạ còn 3 ngày, duyệt đồng thời → đúng một đơn được duyệt', async () => {
    const quyId = await chenQuy(NV.nhanvien, 2031);
    const a = await chenDon({ tu: '2031-03-03', den: '2031-03-04' });
    const b = await chenDon({ tu: '2031-03-05', den: '2031-03-06' });
    try {
      await pool.execute('UPDATE quyngayphep SET tongSoNgayPhep = 3 WHERE id = ?', [quyId]);
      const kq = await Promise.all([duyet(token.quanly, a.id), duyet(token.quanly, b.id)]);
      expect(kq.map((r) => r.status).sort()).toEqual([200, 409]);
      const trangThai = [(await layDon(a.id)).trangThai, (await layDon(b.id)).trangThai].sort();
      expect(trangThai).toEqual(['CHO_DUYET', 'DA_DUYET']);
      expect((await layQuy(quyId)).daNghi).toBe(2);
    } finally {
      await pool.execute('UPDATE quyngayphep SET tongSoNgayPhep = 12 WHERE id = ?', [quyId]);
    }
  });

  test('[NP-C-05] lỗi sau UPDATE đơn khi duyệt → 500, rollback: đơn vẫn CHO_DUYET, quỹ không đổi', async () => {
    const quyId = await chenQuy(NV.nhanvien, 2031);
    const don = await chenDon({ tu: '2031-03-03', den: '2031-03-04' });
    const goc = nghiPhepRepository.capNhatTrangThaiDon;
    jest.spyOn(nghiPhepRepository, 'capNhatTrangThaiDon').mockImplementation(async (...thamSo) => {
      await goc(...thamSo);
      throw new Error('Giả lập lỗi CSDL sau khi cập nhật đơn');
    });
    jest.spyOn(console, 'error').mockImplementation(() => {}); // lỗi giả lập được middleware ghi log
    const res = await duyet(token.quanly, don.id);
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(await layDon(don.id)).toEqual({ trangThai: 'CHO_DUYET', nguoiDuyetId: null });
    expect((await layQuy(quyId)).daNghi).toBe(0);
    expect(await layNhatKy('DUYET_DON_NGHI_PHEP')).toHaveLength(0);
  });

  test('[NP-C-06] tạo đơn: vượt quỹ 409 / trùng ngày 409 / vắt năm 400 / toàn T7-CN 400 / nửa ngày khác ngày 400', async () => {
    const quyId = await chenQuy(NV.nhanvien, 2024, 2);
    const vuot = await taoDonApi(token.nhanvien, { ngayBatDau: '2024-10-07', ngayKetThuc: '2024-10-09' });
    expect(vuot.status).toBe(409);

    await pool.execute('UPDATE quyngayphep SET tongSoNgayPhep = 12 WHERE id = ?', [quyId]);
    expect((await taoDonApi(token.nhanvien)).status).toBe(201);
    const trung = await taoDonApi(token.nhanvien, { ngayBatDau: '2024-10-08', ngayKetThuc: '2024-10-09' });
    expect(trung.status).toBe(409);

    const vatNam = await taoDonApi(token.nhanvien, { ngayBatDau: '2024-12-30', ngayKetThuc: '2025-01-02' });
    expect(vatNam.status).toBe(400);
    const cuoiTuan = await taoDonApi(token.nhanvien, { ngayBatDau: '2024-10-05', ngayKetThuc: '2024-10-06' });
    expect(cuoiTuan.status).toBe(400);
    const nuaNgay = await taoDonApi(token.nhanvien, { ngayBatDau: '2024-10-14', ngayKetThuc: '2024-10-15', nuaNgay: true });
    expect(nuaNgay.status).toBe(400);

    const [d] = await pool.execute('SELECT COUNT(*) AS n FROM dondexuatnghiphep WHERE id > ?', [anhChup.maxDon]);
    expect(Number(d[0].n)).toBe(1);
  });

  test('[NP-C-07] tháng đã chốt công: tạo, duyệt, từ chối, hủy đơn trong tháng đó → 409', async () => {
    await chenQuy(NV.nhanvien, 2024);
    await chenChot('2024-11');
    const tao = await taoDonApi(token.nhanvien, { ngayBatDau: '2024-11-04', ngayKetThuc: '2024-11-04' });
    expect(tao.status).toBe(409);

    const d1 = await chenDon({ tu: '2024-11-05' });
    const d2 = await chenDon({ tu: '2024-11-06' });
    const d3 = await chenDon({ tu: '2024-11-07' });
    expect((await duyet(token.quanly, d1.id)).status).toBe(409);
    expect((await tuChoi(token.quanly, d2.id)).status).toBe(409);
    expect((await goi('post', `/donNghiPhep/${d3.id}/huy`, token.nhanvien).send({})).status).toBe(409);
    for (const d of [d1, d2, d3]) expect((await layDon(d.id)).trangThai).toBe('CHO_DUYET');
  });

  test('[NP-C-08] hr chốt công tháng còn đơn CHO_DUYET → 409, không ghi chốt', async () => {
    const don = await chenDon({ loai: LOAI.KHONG_LUONG, tu: '2024-10-07' });
    const res = await goi('post', '/chamCong/chotCong', token.hr).send({ thang: '2024-10' });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/đơn nghỉ phép chờ duyệt/);
    expect((await layDon(don.id)).trangThai).toBe('CHO_DUYET');
    expect(await layNhatKy('CHOT_CONG_THANG')).toHaveLength(0);
  });

  test('[NP-C-09] hr hủy đơn DA_DUYET trong tháng đã chốt → 409, quỹ không hoàn', async () => {
    const quyId = await chenQuy(NV.nhanvien, 2031, 12, 2);
    const don = await chenDon({ tu: '2031-06-02', den: '2031-06-03', trangThai: 'DA_DUYET', nguoiDuyetId: NV.quanly });
    await chenChot('2031-06');
    const res = await huyDaDuyet(token.hr, don.id);
    expect(res.status).toBe(409);
    expect((await layDon(don.id)).trangThai).toBe('DA_DUYET');
    expect((await layQuy(quyId)).daNghi).toBe(2);
    expect(await layNhatKy('HUY_DON_NGHI_PHEP_DA_DUYET')).toHaveLength(0);
  });

  test('[NP-C-10] đơn dài hơn soNgayChuyenGiamDoc: quanly bị chặn, giamdoc duyệt 200', async () => {
    const quyId = await chenQuy(NV.nhanvien, 2031);
    const don = await chenDon({ tu: '2031-03-10', den: '2031-03-17' });
    expect(don.soNgay).toBeGreaterThan(THAM_SO_NGHI_PHEP.soNgayChuyenGiamDoc);
    expect((await duyet(token.quanly, don.id)).status).toBe(403);
    expect((await layDon(don.id)).trangThai).toBe('CHO_DUYET');
    expect((await duyet(token.giamdoc, don.id)).status).toBe(200);
    expect(await layDon(don.id)).toEqual({ trangThai: 'DA_DUYET', nguoiDuyetId: NV.giamdoc });
    expect((await layQuy(quyId)).daNghi).toBe(don.soNgay);
  });

  test('[NP-C-11] token hết hạn 401 / tài khoản bị khóa giữa phiên 401 / mật khẩu tạm 403 CAN_DOI_MAT_KHAU', async () => {
    const tokenHetHan = jwt.sign({ nguoiDungId: 5, mocNhatKy: 0, exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_BI_MAT, {
      algorithm: 'HS256',
      jwtid: crypto.randomUUID(),
    });
    expect((await taoDonApi(tokenHetHan)).status).toBe(401);

    // Tài khoản tạm (không đụng seed): HR tạo nhân viên mới → đăng nhập bằng mật khẩu tạm
    const ten = `qanpkb${Date.now() % 100000}`;
    const tao = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'Lê Kịch Bản',
      gioiTinh: 'NAM',
      ngaySinh: '1995-05-20',
      ngayVaoLam: '2024-01-08',
      chucDanhPhongBanId: CDPB_PKT_PT,
      tenDangNhap: ten,
      email: `${ten}@smarthrm.local`,
    });
    expect(tao.status).toBe(201);
    const { taiKhoan } = tao.body.data;
    const dnTam = await dangNhap(taiKhoan.tenDangNhap, taiKhoan.matKhauTam);
    expect(dnTam.status).toBe(200);
    const tam = await taoDonApi(dnTam.body.data.token);
    expect(tam.status).toBe(403);
    expect(tam.body.maLoi).toBe('CAN_DOI_MAT_KHAU');

    // Đổi mật khẩu → đăng nhập → bị khóa giữa phiên
    const doi = await goi('post', '/xacThuc/doiMatKhau', dnTam.body.data.token).send({
      matKhauCu: taiKhoan.matKhauTam,
      matKhauMoi: 'KichBan123',
    });
    expect(doi.status).toBe(200);
    const dn = await dangNhap(taiKhoan.tenDangNhap, 'KichBan123');
    expect(dn.status).toBe(200);
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE tenDangNhap = ?", [taiKhoan.tenDangNhap]);
    expect((await taoDonApi(dn.body.data.token)).status).toBe(401);

    const [d] = await pool.execute('SELECT COUNT(*) AS n FROM dondexuatnghiphep WHERE id > ?', [anhChup.maxDon]);
    expect(Number(d[0].n)).toBe(0);
  });

  test('[NP-C-12] body sai kiểu (id > INT, mảng, ngày sai định dạng) → 400, không 500', async () => {
    expect((await taoDonApi(token.nhanvien, { loaiNghiPhepId: 2147483648 })).status).toBe(400);
    expect((await taoDonApi(token.nhanvien, { loaiNghiPhepId: [] })).status).toBe(400);
    expect((await taoDonApi(token.nhanvien, { lyDo: [] })).status).toBe(400);
    expect((await taoDonApi(token.nhanvien, { ngayBatDau: '2024-13-45' })).status).toBe(400);
    expect((await taoDonApi(token.nhanvien, { ngayBatDau: '07/10/2024' })).status).toBe(400);
    expect((await goi('post', '/donNghiPhep/2147483648/huy', token.nhanvien).send({})).status).toBe(400);
  });

  test('[NP-C-13] đã có 1 đơn nửa ngày ngày X → đơn nửa ngày thứ 2 201, thứ 3 409', async () => {
    await chenQuy(NV.nhanvien, 2024);
    await chenDon({ tu: '2024-10-15', nuaNgay: true });
    const body = { ngayBatDau: '2024-10-15', ngayKetThuc: '2024-10-15', nuaNgay: true };
    const thu2 = await taoDonApi(token.nhanvien, body);
    expect(thu2.status).toBe(201);
    expect(thu2.body.data.soNgayNghi).toBe(0.5);
    expect((await taoDonApi(token.nhanvien, body)).status).toBe(409);
  });

  test('[NP-C-14] đã check-in ngày X → tạo đơn cả ngày X 409', async () => {
    await chenQuy(NV.nhanvien, 2024);
    await pool.execute(
      "INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe) VALUES (?, '2024-10-16', '08:00:00', NULL, 0)",
      [NV.nhanvien],
    );
    const res = await taoDonApi(token.nhanvien, { ngayBatDau: '2024-10-16', ngayKetThuc: '2024-10-16' });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/chấm công/);
  });

  test('[NP-C-15] hr hủy đơn nửa ngày DA_DUYET, nhân viên đi muộn ngày đó → 200, diMuon tính lại', async () => {
    const don = await chenDon({ loai: LOAI.KHONG_LUONG, tu: '2031-03-04', nuaNgay: true, trangThai: 'DA_DUYET', nguoiDuyetId: NV.quanly });
    const [kq] = await pool.execute(
      "INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, diMuon) VALUES (?, '2031-03-04', '09:30:00', '17:00:00', 6.5, 0)",
      [NV.nhanvien],
    );
    const res = await huyDaDuyet(token.hr, don.id);
    expect(res.status).toBe(200);
    expect((await layDon(don.id)).trangThai).toBe('DA_HUY');
    const [[bg]] = await pool.execute('SELECT diMuon FROM banghichamcong WHERE id = ?', [kq.insertId]);
    expect(Number(bg.diMuon)).toBe(1);
    expect(await layNhatKy('HUY_DON_NGHI_PHEP_DA_DUYET')).toHaveLength(1);
  });

  test('[NP-C-16] hr đổi truVaoQuyPhepNam của OM_DAU đã có đơn → 409, loại không đổi', async () => {
    await chenDon({ loai: LOAI.OM_DAU, tu: '2031-03-03' });
    const res = await goi('patch', `/loaiNghiPhep/${LOAI.OM_DAU}`, token.hr).send({ truVaoQuyPhepNam: true });
    expect(res.status).toBe(409);
    const [[l]] = await pool.execute('SELECT truVaoQuyPhepNam FROM loainghiphep WHERE id = ?', [LOAI.OM_DAU]);
    expect(Number(l.truVaoQuyPhepNam)).toBe(0);
  });

  test('[NP-C-17] 2 request cấp quỹ năm đồng thời → mỗi nhân viên đúng 1 dòng quỹ', async () => {
    const nam = Number(homNay().slice(0, 4)) + 1;
    const [kq] = await pool.execute(
      "INSERT INTO nhanvien (maNhanVien, hoVaTen, gioiTinh, ngaySinh, chucDanhPhongBanId, ngayVaoLam, trangThaiLamViec) VALUES (?, 'Kịch Bản Quỹ', 'NAM', '1995-01-01', ?, '2020-01-06', 'CHINH_THUC')",
      [`QAKB${Date.now() % 100000}`, CDPB_PKT_PT],
    );
    const nvMoi = kq.insertId;
    const kqCap = await Promise.all([
      goi('post', '/quyPhep/capNam', token.hr).send({ nam }),
      goi('post', '/quyPhep/capNam', token.hr).send({ nam }),
    ]);
    expect(kqCap.map((r) => r.status)).toEqual([200, 200]);
    expect(kqCap[0].body.data.soNhanVien + kqCap[1].body.data.soNhanVien).toBe(1);
    const [[dem]] = await pool.execute(
      'SELECT COUNT(*) AS n, MAX(tongSoNgayPhep) AS tong FROM quyngayphep WHERE nhanVienId = ? AND namHieuLuc = ?',
      [nvMoi, nam],
    );
    expect(Number(dem.n)).toBe(1);
    expect(Number(dem.tong)).toBe(tinhSoNgayPhepNam('2020-01-06', nam));
    const [trung] = await pool.execute('SELECT nhanVienId FROM quyngayphep WHERE namHieuLuc = ? GROUP BY nhanVienId HAVING COUNT(*) > 1', [
      nam,
    ]);
    expect(trung).toHaveLength(0);
  });

  test('[NP-C-18] tạo đơn OM_DAU vượt mức năm (đã duyệt + chờ duyệt + mới > 30) → 409 kèm số ngày còn lại', async () => {
    const daDuyet = await chenDon({
      loai: LOAI.OM_DAU,
      tu: '2024-07-01',
      den: '2024-08-02',
      trangThai: 'DA_DUYET',
      nguoiDuyetId: NV.quanly,
    });
    const choDuyet = await chenDon({ loai: LOAI.OM_DAU, tu: '2024-08-05', den: '2024-08-07' });
    expect(daDuyet.soNgay + choDuyet.soNgay).toBe(28);
    const res = await taoDonApi(token.nhanvien, { loaiNghiPhepId: LOAI.OM_DAU, ngayBatDau: '2024-08-12', ngayKetThuc: '2024-08-14' });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/còn 2 ngày/);
  });

  test('[NP-C-19] ngày bắt đầu > hôm nay + 365 → 400; trước ngayVaoLam → 400', async () => {
    const xa = congNgayTuHomNay(THAM_SO_NGHI_PHEP.soNgayDatTruocToiDa + 10);
    const r1 = await taoDonApi(token.nhanvien, { loaiNghiPhepId: LOAI.KHONG_LUONG, ngayBatDau: xa, ngayKetThuc: xa });
    expect(r1.status).toBe(400);
    const r2 = await taoDonApi(token.nhanvien, { loaiNghiPhepId: LOAI.KHONG_LUONG, ngayBatDau: '2024-05-31', ngayKetThuc: '2024-05-31' });
    expect(r2.status).toBe(400);
    expect(r2.body.message).toMatch(/ngày vào làm/);
  });

  test('[NP-C-20] tạo đơn với loại NGUNG_AP_DUNG → 409', async () => {
    const [kq] = await pool.execute(
      "INSERT INTO loainghiphep (maLoai, tenLoai, soNgayToiDa, coLuong, truVaoQuyPhepNam, trangThai) VALUES (?, 'Loại ngừng thử', NULL, 1, 0, 'NGUNG_AP_DUNG')",
      [`QAKB_${Date.now() % 100000}`],
    );
    const res = await taoDonApi(token.nhanvien, { loaiNghiPhepId: kq.insertId, ngayBatDau: '2024-10-07', ngayKetThuc: '2024-10-07' });
    expect(res.status).toBe(409);
  });

  test('[NP-C-21] NV đã nghỉ việc còn đơn CHO_DUYET: duyệt 409 "chỉ có thể từ chối", từ chối 200', async () => {
    const don = await chenDon({ loai: LOAI.KHONG_LUONG, tu: '2031-03-03' });
    const cu = anhChup.nv.find((n) => n.id === NV.nhanvien).trangThaiLamViec;
    try {
      await pool.execute("UPDATE nhanvien SET trangThaiLamViec = 'DA_NGHI_VIEC' WHERE id = ?", [NV.nhanvien]);
      const r1 = await duyet(token.quanly, don.id);
      expect(r1.status).toBe(409);
      expect(r1.body.message).toMatch(/chỉ có thể từ chối/);
      expect((await tuChoi(token.quanly, don.id)).status).toBe(200);
      expect((await layDon(don.id)).trangThai).toBe('TU_CHOI');
    } finally {
      await pool.execute('UPDATE nhanvien SET trangThaiLamViec = ? WHERE id = ?', [cu, NV.nhanvien]);
    }
  });

  test('[NP-C-22] luồng AI_CHAT: loaiNghiPhepId 9999999999 hoặc nuaNgay "true" → 400, không 500', async () => {
    const nguoiDung = { nguoiDungId: 5, nhanVienId: NV.nhanvien, vaiTro: ['nhanVien'] };
    const body = { loaiNghiPhepId: 1, ngayBatDau: '2024-10-07', ngayKetThuc: '2024-10-07', lyDo: LY_DO };
    for (const ghiDe of [{ loaiNghiPhepId: 9999999999 }, { nuaNgay: 'true' }]) {
      const loi = await nghiPhepService.taoDon(nguoiDung, { ...body, ...ghiDe }, 'AI_CHAT').catch((e) => e);
      expect(loi).toBeInstanceOf(LoiUngDung);
      expect(loi.code ?? loi.maTrangThai ?? loi.statusCode).toBe(400);
    }
    const [d] = await pool.execute('SELECT COUNT(*) AS n FROM dondexuatnghiphep WHERE id > ?', [anhChup.maxDon]);
    expect(Number(d[0].n)).toBe(0);
  });
});

// ===================== E. Đối chiếu nghiệp vụ (mô tả HÀNH VI HIỆN TẠI) =====================
describe('NP loại E: tính ngày phép (utils/tinhNgayNghi.js)', () => {
  test('[NP-E-01] đủ 12 tháng → 12 ngày; vào làm 01/07 → 6 ngày theo tỷ lệ tháng', () => {
    expect(tinhSoNgayPhepNam('2020-01-06', 2021)).toBe(12);
    expect(tinhSoNgayPhepNam('2021-07-01', 2021)).toBe(6);
    expect(tinhSoNgayPhepNam('2022-01-03', 2021)).toBe(0);
  });

  test('[NP-E-02] cứ đủ 5 năm thâm niên (tính đến 01/01) thêm 1 ngày', () => {
    expect(tinhSoNgayPhepNam('2016-01-02', 2021)).toBe(12); // chưa đủ 5 năm tại 01/01/2021
    expect(tinhSoNgayPhepNam('2016-01-01', 2021)).toBe(13);
    expect(tinhSoNgayPhepNam('2011-01-01', 2021)).toBe(14);
  });

  test('[NP-E-06] T7/CN và ngày lễ không tính vào số ngày của đơn', () => {
    expect(tinhSoNgayNghi('2025-09-01', '2025-09-05')).toBe(3); // 1/9 nghỉ liền kề, 2/9 Quốc khánh
    expect(tinhSoNgayNghi('2024-10-05', '2024-10-06')).toBe(0);
    expect(tinhSoNgayNghi('2024-10-07', '2024-10-07', true)).toBe(0.5);
  });

  test('[NP-E-08] NĐ 145/2020 Điều 66: lấy tròn hàng đơn vị, phần lẻ ≥ 0,5 làm tròn lên; tháng vào làm < 50% ngày công không tính', () => {
    expect(tinhSoNgayPhepNam('2021-07-20', 2021)).toBe(5);
    const goc = THAM_SO_NGHI_PHEP.soNgayPhepNamMacDinh;
    try {
      THAM_SO_NGHI_PHEP.soNgayPhepNamMacDinh = 14; // nghề nặng nhọc: 14 × 3/12 = 3,5 → 4; 14 × 4/12 = 4,67 → 5; 14 × 1/12 = 1,17 → 1
      expect(tinhSoNgayPhepNam('2021-10-01', 2021)).toBe(4);
      expect(tinhSoNgayPhepNam('2021-09-01', 2021)).toBe(5);
      expect(tinhSoNgayPhepNam('2021-12-01', 2021)).toBe(1);
    } finally {
      THAM_SO_NGHI_PHEP.soNgayPhepNamMacDinh = goc;
    }
  });
});

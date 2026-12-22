// Kịch bản kiểm thử module Cơ cấu tổ chức (docs/kich-ban-kiem-thu/CC.md), loại B, C.
// Tài khoản seed (database/seed.sql, mật khẩu MatKhau@123): NV0002 giamdoc (trưởng BGD), NV0003 quanly (trưởng PKT,
// phòng con PKT-PT), NV0004 hr, NV0005 nhanvien (PKT-PT), NV0008 giamdoc2, NV0009 quanly2 (trưởng PKD),
// NV0011 TAM_NGHI, NV0012 DA_NGHI_VIEC.
// Phòng ban/chức danh/vị trí/nhân viên tạm do test tự tạo (mã tiền tố KB) và tự dọn theo MAX(id) + AUTO_INCREMENT;
// mọi thay đổi trên seed (trưởng bộ phận, cha, trạng thái, vai trò, khóa tài khoản) trả lại trong afterEach.
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');

jest.setTimeout(30000);

const MAT_KHAU = 'MatKhau@123';
const PB = { BGD: 1, PNS: 2, PKT: 3, PKT_PT: 4, PKD: 5 };
const CD_LTV = 5;
const NV = { giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5, quanly2: 9, nhanvien3: 10, nhanvien4: 11, nhanvien5: 12 };
const LOAI_KHONG_LUONG = 5;
const BANG_DAT_LAI = [
  'nhatkyhethong',
  'dondexuatnghiphep',
  'quyngayphep',
  'nhanvien',
  'nguoidung',
  'chucdanhphongban',
  'chucdanh',
  'phongban',
];

const token = {};
let anh;
let mocNhatKy;
let dem = 0;
let hashMatKhau;

const dangNhap = (ten) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
async function layToken(ten) {
  const res = await dangNhap(ten);
  if (res.status !== 200) throw new Error(`Đăng nhập ${ten} lỗi ${res.status}: ${res.body.message}`);
  return res.body.data.token;
}
const goi = (pt, duongDan, tk) => {
  const r = request(app)[pt](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};
const maMoi = (tienTo = 'KB') => {
  dem += 1;
  return `${tienTo}${Date.now() % 100000}${dem}`;
};

// ----- Tạo dữ liệu tạm -----
async function taoPhongBan(phongBanChaId = PB.BGD, ghiDe = {}) {
  const res = await goi('post', '/phongBan', token.hr).send({
    maPhongBan: maMoi(),
    tenPhongBan: 'Phòng kịch bản CC',
    phongBanChaId,
    ...ghiDe,
  });
  expect(res.status).toBe(201);
  return res.body.data;
}
async function taoChucDanh() {
  const res = await goi('post', '/chucDanh', token.hr).send({
    maChucDanh: maMoi('KBCD'),
    tenChucDanh: 'Chức danh kịch bản',
    capBac: 'Nhân viên',
  });
  expect(res.status).toBe(201);
  return res.body.data;
}
async function taoViTri(phongBanId, chucDanhId = CD_LTV, dinhBien = 5) {
  const res = await goi('post', '/chucDanhPhongBan', token.hr).send({ phongBanId, chucDanhId, dinhBien });
  expect(res.status).toBe(201);
  return res.body.data;
}
// Phòng tạm + vị trí LTV bên trong
async function taoPhongCoViTri(phongBanChaId = PB.BGD, dinhBien = 5) {
  const pb = await taoPhongBan(phongBanChaId);
  const vt = await taoViTri(pb.id, CD_LTV, dinhBien);
  return { pb, vt };
}
// Nhân viên tạm chèn thẳng (kèm tài khoản vai trò nhanVien nếu taiKhoan = true)
async function taoNhanVien(chucDanhPhongBanId, { trangThai = 'CHINH_THUC', taiKhoan = true, khoa = false } = {}) {
  dem += 1;
  let nguoiDungId = null;
  const ten = `kbcc${Date.now() % 100000}${dem}`;
  if (taiKhoan) {
    const [kq] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa, trangThai) VALUES (?, ?, ?, ?)', [
      ten,
      `${ten}@qa.local`,
      hashMatKhau,
      khoa ? 'KHOA' : 'DANG_HOAT_DONG',
    ]);
    nguoiDungId = kq.insertId;
    await pool.query("INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = 'nhanVien'", [
      nguoiDungId,
    ]);
  }
  const [nv] = await pool.execute(
    `INSERT INTO nhanvien (maNhanVien, nguoiDungId, hoVaTen, gioiTinh, ngaySinh, chucDanhPhongBanId, ngayVaoLam, trangThaiLamViec)
     VALUES (?, ?, 'Nhân viên kịch bản CC', 'NAM', '1998-01-01', ?, '2024-01-02', ?)`,
    [`KB${Date.now() % 1000000}${dem}`.slice(0, 20), nguoiDungId, chucDanhPhongBanId, trangThai],
  );
  return { id: nv.insertId, nguoiDungId, ten };
}
async function chenDon(nhanVienId) {
  dem += 1;
  const [kq] = await pool.execute(
    `INSERT INTO dondexuatnghiphep (maDon, nhanVienId, loaiNghiPhepId, ngayBatDau, ngayKetThuc, soNgayNghi, lyDo, trangThai)
     VALUES (?, ?, ?, '2031-03-03', '2031-03-03', 1, 'Giải quyết việc gia đình', 'CHO_DUYET')`,
    [`KBCC-${Date.now() % 100000}-${dem}`, nhanVienId, LOAI_KHONG_LUONG],
  );
  return kq.insertId;
}

// ----- Đọc CSDL -----
async function layPhongBan(id) {
  const [[d]] = await pool.execute('SELECT * FROM phongban WHERE id = ?', [id]);
  return d;
}
async function layTrangThaiViTri(id) {
  const [[d]] = await pool.execute('SELECT trangThai FROM chucdanhphongban WHERE id = ?', [id]);
  return d.trangThai;
}
async function layVaiTro(nguoiDungId) {
  const [d] = await pool.execute('SELECT v.maVaiTro FROM nguoidungvaitro x JOIN vaitro v ON v.id = x.vaiTroId WHERE x.nguoiDungId = ?', [
    nguoiDungId,
  ]);
  return d.map((x) => x.maVaiTro);
}
async function layNhatKy(hanhDong) {
  const [d] = await pool.execute('SELECT nguoiDungId, diaChiIP, chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = ? ORDER BY id', [
    mocNhatKy,
    hanhDong,
  ]);
  return d;
}

const boNhiem = (pbId, body, tk = token.giamdoc) => goi('post', `/phongBan/${pbId}/boNhiem`, tk).send(body);
const mienNhiem = (pbId, tk = token.giamdoc) => goi('post', `/phongBan/${pbId}/mienNhiem`, tk).send({});
const doiTrangThai = (loai, id, trangThai, tk = token.hr) => goi('post', `/${loai}/${id}/doiTrangThai`, tk).send({ trangThai });

const maxId = (ds) => Math.max(0, ...ds.map((d) => d.id));
async function layMax(bang) {
  const [[d]] = await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`);
  return d.m;
}

beforeAll(async () => {
  hashMatKhau = await bcrypt.hash(MAT_KHAU, 10);
  const [pb] = await pool.query('SELECT id, tenPhongBan, truongBoPhanId, phongBanChaId, trangThai FROM phongban');
  const [cd] = await pool.query('SELECT id, tenChucDanh, capBac, trangThai FROM chucdanh');
  const [cdpb] = await pool.query('SELECT id, dinhBien, ghiChu, trangThai FROM chucdanhphongban');
  const [nv] = await pool.query('SELECT id, chucDanhPhongBanId, trangThaiLamViec FROM nhanvien');
  const [nd] = await pool.query('SELECT id, trangThai FROM nguoidung');
  const [ndvt] = await pool.query('SELECT nguoiDungId, vaiTroId FROM nguoidungvaitro');
  anh = { pb, cd, cdpb, nv, nd, ndvt, maxDon: await layMax('dondexuatnghiphep'), maxQuy: await layMax('quyngayphep') };
  for (const ten of ['admin', 'giamdoc', 'giamdoc2', 'quanly', 'quanly2', 'hr', 'nhanvien']) token[ten] = await layToken(ten);
});

beforeEach(async () => {
  mocNhatKy = await layMax('nhatkyhethong');
});

afterEach(async () => {
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
  const maxPb = maxId(anh.pb);
  await pool.execute('UPDATE phongban SET truongBoPhanId = NULL, phongBanChaId = NULL WHERE id > ?', [maxPb]);
  for (const d of anh.pb) {
    await pool.execute('UPDATE phongban SET tenPhongBan = ?, truongBoPhanId = ?, phongBanChaId = ?, trangThai = ? WHERE id = ?', [
      d.tenPhongBan,
      d.truongBoPhanId,
      d.phongBanChaId,
      d.trangThai,
      d.id,
    ]);
  }
  await pool.execute('DELETE FROM dondexuatnghiphep WHERE id > ?', [anh.maxDon]);
  await pool.execute('DELETE FROM quyngayphep WHERE id > ?', [anh.maxQuy]);
  for (const d of anh.nv) {
    await pool.execute('UPDATE nhanvien SET chucDanhPhongBanId = ?, trangThaiLamViec = ? WHERE id = ?', [
      d.chucDanhPhongBanId,
      d.trangThaiLamViec,
      d.id,
    ]);
  }
  await pool.execute('DELETE FROM nhanvien WHERE id > ?', [maxId(anh.nv)]);
  await pool.execute('DELETE FROM nguoidungvaitro');
  await pool.execute('DELETE FROM nguoidung WHERE id > ?', [maxId(anh.nd)]);
  for (const d of anh.nd) await pool.execute('UPDATE nguoidung SET trangThai = ? WHERE id = ?', [d.trangThai, d.id]);
  await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) VALUES ?', [anh.ndvt.map((d) => [d.nguoiDungId, d.vaiTroId])]);
  await pool.execute('DELETE FROM chucdanhphongban WHERE id > ?', [maxId(anh.cdpb)]);
  for (const d of anh.cdpb) {
    await pool.execute('UPDATE chucdanhphongban SET dinhBien = ?, ghiChu = ?, trangThai = ? WHERE id = ?', [
      d.dinhBien,
      d.ghiChu,
      d.trangThai,
      d.id,
    ]);
  }
  await pool.execute('DELETE FROM chucdanh WHERE id > ?', [maxId(anh.cd)]);
  for (const d of anh.cd) {
    await pool.execute('UPDATE chucdanh SET tenChucDanh = ?, capBac = ?, trangThai = ? WHERE id = ?', [
      d.tenChucDanh,
      d.capBac,
      d.trangThai,
      d.id,
    ]);
  }
  await pool.execute('DELETE FROM phongban WHERE id > ?', [maxPb]);
  for (const bang of BANG_DAT_LAI) await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
});

afterAll(async () => {
  await pool.end();
});

const COT_AN = ['dinhBien', 'conTrong', 'soDangGiu', 'ghiChu'];
const anDinhBien = (viTri) => viTri.every((vt) => COT_AN.every((c) => !(c in vt)));
const coDinhBien = (viTri) => viTri.length > 0 && viTri.every((vt) => COT_AN.every((c) => c in vt));

// =========================================================================== B
describe('CC-B: phạm vi dữ liệu', () => {
  test.each(['admin', 'nhanvien'])('[CC-B-01] %s xem cây phòng ban và chi tiết, viTri không có định biên/ghi chú', async (vai) => {
    const ds = await goi('get', '/phongBan', token[vai]);
    expect(ds.status).toBe(200);
    const pkt = ds.body.data.find((p) => p.id === PB.PKT);
    expect(pkt).toMatchObject({ tenTruongBoPhan: expect.any(String), soNhanVien: expect.any(Number), tongQuanSo: expect.any(Number) });
    expect(ds.body.data.find((p) => p.id === PB.PKT_PT).phongBanChaId).toBe(PB.PKT);
    const ct = await goi('get', `/phongBan/${PB.PKT_PT}`, token[vai]);
    expect(ct.status).toBe(200);
    expect(ct.body.data.viTri.length).toBeGreaterThan(0);
    expect(anDinhBien(ct.body.data.viTri)).toBe(true);
  });

  test('[CC-B-02] quanly xem phòng ngoài phạm vi (PKD) → 200 nhưng ẩn định biên, ghi chú', async () => {
    const res = await goi('get', `/phongBan/${PB.PKD}`, token.quanly);
    expect(res.status).toBe(200);
    expect(anDinhBien(res.body.data.viTri)).toBe(true);
  });

  test('[CC-B-03] quanly xem phòng con (PKT-PT) và phòng cháu tự tạo → thấy định biên', async () => {
    const res = await goi('get', `/phongBan/${PB.PKT_PT}`, token.quanly);
    expect(res.status).toBe(200);
    expect(coDinhBien(res.body.data.viTri)).toBe(true);
    const { pb } = await taoPhongCoViTri(PB.PKT_PT);
    const chau = await goi('get', `/phongBan/${pb.id}`, token.quanly);
    expect(coDinhBien(chau.body.data.viTri)).toBe(true);
  });

  test.each(['quanly', 'nhanvien', 'admin'])('[CC-B-04] %s GET /chucDanhPhongBan → 403 SAI_VAI_TRO', async (vai) => {
    const res = await goi('get', '/chucDanhPhongBan', token[vai]);
    expect(res.status).toBe(403);
    expect(res.body.maLoi).toBe('SAI_VAI_TRO');
  });

  test.each(['hr', 'giamdoc'])('[CC-B-05] %s GET /chucDanhPhongBan?phongBanId= → có dinhBien, soDangGiu, conTrong', async (vai) => {
    const res = await goi('get', `/chucDanhPhongBan?phongBanId=${PB.PKT_PT}`, token[vai]);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    res.body.data.forEach((vt) => {
      expect(vt.phongBanId).toBe(PB.PKT_PT);
      expect(vt).toEqual(
        expect.objectContaining({ dinhBien: expect.any(Number), soDangGiu: expect.any(Number), conTrong: expect.any(Number) }),
      );
    });
  });

  test('[CC-B-06] hr bổ nhiệm (kể cả chính mình) → 403 SAI_VAI_TRO; DB không đổi', async () => {
    for (const nhanVienId of [NV.hr, NV.nhanvien]) {
      const res = await boNhiem(PB.PNS, { nhanVienId, kiemNhiem: true }, token.hr);
      expect(res.status).toBe(403);
      expect(res.body.maLoi).toBe('SAI_VAI_TRO');
    }
    expect((await layPhongBan(PB.PNS)).truongBoPhanId).toBeNull();
  });

  test('[CC-B-07] giamdoc tự bổ nhiệm chính mình → 403; DB không đổi', async () => {
    const res = await boNhiem(PB.PKT, { nhanVienId: NV.giamdoc, kiemNhiem: true });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/tự bổ nhiệm chính mình/);
    expect((await layPhongBan(PB.PKT)).truongBoPhanId).toBe(NV.quanly);
    expect(await layNhatKy('BO_NHIEM_TRUONG_BO_PHAN')).toHaveLength(0);
  });

  test('[CC-B-08] giamdoc tự miễn nhiệm khỏi BGD → 403; DB không đổi', async () => {
    const res = await mienNhiem(PB.BGD);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/tự miễn nhiệm/);
    expect((await layPhongBan(PB.BGD)).truongBoPhanId).toBe(NV.giamdoc);
  });

  test('[CC-B-09] quanly POST/PATCH phòng ban, chức danh, vị trí, bổ nhiệm → 403', async () => {
    const thaoTac = [
      goi('post', '/phongBan', token.quanly).send({ maPhongBan: 'KBX1', tenPhongBan: 'Phòng X' }),
      goi('patch', `/phongBan/${PB.PKT_PT}`, token.quanly).send({ tenPhongBan: 'Đổi tên' }),
      doiTrangThai('phongBan', PB.PKT_PT, 'NGUNG_HOAT_DONG', token.quanly),
      goi('post', '/chucDanh', token.quanly).send({ maChucDanh: 'KBX1', tenChucDanh: 'CD X', capBac: 'Nhân viên' }),
      goi('patch', `/chucDanh/${CD_LTV}`, token.quanly).send({ tenChucDanh: 'Đổi tên' }),
      goi('post', '/chucDanhPhongBan', token.quanly).send({ phongBanId: PB.PKT_PT, chucDanhId: 2, dinhBien: 1 }),
      goi('patch', '/chucDanhPhongBan/5', token.quanly).send({ dinhBien: 20 }),
      boNhiem(PB.PKT_PT, { nhanVienId: NV.nhanvien }, token.quanly),
      mienNhiem(PB.PKT, token.quanly),
    ];
    for (const res of await Promise.all(thaoTac)) expect(res.status).toBe(403);
    expect((await layPhongBan(PB.PKT_PT)).tenPhongBan).toBe('Nhóm Phát triển');
    expect((await layPhongBan(PB.PKT_PT)).truongBoPhanId).toBeNull();
  });

  test('[CC-B-10] giamdoc PATCH /phongBan/:id → 403 (sửa cơ cấu chỉ HR)', async () => {
    const res = await goi('patch', `/phongBan/${PB.PKT}`, token.giamdoc).send({ tenPhongBan: 'Tên khác' });
    expect(res.status).toBe(403);
    expect((await layPhongBan(PB.PKT)).tenPhongBan).toBe('Phòng Kỹ thuật');
  });

  test('[CC-B-11] nhật ký bổ nhiệm / miễn nhiệm / ngừng phòng có trưởng kèm IP, mã phòng, mã NV', async () => {
    const { pb, vt } = await taoPhongCoViTri();
    const q = await taoPhongCoViTri();
    const nv = await taoNhanVien(vt.id);
    const [[{ maNhanVien }]] = await pool.execute('SELECT maNhanVien FROM nhanvien WHERE id = ?', [nv.id]);
    expect((await boNhiem(pb.id, { nhanVienId: nv.id })).status).toBe(200);
    expect((await mienNhiem(pb.id)).status).toBe(200);
    // Ngừng phòng có trưởng (trưởng kiêm nhiệm từ phòng khác để phòng rỗng)
    const tk = await taoNhanVien(q.vt.id);
    const [[{ maNhanVien: maTk }]] = await pool.execute('SELECT maNhanVien FROM nhanvien WHERE id = ?', [tk.id]);
    const p2 = await taoPhongBan();
    expect((await boNhiem(p2.id, { nhanVienId: tk.id, kiemNhiem: true })).status).toBe(200);
    expect((await doiTrangThai('phongBan', p2.id, 'NGUNG_HOAT_DONG')).status).toBe(200);

    const bn = await layNhatKy('BO_NHIEM_TRUONG_BO_PHAN');
    expect(bn).toHaveLength(2);
    expect(bn[0]).toMatchObject({ nguoiDungId: 2, diaChiIP: expect.any(String) });
    expect(bn[0].chiTiet).toContain(pb.maPhongBan);
    expect(bn[0].chiTiet).toContain(maNhanVien);
    const mn = await layNhatKy('MIEN_NHIEM_TRUONG_BO_PHAN');
    expect(mn).toHaveLength(2);
    mn.forEach((d) => expect(d.diaChiIP).toEqual(expect.any(String)));
    expect(mn[0].chiTiet).toContain(pb.maPhongBan);
    expect(mn[1].chiTiet).toContain(p2.maPhongBan);
    // Kỳ vọng: chi tiết miễn nhiệm nêu mã NV (như bổ nhiệm)
    expect(mn[0].chiTiet).toContain(maNhanVien);
    expect(mn[1].chiTiet).toContain(maTk);
  });

  test('[CC-B-12] hr thêm/sửa/ngừng/kích hoạt phòng, chức danh, vị trí → đủ nhật ký kèm IP', async () => {
    const pb = await taoPhongBan();
    expect((await goi('patch', `/phongBan/${pb.id}`, token.hr).send({ tenPhongBan: 'Tên mới kịch bản' })).status).toBe(200);
    const cd = await taoChucDanh();
    expect((await goi('patch', `/chucDanh/${cd.id}`, token.hr).send({ tenChucDanh: 'Tên CD mới' })).status).toBe(200);
    const vt = await taoViTri(pb.id, cd.id, 2);
    expect((await goi('patch', `/chucDanhPhongBan/${vt.id}`, token.hr).send({ dinhBien: 3 })).status).toBe(200);
    expect((await doiTrangThai('chucDanhPhongBan', vt.id, 'NGUNG_AP_DUNG')).status).toBe(200);
    expect((await doiTrangThai('chucDanhPhongBan', vt.id, 'DANG_AP_DUNG')).status).toBe(200);
    expect((await doiTrangThai('chucDanhPhongBan', vt.id, 'NGUNG_AP_DUNG')).status).toBe(200);
    expect((await doiTrangThai('chucDanh', cd.id, 'NGUNG_HOAT_DONG')).status).toBe(200);
    expect((await doiTrangThai('chucDanh', cd.id, 'DANG_HOAT_DONG')).status).toBe(200);
    expect((await doiTrangThai('phongBan', pb.id, 'NGUNG_HOAT_DONG')).status).toBe(200);
    expect((await doiTrangThai('phongBan', pb.id, 'DANG_HOAT_DONG')).status).toBe(200);
    for (const hd of [
      'THEM_PHONG_BAN',
      'SUA_PHONG_BAN',
      'NGUNG_PHONG_BAN',
      'KICH_HOAT_PHONG_BAN',
      'THEM_CHUC_DANH',
      'SUA_CHUC_DANH',
      'NGUNG_CHUC_DANH',
      'KICH_HOAT_CHUC_DANH',
      'THEM_VI_TRI',
      'SUA_VI_TRI',
      'NGUNG_VI_TRI',
      'AP_DUNG_VI_TRI',
    ]) {
      const nk = await layNhatKy(hd);
      expect(nk.length).toBeGreaterThan(0);
      expect(nk[0]).toMatchObject({ nguoiDungId: 4, diaChiIP: expect.any(String) });
    }
  });

  test.each(['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien'])(
    '[CC-B-13] %s GET /phongBan/:id không lộ mật khẩu, ngân hàng của trưởng',
    async (vai) => {
      const res = await goi('get', `/phongBan/${PB.PKT}`, token[vai]);
      expect(res.status).toBe(200);
      const chuoi = JSON.stringify(res.body);
      ['matKhauMaHoa', 'soTaiKhoanNganHang', 'tenNganHang', '0011000000003'].forEach((k) => expect(chuoi).not.toContain(k));
    },
  );
});

// =========================================================================== C
describe('CC-C: cây phòng ban', () => {
  test('[CC-C-01] đổi cha thành chính nó → 409; DB không đổi', async () => {
    const a = await taoPhongBan();
    const res = await goi('patch', `/phongBan/${a.id}`, token.hr).send({ phongBanChaId: a.id });
    expect(res.status).toBe(409);
    expect((await layPhongBan(a.id)).phongBanChaId).toBe(PB.BGD);
  });

  test('[CC-C-02] vòng gián tiếp A→B→C, đặt cha A = C → 409', async () => {
    const a = await taoPhongBan();
    const b = await taoPhongBan(a.id);
    const c = await taoPhongBan(b.id);
    const res = await goi('patch', `/phongBan/${a.id}`, token.hr).send({ phongBanChaId: c.id });
    expect(res.status).toBe(409);
    expect((await layPhongBan(a.id)).phongBanChaId).toBe(PB.BGD);
  });

  test('[CC-C-03] song song A.cha=B và B.cha=A → một 200, một 409, không có vòng', async () => {
    const a = await taoPhongBan();
    const b = await taoPhongBan();
    const kq = await Promise.all([
      goi('patch', `/phongBan/${a.id}`, token.hr).send({ phongBanChaId: b.id }),
      goi('patch', `/phongBan/${b.id}`, token.hr).send({ phongBanChaId: a.id }),
    ]);
    expect(kq.map((r) => r.status).sort()).toEqual([200, 409]);
    const pa = await layPhongBan(a.id);
    const pbb = await layPhongBan(b.id);
    expect(pa.phongBanChaId === b.id && pbb.phongBanChaId === a.id).toBe(false);
  });

  test('[CC-C-04] phongBanChaId = null → thành phòng gốc; nhật ký "phongBanChaId: 1 -> trống"', async () => {
    const a = await taoPhongBan();
    const res = await goi('patch', `/phongBan/${a.id}`, token.hr).send({ phongBanChaId: null });
    expect(res.status).toBe(200);
    expect((await layPhongBan(a.id)).phongBanChaId).toBeNull();
    const nk = await layNhatKy('SUA_PHONG_BAN');
    expect(nk[0].chiTiet).toContain('phongBanChaId: 1 -> trống');
  });

  test.each([['null'], [0], [-1], ['abc'], [1.5]])('[CC-C-05] phongBanChaId = %p → 400', async (giaTri) => {
    const res = await goi('patch', `/phongBan/${PB.PKT_PT}`, token.hr).send({ phongBanChaId: giaTri });
    expect(res.status).toBe(400);
    expect((await layPhongBan(PB.PKT_PT)).phongBanChaId).toBe(PB.PKT);
  });

  test('[CC-C-06] PATCH phòng không tồn tại → 404; id "abc" → 400', async () => {
    expect((await goi('patch', '/phongBan/999999', token.hr).send({ tenPhongBan: 'Tên mới' })).status).toBe(404);
    expect((await doiTrangThai('phongBan', 'abc', 'NGUNG_HOAT_DONG')).status).toBe(400);
  });

  test('[CC-C-07] phòng cha đã ngừng: thêm phòng con / đổi cha sang → 409', async () => {
    const p = await taoPhongBan();
    expect((await doiTrangThai('phongBan', p.id, 'NGUNG_HOAT_DONG')).status).toBe(200);
    const them = await goi('post', '/phongBan', token.hr).send({ maPhongBan: maMoi(), tenPhongBan: 'Phòng con', phongBanChaId: p.id });
    expect(them.status).toBe(409);
    expect(them.body.message).toBe('Phòng ban cha đã ngừng hoạt động');
    const khac = await taoPhongBan();
    const doi = await goi('patch', `/phongBan/${khac.id}`, token.hr).send({ phongBanChaId: p.id });
    expect(doi.status).toBe(409);
    expect(doi.body.message).toBe('Phòng ban cha đã ngừng hoạt động');
    expect((await layPhongBan(khac.id)).phongBanChaId).toBe(PB.BGD);
  });

  test.each(['THU_VIEC', 'TAM_NGHI', 'CHINH_THUC'])('[CC-C-08] ngừng phòng còn NV %s → 409 "còn 1 nhân viên"', async (trangThai) => {
    const { pb, vt } = await taoPhongCoViTri();
    await taoNhanVien(vt.id, { trangThai, taiKhoan: false });
    const res = await doiTrangThai('phongBan', pb.id, 'NGUNG_HOAT_DONG');
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/còn 1 nhân viên/);
    expect((await layPhongBan(pb.id)).trangThai).toBe('DANG_HOAT_DONG');
  });

  test('[CC-C-09] ngừng phòng còn phòng con hoạt động → 409', async () => {
    const p = await taoPhongBan();
    await taoPhongBan(p.id);
    expect((await doiTrangThai('phongBan', p.id, 'NGUNG_HOAT_DONG')).status).toBe(409);
    expect((await layPhongBan(p.id)).trangThai).toBe('DANG_HOAT_DONG');
  });

  test('[CC-C-10] ngừng phòng rỗng có trưởng tự gán quanLy, có vị trí → miễn nhiệm, ngừng vị trí, gỡ quanLy, nhật ký', async () => {
    const q = await taoPhongCoViTri();
    const t = await taoNhanVien(q.vt.id);
    const { pb, vt } = await taoPhongCoViTri();
    expect((await boNhiem(pb.id, { nhanVienId: t.id, kiemNhiem: true })).status).toBe(200);
    expect(await layVaiTro(t.nguoiDungId)).toContain('quanLy');
    const res = await doiTrangThai('phongBan', pb.id, 'NGUNG_HOAT_DONG');
    expect(res.status).toBe(200);
    const sau = await layPhongBan(pb.id);
    expect(sau).toMatchObject({ trangThai: 'NGUNG_HOAT_DONG', truongBoPhanId: null });
    expect(await layTrangThaiViTri(vt.id)).toBe('NGUNG_AP_DUNG');
    expect(await layVaiTro(t.nguoiDungId)).not.toContain('quanLy');
    expect(await layNhatKy('TU_DONG_GO_QUAN_LY')).toHaveLength(1);
    expect(await layNhatKy('MIEN_NHIEM_TRUONG_BO_PHAN')).toHaveLength(1);
    expect(await layNhatKy('NGUNG_PHONG_BAN')).toHaveLength(1);
  });

  test('[CC-C-11] kích hoạt lại phòng đã ngừng → 200, vị trí vẫn NGUNG_AP_DUNG', async () => {
    const { pb, vt } = await taoPhongCoViTri();
    expect((await doiTrangThai('phongBan', pb.id, 'NGUNG_HOAT_DONG')).status).toBe(200);
    const res = await doiTrangThai('phongBan', pb.id, 'DANG_HOAT_DONG');
    expect(res.status).toBe(200);
    expect((await layPhongBan(pb.id)).trangThai).toBe('DANG_HOAT_DONG');
    expect(await layTrangThaiViTri(vt.id)).toBe('NGUNG_AP_DUNG');
    expect(await layNhatKy('KICH_HOAT_PHONG_BAN')).toHaveLength(1);
  });

  test.each(['PNS', 'pns', ' Pns '])('[CC-C-12] thêm phòng trùng mã %p → 409 "Mã phòng ban PNS đã tồn tại"', async (ma) => {
    const truoc = await layMax('phongban');
    const res = await goi('post', '/phongBan', token.hr).send({ maPhongBan: ma, tenPhongBan: 'Phòng trùng mã', phongBanChaId: PB.BGD });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Mã phòng ban PNS đã tồn tại');
    expect(await layMax('phongban')).toBe(truoc);
    expect(await layNhatKy('THEM_PHONG_BAN')).toHaveLength(0);
  });

  test.each(['LTV', 'ltv'])('[CC-C-13] thêm chức danh trùng mã %p → 409 "Mã chức danh LTV đã tồn tại"', async (ma) => {
    const res = await goi('post', '/chucDanh', token.hr).send({ maChucDanh: ma, tenChucDanh: 'Trùng mã', capBac: 'Nhân viên' });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Mã chức danh LTV đã tồn tại');
    expect(await layNhatKy('THEM_CHUC_DANH')).toHaveLength(0);
  });

  test('[CC-C-14] thêm lại vị trí (P, CD) đã có, kể cả đang NGUNG_AP_DUNG → 409 gợi ý kích hoạt lại', async () => {
    const { pb, vt } = await taoPhongCoViTri();
    const trung = await goi('post', '/chucDanhPhongBan', token.hr).send({ phongBanId: pb.id, chucDanhId: CD_LTV, dinhBien: 2 });
    expect(trung.status).toBe(409);
    expect((await doiTrangThai('chucDanhPhongBan', vt.id, 'NGUNG_AP_DUNG')).status).toBe(200);
    const res = await goi('post', '/chucDanhPhongBan', token.hr).send({ phongBanId: pb.id, chucDanhId: CD_LTV, dinhBien: 2 });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/kích hoạt lại/);
    const [[{ n }]] = await pool.execute('SELECT COUNT(*) AS n FROM chucdanhphongban WHERE phongBanId = ?', [pb.id]);
    expect(Number(n)).toBe(1);
  });
});

describe('CC-C: vị trí, chức danh', () => {
  test('[CC-C-15] vị trí có 3 người giữ, PATCH dinhBien=2 → 409 "(3)"', async () => {
    const { vt } = await taoPhongCoViTri(PB.BGD, 3);
    for (let i = 0; i < 3; i += 1) await taoNhanVien(vt.id, { taiKhoan: false });
    const res = await goi('patch', `/chucDanhPhongBan/${vt.id}`, token.hr).send({ dinhBien: 2 });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/không được nhỏ hơn số người đang giữ vị trí \(3\)/);
    const [[d]] = await pool.execute('SELECT dinhBien FROM chucdanhphongban WHERE id = ?', [vt.id]);
    expect(d.dinhBien).toBe(3);
  });

  test('[CC-C-16] vị trí đủ định biên: thêm NV mới / điều chuyển vào → 409 "đã đủ định biên"', async () => {
    const { vt } = await taoPhongCoViTri(PB.BGD, 1);
    await taoNhanVien(vt.id, { taiKhoan: false });
    const q = await taoPhongCoViTri();
    const x = await taoNhanVien(q.vt.id, { taiKhoan: false });
    const dc = await goi('post', `/nhanVien/${x.id}/dieuChuyen`, token.hr).send({ chucDanhPhongBanId: vt.id, lyDo: 'Kịch bản CC' });
    expect(dc.status).toBe(409);
    expect(dc.body.message).toMatch(/đã đủ định biên/);
    const ten = `kbccmoi${Date.now() % 100000}`;
    const them = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'Trần Văn Thử',
      gioiTinh: 'NAM',
      ngaySinh: '1999-01-01',
      ngayVaoLam: '2026-10-01',
      chucDanhPhongBanId: vt.id,
      tenDangNhap: ten,
      email: `${ten}@smarthrm.local`,
    });
    expect(them.status).toBe(409);
    expect(them.body.message).toMatch(/đã đủ định biên/);
    const [[{ n }]] = await pool.execute('SELECT COUNT(*) AS n FROM nhanvien WHERE chucDanhPhongBanId = ?', [vt.id]);
    expect(Number(n)).toBe(1);
  });

  test.each([[0], [1001], [1.5], ['abc']])('[CC-C-17] dinhBien = %p → 400 (thêm và sửa)', async (dinhBien) => {
    const pb = await taoPhongBan();
    expect((await goi('post', '/chucDanhPhongBan', token.hr).send({ phongBanId: pb.id, chucDanhId: CD_LTV, dinhBien })).status).toBe(400);
    expect((await goi('patch', '/chucDanhPhongBan/5', token.hr).send({ dinhBien })).status).toBe(400);
    const [[d]] = await pool.execute('SELECT dinhBien FROM chucdanhphongban WHERE id = 5');
    expect(d.dinhBien).toBe(10);
  });

  test('[CC-C-18] ngừng vị trí còn người giữ → 409', async () => {
    const res = await doiTrangThai('chucDanhPhongBan', 5, 'NGUNG_AP_DUNG');
    expect(res.status).toBe(409);
    expect(await layTrangThaiViTri(5)).toBe('DANG_AP_DUNG');
  });

  test('[CC-C-19] ngừng chức danh còn vị trí áp dụng → 409', async () => {
    const res = await doiTrangThai('chucDanh', CD_LTV, 'NGUNG_HOAT_DONG');
    expect(res.status).toBe(409);
    const [[d]] = await pool.execute('SELECT trangThai FROM chucdanh WHERE id = ?', [CD_LTV]);
    expect(d.trangThai).toBe('DANG_HOAT_DONG');
  });

  test.each([[''], [null], ['ABC']])('[CC-C-20] PATCH /chucDanh trangThai = %p → 400', async (trangThai) => {
    const cd = await taoChucDanh();
    const res = await goi('patch', `/chucDanh/${cd.id}`, token.hr).send({ trangThai });
    expect(res.status).toBe(400);
    const [[d]] = await pool.execute('SELECT trangThai FROM chucdanh WHERE id = ?', [cd.id]);
    expect(d.trangThai).toBe('DANG_HOAT_DONG');
  });

  test('[CC-C-38] tên phòng toàn khoảng trắng; mã có dấu/khoảng trắng → 400', async () => {
    const truoc = await layMax('phongban');
    const body = { maPhongBan: maMoi(), tenPhongBan: 'Phòng hợp lệ', phongBanChaId: PB.BGD };
    expect((await goi('post', '/phongBan', token.hr).send({ ...body, tenPhongBan: '      ' })).status).toBe(400);
    expect((await goi('post', '/phongBan', token.hr).send({ ...body, maPhongBan: 'PHÒNG1' })).status).toBe(400);
    expect((await goi('post', '/phongBan', token.hr).send({ ...body, maPhongBan: 'KB A1' })).status).toBe(400);
    expect(await layMax('phongban')).toBe(truoc);
  });
});

describe('CC-C: bổ nhiệm, miễn nhiệm', () => {
  test('[CC-C-21] NV phòng khác, không gửi kiemNhiem → 409 "cần điều chuyển... hoặc kiêm nhiệm"', async () => {
    const pb = await taoPhongBan();
    const res = await boNhiem(pb.id, { nhanVienId: NV.nhanvien3 });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/cần điều chuyển.*kiêm nhiệm/);
    expect((await layPhongBan(pb.id)).truongBoPhanId).toBeNull();
  });

  test.each([['false'], ['0'], [false], ['yes']])('[CC-C-22] NV phòng khác, kiemNhiem = %p → 409', async (kiemNhiem) => {
    const pb = await taoPhongBan();
    const res = await boNhiem(pb.id, { nhanVienId: NV.nhanvien3, kiemNhiem });
    expect(res.status).toBe(409);
    expect((await layPhongBan(pb.id)).truongBoPhanId).toBeNull();
    expect(await layVaiTro(10)).not.toContain('quanLy');
  });

  test.each([
    [NV.nhanvien5, 'DA_NGHI_VIEC'],
    [NV.nhanvien4, 'TAM_NGHI'],
  ])('[CC-C-23] bổ nhiệm NV %i (%s) → 409', async (nhanVienId) => {
    const res = await boNhiem(PB.PKD, { nhanVienId });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Chỉ bổ nhiệm nhân viên đang làm việc');
    expect((await layPhongBan(PB.PKD)).truongBoPhanId).toBe(NV.quanly2);
  });

  test('[CC-C-24] NV có tài khoản KHOA / chưa có tài khoản → 409', async () => {
    const { pb, vt } = await taoPhongCoViTri();
    const khoa = await taoNhanVien(vt.id, { khoa: true });
    const khongTk = await taoNhanVien(vt.id, { taiKhoan: false });
    const r1 = await boNhiem(pb.id, { nhanVienId: khoa.id });
    expect(r1.status).toBe(409);
    expect(r1.body.message).toMatch(/bị khóa/);
    const r2 = await boNhiem(pb.id, { nhanVienId: khongTk.id });
    expect(r2.status).toBe(409);
    expect(r2.body.message).toMatch(/chưa có tài khoản/);
    expect((await layPhongBan(pb.id)).truongBoPhanId).toBeNull();
  });

  test('[CC-C-25] trưởng phòng khác + kiemNhiem: true → 200, trưởng cả hai; nhật ký "[kiêm nhiệm từ ...]"', async () => {
    const p1 = await taoPhongCoViTri();
    const t = await taoNhanVien(p1.vt.id);
    expect((await boNhiem(p1.pb.id, { nhanVienId: t.id })).status).toBe(200);
    const p2 = await taoPhongBan();
    const res = await boNhiem(p2.id, { nhanVienId: t.id, kiemNhiem: true });
    expect(res.status).toBe(200);
    expect((await layPhongBan(p1.pb.id)).truongBoPhanId).toBe(t.id);
    expect((await layPhongBan(p2.id)).truongBoPhanId).toBe(t.id);
    const nk = await layNhatKy('BO_NHIEM_TRUONG_BO_PHAN');
    expect(nk[1].chiTiet).toContain('[kiêm nhiệm từ ');
  });

  test('[CC-C-26] NV đã là trưởng phòng này → 400', async () => {
    const res = await boNhiem(PB.PKT, { nhanVienId: NV.quanly });
    expect(res.status).toBe(400);
  });

  test('[CC-C-27] bổ nhiệm vào phòng NGUNG_HOAT_DONG → 409', async () => {
    const q = await taoPhongCoViTri();
    const t = await taoNhanVien(q.vt.id);
    const pb = await taoPhongBan();
    expect((await doiTrangThai('phongBan', pb.id, 'NGUNG_HOAT_DONG')).status).toBe(200);
    const res = await boNhiem(pb.id, { nhanVienId: t.id, kiemNhiem: true });
    expect(res.status).toBe(409);
    expect((await layPhongBan(pb.id)).truongBoPhanId).toBeNull();
  });

  test('[CC-C-28] miễn nhiệm phòng chưa có trưởng (PNS) → 400', async () => {
    expect((await mienNhiem(PB.PNS)).status).toBe(400);
  });

  test('[CC-C-29] bổ nhiệm NV thường → tự gán quanLy + nhật ký; request kế tiếp có phạm vi không cần đăng nhập lại', async () => {
    const { pb, vt } = await taoPhongCoViTri();
    const t = await taoNhanVien(vt.id);
    const cap = await taoNhanVien(vt.id, { taiKhoan: false });
    const tk = await layToken(t.ten);
    expect((await goi('get', '/nhanVien', tk)).status).toBe(403);
    expect((await boNhiem(pb.id, { nhanVienId: t.id })).status).toBe(200);
    expect(await layVaiTro(t.nguoiDungId)).toContain('quanLy');
    const nk = await layNhatKy('TU_DONG_GAN_QUAN_LY');
    expect(nk).toHaveLength(1);
    expect(nk[0].nguoiDungId).toBe(t.nguoiDungId);
    const ds = await goi('get', '/nhanVien', tk);
    expect(ds.status).toBe(200);
    expect(ds.body.data.items.map((x) => x.id)).toContain(cap.id);
  });

  test('[CC-C-41] bổ nhiệm người THU_VIEC → 200 kèm canhBao + nhật ký "(đang thử việc)"; người CHINH_THUC không có canhBao', async () => {
    const { pb, vt } = await taoPhongCoViTri();
    const thuViec = await taoNhanVien(vt.id, { trangThai: 'THU_VIEC' });
    const chinhThuc = await taoNhanVien(vt.id);

    const r1 = await boNhiem(pb.id, { nhanVienId: thuViec.id });
    expect(r1.status).toBe(200);
    expect(r1.body.data.canhBao).toMatch(/đang thử việc/);
    expect((await layPhongBan(pb.id)).truongBoPhanId).toBe(thuViec.id);

    const r2 = await boNhiem(pb.id, { nhanVienId: chinhThuc.id });
    expect(r2.status).toBe(200);
    expect(r2.body.data.canhBao).toBeNull();

    const nk = await layNhatKy('BO_NHIEM_TRUONG_BO_PHAN');
    expect(nk).toHaveLength(2);
    expect(nk[0].chiTiet).toContain('(đang thử việc)');
    expect(nk[1].chiTiet).not.toContain('(đang thử việc)');
  });

  test('[CC-C-30] miễn nhiệm trưởng tự gán quanLy (1 phòng) → gỡ quanLy, nhật ký; GET /nhanVien 403 ngay', async () => {
    const { pb, vt } = await taoPhongCoViTri();
    const t = await taoNhanVien(vt.id);
    expect((await boNhiem(pb.id, { nhanVienId: t.id })).status).toBe(200);
    const tk = await layToken(t.ten);
    expect((await goi('get', '/nhanVien', tk)).status).toBe(200);
    expect((await mienNhiem(pb.id)).status).toBe(200);
    expect(await layVaiTro(t.nguoiDungId)).not.toContain('quanLy');
    expect(await layNhatKy('TU_DONG_GO_QUAN_LY')).toHaveLength(1);
    expect((await goi('get', '/nhanVien', tk)).status).toBe(403);
  });

  test('[CC-C-31] miễn nhiệm quanly có vai trò từ seed → giữ quanLy, phạm vi rỗng', async () => {
    expect((await mienNhiem(PB.PKT)).status).toBe(200);
    expect((await layPhongBan(PB.PKT)).truongBoPhanId).toBeNull();
    expect(await layVaiTro(3)).toContain('quanLy');
    expect(await layNhatKy('TU_DONG_GO_QUAN_LY')).toHaveLength(0);
    const ds = await goi('get', '/nhanVien', token.quanly);
    expect(ds.status).toBe(200);
    expect(ds.body.data.items).toHaveLength(0);
  });

  // Phòng P (con PKT do quanly làm trưởng), T trưởng P, X là NV P có đơn CHO_DUYET
  async function dungPhongCoDon() {
    const { pb, vt } = await taoPhongCoViTri(PB.PKT);
    const t = await taoNhanVien(vt.id);
    const x = await taoNhanVien(vt.id);
    expect((await boNhiem(pb.id, { nhanVienId: t.id })).status).toBe(200);
    const donId = await chenDon(x.id);
    return { pb, vt, t, x, donId, tkT: await layToken(t.ten) };
  }
  const trangThaiDon = async (id) => (await pool.execute('SELECT trangThai, nguoiDuyetId FROM dondexuatnghiphep WHERE id = ?', [id]))[0][0];

  test('[CC-C-32] miễn nhiệm T rồi T duyệt đơn → bị chặn; người duyệt chuyển lên trưởng phòng cha (quanly)', async () => {
    const { pb, t, donId, tkT } = await dungPhongCoDon();
    expect((await mienNhiem(pb.id)).status).toBe(200);
    const res = await goi('post', `/donNghiPhep/${donId}/duyet`, tkT).send({});
    expect([403, 404]).toContain(res.status);
    expect((await trangThaiDon(donId)).trangThai).toBe('CHO_DUYET');
    const ds = await goi('get', '/donNghiPhep?trangThai=CHO_DUYET', token.quanly);
    expect(ds.status).toBe(200);
    const items = ds.body.data.items ?? ds.body.data;
    const don = items.find((d) => d.id === donId);
    expect(don.nguoiDuyetDuKien).toMatchObject({ loai: 'TRUONG_BO_PHAN', nhanVienId: NV.quanly });
    expect(don.nguoiDuyetDuKien.nhanVienId).not.toBe(t.id);
    const duyet = await goi('post', `/donNghiPhep/${donId}/duyet`, token.quanly).send({});
    expect(duyet.status).toBe(200);
    expect(await trangThaiDon(donId)).toMatchObject({ trangThai: 'DA_DUYET', nguoiDuyetId: NV.quanly });
  });

  test('[CC-C-33] bổ nhiệm T2 thay T → T2 duyệt được ngay, T cũ thì không', async () => {
    const { pb, vt, donId, tkT } = await dungPhongCoDon();
    const t2 = await taoNhanVien(vt.id);
    const tkT2 = await layToken(t2.ten);
    expect((await boNhiem(pb.id, { nhanVienId: t2.id })).status).toBe(200);
    const cu = await goi('post', `/donNghiPhep/${donId}/duyet`, tkT).send({});
    expect([403, 404]).toContain(cu.status);
    expect((await trangThaiDon(donId)).trangThai).toBe('CHO_DUYET');
    const moi = await goi('post', `/donNghiPhep/${donId}/duyet`, tkT2).send({});
    expect(moi.status).toBe(200);
    expect(await trangThaiDon(donId)).toMatchObject({ trangThai: 'DA_DUYET', nguoiDuyetId: t2.id });
  });

  test('[CC-C-34] HR điều chuyển / cho nghỉ việc / tạm nghỉ trưởng phòng → 409 yêu cầu bổ nhiệm/miễn nhiệm trước', async () => {
    const dc = await goi('post', `/nhanVien/${NV.quanly}/dieuChuyen`, token.hr).send({ chucDanhPhongBanId: 5, lyDo: 'Kịch bản CC' });
    expect(dc.status).toBe(409);
    expect(dc.body.message).toMatch(/trưởng bộ phận/);
    for (const trangThaiLamViec of ['DA_NGHI_VIEC', 'TAM_NGHI']) {
      const r = await goi('post', `/nhanVien/${NV.quanly}/doiTrangThai`, token.hr).send({ trangThaiLamViec, lyDo: 'Kịch bản CC' });
      expect(r.status).toBe(409);
    }
    const [[nv]] = await pool.execute('SELECT chucDanhPhongBanId, trangThaiLamViec FROM nhanvien WHERE id = 3');
    expect(nv).toEqual({ chucDanhPhongBanId: 3, trangThaiLamViec: 'CHINH_THUC' });
  });

  test('[CC-C-35] đồng thời giamDoc bổ nhiệm X và HR cho X nghỉ việc → chỉ một bên thành công', async () => {
    const { pb, vt } = await taoPhongCoViTri();
    const x = await taoNhanVien(vt.id);
    const kq = await Promise.all([
      boNhiem(pb.id, { nhanVienId: x.id }),
      goi('post', `/nhanVien/${x.id}/doiTrangThai`, token.hr).send({ trangThaiLamViec: 'DA_NGHI_VIEC', lyDo: 'Kịch bản CC' }),
    ]);
    expect(kq.map((r) => r.status).sort()).toEqual([200, 409]);
    const [[nv]] = await pool.execute('SELECT trangThaiLamViec FROM nhanvien WHERE id = ?', [x.id]);
    const truong = (await layPhongBan(pb.id)).truongBoPhanId;
    expect(truong === x.id && nv.trangThaiLamViec === 'DA_NGHI_VIEC').toBe(false);
  });

  test('[CC-C-36] 2 giamDoc bổ nhiệm 2 người khác nhau song song → DB nhất quán', async () => {
    const { pb, vt } = await taoPhongCoViTri();
    const a = await taoNhanVien(vt.id);
    const b = await taoNhanVien(vt.id);
    const kq = await Promise.all([
      boNhiem(pb.id, { nhanVienId: a.id }, token.giamdoc),
      boNhiem(pb.id, { nhanVienId: b.id }, token.giamdoc2),
    ]);
    const ma = kq.map((r) => r.status);
    expect(ma).toContain(200);
    ma.forEach((s) => expect([200, 409]).toContain(s));
    const truong = (await layPhongBan(pb.id)).truongBoPhanId;
    expect([a.id, b.id]).toContain(truong);
    const thang = truong === a.id ? a : b;
    const thua = truong === a.id ? b : a;
    expect(await layVaiTro(thang.nguoiDungId)).toContain('quanLy');
    expect(await layVaiTro(thua.nguoiDungId)).not.toContain('quanLy');
    const bn = await layNhatKy('BO_NHIEM_TRUONG_BO_PHAN');
    expect(bn).toHaveLength(ma.filter((s) => s === 200).length);
    if (bn.length === 2) expect(bn[1].chiTiet).toMatch(/thay nhanVienId=/);
  });

  test('[CC-C-37] đổi cha của P sang nhánh khác → phạm vi trưởng cha cũ mất P, trưởng cha mới có P ngay', async () => {
    const { pb } = await taoPhongCoViTri(PB.PKT);
    expect(coDinhBien((await goi('get', `/phongBan/${pb.id}`, token.quanly)).body.data.viTri)).toBe(true);
    expect(anDinhBien((await goi('get', `/phongBan/${pb.id}`, token.quanly2)).body.data.viTri)).toBe(true);
    expect((await goi('patch', `/phongBan/${pb.id}`, token.hr).send({ phongBanChaId: PB.PKD })).status).toBe(200);
    expect(anDinhBien((await goi('get', `/phongBan/${pb.id}`, token.quanly)).body.data.viTri)).toBe(true);
    expect(coDinhBien((await goi('get', `/phongBan/${pb.id}`, token.quanly2)).body.data.viTri)).toBe(true);
  });
});

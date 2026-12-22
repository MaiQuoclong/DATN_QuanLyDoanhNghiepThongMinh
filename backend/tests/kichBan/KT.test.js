// Kịch bản kiểm thử module KT — Khen thưởng & Kỷ luật (docs/kich-ban-kiem-thu/KT.md):
// B (phạm vi dữ liệu/IDOR), C (trạng thái & ca biên, đồng thời, tích hợp lương), D (hành trình người dùng).
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');

const MAT_KHAU = 'MatKhau@123';
const NV_GIAMDOC = 2;
const NV_QUANLY = 3;
const NV_HR = 4;
const NV_NHANVIEN = 5;
const NV_NHANVIEN2 = 6;
const NV_GIAMDOC2 = 8;
const NV_NHANVIEN3 = 10;

const NGAY_AN_TOAN = '2025-06-15';

const token = {};
let anhChup;
let mocNhatKy = 0;
let demTam = 0;

const dangNhap = (tenDangNhap, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

const bodyDeXuat = (ghiDe = {}) => ({
  nhanVienId: NV_NHANVIEN,
  loaiDeXuat: 'KHEN_THUONG',
  tieuDe: 'Khen thưởng dự án Q2',
  lyDo: 'Hoàn thành vượt tiến độ 2 tuần',
  soTienDeXuat: 1000000,
  ...ghiDe,
});

async function taoDeXuat(tk = token.quanly, ghiDe = {}) {
  const r = await goi('post', '/deXuatKhenThuongKyLuat', tk).send(bodyDeXuat(ghiDe));
  expect(r.status).toBe(201);
  return r.body.data;
}

const trinhKy = (id, nguoiKyDuyetId = NV_GIAMDOC, ghiDe = {}, tk = token.hr) =>
  goi('post', `/deXuatKhenThuongKyLuat/${id}/trinhKy`, tk).send({ nguoiKyDuyetId, ...ghiDe });

async function kyDaXem(id, tk = token.giamdoc, body = {}) {
  const xem = await goi('get', `/deXuatKhenThuongKyLuat/${id}`, tk);
  expect(xem.status).toBe(200);
  const d = xem.body.data;
  return goi('post', `/deXuatKhenThuongKyLuat/${id}/ky`, tk).send({
    ngayCapNhat: d.ngayCapNhat,
    soTienDaXem: d.soTienDeXuat,
    tieuDeDaXem: d.tieuDe,
    loaiDeXuatDaXem: d.loaiDeXuat,
    ...body,
  });
}

const bodyQuyetDinh = (ghiDe = {}) => ({
  nhanVienId: NV_NHANVIEN,
  loaiQuyetDinh: 'KHEN_THUONG',
  tieuDe: 'Quyết định khen thưởng trực tiếp',
  lyDo: 'Đóng góp nổi bật cho hệ thống',
  soTien: 500000,
  ngayBanHanh: NGAY_AN_TOAN,
  ...ghiDe,
});

async function taoTaiKhoanKhongHoSo(vaiTro) {
  demTam += 1;
  const ten = `qakt${Date.now() % 100000}${demTam}`;
  const hash = await bcrypt.hash(MAT_KHAU, 10);
  const [kq] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
    ten,
    `${ten}@qa.local`,
    hash,
  ]);
  await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro IN (?)', [
    kq.insertId,
    vaiTro,
  ]);
  const r = await dangNhap(ten);
  expect(r.status).toBe(200);
  return { id: kq.insertId, token: r.body.data.token };
}

async function taoNhanVienTam({ chucDanhPhongBanId = 5, ngayVaoLam = '2024-01-01', trangThaiLamViec = 'CHINH_THUC' } = {}) {
  demTam += 1;
  const ten = `qaktnv${Date.now() % 100000}${demTam}`;
  const hash = await bcrypt.hash(MAT_KHAU, 10);
  const [nd] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
    ten,
    `${ten}@qa.local`,
    hash,
  ]);
  await pool.query("INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = 'nhanVien'", [
    nd.insertId,
  ]);
  const ma = `QAT${Date.now() % 1000000}${demTam}`.slice(0, 18);
  const [nv] = await pool.execute(
    `INSERT INTO nhanvien (maNhanVien, nguoiDungId, hoVaTen, gioiTinh, ngaySinh, chucDanhPhongBanId, ngayVaoLam, trangThaiLamViec)
     VALUES (?, ?, 'NV QA KTKL', 'NAM', '1997-04-04', ?, ?, ?)`,
    [ma, nd.insertId, chucDanhPhongBanId, ngayVaoLam, trangThaiLamViec],
  );
  return { nguoiDungId: nd.insertId, nhanVienId: nv.insertId, maNhanVien: ma };
}

async function layNhatKy(hanhDong) {
  const [d] = await pool.execute('SELECT nguoiDungId, chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = ? ORDER BY id', [
    mocNhatKy,
    hanhDong,
  ]);
  return d;
}

const BANG_XOA = [
  'dexuatkhenthuongkyluat',
  'quyetdinhkhenthuongkyluat',
  'phieuluongnhanvien',
  'bangtonghopluong',
  'nhanvien',
  'nguoidung',
  'nhatkyhethong',
];

async function donDuLieu() {
  for (const bang of BANG_XOA) {
    if (bang === 'nguoidung') {
      await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anhChup.nguoidung]);
    }
    await pool.execute(`DELETE FROM ${bang} WHERE id > ?`, [anhChup[bang]]);
  }
  for (const nd of anhChup.nd) {
    await pool.execute('UPDATE nguoidung SET trangThai = ? WHERE id = ?', [nd.trangThai, nd.id]);
  }
  for (const nv of anhChup.nv) {
    await pool.execute('UPDATE nhanvien SET trangThaiLamViec = ?, chucDanhPhongBanId = ? WHERE id = ?', [
      nv.trangThaiLamViec,
      nv.chucDanhPhongBanId,
      nv.id,
    ]);
  }
  for (const bang of BANG_XOA) {
    await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
  }
}

beforeAll(async () => {
  anhChup = {};
  for (const bang of BANG_XOA) {
    anhChup[bang] = (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
  }
  anhChup.nd = (await pool.query('SELECT id, trangThai FROM nguoidung'))[0];
  anhChup.nv = (await pool.query('SELECT id, trangThaiLamViec, chucDanhPhongBanId FROM nhanvien'))[0];
  for (const ten of ['admin', 'giamdoc', 'giamdoc2', 'quanly', 'quanly2', 'hr', 'hr2', 'nhanvien', 'nhanvien2', 'nhanvien3']) {
    const r = await dangNhap(ten);
    expect(r.status).toBe(200);
    token[ten] = r.body.data.token;
  }
});

beforeEach(async () => {
  mocNhatKy = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong'))[0][0].m;
});

afterEach(donDuLieu);
afterAll(() => pool.end());

// =========================================================================
// B. PHẠM VI DỮ LIỆU / IDOR
// =========================================================================
describe('KT — B. Phạm vi dữ liệu / IDOR', () => {
  test('[KT-B-01] quanLy chỉ thấy đề xuất do chính mình tạo, xem đề xuất người khác 404', async () => {
    const dxQl1 = await taoDeXuat(token.quanly, { nhanVienId: NV_NHANVIEN });
    const dxQl2 = await taoDeXuat(token.quanly2, { nhanVienId: NV_NHANVIEN3 });

    const ds1 = await goi('get', '/deXuatKhenThuongKyLuat', token.quanly);
    expect(ds1.status).toBe(200);
    expect(ds1.body.data.items.every((x) => x.nguoiDeXuatId === NV_QUANLY)).toBe(true);
    expect((await goi('get', `/deXuatKhenThuongKyLuat/${dxQl1.id}`, token.quanly)).status).toBe(200);
    expect((await goi('get', `/deXuatKhenThuongKyLuat/${dxQl2.id}`, token.quanly)).status).toBe(404);
    expect((await goi('get', `/deXuatKhenThuongKyLuat/${dxQl1.id}`, token.quanly2)).status).toBe(404);
  });

  test('[KT-B-02] quanLy không đề xuất cho phòng khác (404) hoặc chính mình (400), phòng con được 201', async () => {
    expect((await goi('post', '/deXuatKhenThuongKyLuat', token.quanly).send(bodyDeXuat({ nhanVienId: NV_NHANVIEN3 }))).status).toBe(404);
    expect((await goi('post', '/deXuatKhenThuongKyLuat', token.quanly).send(bodyDeXuat({ nhanVienId: NV_QUANLY }))).status).toBe(400);
    const ok = await taoDeXuat(token.quanly, { nhanVienId: NV_NHANVIEN2 }); // PKT-PT phòng con PKT
    expect(ok.trangThai).toBe('CHO_DUYET');
  });

  test('[KT-B-03] không được sửa/xóa đề xuất do người khác tạo', async () => {
    const dx = await taoDeXuat(token.quanly, { nhanVienId: NV_NHANVIEN });
    expect((await goi('patch', `/deXuatKhenThuongKyLuat/${dx.id}`, token.quanly2).send({ tieuDe: 'Sửa lậu' })).status).toBe(404);
    expect((await goi('delete', `/deXuatKhenThuongKyLuat/${dx.id}`, token.quanly2)).status).toBe(404);
    expect((await goi('patch', `/deXuatKhenThuongKyLuat/${dx.id}`, token.hr).send({ tieuDe: 'HR sửa hộ' })).status).toBe(403);
    expect((await goi('delete', `/deXuatKhenThuongKyLuat/${dx.id}`, token.giamdoc)).status).toBe(403);
  });

  test('[KT-B-04] không tự xử lý/trình ký đề xuất về mình; giamdoc2 không ký/trả lại/từ chối đề xuất trình cho giamdoc', async () => {
    // giamdoc tạo đề xuất về HR (NV4) -> HR không được trình ký hoặc từ chối đề xuất về chính mình
    const dxVeHr = await taoDeXuat(token.giamdoc, { nhanVienId: NV_HR });
    expect((await trinhKy(dxVeHr.id, NV_GIAMDOC, {}, token.hr)).status).toBe(403);
    expect((await goi('post', `/deXuatKhenThuongKyLuat/${dxVeHr.id}/tuChoi`, token.hr).send({ ghiChuXuLy: 'Tự từ chối' })).status).toBe(
      403,
    );

    // hr2 trình cho giamdoc -> HR (NV4) cũng không được thu hồi đề xuất về chính mình
    expect((await trinhKy(dxVeHr.id, NV_GIAMDOC, {}, token.hr2)).status).toBe(200);
    expect((await goi('post', `/deXuatKhenThuongKyLuat/${dxVeHr.id}/thuHoi`, token.hr)).status).toBe(403);

    // giamdoc2 không được ký / trả lại / từ chối đề xuất trình cho giamdoc
    expect((await kyDaXem(dxVeHr.id, token.giamdoc2, { ngayBanHanh: NGAY_AN_TOAN })).status).toBe(403);
    expect(
      (await goi('post', `/deXuatKhenThuongKyLuat/${dxVeHr.id}/traLai`, token.giamdoc2).send({ ghiChuXuLy: 'Sai người ký' })).status,
    ).toBe(403);
    expect(
      (await goi('post', `/deXuatKhenThuongKyLuat/${dxVeHr.id}/tuChoi`, token.giamdoc2).send({ ghiChuXuLy: 'Sai người ký' })).status,
    ).toBe(403);
  });

  test('[KT-B-05] phạm vi xem quyết định: nhanvien/admin chỉ của mình, quanly PM+của mình, hr/giamdoc toàn công ty', async () => {
    const qdNv5 = (await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(bodyQuyetDinh({ nhanVienId: NV_NHANVIEN }))).body
      .data.quyetDinh;
    const qdNv10 = (await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(bodyQuyetDinh({ nhanVienId: NV_NHANVIEN3 }))).body
      .data.quyetDinh;

    expect((await goi('get', `/quyetDinhKhenThuongKyLuat/${qdNv5.id}`, token.nhanvien)).status).toBe(200);
    expect((await goi('get', `/quyetDinhKhenThuongKyLuat/${qdNv10.id}`, token.nhanvien)).status).toBe(404);
    expect((await goi('get', `/quyetDinhKhenThuongKyLuat/${qdNv5.id}`, token.admin)).status).toBe(404);

    expect((await goi('get', `/quyetDinhKhenThuongKyLuat/${qdNv5.id}`, token.quanly)).status).toBe(200);
    expect((await goi('get', `/quyetDinhKhenThuongKyLuat/${qdNv10.id}`, token.quanly)).status).toBe(404);
    expect((await goi('get', `/quyetDinhKhenThuongKyLuat/${qdNv10.id}`, token.hr)).status).toBe(200);
  });

  test('[KT-B-06] lập & hủy quyết định: không tự lập/hủy cho mình; chỉ người ký hủy, người ký bị khóa TK thì giamdoc2 hủy thay', async () => {
    expect((await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(bodyQuyetDinh({ nhanVienId: NV_GIAMDOC }))).status).toBe(
      400,
    );

    const qdVeGd2 = (await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(bodyQuyetDinh({ nhanVienId: NV_GIAMDOC2 }))).body
      .data.quyetDinh;
    // giamdoc2 không tự hủy QĐ về chính mình
    expect(
      (await goi('delete', `/quyetDinhKhenThuongKyLuat/${qdVeGd2.id}`, token.giamdoc2).send({ lyDo: 'Tự hủy QĐ của mình' })).status,
    ).toBe(403);

    const qd = (await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(bodyQuyetDinh({ nhanVienId: NV_NHANVIEN }))).body.data
      .quyetDinh;
    // Người ký còn hiệu lực -> giamdoc2 hủy bị 403
    expect((await goi('delete', `/quyetDinhKhenThuongKyLuat/${qd.id}`, token.giamdoc2).send({ lyDo: 'Hủy thay sớm' })).status).toBe(403);

    // Khóa tài khoản người ký (giamdoc) -> giamdoc2 hủy thay được 200
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = ?", [NV_GIAMDOC]);
    const huyThay = await goi('delete', `/quyetDinhKhenThuongKyLuat/${qd.id}`, token.giamdoc2).send({ lyDo: 'Người ký đã bị khóa TK' });
    expect(huyThay.status).toBe(200);
  });

  test('[KT-B-07] tài khoản chưa có hồ sơ nhân viên bị chặn 403 ở thao tác ghi KTKL', async () => {
    const hrKhongHs = await taoTaiKhoanKhongHoSo(['HR']);
    const gdKhongHs = await taoTaiKhoanKhongHoSo(['giamDoc']);
    const dx = await taoDeXuat(token.quanly);

    expect((await goi('post', '/deXuatKhenThuongKyLuat', hrKhongHs.token).send(bodyDeXuat({ nguoiKyDuyetId: NV_GIAMDOC }))).status).toBe(
      403,
    );
    expect((await trinhKy(dx.id, NV_GIAMDOC, {}, hrKhongHs.token)).status).toBe(403);
    expect((await goi('post', '/quyetDinhKhenThuongKyLuat', gdKhongHs.token).send(bodyQuyetDinh())).status).toBe(403);
  });

  test('[KT-B-08] Admin thuần bị ẩn chiTiet của mọi hành động KTKL trong nhatKyHeThong, giamDoc thấy đầy đủ', async () => {
    const dx = await taoDeXuat(token.quanly);
    await trinhKy(dx.id, NV_GIAMDOC);
    await kyDaXem(dx.id, token.giamdoc, { ngayBanHanh: NGAY_AN_TOAN });

    for (const hanhDong of ['TAO_DE_XUAT_KTKL', 'TRINH_KY_KTKL', 'KY_QUYET_DINH_KTKL']) {
      const rAdmin = await goi('get', `/nhatKyHeThong?hanhDong=${hanhDong}`, token.admin);
      expect(rAdmin.status).toBe(200);
      expect(rAdmin.body.data.items[0].chiTiet).toMatch(/Ẩn chi tiết nhạy cảm/i);

      const rGd = await goi('get', `/nhatKyHeThong?hanhDong=${hanhDong}`, token.giamdoc);
      expect(rGd.status).toBe(200);
      expect(rGd.body.data.items[0].chiTiet).not.toMatch(/Ẩn chi tiết nhạy cảm/i);
    }
  });

  test('[KT-B-09] chuông viecCanChuY đếm đúng DE_XUAT_CHO_XU_LY (HR) và DE_XUAT_CHO_KY (đúng giamDoc được trình)', async () => {
    const truocHr = (await goi('get', '/viecCanChuY', token.hr)).body.data.theoLoai.DE_XUAT_CHO_XU_LY;
    const truocGd1 = (await goi('get', '/viecCanChuY', token.giamdoc)).body.data.theoLoai.DE_XUAT_CHO_KY;
    const truocGd2 = (await goi('get', '/viecCanChuY', token.giamdoc2)).body.data.theoLoai.DE_XUAT_CHO_KY;

    const dx = await taoDeXuat(token.quanly);
    expect((await goi('get', '/viecCanChuY', token.hr)).body.data.theoLoai.DE_XUAT_CHO_XU_LY).toBe(truocHr + 1);

    await trinhKy(dx.id, NV_GIAMDOC);
    expect((await goi('get', '/viecCanChuY', token.hr)).body.data.theoLoai.DE_XUAT_CHO_XU_LY).toBe(truocHr);
    expect((await goi('get', '/viecCanChuY', token.giamdoc)).body.data.theoLoai.DE_XUAT_CHO_KY).toBe(truocGd1 + 1);
    expect((await goi('get', '/viecCanChuY', token.giamdoc2)).body.data.theoLoai.DE_XUAT_CHO_KY).toBe(truocGd2);

    await kyDaXem(dx.id, token.giamdoc, { ngayBanHanh: NGAY_AN_TOAN });
    expect((await goi('get', '/viecCanChuY', token.giamdoc)).body.data.theoLoai.DE_XUAT_CHO_KY).toBe(truocGd1);
  });
});

// =========================================================================
// C. TRẠNG THÁI & CA BIÊN
// =========================================================================
describe('KT — C. Trạng thái & ca biên', () => {
  test('[KT-C-01] tạo đề xuất: validate 400, TAM_NGHI+KY_LUAT 409 nhưng TAM_NGHI+KHEN_THUONG 201, HR tạo vào thẳng CHO_KY', async () => {
    expect((await goi('post', '/deXuatKhenThuongKyLuat', token.quanly).send(bodyDeXuat({ tieuDe: 'Ab' }))).status).toBe(400);
    expect((await goi('post', '/deXuatKhenThuongKyLuat', token.quanly).send(bodyDeXuat({ soTienDeXuat: -100 }))).status).toBe(400);
    expect((await goi('post', '/deXuatKhenThuongKyLuat', token.quanly).send(bodyDeXuat({ loaiDeXuat: 'KHAC' }))).status).toBe(400);

    // NV tạm TAM_NGHI: KY_LUAT -> 409, KHEN_THUONG -> 201
    const nvTamNghi = await taoNhanVienTam({ trangThaiLamViec: 'TAM_NGHI' });
    expect(
      (
        await goi('post', '/deXuatKhenThuongKyLuat', token.hr).send(
          bodyDeXuat({ nhanVienId: nvTamNghi.nhanVienId, loaiDeXuat: 'KY_LUAT', nguoiKyDuyetId: NV_GIAMDOC }),
        )
      ).status,
    ).toBe(409);
    const ktTamNghi = await taoDeXuat(token.hr, {
      nhanVienId: nvTamNghi.nhanVienId,
      loaiDeXuat: 'KHEN_THUONG',
      nguoiKyDuyetId: NV_GIAMDOC,
    });
    expect(ktTamNghi.trangThai).toBe('CHO_KY');
    expect(ktTamNghi.nguoiXuLyId).toBe(NV_GIAMDOC);

    // HR lập trực tiếp thiếu nguoiKyDuyetId -> 400
    expect((await goi('post', '/deXuatKhenThuongKyLuat', token.hr).send(bodyDeXuat())).status).toBe(400);
  });

  test('[KT-C-02] sửa/xóa đề xuất: no-op 400 KHONG_CO_THAY_DOI, đã trình ký 409, NV chuyển phòng 404, hợp lệ 200', async () => {
    const dx = await taoDeXuat(token.quanly);
    const noOp = await goi('patch', `/deXuatKhenThuongKyLuat/${dx.id}`, token.quanly).send({
      tieuDe: dx.tieuDe,
      soTienDeXuat: dx.soTienDeXuat,
    });
    expect(noOp.status).toBe(400);
    expect(noOp.body.maLoi).toBe('KHONG_CO_THAY_DOI');

    const ok = await goi('patch', `/deXuatKhenThuongKyLuat/${dx.id}`, token.quanly).send({ tieuDe: 'Tiêu đề đã sửa' });
    expect(ok.status).toBe(200);
    expect(await layNhatKy('SUA_DE_XUAT_KTKL')).toHaveLength(1);

    // Chuyển NV5 sang vị trí thuộc PKD -> quanly sửa lại bị 404
    const [[vtPkd]] = await pool.execute('SELECT chucDanhPhongBanId FROM nhanvien WHERE id = ?', [NV_NHANVIEN3]);
    await pool.execute('UPDATE nhanvien SET chucDanhPhongBanId = ? WHERE id = ?', [vtPkd.chucDanhPhongBanId, NV_NHANVIEN]);
    expect((await goi('patch', `/deXuatKhenThuongKyLuat/${dx.id}`, token.quanly).send({ tieuDe: 'Sửa sau điều chuyển' })).status).toBe(404);

    // Trả lại phòng cũ, trình ký -> không sửa/xóa được nữa (409)
    await pool.execute('UPDATE nhanvien SET chucDanhPhongBanId = ? WHERE id = ?', [
      anhChup.nv.find((n) => n.id === NV_NHANVIEN).chucDanhPhongBanId,
      NV_NHANVIEN,
    ]);
    await trinhKy(dx.id, NV_GIAMDOC);
    expect((await goi('patch', `/deXuatKhenThuongKyLuat/${dx.id}`, token.quanly).send({ tieuDe: 'Sửa khi CHO_KY' })).status).toBe(409);
    expect((await goi('delete', `/deXuatKhenThuongKyLuat/${dx.id}`, token.quanly)).status).toBe(409);

    // Xóa hợp lệ khi CHO_DUYET
    const dx2 = await taoDeXuat(token.quanly);
    expect((await goi('delete', `/deXuatKhenThuongKyLuat/${dx2.id}`, token.quanly)).status).toBe(200);
    expect(await layNhatKy('XOA_DE_XUAT_KTKL')).toHaveLength(1);
  });

  test('[KT-C-03] HR trình ký: chỉnh tiền che giá trị trong nhật ký, đổi người ký 200, gửi lại y hệt 400 KHONG_CO_THAY_DOI, người ký bị khóa 400', async () => {
    const dx = await taoDeXuat(token.quanly, { soTienDeXuat: 1000000 });
    const r1 = await trinhKy(dx.id, NV_GIAMDOC, { soTienDeXuat: 1200000, ghiChuXuLy: 'Đã thẩm định' });
    expect(r1.status).toBe(200);
    expect(r1.body.data.trangThai).toBe('CHO_KY');
    const nk = await layNhatKy('TRINH_KY_KTKL');
    expect(nk[0].chiTiet).toContain('soTienDeXuat=(đã chỉnh)');
    expect(nk[0].chiTiet).not.toContain('1000000');

    // Gửi lại y hệt khi CHO_KY -> 400 KHONG_CO_THAY_DOI
    const noOp = await trinhKy(dx.id, NV_GIAMDOC, { ghiChuXuLy: 'Đã thẩm định' });
    expect(noOp.status).toBe(400);
    expect(noOp.body.maLoi).toBe('KHONG_CO_THAY_DOI');

    // Đổi sang giamdoc2 -> 200
    expect((await trinhKy(dx.id, NV_GIAMDOC2)).status).toBe(200);

    // Người ký không phải giamDoc -> 400; người ký bị khóa TK -> 400
    expect((await trinhKy(dx.id, NV_QUANLY)).status).toBe(400);
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = ?", [NV_GIAMDOC]);
    expect((await trinhKy(dx.id, NV_GIAMDOC)).status).toBe(400);
  });

  test('[KT-C-04] từ chối đề xuất: thiếu lý do 400, HR từ chối CHO_DUYET 200, giamdoc từ chối CHO_KY 200, sai vai/trạng thái bị chặn', async () => {
    const dx1 = await taoDeXuat(token.quanly);
    expect((await goi('post', `/deXuatKhenThuongKyLuat/${dx1.id}/tuChoi`, token.hr).send({ ghiChuXuLy: 'ab' })).status).toBe(400);
    expect(
      (await goi('post', `/deXuatKhenThuongKyLuat/${dx1.id}/tuChoi`, token.giamdoc).send({ ghiChuXuLy: 'Chưa trình ký' })).status,
    ).toBe(403);
    const tc1 = await goi('post', `/deXuatKhenThuongKyLuat/${dx1.id}/tuChoi`, token.hr).send({ ghiChuXuLy: 'Chưa đủ minh chứng' });
    expect(tc1.status).toBe(200);
    expect(tc1.body.data.trangThai).toBe('TU_CHOI');
    expect((await goi('post', `/deXuatKhenThuongKyLuat/${dx1.id}/tuChoi`, token.hr).send({ ghiChuXuLy: 'Từ chối lần 2' })).status).toBe(
      409,
    );

    const dx2 = await taoDeXuat(token.quanly);
    await trinhKy(dx2.id, NV_GIAMDOC);
    expect((await goi('post', `/deXuatKhenThuongKyLuat/${dx2.id}/tuChoi`, token.hr).send({ ghiChuXuLy: 'HR từ chối CHO_KY' })).status).toBe(
      409,
    );
    const tc2 = await goi('post', `/deXuatKhenThuongKyLuat/${dx2.id}/tuChoi`, token.giamdoc).send({
      ghiChuXuLy: 'Không đồng ý mức thưởng',
    });
    expect(tc2.status).toBe(200);
    expect(tc2.body.data.trangThai).toBe('TU_CHOI');
  });

  test('[KT-C-05] Giám đốc trả lại (CHO_KY -> CHO_DUYET) và HR thu hồi (CHO_KY -> CHO_DUYET)', async () => {
    const dx = await taoDeXuat(token.quanly);
    // Thu hồi khi đang CHO_DUYET -> 409
    expect((await goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/thuHoi`, token.hr)).status).toBe(409);

    await trinhKy(dx.id, NV_GIAMDOC);
    expect((await goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/traLai`, token.giamdoc).send({ ghiChuXuLy: '' })).status).toBe(400);

    const tl = await goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/traLai`, token.giamdoc).send({ ghiChuXuLy: 'Bổ sung biên bản' });
    expect(tl.status).toBe(200);
    expect(tl.body.data.trangThai).toBe('CHO_DUYET');
    expect(tl.body.data.ghiChuXuLy).toContain('Trả lại: Bổ sung biên bản');

    await trinhKy(dx.id, NV_GIAMDOC);
    const th = await goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/thuHoi`, token.hr);
    expect(th.status).toBe(200);
    expect(th.body.data.trangThai).toBe('CHO_DUYET');
    expect(th.body.data.nguoiXuLyId).toBeNull();
    expect(await layNhatKy('THU_HOI_DE_XUAT_KTKL')).toHaveLength(1);
  });

  test('[KT-C-06] Giám đốc ký: thiếu ngayCapNhat 400, sai bản đã xem 409, ngày trước ngayVaoLam/tương lai 400, hợp lệ 201', async () => {
    const dx = await taoDeXuat(token.quanly);
    await trinhKy(dx.id, NV_GIAMDOC);

    // Thiếu ngayCapNhat -> 400
    expect((await goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/ky`, token.giamdoc).send({ ngayBanHanh: NGAY_AN_TOAN })).status).toBe(400);

    // Sai soTienDaXem (lệch bản đã xem trong cùng 1 giây DATETIME) -> 409
    const xem = (await goi('get', `/deXuatKhenThuongKyLuat/${dx.id}`, token.giamdoc)).body.data;
    expect(
      (
        await goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/ky`, token.giamdoc).send({
          ngayCapNhat: xem.ngayCapNhat,
          soTienDaXem: 999,
          ngayBanHanh: NGAY_AN_TOAN,
        })
      ).status,
    ).toBe(409);

    // Ngày trước ngày vào làm (NV5 = 2024-06-03) -> 400; ngày sau cuối tháng hiện tại -> 400
    expect((await kyDaXem(dx.id, token.giamdoc, { ngayBanHanh: '2024-05-01' })).status).toBe(400);
    expect((await kyDaXem(dx.id, token.giamdoc, { ngayBanHanh: '2099-01-01' })).status).toBe(400);

    // Ký hợp lệ -> 201
    const ky = await kyDaXem(dx.id, token.giamdoc, { ngayBanHanh: NGAY_AN_TOAN });
    expect(ky.status).toBe(201);
    expect(ky.body.data.quyetDinh.soQuyetDinh).toMatch(/^QD2025-/);
    const sauKy = (await goi('get', `/deXuatKhenThuongKyLuat/${dx.id}`, token.hr)).body.data;
    expect(sauKy.trangThai).toBe('DA_DUYET');
    expect(sauKy.quyetDinhId).toBe(ky.body.data.quyetDinh.id);
    expect(await layNhatKy('KY_QUYET_DINH_KTKL')).toHaveLength(1);
  });

  test('[KT-C-07] lập quyết định trực tiếp: tự sinh số không trùng số vừa hủy, chặn TAM_NGHI+KY_LUAT, cảnh báo không có HĐ', async () => {
    const r1 = await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(bodyQuyetDinh({ ngayBanHanh: '2024-07-10' }));
    expect(r1.status).toBe(201);
    const so1 = r1.body.data.quyetDinh.soQuyetDinh;

    // Hủy QĐ vừa lập -> lập lại trong cùng năm 2024 không được cấp trùng lại so1
    await goi('delete', `/quyetDinhKhenThuongKyLuat/${r1.body.data.quyetDinh.id}`, token.giamdoc).send({ lyDo: 'Hủy test số QĐ' });
    const r2 = await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(bodyQuyetDinh({ ngayBanHanh: '2024-07-12' }));
    expect(r2.status).toBe(201);
    expect(r2.body.data.quyetDinh.soQuyetDinh).not.toBe(so1);

    // NV tạm TAM_NGHI: KY_LUAT -> 409, KHEN_THUONG -> 201
    const nvTamNghi = await taoNhanVienTam({ trangThaiLamViec: 'TAM_NGHI' });
    expect(
      (
        await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(
          bodyQuyetDinh({ nhanVienId: nvTamNghi.nhanVienId, loaiQuyetDinh: 'KY_LUAT', ngayBanHanh: NGAY_AN_TOAN }),
        )
      ).status,
    ).toBe(409);
    const rTamNghi = await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(
      bodyQuyetDinh({ nhanVienId: nvTamNghi.nhanVienId, loaiQuyetDinh: 'KHEN_THUONG', ngayBanHanh: NGAY_AN_TOAN }),
    );
    expect(rTamNghi.status).toBe(201);

    // NV tạm chưa có hợp đồng trong tháng ban hành -> có canhBao
    const nvKhongHd = await taoNhanVienTam({ ngayVaoLam: '2024-01-01' });
    const rKhongHd = await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(
      bodyQuyetDinh({ nhanVienId: nvKhongHd.nhanVienId, ngayBanHanh: '2024-07-15' }),
    );
    expect(rKhongHd.status).toBe(201);
    expect(rKhongHd.body.data.canhBao).toMatch(/không có hợp đồng/i);
  });

  test('[KT-C-08] tích hợp KTKL ↔ Bảng lương: cộng/trừ bảng BAN_NHAP, cắt trần 30% + canhBao, chặn tháng CHO_DUYET/DA_DUYET', async () => {
    const thang = 8;
    const nam = 2024;
    const ngay = '2024-08-15';
    await pool.execute('DELETE FROM bangtonghopluong WHERE thang = ? AND nam = ?', [thang, nam]);
    const [bl] = await pool.execute(
      `INSERT INTO bangtonghopluong (maBangLuong, thang, nam, tongChiPhiLuong, trangThai, nguoiLapId)
       VALUES ('BL2024-08-KT', ?, ?, 15000000, 'BAN_NHAP', ?)`,
      [thang, nam, NV_HR],
    );
    const bangId = bl.insertId;
    await pool.execute(
      `INSERT INTO phieuluongnhanvien (bangTongHopLuongId, nhanVienId, soNgayCongThucTe, luongCoBan, luongLamThemOT, thuongKPI, tongPhuCap, khauTruBaoHiem, khauTruThueTNCN)
       VALUES (?, ?, 22, 15000000, 0, 0, 1000000, 1575000, 0)`,
      [bangId, NV_NHANVIEN],
    );

    // Lập QĐ kỷ luật bồi thường vượt 30% lương thực trả -> bị cắt trần và có canhBao
    const kl = await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(
      bodyQuyetDinh({ loaiQuyetDinh: 'KY_LUAT', soTien: 10000000, ngayBanHanh: ngay }),
    );
    expect(kl.status).toBe(201);
    expect(kl.body.data.canhBao).toMatch(/30%/i);
    const [[pl]] = await pool.execute('SELECT thuongKPI FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
      bangId,
      NV_NHANVIEN,
    ]);
    expect(Number(pl.thuongKPI)).toBeLessThan(0);
    expect(Math.abs(Number(pl.thuongKPI))).toBeLessThan(10000000);

    // Khóa bảng lương -> lập QĐ cùng tháng bị 409
    await pool.execute("UPDATE bangtonghopluong SET trangThai = 'CHO_DUYET' WHERE id = ?", [bangId]);
    expect((await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(bodyQuyetDinh({ ngayBanHanh: ngay }))).status).toBe(409);
  });

  test('[KT-C-09] hủy quyết định: thiếu lý do 400, bảng lương khóa 409, bảng BAN_NHAP hoàn tiền và đưa đề xuất về CHO_DUYET', async () => {
    const thang = 9;
    const nam = 2024;
    const ngay = '2024-09-10';
    await pool.execute('DELETE FROM bangtonghopluong WHERE thang = ? AND nam = ?', [thang, nam]);
    const [bl] = await pool.execute(
      `INSERT INTO bangtonghopluong (maBangLuong, thang, nam, tongChiPhiLuong, trangThai, nguoiLapId)
       VALUES ('BL2024-09-KT', ?, ?, 15000000, 'BAN_NHAP', ?)`,
      [thang, nam, NV_HR],
    );
    const bangId = bl.insertId;
    await pool.execute(
      `INSERT INTO phieuluongnhanvien (bangTongHopLuongId, nhanVienId, soNgayCongThucTe, luongCoBan, luongLamThemOT, thuongKPI, tongPhuCap, khauTruBaoHiem, khauTruThueTNCN)
       VALUES (?, ?, 22, 15000000, 0, 0, 1000000, 1575000, 0)`,
      [bangId, NV_NHANVIEN],
    );

    const dx = await taoDeXuat(token.quanly, { soTienDeXuat: 800000 });
    await trinhKy(dx.id, NV_GIAMDOC);
    const ky = await kyDaXem(dx.id, token.giamdoc, { ngayBanHanh: ngay });
    const qdId = ky.body.data.quyetDinh.id;

    // Thiếu lý do -> 400
    expect((await goi('delete', `/quyetDinhKhenThuongKyLuat/${qdId}`, token.giamdoc).send({ lyDo: 'ab' })).status).toBe(400);

    // Bảng lương DA_DUYET -> 409
    await pool.execute("UPDATE bangtonghopluong SET trangThai = 'DA_DUYET' WHERE id = ?", [bangId]);
    expect((await goi('delete', `/quyetDinhKhenThuongKyLuat/${qdId}`, token.giamdoc).send({ lyDo: 'Hủy khi đã duyệt' })).status).toBe(409);

    // Bảng lương BAN_NHAP -> hủy 200, hoàn tiền về 0, đề xuất về CHO_DUYET
    await pool.execute("UPDATE bangtonghopluong SET trangThai = 'BAN_NHAP' WHERE id = ?", [bangId]);
    const huy = await goi('delete', `/quyetDinhKhenThuongKyLuat/${qdId}`, token.giamdoc).send({ lyDo: 'Ký nhầm mức thưởng' });
    expect(huy.status).toBe(200);
    const [[pl]] = await pool.execute('SELECT thuongKPI FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
      bangId,
      NV_NHANVIEN,
    ]);
    expect(Number(pl.thuongKPI)).toBe(0);
    const dxSau = (await goi('get', `/deXuatKhenThuongKyLuat/${dx.id}`, token.hr)).body.data;
    expect(dxSau.trangThai).toBe('CHO_DUYET');
    expect(dxSau.quyetDinhId).toBeNull();
    expect(dxSau.nguoiXuLyId).toBeNull();
    expect(await layNhatKy('HUY_QUYET_DINH_KTKL')).toHaveLength(1);
  });

  test('[KT-C-10] đồng thời: 2 request ký cùng đề xuất → đúng 1 tạo QĐ, 1 trả 409; 2 request lập QĐ tự sinh số không trùng', async () => {
    const dx = await taoDeXuat(token.quanly);
    await trinhKy(dx.id, NV_GIAMDOC);
    const xem = (await goi('get', `/deXuatKhenThuongKyLuat/${dx.id}`, token.giamdoc)).body.data;
    const body = { ngayCapNhat: xem.ngayCapNhat, ngayBanHanh: NGAY_AN_TOAN };

    const [r1, r2] = await Promise.all([
      goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/ky`, token.giamdoc).send(body),
      goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/ky`, token.giamdoc).send(body),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);

    const [q1, q2] = await Promise.all([
      goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(bodyQuyetDinh({ ngayBanHanh: '2024-10-10' })),
      goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(bodyQuyetDinh({ ngayBanHanh: '2024-10-11' })),
    ]);
    expect([q1.status, q2.status]).toEqual([201, 201]);
    expect(q1.body.data.quyetDinh.soQuyetDinh).not.toBe(q2.body.data.quyetDinh.soQuyetDinh);
  });

  test('[KT-C-11] đồng thời (L1): lập quyết định song song với chuyển nhân viên sang DA_NGHI_VIEC không lỗi 500/deadlock', async () => {
    const nv = await taoNhanVienTam({ ngayVaoLam: '2024-01-01' });
    const [rQd, rNghi] = await Promise.all([
      goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send(
        bodyQuyetDinh({ nhanVienId: nv.nhanVienId, ngayBanHanh: NGAY_AN_TOAN }),
      ),
      goi('post', `/nhanVien/${nv.nhanVienId}/doiTrangThai`, token.hr).send({
        trangThaiLamViec: 'DA_NGHI_VIEC',
        lyDo: 'Nghỉ việc đồng thời',
      }),
    ]);
    expect([201, 409]).toContain(rQd.status);
    expect(rNghi.status).toBe(200);
    expect(rQd.status).not.toBe(500);
  });

  test('[KT-C-12] tham số truy vấn/route sai kiểu hoặc quá lớn trả 400/404, không 500', async () => {
    expect((await goi('get', '/deXuatKhenThuongKyLuat/abc', token.hr)).status).toBe(400);
    expect((await goi('get', '/deXuatKhenThuongKyLuat?trangThai=LA', token.hr)).status).toBe(400);
    expect((await goi('get', '/quyetDinhKhenThuongKyLuat/abc', token.hr)).status).toBe(400);
    expect((await goi('get', '/quyetDinhKhenThuongKyLuat?nam=99999999999', token.hr)).status).toBe(400);
    expect((await goi('get', '/quyetDinhKhenThuongKyLuat?loaiQuyetDinh=SAI', token.hr)).status).toBe(400);
  });
});

// =========================================================================
// D. HÀNH TRÌNH NGƯỜI DÙNG
// =========================================================================
describe('KT — D. Hành trình người dùng', () => {
  test('[KT-D-01] hành trình quanLy → HR → giamDoc: đề xuất → trình ký → trả lại → trình lại → ký cộng lương nháp → hủy hoàn tiền', async () => {
    const thang = 11;
    const nam = 2024;
    const ngay = '2024-11-12';
    await pool.execute('DELETE FROM bangtonghopluong WHERE thang = ? AND nam = ?', [thang, nam]);
    const [bl] = await pool.execute(
      `INSERT INTO bangtonghopluong (maBangLuong, thang, nam, tongChiPhiLuong, trangThai, nguoiLapId)
       VALUES ('BL2024-11-KTD', ?, ?, 15000000, 'BAN_NHAP', ?)`,
      [thang, nam, NV_HR],
    );
    await pool.execute(
      `INSERT INTO phieuluongnhanvien (bangTongHopLuongId, nhanVienId, soNgayCongThucTe, luongCoBan, luongLamThemOT, thuongKPI, tongPhuCap, khauTruBaoHiem, khauTruThueTNCN)
       VALUES (?, ?, 22, 15000000, 0, 0, 1000000, 1575000, 0)`,
      [bl.insertId, NV_NHANVIEN],
    );

    const dx = await taoDeXuat(token.quanly, { soTienDeXuat: 1000000 });
    expect((await trinhKy(dx.id, NV_GIAMDOC, { soTienDeXuat: 1500000 })).status).toBe(200);
    expect(
      (await goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/traLai`, token.giamdoc).send({ ghiChuXuLy: 'Điều chỉnh về 1.2tr' })).status,
    ).toBe(200);
    expect((await trinhKy(dx.id, NV_GIAMDOC, { soTienDeXuat: 1200000 })).status).toBe(200);

    const ky = await kyDaXem(dx.id, token.giamdoc, { ngayBanHanh: ngay });
    expect(ky.status).toBe(201);
    const [[pl1]] = await pool.execute('SELECT thuongKPI FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
      bl.insertId,
      NV_NHANVIEN,
    ]);
    expect(Number(pl1.thuongKPI)).toBe(1200000);

    const huy = await goi('delete', `/quyetDinhKhenThuongKyLuat/${ky.body.data.quyetDinh.id}`, token.giamdoc).send({
      lyDo: 'Hủy để chuyển sang tháng sau',
    });
    expect(huy.status).toBe(200);
    const [[pl2]] = await pool.execute('SELECT thuongKPI FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
      bl.insertId,
      NV_NHANVIEN,
    ]);
    expect(Number(pl2.thuongKPI)).toBe(0);
    expect((await goi('get', `/deXuatKhenThuongKyLuat/${dx.id}`, token.hr)).body.data.trangThai).toBe('CHO_DUYET');
  });

  test('[KT-D-02] hành trình HR → giamDoc → nhanVien: HR lập trực tiếp đề xuất kỷ luật bồi thường → Giám đốc ký → nhân viên xem QĐ', async () => {
    const dx = await taoDeXuat(token.hr, {
      nhanVienId: NV_NHANVIEN,
      loaiDeXuat: 'KY_LUAT',
      tieuDe: 'Bồi thường làm hỏng thiết bị',
      lyDo: 'Làm rơi hỏng màn hình công ty cấp phát',
      soTienDeXuat: 500000,
      nguoiKyDuyetId: NV_GIAMDOC,
    });
    expect(dx.trangThai).toBe('CHO_KY');

    const ky = await kyDaXem(dx.id, token.giamdoc, { ngayBanHanh: NGAY_AN_TOAN });
    expect(ky.status).toBe(201);
    const qdId = ky.body.data.quyetDinh.id;

    const xemNv = await goi('get', `/quyetDinhKhenThuongKyLuat/${qdId}`, token.nhanvien);
    expect(xemNv.status).toBe(200);
    expect(xemNv.body.data.loaiQuyetDinh).toBe('KY_LUAT');
    expect(xemNv.body.data.soTien).toBe(500000);
  });
});

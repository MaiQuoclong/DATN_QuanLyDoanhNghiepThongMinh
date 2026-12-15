// Giới hạn độ dài đơn nghỉ theo năm (docs/thiet-ke/gioi-han-don-nghi.md).
// Loại seed: 1 PHEP_NAM (trừ quỹ, soNgayToiDa NULL), 2 OM_DAU (30/năm, 40/60 theo thâm niên), 3 KET_HON (3/năm),
// 4 VIEC_TANG (3/năm), 5 KHONG_LUONG (không giới hạn). Năm 2021 cố định (không phụ thuộc CURDATE(), tháng chưa chốt).
// Mỗi test tự tạo nhân viên/quỹ/đơn và dọn theo ảnh chụp MAX(id).
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const nghiPhepService = require('../src/services/nghiPhepService');
const LoiUngDung = require('../src/utils/LoiUngDung');
const { tinhThamNienNam, tinhMucNgayNam, kiemTraVuotMucNam } = require('../src/utils/gioiHanNghiPhep');

const MAT_KHAU = 'MatKhau@123';
const NAM = 2021;
const LOAI_PHEP_NAM = 1;
const LOAI_OM = 2;
const LOAI_KET_HON = 3;
const LOAI_VIEC_TANG = 4;
const LOAI_KHONG_LUONG = 5;
let LOAI_NAM_3; // Loại không trừ quỹ giới hạn 3 ngày/năm (tạo tạm trong beforeAll để kiểm thử cơ chế cộng dồn năm)

const token = {};
let anhChup;
let demTen = 0;

const dangNhap = (tenDangNhap, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
const goi = (phuongThuc, duongDan, tk) => request(app)[phuongThuc](`/api/v1${duongDan}`).set('Authorization', `Bearer ${tk}`);

// Nhân viên tạm (PB4 không trưởng -> đơn đi lên quanly PB3) kèm token đăng nhập thật
async function taoNhanVien(ngayVaoLam = '2020-01-06') {
  demTen += 1;
  const ten = `qagh${Date.now() % 100000}${demTen}`;
  const res = await goi('post', '/nhanVien', token.hr).send({
    hoVaTen: 'Lê Giới Hạn',
    gioiTinh: 'NU',
    ngaySinh: '1960-05-20',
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
    matKhauMoi: 'GioiHan123',
  });
  expect(doi.status).toBe(200);
  const dn2 = await dangNhap(taiKhoan.tenDangNhap, 'GioiHan123');
  return { nhanVien, tk: dn2.body.data.token };
}

const taoDon = (tk, loaiNghiPhepId, ngayBatDau, ngayKetThuc, them = {}) =>
  goi('post', '/donNghiPhep', tk).send({ loaiNghiPhepId, ngayBatDau, ngayKetThuc, lyDo: 'Kiểm thử giới hạn năm', ...them });
async function taoDonOk(...thamSo) {
  const res = await taoDon(...thamSo);
  expect(res.status).toBe(201);
  return res.body.data;
}
async function datTrangThai(id, trangThai) {
  await pool.execute('UPDATE dondexuatnghiphep SET trangThai = ? WHERE id = ?', [trangThai, id]);
}

beforeAll(async () => {
  const lay = async (bang) => (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
  const maxLoaiGoc = await lay('loainghiphep');
  const [insLoai] = await pool.execute(
    "INSERT INTO loainghiphep (maLoai, tenLoai, soNgayToiDa, coLuong, truVaoQuyPhepNam, trangThai) VALUES ('NGHI_NAM_TEST', 'Nghỉ hạn mức năm', 3, 1, 0, 'DANG_AP_DUNG')",
  );
  LOAI_NAM_3 = insLoai.insertId;
  anhChup = {
    maxDon: await lay('dondexuatnghiphep'),
    maxQuy: await lay('quyngayphep'),
    maxNv: await lay('nhanvien'),
    maxNd: await lay('nguoidung'),
    maxNk: await lay('nhatkyhethong'),
    maxLoaiGoc,
    loai: (await pool.query('SELECT id, soNgayToiDa FROM loainghiphep'))[0],
  };
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien']) {
    const res = await dangNhap(ten);
    expect(res.status).toBe(200);
    token[ten] = res.body.data.token;
  }
});

afterEach(async () => {
  jest.restoreAllMocks();
  await pool.execute('DELETE FROM dondexuatnghiphep WHERE id > ?', [anhChup.maxDon]);
  await pool.execute('DELETE FROM quyngayphep WHERE id > ?', [anhChup.maxQuy]);
  for (const l of anhChup.loai) {
    await pool.execute('UPDATE loainghiphep SET soNgayToiDa = ? WHERE id = ?', [l.soNgayToiDa, l.id]);
  }
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [anhChup.maxNk]);
  await pool.execute('DELETE FROM quyngayphep WHERE nhanVienId > ?', [anhChup.maxNv]);
  await pool.execute('DELETE FROM nhanvien WHERE id > ?', [anhChup.maxNv]);
  await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anhChup.maxNd]);
  await pool.execute('DELETE FROM nguoidung WHERE id > ?', [anhChup.maxNd]);
  for (const bang of ['dondexuatnghiphep', 'quyngayphep', 'nhanvien', 'nguoidung', 'nhatkyhethong']) {
    await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
  }
});

afterAll(async () => {
  await pool.execute('DELETE FROM loainghiphep WHERE id > ?', [anhChup.maxLoaiGoc]);
  await pool.query('ALTER TABLE loainghiphep AUTO_INCREMENT = 1');
  await pool.end();
});

describe('Unit gioiHanNghiPhep', () => {
  const om = { maLoai: 'OM_DAU', soNgayToiDa: 30, truVaoQuyPhepNam: false };

  test.each([
    ['2006-01-02', 14, 30],
    ['2006-01-01', 15, 40],
    ['1992-01-02', 28, 40],
    ['1991-06-01', 29, 40],
    ['1991-01-01', 30, 60],
    ['1980-03-01', 40, 60],
  ])('ốm đau: vào làm %s -> thâm niên %i năm tới 01/01/2021 -> %i ngày/năm', (ngayVaoLam, thamNien, muc) => {
    expect(tinhThamNienNam(ngayVaoLam, NAM)).toBe(thamNien);
    expect(tinhMucNgayNam(om, ngayVaoLam, NAM)).toEqual({ mucNam: muc, thamNienNam: thamNien });
  });

  test('vào làm trong năm nghỉ: thâm niên 0, mức nền 30', () => {
    expect(tinhMucNgayNam(om, '2021-06-15', NAM)).toEqual({ mucNam: 30, thamNienNam: 0 });
  });

  test('HR nâng mức nền ốm đau lên 45: người ít thâm niên cũng 45, người 30 năm vẫn 60', () => {
    const omCao = { ...om, soNgayToiDa: 45 };
    expect(tinhMucNgayNam(omCao, '2020-01-06', NAM).mucNam).toBe(45);
    expect(tinhMucNgayNam(omCao, '1980-01-01', NAM).mucNam).toBe(60);
  });

  test('loại không trừ quỹ (không phải theo sự kiện) giữ soNgayToiDa; KET_HON/VIEC_TANG theo sự kiện -> null; trừ quỹ -> null', () => {
    expect(tinhMucNgayNam({ maLoai: 'NGHI_NAM_TEST', soNgayToiDa: 3, truVaoQuyPhepNam: false }, '1980-01-01', NAM)).toEqual({
      mucNam: 3,
      thamNienNam: null,
    });
    expect(tinhMucNgayNam({ maLoai: 'KET_HON', soNgayToiDa: 3, truVaoQuyPhepNam: false }, '1980-01-01', NAM)).toBeNull();
    expect(tinhMucNgayNam({ maLoai: 'VIEC_TANG', soNgayToiDa: 3, truVaoQuyPhepNam: false }, '1980-01-01', NAM)).toBeNull();
    expect(tinhMucNgayNam({ maLoai: 'KHONG_LUONG', soNgayToiDa: null, truVaoQuyPhepNam: false }, '2020-01-01', NAM)).toBeNull();
    expect(tinhMucNgayNam({ maLoai: 'PHEP_NAM', soNgayToiDa: 12, truVaoQuyPhepNam: true }, '2020-01-01', NAM)).toBeNull();
  });

  test('cộng nửa ngày không sai số số thực', () => {
    expect(kiemTraVuotMucNam({ mucNam: 30, daDuyet: 29.5, choDuyet: 0, soNgayMoi: 0.5 })).toEqual({ conLai: 0.5, vuot: false });
    expect(kiemTraVuotMucNam({ mucNam: 30, daDuyet: 29.5, choDuyet: 0, soNgayMoi: 1 }).vuot).toBe(true);
    expect(kiemTraVuotMucNam({ mucNam: 3, daDuyet: 0.1 + 0.2, choDuyet: 2.7, soNgayMoi: 0 }).conLai).toBe(0);
    // Đã dùng vượt mức (HR hạ mức sau đó): còn lại không âm
    expect(kiemTraVuotMucNam({ mucNam: 10, daDuyet: 20, choDuyet: 0, soNgayMoi: 0 })).toEqual({ conLai: 0, vuot: false });
  });
});

describe('Tạo đơn: chặn tổng theo năm', () => {
  test('loại hạn mức năm: 2 + 1 ngày -> 201; thêm nửa ngày -> 409 nêu còn 0 ngày, đã duyệt/chờ duyệt', async () => {
    const { tk } = await taoNhanVien();
    const don1 = await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-02');
    await datTrangThai(don1.id, 'DA_DUYET');
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-03', '2021-03-03');
    const res = await taoDon(tk, LOAI_NAM_3, '2021-03-04', '2021-03-04', { nuaNgay: true });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      'Loại "Nghỉ hạn mức năm" chỉ được nghỉ tối đa 3 ngày mỗi năm; năm 2021 bạn còn 0 ngày (đã duyệt 2, đang chờ duyệt 1)',
    );
  });

  test('vượt mức mỗi đơn vẫn trả 400 như cũ; kết hôn/việc tang theo sự kiện (nhiều đơn 3 ngày/năm được phép)', async () => {
    const { tk } = await taoNhanVien();
    const res = await taoDon(tk, LOAI_KET_HON, '2021-03-01', '2021-03-04');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Loại "Nghỉ kết hôn" chỉ được nghỉ tối đa 3 ngày mỗi đơn');
    // Điều 115 BLLĐ 2019: việc tang tính theo từng sự kiện
    await taoDonOk(tk, LOAI_VIEC_TANG, '2021-03-01', '2021-03-03');
    await taoDonOk(tk, LOAI_VIEC_TANG, '2021-06-07', '2021-06-09');
  });

  test('đơn TU_CHOI / DA_HUY không tính; hủy xong tạo lại được', async () => {
    const { tk } = await taoNhanVien();
    const don1 = await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-03');
    expect((await taoDon(tk, LOAI_NAM_3, '2021-04-05', '2021-04-05')).status).toBe(409);
    await datTrangThai(don1.id, 'TU_CHOI');
    const don2 = await taoDonOk(tk, LOAI_NAM_3, '2021-04-05', '2021-04-07');
    expect((await goi('post', `/donNghiPhep/${don2.id}/huy`, tk)).status).toBe(200);
    await taoDonOk(tk, LOAI_NAM_3, '2021-05-03', '2021-05-05');
  });

  test('đơn năm khác không tính vào hạn mức năm này', async () => {
    const { tk } = await taoNhanVien();
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-03');
    await taoDonOk(tk, LOAI_NAM_3, '2022-03-01', '2022-03-03');
  });

  test('loại khác nhau không cộng chung (hết mức loại này vẫn xin loại khác được)', async () => {
    const { tk } = await taoNhanVien();
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-03');
    await taoDonOk(tk, LOAI_VIEC_TANG, '2021-03-08', '2021-03-10');
  });

  test('hai nửa ngày khác ngày lấp vừa đủ mức', async () => {
    const { tk } = await taoNhanVien();
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-02');
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-03', '2021-03-03', { nuaNgay: true });
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-04', '2021-03-04', { nuaNgay: true });
    expect((await taoDon(tk, LOAI_NAM_3, '2021-03-05', '2021-03-05', { nuaNgay: true })).status).toBe(409);
  });
});

describe('Nghỉ ốm theo thâm niên (Luật BHXH 2024 Điều 43)', () => {
  // 2021-03-01 (T2) .. 2021-04-09 (T6) = 30 ngày làm việc; .. 04-12 = 31; .. 04-16 = 35; không có ngày lễ
  test('thâm niên 14 năm: 30 ngày -> 201, thêm nửa ngày -> 409; một đơn 31 ngày -> 400', async () => {
    const { tk } = await taoNhanVien('2006-01-02');
    expect((await taoDon(tk, LOAI_OM, '2021-03-01', '2021-04-12')).status).toBe(400);
    await taoDonOk(tk, LOAI_OM, '2021-03-01', '2021-04-09');
    const res = await taoDon(tk, LOAI_OM, '2021-05-04', '2021-05-04', { nuaNgay: true });
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('tối đa 30 ngày mỗi năm (mức theo thâm niên 14 năm)');
  });

  test('thâm niên đúng 15 năm: mức 40, cho một đơn 35 ngày, rồi còn 5', async () => {
    const { tk } = await taoNhanVien('2006-01-01');
    await taoDonOk(tk, LOAI_OM, '2021-03-01', '2021-04-16');
    // 03/5/2021 là ngày nghỉ bù lễ 1/5: 04/5 .. 11/5 = 6 ngày làm việc (vượt), 04/5 .. 10/5 = 5 ngày (vừa đủ)
    expect((await taoDon(tk, LOAI_OM, '2021-05-04', '2021-05-11')).status).toBe(409);
    await taoDonOk(tk, LOAI_OM, '2021-05-04', '2021-05-10');
  });

  test('thâm niên 30 năm: mức 60, đơn 41 ngày được', async () => {
    const { tk } = await taoNhanVien('1991-01-01');
    // 2021-03-01 .. 2021-04-27 = 41 ngày làm việc (trừ Giỗ Tổ 21/4/2021 dự kiến theo lịch âm, rà soát D5)
    await taoDonOk(tk, LOAI_OM, '2021-03-01', '2021-04-27');
    const quy = await goi('get', `/quyPhep/cuaToi?nam=${NAM}`, tk);
    const om = quy.body.data.hanMucTheoLoai.find((h) => h.maLoai === 'OM_DAU');
    expect(om).toMatchObject({ mucNam: 60, soNgayChoDuyet: 41, soNgayConLai: 19, thamNienNam: 30 });
  });

  test('HR hạ mức ốm đau xuống dưới số đã dùng: đơn cũ giữ nguyên, đơn mới 409, còn lại 0', async () => {
    const { tk } = await taoNhanVien();
    const don = await taoDonOk(tk, LOAI_OM, '2021-03-01', '2021-03-12');
    await pool.execute('UPDATE loainghiphep SET soNgayToiDa = 5 WHERE id = ?', [LOAI_OM]);
    expect((await taoDon(tk, LOAI_OM, '2021-05-04', '2021-05-04', { nuaNgay: true })).status).toBe(409);
    const [[d]] = await pool.execute('SELECT trangThai FROM dondexuatnghiphep WHERE id = ?', [don.id]);
    expect(d.trangThai).toBe('CHO_DUYET');
    const quy = await goi('get', `/quyPhep/cuaToi?nam=${NAM}`, tk);
    expect(quy.body.data.hanMucTheoLoai.find((h) => h.maLoai === 'OM_DAU').soNgayConLai).toBe(0);
  });
});

describe('Phép năm và nghỉ không lương', () => {
  test('phép năm 13 ngày khi quỹ đủ -> 201 (bỏ mức 12/đơn); vượt quỹ -> 409 như cũ', async () => {
    const { nhanVien, tk } = await taoNhanVien();
    await pool.execute('INSERT INTO quyngayphep (nhanVienId, namHieuLuc, tongSoNgayPhep, soNgayDaNghi) VALUES (?, ?, 14, 0)', [
      nhanVien.id,
      NAM,
    ]);
    // 2021-03-01 .. 2021-03-17 = 13 ngày làm việc
    await taoDonOk(tk, LOAI_PHEP_NAM, '2021-03-01', '2021-03-17');
    const res = await taoDon(tk, LOAI_PHEP_NAM, '2021-04-05', '2021-04-06');
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('Quỹ phép năm 2021 chỉ còn 1 ngày');
  });

  test('nghỉ không lương 40 ngày làm việc -> 201 (không giới hạn)', async () => {
    const { tk } = await taoNhanVien();
    // 2021-03-01 .. 2021-04-23 = 40 ngày làm việc
    await taoDonOk(tk, LOAI_KHONG_LUONG, '2021-03-01', '2021-04-23');
  });
});

describe('Đồng thời, duyệt và AI', () => {
  test('hai đơn đồng thời vượt mức khi cộng lại: đúng một đơn thành công', async () => {
    const { tk } = await taoNhanVien();
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-01', { nuaNgay: true }); // còn 2.5
    const kq = await Promise.allSettled([
      taoDon(tk, LOAI_NAM_3, '2021-03-08', '2021-03-09'),
      taoDon(tk, LOAI_NAM_3, '2021-03-15', '2021-03-16'),
    ]);
    const maTrangThai = kq.map((k) => k.value.status).sort();
    expect(maTrangThai).toEqual([201, 409]);
    const [[d]] = await pool.execute(
      "SELECT COALESCE(SUM(soNgayNghi), 0) AS tong FROM dondexuatnghiphep WHERE id > ? AND loaiNghiPhepId = ? AND trangThai = 'CHO_DUYET'",
      [anhChup.maxDon, LOAI_NAM_3],
    );
    expect(Number(d.tong)).toBe(2.5);
  });

  test('quản lý duyệt đơn đã giữ chỗ hạn mức: 200, không kiểm lại dù HR vừa hạ mức', async () => {
    const { tk } = await taoNhanVien();
    const don = await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-03');
    await pool.execute('UPDATE loainghiphep SET soNgayToiDa = 1 WHERE id = ?', [LOAI_NAM_3]);
    const res = await goi('post', `/donNghiPhep/${don.id}/duyet`, token.quanly);
    expect(res.status).toBe(200);
    expect(res.body.data.trangThai).toBe('DA_DUYET');
  });

  test('tạo đơn qua AI (AI_CHAT) cũng bị chặn hạn mức năm với cùng thông báo', async () => {
    const { nhanVien, tk } = await taoNhanVien();
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-03');
    const nguoiDung = { nguoiDungId: nhanVien.nguoiDungId, nhanVienId: nhanVien.id, vaiTro: ['nhanVien'] };
    const body = { loaiNghiPhepId: LOAI_NAM_3, ngayBatDau: '2021-03-08', ngayKetThuc: '2021-03-08', lyDo: 'Tạo qua trợ lý AI' };
    const loi = await nghiPhepService.taoDon(nguoiDung, body, 'AI_CHAT').catch((e) => e);
    expect(loi).toBeInstanceOf(LoiUngDung);
    expect(loi.code).toBe(409);
    expect(loi.message).toContain('năm 2021 bạn còn 0 ngày');
  });
});

describe('GET /quyPhep/cuaToi: hanMucTheoLoai', () => {
  test('chỉ loại không trừ quỹ có giới hạn năm (không gồm KET_HON/VIEC_TANG theo sự kiện), số liệu theo đơn của chính mình', async () => {
    const { tk } = await taoNhanVien();
    const don = await taoDonOk(tk, LOAI_NAM_3, '2021-03-01', '2021-03-02');
    await datTrangThai(don.id, 'DA_DUYET');
    await taoDonOk(tk, LOAI_NAM_3, '2021-03-03', '2021-03-03', { nuaNgay: true });
    const res = await goi('get', `/quyPhep/cuaToi?nam=${NAM}`, tk);
    expect(res.status).toBe(200);
    const ma = res.body.data.hanMucTheoLoai.map((h) => h.maLoai).sort();
    expect(ma).toEqual(['NGHI_NAM_TEST', 'OM_DAU']);
    expect(res.body.data.hanMucTheoLoai.find((h) => h.maLoai === 'NGHI_NAM_TEST')).toEqual({
      loaiNghiPhepId: LOAI_NAM_3,
      maLoai: 'NGHI_NAM_TEST',
      tenLoai: 'Nghỉ hạn mức năm',
      mucNam: 3,
      soNgayDaDuyet: 2,
      soNgayChoDuyet: 0.5,
      soNgayConLai: 0.5,
      thamNienNam: null,
    });
  });

  test('loại ngừng áp dụng không xuất hiện; năm sai -> 400', async () => {
    const { tk } = await taoNhanVien();
    await pool.execute("UPDATE loainghiphep SET trangThai = 'NGUNG_AP_DUNG' WHERE id = ?", [LOAI_NAM_3]);
    try {
      const res = await goi('get', `/quyPhep/cuaToi?nam=${NAM}`, tk);
      expect(res.body.data.hanMucTheoLoai.map((h) => h.maLoai)).not.toContain('NGHI_NAM_TEST');
    } finally {
      await pool.execute("UPDATE loainghiphep SET trangThai = 'DANG_AP_DUNG' WHERE id = ?", [LOAI_NAM_3]);
    }
    expect((await goi('get', '/quyPhep/cuaToi?nam=abc', tk)).status).toBe(400);
  });
});

describe('5 vai trò: hạn mức là của riêng từng người', () => {
  test.each(['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien'])(
    '%s: dùng hết 3 ngày hạn mức năm thì bị 409; đơn của người khác không cộng vào',
    async (ten) => {
      // Năm 2025: mọi tài khoản seed đã vào làm (nhanvien vào 06/2024). Người khác đã dùng hết mức năm đó
      const khac = await taoNhanVien();
      await taoDonOk(khac.tk, LOAI_NAM_3, '2025-06-09', '2025-06-11');

      await taoDonOk(token[ten], LOAI_NAM_3, '2025-06-09', '2025-06-11');
      const res = await taoDon(token[ten], LOAI_NAM_3, '2025-06-16', '2025-06-16');
      expect(res.status).toBe(409);
      expect(res.body.message).toContain('năm 2025 bạn còn 0 ngày (đã duyệt 0, đang chờ duyệt 3)');
    },
  );
});

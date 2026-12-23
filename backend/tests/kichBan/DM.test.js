// Kịch bản kiểm thử module DM — Danh mục, tham số, việc cần chú ý (docs/kich-ban-kiem-thu/DM.md):
// B (phạm vi dữ liệu), C (trạng thái & ca biên), D (hành trình người dùng).
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');

const MAT_KHAU = 'MatKhau@123';
const token = {};
let anhChup;
let demTam = 0;

const dangNhap = (tenDangNhap, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

async function taoTaiKhoanKhongHoSo(vaiTro) {
  demTam += 1;
  const ten = `qadm${Date.now() % 100000}${demTam}`;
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

beforeAll(async () => {
  anhChup = {
    nguoidung: (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nguoidung'))[0][0].m,
    nhatkyhethong: (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong'))[0][0].m,
  };
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien']) {
    const r = await dangNhap(ten);
    expect(r.status).toBe(200);
    token[ten] = r.body.data.token;
  }
});

afterEach(async () => {
  await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anhChup.nguoidung]);
  await pool.execute('DELETE FROM nguoidung WHERE id > ?', [anhChup.nguoidung]);
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [anhChup.nhatkyhethong]);
  await pool.query('ALTER TABLE nguoidung AUTO_INCREMENT = 1');
  await pool.query('ALTER TABLE nhatkyhethong AUTO_INCREMENT = 1');
});

afterAll(() => pool.end());

describe('DM — B. Phạm vi dữ liệu / IDOR', () => {
  test('[DM-B-01] GET /viecCanChuY trả đúng tập nguồn theoLoai cho từng vai trò trong 5 vai trò', async () => {
    const rNv = await goi('get', '/viecCanChuY', token.nhanvien);
    expect(rNv.status).toBe(200);
    // Chuông PHIEU_LUONG_MOI áp cho mọi tài khoản có hồ sơ nhân viên (đếm 0 nếu không có phiếu mới)
    expect(Object.keys(rNv.body.data.theoLoai).sort()).toEqual(['KPI_CAN_TU_CHAM', 'PHIEU_LUONG_MOI']);

    const rAdmin = await goi('get', '/viecCanChuY', token.admin);
    expect(rAdmin.status).toBe(200);
    expect(Object.keys(rAdmin.body.data.theoLoai).sort()).toEqual(['KPI_CAN_TU_CHAM', 'PHIEU_LUONG_MOI']); // Admin seed có hồ sơ

    const rQl = await goi('get', '/viecCanChuY', token.quanly);
    expect(rQl.status).toBe(200);
    expect(Object.keys(rQl.body.data.theoLoai).sort()).toEqual([
      'DIEU_CHINH_CONG_CHO_DUYET',
      'DON_NGHI_CHO_DUYET',
      'KPI_CAN_NGHIEM_THU',
      'KPI_CAN_TU_CHAM',
      'OT_CHO_DUYET',
      'PHIEU_LUONG_MOI',
    ]);

    const rHr = await goi('get', '/viecCanChuY', token.hr);
    expect(rHr.status).toBe(200);
    expect(Object.keys(rHr.body.data.theoLoai).sort()).toEqual([
      'CHO_CHUYEN_CHINH_THUC',
      'DE_XUAT_CHO_XU_LY',
      'DIEU_CHINH_CONG_CHO_DUYET',
      'HOP_DONG_SAP_HET_HAN',
      'KPI_CAN_TU_CHAM',
      'PHIEU_LUONG_MOI',
      'PHONG_CHUA_CO_TRUONG',
    ]);

    const rGd = await goi('get', '/viecCanChuY', token.giamdoc);
    expect(rGd.status).toBe(200);
    expect(Object.keys(rGd.body.data.theoLoai).sort()).toEqual([
      'BANG_LUONG_CHO_DUYET',
      'DE_XUAT_CHO_KY',
      'DIEU_CHINH_CONG_CHO_DUYET',
      'DON_NGHI_CHO_DUYET',
      'HOP_DONG_SAP_HET_HAN',
      'KPI_CAN_NGHIEM_THU',
      'KPI_CAN_TU_CHAM',
      'OT_CHO_DUYET',
      'PHIEU_LUONG_MOI',
    ]);
  });

  test('[DM-B-02] GET /viecCanChuY với tài khoản chưa gắn hồ sơ (nhanVienId = null) không lỗi 500 và bỏ nguồn cần hồ sơ', async () => {
    const adminKhongHs = await taoTaiKhoanKhongHoSo(['Admin']);
    const rAdmin = await goi('get', '/viecCanChuY', adminKhongHs.token);
    expect(rAdmin.status).toBe(200);
    expect(rAdmin.body.data.tongSo).toBe(0);
    expect(rAdmin.body.data.items).toEqual([]);
    expect(rAdmin.body.data.theoLoai).toEqual({});

    const hrKhongHs = await taoTaiKhoanKhongHoSo(['HR']);
    const rHr = await goi('get', '/viecCanChuY', hrKhongHs.token);
    expect(rHr.status).toBe(200);
    expect(Object.keys(rHr.body.data.theoLoai).sort()).toEqual(['HOP_DONG_SAP_HET_HAN', 'PHONG_CHUA_CO_TRUONG']);
  });

  test('[DM-B-03] GET /thamSo trả đầy đủ tham số quy chế công khai, không lộ dữ liệu nhạy cảm', async () => {
    for (const tk of [token.nhanvien, token.admin]) {
      const r = await goi('get', '/thamSo', tk);
      expect(r.status).toBe(200);
      const d = r.body.data;
      expect(d.nhanHanhDong).toBeTruthy();
      expect(d.chamCong.gioVaoCa).toBe('08:00:00');
      expect(d.luong.mucTranDongBaoHiem).toBe(46800000);
      expect(d.kpi.diemToiDa).toBe(10);
      expect(Array.isArray(d.nghiPhep.cacMaLoaiTheoSuKien)).toBe(true);
      expect(JSON.stringify(d)).not.toMatch(/matKhau|soTaiKhoan/i);
    }
  });
});

describe('DM — C. Trạng thái & ca biên', () => {
  test('[DM-C-01] GET /ngayLe: mặc định năm hiện tại, năm 2026 đã khai báo (11 ngày), năm 2029 dự kiến (daKhaiBaoAmLich = false)', async () => {
    const rMacDinh = await goi('get', '/ngayLe', token.nhanvien);
    expect(rMacDinh.status).toBe(200);
    expect(rMacDinh.body.data.nam).toBeGreaterThanOrEqual(2025);

    const r2026 = await goi('get', '/ngayLe?nam=2026', token.nhanvien);
    expect(r2026.status).toBe(200);
    expect(r2026.body.data.daKhaiBaoAmLich).toBe(true);
    expect(r2026.body.data.cacNgay).toHaveLength(11);
    expect(r2026.body.data.cacNgay).toContain('2026-04-27');

    const r2029 = await goi('get', '/ngayLe?nam=2029', token.nhanvien);
    expect(r2029.status).toBe(200);
    expect(r2029.body.data.daKhaiBaoAmLich).toBe(false);
    expect(r2029.body.data.cacNgay.length).toBeGreaterThanOrEqual(11);
    // Mọi ngày nghỉ làm việc trong cacNgay không được rơi T7/CN
    for (const ngay of r2029.body.data.cacNgay) {
      const thu = new Date(`${ngay}T00:00:00Z`).getUTCDay();
      expect([0, 6]).not.toContain(thu);
    }
  });

  test('[DM-C-02] GET /ngayLe?nam=... sai định dạng hoặc ngoài [2000, 2100] trả 400', async () => {
    for (const nam of ['abc', '1999', '2101', '2026.5']) {
      const r = await goi('get', `/ngayLe?nam=${nam}`, token.nhanvien);
      expect(r.status).toBe(400);
    }
  });

  test('[DM-C-03] GET /ngayLe?nam=2028: nghỉ bù 30/4 (Chủ nhật) tránh 01/5 (Thứ Hai) sang 02/5', async () => {
    const r = await goi('get', '/ngayLe?nam=2028', token.nhanvien);
    expect(r.status).toBe(200);
    expect(r.body.data.cacNgay).toContain('2028-05-01');
    expect(r.body.data.cacNgay).toContain('2028-05-02');
    expect(r.body.data.cacNgay).not.toContain('2028-04-30');
  });

  test('[DM-C-04] GET /viecCanChuY: tongSo khớp tổng items[].soLuong và khớp theoLoai, nguonLoi rỗng', async () => {
    for (const tk of [token.hr, token.giamdoc]) {
      const r = await goi('get', '/viecCanChuY', tk);
      expect(r.status).toBe(200);
      const { tongSo, items, theoLoai, nguonLoi } = r.body.data;
      expect(nguonLoi).toEqual([]);
      expect(tongSo).toBe(items.reduce((s, x) => s + x.soLuong, 0));
      for (const m of items) {
        expect(m.soLuong).toBeGreaterThan(0);
        expect(theoLoai[m.loai]).toBe(m.soLuong);
      }
    }
  });
});

describe('DM — D. Hành trình người dùng', () => {
  test('[DM-D-01] cả 5 vai trò nạp đủ cấu hình khởi động (/thamSo, /ngayLe, /viecCanChuY) không lỗi 403/500', async () => {
    for (const vaiTro of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien']) {
      const [rTs, rNl, rVc] = await Promise.all([
        goi('get', '/thamSo', token[vaiTro]),
        goi('get', '/ngayLe', token[vaiTro]),
        goi('get', '/viecCanChuY', token[vaiTro]),
      ]);
      expect([rTs.status, rNl.status, rVc.status]).toEqual([200, 200, 200]);
    }
  });
});

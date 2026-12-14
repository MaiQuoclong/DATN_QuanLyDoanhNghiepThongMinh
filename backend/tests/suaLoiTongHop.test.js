const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const { tinhChiSoCong } = require('../src/utils/tinhCong');
const { tinhSoNgayPhepNam } = require('../src/utils/tinhNgayNghi');

const MAT_KHAU = 'MatKhau@123';
const token = {};

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

beforeAll(async () => {
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien']) {
    const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
    expect(res.status).toBe(200);
    token[ten] = res.body.data.token;
  }
});

afterAll(async () => {
  await pool.end();
});

describe('D2 & B7 — Ẩn chi tiết HUY_QUYET_DINH_KTKL với Admin thuần & lọc từ khóa Nhật ký', () => {
  let idLog;
  beforeAll(async () => {
    const [kq] = await pool.execute(
      "INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, diaChiIP, chiTiet) VALUES (2, 'HUY_QUYET_DINH_KTKL', '127.0.0.1', 'QD-QA-999 (KY_LUAT, 5000000): Bí mật nội bộ')",
    );
    idLog = kq.insertId;
  });
  afterAll(async () => {
    if (idLog) await pool.execute('DELETE FROM nhatkyhethong WHERE id = ?', [idLog]);
  });

  it('Admin thuần thấy chiTiet bị ẩn và không dò được nội dung ẩn bằng tuKhoa', async () => {
    const res = await goi('get', '/nhatKyHeThong?hanhDong=HUY_QUYET_DINH_KTKL', token.admin);
    expect(res.status).toBe(200);
    const dong = res.body.data.items.find((d) => d.id === idLog);
    expect(dong).toBeDefined();
    expect(dong.chiTiet).toBe('(Ẩn chi tiết nhạy cảm)');

    const doTim = await goi('get', '/nhatKyHeThong?tuKhoa=QD-QA-999', token.admin);
    expect(doTim.status).toBe(200);
    expect(doTim.body.data.items.find((d) => d.id === idLog)).toBeUndefined();
  });

  it('Giám đốc thấy đầy đủ chiTiet và tìm được bằng tuKhoa', async () => {
    const res = await goi('get', '/nhatKyHeThong?tuKhoa=QD-QA-999', token.giamdoc);
    expect(res.status).toBe(200);
    const dong = res.body.data.items.find((d) => d.id === idLog);
    expect(dong).toBeDefined();
    expect(dong.chiTiet).toContain('5000000');
  });
});

describe('D4, E9, D3, E8 — Onboarding cấp quỹ phép, Quản lý trực tiếp, cặp STK–Ngân hàng, Lịch sử lương', () => {
  let nvMoiId;
  let ndMoiId;

  afterAll(async () => {
    if (nvMoiId) {
      await pool.execute('DELETE FROM quyngayphep WHERE nhanVienId = ?', [nvMoiId]);
      await pool.execute('DELETE FROM nhanvien WHERE id = ?', [nvMoiId]);
    }
    if (ndMoiId) {
      await pool.execute('DELETE FROM nhatkyhethong WHERE nguoiDungId = ?', [ndMoiId]);
      await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId = ?', [ndMoiId]);
      await pool.execute('DELETE FROM nguoidung WHERE id = ?', [ndMoiId]);
    }
  });

  it('tinhSoNgayPhepNam trả 0 nếu ngày vào làm sau năm cấp quỹ', () => {
    expect(tinhSoNgayPhepNam('2027-03-01', 2026)).toBe(0);
  });

  it('thêm nhân viên mới tự động khởi tạo quỹ phép năm & chặn nhập thiếu 1 trong 2 trường ngân hàng', async () => {
    const suf = Date.now() % 100000;
    const thieuNganHang = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'QA Thiếu Ngân Hàng',
      gioiTinh: 'NAM',
      ngaySinh: '1998-05-10',
      chucDanhPhongBanId: 5,
      ngayVaoLam: '2026-06-01',
      tenDangNhap: `qa_nh_${suf}`,
      email: `qa_nh_${suf}@congty.vn`,
      soTaiKhoanNganHang: '1234567890',
    });
    expect(thieuNganHang.status).toBe(400);

    const tao = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'QA Onboarding Bon',
      gioiTinh: 'NU',
      ngaySinh: '1998-05-10',
      chucDanhPhongBanId: 5,
      ngayVaoLam: '2026-06-01',
      tenDangNhap: `qa_d4_${suf}`,
      email: `qa_d4_${suf}@congty.vn`,
    });
    expect(tao.status).toBe(201);
    nvMoiId = tao.body.data.nhanVien.id;
    ndMoiId = tao.body.data.nhanVien.nguoiDungId;

    const [quy] = await pool.execute('SELECT tongSoNgayPhep FROM quyngayphep WHERE nhanVienId = ?', [nvMoiId]);
    expect(quy.length).toBeGreaterThan(0);
  });

  it('Hồ sơ cá nhân trả quanLyTrucTiep; /hopDong/lichSuLuong chống IDOR với nhân viên thường', async () => {
    const hoSo = await goi('get', '/nhanVien/toi', token.nhanvien);
    expect(hoSo.status).toBe(200);
    expect(hoSo.body.data).toHaveProperty('quanLyTrucTiep');

    const lsMinh = await goi('get', '/hopDong/lichSuLuong?nhanVienId=2', token.nhanvien);
    expect(lsMinh.status).toBe(200);
    // Nhân viên thường truyền nhanVienId=2 vẫn chỉ nhận lịch sử của chính mình (NV0005 id=5), không có HD của NV0002 (id=2)
    expect(lsMinh.body.data.every((d) => d.maHopDong !== 'HD2018-0001')).toBe(true);

    const sapHet = await goi('get', '/hopDong/sapHetHan', token.hr);
    expect(sapHet.status).toBe(200);
    expect(typeof sapHet.body.data.soNhanVienChuaCoHopDong).toBe('number');
  });
});

describe('E2 & D7 — Ngưỡng OT cuối tuần, OT tối không đi muộn, KTKL ngày ban hành trước ngày vào làm', () => {
  it('tinhChiSoCong: T7 làm 10 phút (<30p) -> 0h OT; ngày thường vào 17:30-19:30 -> không diMuon, 2h OT', () => {
    const t7 = tinhChiSoCong('2026-12-12', '09:00:00', '09:10:00');
    expect(t7.soGioLamThemOT).toBe(0);

    const otToi = tinhChiSoCong('2026-12-10', '17:30:00', '19:30:00');
    expect(otToi.diMuon).toBe(false);
    expect(otToi.soGioLamThemOT).toBe(2);
  });

  it('Giám đốc lập quyết định KTKL có ngayBanHanh trước ngày vào làm của NV -> 400', async () => {
    const res = await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send({
      nhanVienId: 5,
      loaiQuyetDinh: 'KHEN_THUONG',
      tieuDe: 'Thưởng thử nghiệm ngày cũ',
      lyDo: 'Kiểm tra cận dưới ngày ban hành',
      soTien: 500000,
      ngayBanHanh: '2010-01-01',
    });
    expect(res.status).toBe(400);
  });
});

describe('Full Audit — quanLyTrucTiep.tenPhongBan, xuatExcel no-store + audit ẩn với Admin, duyetOt HR+quanLy scope', () => {
  it('quanLyTrucTiep trả đủ tenPhongBan', async () => {
    const hoSo = await goi('get', '/nhanVien/toi', token.nhanvien);
    expect(hoSo.status).toBe(200);
    if (hoSo.body.data.quanLyTrucTiep) {
      expect(typeof hoSo.body.data.quanLyTrucTiep.tenPhongBan).toBe('string');
      expect(hoSo.body.data.quanLyTrucTiep.tenPhongBan.length).toBeGreaterThan(0);
    }
  });

  it('xuatExcel đặt Cache-Control: no-store, ghi XUAT_EXCEL_BANG_LUONG và ẩn chi tiết với Admin thuần', async () => {
    const ds = await goi('get', '/bangLuong?kichThuoc=5', token.hr);
    expect(ds.status).toBe(200);
    const danhSach = Array.isArray(ds.body.data) ? ds.body.data : ds.body.data.items;
    const bang = danhSach[0];
    expect(bang).toBeDefined();

    const xuat = await goi('get', `/bangLuong/${bang.id}/xuatExcel`, token.hr);
    expect(xuat.status).toBe(200);
    expect(xuat.headers['cache-control']).toBe('no-store');

    const logAdmin = await goi('get', '/nhatKyHeThong?hanhDong=XUAT_EXCEL_BANG_LUONG&kichThuoc=5', token.admin);
    expect(logAdmin.status).toBe(200);
    expect(logAdmin.body.data.items.length).toBeGreaterThan(0);
    expect(logAdmin.body.data.items[0].chiTiet).toBe('(Ẩn chi tiết nhạy cảm)');

    const logGd = await goi('get', '/nhatKyHeThong?hanhDong=XUAT_EXCEL_BANG_LUONG&kichThuoc=5', token.giamdoc);
    expect(logGd.status).toBe(200);
    expect(logGd.body.data.items[0].chiTiet).toContain(bang.maBangLuong);
  });
});

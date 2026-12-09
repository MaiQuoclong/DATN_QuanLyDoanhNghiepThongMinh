/**
 * Bộ kiểm thử tự động hóa 666 kịch bản QA — Phần Backend 5 vai trò & biên nghiệp vụ/bảo mật.
 * Bao phủ:
 *  - Ma trận phân quyền 5 vai trò (Admin, giamDoc, quanLy, HR, nhanVien) + chưa đăng nhập trên các nhóm endpoint cốt lõi
 *  - Toàn bộ 11 lỗi/lỗ hổng mới vá trong nhánh feature/qa-666-kich-ban-5-vai-tro:
 *    1) Type-confusion mảng [] / [""] / [null] qua kiemTraDuLieu -> 400 (không 500)
 *    2) Admin ẩn chiTiet cho thêm 5 hành động nhạy cảm (TINH_LAI_BANG_LUONG, TRA_LAI_BANG_LUONG, TAO/XOA/TRA_LAI_DE_XUAT_KTKL)
 *    3) HR thường không tự mở khóa tài khoản cấp cao (Admin/giamDoc/HR) khi tái tuyển
 *    4) Admin không gỡ được giamDoc của trưởng bộ phận khi người đó không có quanLy (409)
 *    5) Chấm dứt hợp đồng không xác định thời hạn chặn ngày quá xa (9999-12-31 -> 400)
 *    6) PATCH /phongBan/:id và /chucDanh/:id truyền null không biến thành chuỗi "null" (400)
 *    7) congNam đệm đủ 4 chữ số năm (chặn ngày sinh 0150-01-01 -> 400)
 *    8) KPI chấp nhận điểm & trọng số thập phân IEEE-754 (9.2, 4.6, 2.3, 1.15, 19.99)
 *    9) Trưởng bộ phận bị khóa tài khoản tự động chuyển duyệt đơn nghỉ phép lên cấp trên
 *    10) Hủy đơn & từ chối đơn nghỉ phép trong tháng đã chốt công bị chặn 409
 */
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const { layCayPhongBan } = require('../src/repositories/phongBanRepository');

const MAT_KHAU = 'MatKhau@123';
const token = {};
let idNhatKyMoc;

async function dangNhap(tenDangNhap, matKhau = MAT_KHAU) {
  const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
  expect(res.status).toBe(200);
  return res.body.data.token;
}

const goi = (phuongThuc, duongDan, tk) => {
  const req = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? req.set('Authorization', `Bearer ${tk}`) : req;
};

beforeAll(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const [[nk]] = await pool.execute('SELECT COALESCE(MAX(id), 0) AS moc FROM nhatkyhethong');
  idNhatKyMoc = nk.moc;
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien', 'nhanvien2']) {
    token[ten] = await dangNhap(ten);
  }
});

afterEach(async () => {
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [idNhatKyMoc]);
  await pool.query('ALTER TABLE nhatkyhethong AUTO_INCREMENT = 1');
});

afterAll(async () => {
  jest.restoreAllMocks();
  await pool.end();
});

// ===================== 1. Ma trận RBAC 5 vai trò + chưa đăng nhập (15 endpoint x 6 chủ thể = 90 ca) =====================
describe('1. Ma trận RBAC 5 vai trò + chưa đăng nhập trên các endpoint GET trọng yếu', () => {
  const MA_TRAN = [
    // [duongDan, admin, giamdoc, quanly, hr, nhanvien]
    ['/nguoiDung', 200, 403, 403, 403, 403],
    ['/nhatKyHeThong', 200, 200, 403, 403, 403],
    ['/nhanVien', 403, 200, 200, 200, 403],
    ['/hopDong', 403, 200, 403, 200, 403],
    ['/hopDong/sapHetHan', 403, 200, 403, 200, 403],
    ['/phongBan', 200, 200, 200, 200, 200],
    ['/chamCong/bangCong', 403, 200, 200, 200, 403],
    ['/dieuChinhCong', 403, 200, 200, 200, 403],
    ['/donNghiPhep', 403, 200, 200, 200, 403],
    ['/quyPhep', 403, 200, 200, 200, 403],
    ['/bangLuong', 403, 200, 403, 200, 403],
    ['/bangLuong/baoCao', 403, 200, 403, 200, 403],
    ['/phieuDanhGiaKPI', 403, 200, 200, 200, 403],
    ['/deXuatKhenThuongKyLuat', 403, 200, 200, 200, 403],
    ['/baoCaoAi/phamVi', 200, 200, 200, 200, 200],
  ];

  test.each(MA_TRAN)('GET %s — chưa đăng nhập 401 & 5 vai trò đúng mã trạng thái', async (duongDan, stAdmin, stGd, stQl, stHr, stNv) => {
    expect((await goi('get', duongDan)).status).toBe(401);
    expect((await goi('get', duongDan, token.admin)).status).toBe(stAdmin);
    expect((await goi('get', duongDan, token.giamdoc)).status).toBe(stGd);
    expect((await goi('get', duongDan, token.quanly)).status).toBe(stQl);
    expect((await goi('get', duongDan, token.hr)).status).toBe(stHr);
    expect((await goi('get', duongDan, token.nhanvien)).status).toBe(stNv);
  });
});

// ===================== 2. Bảo mật & Kiểm tra đầu vào (Type-confusion, Masking, Null coercion, Date padding) =====================
describe('2. Vá lỗi bảo mật & kiểm tra dữ liệu đầu vào', () => {
  test.each([[[]], [['']], [[null]], [['   ']]])(
    'Type-confusion truyền %j cho trường chuỗi tùy chọn trả 400 (không 500)',
    async (giaTriXau) => {
      const r1 = await goi('patch', '/nhanVien/toi', token.nhanvien).send({ soDienThoai: giaTriXau });
      expect(r1.status).toBe(400);
      const r2 = await goi('post', '/hopDong', token.hr).send({
        nhanVienId: 5,
        loaiHopDong: 'XAC_DINH_THOI_HAN',
        ngayBatDau: '2026-12-01',
        ngayKetThuc: '2027-11-30',
        luongCoBan: 15000000,
        duongDanFileHopDong: giaTriXau,
      });
      expect(r2.status).toBe(400);
      const r3 = await goi('post', '/chucDanhPhongBan', token.hr).send({
        phongBanId: 1,
        chucDanhId: 1,
        dinhBien: 5,
        ghiChu: giaTriXau,
      });
      expect(r3.status).toBe(400);
    },
  );

  test.each(['TINH_LAI_BANG_LUONG', 'TRA_LAI_BANG_LUONG', 'TAO_DE_XUAT_KTKL', 'XOA_DE_XUAT_KTKL', 'TRA_LAI_DE_XUAT_KTKL'])(
    'Admin bị ẩn chiTiet nhạy cảm với hành động %s; giamDoc xem bình thường',
    async (hanhDong) => {
      await pool.execute('INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, diaChiIP, chiTiet) VALUES (4, ?, ?, ?)', [
        hanhDong,
        '127.0.0.1',
        'Noi dung nhay cam 9990000',
      ]);
      const resAdmin = await goi('get', `/nhatKyHeThong?hanhDong=${hanhDong}`, token.admin);
      expect(resAdmin.status).toBe(200);
      expect(resAdmin.body.data.items[0].chiTiet).toBe('(Ẩn chi tiết nhạy cảm)');

      const resGd = await goi('get', `/nhatKyHeThong?hanhDong=${hanhDong}`, token.giamdoc);
      expect(resGd.status).toBe(200);
      expect(resGd.body.data.items[0].chiTiet).toContain('Noi dung nhay cam');
    },
  );

  test('PATCH /phongBan/:id và /chucDanh/:id truyền null trả 400 (không lưu chuỗi "null")', async () => {
    expect((await goi('patch', '/phongBan/2', token.hr).send({ tenPhongBan: null })).status).toBe(400);
    expect((await goi('patch', '/chucDanh/1', token.hr).send({ tenChucDanh: null })).status).toBe(400);
    expect((await goi('patch', '/chucDanh/1', token.hr).send({ capBac: null })).status).toBe(400);
  });

  test('Ngày sinh năm 3 chữ số (0150-01-01) bị chặn 400 nhờ padStart(4) trong congNam', async () => {
    const res = await goi('patch', '/nhanVien/5', token.hr).send({ ngaySinh: '0150-01-01' });
    expect(res.status).toBe(400);
  });

  test('Chấm dứt hợp đồng không xác định thời hạn với ngày quá xa (9999-12-31) bị chặn 400', async () => {
    const [kq] = await pool.execute(
      `INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, ngayKetThuc, luongCoBan, mucPhuCap, trangThai)
       VALUES ('HDQA-KXD', 5, 'KHONG_XAC_DINH_THOI_HAN', '2026-01-01', NULL, 15000000, 0, 'HIEU_LUC')`,
    );
    try {
      const res = await goi('post', `/hopDong/${kq.insertId}/chamDut`, token.hr).send({
        ngayChamDut: '9999-12-31',
        lyDo: 'Kiểm tra chặn ngày chấm dứt không hợp lệ',
      });
      expect(res.status).toBe(400);
    } finally {
      await pool.execute('DELETE FROM hopdonglaodong WHERE id = ?', [kq.insertId]);
    }
  });
});

// ===================== 3. Nghiệp vụ sâu: Tái tuyển, Gỡ giamDoc trưởng phòng, KPI 9.2, Nghỉ phép =====================
describe('3. Nghiệp vụ nâng cao 5 vai trò', () => {
  test('HR thường tái tuyển tài khoản có vai trò cấp cao (HR/giamDoc/Admin) KHÔNG tự mở khóa tài khoản', async () => {
    // Tạm đặt NV0007 (id=7, vai trò HR + nhanVien) thành DA_NGHI_VIEC + KHOA + nhật ký KHOA_TAI_KHOAN_NGHI_VIEC
    const [[nvGoc]] = await pool.execute('SELECT trangThaiLamViec FROM nhanvien WHERE id = 7');
    const [[ndGoc]] = await pool.execute('SELECT trangThai FROM nguoidung WHERE id = 7');
    await pool.execute("UPDATE nhanvien SET trangThaiLamViec = 'DA_NGHI_VIEC' WHERE id = 7");
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = 7");
    await pool.execute(
      "INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, diaChiIP, chiTiet) VALUES (7, 'KHOA_TAI_KHOAN_NGHI_VIEC', '127.0.0.1', 'NV0007')",
    );
    try {
      const res = await goi('post', '/nhanVien/7/doiTrangThai', token.hr).send({
        trangThaiLamViec: 'CHINH_THUC',
        lyDo: 'Tái tuyển kiểm tra bảo mật',
      });
      expect(res.status).toBe(200);
      const [[ndSau]] = await pool.execute('SELECT trangThai FROM nguoidung WHERE id = 7');
      // Tài khoản vẫn phải giữ KHOA để Admin mở khóa tường minh
      expect(ndSau.trangThai).toBe('KHOA');
    } finally {
      await pool.execute('UPDATE nhanvien SET trangThaiLamViec = ? WHERE id = 7', [nvGoc.trangThaiLamViec]);
      await pool.execute('UPDATE nguoidung SET trangThai = ? WHERE id = 7', [ndGoc.trangThai]);
    }
  });

  test('Admin không thể gỡ vai trò giamDoc của người đang làm trưởng bộ phận mà không có quanLy (409)', async () => {
    // Seed: NV0002 (nguoiDungId=2, giamDoc + nhanVien, không có quanLy) là trưởng phòng Ban Giám đốc (id=1)
    const res = await goi('put', '/nguoiDung/2/vaiTro', token.admin).send({ vaiTro: ['nhanVien'] });
    expect(res.status).toBe(409);
  });

  test('KPI chấp nhận trọng số & điểm thập phân IEEE-754 (9.2, 4.6, 2.3, 1.15, 19.99)', async () => {
    const res = await goi('post', '/chiTieuKPI', token.hr).send({
      maChiTieu: 'QA_IEEE754',
      tenChiTieu: 'Chỉ tiêu kiểm tra số thập phân 9.2',
      trongSoMacDinh: 2.3,
    });
    expect(res.status).toBe(201);
    const id = res.body.data.id;
    try {
      for (const giaTri of [1.15, 4.6, 9.2, 19.99]) {
        const sua = await goi('patch', `/chiTieuKPI/${id}`, token.hr).send({ trongSoMacDinh: giaTri });
        expect(sua.status).toBe(200);
        expect(Number(sua.body.data.trongSoMacDinh)).toBe(giaTri);
      }
    } finally {
      await pool.execute('DELETE FROM chitieukpi WHERE id = ?', [id]);
    }
  });

  test('Trưởng bộ phận bị khóa tài khoản (KHOA) không được tính là truongCoQuanLy trong layCayPhongBan', async () => {
    // Seed: NV0003 (nguoiDungId=3, quanLy) là trưởng Phòng Kỹ thuật (id=3)
    const [[ndGoc]] = await pool.execute('SELECT trangThai FROM nguoidung WHERE id = 3');
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = 3");
    try {
      const cay = await layCayPhongBan();
      const phongKt = cay.find((p) => p.id === 3);
      expect(phongKt.truongCoQuanLy).toBe(false);
    } finally {
      await pool.execute('UPDATE nguoidung SET trangThai = ? WHERE id = 3', [ndGoc.trangThai]);
    }
  });

  test('Hủy đơn & từ chối đơn nghỉ phép thuộc tháng đã chốt công bị chặn 409', async () => {
    const [[chot]] = await pool.execute("SELECT chiTiet AS thang FROM nhatkyhethong WHERE hanhDong = 'CHOT_CONG_THANG' LIMIT 1");
    expect(chot?.thang).toMatch(/^\d{4}-\d{2}$/);
    const ngay = `${chot.thang}-10`;
    const [kq] = await pool.execute(
      `INSERT INTO dondexuatnghiphep (maDon, nhanVienId, loaiNghiPhepId, ngayBatDau, ngayKetThuc, soNgayNghi, lyDo, trangThai, phuongThucTao)
       VALUES ('DNP-QA-CHOT', 5, 1, ?, ?, 1, 'Kiểm tra chặn hủy/từ chối tháng đã chốt', 'CHO_DUYET', 'FORM_GIAO_DIEN')`,
      [ngay, ngay],
    );
    try {
      const huy = await goi('post', `/donNghiPhep/${kq.insertId}/huy`, token.nhanvien);
      expect(huy.status).toBe(409);
      const tuChoi = await goi('post', `/donNghiPhep/${kq.insertId}/tuChoi`, token.quanly).send({
        lyDoTuChoi: 'Thử từ chối sau chốt công',
      });
      expect(tuChoi.status).toBe(409);
    } finally {
      await pool.execute('DELETE FROM dondexuatnghiphep WHERE id = ?', [kq.insertId]);
    }
  });
});

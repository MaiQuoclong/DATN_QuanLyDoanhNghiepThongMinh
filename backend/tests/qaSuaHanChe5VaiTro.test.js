/**
 * Bộ kiểm thử QA 5 vai trò cho nhánh feature/sua-han-che.
 * Bao phủ các lỗ hổng bảo mật & nghiệp vụ đã rà soát và vá:
 *  - Admin: ẩn chi tiết nhạy cảm lương/hợp đồng/KTKL trong nhật ký hệ thống (giamDoc vẫn xem đầy đủ);
 *           không cho nghỉ việc Admin hoạt động cuối cùng; không cấp mật khẩu tạm cho tài khoản KHOA/DA_NGHI_VIEC.
 *  - Xác thực JWT: thu hồi ngay lập tức theo mocNhatKy khi đổi/reset mật khẩu (không cần chờ >1s).
 *  - Hợp đồng & Lương: chặn điều chỉnh hợp đồng của nhân viên DA_NGHI_VIEC; chặn URI javascript:/data:/..;
 *                      chặn thao tác hợp đồng khi tài khoản chưa có hồ sơ nhân viên (403 trước 404).
 *  - Chấm công & Ngày lễ: OT ngày lễ rơi cuối tuần (30/04/2028 CN) hưởng 300%; chặn từ chối yêu cầu ở tháng đã chốt (409).
 *  - Khen thưởng - Kỷ luật: chặn sửa đề xuất không đổi nội dung (400).
 *  - Báo cáo AI & CSV: Admin+quanLy không có hồ sơ vẫn vào phạm vi HE_THONG; chống CSV injection với ký tự xuống dòng \n.
 */
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const { heSoLamThemCuaNgay } = require('../src/utils/tinhLuong');
const { oCsv } = require('../src/utils/xuatCsv');
const baoCaoAiService = require('../src/services/baoCaoAiService');
const nhanVienService = require('../src/services/nhanVienService');
const hopDongService = require('../src/services/hopDongService');

const MAT_KHAU = 'MatKhau@123';
const token = {};
let idNhatKyMoc;

async function dangNhap(tenDangNhap, matKhau = MAT_KHAU) {
  const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
  expect(res.status).toBe(200);
  return res.body.data.token;
}

const goi = (phuongThuc, duongDan, tk) => request(app)[phuongThuc](`/api/v1${duongDan}`).set('Authorization', `Bearer ${tk}`);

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

describe('1. Bảo mật Admin & Nhật ký hệ thống & JWT thu hồi tức thì', () => {
  test('Admin xem nhật ký bị ẩn chiTiet của hành động lương/hợp đồng/KTKL; giamDoc xem đầy đủ', async () => {
    await pool.execute(
      "INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, diaChiIP, chiTiet) VALUES (4, 'SUA_PHIEU_LUONG', '127.0.0.1', 'BL202608 NV0005 thuongKPI=5000000')",
    );
    const resAdmin = await goi('get', '/nhatKyHeThong?hanhDong=SUA_PHIEU_LUONG', token.admin);
    expect(resAdmin.status).toBe(200);
    expect(resAdmin.body.data.items[0].chiTiet).toBe('(Ẩn chi tiết nhạy cảm)');

    const resGd = await goi('get', '/nhatKyHeThong?hanhDong=SUA_PHIEU_LUONG', token.giamdoc);
    expect(resGd.status).toBe(200);
    expect(resGd.body.data.items[0].chiTiet).toContain('thuongKPI=5000000');
  });

  test('Thu hồi JWT tức thì theo mocNhatKy ngay sau khi reset mật khẩu (không cần chờ >1s)', async () => {
    const tkNv2 = await dangNhap('nhanvien2');
    const [[nd]] = await pool.execute('SELECT matKhauMaHoa FROM nguoidung WHERE id = 6');
    try {
      const resReset = await goi('post', '/nguoiDung/6/datLaiMatKhau', token.admin);
      expect(resReset.status).toBe(200);
      // Gọi ngay lập tức trong cùng giây -> phải bị 401
      const toi = await goi('get', '/xacThuc/toi', tkNv2);
      expect(toi.status).toBe(401);
    } finally {
      await pool.execute('UPDATE nguoidung SET matKhauMaHoa = ? WHERE id = 6', [nd.matKhauMaHoa]);
    }
  });

  test('Không cấp mật khẩu tạm cho tài khoản đang bị khóa (409)', async () => {
    // Seed: tài khoản 12 đang KHOA (đã nghỉ việc)
    const res = await goi('post', '/nguoiDung/12/datLaiMatKhau', token.admin);
    expect(res.status).toBe(409);
  });

  test('Không cho nghỉ việc Admin hoạt động cuối cùng (409)', async () => {
    await expect(
      nhanVienService.doiTrangThai(
        { nguoiDungId: 999, nhanVienId: 999, vaiTro: ['Admin', 'HR'] },
        1,
        { trangThaiLamViec: 'DA_NGHI_VIEC', lyDo: 'Test' },
        '127.0.0.1',
      ),
    ).rejects.toMatchObject({ code: 409 });
  });
});

describe('2. Hợp đồng lao động & Lương', () => {
  test('Chặn URI nguy hiểm (javascript:, data:, ..) ở duongDanFileHopDong (400)', async () => {
    for (const uriXau of ['javascript:alert(1)', 'data:text/html,<h1>x</h1>', '/files/../etc/passwd']) {
      const res = await goi('post', '/hopDong', token.hr).send({
        nhanVienId: 5,
        loaiHopDong: 'XAC_DINH_THOI_HAN',
        ngayBatDau: '2026-12-01',
        ngayKetThuc: '2027-11-30',
        luongCoBan: 15000000,
        mucPhuCap: 1000000,
        duongDanFileHopDong: uriXau,
      });
      expect(res.status).toBe(400);
    }
  });

  test('Tài khoản HR không có nhanVienId thao tác hợp đồng trả 403 ngay cả với ID không tồn tại', async () => {
    await expect(
      hopDongService.chamDutHopDong({ nguoiDungId: 999, nhanVienId: null, vaiTro: ['HR'] }, 999999, {
        ngayChamDut: '2026-11-10',
        lyDo: 'Test',
      }),
    ).rejects.toMatchObject({ code: 403 });
  });

  test('Chặn điều chỉnh hợp đồng của nhân viên đã nghỉ việc (409)', async () => {
    const [kq] = await pool.execute(
      `INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, ngayKetThuc, luongCoBan, mucPhuCap, trangThai)
       VALUES ('HDQA-NGHIVIEC', 12, 'KHONG_XAC_DINH_THOI_HAN', '2025-01-01', NULL, 12000000, 0, 'HIEU_LUC')`,
    );
    try {
      const res = await goi('post', `/hopDong/${kq.insertId}/dieuChinh`, token.hr).send({
        luongCoBan: 13000000,
        lyDo: 'Thử điều chỉnh nhân viên đã nghỉ việc',
      });
      expect(res.status).toBe(409);
    } finally {
      await pool.execute('DELETE FROM hopdonglaodong WHERE id = ?', [kq.insertId]);
    }
  });
});

describe('3. Ngày lễ OT 300%, Chấm công, Khen thưởng - Kỷ luật, AI Scope & CSV', () => {
  test('Làm thêm vào ngày lễ rơi cuối tuần (30/04/2028 Chủ nhật) vẫn hưởng hệ số 300%', () => {
    expect(heSoLamThemCuaNgay('2028-04-30')).toBe(3);
    expect(heSoLamThemCuaNgay('2028-01-01')).toBe(3);
    expect(heSoLamThemCuaNgay('2028-05-02')).toBe(3); // ngày nghỉ bù
    expect(heSoLamThemCuaNgay('2026-11-15')).toBe(2); // Chủ nhật bình thường
  });

  test('Chặn từ chối yêu cầu điều chỉnh công thuộc tháng đã chốt công (409)', async () => {
    const [[chot]] = await pool.execute("SELECT chiTiet AS thang FROM nhatkyhethong WHERE hanhDong = 'CHOT_CONG_THANG' LIMIT 1");
    expect(chot?.thang).toMatch(/^\d{4}-\d{2}$/);
    const [kq] = await pool.execute(
      `INSERT INTO yeucaudieuchinhchamcong (nhanVienId, ngayCanDieuChinh, gioVaoDeXuat, gioRaDeXuat, lyDoGiaiTrinh, trangThai)
       VALUES (5, ?, '08:00:00', '17:00:00', 'Kiểm tra chặn từ chối tháng đã chốt', 'CHO_DUYET')`,
      [`${chot.thang}-10`],
    );
    try {
      const res = await goi('post', `/dieuChinhCong/${kq.insertId}/tuChoi`, token.hr).send({
        lyDoTuChoi: 'Thử từ chối sau khi đã chốt công',
      });
      expect(res.status).toBe(409);
    } finally {
      await pool.execute('DELETE FROM yeucaudieuchinhchamcong WHERE id = ?', [kq.insertId]);
    }
  });

  test('Chặn sửa đề xuất KTKL khi không có trường nào thực sự thay đổi (400)', async () => {
    const tao = await goi('post', '/deXuatKhenThuongKyLuat', token.quanly).send({
      nhanVienId: 5,
      loaiDeXuat: 'KHEN_THUONG',
      tieuDe: 'Đề xuất kiểm tra no-op',
      lyDo: 'Lý do ban đầu hợp lệ',
      soTienDeXuat: 1000000,
    });
    expect(tao.status).toBe(201);
    try {
      const sua = await goi('patch', `/deXuatKhenThuongKyLuat/${tao.body.data.id}`, token.quanly).send({
        tieuDe: 'Đề xuất kiểm tra no-op',
        soTienDeXuat: 1000000,
      });
      expect(sua.status).toBe(400);
    } finally {
      await pool.execute('DELETE FROM dexuatkhenthuongkyluat WHERE id = ?', [tao.body.data.id]);
    }
  });

  test('AI Scope: Admin kiêm quanLy nhưng không có nhanVienId rơi về phạm vi HE_THONG', async () => {
    const pv = await baoCaoAiService.tinhPhamVi({ nguoiDungId: 99, nhanVienId: null, vaiTro: ['Admin', 'quanLy'] });
    expect(pv).toEqual({ cheDoPhamVi: 'HE_THONG', phongBanIds: [] });
  });

  test('CSV injection chặn cả ký tự xuống dòng đầu ô', () => {
    expect(oCsv('\n=SUM(A1:A2)')).toMatch(/^"'/);
    expect(oCsv('-500000.00')).toBe('-500000.00');
  });
});

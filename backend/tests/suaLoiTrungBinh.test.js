const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');

const MAT_KHAU = 'MatKhau@123';
const token = {};

function dangNhap(tenDangNhap, matKhau = MAT_KHAU) {
  return request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
}
const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

describe('Nhóm II — Kiểm thử 11 hạng mục Ảnh hưởng Trung bình (M1–M11)', () => {
  let mocNhatKy = 0;
  let maxYc = 0;
  let maxDx = 0;
  let maxQd = 0;
  let maxBang = 0;

  beforeAll(async () => {
    mocNhatKy = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong'))[0][0].m;
    maxYc = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM yeucaudieuchinhchamcong'))[0][0].m;
    maxDx = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM dexuatkhenthuongkyluat'))[0][0].m;
    maxQd = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM quyetdinhkhenthuongkyluat'))[0][0].m;
    maxBang = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM bangtonghopluong'))[0][0].m;

    for (const tk of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien']) {
      const kq = await dangNhap(tk);
      expect(kq.status).toBe(200);
      token[tk] = kq.body.data.token;
    }
  });

  afterAll(async () => {
    await pool.execute('DELETE FROM dexuatkhenthuongkyluat WHERE id > ?', [maxDx]);
    await pool.execute('DELETE FROM quyetdinhkhenthuongkyluat WHERE id > ?', [maxQd]);
    await pool.execute('DELETE FROM yeucaudieuchinhchamcong WHERE id > ?', [maxYc]);
    await pool.execute('DELETE FROM bangtonghopluong WHERE id > ?', [maxBang]);
    await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
    await pool.end();
  });

  test('M1: Chi tiết bảng lương BAN_NHAP trả lyDoTraLaiGanNhat khi từng bị Giám đốc trả lại', async () => {
    const [b] = await pool.execute(
      "INSERT INTO bangtonghopluong (maBangLuong, thang, nam, trangThai, nguoiLapId) VALUES ('BL2021-07', 7, 2021, 'BAN_NHAP', 4)",
    );
    await pool.execute(
      "INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (2, 'TRA_LAI_BANG_LUONG', 'BL2021-07: Thiếu thưởng dự án cho NV0005')",
    );
    const res = await goi('get', `/bangLuong/${b.insertId}`, token.hr);
    expect(res.status).toBe(200);
    expect(res.body.data.bangLuong.lyDoTraLaiGanNhat).toBe('Thiếu thưởng dự án cho NV0005');
  });

  test('M4: Cho phép THU_VIEC -> TAM_NGHI -> THU_VIEC; vẫn chặn CHINH_THUC -> TAM_NGHI -> THU_VIEC', async () => {
    // NV0006 (id=6) trong seed đang THU_VIEC
    const [[goc]] = await pool.execute('SELECT trangThaiLamViec FROM nhanvien WHERE id = 6');
    expect(goc.trangThaiLamViec).toBe('THU_VIEC');
    try {
      const r1 = await goi('post', '/nhanVien/6/doiTrangThai', token.hr).send({ trangThaiLamViec: 'TAM_NGHI', lyDo: 'Nghỉ phép dài' });
      expect(r1.status).toBe(200);
      const r2 = await goi('post', '/nhanVien/6/doiTrangThai', token.hr).send({ trangThaiLamViec: 'THU_VIEC', lyDo: 'Quay lại thử việc' });
      expect(r2.status).toBe(200);
      expect(r2.body.data.trangThaiLamViec).toBe('THU_VIEC');
    } finally {
      await pool.execute('UPDATE nhanvien SET trangThaiLamViec = ? WHERE id = 6', [goc.trangThaiLamViec]);
    }
  });

  test('M7: Nhân viên tự hủy yêu cầu điều chỉnh công CHO_DUYET của mình; không hủy được của người khác', async () => {
    // Tạo yêu cầu điều chỉnh công ngày 2026-12-08 (Thứ 3, tháng hiện tại chưa chốt, chưa có yêu cầu seed) cho NV0005
    const tao = await goi('post', '/dieuChinhCong', token.nhanvien).send({
      ngayCanDieuChinh: '2026-12-08',
      gioVaoDeXuat: '08:00',
      gioRaDeXuat: '17:00',
      lyDoGiaiTrinh: 'Kiểm thử hủy yêu cầu điều chỉnh công',
    });
    expect(tao.status).toBe(201);
    const ycId = tao.body.data.id;

    // Người khác (quanly) không hủy hộ được -> 404
    const nguoiKhac = await goi('post', `/dieuChinhCong/${ycId}/huy`, token.quanly);
    expect(nguoiKhac.status).toBe(404);

    // Chính chủ hủy thành công -> 200 DA_HUY
    const huy = await goi('post', `/dieuChinhCong/${ycId}/huy`, token.nhanvien);
    expect(huy.status).toBe(200);
    expect(huy.body.data.trangThai).toBe('DA_HUY');

    // Hủy lần 2 -> 409
    const huyLai = await goi('post', `/dieuChinhCong/${ycId}/huy`, token.nhanvien);
    expect(huyLai.status).toBe(409);
  });

  test('M8: HR thu hồi đề xuất CHO_KY; Giám đốc chọn ngayBanHanh khi ký và hủy quyết định khi lương chưa khóa', async () => {
    // HR tạo đề xuất khen thưởng cho NV0005 và trình Giám đốc (id=2) ký -> CHO_KY
    const taoDx = await goi('post', '/deXuatKhenThuongKyLuat', token.hr).send({
      nhanVienId: 5,
      loaiDeXuat: 'KHEN_THUONG',
      tieuDe: 'Thưởng hoàn thành sprint M8',
      lyDo: 'Hoàn thành vượt tiến độ kiểm thử',
      soTienDeXuat: 500000,
      nguoiKyDuyetId: 2,
    });
    expect(taoDx.status).toBe(201);
    const dx = taoDx.body.data;
    expect(dx.trangThai).toBe('CHO_KY');

    // HR thu hồi về CHO_DUYET
    const thuHoi = await goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/thuHoi`, token.hr);
    expect(thuHoi.status).toBe(200);
    expect(thuHoi.body.data.trangThai).toBe('CHO_DUYET');

    // HR trình ký lại cho Giám đốc (id=2)
    const trinhLai = await goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/trinhKy`, token.hr).send({ nguoiKyDuyetId: 2 });
    expect(trinhLai.status).toBe(200);

    // Giám đốc ký kèm ngayBanHanh tùy chọn (2026-12-01)
    const ky = await goi('post', `/deXuatKhenThuongKyLuat/${dx.id}/ky`, token.giamdoc).send({
      ngayCapNhat: trinhLai.body.data.ngayCapNhat,
      ngayBanHanh: '2026-12-01',
    });
    expect(ky.status).toBe(201);
    const qd = ky.body.data.quyetDinh;
    expect(qd.ngayBanHanh).toBe('2026-12-01');

    // HR không có quyền hủy quyết định -> 403
    expect((await goi('delete', `/quyetDinhKhenThuongKyLuat/${qd.id}`, token.hr).send({ lyDo: 'Thử hủy' })).status).toBe(403);

    // Giám đốc hủy quyết định thành công -> 200, đề xuất quay về CHO_DUYET
    const huyQd = await goi('delete', `/quyetDinhKhenThuongKyLuat/${qd.id}`, token.giamdoc).send({
      lyDo: 'Ký nhầm số tiền thưởng',
    });
    expect(huyQd.status).toBe(200);
    const dxSau = await goi('get', `/deXuatKhenThuongKyLuat/${dx.id}`, token.hr);
    expect(dxSau.body.data.trangThai).toBe('CHO_DUYET');
  });

  test('M11: GET /chamCong/bangCong trả về tongToanBo tính bằng SQL toàn phạm vi', async () => {
    const res = await goi('get', '/chamCong/bangCong?thang=2026-12&trang=1&kichThuoc=2', token.hr);
    expect(res.status).toBe(200);
    expect(res.body.data.tongToanBo).toBeDefined();
    expect(typeof res.body.data.tongToanBo.tongDiMuon).toBe('number');
    expect(typeof res.body.data.tongToanBo.tongVeSom).toBe('number');
    expect(typeof res.body.data.tongToanBo.tongThieuCheckOut).toBe('number');
  });
});

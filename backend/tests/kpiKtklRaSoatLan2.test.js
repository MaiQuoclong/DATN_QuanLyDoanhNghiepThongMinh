const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const { demSoThangKy } = require('../src/utils/tinhLuong');

const MAT_KHAU = 'MatKhau@123';
const token = {};
let mocNhatKy = 0;

function dangNhap(tenDangNhap, matKhau = MAT_KHAU) {
  return request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
}

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

describe('Rà soát đợt 2 — Module KPI, Khen thưởng & Kỷ luật (5 lỗi)', () => {
  const kyIdsCanXoa = [];
  const nvIdsCanXoa = [];
  const qdIdsCanXoa = [];
  const dxIdsCanXoa = [];

  beforeAll(async () => {
    const [[maxNk]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS maxId FROM nhatkyhethong');
    mocNhatKy = Number(maxNk.maxId);
    for (const tk of ['hr', 'giamdoc', 'quanly', 'nhanvien']) {
      const kq = await dangNhap(tk);
      expect(kq.status).toBe(200);
      token[tk] = kq.body.data.token;
    }
  });

  afterAll(async () => {
    for (const id of kyIdsCanXoa) {
      await pool.execute('DELETE FROM phieudanhgiakpi WHERE kyDanhGiaId = ?', [id]);
      await pool.execute('DELETE FROM kydanhgiakpi WHERE id = ?', [id]);
    }
    for (const id of dxIdsCanXoa) {
      await pool.execute('DELETE FROM dexuatkhenthuongkyluat WHERE id = ?', [id]);
    }
    for (const id of qdIdsCanXoa) {
      await pool.execute('DELETE FROM quyetdinhkhenthuongkyluat WHERE id = ?', [id]);
    }
    for (const id of nvIdsCanXoa) {
      await pool.execute('DELETE FROM nhanvien WHERE id = ?', [id]);
    }
    await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
    await pool.end();
  });

  test('Lỗi 2: demSoThangKy trả 0 khi ngayVaoLam > ngayKetThuc; taoPhieu chặn NV vào làm sau ngày kết thúc kỳ', async () => {
    expect(demSoThangKy('2026-01-01', '2026-03-31', '2026-04-02')).toBe(0);
    expect(demSoThangKy('2026-01-01', '2026-03-31', '2026-02-15')).toBe(2);

    const kqKy = await goi('post', '/kyDanhGiaKPI', token.hr).send({
      tenKyDanhGia: 'Kỳ Test Rà Soát 2 Q1/2025',
      ngayBatDau: '2025-01-01',
      ngayKetThuc: '2025-03-31',
    });
    expect(kqKy.status).toBe(201);
    const kyId = kqKy.body.data.id;
    kyIdsCanXoa.push(kyId);

    const [rNv] = await pool.execute(
      `INSERT INTO nhanvien (maNhanVien, hoVaTen, gioiTinh, ngaySinh, ngayVaoLam, trangThaiLamViec, chucDanhPhongBanId)
       VALUES ('NV_TEST_KPI2', 'Test KPI Lỗi 2', 'NAM', '1995-01-01', '2025-04-05', 'CHINH_THUC', 3)`,
    );
    const nvId = rNv.insertId;
    nvIdsCanXoa.push(nvId);

    // taoPhieu cho NV vào làm 2025-04-05 trong kỳ kết thúc 2025-03-31 -> chặn 400
    const kqPhieu = await goi('post', '/phieuDanhGiaKPI', token.hr).send({ kyDanhGiaId: kyId, nhanVienId: nvId });
    expect(kqPhieu.status).toBe(400);
    expect(kqPhieu.body.message).toMatch(/sau ngày kết thúc kỳ/i);
  });

  test('Lỗi 3: Sau moLaiNghiemThu -> traLai, diemTong trên phiếu CHO_DUYET/BAN_NHAP phải là null', async () => {
    const kqKy = await goi('post', '/kyDanhGiaKPI', token.hr).send({
      tenKyDanhGia: 'Kỳ Test Rà Soát 2 Lỗi 3',
      ngayBatDau: '2026-01-01',
      ngayKetThuc: '2026-03-31',
    });
    expect(kqKy.status).toBe(201);
    const kyId = kqKy.body.data.id;
    kyIdsCanXoa.push(kyId);

    // Tạo phiếu cho nhanvien (nhanVienId = 5)
    const kqTao = await goi('post', '/phieuDanhGiaKPI', token.hr).send({ kyDanhGiaId: kyId, nhanVienId: 5 });
    expect(kqTao.status).toBe(201);
    const phieuId = kqTao.body.data.id;
    const dsCt = kqTao.body.data.chiTiet;

    // NV tự chấm và gửi duyệt
    await goi('patch', `/phieuDanhGiaKPI/${phieuId}/tuCham`, token.nhanvien).send({
      chiTiet: dsCt.map((c) => ({ id: c.id, diemTuCham: 8.5, ketQuaThucTe: 'Hoàn thành tốt' })),
    });
    const kqGui = await goi('post', `/phieuDanhGiaKPI/${phieuId}/guiDuyet`, token.nhanvien);
    expect(kqGui.status).toBe(200);

    // Giám đốc nghiệm thu -> DA_DUYET có diemTong = 9
    const kqNt = await goi('post', `/phieuDanhGiaKPI/${phieuId}/nghiemThu`, token.giamdoc).send({
      chiTiet: dsCt.map((c) => ({ id: c.id, diemNghiemThu: 9, nhanXet: 'Xuất sắc' })),
      nhanXetQuanLy: 'Tốt',
    });
    expect(kqNt.status).toBe(200);
    expect(kqNt.body.data.diemTong).toBe(9);

    // Mở lại nghiệm thu -> CHO_DUYET: diemTong phải là null
    const kqMoLai = await goi('post', `/phieuDanhGiaKPI/${phieuId}/moLaiNghiemThu`, token.giamdoc).send({
      lyDo: 'Chấm nhầm điểm cần kiểm tra lại',
    });
    expect(kqMoLai.status).toBe(200);
    expect(kqMoLai.body.data.trangThai).toBe('CHO_DUYET');
    expect(kqMoLai.body.data.diemTong).toBeNull();

    // Trả lại -> BAN_NHAP: diemTong vẫn là null
    const kqTra = await goi('post', `/phieuDanhGiaKPI/${phieuId}/traLai`, token.giamdoc).send({
      lyDo: 'Nhân viên cập nhật lại kết quả',
    });
    expect(kqTra.status).toBe(200);
    expect(kqTra.body.data.trangThai).toBe('BAN_NHAP');
    expect(kqTra.body.data.diemTong).toBeNull();
  });

  test('Lỗi 4: Cộng dồn tổng mức phạt KY_LUAT trong cùng tháng cảnh báo sớm trần 30% BLLĐ 2019', async () => {
    // NV0003 (id=3) có hợp đồng luongCoBan = 22.000.000 đ (30% = 6.600.000 đ). Chọn tháng 2020-04 chưa có bảng lương.
    const kq1 = await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send({
      nhanVienId: 3,
      loaiQuyetDinh: 'KY_LUAT',
      tieuDe: 'Bồi thường thiết bị lần 1',
      lyDo: 'Làm hỏng thiết bị kiểm thử lần 1',
      soTien: 4000000,
      ngayBanHanh: '2020-04-10',
    });
    expect(kq1.status).toBe(201);
    qdIdsCanXoa.push(kq1.body.data.quyetDinh.id);

    // Lần 2 thêm 3.500.000 -> tổng 7.500.000 > 6.600.000 -> phải cảnh báo trần 30%
    const kq2 = await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send({
      nhanVienId: 3,
      loaiQuyetDinh: 'KY_LUAT',
      tieuDe: 'Bồi thường thiết bị lần 2',
      lyDo: 'Làm hỏng thiết bị kiểm thử lần 2',
      soTien: 3500000,
      ngayBanHanh: '2020-04-20',
    });
    expect(kq2.status).toBe(201);
    qdIdsCanXoa.push(kq2.body.data.quyetDinh.id);
    expect(kq2.body.data.canhBao).toMatch(/vượt 30%/i);
  });

  test('Lỗi 5: HR gọi trinhKy lặp lại trên đề xuất CHO_KY với cùng Giám đốc và không sửa trường nào bị chặn 400', async () => {
    const kqTao = await goi('post', '/deXuatKhenThuongKyLuat', token.hr).send({
      nhanVienId: 5,
      loaiDeXuat: 'KHEN_THUONG',
      tieuDe: 'Thưởng sáng kiến rà soát 2',
      lyDo: 'Đề xuất cải tiến quy trình kiểm thử',
      soTienDeXuat: 1000000,
      nguoiKyDuyetId: 2,
    });
    expect(kqTao.status).toBe(201);
    const dxId = kqTao.body.data.id;
    dxIdsCanXoa.push(dxId);

    // Trình ký lại y nguyên (cùng nguoiKyDuyetId = 2, không sửa gì) -> 400 KHONG_CO_THAY_DOI
    const kqNoOp = await goi('post', `/deXuatKhenThuongKyLuat/${dxId}/trinhKy`, token.hr).send({
      nguoiKyDuyetId: 2,
    });
    expect(kqNoOp.status).toBe(400);
  });
});

// Rà soát đọc toàn bộ 2026-12-15 (docs/ra-soat-doc-toan-bo-2026-12-15.md): A2, A3, A4, B5, C1, F9, F10.
// Mỗi test tự tạo dữ liệu qua SQL và dọn sạch theo mốc id ở afterAll.
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');

const MAT_KHAU = 'MatKhau@123';
const token = {};
const moc = {};

const dangNhap = (tenDangNhap) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau: MAT_KHAU });
const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};
const layMax = async (bang) => (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;

beforeAll(async () => {
  for (const bang of ['nhatkyhethong', 'quyetdinhkhenthuongkyluat', 'dondexuatnghiphep', 'bangtonghopluong']) {
    moc[bang] = await layMax(bang);
  }
  for (const tk of ['giamdoc', 'giamdoc2', 'quanly', 'hr']) {
    const kq = await dangNhap(tk);
    expect(kq.status).toBe(200);
    token[tk] = kq.body.data.token;
  }
});

afterAll(async () => {
  await pool.execute("UPDATE nguoidung SET trangThai = 'DANG_HOAT_DONG' WHERE id = 8");
  await pool.execute('DELETE FROM dondexuatnghiphep WHERE id > ?', [moc.dondexuatnghiphep]);
  await pool.execute('DELETE FROM quyetdinhkhenthuongkyluat WHERE id > ?', [moc.quyetdinhkhenthuongkyluat]);
  await pool.execute('DELETE FROM bangtonghopluong WHERE id > ?', [moc.bangtonghopluong]);
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [moc.nhatkyhethong]);
  await pool.end();
});

describe('A2: chỉ Giám đốc đã ký được hủy quyết định', () => {
  // Tháng 3/2021 không có bảng lương trong seed → hủy không vướng khóa lương
  const taoQd = async (soQd, nguoiKyId) => {
    const [kq] = await pool.execute(
      `INSERT INTO quyetdinhkhenthuongkyluat (soQuyetDinh, nhanVienId, loaiQuyetDinh, tieuDe, soTien, lyDo, ngayBanHanh, nguoiKyDuyetId)
       VALUES (?, 5, 'KHEN_THUONG', 'Kiểm thử rà soát A2', 0, 'Kiểm thử', '2021-03-15', ?)`,
      [soQd, nguoiKyId],
    );
    return kq.insertId;
  };

  test('Chi tiết có cờ nguoiKyConHieuLuc; giamDoc khác hủy → 403, người ký hủy → 200', async () => {
    const id = await taoQd('RS-A2-01', 8);
    const ct = await goi('get', `/quyetDinhKhenThuongKyLuat/${id}`, token.giamdoc);
    expect(ct.status).toBe(200);
    expect(ct.body.data.nguoiKyConHieuLuc).toBe(true);
    const khac = await goi('delete', `/quyetDinhKhenThuongKyLuat/${id}`, token.giamdoc).send({ lyDo: 'Hủy thử' });
    expect(khac.status).toBe(403);
    const nguoiKy = await goi('delete', `/quyetDinhKhenThuongKyLuat/${id}`, token.giamdoc2).send({ lyDo: 'Ký nhầm' });
    expect(nguoiKy.status).toBe(200);
  });

  test('Người ký đã bị khóa tài khoản → Giám đốc khác được hủy thay', async () => {
    const id = await taoQd('RS-A2-02', 8);
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = 8");
    try {
      const ct = await goi('get', `/quyetDinhKhenThuongKyLuat/${id}`, token.giamdoc);
      expect(ct.body.data.nguoiKyConHieuLuc).toBe(false);
      const res = await goi('delete', `/quyetDinhKhenThuongKyLuat/${id}`, token.giamdoc).send({ lyDo: 'Người ký đã nghỉ' });
      expect(res.status).toBe(200);
    } finally {
      await pool.execute("UPDATE nguoidung SET trangThai = 'DANG_HOAT_DONG' WHERE id = 8");
    }
  });
});

describe('A3: quanLy chỉ hủy đơn đã duyệt do chính mình duyệt', () => {
  // NV0005 thuộc Nhóm Phát triển (con của Phòng Kỹ thuật do quanly NV0003 làm trưởng); loại 5 không trừ quỹ phép
  const taoDonDaDuyet = async (maDon, nguoiDuyetId) => {
    const [kq] = await pool.execute(
      `INSERT INTO dondexuatnghiphep (maDon, nhanVienId, loaiNghiPhepId, ngayBatDau, ngayKetThuc, soNgayNghi, lyDo, trangThai, nguoiDuyetId, thoiGianDuyet)
       VALUES (?, 5, 5, '2027-03-10', '2027-03-10', 1.0, 'Kiểm thử rà soát A3', 'DA_DUYET', ?, NOW())`,
      [maDon, nguoiDuyetId],
    );
    return kq.insertId;
  };

  // Không có route GET chi tiết đơn: lấy dòng từ danh sách tháng 03/2027 để đọc cờ duocHuyDaDuyet
  const layDon = async (maDon, tk) => {
    const res = await goi('get', `/donNghiPhep?thang=2027-03&trangThai=DA_DUYET&trang=1&kichThuoc=100`, tk);
    expect(res.status).toBe(200);
    return res.body.data.items.find((d) => d.maDon === maDon);
  };

  test('Đơn do giamDoc duyệt: quanLy thấy duocHuyDaDuyet = false và bị 403; HR vẫn hủy được', async () => {
    const id = await taoDonDaDuyet('RS-A3-01', 2);
    expect((await layDon('RS-A3-01', token.quanly)).duocHuyDaDuyet).toBe(false);
    const res = await goi('post', `/donNghiPhep/${id}/huyDaDuyet`, token.quanly).send({ lyDo: 'Hủy thử đơn Giám đốc duyệt' });
    expect(res.status).toBe(403);
    expect((await layDon('RS-A3-01', token.hr)).duocHuyDaDuyet).toBe(true);
    const resHr = await goi('post', `/donNghiPhep/${id}/huyDaDuyet`, token.hr).send({ lyDo: 'Nhân viên đi làm lại' });
    expect(resHr.status).toBe(200);
    expect(resHr.body.data.trangThai).toBe('DA_HUY');
  });

  test('Đơn do chính quanLy duyệt: được hủy', async () => {
    const id = await taoDonDaDuyet('RS-A3-02', 3);
    expect((await layDon('RS-A3-02', token.quanly)).duocHuyDaDuyet).toBe(true);
    const res = await goi('post', `/donNghiPhep/${id}/huyDaDuyet`, token.quanly).send({ lyDo: 'Nhân viên đi làm lại' });
    expect(res.status).toBe(200);
  });
});

describe('A4: chuông không đếm bảng lương giamDoc đã tham gia chỉnh sửa', () => {
  test('giamDoc tính lại bảng → bảng đó không còn trong BANG_LUONG_CHO_DUYET của người đó', async () => {
    const dem = async () => (await goi('get', '/viecCanChuY', token.giamdoc)).body.data.theoLoai.BANG_LUONG_CHO_DUYET;
    const truoc = await dem();
    await pool.execute(
      "INSERT INTO bangtonghopluong (maBangLuong, thang, nam, trangThai, nguoiLapId, ngayTao) VALUES ('BL2020-01', 1, 2020, 'CHO_DUYET', 4, NOW() - INTERVAL 1 HOUR)",
    );
    expect(await dem()).toBe(truoc + 1);
    await pool.execute(
      "INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (2, 'TINH_LAI_BANG_LUONG', 'BL2020-01: tính lại thử')",
    );
    expect(await dem()).toBe(truoc);
  });
});

describe('B5: lọc chiDuocDuyet trước khi phân trang', () => {
  test('Đơn nghỉ: chiDuocDuyet chỉ trả đơn CHO_DUYET người xem duyệt được, tongSo khớp', async () => {
    const res = await goi('get', '/donNghiPhep?chiDuocDuyet=1&trang=1&kichThuoc=100', token.quanly);
    expect(res.status).toBe(200);
    expect(res.body.data.items.every((d) => d.trangThai === 'CHO_DUYET' && d.duocDuyet)).toBe(true);
    expect(res.body.data.phanTrang.tongSo).toBe(res.body.data.items.length);
  });

  test('Điều chỉnh công: chiDuocDuyet chỉ trả yêu cầu CHO_DUYET duyệt được', async () => {
    const res = await goi('get', '/dieuChinhCong?chiDuocDuyet=1&trang=1&kichThuoc=100', token.hr);
    expect(res.status).toBe(200);
    expect(res.body.data.items.every((yc) => yc.trangThai === 'CHO_DUYET' && yc.duocDuyet)).toBe(true);
  });
});

describe('C1, F9, F10: mã lỗi, header bảo mật, cookie', () => {
  test('Tài khoản dùng mật khẩu tạm bị chặn kèm maLoi CAN_DOI_MAT_KHAU', async () => {
    const [[nd]] = await pool.execute("SELECT id FROM nguoidung WHERE tenDangNhap = 'hr2'");
    // Mốc reset mật khẩu tạm mới nhất → tài khoản phải đổi mật khẩu trước khi gọi API
    await pool.execute("INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (?, 'RESET_MAT_KHAU_TAM', 'Kiểm thử C1')", [
      nd.id,
    ]);
    const dn = await dangNhap('hr2');
    expect(dn.status).toBe(200);
    const res = await goi('get', '/nhanVien', dn.body.data.token);
    expect(res.status).toBe(403);
    expect(res.body.maLoi).toBe('CAN_DOI_MAT_KHAU');
  });

  test('Phản hồi API có header bảo mật cơ bản, không lộ X-Powered-By', async () => {
    const res = await goi('get', '/sucKhoe');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('Cookie trùng tên sai định dạng đứng trước không chặn cookie hợp lệ phía sau', async () => {
    const res = await request(app).get('/api/v1/xacThuc/toi').set('Cookie', `smartHrmToken=hong; smartHrmToken=${token.hr}`);
    expect(res.status).toBe(200);
  });
});

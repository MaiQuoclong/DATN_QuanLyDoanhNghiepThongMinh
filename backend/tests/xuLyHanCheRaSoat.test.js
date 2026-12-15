// QA nhánh feature/xu-ly-han-che-ra-soat: GET /thamSo (C6, D1-D4), GET /donNghiPhep/:id/hanMuc,
// utils/mauNhatKy (C4, C5), lịch âm dự kiến (D5), gộp chỉnh sửa bản nháp AI (G1), chiDuocDuyet (N1).
// Mỗi test tự tạo dữ liệu bằng SQL và dọn theo mốc id ở afterAll.
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const mauNhatKy = require('../src/utils/mauNhatKy');
const { NHAN_HANH_DONG } = require('../src/config/nhanHanhDong');
const { amSangDuong } = require('../src/utils/lichAm');
const { laNgayLe, laNgayLeBaoGomCuoiTuan, laCuoiTuan, daKhaiBaoNgayLe } = require('../src/utils/ngayLe');
const chamCongRepository = require('../src/repositories/chamCongRepository');
const nghiPhepService = require('../src/services/nghiPhepService');

const MAT_KHAU = 'MatKhau@123';
const token = {};
const moc = {};
const TAI_KHOAN = ['admin', 'giamdoc', 'quanly', 'quanly2', 'hr', 'nhanvien'];

const dangNhap = (tenDangNhap) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau: MAT_KHAU });
const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};
const layMax = async (bang) => (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;

beforeAll(async () => {
  for (const bang of ['nhatkyhethong', 'dondexuatnghiphep']) moc[bang] = await layMax(bang);
  for (const tk of TAI_KHOAN) {
    const kq = await dangNhap(tk);
    expect(kq.status).toBe(200);
    token[tk] = kq.body.data.token;
  }
});

afterAll(async () => {
  await pool.execute("UPDATE nguoidung SET trangThai = 'DANG_HOAT_DONG' WHERE id = 8");
  await pool.execute('DELETE FROM dondexuatnghiphep WHERE id > ?', [moc.dondexuatnghiphep]);
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [moc.nhatkyhethong]);
  await pool.end();
});

describe('GET /api/v1/thamSo', () => {
  test.each(['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien'])('Vai trò %s lấy tham số nghiệp vụ → 200 đủ nhóm', async (tk) => {
    const res = await goi('get', '/thamSo', token[tk]);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, code: 200 });
    const d = res.body.data;
    expect(d.nhanHanhDong).toEqual(expect.objectContaining({ CHOT_CONG_THANG: expect.any(String) }));
    expect(d.chamCong.gioVaoCa).toBeDefined();
    expect(d.luong.tyLeBaoHiem).toBeDefined();
    expect(d.kpi.nguongXepLoai).toBeDefined();
    expect(Array.isArray(d.nghiPhep.cacMaLoaiTheoSuKien)).toBe(true);
    // Không lộ dữ liệu nhân sự
    expect(JSON.stringify(d)).not.toMatch(/matKhauMaHoa|soTaiKhoanNganHang/);
  });

  test('Chưa đăng nhập → 401', async () => {
    const res = await goi('get', '/thamSo');
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, code: 401, data: null });
  });

  test('Mọi hằng hành động trong mauNhatKy đều có nhãn', () => {
    const cacMa = [
      ...Object.values(mauNhatKy.HANH_DONG_HOP_DONG),
      ...Object.values(mauNhatKy.HANH_DONG_BANG_LUONG),
      ...Object.values(mauNhatKy.HANH_DONG_CHOT_CONG),
    ];
    expect(cacMa.filter((ma) => !NHAN_HANH_DONG[ma])).toEqual([]);
  });

  test('Mọi mã hành động viết cứng trong mã nguồn backend và trong seed đều có nhãn', async () => {
    const thuMuc = path.join(__dirname, '../src');
    const cacTep = [];
    const duyet = (tm) => {
      for (const ten of fs.readdirSync(tm)) {
        const p = path.join(tm, ten);
        if (fs.statSync(p).isDirectory()) duyet(p);
        else if (p.endsWith('.js')) cacTep.push(p);
      }
    };
    duyet(thuMuc);
    const thieu = new Set();
    // ghiNhatKy(x, 'MA', ...) và themNhatKy(x, 'MA', ...)
    const mau = /(?:ghiNhatKy|themNhatKy)\(\s*[^,]+,\s*'([A-Z_]+)'/g;
    for (const tep of cacTep) {
      const noiDung = fs.readFileSync(tep, 'utf8');
      for (const m of noiDung.matchAll(mau)) if (!NHAN_HANH_DONG[m[1]]) thieu.add(`${m[1]} (${path.basename(tep)})`);
    }
    const [dong] = await pool.query('SELECT DISTINCT hanhDong FROM nhatkyhethong');
    for (const { hanhDong } of dong) if (!NHAN_HANH_DONG[hanhDong]) thieu.add(`${hanhDong} (CSDL)`);
    expect([...thieu]).toEqual([]);
  });
});

describe('GET /api/v1/donNghiPhep/:id/hanMuc', () => {
  // NV0005 thuộc Nhóm Phát triển (con Phòng Kỹ thuật do quanly làm trưởng); loại 2 OM_DAU có hạn mức năm
  const nam = new Date().getFullYear();
  const taoDon = async (maDon, nhanVienId, trangThai = 'CHO_DUYET') => {
    const [kq] = await pool.execute(
      `INSERT INTO dondexuatnghiphep (maDon, nhanVienId, loaiNghiPhepId, ngayBatDau, ngayKetThuc, soNgayNghi, lyDo, trangThai)
       VALUES (?, ?, 2, ?, ?, 1.0, 'Kiểm thử hạn mức', ?)`,
      [maDon, nhanVienId, `${nam}-02-02`, `${nam}-02-02`, trangThai],
    );
    return kq.insertId;
  };

  test('Người duyệt đúng (quanLy phụ trách) → 200, HR ngoài chuỗi duyệt → 403; có quyPhepNam, hanMucLoaiCuaDon', async () => {
    const id = await taoDon('XL-HM-01', 5);
    // Chuỗi duyệt: đơn NV0005 thuộc quyền trưởng bộ phận (quanly); HR không nằm trong chuỗi nên không xem được
    expect((await goi('get', `/donNghiPhep/${id}/hanMuc`, token.hr)).status).toBe(403);
    for (const tk of ['quanly']) {
      const res = await goi('get', `/donNghiPhep/${id}/hanMuc`, token[tk]);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('quyPhepNam');
      expect(res.body.data).toHaveProperty('hanMucLoaiCuaDon');
      expect(res.body.data.nam).toBe(nam);
      if (res.body.data.quyPhepNam) expect(res.body.data.quyPhepNam).toHaveProperty('soNgayConLai');
    }
  });

  test('nhanVien → 403; quanLy ngoài phạm vi → 404; chưa đăng nhập → 401', async () => {
    const id = await taoDon('XL-HM-02', 5);
    expect((await goi('get', `/donNghiPhep/${id}/hanMuc`, token.nhanvien)).status).toBe(403);
    expect((await goi('get', `/donNghiPhep/${id}/hanMuc`, token.quanly2)).status).toBe(404);
    expect((await goi('get', `/donNghiPhep/${id}/hanMuc`)).status).toBe(401);
  });

  test('Đơn không ở CHO_DUYET → 409', async () => {
    const id = await taoDon('XL-HM-03', 5, 'TU_CHOI');
    const res = await goi('get', `/donNghiPhep/${id}/hanMuc`, token.quanly);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ success: false, code: 409, data: null });
  });

  test('Giám đốc duy nhất còn hoạt động xem hạn mức đơn của chính mình → 200', async () => {
    const id = await taoDon('XL-HM-04', 2);
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = 8");
    try {
      const res = await goi('get', `/donNghiPhep/${id}/hanMuc`, token.giamdoc);
      expect(res.status).toBe(200);
    } finally {
      await pool.execute("UPDATE nguoidung SET trangThai = 'DANG_HOAT_DONG' WHERE id = 8");
    }
  });
});

describe('utils/mauNhatKy', () => {
  test('Chuỗi chiTiet giữ định dạng cũ', () => {
    expect(mauNhatKy.chiTietHopDong('HD001', 'NV0005', 'Gia hạn')).toBe('HD001 (NV0005): Gia hạn');
    expect(mauNhatKy.chiTietTinhBangLuong('BL2026-11', 'Lập bảng')).toBe('BL2026-11: Lập bảng');
    expect(mauNhatKy.chiTietSuaPhieuLuong('BL2026-11', 'NV0005', 'Sửa thưởng')).toBe('BL2026-11 NV0005: Sửa thưởng');
    expect(mauNhatKy.chiTietGuiDuyetBangLuong('BL2026-11')).toBe('BL2026-11');
    expect(mauNhatKy.chiTietChotCong('2026-11')).toBe('2026-11');
    expect(mauNhatKy.chiTietChotCong('2026-11', 'Sửa công')).toBe('2026-11 - Sửa công');
    expect(mauNhatKy.mauTimBangLuong('BL2026-11')).toBe('BL2026-11%');
    expect(mauNhatKy.mauTimLanTinhBang('BL2026-11')).toBe('BL2026-11:%');
    expect(mauNhatKy.DUOI_TIM_HOP_DONG).toBe(' (%');
    expect(mauNhatKy.DO_DAI_MA_THANG).toBe(7);
  });

  test('Chốt rồi mở chốt (kèm lý do) rồi chốt lại: repository nhận diện đúng trạng thái tháng', async () => {
    const thang = '2018-01';
    const ghi = (hanhDong, chiTiet) =>
      pool.execute('INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (4, ?, ?)', [hanhDong, chiTiet]);
    expect(await chamCongRepository.layThongTinChot(thang)).toBeNull();
    await ghi(mauNhatKy.HANH_DONG_CHOT_CONG.CHOT, mauNhatKy.chiTietChotCong(thang));
    expect(await chamCongRepository.layThongTinChot(thang)).not.toBeNull();
    expect((await chamCongRepository.layDanhSachThangDaChot()).map((d) => d.thang)).toContain(thang);
    await ghi(mauNhatKy.HANH_DONG_CHOT_CONG.MO_CHOT, mauNhatKy.chiTietChotCong(thang, 'Bổ sung công'));
    expect(await chamCongRepository.layThongTinChot(thang)).toBeNull();
    expect((await chamCongRepository.layDanhSachThangDaChot()).map((d) => d.thang)).not.toContain(thang);
    await ghi(mauNhatKy.HANH_DONG_CHOT_CONG.CHOT, mauNhatKy.chiTietChotCong(thang));
    expect(await chamCongRepository.layThongTinChot(thang)).not.toBeNull();
  });
});

describe('Lịch âm + ngày lễ dự kiến (D5)', () => {
  test('amSangDuong đúng các mốc Tết đã biết', () => {
    expect(amSangDuong(1, 1, 2025)).toBe('2025-01-29');
    expect(amSangDuong(1, 1, 2026)).toBe('2026-02-17');
    expect(amSangDuong(1, 1, 2028)).toBe('2028-01-26');
    expect(amSangDuong(10, 3, 2025)).toBe('2025-04-07');
  });

  test('Ngày Tết/Giỗ Tổ gốc rơi T7/CN của năm chưa khai báo vẫn là ngày lễ cho OT', () => {
    let soNgayKiemTra = 0;
    for (let nam = 2028; nam <= 2040; nam += 1) {
      if (daKhaiBaoNgayLe(nam)) continue;
      const mung1 = amSangDuong(1, 1, nam);
      const d = new Date(`${mung1}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - 1);
      const goc = [];
      for (let i = 0; i < 5; i += 1) {
        goc.push(d.toISOString().slice(0, 10));
        d.setUTCDate(d.getUTCDate() + 1);
      }
      goc.push(amSangDuong(10, 3, nam));
      for (const ngay of goc) {
        expect(laNgayLeBaoGomCuoiTuan(ngay)).toBe(true);
        if (laCuoiTuan(ngay)) {
          // Ngày gốc cuối tuần không phải ngày nghỉ lễ (đã bù) nhưng vẫn tính hệ số lễ
          expect(laNgayLe(ngay)).toBe(false);
          soNgayKiemTra += 1;
        }
      }
    }
    expect(soNgayKiemTra).toBeGreaterThan(0);
    // 2028: mùng 4 Tết = 29/01/2028 (Thứ 7)
    if (!daKhaiBaoNgayLe(2028)) expect(laNgayLeBaoGomCuoiTuan('2028-01-29')).toBe(true);
  });
});

describe('troLyAiService: gộp chỉnh sửa bản nháp nghỉ phép (G1)', () => {
  // gopThamSoChinhSua không export: kiểm tra qua xacNhanBanNhap với các phụ thuộc bên ngoài được giả lập
  const chay = (thamSoGoc, thamSoChinhSua) => {
    let dichVu;
    const taoDon = jest.fn(async () => ({ id: 1, maDon: 'DN-GIA', soNgayNghi: 1 }));
    jest.isolateModules(() => {
      jest.doMock('../src/services/aiClientService', () => ({
        goiAiService: jest.fn(async (duongDan) =>
          duongDan.includes('chuyenTrangThai')
            ? { daChuyen: true }
            : { phienId: 1, dauPhien: '5|2026-01-01 00:00:00', trangThai: 'CHO_XAC_NHAN', loai: 'NGHI_PHEP', thamSo: thamSoGoc },
        ),
      }));
      jest.doMock('../src/repositories/phienTroChuyenRepository', () => ({
        layCuaNguoiDung: jest.fn(async () => ({ id: 1, nguoiDungId: 5, thoiGianTao: '2026-01-01 00:00:00' })),
      }));
      jest.doMock('../src/repositories/taiLieuQuyCheRepository', () => ({}));
      jest.doMock('../src/services/chamCongService', () => ({}));
      jest.doMock('../src/services/nghiPhepService', () => ({
        layDanhSachLoai: jest.fn(async () => [
          { id: 1, maLoai: 'PHEP_NAM' },
          { id: 2, maLoai: 'OM_DAU' },
        ]),
        taoDon,
      }));
      jest.doMock('../src/utils/ghiNhatKy', () => jest.fn(async () => {}));
      dichVu = require('../src/services/troLyAiService');
    });
    const nguoiDung = { nguoiDungId: 5, nhanVienId: 5, vaiTro: ['nhanVien'] };
    return dichVu.xacNhanBanNhap(nguoiDung, 'ban-nhap-gia', '127.0.0.1', thamSoChinhSua).then((kq) => ({ kq, taoDon }));
  };
  const goc = { maLoaiNghiPhep: 'PHEP_NAM', ngayBatDau: '2027-03-01', ngayKetThuc: '2027-03-01', nuaNgay: true, lyDo: 'Việc riêng' };

  test('Đổi maLoaiNghiPhep chữ thường → chuẩn hóa chữ hoa và tạo đúng loại', async () => {
    const { kq, taoDon } = await chay({ ...goc, nuaNgay: false }, { maLoaiNghiPhep: ' om_dau ' });
    expect(taoDon.mock.calls[0][1].loaiNghiPhepId).toBe(2);
    expect(kq.ketQua.thamSoDaGui.maLoaiNghiPhep).toBe('OM_DAU');
  });

  test('Bản nháp nửa ngày chỉ sửa ngayBatDau → ngayKetThuc theo ngayBatDau', async () => {
    const { taoDon } = await chay(goc, { ngayBatDau: '2027-03-05' });
    expect(taoDon.mock.calls[0][1]).toMatchObject({ ngayBatDau: '2027-03-05', ngayKetThuc: '2027-03-05', nuaNgay: true });
  });

  test('Trường chỉnh sửa sai kiểu → 400', async () => {
    await expect(chay(goc, { ngayBatDau: 123 })).rejects.toMatchObject({ code: 400 });
    await expect(chay(goc, { nuaNgay: 'co' })).rejects.toMatchObject({ code: 400 });
  });
});

describe('nghiPhepService.layDanhSachDon chiDuocDuyet', () => {
  test('tongSo bằng tổng số đơn duyệt được, phân trang nhỏ vẫn đúng', async () => {
    for (let i = 0; i < 3; i += 1) {
      await pool.execute(
        `INSERT INTO dondexuatnghiphep (maDon, nhanVienId, loaiNghiPhepId, ngayBatDau, ngayKetThuc, soNgayNghi, lyDo, trangThai)
         VALUES (?, 5, 5, '2027-04-0${i + 1}', '2027-04-0${i + 1}', 1.0, 'Kiểm thử N1', 'CHO_DUYET')`,
        [`XL-N1-0${i}`],
      );
    }
    const [[nd]] = await pool.execute('SELECT id FROM nguoidung WHERE tenDangNhap = ?', ['quanly']);
    const nguoiDung = { nguoiDungId: nd.id, nhanVienId: 3, vaiTro: ['quanLy', 'nhanVien'] };
    const tatCa = await nghiPhepService.layDanhSachDon(nguoiDung, { chiDuocDuyet: true, trang: 1, kichThuoc: 1000 });
    expect(tatCa.items.every((d) => d.trangThai === 'CHO_DUYET' && d.duocDuyet)).toBe(true);
    expect(tatCa.phanTrang.tongSo).toBe(tatCa.items.length);
    expect(tatCa.items.filter((d) => d.maDon.startsWith('XL-N1-')).length).toBe(3);
    const trang2 = await nghiPhepService.layDanhSachDon(nguoiDung, { chiDuocDuyet: true, trang: 2, kichThuoc: 1 });
    expect(trang2.phanTrang.tongSo).toBe(tatCa.phanTrang.tongSo);
    expect(trang2.items).toHaveLength(1);
    expect(trang2.items[0].id).toBe(tatCa.items[1].id);
  });
});

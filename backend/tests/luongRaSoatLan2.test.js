const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');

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

async function chenChot(thang) {
  await pool.execute("INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (4, 'CHOT_CONG_THANG', ?)", [thang]);
}

async function chenMoChot(thang) {
  await pool.execute("INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (4, 'MO_CHOT_CONG_THANG', ?)", [thang]);
}

describe('Rà soát đợt 2 — Module Lương (7 lỗi)', () => {
  const bangIdsCanXoa = [];
  const nvIdsCanXoa = [];
  const hdIdsCanXoa = [];
  const qdIdsCanXoa = [];
  const ccIdsCanXoa = [];

  beforeAll(async () => {
    const [[maxNk]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS maxId FROM nhatkyhethong');
    mocNhatKy = Number(maxNk.maxId);
    for (const tk of ['hr', 'giamdoc', 'giamdoc2', 'admin']) {
      const kq = await dangNhap(tk);
      expect(kq.status).toBe(200);
      token[tk] = kq.body.data.token;
    }
  });

  afterAll(async () => {
    for (const id of bangIdsCanXoa) {
      await pool.execute('DELETE FROM bangtonghopluong WHERE id = ?', [id]);
    }
    for (const id of qdIdsCanXoa) {
      await pool.execute('DELETE FROM quyetdinhkhenthuongkyluat WHERE id = ?', [id]);
    }
    for (const id of ccIdsCanXoa) {
      await pool.execute('DELETE FROM banghichamcong WHERE id = ?', [id]);
    }
    for (const id of hdIdsCanXoa) {
      await pool.execute('DELETE FROM hopdonglaodong WHERE id = ?', [id]);
    }
    for (const id of nvIdsCanXoa) {
      await pool.execute('DELETE FROM nhanvien WHERE id = ?', [id]);
    }
    await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
    await pool.end();
  });

  test('Lỗi 1 & 2 & 6: guiDuyet/duyetBang chặn tháng mở chốt, HR thu hồi bảng CHO_DUYET, xóa lập lại không dính lyDoTraLaiGanNhat cũ', async () => {
    const thang = '2020-07';
    await chenChot(thang);

    const kqLap = await goi('post', '/bangLuong', token.hr).send({ thang });
    expect(kqLap.status).toBe(201);
    const bangId1 = kqLap.body.data.id;
    bangIdsCanXoa.push(bangId1);

    // Lỗi 1: nếu tháng bị mở chốt (giả lập trực tiếp), guiDuyet phải chặn 409
    await chenMoChot(thang);
    const kqGuiKhiMo = await goi('post', `/bangLuong/${bangId1}/guiDuyet`, token.hr);
    expect(kqGuiKhiMo.status).toBe(409);

    // Chốt lại -> guiDuyet thành công
    await chenChot(thang);
    const kqGui = await goi('post', `/bangLuong/${bangId1}/guiDuyet`, token.hr);
    expect(kqGui.status).toBe(200);
    expect(kqGui.body.data.trangThai).toBe('CHO_DUYET');

    // Lỗi 2: HR thu hồi bảng CHO_DUYET -> về BAN_NHAP (không kẹt vĩnh viễn)
    const kqThuHoi = await goi('post', `/bangLuong/${bangId1}/thuHoi`, token.hr).send({ lyDo: 'Thu hồi để rà soát lại số liệu lương' });
    expect(kqThuHoi.status).toBe(200);
    expect(kqThuHoi.body.data.trangThai).toBe('BAN_NHAP');

    // Gửi duyệt lại rồi Giám đốc trả lại -> sau đó HR xóa bảng và lập lại bảng mới cùng tháng
    await goi('post', `/bangLuong/${bangId1}/guiDuyet`, token.hr);
    const kqTra = await goi('post', `/bangLuong/${bangId1}/traLai`, token.giamdoc).send({ lyDo: 'Sai phụ cấp tháng 7 cần sửa' });
    expect(kqTra.status).toBe(200);

    const kqChiTietTruoc = await goi('get', `/bangLuong/${bangId1}`, token.hr);
    expect(kqChiTietTruoc.body.data.bangLuong.lyDoTraLaiGanNhat).toBe('Sai phụ cấp tháng 7 cần sửa');

    // Xóa bảng cũ và lập lại bảng mới cùng tháng
    const kqXoa = await goi('delete', `/bangLuong/${bangId1}`, token.hr);
    expect(kqXoa.status).toBe(200);

    const kqLap2 = await goi('post', '/bangLuong', token.hr).send({ thang });
    expect(kqLap2.status).toBe(201);
    const bangId2 = kqLap2.body.data.id;
    bangIdsCanXoa.push(bangId2);

    // Lỗi 6: Bảng mới lập KHÔNG được hiển thị lyDoTraLaiGanNhat của bảng đã xóa
    const kqChiTietSau = await goi('get', `/bangLuong/${bangId2}`, token.hr);
    expect(kqChiTietSau.status).toBe(200);
    expect(kqChiTietSau.body.data.bangLuong.lyDoTraLaiGanNhat).toBeNull();

    // Lỗi 1: Gửi duyệt rồi mở chốt (giả lập) -> duyetBang cũng phải chặn 409
    await goi('post', `/bangLuong/${bangId2}/guiDuyet`, token.hr);
    await chenMoChot(thang);
    const kqDuyetKhiMo = await goi('post', `/bangLuong/${bangId2}/duyet`, token.giamdoc);
    expect(kqDuyetKhiMo.status).toBe(409);
  });

  test('Lỗi 3: suaPhieu giảm soNgayCongThucTe trên phiếu 2 HĐ (THU_VIEC -> Chính thức) không cộng gộp công thử việc vào BHXH', async () => {
    const thang = '2020-08'; // 21 ngày công chuẩn (T2-T6)
    await chenChot(thang);

    // Tạo NV thử việc 03/08-07/08 (5 ngày làm việc, đủ 5 công), lên chính thức 10/08-31/12 (16 ngày làm việc, đi làm 4 công -> 21-4=17 >= 14 -> BHXH = 0)
    const [kqNv] = await pool.execute(
      `INSERT INTO nhanvien (maNhanVien, hoVaTen, gioiTinh, ngaySinh, ngayVaoLam, trangThaiLamViec, chucDanhPhongBanId)
       VALUES ('NV_TEST_L3', 'Test Lỗi 3', 'NAM', '1995-01-01', '2020-08-01', 'CHINH_THUC', 1)`,
    );
    const nvId = kqNv.insertId;
    nvIdsCanXoa.push(nvId);

    const [hd1] = await pool.execute(
      `INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, ngayKetThuc, luongCoBan, mucPhuCap, trangThai)
       VALUES ('HD_TEST_L3_TV', ?, 'THU_VIEC', '2020-08-01', '2020-08-07', 17000000, 0, 'DA_CHAM_DUT')`,
      [nvId],
    );
    const [hd2] = await pool.execute(
      `INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, ngayKetThuc, luongCoBan, mucPhuCap, trangThai)
       VALUES ('HD_TEST_L3_CT', ?, 'XAC_DINH_THOI_HAN', '2020-08-10', '2020-12-31', 20000000, 0, 'HIEU_LUC')`,
      [nvId],
    );
    hdIdsCanXoa.push(hd1.insertId, hd2.insertId);

    // 5 công thử việc (03..07/08) + 4 công chính thức (10..13/08) = 9 công
    for (const ngay of [
      '2020-08-03',
      '2020-08-04',
      '2020-08-05',
      '2020-08-06',
      '2020-08-07',
      '2020-08-10',
      '2020-08-11',
      '2020-08-12',
      '2020-08-13',
    ]) {
      const [cc] = await pool.execute(
        `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, trangThai)
         VALUES (?, ?, '08:00:00', '17:00:00', 8, 0, 'HOP_LE')`,
        [nvId, ngay],
      );
      ccIdsCanXoa.push(cc.insertId);
    }

    const kqLap = await goi('post', '/bangLuong', token.hr).send({ thang });
    expect(kqLap.status).toBe(201);
    const bangId = kqLap.body.data.id;
    bangIdsCanXoa.push(bangId);

    const [[phieu]] = await pool.execute(
      'SELECT id, soNgayCongThucTe, khauTruBaoHiem FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?',
      [bangId, nvId],
    );
    expect(Number(phieu.soNgayCongThucTe)).toBe(9);
    expect(Number(phieu.khauTruBaoHiem)).toBe(0);

    // Giảm soNgayCongThucTe từ 9 xuống 8.5 -> BHXH vẫn phải là 0 (không được nhảy lên 2.100.000)
    const kqSua = await goi('patch', `/phieuLuong/${phieu.id}`, token.hr).send({ soNgayCongThucTe: 8.5 });
    expect(kqSua.status).toBe(200);
    expect(Number(kqSua.body.data.khauTruBaoHiem)).toBe(0);
  });

  test('Lỗi 4: congThuongPhatVaoPhieuNhap cảnh báo khi ghi đè thuế TNCN HR đã chỉnh tay', async () => {
    const thang = '2020-09';
    await chenChot(thang);

    const kqLap = await goi('post', '/bangLuong', token.hr).send({ thang });
    expect(kqLap.status).toBe(201);
    const bangId = kqLap.body.data.id;
    bangIdsCanXoa.push(bangId);

    // Lấy phiếu NV0003 (id=3, luongCoBan=22tr), sửa công 20 ngày và sửa tay khauTruThueTNCN = 0 (giả lập giảm trừ NPT)
    const [[phieu]] = await pool.execute('SELECT id FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = 3', [bangId]);
    const kqSua = await goi('patch', `/phieuLuong/${phieu.id}`, token.hr).send({ soNgayCongThucTe: 20, khauTruThueTNCN: 0 });
    expect(kqSua.status).toBe(200);
    expect(Number(kqSua.body.data.khauTruThueTNCN)).toBe(0);

    // Giám đốc lập quyết định khen thưởng 1tr trong tháng 2020-09 -> trả canhBao nhắc HR kiểm tra lại thuế TNCN
    const kqQd = await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send({
      nhanVienId: 3,
      loaiQuyetDinh: 'KHEN_THUONG',
      tieuDe: 'Thưởng dự án tháng 9',
      lyDo: 'Hoàn thành xuất sắc dự án tháng 9/2020',
      soTien: 1000000,
      ngayBanHanh: '2020-09-25',
    });
    expect(kqQd.status).toBe(201);
    qdIdsCanXoa.push(kqQd.body.data.quyetDinh.id);
    expect(kqQd.body.data.canhBao).toMatch(/thuế TNCN trước đó đã được HR chỉnh tay/i);
  });

  test('Lỗi 5 & 7b: NV nghỉ cuối tháng trước có QĐ thưởng tháng sau vẫn được lập phiếu; soNgayDiLam không đếm ngày < 2h', async () => {
    const thang = '2020-10';
    await chenChot(thang);

    // NV0005-test nghỉ việc 2020-09-30 (HĐ kết thúc 2020-09-30), có QĐ thưởng ngày 2020-10-05
    const [kqNv] = await pool.execute(
      `INSERT INTO nhanvien (maNhanVien, hoVaTen, gioiTinh, ngaySinh, ngayVaoLam, trangThaiLamViec, chucDanhPhongBanId)
       VALUES ('NV_TEST_L5', 'Test Lỗi 5', 'NAM', '1995-01-01', '2020-01-01', 'DA_NGHI_VIEC', 1)`,
    );
    const nvId = kqNv.insertId;
    nvIdsCanXoa.push(nvId);

    const [hd] = await pool.execute(
      `INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, ngayKetThuc, luongCoBan, mucPhuCap, trangThai)
       VALUES ('HD_TEST_L5', ?, 'XAC_DINH_THOI_HAN', '2020-01-01', '2020-09-30', 18000000, 1000000, 'DA_CHAM_DUT')`,
      [nvId],
    );
    hdIdsCanXoa.push(hd.insertId);

    const [qd] = await pool.execute(
      `INSERT INTO quyetdinhkhenthuongkyluat (soQuyetDinh, nhanVienId, loaiQuyetDinh, tieuDe, soTien, lyDo, ngayBanHanh, nguoiKyDuyetId)
       VALUES ('QD2020-9995', ?, 'KHEN_THUONG', 'Thưởng bàn giao', 3000000, 'Hoàn thành bàn giao cuối quý 3', '2020-10-05', 2)`,
      [nvId],
    );
    qdIdsCanXoa.push(qd.insertId);

    // Lỗi 7b: NV0003 có 1 ngày làm 1h (< 2h, 0 công) và 1 ngày làm 8h trong tháng 2020-10
    const [cc1] = await pool.execute(
      `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, trangThai)
       VALUES (3, '2020-10-05', '08:00:00', '09:00:00', 1, 0, 'KHONG_HOP_LE')`,
    );
    const [cc2] = await pool.execute(
      `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, trangThai)
       VALUES (3, '2020-10-06', '08:00:00', '17:00:00', 8, 0, 'HOP_LE')`,
    );
    ccIdsCanXoa.push(cc1.insertId, cc2.insertId);

    const kqLap = await goi('post', '/bangLuong', token.hr).send({ thang });
    expect(kqLap.status).toBe(201);
    const bangId = kqLap.body.data.id;
    bangIdsCanXoa.push(bangId);

    // Lỗi 5: NV_TEST_L5 phải có phiếu lương quyết toán 3.000.000 đ (0 ngày công)
    const [[phieuL5]] = await pool.execute(
      'SELECT soNgayCongThucTe, thuongKPI FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?',
      [bangId, nvId],
    );
    expect(phieuL5).toBeTruthy();
    expect(Number(phieuL5.soNgayCongThucTe)).toBe(0);
    expect(Number(phieuL5.thuongKPI)).toBe(3000000);

    // Lỗi 7b: Xem chi tiết phiếu NV0003 -> soNgayDiLam chỉ đếm 1 ngày (>= 2h), không đếm ngày 1h
    const [[phieuNv3]] = await pool.execute('SELECT id FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = 3', [bangId]);
    const kqPhieu = await goi('get', `/phieuLuong/${phieuNv3.id}`, token.hr);
    expect(kqPhieu.status).toBe(200);
    expect(kqPhieu.body.data.chiTietCong.soNgayDiLam).toBe(1);
  });
});

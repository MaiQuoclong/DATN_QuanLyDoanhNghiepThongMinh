const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const { tinhNgayCong, tinhBaoHiem, tinhThueChoPhieu, apThuongPhat, lapPhieu, demSoThangKy } = require('../src/utils/tinhLuong');
const { coGioiHanNam, tinhMucNgayNam } = require('../src/utils/gioiHanNghiPhep');

const MAT_KHAU = 'MatKhau@123';
const token = {};

function dangNhap(tenDangNhap, matKhau = MAT_KHAU) {
  return request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
}
const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

// ===================== 1. Unit tests cho L1, L2, L3, C2, N1, H7 =====================

describe('Nhóm I — Unit tests nghiệp vụ lương, công, nghỉ phép (L1, L2, L3, C2, N1, H7)', () => {
  test('L1: Hợp đồng thử việc không đóng BHXH (0 đ); hợp đồng chính thức đóng 10.5% khi đủ công', () => {
    expect(tinhBaoHiem(15_000_000, 22, 22, 'THU_VIEC')).toBe(0);
    expect(tinhBaoHiem(15_000_000, 22, 22, 'XAC_DINH_THOI_HAN')).toBe(Math.round(15_000_000 * 0.105));
    expect(tinhBaoHiem(15_000_000, 22, 22, 'KHONG_XAC_DINH_THOI_HAN')).toBe(Math.round(15_000_000 * 0.105));
  });

  test('L1: Miễn thuế TNCN phần chênh lệch tiền làm thêm giờ (> 100%) theo TT 111/2013/TT-BTC', () => {
    const phieuOt = lapPhieu(
      {
        luongCoBan: 22_000_000,
        mucPhuCap: 0,
        loaiHopDong: 'XAC_DINH_THOI_HAN',
        soNgayCongThucTe: 22,
        tongGioLamThem: 10,
        thuongPhat: 0,
      },
      22,
    );
    // Không OT: tổng thu nhập = 22tr, BHXH = 2.31tr, giảm trừ = 11tr -> TNTT = 8.69tr
    // Có 10h OT (150%): đơn giá giờ = 125.000 đ -> tổng OT = 1.875.000 đ; phần miễn thuế (50%) = 625.000 đ; phần chịu thuế (100%) = 1.250.000 đ
    const thueDuKien = tinhThueChoPhieu(phieuOt, 22, 625_000);
    expect(phieuOt.khauTruThueTNCN).toBe(thueDuKien);
    // Khi không truyền luongOtMienThue (vd sửa phiếu / cộng thưởng phạt), tinhThueChoPhieu vẫn tự miễn phần chênh 1/3 tiền OT
    expect(tinhThueChoPhieu(phieuOt, 22)).toBe(thueDuKien);
  });

  test('L2: Khấu trừ kỷ luật tối đa 30% lương thực trả sau BHXH & thuế TNCN (Điều 102 & 127 BLLĐ 2019)', () => {
    const phieuGoc = {
      soNgayCongThucTe: 22,
      luongCoBan: 20_000_000,
      luongLamThemOT: 0,
      thuongKPI: 0,
      tongPhuCap: 0,
      khauTruBaoHiem: tinhBaoHiem(20_000_000, 22, 22, 'XAC_DINH_THOI_HAN'),
    };
    const kq = apThuongPhat(phieuGoc, -10_000_000, 22);
    // Thực trả trước phạt ~ 17.445.000 -> 30% ~ 5.233.500 -> phạt 10tr phải bị cắt xuống ~ -5.233.500
    expect(Math.abs(kq.thuongKPI)).toBeLessThan(6_000_000);
    expect(Math.abs(kq.thuongKPI)).toBeGreaterThan(5_000_000);
    expect(kq.phatBiCat).toBeGreaterThan(4_000_000);
  });

  test('C2: tinhNgayCong theo ngưỡng giờ thực tế (<2h = 0, 2h..<6h = 0.5, >=6h = 1.0)', () => {
    const ngayGio = new Map([
      ['2026-03-02', 1.5], // 0 công
      ['2026-03-03', 4.0], // 0.5 công
      ['2026-03-04', 8.0], // 1.0 công
    ]);
    const cong = tinhNgayCong('2026-03', ngayGio, []);
    expect(cong).toBe(1.5);
  });

  test('H7: demSoThangKy tính theo tỷ lệ tháng làm việc thực tế khi nhân viên vào làm giữa kỳ KPI', () => {
    // Kỳ quý 1 (01/01 - 31/03 = 3 tháng), nhân viên vào làm 15/02 -> chỉ tính 2 tháng (02, 03)
    expect(demSoThangKy('2026-01-01', '2026-03-31', '2026-02-15')).toBe(2);
    expect(demSoThangKy('2026-01-01', '2026-03-31', '2026-03-10')).toBe(1);
    expect(demSoThangKy('2026-01-01', '2026-03-31', '2025-01-01')).toBe(3);
  });

  test('N1: Chỉ OM_DAU giới hạn cộng dồn theo năm; KET_HON và VIEC_TANG giới hạn theo từng sự kiện (đơn)', () => {
    const loaiOm = { maLoai: 'OM_DAU', truVaoQuyPhepNam: false, soNgayToiDa: 30 };
    const loaiKetHon = { maLoai: 'KET_HON', truVaoQuyPhepNam: false, soNgayToiDa: 3 };
    const loaiTang = { maLoai: 'VIEC_TANG', truVaoQuyPhepNam: false, soNgayToiDa: 3 };

    expect(coGioiHanNam(loaiOm)).toBe(true);
    expect(tinhMucNgayNam(loaiOm, '2020-01-01', 2026)).not.toBeNull();
    expect(coGioiHanNam(loaiKetHon)).toBe(false);
    expect(tinhMucNgayNam(loaiKetHon, '2020-01-01', 2026)).toBeNull();
    expect(coGioiHanNam(loaiTang)).toBe(false);
    expect(tinhMucNgayNam(loaiTang, '2020-01-01', 2026)).toBeNull();
  });
});

// ===================== 2. Integration tests cho C1, C3, C4, N2, H1..H6 =====================

describe('Nhóm I — Integration tests (C1, C3, C4, N2, H1–H6)', () => {
  const dsBanGhiTao = [];
  const dsDonTao = [];
  const dsHopDongTao = [];
  const dsNguoiDungTao = [];
  let mocNhatKy = 0;

  beforeAll(async () => {
    const [[nk]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS maxId FROM nhatkyhethong');
    mocNhatKy = nk.maxId;
    for (const tk of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien']) {
      const kq = await dangNhap(tk);
      expect(kq.status).toBe(200);
      token[tk] = kq.body.data.token;
    }
  });

  afterAll(async () => {
    // Dọn sạch dữ liệu test tạo ra
    if (dsDonTao.length) {
      await pool.query('DELETE FROM dondexuatnghiphep WHERE id IN (?)', [dsDonTao]);
    }
    if (dsBanGhiTao.length) {
      await pool.query('DELETE FROM banghichamcong WHERE id IN (?)', [dsBanGhiTao]);
    }
    if (dsHopDongTao.length) {
      await pool.query('DELETE FROM lichsuhopdong WHERE hopDongLaoDongId IN (?)', [dsHopDongTao]);
      await pool.query('DELETE FROM hopdonglaodong WHERE id IN (?)', [dsHopDongTao]);
    }
    if (dsNguoiDungTao.length) {
      await pool.query('DELETE FROM nguoidungvaitro WHERE nguoiDungId IN (?)', [dsNguoiDungTao]);
      await pool.query('DELETE FROM nhatkyhethong WHERE nguoiDungId IN (?)', [dsNguoiDungTao]);
      await pool.query('DELETE FROM nguoidung WHERE id IN (?)', [dsNguoiDungTao]);
    }
    await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
    await pool.end();
  });

  test('C1: HR mở chốt công tháng chưa có bảng lương; từ chối nếu tháng đã có bảng lương', async () => {
    const thangTest = '2021-02';
    // Chốt công tháng 2021-02
    const chot = await goi('post', '/chamCong/chotCong', token.hr).send({ thang: thangTest });
    expect(chot.status).toBe(200);

    // Mở chốt công thành công khi chưa có bảng lương
    const moChot = await goi('delete', `/chamCong/chotCong/${thangTest}`, token.hr).send({
      lyDo: 'Cần bổ sung điều chỉnh công cho nhân viên',
    });
    expect(moChot.status).toBe(200);
    expect(moChot.body.data.daChot).toBe(false);

    // Kiểm tra có thể chốt lại sau khi mở chốt
    const chotLai = await goi('post', '/chamCong/chotCong', token.hr).send({ thang: thangTest });
    expect(chotLai.status).toBe(200);
    // Mở lại cho sạch
    await goi('delete', `/chamCong/chotCong/${thangTest}`, token.hr).send({ lyDo: 'Dọn dữ liệu sau kiểm thử' });
  });

  test('C1 + C3: HR xử lý thiếu check-out; Quản lý duyệt/từ chối OT; chặn chốt công khi còn CHO_DUYET_OT', async () => {
    const thangTest = '2021-03';
    // Tạo 1 bản ghi thiếu check-out và 1 bản ghi CHO_DUYET_OT cho NV0005 (id=5, phòng Kỹ thuật do quanly=NV0003 quản lý)
    const [r1] = await pool.execute(
      `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, trangThai)
       VALUES (5, '2021-03-10', '08:00:00', NULL, 0, 0, 'HOP_LE')`,
    );
    dsBanGhiTao.push(r1.insertId);
    const [r2] = await pool.execute(
      `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, trangThai)
       VALUES (5, '2021-03-11', '08:00:00', '19:30:00', 8.0, 2.5, 'CHO_DUYET_OT')`,
    );
    dsBanGhiTao.push(r2.insertId);

    // HR xử lý thiếu check-out -> 200
    const xl = await goi('post', `/chamCong/${r1.insertId}/xuLyThieuCheckOut`, token.hr).send({
      gioRa: '17:00',
      lyDo: 'Nhân viên quên chấm công ra cuối ca',
    });
    expect(xl.status).toBe(200);
    expect(xl.body.data.trangThai).toBe('DA_DIEU_CHINH');
    expect(Number(xl.body.data.soGioLamThucTe)).toBe(8);

    // Chốt công bị chặn vì còn bản ghi CHO_DUYET_OT
    const chotBiChan = await goi('post', '/chamCong/chotCong', token.hr).send({ thang: thangTest });
    expect(chotBiChan.status).toBe(409);

    // Quản lý duyệt từ chối OT -> đặt soGioLamThemOT = 0, trangThai = HOP_LE
    const tuChoiOt = await goi('post', `/chamCong/${r2.insertId}/duyetOt`, token.quanly).send({
      chapNhan: false,
      lyDo: 'Chưa có kế hoạch tăng ca được duyệt trước',
    });
    expect(tuChoiOt.status).toBe(200);
    expect(Number(tuChoiOt.body.data.soGioLamThemOT)).toBe(0);
    expect(tuChoiOt.body.data.trangThai).toBe('HOP_LE');
  });

  test('C4: Chặn tạo đơn nghỉ cả ngày trùng ngày đã có bản ghi chấm công', async () => {
    const { ngayHomNay } = require('../src/utils/ngayThang');
    const { congNgay, layNgayLamViec } = require('../src/utils/tinhNgayNghi');
    // Chọn ngày làm việc ở tương lai gần (sau hôm nay >= 7 ngày) để không bao giờ trùng dữ liệu chấm công seed (< CURDATE())
    const homNay = ngayHomNay();
    const ngayTest = layNgayLamViec(congNgay(homNay, 7), congNgay(homNay, 21))[0];
    const [r] = await pool.execute(
      `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, trangThai)
       VALUES (5, ?, '08:00:00', '17:00:00', 8.0, 0, 'HOP_LE')`,
      [ngayTest],
    );
    dsBanGhiTao.push(r.insertId);
    const taoDon = await goi('post', '/donNghiPhep', token.nhanvien).send({
      loaiNghiPhepId: 5, // Nghỉ không lương
      ngayBatDau: ngayTest,
      ngayKetThuc: ngayTest,
      lyDo: 'Xin nghỉ trùng ngày đã chấm công',
    });
    expect(taoDon.status).toBe(409);
  });

  test('N2: HR/Quản lý hủy đơn đã duyệt khi công chưa chốt và hoàn quỹ phép năm', async () => {
    const { ngayHomNay } = require('../src/utils/ngayThang');
    const { congNgay, layNgayLamViec } = require('../src/utils/tinhNgayNghi');
    const homNay = ngayHomNay();
    const namNay = Number(homNay.slice(0, 4));
    // Chọn ngày làm việc trong tương lai thuộc năm hiện tại (fallback sang đầu năm sau nếu hôm nay là ngày làm việc cuối năm)
    const ngayTrongNam = layNgayLamViec(congNgay(homNay, 1), `${namNay}-12-31`);
    const ngayTest = ngayTrongNam[0] ?? layNgayLamViec(`${namNay + 1}-01-02`, `${namNay + 1}-01-15`)[0];
    const namTest = Number(ngayTest.slice(0, 4));
    const [[quyTruoc]] = await pool.execute('SELECT id, soNgayDaNghi FROM quyngayphep WHERE nhanVienId = 5 AND namHieuLuc = ?', [namTest]);
    expect(quyTruoc).toBeTruthy();

    const tao = await goi('post', '/donNghiPhep', token.nhanvien).send({
      loaiNghiPhepId: 1,
      ngayBatDau: ngayTest,
      ngayKetThuc: ngayTest,
      lyDo: 'Kiểm thử hủy đơn đã duyệt và hoàn quỹ phép',
    });
    expect(tao.status).toBe(201);
    const donId = tao.body.data.id;
    dsDonTao.push(donId);

    const duyet = await goi('post', `/donNghiPhep/${donId}/duyet`, token.quanly);
    expect(duyet.status).toBe(200);

    const [[quySauDuyet]] = await pool.execute('SELECT soNgayDaNghi FROM quyngayphep WHERE id = ?', [quyTruoc.id]);
    expect(Number(quySauDuyet.soNgayDaNghi)).toBe(Number(quyTruoc.soNgayDaNghi) + 1);

    // Nhân viên tự hủy đơn đã duyệt -> 403
    const tuHuy = await goi('post', `/donNghiPhep/${donId}/huyDaDuyet`, token.nhanvien).send({
      lyDo: 'Tự hủy đơn đã duyệt của chính mình',
    });
    expect(tuHuy.status).toBe(403);

    // HR hủy đơn đã duyệt -> 200 & hoàn quỹ phép
    const huy = await goi('post', `/donNghiPhep/${donId}/huyDaDuyet`, token.hr).send({
      lyDo: 'Nhân viên thay đổi kế hoạch đi làm bình thường',
    });
    expect(huy.status).toBe(200);
    expect(huy.body.data.trangThai).toBe('DA_HUY');

    const [[quySauHuy]] = await pool.execute('SELECT soNgayDaNghi FROM quyngayphep WHERE id = ?', [quyTruoc.id]);
    expect(Number(quySauHuy.soNgayDaNghi)).toBe(Number(quyTruoc.soNgayDaNghi));
  });

  test('H2: Chặn tạo hợp đồng thử việc cho nhân viên đã CHINH_THUC', async () => {
    // NV0005 đang CHINH_THUC
    const kq = await goi('post', '/hopDong', token.hr).send({
      nhanVienId: 5,
      loaiHopDong: 'THU_VIEC',
      ngayBatDau: '2027-01-01',
      ngayKetThuc: '2027-02-28',
      luongCoBan: 12000000,
    });
    expect(kq.status).toBe(409);
  });

  test('H4: Giám đốc bổ nhiệm kiêm nhiệm trưởng bộ phận khác phòng ban khi bật kiemNhiem=true', async () => {
    // Lấy thông tin phòng Kinh doanh (id=4) để khôi phục sau test
    const [[pbGoc]] = await pool.execute('SELECT id, truongBoPhanId FROM phongban WHERE id = 4');
    // NV0003 (quanly) thuộc phòng Kỹ thuật (id=2). Thử bổ nhiệm vào phòng 4 không có kiemNhiem -> 409
    const khongKiemNhiem = await goi('post', '/phongBan/4/boNhiem', token.giamdoc).send({ nhanVienId: 3 });
    expect(khongKiemNhiem.status).toBe(409);

    // Bật kiemNhiem: true -> 200
    const coKiemNhiem = await goi('post', '/phongBan/4/boNhiem', token.giamdoc).send({ nhanVienId: 3, kiemNhiem: true });
    expect(coKiemNhiem.status).toBe(200);
    expect(coKiemNhiem.body.data.truongBoPhanId).toBe(3);

    // Khôi phục trưởng bộ phận cũ của phòng 4
    await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = 4', [pbGoc.truongBoPhanId]);
  });

  test('H5: Admin tạo tài khoản độc lập (POST /nguoiDung) và sửa email (PATCH /nguoiDung/:id)', async () => {
    const tenMoi = `admin_qa_${Date.now()}`;
    const emailMoi = `${tenMoi}@smarthrm.vn`;

    // HR không có quyền tạo tài khoản độc lập -> 403
    const hrTao = await goi('post', '/nguoiDung', token.hr).send({
      tenDangNhap: tenMoi,
      email: emailMoi,
      vaiTro: ['Admin'],
    });
    expect(hrTao.status).toBe(403);

    // Admin tạo tài khoản độc lập -> 201 + Cache-Control: no-store + matKhauTam
    const tao = await goi('post', '/nguoiDung', token.admin).send({
      tenDangNhap: tenMoi,
      email: emailMoi,
      vaiTro: ['Admin'],
    });
    expect(tao.status).toBe(201);
    expect(tao.headers['cache-control']).toBe('no-store');
    expect(tao.body.data.matKhauTam).toBeTruthy();
    const idMoi = tao.body.data.taiKhoan.nguoiDungId;
    dsNguoiDungTao.push(idMoi);

    // Admin sửa email tài khoản -> 200
    const emailCapNhat = `updated_${tenMoi}@smarthrm.vn`;
    const sua = await goi('patch', `/nguoiDung/${idMoi}`, token.admin).send({ email: emailCapNhat });
    expect(sua.status).toBe(200);
    expect(sua.body.data.email).toBe(emailCapNhat);
  });

  test('H6: Chuông Việc cần chú ý của Giám đốc có nguồn BANG_LUONG_CHO_DUYET', async () => {
    const kq = await goi('get', '/viecCanChuY', token.giamdoc);
    expect(kq.status).toBe(200);
    expect(Object.prototype.hasOwnProperty.call(kq.body.data.theoLoai, 'BANG_LUONG_CHO_DUYET')).toBe(true);
    expect(typeof kq.body.data.theoLoai.BANG_LUONG_CHO_DUYET).toBe('number');
  });
});

// Hành trình liên module — Vai trò Quản lý / Trưởng bộ phận (Loại D).
// Bao phủ: [CCG-D-02], [NP-D-02], [NS-D-02], [XT-D-03].
const { pool } = require('../../src/config/ketNoiCsdl');
const { tinhChiSoCong } = require('../../src/utils/tinhCong');
const { thuHaiTuongLai, thangQuaKhu, dangNhap, layToken, goi, chupTrangThai, khoiPhucTrangThai } = require('./troGiupHanhTrinh');

jest.setTimeout(60000);

const VT_PKD = 8; // Nhân viên kinh doanh - PKD (trưởng phòng: quanly2 NV 9)
const token = {};
let anh;

beforeAll(async () => {
  anh = await chupTrangThai();
  for (const ten of ['hr', 'quanly', 'quanly2', 'giamdoc', 'nhanvien']) {
    token[ten] = await layToken(ten);
  }
});

afterEach(async () => {
  await khoiPhucTrangThai(anh);
});

afterAll(async () => {
  await pool.end();
});

describe('Hành trình D — Vai trò Quản lý', () => {
  test('[CCG-D-02] quanLy kiểm tra chuông OT_CHO_DUYET (đúng link tháng cũ nhất) → mở bảng công tháng đó → duyệt OT → chuông giảm đúng', async () => {
    const { thangChuoi: thang, ngayThuBa: ngay } = thangQuaKhu(6);
    const cs = tinhChiSoCong(ngay, '08:00:00', '19:30:00');
    const [kq] = await pool.query('INSERT INTO banghichamcong SET ?', [
      {
        nhanVienId: 5, // PKT-PT (thuộc phạm vi quanly NV 3)
        ngayChamCong: ngay,
        gioVao: '08:00:00',
        gioRa: '19:30:00',
        ...cs,
        trangThai: 'CHO_DUYET_OT',
      },
    ]);
    const bgId = kq.insertId;

    // Chuông báo có OT_CHO_DUYET và trỏ đúng đường dẫn tháng cũ nhất còn OT chờ duyệt
    const chuongTruoc = await goi('get', '/viecCanChuY', token.quanly);
    expect(chuongTruoc.status).toBe(200);
    const soOtTruoc = chuongTruoc.body.data.theoLoai.OT_CHO_DUYET;
    expect(soOtTruoc).toBeGreaterThanOrEqual(1);
    const mucOt = chuongTruoc.body.data.items.find((m) => m.loai === 'OT_CHO_DUYET');
    expect(mucOt.duongDan).toBe(`/chamCong/bangCong?thang=${thang}`);

    // Mở bảng công đúng tháng từ duongDan của chuông -> thấy ngày OT chờ duyệt của NV 5
    const thangTuChuong = new URLSearchParams(mucOt.duongDan.split('?')[1]).get('thang');
    const bangCong = await goi('get', `/chamCong/bangCong?thang=${thangTuChuong}`, token.quanly);
    expect(bangCong.status).toBe(200);
    const nv5 = bangCong.body.data.items.find((x) => x.nhanVienId === 5);
    expect(nv5).toBeTruthy();
    expect(Number(nv5.soNgayChoDuyetOt)).toBeGreaterThanOrEqual(1);

    // Duyệt OT -> chuông giảm đi 1
    const duyet = await goi('post', `/chamCong/${bgId}/duyetOt`, token.quanly).send({ chapNhan: true });
    expect(duyet.status).toBe(200);

    const chuongSau = await goi('get', '/viecCanChuY', token.quanly);
    expect(chuongSau.body.data.theoLoai.OT_CHO_DUYET).toBe(soOtTruoc - 1);
  });

  test('[NP-D-02] trưởng phòng (quanLy) gửi đơn nghỉ phép → giamDoc thấy ở chuông việc cần chú ý → duyệt thành công', async () => {
    const ngay = thuHaiTuongLai(28);
    const nam = Number(ngay.slice(0, 4));
    expect([200, 201]).toContain((await goi('post', '/quyPhep/capNam', token.hr).send({ nam })).status);

    const quyTruoc = await goi('get', `/quyPhep/cuaToi?nam=${nam}`, token.quanly);
    const daNghiTruoc = Number(quyTruoc.body.data.quy.soNgayDaNghi);

    // quanly (trưởng PKT) gửi đơn 1 ngày
    const tao = await goi('post', '/donNghiPhep', token.quanly).send({
      loaiNghiPhepId: 1,
      ngayBatDau: ngay,
      ngayKetThuc: ngay,
      lyDo: 'Trưởng phòng xin nghỉ phép 1 ngày giải quyết việc gia đình',
    });
    expect(tao.status).toBe(201);
    const donId = tao.body.data.id;

    // giamdoc thấy ở viecCanChuY và duyệt được
    const chuongGd = await goi('get', '/viecCanChuY', token.giamdoc);
    expect(chuongGd.status).toBe(200);
    expect(chuongGd.body.data.theoLoai.DON_NGHI_CHO_DUYET).toBeGreaterThanOrEqual(1);

    // quanly không thể tự duyệt đơn của chính mình
    expect((await goi('post', `/donNghiPhep/${donId}/duyet`, token.quanly)).status).toBe(403);

    const duyet = await goi('post', `/donNghiPhep/${donId}/duyet`, token.giamdoc);
    expect(duyet.status).toBe(200);
    expect(duyet.body.data.trangThai).toBe('DA_DUYET');

    const quySau = await goi('get', `/quyPhep/cuaToi?nam=${nam}`, token.quanly);
    expect(Number(quySau.body.data.quy.soNgayDaNghi)).toBe(daNghiTruoc + 1);
  });

  test('[NS-D-02] HR điều chuyển NV từ PKT-PT sang PKD → quanLy hết thấy, quanLy2 thấy (ẩn ngân hàng) → đơn nghỉ CHO_DUYET chuyển người duyệt', async () => {
    const ngay = thuHaiTuongLai(35);
    const nam = Number(ngay.slice(0, 4));
    expect([200, 201]).toContain((await goi('post', '/quyPhep/capNam', token.hr).send({ nam })).status);

    // NV 5 (đang ở PKT-PT) gửi đơn nghỉ phép CHO_DUYET
    const taoDon = await goi('post', '/donNghiPhep', token.nhanvien).send({
      loaiNghiPhepId: 1,
      ngayBatDau: ngay,
      ngayKetThuc: ngay,
      lyDo: 'Đơn chờ duyệt trước khi điều chuyển phòng ban',
    });
    expect(taoDon.status).toBe(201);
    const donId = taoDon.body.data.id;

    // HR điều chuyển NV 5 sang vị trí ở PKD (VT_PKD = 8)
    const dc = await goi('post', '/nhanVien/5/dieuChuyen', token.hr).send({
      chucDanhPhongBanId: VT_PKD,
      lyDo: 'Điều chuyển hỗ trợ phòng kinh doanh',
    });
    expect(dc.status).toBe(200);

    // quanly (PKT) không còn xem được hồ sơ NV 5 và không duyệt được đơn của NV 5
    expect((await goi('get', '/nhanVien/5', token.quanly)).status).toBe(404);
    expect((await goi('post', `/donNghiPhep/${donId}/duyet`, token.quanly)).status).toBe(404);

    // quanly2 (PKD) xem được hồ sơ NV 5 nhưng không có thông tin ngân hàng
    const xemQl2 = await goi('get', '/nhanVien/5', token.quanly2);
    expect(xemQl2.status).toBe(200);
    expect(xemQl2.body.data.soTaiKhoanNganHang).toBeUndefined();
    expect(xemQl2.body.data.tenNganHang).toBeUndefined();

    // quanly2 duyệt đơn nghỉ CHO_DUYET của NV 5 thành công
    const duyetQl2 = await goi('post', `/donNghiPhep/${donId}/duyet`, token.quanly2);
    expect(duyetQl2.status).toBe(200);
    expect(duyetQl2.body.data.trangThai).toBe('DA_DUYET');
  });

  test('[XT-D-03] HR cấp mật khẩu tạm cho quanLy → phiên cũ bị đá (401) → đăng nhập MK tạm → đổi → đăng xuất → token cũ 401', async () => {
    const tkCu = await layToken('quanly');
    expect((await goi('get', '/nhanVien/toi', tkCu)).status).toBe(200);

    // HR đặt lại mật khẩu tạm cho quanly (nguoiDungId = 3)
    const datLai = await goi('post', '/nguoiDung/3/datLaiMatKhau', token.hr);
    expect(datLai.status).toBe(200);
    const mkTam = datLai.body.data.matKhauTam;
    expect(mkTam).toBeTruthy();

    // Phiên cũ của quanly bị đá ngay (401)
    expect((await goi('get', '/nhanVien/toi', tkCu)).status).toBe(401);

    // Đăng nhập bằng mật khẩu tạm -> bị ép đổi mật khẩu
    const dnTam = await dangNhap('quanly', mkTam);
    expect(dnTam.status).toBe(200);
    expect(dnTam.body.data.nguoiDung.batBuocDoiMatKhau).toBe(true);
    const tkTam = dnTam.body.data.token;
    expect((await goi('get', '/nhanVien/toi', tkTam)).status).toBe(403);

    // Đổi mật khẩu thành công
    const doi = await goi('post', '/xacThuc/doiMatKhau', tkTam).send({
      matKhauCu: mkTam,
      matKhauMoi: 'QuanLyMoi@2027',
    });
    expect(doi.status).toBe(200);

    const tkMoi = (await dangNhap('quanly', 'QuanLyMoi@2027')).body.data.token;
    expect((await goi('get', '/nhanVien/toi', tkMoi)).status).toBe(200);

    // Đăng xuất -> token vừa dùng nhận 401
    expect((await goi('post', '/xacThuc/dangXuat', tkMoi)).status).toBe(200);
    expect((await goi('get', '/nhanVien/toi', tkMoi)).status).toBe(401);
  });
});

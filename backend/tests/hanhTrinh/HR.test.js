// Hành trình liên module — Vai trò HR (Loại D).
// Bao phủ: [CC-D-02], [NS-D-03], [CCG-D-03], [NP-D-04].
const { pool } = require('../../src/config/ketNoiCsdl');
const {
  maMoi,
  dinhDangNgayVn,
  congNgay,
  thuHaiTuongLai,
  thangQuaKhu,
  dangNhap,
  layToken,
  goi,
  chupTrangThai,
  khoiPhucTrangThai,
} = require('./troGiupHanhTrinh');

jest.setTimeout(60000);

const VT_PKT_PT = 5;
const VT_PKD = 8;
const token = {};
let anh;

beforeAll(async () => {
  anh = await chupTrangThai();
  for (const ten of ['hr', 'quanly', 'giamdoc', 'nhanvien']) {
    token[ten] = await layToken(ten);
  }
});

afterEach(async () => {
  await khoiPhucTrangThai(anh);
});

afterAll(async () => {
  await pool.end();
});

describe('Hành trình D — Vai trò HR', () => {
  test('[CC-D-02] giamDoc miễn nhiệm trưởng → HR điều chuyển hết NV → ngừng phòng → kích hoạt lại phòng & vị trí → thêm NV lại được', async () => {
    const homNay = dinhDangNgayVn();
    const ngayVao = congNgay(homNay, -30);

    const pb = await goi('post', '/phongBan', token.hr).send({
      maPhongBan: maMoi('PBHT'),
      tenPhongBan: 'Phòng Hành Trình Ngừng Mở',
    });
    expect(pb.status).toBe(201);
    const pbId = pb.body.data.id;

    const cd = await goi('post', '/chucDanh', token.hr).send({
      maChucDanh: maMoi('CDHT'),
      tenChucDanh: 'Chuyên viên Hành Trình',
      capBac: 'NHAN_VIEN',
    });
    expect(cd.status).toBe(201);
    const cdId = cd.body.data.id;

    const vt = await goi('post', '/chucDanhPhongBan', token.hr).send({
      phongBanId: pbId,
      chucDanhId: cdId,
      dinhBien: 5,
    });
    expect(vt.status).toBe(201);
    const vtId = vt.body.data.id;

    const tenNv = maMoi('htccnv');
    const taoNv = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'Phạm Văn Phòng Ban',
      gioiTinh: 'NAM',
      ngaySinh: '1995-04-10',
      ngayVaoLam: ngayVao,
      chucDanhPhongBanId: vtId,
      trangThaiLamViec: 'CHINH_THUC',
      tenDangNhap: tenNv,
      email: `${tenNv}@ht.local`,
    });
    expect(taoNv.status).toBe(201);
    const nvId = taoNv.body.data.nhanVien.id;

    // giamdoc bổ nhiệm rồi miễn nhiệm trưởng phòng
    expect((await goi('post', `/phongBan/${pbId}/boNhiem`, token.giamdoc).send({ nhanVienId: nvId })).status).toBe(200);
    expect((await goi('post', `/phongBan/${pbId}/mienNhiem`, token.giamdoc)).status).toBe(200);

    // HR điều chuyển hết NV ra phòng khác (PKT-PT)
    expect(
      (await goi('post', `/nhanVien/${nvId}/dieuChuyen`, token.hr).send({ chucDanhPhongBanId: VT_PKT_PT, lyDo: 'Chuyển trước khi ngừng' }))
        .status,
    ).toBe(200);

    // HR ngừng phòng (tự ngừng luôn vị trí trong phòng)
    expect((await goi('post', `/phongBan/${pbId}/doiTrangThai`, token.hr).send({ trangThai: 'NGUNG_HOAT_DONG' })).status).toBe(200);

    // Kích hoạt lại phòng -> kích hoạt lại từng vị trí
    expect((await goi('post', `/phongBan/${pbId}/doiTrangThai`, token.hr).send({ trangThai: 'DANG_HOAT_DONG' })).status).toBe(200);
    expect((await goi('post', `/chucDanhPhongBan/${vtId}/doiTrangThai`, token.hr).send({ trangThai: 'DANG_AP_DUNG' })).status).toBe(200);

    // Thêm NV mới vào vị trí vừa kích hoạt lại thành công
    const tenNv2 = maMoi('htccnv2');
    const taoNv2 = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'Đỗ Thị Mở Lại',
      gioiTinh: 'NU',
      ngaySinh: '1996-06-15',
      ngayVaoLam: ngayVao,
      chucDanhPhongBanId: vtId,
      trangThaiLamViec: 'CHINH_THUC',
      tenDangNhap: tenNv2,
      email: `${tenNv2}@ht.local`,
    });
    expect(taoNv2.status).toBe(201);
  });

  test('[NS-D-03] NV còn đơn chờ duyệt & HĐ → HR cho nghỉ việc (cảnh báo, đá phiên 401, tự chấm dứt HĐ) → HR tái tuyển → NV đăng nhập lại & lập HĐ mới', async () => {
    const homNay = dinhDangNgayVn();
    const ngayVao = congNgay(homNay, -180);
    const ngayNghi = thuHaiTuongLai(21);
    const namNghi = Number(ngayNghi.slice(0, 4));
    const ten = maMoi('htnvoff');

    const tao = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'Vũ Văn Tái Tuyển',
      gioiTinh: 'NAM',
      ngaySinh: '1996-09-12',
      ngayVaoLam: ngayVao,
      chucDanhPhongBanId: VT_PKT_PT,
      trangThaiLamViec: 'CHINH_THUC',
      tenDangNhap: ten,
      email: `${ten}@ht.local`,
    });
    expect(tao.status).toBe(201);
    const nvId = tao.body.data.nhanVien.id;
    const mkTam = tao.body.data.taiKhoan.matKhauTam;

    // Đổi mật khẩu để NV có phiên hoạt động bình thường
    const dnTam = await dangNhap(ten, mkTam);
    await goi('post', '/xacThuc/doiMatKhau', dnTam.body.data.token).send({
      matKhauCu: mkTam,
      matKhauMoi: 'TaiTuyen@2027',
    });
    const tkNv = (await dangNhap(ten, 'TaiTuyen@2027')).body.data.token;

    // Lập HĐ còn hiệu lực (12 tháng) và tạo đơn nghỉ phép chờ duyệt
    const hdCu = await goi('post', '/hopDong', token.hr).send({
      nhanVienId: nvId,
      loaiHopDong: 'XAC_DINH_THOI_HAN',
      ngayBatDau: ngayVao,
      ngayKetThuc: congNgay(homNay, 180),
      luongCoBan: 14000000,
      mucPhuCap: 1000000,
    });
    expect(hdCu.status).toBe(201);
    const hdCuId = hdCu.body.data.id;

    expect([200, 201]).toContain((await goi('post', '/quyPhep/capNam', token.hr).send({ nam: namNghi })).status);
    const don = await goi('post', '/donNghiPhep', tkNv).send({
      loaiNghiPhepId: 1,
      ngayBatDau: ngayNghi,
      ngayKetThuc: ngayNghi,
      lyDo: 'Đơn chờ duyệt trước khi nghỉ việc',
    });
    expect(don.status).toBe(201);
    const donId = don.body.data.id;

    // HR cho nghỉ việc -> trả cảnh báo tự hủy đơn chờ duyệt & chấm dứt HĐ
    const nghi = await goi('post', `/nhanVien/${nvId}/doiTrangThai`, token.hr).send({
      trangThaiLamViec: 'DA_NGHI_VIEC',
      lyDo: 'Nhân viên xin nghỉ việc theo nguyện vọng cá nhân',
    });
    expect(nghi.status).toBe(200);
    expect(nghi.body.data.canhBao).toBeTruthy();

    // Phiên cũ bị đá (401), đơn chờ duyệt tự hủy (DA_HUY) và hợp đồng cũ tự chấm dứt (DA_CHAM_DUT)
    expect((await goi('get', '/nhanVien/toi', tkNv)).status).toBe(401);
    const [[donSau]] = await pool.execute('SELECT trangThai FROM dondexuatnghiphep WHERE id = ?', [donId]);
    expect(donSau.trangThai).toBe('DA_HUY');
    const [[hdSau]] = await pool.execute('SELECT trangThai FROM hopdonglaodong WHERE id = ?', [hdCuId]);
    expect(hdSau.trangThai).toBe('DA_CHAM_DUT');

    // HR tái tuyển (DA_NGHI_VIEC -> CHINH_THUC) và điều chuyển sang vị trí mới (VT_PKD)
    const taiTuyen = await goi('post', `/nhanVien/${nvId}/doiTrangThai`, token.hr).send({
      trangThaiLamViec: 'CHINH_THUC',
      lyDo: 'Tái tuyển nhân sự quay lại làm việc',
    });
    expect(taiTuyen.status).toBe(200);

    expect(
      (await goi('post', `/nhanVien/${nvId}/dieuChuyen`, token.hr).send({ chucDanhPhongBanId: VT_PKD, lyDo: 'Bố trí vị trí mới' })).status,
    ).toBe(200);

    // NV đăng nhập lại thành công (tài khoản được tự mở khóa vì trước đó khóa do nghỉ việc)
    const dnLai = await dangNhap(ten, 'TaiTuyen@2027');
    expect(dnLai.status).toBe(200);

    // HR lập hợp đồng mới bắt đầu sau ngày chấm dứt hợp đồng cũ (+7 ngày, luôn < 180 ngày tương lai & <= 36 tháng)
    const hdMoi = await goi('post', '/hopDong', token.hr).send({
      nhanVienId: nvId,
      loaiHopDong: 'XAC_DINH_THOI_HAN',
      ngayBatDau: congNgay(homNay, 7),
      ngayKetThuc: congNgay(homNay, 372),
      luongCoBan: 16000000,
      mucPhuCap: 1500000,
    });
    expect(hdMoi.status).toBe(201);
  });

  test('[CCG-D-03] HR xử lý thiếu check-out có lý do → chốt công → mở chốt công có lý do → chốt lại', async () => {
    const { thangChuoi: thang, ngayThuBa: ngay } = thangQuaKhu(7);

    // Chèn bản ghi thiếu check-out cho NV 5 đúng quy ước schema (trangThai = 'HOP_LE', gioRa = null)
    const [kq] = await pool.query('INSERT INTO banghichamcong SET ?', [
      {
        nhanVienId: 5,
        ngayChamCong: ngay,
        gioVao: '08:05:00',
        gioRa: null,
        soGioLamThucTe: 0,
        soGioLamThemOT: 0,
        trangThai: 'HOP_LE',
      },
    ]);
    const bgId = kq.insertId;

    // HR xử lý thiếu check-out (bắt buộc lý do)
    const xuLy = await goi('post', `/chamCong/${bgId}/xuLyThieuCheckOut`, token.hr).send({
      gioRa: '17:00',
      lyDo: 'Xác nhận với trưởng phòng nhân viên làm đủ ca chiều',
    });
    expect(xuLy.status).toBe(200);

    // Chốt công tháng đó
    expect((await goi('post', '/chamCong/chotCong', token.hr).send({ thang })).status).toBe(200);

    // Mở chốt công có lý do
    const moChot = await goi('delete', `/chamCong/chotCong/${thang}`, token.hr).send({
      lyDo: 'Bổ sung điều chỉnh công phát sinh cuối tháng',
    });
    expect(moChot.status).toBe(200);

    // Chốt lại thành công
    expect((await goi('post', '/chamCong/chotCong', token.hr).send({ thang })).status).toBe(200);
  });

  test('[NP-D-04] HR cấp quỹ năm mới → NV thấy số mới; HR hủy đơn đã duyệt → quỹ hoàn → lịch nghỉ & bảng công cập nhật', async () => {
    const namSau = Number(dinhDangNgayVn().slice(0, 4)) + 1;
    // 1. HR cấp quỹ phép năm mới (năm sau) -> NV thấy số phép mới ngay
    expect([200, 201]).toContain((await goi('post', '/quyPhep/capNam', token.hr).send({ nam: namSau })).status);
    const quyNamSau = await goi('get', `/quyPhep/cuaToi?nam=${namSau}`, token.nhanvien);
    expect(quyNamSau.status).toBe(200);
    expect(Number(quyNamSau.body.data.quy.tongSoNgayPhep)).toBeGreaterThanOrEqual(12);

    // 2. Tạo đơn trong khoảng gần (< 365 ngày) -> duyệt -> HR hủy đơn đã duyệt -> quỹ hoàn & lịch nghỉ + bảng công cập nhật
    const ngay = thuHaiTuongLai(21);
    const namDon = Number(ngay.slice(0, 4));
    const thang = ngay.slice(0, 7);
    expect([200, 201]).toContain((await goi('post', '/quyPhep/capNam', token.hr).send({ nam: namDon })).status);

    const daNghiBanDau = Number((await goi('get', `/quyPhep/cuaToi?nam=${namDon}`, token.nhanvien)).body.data.quy.soNgayDaNghi);

    const tao = await goi('post', '/donNghiPhep', token.nhanvien).send({
      loaiNghiPhepId: 1,
      ngayBatDau: ngay,
      ngayKetThuc: ngay,
      lyDo: 'Nghỉ phép năm mới kiểm tra hoàn quỹ',
    });
    expect(tao.status).toBe(201);
    const donId = tao.body.data.id;
    expect((await goi('post', `/donNghiPhep/${donId}/duyet`, token.quanly)).status).toBe(200);

    // Kiểm tra quỹ đã trừ, lịch nghỉ có đơn và bảng công tháng sẵn sàng
    expect(Number((await goi('get', `/quyPhep/cuaToi?nam=${namDon}`, token.nhanvien)).body.data.quy.soNgayDaNghi)).toBe(daNghiBanDau + 1);
    const lichTruoc = await goi('get', `/donNghiPhep/lich?thang=${thang}`, token.hr);
    expect(lichTruoc.body.data.items.some((d) => d.id === donId)).toBe(true);
    expect((await goi('get', `/chamCong/bangCong?thang=${thang}`, token.hr)).status).toBe(200);

    // HR hủy đơn đã duyệt có lý do -> quỹ phép hoàn lại & lịch nghỉ không còn đơn này
    const huy = await goi('post', `/donNghiPhep/${donId}/huyDaDuyet`, token.hr).send({
      lyDo: 'Nhân viên hủy lịch nghỉ để tham gia dự án gấp',
    });
    expect(huy.status).toBe(200);

    const quySau = await goi('get', `/quyPhep/cuaToi?nam=${namDon}`, token.nhanvien);
    expect(Number(quySau.body.data.quy.soNgayDaNghi)).toBe(daNghiBanDau);

    const lichSau = await goi('get', `/donNghiPhep/lich?thang=${thang}`, token.hr);
    expect(lichSau.body.data.items.some((d) => d.id === donId)).toBe(false);
    expect((await goi('get', `/chamCong/bangCong?thang=${thang}`, token.hr)).status).toBe(200);
  });
});

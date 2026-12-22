// Hành trình liên module — Vai trò Nhân viên (Loại D).
// Bao phủ: [XT-D-01], [NS-D-01], [HD-D-01], [NP-D-01], [NP-D-03], [CCG-D-01].
const crypto = require('crypto');
const { pool } = require('../../src/config/ketNoiCsdl');
const aiClientService = require('../../src/services/aiClientService');
const { gioiHanHoiDap, gioiHanXacNhan } = require('../../src/routes/troLyAiRoutes');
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
  luc,
} = require('./troGiupHanhTrinh');

jest.setTimeout(60000);

const VT_PKT_PT = 5; // Lập trình viên - PKT-PT (trưởng phòng cha PKT: quanly NV 3)
const token = {};
let anh;

beforeAll(async () => {
  anh = await chupTrangThai();
  for (const ten of ['hr', 'quanly', 'giamdoc', 'nhanvien']) {
    token[ten] = await layToken(ten);
  }
});

beforeEach(async () => {
  gioiHanHoiDap.resetKey('nguoiDung:5');
  gioiHanXacNhan.resetKey('nguoiDung:5');
});

afterEach(async () => {
  jest.restoreAllMocks();
  await khoiPhucTrangThai(anh);
});

afterAll(async () => {
  await pool.end();
});

describe('Hành trình D — Vai trò Nhân viên', () => {
  test('[XT-D-01] HR tạo NV mới → buộc đổi mật khẩu tạm → đổi xong chấm công và tạo đơn nghỉ phép', async () => {
    const homNay = dinhDangNgayVn();
    const ngayVao = congNgay(homNay, -30);
    const ngayNghi = thuHaiTuongLai(14);
    const namNghi = Number(ngayNghi.slice(0, 4));
    const ten = maMoi('htnvxt');

    const tao = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'Nguyễn Văn Hành Trình',
      gioiTinh: 'NAM',
      ngaySinh: '1998-05-10',
      ngayVaoLam: ngayVao,
      chucDanhPhongBanId: VT_PKT_PT,
      trangThaiLamViec: 'THU_VIEC',
      tenDangNhap: ten,
      email: `${ten}@ht.local`,
    });
    expect(tao.status).toBe(201);
    const matKhauTam = tao.body.data.taiKhoan.matKhauTam;
    expect(matKhauTam).toBeTruthy();

    // Đăng nhập bằng mật khẩu tạm -> bị gắn cờ bắt buộc đổi mật khẩu
    const dn = await dangNhap(ten, matKhauTam);
    expect(dn.status).toBe(200);
    expect(dn.body.data.nguoiDung.batBuocDoiMatKhau).toBe(true);
    const tkMoi = dn.body.data.token;

    // Gọi API nghiệp vụ khác bị chặn 403 CAN_DOI_MAT_KHAU
    const biChan = await goi('get', '/nhanVien/toi', tkMoi);
    expect(biChan.status).toBe(403);
    expect(biChan.body.maLoi).toBe('CAN_DOI_MAT_KHAU');

    // Đổi mật khẩu thành công
    const doi = await goi('post', '/xacThuc/doiMatKhau', tkMoi).send({
      matKhauCu: matKhauTam,
      matKhauMoi: 'MatKhauMoi@2027',
    });
    expect(doi.status).toBe(200);

    // Chấm công check-in vào một ngày làm việc sau ngày vào làm
    const mocCong = congNgay(ngayVao, 7);
    await luc(`${mocCong}T08:05:00`, async () => {
      const tkTrongCa = (await dangNhap(ten, 'MatKhauMoi@2027')).body.data.token;
      const ci = await goi('post', '/chamCong/checkIn', tkTrongCa);
      expect(ci.status).toBe(201);
    });

    // Đảm bảo có quỹ phép cho năm của ngày nghỉ và tạo đơn nghỉ phép 1 ngày
    const tkSauDoi = (await dangNhap(ten, 'MatKhauMoi@2027')).body.data.token;
    expect([200, 201]).toContain((await goi('post', '/quyPhep/capNam', token.hr).send({ nam: namNghi })).status);

    const don = await goi('post', '/donNghiPhep', tkSauDoi).send({
      loaiNghiPhepId: 1,
      ngayBatDau: ngayNghi,
      ngayKetThuc: ngayNghi,
      lyDo: 'Xin nghỉ phép sau khi kích hoạt tài khoản',
    });
    expect(don.status).toBe(201);
    expect(don.body.data.trangThai).toBe('CHO_DUYET');
  });

  test('[NS-D-01] HR thêm NV thử việc + HĐ thử việc → NV đổi mật khẩu, tự cập nhật SĐT/ngân hàng → HR thấy, nhật ký che số', async () => {
    const homNay = dinhDangNgayVn();
    const ngayVao = congNgay(homNay, -15);
    const ten = maMoi('htnvns');

    const tao = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'Trần Thị Thử Việc',
      gioiTinh: 'NU',
      ngaySinh: '1999-03-15',
      ngayVaoLam: ngayVao,
      chucDanhPhongBanId: VT_PKT_PT,
      trangThaiLamViec: 'THU_VIEC',
      tenDangNhap: ten,
      email: `${ten}@ht.local`,
    });
    expect(tao.status).toBe(201);
    const nvId = tao.body.data.nhanVien.id;
    const matKhauTam = tao.body.data.taiKhoan.matKhauTam;

    // HR lập hợp đồng thử việc 60 ngày
    const hd = await goi('post', '/hopDong', token.hr).send({
      nhanVienId: nvId,
      loaiHopDong: 'THU_VIEC',
      ngayBatDau: ngayVao,
      ngayKetThuc: congNgay(ngayVao, 59),
      luongCoBan: 12000000,
      mucPhuCap: 1000000,
    });
    expect(hd.status).toBe(201);

    // NV đăng nhập và đổi mật khẩu tạm
    const dn = await dangNhap(ten, matKhauTam);
    const doi = await goi('post', '/xacThuc/doiMatKhau', dn.body.data.token).send({
      matKhauCu: matKhauTam,
      matKhauMoi: 'MatKhauNs@2027',
    });
    expect(doi.status).toBe(200);
    const tkNv = (await dangNhap(ten, 'MatKhauNs@2027')).body.data.token;

    // NV xem Hồ sơ của tôi và cập nhật SĐT + ngân hàng
    const toi = await goi('get', '/nhanVien/toi', tkNv);
    expect(toi.status).toBe(200);
    expect(toi.body.data.hoVaTen).toBe('Trần Thị Thử Việc');

    const capNhat = await goi('patch', '/nhanVien/toi', tkNv).send({
      soDienThoai: '0912345678',
      soTaiKhoanNganHang: '123456789012',
      tenNganHang: 'Vietcombank',
    });
    expect(capNhat.status).toBe(200);

    // HR xem lại hồ sơ thấy thông tin mới
    const hrXem = await goi('get', `/nhanVien/${nvId}`, token.hr);
    expect(hrXem.status).toBe(200);
    expect(hrXem.body.data.soDienThoai).toBe('0912345678');
    expect(hrXem.body.data.soTaiKhoanNganHang).toBe('123456789012');
    expect(hrXem.body.data.tenNganHang).toBe('Vietcombank');

    // Nhật ký tự cập nhật hồ sơ che số tài khoản, không lưu nguyên chuỗi 123456789012
    const [nk] = await pool.execute(
      `SELECT chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = 'CAP_NHAT_HO_SO_CA_NHAN' ORDER BY id DESC LIMIT 1`,
      [anh.maxId.nhatkyhethong],
    );
    expect(nk.length).toBe(1);
    expect(nk[0].chiTiet).not.toContain('123456789012');
    expect(nk[0].chiTiet).toContain('9012');
  });

  test('[HD-D-01] HĐ thử việc → hết hạn → ký chính thức → điều chỉnh lương → chấm dứt; NV xem được từng bước', async () => {
    const homNay = dinhDangNgayVn();
    const ngayVao = congNgay(homNay, -120);
    const hetThuViec = congNgay(homNay, -61);
    const batDauChinhThuc = congNgay(homNay, -60);
    const ketThucChinhThuc = congNgay(homNay, 300);
    const ten = maMoi('htnvhd');

    const tao = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'Lê Văn Hợp Đồng',
      gioiTinh: 'NAM',
      ngaySinh: '1997-08-20',
      ngayVaoLam: ngayVao,
      chucDanhPhongBanId: VT_PKT_PT,
      trangThaiLamViec: 'THU_VIEC',
      tenDangNhap: ten,
      email: `${ten}@ht.local`,
    });
    expect(tao.status).toBe(201);
    const nvId = tao.body.data.nhanVien.id;
    const mkTam = tao.body.data.taiKhoan.matKhauTam;
    const dn = await dangNhap(ten, mkTam);
    await goi('post', '/xacThuc/doiMatKhau', dn.body.data.token).send({
      matKhauCu: mkTam,
      matKhauMoi: 'MatKhauHd@2027',
    });
    const tkNv = (await dangNhap(ten, 'MatKhauHd@2027')).body.data.token;

    // 1. HĐ thử việc đã hết hạn trong quá khứ -> NV xem thấy HET_HAN
    const hdTv = await goi('post', '/hopDong', token.hr).send({
      nhanVienId: nvId,
      loaiHopDong: 'THU_VIEC',
      ngayBatDau: ngayVao,
      ngayKetThuc: hetThuViec,
      luongCoBan: 10000000,
      mucPhuCap: 500000,
    });
    expect(hdTv.status).toBe(201);

    let cuaToi = await goi('get', '/hopDong/cuaToi', tkNv);
    expect(cuaToi.status).toBe(200);
    expect(cuaToi.body.data.length).toBe(1);
    expect(cuaToi.body.data[0].trangThai).toBe('HET_HAN');

    // 2. Ký HĐ chính thức (12 tháng) và chuyển trạng thái chính thức -> NV xem thấy HIEU_LUC và hồ sơ CHINH_THUC
    const hdCt = await goi('post', '/hopDong', token.hr).send({
      nhanVienId: nvId,
      loaiHopDong: 'XAC_DINH_THOI_HAN',
      ngayBatDau: batDauChinhThuc,
      ngayKetThuc: ketThucChinhThuc,
      luongCoBan: 15000000,
      mucPhuCap: 1500000,
      chuyenChinhThuc: true,
    });
    expect(hdCt.status).toBe(201);
    const hdCtId = hdCt.body.data.id;

    cuaToi = await goi('get', '/hopDong/cuaToi', tkNv);
    expect(cuaToi.body.data.find((h) => h.id === hdCtId).trangThai).toBe('HIEU_LUC');
    expect((await goi('get', '/nhanVien/toi', tkNv)).body.data.trangThaiLamViec).toBe('CHINH_THUC');

    // 3. Điều chỉnh lương tăng lên 18.000.000 -> NV xem thấy lương mới ngay
    const dc = await goi('post', `/hopDong/${hdCtId}/dieuChinh`, token.hr).send({
      luongCoBan: 18000000,
      mucPhuCap: 2000000,
      lyDo: 'Đánh giá hoàn thành tốt công việc năm',
    });
    expect(dc.status).toBe(200);

    cuaToi = await goi('get', '/hopDong/cuaToi', tkNv);
    expect(Number(cuaToi.body.data.find((h) => h.id === hdCtId).luongCoBan)).toBe(18000000);

    // 4. Chấm dứt hợp đồng ở hôm nay -> NV xem thấy DA_CHAM_DUT & dòng thời gian lịch sử lương đầy đủ
    const cd = await goi('post', `/hopDong/${hdCtId}/chamDut`, token.hr).send({
      ngayChamDut: homNay,
      lyDo: 'Thỏa thuận chấm dứt hợp đồng lao động',
    });
    expect(cd.status).toBe(200);

    cuaToi = await goi('get', '/hopDong/cuaToi', tkNv);
    expect(cuaToi.body.data.length).toBe(2);
    expect(cuaToi.body.data.find((h) => h.id === hdCtId).trangThai).toBe('DA_CHAM_DUT');

    const lsLuong = await goi('get', '/hopDong/lichSuLuong', tkNv);
    expect(lsLuong.status).toBe(200);
    expect(lsLuong.body.data.length).toBeGreaterThanOrEqual(2);
  });

  test('[NP-D-01] xem quỹ → tạo đơn 2 ngày → quanLy thấy ở chuông & duyệt → quỹ tăng → lịch nghỉ & bảng công → chốt công & lập lương không trừ công', async () => {
    // Dùng tháng quá khứ cách hiện tại 4 tháng (đã kết thúc, sạch seed, nằm trong hạn HĐ NV 5)
    const { nam, thangChuoi: thang, ngayThuHai: ngay1, ngayThuBa: ngay2 } = thangQuaKhu(4);

    // Đảm bảo có quỹ phép cho năm của tháng cô lập
    expect([200, 201]).toContain((await goi('post', '/quyPhep/capNam', token.hr).send({ nam })).status);

    // NV 5 xem quỹ phép
    const quyTruoc = await goi('get', `/quyPhep/cuaToi?nam=${nam}`, token.nhanvien);
    expect(quyTruoc.status).toBe(200);
    const daNghiTruoc = Number(quyTruoc.body.data.quy.soNgayDaNghi);

    // Tạo đơn nghỉ phép 2 ngày (thứ 2-3)
    const taoDon = await goi('post', '/donNghiPhep', token.nhanvien).send({
      loaiNghiPhepId: 1,
      ngayBatDau: ngay1,
      ngayKetThuc: ngay2,
      lyDo: 'Nghỉ phép năm 2 ngày đi gia đình',
    });
    expect(taoDon.status).toBe(201);
    const donId = taoDon.body.data.id;

    // quanly thấy ở viecCanChuY
    const chuong = await goi('get', '/viecCanChuY', token.quanly);
    expect(chuong.status).toBe(200);
    expect(chuong.body.data.theoLoai.DON_NGHI_CHO_DUYET).toBeGreaterThanOrEqual(1);

    // quanly duyệt đơn
    const duyet = await goi('post', `/donNghiPhep/${donId}/duyet`, token.quanly);
    expect(duyet.status).toBe(200);

    // Quỹ phép tăng thêm 2 ngày
    const quySau = await goi('get', `/quyPhep/cuaToi?nam=${nam}`, token.nhanvien);
    expect(Number(quySau.body.data.quy.soNgayDaNghi)).toBe(daNghiTruoc + 2);

    // Lịch nghỉ hiển thị đơn đã duyệt & bảng công tháng sẵn sàng
    const lich = await goi('get', `/donNghiPhep/lich?thang=${thang}`, token.quanly);
    expect(lich.status).toBe(200);
    expect(lich.body.data.items.some((d) => d.id === donId)).toBe(true);

    const bangCong = await goi('get', `/chamCong/bangCong?thang=${thang}`, token.quanly);
    expect(bangCong.status).toBe(200);
    expect(bangCong.body.data.items.some((x) => x.nhanVienId === 5)).toBe(true);

    // Chốt công và lập bảng lương tháng đó -> phiếu lương NV 5 tính đủ chính xác 2 ngày nghỉ phép hưởng lương
    expect((await goi('post', '/chamCong/chotCong', token.hr).send({ thang })).status).toBe(200);
    const lapLuong = await goi('post', '/bangLuong', token.hr).send({ thang });
    expect(lapLuong.status).toBe(201);
    const chiTietBang = await goi('get', `/bangLuong/${lapLuong.body.data.id}?kichThuoc=50`, token.hr);
    const dsPhieu = chiTietBang.body.data.items ?? chiTietBang.body.data.phieuLuong;
    const phieuNv5 = dsPhieu.find((p) => p.nhanVienId === 5);
    expect(phieuNv5).toBeTruthy();
    expect(Number(phieuNv5.soNgayCongThucTe)).toBe(2);
    expect(Number(phieuNv5.thucLinh)).toBeGreaterThan(0);
  });

  test('[NP-D-03] nhanVien tạo bản nháp đơn nghỉ phép qua AI → xác nhận tạo đơn CHO_DUYET (AI_CHAT + AI_TAO_DON) → quanLy duyệt', async () => {
    const ngay = thuHaiTuongLai(21);
    const nam = Number(ngay.slice(0, 4));
    expect([200, 201]).toContain((await goi('post', '/quyPhep/capNam', token.hr).send({ nam })).status);

    const banNhapId = crypto.randomUUID();
    let phienId;
    let dauPhien;
    let trangThaiBn = 'CHO_XAC_NHAN';

    jest.spyOn(aiClientService, 'goiAiService').mockImplementation(async (duongDan, tuyChon = {}) => {
      if (duongDan === '/noiBo/troLy/xuLy') {
        phienId = tuyChon.body.phienId;
        dauPhien = tuyChon.body.dauPhien;
        return {
          traLoi: `Tôi đã soạn bản nháp đơn nghỉ phép ngày ${ngay}, bạn vui lòng xác nhận.`,
          nguonTrichDan: [],
          cheDo: 'TAO_DON',
          loaiPhanHoi: 'BAN_NHAP_DON',
          banNhap: {
            id: banNhapId,
            loai: 'NGHI_PHEP',
            trangThai: trangThaiBn,
            thamSo: {
              maLoaiNghiPhep: 'PHEP_NAM',
              ngayBatDau: ngay,
              ngayKetThuc: ngay,
              nuaNgay: false,
              lyDo: 'Xin nghỉ phép thứ hai tuần sau qua Trợ lý AI',
            },
          },
        };
      }
      if (duongDan.includes('/chuyenTrangThai')) {
        trangThaiBn = tuyChon.body.sang;
        return { daChuyen: true };
      }
      if (duongDan.startsWith(`/noiBo/banNhap/${banNhapId}`)) {
        return {
          id: banNhapId,
          phienId,
          dauPhien,
          loai: 'NGHI_PHEP',
          trangThai: trangThaiBn,
          thamSo: {
            maLoaiNghiPhep: 'PHEP_NAM',
            ngayBatDau: ngay,
            ngayKetThuc: ngay,
            nuaNgay: false,
            lyDo: 'Xin nghỉ phép thứ hai tuần sau qua Trợ lý AI',
          },
        };
      }
      return { ok: true };
    });

    const hoi = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({
      cauHoi: `Xin nghỉ phép thứ 2 ngày ${ngay}`,
    });
    expect(hoi.status).toBe(200);
    expect(hoi.body.data.banNhap.id).toBe(banNhapId);

    const xacNhan = await goi('post', `/troLyAi/banNhap/${banNhapId}/xacNhan`, token.nhanvien).send({});
    expect(xacNhan.status).toBe(201);
    const donId = xacNhan.body.data.id;
    expect(donId).toBeTruthy();

    // Đơn trong DB có phương thức tạo AI_CHAT và trạng thái CHO_DUYET
    const [[donDb]] = await pool.execute('SELECT trangThai, phuongThucTao FROM dondexuatnghiphep WHERE id = ?', [donId]);
    expect(donDb.trangThai).toBe('CHO_DUYET');
    expect(donDb.phuongThucTao).toBe('AI_CHAT');

    // Ghi nhật ký AI_TAO_DON
    const [nk] = await pool.execute(`SELECT id FROM nhatkyhethong WHERE id > ? AND nguoiDungId = 5 AND hanhDong = 'AI_TAO_DON'`, [
      anh.maxId.nhatkyhethong,
    ]);
    expect(nk.length).toBeGreaterThanOrEqual(1);

    // quanly duyệt đơn vừa tạo qua AI
    const duyet = await goi('post', `/donNghiPhep/${donId}/duyet`, token.quanly);
    expect(duyet.status).toBe(200);
    expect(duyet.body.data.trangThai).toBe('DA_DUYET');
  });

  test('[CCG-D-01] quên check-out → gửi điều chỉnh có OT → quanLy duyệt điều chỉnh & duyệt OT → HR chốt công', async () => {
    const { thangChuoi: thang, ngayThuBa: ngay } = thangQuaKhu(5);

    // NV 5 check-in buổi sáng, quên check-out (token ký trong cùng thời điểm fake)
    await luc(`${ngay}T08:00:00`, async () => {
      const tkCa = await layToken('nhanvien');
      const ci = await goi('post', '/chamCong/checkIn', tkCa);
      expect(ci.status).toBe(201);
    });

    // NV 5 gửi yêu cầu điều chỉnh công có OT (ra 19:30 -> 2.5h OT)
    const yc = await goi('post', '/dieuChinhCong', token.nhanvien).send({
      ngayCanDieuChinh: ngay,
      gioVaoDeXuat: '08:00',
      gioRaDeXuat: '19:30',
      lyDoGiaiTrinh: 'Quên check-out khi ở lại làm thêm giờ triển khai',
    });
    expect(yc.status).toBe(201);
    const ycId = yc.body.data.id;

    // quanly duyệt điều chỉnh -> bản ghi công chuyển sang CHO_DUYET_OT
    const duyetDc = await goi('post', `/dieuChinhCong/${ycId}/duyet`, token.quanly);
    expect(duyetDc.status).toBe(200);

    const [[bg]] = await pool.execute(
      'SELECT id, trangThai, soGioLamThemOT FROM banghichamcong WHERE nhanVienId = 5 AND ngayChamCong = ?',
      [ngay],
    );
    expect(bg.trangThai).toBe('CHO_DUYET_OT');
    expect(Number(bg.soGioLamThemOT)).toBeGreaterThan(0);

    // quanly duyệt OT -> HOP_LE
    const duyetOt = await goi('post', `/chamCong/${bg.id}/duyetOt`, token.quanly).send({ chapNhan: true });
    expect(duyetOt.status).toBe(200);

    const [[bgSau]] = await pool.execute('SELECT trangThai FROM banghichamcong WHERE id = ?', [bg.id]);
    expect(bgSau.trangThai).toBe('HOP_LE');

    // HR chốt công tháng đó thành công
    const chot = await goi('post', '/chamCong/chotCong', token.hr).send({ thang });
    expect(chot.status).toBe(200);
  });
});

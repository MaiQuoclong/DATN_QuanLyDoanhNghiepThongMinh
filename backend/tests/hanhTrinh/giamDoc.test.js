// Hành trình liên module — Vai trò Giám đốc & đối chiếu quyền xem liên vai trò (Loại D).
// Bao phủ: [CC-D-01], [CCG-D-04], [NS-D-04], [HD-D-02], [CC-D-03].
const { pool } = require('../../src/config/ketNoiCsdl');
const { maMoi, thuHaiTuongLai, thangQuaKhu, layToken, goi, chupTrangThai, khoiPhucTrangThai } = require('./troGiupHanhTrinh');

jest.setTimeout(60000);

const PB_PKT = 3;
const PB_PKD = 5;
const token = {};
let anh;

beforeAll(async () => {
  anh = await chupTrangThai();
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien', 'nhanvien2']) {
    token[ten] = await layToken(ten);
  }
});

afterEach(async () => {
  await khoiPhucTrangThai(anh);
});

afterAll(async () => {
  await pool.end();
});

describe('Hành trình D — Vai trò Giám đốc & Liên vai trò', () => {
  test('[CC-D-01] HR tạo phòng con + chức danh + vị trí → điều chuyển NV → giamDoc bổ nhiệm → NV không cần đăng nhập lại vẫn xem phòng & duyệt đơn cấp dưới', async () => {
    // 1. HR tạo phòng con dưới PKT + chức danh + vị trí
    const pbCon = await goi('post', '/phongBan', token.hr).send({
      maPhongBan: maMoi('PBCON'),
      tenPhongBan: 'Tổ Mobile Hành Trình',
      phongBanChaId: PB_PKT,
    });
    expect(pbCon.status).toBe(201);
    const pbConId = pbCon.body.data.id;

    const cd = await goi('post', '/chucDanh', token.hr).send({
      maChucDanh: maMoi('CDMOB'),
      tenChucDanh: 'Kỹ sư Mobile',
      capBac: 'NHAN_VIEN',
    });
    expect(cd.status).toBe(201);

    const vt = await goi('post', '/chucDanhPhongBan', token.hr).send({
      phongBanId: pbConId,
      chucDanhId: cd.body.data.id,
      dinhBien: 5,
    });
    expect(vt.status).toBe(201);
    const vtId = vt.body.data.id;

    // 2. Lấy token của nhanvien2 (NV 6) TRƯỚC khi được bổ nhiệm
    const tkTruocBoNhiem = await layToken('nhanvien2');
    expect((await goi('get', '/nhanVien', tkTruocBoNhiem)).status).toBe(403);

    // HR điều chuyển NV 6 (sẽ làm trưởng) và NV 5 (cấp dưới) vào phòng con
    expect((await goi('post', '/nhanVien/6/dieuChuyen', token.hr).send({ chucDanhPhongBanId: vtId, lyDo: 'Vào tổ Mobile' })).status).toBe(
      200,
    );
    expect((await goi('post', '/nhanVien/5/dieuChuyen', token.hr).send({ chucDanhPhongBanId: vtId, lyDo: 'Vào tổ Mobile' })).status).toBe(
      200,
    );

    // 3. giamDoc bổ nhiệm NV 6 làm trưởng phòng con (tự cấp vai trò quanLy trong DB)
    const boNhiem = await goi('post', `/phongBan/${pbConId}/boNhiem`, token.giamdoc).send({ nhanVienId: 6 });
    expect(boNhiem.status).toBe(200);

    // 4. NV 6 KHÔNG cần đăng nhập lại (dùng đúng tkTruocBoNhiem) vẫn thấy nhân viên phòng mình
    const dsNv = await goi('get', '/nhanVien', tkTruocBoNhiem);
    expect(dsNv.status).toBe(200);
    const ids = dsNv.body.data.items.map((x) => x.id);
    expect(ids).toContain(5);
    expect(ids).toContain(6);

    // 5. NV 5 gửi đơn nghỉ phép -> NV 6 duyệt được ngay bằng token cũ
    const ngayNghi = thuHaiTuongLai(21);
    const namNghi = Number(ngayNghi.slice(0, 4));
    expect([200, 201]).toContain((await goi('post', '/quyPhep/capNam', token.hr).send({ nam: namNghi })).status);
    const don = await goi('post', '/donNghiPhep', token.nhanvien).send({
      loaiNghiPhepId: 1,
      ngayBatDau: ngayNghi,
      ngayKetThuc: ngayNghi,
      lyDo: 'Xin nghỉ phép cấp dưới tổ Mobile',
    });
    expect(don.status).toBe(201);

    const duyet = await goi('post', `/donNghiPhep/${don.body.data.id}/duyet`, tkTruocBoNhiem);
    expect(duyet.status).toBe(200);
    expect(duyet.body.data.trangThai).toBe('DA_DUYET');
  });

  test('[CCG-D-04] quanLy duyệt điều chỉnh có OT → duyệt OT → HR chốt công → lập & gửi bảng lương → giamDoc duyệt lương', async () => {
    const { nam, thang: soThang, thangChuoi: thang, ngayThuBa: ngay } = thangQuaKhu(8);

    // NV 5 gửi điều chỉnh công có OT (08:00 - 19:30)
    const yc = await goi('post', '/dieuChinhCong', token.nhanvien).send({
      ngayCanDieuChinh: ngay,
      gioVaoDeXuat: '08:00',
      gioRaDeXuat: '19:30',
      lyDoGiaiTrinh: 'Bổ sung công ngày làm thêm giờ dự án',
    });
    expect(yc.status).toBe(201);

    // quanly duyệt điều chỉnh -> bản ghi công về CHO_DUYET_OT
    expect((await goi('post', `/dieuChinhCong/${yc.body.data.id}/duyet`, token.quanly)).status).toBe(200);
    const [[bg]] = await pool.execute('SELECT id, trangThai FROM banghichamcong WHERE nhanVienId = 5 AND ngayChamCong = ?', [ngay]);
    expect(bg.trangThai).toBe('CHO_DUYET_OT');

    // quanly duyệt OT
    expect((await goi('post', `/chamCong/${bg.id}/duyetOt`, token.quanly).send({ chapNhan: true })).status).toBe(200);

    // HR chốt công tháng đó
    expect((await goi('post', '/chamCong/chotCong', token.hr).send({ thang })).status).toBe(200);

    // HR lập bảng lương -> gửi duyệt -> giamDoc duyệt
    const lap = await goi('post', '/bangLuong', token.hr).send({ thang });
    expect(lap.status).toBe(201);
    const bangId = lap.body.data.id;

    expect((await goi('post', `/bangLuong/${bangId}/guiDuyet`, token.hr)).status).toBe(200);
    const duyet = await goi('post', `/bangLuong/${bangId}/duyet`, token.giamdoc);
    expect(duyet.status).toBe(200);
    expect(duyet.body.data.trangThai).toBe('DA_DUYET');

    // Kiểm tra phiếu lương NV 5 tháng đó có ghi nhận tiền OT > 0
    const phieu = await goi('get', `/phieuLuong/cuaToi?nam=${nam}`, token.nhanvien);
    expect(phieu.status).toBe(200);
    const dsPhieu = Array.isArray(phieu.body.data) ? phieu.body.data : phieu.body.data.items;
    const phieuThang = dsPhieu.find((p) => Number(p.thang) === soThang && Number(p.nam) === nam);
    expect(phieuThang).toBeTruthy();
    expect(Number(phieuThang.luongLamThemOT)).toBeGreaterThan(0);
  });

  test('[NS-D-04] đối chiếu quyền xem/xuất Nhân sự giữa giamDoc, quanLy, admin và nhanVien', async () => {
    // giamDoc xem danh sách & xuất CSV đủ cột ngân hàng, nhưng gọi thêm/sửa bị 403 SAI_VAI_TRO
    const gdDs = await goi('get', '/nhanVien', token.giamdoc);
    expect(gdDs.status).toBe(200);
    const gdCsv = await goi('get', '/nhanVien/xuatExcel', token.giamdoc);
    expect(gdCsv.status).toBe(200);
    expect(gdCsv.text).toContain('Số tài khoản');

    const gdSua = await goi('patch', '/nhanVien/5', token.giamdoc).send({ diaChi: 'Thử sửa' });
    expect(gdSua.status).toBe(403);
    expect(gdSua.body.maLoi).toBe('SAI_VAI_TRO');

    // quanLy chỉ xem phạm vi mình (không thấy NV phòng PKD = NV 9, 10) và xuất CSV không có cột ngân hàng
    const qlDs = await goi('get', '/nhanVien?kichThuoc=50', token.quanly);
    expect(qlDs.status).toBe(200);
    const qlIds = qlDs.body.data.items.map((x) => x.id);
    expect(qlIds).toContain(5);
    expect(qlIds).not.toContain(9);
    const qlCsv = await goi('get', '/nhanVien/xuatExcel', token.quanly);
    expect(qlCsv.status).toBe(200);
    expect(qlCsv.text).not.toContain('Số tài khoản');

    // admin và nhanVien gọi danh sách bị 403 SAI_VAI_TRO; xem chi tiết người khác bị 404 (chống IDOR)
    for (const tk of [token.admin, token.nhanvien]) {
      const ds = await goi('get', '/nhanVien', tk);
      expect(ds.status).toBe(403);
      expect(ds.body.maLoi).toBe('SAI_VAI_TRO');
    }
    expect((await goi('get', '/nhanVien/5', token.admin)).status).toBe(404);
    expect((await goi('get', '/nhanVien/6', token.nhanvien)).status).toBe(404);
  });

  test('[HD-D-02] đối chiếu quyền Hợp đồng: giamDoc xem toàn công ty (không sửa); quanLy/admin/nhanVien chỉ xem của mình', async () => {
    // giamDoc xem toàn công ty 200, gọi tạo/điều chỉnh 403 SAI_VAI_TRO
    const gdDs = await goi('get', '/hopDong', token.giamdoc);
    expect(gdDs.status).toBe(200);
    expect(gdDs.body.data.items.length).toBeGreaterThan(1);
    const gdTao = await goi('post', '/hopDong', token.giamdoc).send({ nhanVienId: 5 });
    expect(gdTao.status).toBe(403);
    expect(gdTao.body.maLoi).toBe('SAI_VAI_TRO');

    // quanLy, admin, nhanVien gọi danh sách toàn công ty -> 403 SAI_VAI_TRO, nhưng xem /cuaToi -> 200
    for (const ten of ['quanly', 'admin', 'nhanvien']) {
      const ds = await goi('get', '/hopDong', token[ten]);
      expect(ds.status).toBe(403);
      expect(ds.body.maLoi).toBe('SAI_VAI_TRO');

      const cuaToi = await goi('get', '/hopDong/cuaToi', token[ten]);
      expect(cuaToi.status).toBe(200);
      expect(Array.isArray(cuaToi.body.data)).toBe(true);
    }
  });

  test('[CC-D-03] quanLy, nhanVien, admin xem sơ đồ phòng ban 200; gọi API sửa/bổ nhiệm 403; quanLy lọc NV ngoài phạm vi không lộ dữ liệu', async () => {
    for (const ten of ['quanly', 'nhanvien', 'admin']) {
      expect((await goi('get', '/phongBan', token[ten])).status).toBe(200);

      const suaPb = await goi('patch', `/phongBan/${PB_PKT}`, token[ten]).send({ tenPhongBan: 'Thử sửa' });
      expect(suaPb.status).toBe(403);
      expect(suaPb.body.maLoi).toBe('SAI_VAI_TRO');

      const boNhiem = await goi('post', `/phongBan/${PB_PKT}/boNhiem`, token[ten]).send({ nhanVienId: 5 });
      expect(boNhiem.status).toBe(403);
      expect(boNhiem.body.maLoi).toBe('SAI_VAI_TRO');
    }

    // quanly lọc nhân viên phòng trong phạm vi (PKT = 3) -> có dữ liệu; phòng ngoài phạm vi (PKD = 5) -> rỗng
    const trongPv = await goi('get', `/nhanVien?phongBanId=${PB_PKT}`, token.quanly);
    expect(trongPv.status).toBe(200);
    expect(trongPv.body.data.items.length).toBeGreaterThan(0);

    const ngoaiPv = await goi('get', `/nhanVien?phongBanId=${PB_PKD}`, token.quanly);
    expect(ngoaiPv.status).toBe(200);
    expect(ngoaiPv.body.data.items.length).toBe(0);
  });
});

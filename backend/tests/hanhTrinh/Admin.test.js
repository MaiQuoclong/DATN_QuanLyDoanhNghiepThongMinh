// Hành trình liên module — Vai trò Admin (Loại D).
// Bao phủ: [TK-D-01], [TK-D-02], [XT-D-02].
const { pool } = require('../../src/config/ketNoiCsdl');
const { maMoi, dangNhap, layToken, goi, chupTrangThai, khoiPhucTrangThai } = require('./troGiupHanhTrinh');

jest.setTimeout(60000);

const token = {};
let anh;

beforeAll(async () => {
  anh = await chupTrangThai();
  for (const ten of ['admin', 'giamdoc']) {
    token[ten] = await layToken(ten);
  }
});

afterEach(async () => {
  await khoiPhucTrangThai(anh);
});

afterAll(async () => {
  await pool.end();
});

describe('Hành trình D — Vai trò Admin', () => {
  test('[TK-D-01] Admin tạo tài khoản độc lập quanLy → bàn giao MK tạm → người đó đăng nhập & đổi → Admin xem nhật ký thấy TAO_TAI_KHOAN, DANG_NHAP, DOI_MAT_KHAU', async () => {
    const ten = maMoi('htadql');
    const tao = await goi('post', '/nguoiDung', token.admin).send({
      tenDangNhap: ten,
      email: `${ten}@ht.local`,
      vaiTro: ['quanLy'],
    });
    expect(tao.status).toBe(201);
    const ndId = tao.body.data.taiKhoan.nguoiDungId ?? tao.body.data.taiKhoan.id;
    const mkTam = tao.body.data.matKhauTam;
    expect(mkTam).toBeTruthy();

    // Đăng nhập bằng mật khẩu tạm -> bị ép đổi mật khẩu
    const dn = await dangNhap(ten, mkTam);
    expect(dn.status).toBe(200);
    expect(dn.body.data.nguoiDung.batBuocDoiMatKhau).toBe(true);
    const tkTam = dn.body.data.token;

    // Đổi mật khẩu thành công
    const doi = await goi('post', '/xacThuc/doiMatKhau', tkTam).send({
      matKhauCu: mkTam,
      matKhauMoi: 'QuanLyDocLap@2027',
    });
    expect(doi.status).toBe(200);

    // Admin xem nhật ký hệ thống thấy đủ 3 hành động
    const nkTao = await goi('get', '/nhatKyHeThong?hanhDong=TAO_TAI_KHOAN&kichThuoc=20', token.admin);
    expect(nkTao.status).toBe(200);
    expect(nkTao.body.data.items.some((x) => (x.chiTiet || '').includes(ten))).toBe(true);

    const nkDn = await goi('get', `/nhatKyHeThong?hanhDong=DANG_NHAP&nguoiDungId=${ndId}&kichThuoc=20`, token.admin);
    expect(nkDn.status).toBe(200);
    expect(nkDn.body.data.items.length).toBeGreaterThanOrEqual(1);

    const nkDoi = await goi('get', `/nhatKyHeThong?hanhDong=DOI_MAT_KHAU&nguoiDungId=${ndId}&kichThuoc=20`, token.admin);
    expect(nkDoi.status).toBe(200);
    expect(nkDoi.body.data.items.length).toBeGreaterThanOrEqual(1);
  });

  test('[TK-D-02] Admin đổi vai trò nhanvien2 thêm quanLy → request kế tiếp có quyền ngay & /xacThuc/toi hiện quanLy → giamDoc xem nhật ký thấy PHAN_QUYEN', async () => {
    // Lấy token nhanvien2 (nguoiDungId = 6) trước khi đổi vai trò -> gọi API quanLy bị 403 SAI_VAI_TRO
    const tkNv2 = await layToken('nhanvien2');
    const truoc = await goi('get', '/nhanVien', tkNv2);
    expect(truoc.status).toBe(403);
    expect(truoc.body.maLoi).toBe('SAI_VAI_TRO');

    // Admin cấp thêm vai trò quanLy cho nhanvien2
    const phan = await goi('put', '/nguoiDung/6/vaiTro', token.admin).send({
      vaiTro: ['nhanVien', 'quanLy'],
    });
    expect(phan.status).toBe(200);

    // Request kế tiếp (dùng lại tkNv2, không cần đăng nhập lại) có vai trò mới ngay
    const toi = await goi('get', '/xacThuc/toi', tkNv2);
    expect(toi.status).toBe(200);
    expect(toi.body.data.vaiTro).toContain('quanLy');
    expect((await goi('get', '/nhanVien', tkNv2)).status).toBe(200);

    // giamDoc xem nhật ký hệ thống thấy bản ghi PHAN_QUYEN
    const nk = await goi('get', '/nhatKyHeThong?hanhDong=PHAN_QUYEN&kichThuoc=20', token.giamdoc);
    expect(nk.status).toBe(200);
    expect(nk.body.data.items.some((x) => (x.chiTiet || '').includes('nhanvien2'))).toBe(true);
  });

  test('[XT-D-02] nhanVien đang dùng phiên → Admin khóa → request kế 401, đăng nhập lại 403 → Admin mở khóa → đăng nhập mới 200, token cũ vẫn 401', async () => {
    const tkCu = await layToken('nhanvien');
    expect((await goi('get', '/nhanVien/toi', tkCu)).status).toBe(200);

    // Admin khóa tài khoản nhanvien (nguoiDungId = 5)
    const khoa = await goi('post', '/nguoiDung/5/khoa', token.admin).send({ lyDo: 'Tạm khóa xác minh bảo mật' });
    expect(khoa.status).toBe(200);

    // Request kế tiếp bằng token cũ bị từ chối 401
    expect((await goi('get', '/nhanVien/toi', tkCu)).status).toBe(401);

    // Đăng nhập lại khi tài khoản đang bị khóa -> 403
    const dnBiKhoa = await dangNhap('nhanvien');
    expect(dnBiKhoa.status).toBe(403);

    // Admin mở khóa tài khoản
    const mo = await goi('post', '/nguoiDung/5/moKhoa', token.admin).send({ lyDo: 'Hoàn tất xác minh, mở khóa lại' });
    expect(mo.status).toBe(200);

    // Đăng nhập mới thành công 200
    const dnMoi = await dangNhap('nhanvien');
    expect(dnMoi.status).toBe(200);
    expect((await goi('get', '/nhanVien/toi', dnMoi.body.data.token)).status).toBe(200);

    // Token cũ (phát hành trước lúc bị khóa) vẫn bị 401
    expect((await goi('get', '/nhanVien/toi', tkCu)).status).toBe(401);
  });
});

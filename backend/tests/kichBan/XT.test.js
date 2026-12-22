// Kịch bản kiểm thử module Xác thực (docs/kich-ban-kiem-thu/XT.md), loại B, C.
// Đóng vai tài khoản seed (database/seed.sql, mật khẩu MatKhau@123): admin(1), giamdoc(2), quanly(3), hr(4),
// nhanvien(5), nhanvien2(6), nhanvien5(12, KHOA + DA_NGHI_VIEC). Tài khoản tạm do test tự tạo/dọn.
// XT-C-08, XT-C-20: bộ giới hạn express-rate-limit tắt khi NODE_ENV=test -> BO (không viết test).
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const xacThucService = require('../../src/services/xacThucService');
const LoiUngDung = require('../../src/utils/LoiUngDung');
const { TIEN_TO_MAT_KHAU_TAM_TAO_MOI, TIEN_TO_MAT_KHAU_TAM_ADMIN_TAO } = require('../../src/utils/matKhauTam');
const h = require('./troGiupTaiKhoan');

const { pool, ND, MAT_KHAU, dangNhap, layToken, goi } = h;
const CAU_GIOI_HAN_IP = 'Bạn thử sai quá nhiều lần, vui lòng thử lại sau 15 phút';
const MAT_KHAU_MOI = 'MatKhauMoi2031';

jest.setTimeout(60000);

const kyTokenGia = (payload, biMat = process.env.JWT_BI_MAT, tuyChon = {}) => jwt.sign(payload, biMat, { algorithm: 'HS256', ...tuyChon });
const payloadHopLe = (nguoiDungId = ND.nhanvien) => ({ nguoiDungId, mocNhatKy: 0 });

beforeAll(async () => {
  await h.chupAnh();
});
beforeEach(async () => {
  await h.datMocNhatKy();
});
afterEach(async () => {
  await h.khoiPhuc();
});
afterAll(async () => {
  await h.khoiPhuc();
  await pool.end();
});

// ===================== B. Phạm vi dữ liệu =====================
describe('XT loại B: phạm vi dữ liệu phiên', () => {
  test.each([
    ['admin', ND.admin],
    ['giamdoc', ND.giamdoc],
    ['quanly', ND.quanly],
    ['hr', ND.hr],
    ['nhanvien', ND.nhanvien],
  ])('[XT-B-01] %s GET /xacThuc/toi chỉ trả thông tin của chính mình, không có matKhauMaHoa', async (ten, id) => {
    const tk = await layToken(ten);
    const res = await goi('get', '/xacThuc/toi', tk);
    expect(res.status).toBe(200);
    expect(res.body.data.nguoiDungId).toBe(id);
    expect(res.body.data.tenDangNhap).toBe(ten);
    expect(JSON.stringify(res.body)).not.toMatch(/matKhauMaHoa|\$2b\$/);
  });

  test('[XT-B-02] đăng nhập / đổi mật khẩu không kèm X-Tra-Token: body không có token, matKhauMaHoa; cookie httpOnly', async () => {
    const res = await goi('post', '/xacThuc/dangNhap').send({ tenDangNhap: 'nhanvien', matKhau: MAT_KHAU });
    expect(res.status).toBe(200);
    expect(res.body.data).not.toHaveProperty('token');
    expect(JSON.stringify(res.body)).not.toMatch(/matKhauMaHoa|\$2b\$/);
    const cookie = res.headers['set-cookie'].join(';');
    expect(cookie).toMatch(/smartHrmToken=/);
    expect(cookie).toMatch(/HttpOnly/);

    const tk = await layToken('nhanvien');
    const doi = await goi('post', '/xacThuc/doiMatKhau', tk).send({ matKhauCu: MAT_KHAU, matKhauMoi: MAT_KHAU_MOI });
    expect(doi.status).toBe(200);
    expect(doi.body.data).not.toHaveProperty('token');
    expect(JSON.stringify(doi.body)).not.toMatch(/matKhauMaHoa|\$2b\$/);
    expect(doi.headers['set-cookie'].join(';')).toMatch(/HttpOnly/);
  });

  test('[XT-B-03] nhanvien gửi body nguoiDungId=1 khi đổi mật khẩu: chỉ đổi của chính mình, admin không bị đổi', async () => {
    const adminTruoc = await h.layTaiKhoanCsdl(ND.admin);
    const nvTruoc = await h.layTaiKhoanCsdl(ND.nhanvien);
    const tk = await layToken('nhanvien');
    const res = await goi('post', '/xacThuc/doiMatKhau', tk).send({ nguoiDungId: 1, matKhauCu: MAT_KHAU, matKhauMoi: MAT_KHAU_MOI });
    expect(res.status).toBe(200);
    expect((await h.layTaiKhoanCsdl(ND.admin)).matKhauMaHoa).toBe(adminTruoc.matKhauMaHoa);
    expect((await h.layTaiKhoanCsdl(ND.nhanvien)).matKhauMaHoa).not.toBe(nvTruoc.matKhauMaHoa);
    expect(await h.layNhatKy('DOI_MAT_KHAU', ND.admin)).toHaveLength(0);
    expect(await h.layNhatKy('DOI_MAT_KHAU', ND.nhanvien)).toHaveLength(1);
  });

  test('[XT-B-04] nhanvien đăng xuất chỉ thu hồi token của mình; token nhanvien2 vẫn dùng được', async () => {
    const tk1 = await layToken('nhanvien');
    const tk2 = await layToken('nhanvien2');
    expect((await goi('post', '/xacThuc/dangXuat', tk1)).status).toBe(200);
    expect((await goi('get', '/xacThuc/toi', tk1)).status).toBe(401);
    expect((await goi('get', '/xacThuc/toi', tk2)).status).toBe(200);
    const nk = await h.layNhatKy('DANG_XUAT');
    expect(nk).toHaveLength(1);
    expect(nk[0].nguoiDungId).toBe(ND.nhanvien);
  });

  test('[XT-B-05] admin khóa nhanvien sau khi đăng nhập: token cũ 401 "Tài khoản đã bị khóa"', async () => {
    const tkNv = await layToken('nhanvien');
    const tkAdmin = await layToken('admin');
    expect((await goi('post', `/nguoiDung/${ND.nhanvien}/khoa`, tkAdmin).send({ lyDo: 'QA' })).status).toBe(200);
    const res = await goi('get', '/xacThuc/toi', tkNv);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/Tài khoản đã bị khóa/);
  });

  test('[XT-B-06] bị khóa rồi được mở khóa: token cấp trước khi khóa vẫn 401 (thu hồi vĩnh viễn)', async () => {
    const tkNv = await layToken('nhanvien');
    const tkAdmin = await layToken('admin');
    expect((await goi('post', `/nguoiDung/${ND.nhanvien}/khoa`, tkAdmin).send({})).status).toBe(200);
    expect((await goi('post', `/nguoiDung/${ND.nhanvien}/moKhoa`, tkAdmin).send({})).status).toBe(200);
    expect((await h.layTaiKhoanCsdl(ND.nhanvien)).trangThai).toBe('DANG_HOAT_DONG');
    const res = await goi('get', '/xacThuc/toi', tkNv);
    expect(res.status).toBe(401);
    // Đăng nhập lại cấp token mới dùng được
    expect((await goi('get', '/xacThuc/toi', await layToken('nhanvien'))).status).toBe(200);
  });

  test('[XT-B-07] hr cấp mật khẩu tạm cho quanly: token cũ của quanly 401 "Mật khẩu đã thay đổi"', async () => {
    const tkQl = await layToken('quanly');
    const tkHr = await layToken('hr');
    expect((await goi('post', `/nguoiDung/${ND.quanly}/datLaiMatKhau`, tkHr)).status).toBe(200);
    const res = await goi('get', '/xacThuc/toi', tkQl);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Mật khẩu đã thay đổi, vui lòng đăng nhập lại');
  });

  test('[XT-B-08] tài khoản tạm bị đổi/gỡ vai trò giữa phiên: quyền đổi ngay ở request kế tiếp', async () => {
    const tam = await h.taoTaiKhoanTam({ vaiTro: ['Admin'] });
    const tk = await layToken(tam.ten);
    expect((await goi('get', '/vaiTro', tk)).status).toBe(200);
    // Đổi Admin -> quanLy
    await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId = ?', [tam.id]);
    await pool.execute("INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = 'quanLy'", [tam.id]);
    const sau = await goi('get', '/vaiTro', tk);
    expect(sau.status).toBe(403);
    expect(sau.body.maLoi).toBe('SAI_VAI_TRO');
    expect((await goi('get', '/xacThuc/toi', tk)).body.data.vaiTro).toEqual(['quanLy']);
    // Gỡ hết vai trò
    await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId = ?', [tam.id]);
    expect((await goi('get', '/vaiTro', tk)).status).toBe(403);
  });
});

// ===================== C. Trạng thái & ca biên =====================
describe('XT loại C: đăng nhập', () => {
  test('[XT-C-01] sai mật khẩu: 401 câu chung, ghi DANG_NHAP_THAT_BAI kèm IP', async () => {
    const res = await dangNhap('nhanvien', 'SaiMatKhau1');
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, code: 401, message: 'Tên đăng nhập hoặc mật khẩu không đúng', data: null });
    const nk = await h.layNhatKy('DANG_NHAP_THAT_BAI', ND.nhanvien);
    expect(nk).toHaveLength(1);
    expect(nk[0].diaChiIP).toBeTruthy();
    expect(nk[0].chiTiet).not.toMatch(/SaiMatKhau1/);
  });

  test('[XT-C-02] tên không tồn tại: 401 cùng câu, không ghi chuỗi nhập vào chiTiet', async () => {
    const chuoiLa = 'MatKhauGoNhamO@99';
    const res = await dangNhap(chuoiLa, 'abc12345');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Tên đăng nhập hoặc mật khẩu không đúng');
    const nk = await h.layNhatKy('DANG_NHAP_THAT_BAI');
    expect(nk).toHaveLength(1);
    expect(nk[0].nguoiDungId).toBeNull();
    expect(nk[0].chiTiet).not.toContain(chuoiLa);
  });

  test('[XT-C-03] nhanvien5 (KHOA) đăng nhập đúng mật khẩu: 403 "đã bị khóa", ghi DANG_NHAP_BI_KHOA', async () => {
    const res = await dangNhap('nhanvien5');
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/đã bị khóa/);
    expect(res.body.data).toBeNull();
    expect(await h.layNhatKy('DANG_NHAP_BI_KHOA', ND.nhanvien5)).toHaveLength(1);
  });

  test('[XT-C-04] đăng nhập bằng email thay tên: 200', async () => {
    const res = await dangNhap('nhanvien@smarthrm.local');
    expect(res.status).toBe(200);
    expect(res.body.data.nguoiDung.nguoiDungId).toBe(ND.nhanvien);
  });

  test('[XT-C-05] matKhau > 72 byte hoặc thiếu trường: 400 qua middleware lỗi', async () => {
    const dai = await dangNhap('nhanvien', 'a1'.repeat(37));
    expect(dai.status).toBe(400);
    expect(dai.body).toMatchObject({ success: false, code: 400, data: null });
    // 25 ký tự có dấu x 3 byte = 75 byte (dưới 72 ký tự nhưng quá 72 byte)
    expect((await dangNhap('nhanvien', 'ệ'.repeat(25))).status).toBe(400);
    expect((await goi('post', '/xacThuc/dangNhap').send({ tenDangNhap: 'nhanvien' })).status).toBe(400);
    expect((await goi('post', '/xacThuc/dangNhap').send({ matKhau: MAT_KHAU })).status).toBe(400);
    expect(await h.layNhatKy('DANG_NHAP_THAT_BAI')).toHaveLength(0);
  });

  test('[XT-C-06] sai 10 lần/15 phút (BAT_KHOA_TAM_DANG_NHAP=1): lần 11 kể cả đúng mật khẩu 429, ghi DANG_NHAP_TAM_KHOA 1 lần', async () => {
    const tam = await h.taoTaiKhoanTam({ vaiTro: ['nhanVien'] });
    process.env.BAT_KHOA_TAM_DANG_NHAP = '1';
    try {
      for (let i = 0; i < 10; i += 1) expect((await dangNhap(tam.ten, 'SaiMatKhau1')).status).toBe(401);
      const lan11 = await dangNhap(tam.ten, MAT_KHAU);
      expect(lan11.status).toBe(429);
      expect(lan11.body.data).toBeNull();
      expect((await dangNhap(tam.ten, MAT_KHAU)).status).toBe(429);
      expect(await h.layNhatKy('DANG_NHAP_TAM_KHOA', tam.id)).toHaveLength(1);
      expect(await h.layNhatKy('DANG_NHAP', tam.id)).toHaveLength(0);
    } finally {
      delete process.env.BAT_KHOA_TAM_DANG_NHAP;
      await pool.execute("DELETE FROM nhatkyhethong WHERE id > ? AND hanhDong IN ('DANG_NHAP_THAT_BAI', 'DANG_NHAP_TAM_KHOA')", [
        h.layMoc(),
      ]);
    }
  });

  test('[XT-C-07] câu 429 khóa tạm theo tài khoản giống hệt câu của bộ giới hạn theo IP', async () => {
    const tam = await h.taoTaiKhoanTam({ vaiTro: ['nhanVien'] });
    process.env.BAT_KHOA_TAM_DANG_NHAP = '1';
    try {
      for (let i = 0; i < 10; i += 1) await h.chenNhatKy(tam.id, 'DANG_NHAP_THAT_BAI', 'test');
      const res = await dangNhap(tam.ten, 'SaiMatKhau1');
      expect(res.status).toBe(429);
      expect(res.body.message).toBe(CAU_GIOI_HAN_IP);
      expect(res.body.message).not.toMatch(/tài khoản|khóa/i);
      // Tên không tồn tại không bao giờ rơi vào nhánh khóa theo tài khoản; phía production bộ giới hạn IP trả đúng câu trên
      const khongTonTai = await dangNhap('khongtontai2031', 'SaiMatKhau1');
      expect(khongTonTai.status).toBe(401);
    } finally {
      delete process.env.BAT_KHOA_TAM_DANG_NHAP;
      await pool.execute("DELETE FROM nhatkyhethong WHERE id > ? AND hanhDong IN ('DANG_NHAP_THAT_BAI', 'DANG_NHAP_TAM_KHOA')", [
        h.layMoc(),
      ]);
    }
  });
});

describe('XT loại C: mật khẩu tạm', () => {
  test('[XT-C-09] mật khẩu tạm chưa đổi: đăng nhập batBuocDoiMatKhau, API khác 403 CAN_DOI_MAT_KHAU; /toi, /doiMatKhau, /dangXuat vẫn dùng', async () => {
    const tkHr = await layToken('hr');
    const cap = await goi('post', `/nguoiDung/${ND.quanly}/datLaiMatKhau`, tkHr);
    expect(cap.status).toBe(200);
    const mkTam = cap.body.data.matKhauTam;
    const dn = await dangNhap('quanly', mkTam);
    expect(dn.status).toBe(200);
    expect(dn.body.data.nguoiDung.batBuocDoiMatKhau).toBe(true);
    const tk = dn.body.data.token;
    const nv = await goi('get', '/nhanVien', tk);
    expect(nv.status).toBe(403);
    expect(nv.body.maLoi).toBe('CAN_DOI_MAT_KHAU');
    expect((await goi('get', '/xacThuc/toi', tk)).status).toBe(200);
    const doi = await goi('post', '/xacThuc/doiMatKhau', tk).set('X-Tra-Token', '1').send({ matKhauCu: mkTam, matKhauMoi: MAT_KHAU_MOI });
    expect(doi.status).toBe(200);
    expect(doi.body.data.nguoiDung.batBuocDoiMatKhau).toBe(false);
    const tkMoi = doi.body.data.token;
    expect((await goi('get', '/nhanVien', tkMoi)).status).toBe(200);
    expect((await goi('post', '/xacThuc/dangXuat', tkMoi)).status).toBe(200);
    expect(await h.layNhatKy('DANG_XUAT', ND.quanly)).toHaveLength(1);
  });

  test('[XT-C-09] /dangXuat vẫn dùng được khi đang dùng mật khẩu tạm', async () => {
    const tkHr = await layToken('hr');
    const mkTam = (await goi('post', `/nguoiDung/${ND.quanly}/datLaiMatKhau`, tkHr)).body.data.matKhauTam;
    const tk = await layToken('quanly', mkTam);
    expect((await goi('post', '/xacThuc/dangXuat', tk)).status).toBe(200);
    expect(await h.layNhatKy('DANG_XUAT', ND.quanly)).toHaveLength(1);
    expect((await goi('get', '/xacThuc/toi', tk)).status).toBe(401);
  });

  test('[XT-C-10] mật khẩu tạm cấp lại quá 24h: 401 "quá 24 giờ", ghi DANG_NHAP_MAT_KHAU_TAM_HET_HAN', async () => {
    const tk = await layToken('quanly');
    await h.chenNhatKy(ND.quanly, 'RESET_MAT_KHAU_TAM', 'Cấp bởi nguoiDungId=4', 25);
    const dn = await dangNhap('quanly');
    expect(dn.status).toBe(401);
    expect(dn.body.message).toMatch(/quá 24 giờ/);
    expect(await h.layNhatKy('DANG_NHAP_MAT_KHAU_TAM_HET_HAN', ND.quanly)).toHaveLength(1);
    // Token cấp trước đó cũng bị chặn (mốc reset mới hơn)
    expect((await goi('get', '/xacThuc/toi', tk)).status).toBe(401);
  });

  test('[XT-C-11] NV mới do hr tạo, quá 72h kể từ ngày vào làm: 401 "quá 72 giờ"', async () => {
    // Vào làm 4 ngày trước, mật khẩu tạm cấp lúc tạo hồ sơ cùng ngày -> đã quá 72h
    const tam = await h.taoTaiKhoanTam({
      vaiTro: ['nhanVien'],
      ngayVaoLam: new Date(Date.now() - 4 * 86400000).toLocaleDateString('sv-SE'),
    });
    await h.chenNhatKy(tam.id, 'RESET_MAT_KHAU_TAM', `${TIEN_TO_MAT_KHAU_TAM_TAO_MOI} ${tam.ten}`, 4 * 24);
    const dn = await dangNhap(tam.ten);
    expect(dn.status).toBe(401);
    expect(dn.body.message).toMatch(/quá 72 giờ/);
    expect(await h.layNhatKy('DANG_NHAP_MAT_KHAU_TAM_HET_HAN', tam.id)).toHaveLength(1);
  });

  test('[XT-C-11] NV mới vào làm hôm nay, mật khẩu tạm cấp 73h trước: hạn 72h tính từ ngày vào làm nên vẫn đăng nhập được', async () => {
    const tam = await h.taoTaiKhoanTam({ vaiTro: ['nhanVien'], ngayVaoLam: new Date().toLocaleDateString('sv-SE') });
    await h.chenNhatKy(tam.id, 'RESET_MAT_KHAU_TAM', `${TIEN_TO_MAT_KHAU_TAM_TAO_MOI} ${tam.ten}`, 73);
    const dn = await dangNhap(tam.ten);
    expect(dn.status).toBe(200);
    expect(dn.body.data.nguoiDung.batBuocDoiMatKhau).toBe(true);
  });

  test('[XT-C-12] NV mới ngayVaoLam = hôm nay + 120 ngày, mật khẩu tạm cấp 8 ngày trước: 401 hết hạn (tối đa 7 ngày từ lúc cấp)', async () => {
    const tam = await h.taoTaiKhoanTam({
      vaiTro: ['nhanVien'],
      ngayVaoLam: new Date(Date.now() + 120 * 86400000).toLocaleDateString('sv-SE'),
    });
    await h.chenNhatKy(tam.id, 'RESET_MAT_KHAU_TAM', `${TIEN_TO_MAT_KHAU_TAM_TAO_MOI} ${tam.ten}`, 8 * 24);
    const dn = await dangNhap(tam.ten);
    expect(dn.status).toBe(401);
    expect(dn.body.message).toMatch(/hết hạn/);
    expect(await h.layNhatKy('DANG_NHAP_MAT_KHAU_TAM_HET_HAN', tam.id)).toHaveLength(1);
    expect(await h.layNhatKy('DANG_NHAP', tam.id)).toHaveLength(0);
  });

  test('[XT-C-12] đối chứng: ngayVaoLam xa tương lai, cấp 6 ngày trước (dưới 7 ngày) vẫn đăng nhập được', async () => {
    const tam = await h.taoTaiKhoanTam({
      vaiTro: ['nhanVien'],
      ngayVaoLam: new Date(Date.now() + 120 * 86400000).toLocaleDateString('sv-SE'),
    });
    await h.chenNhatKy(tam.id, 'RESET_MAT_KHAU_TAM', `${TIEN_TO_MAT_KHAU_TAM_TAO_MOI} ${tam.ten}`, 6 * 24);
    const dn = await dangNhap(tam.ten);
    expect(dn.status).toBe(200);
    expect(dn.body.data.nguoiDung.batBuocDoiMatKhau).toBe(true);
  });

  test('[XT-C-13] tài khoản Admin tạo độc lập quá 24h: 401 hạn 24h (không áp 72h)', async () => {
    const tam = await h.taoTaiKhoanTam({ vaiTro: ['quanLy'] });
    await h.chenNhatKy(tam.id, 'RESET_MAT_KHAU_TAM', `${TIEN_TO_MAT_KHAU_TAM_ADMIN_TAO} ${tam.ten}`, 25);
    const dn = await dangNhap(tam.ten);
    expect(dn.status).toBe(401);
    expect(dn.body.message).toMatch(/quá 24 giờ/);
  });
});

describe('XT loại C: đổi mật khẩu', () => {
  test('[XT-C-14] mật khẩu cũ sai: 400, không ghi DOI_MAT_KHAU', async () => {
    const tk = await layToken('nhanvien');
    const truoc = await h.layTaiKhoanCsdl(ND.nhanvien);
    const res = await goi('post', '/xacThuc/doiMatKhau', tk).send({ matKhauCu: 'SaiCu12345', matKhauMoi: MAT_KHAU_MOI });
    expect(res.status).toBe(400);
    expect(await h.layNhatKy('DOI_MAT_KHAU', ND.nhanvien)).toHaveLength(0);
    expect((await h.layTaiKhoanCsdl(ND.nhanvien)).matKhauMaHoa).toBe(truoc.matKhauMaHoa);
  });

  test.each([
    ['7 ký tự', 'Abc1234'],
    ['chỉ chữ', 'ChiCoChuThoi'],
    ['chỉ số', '1234567890'],
  ])('[XT-C-15] mật khẩu mới %s: 400', async (_mo, matKhauMoi) => {
    const tk = await layToken('nhanvien');
    const res = await goi('post', '/xacThuc/doiMatKhau', tk).send({ matKhauCu: MAT_KHAU, matKhauMoi });
    expect(res.status).toBe(400);
    expect(await h.layNhatKy('DOI_MAT_KHAU', ND.nhanvien)).toHaveLength(0);
  });

  test('[XT-C-16] mật khẩu mới trùng hiện tại: 400', async () => {
    const tk = await layToken('nhanvien');
    const res = await goi('post', '/xacThuc/doiMatKhau', tk).send({ matKhauCu: MAT_KHAU, matKhauMoi: MAT_KHAU });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/khác mật khẩu hiện tại/);
    expect(await h.layNhatKy('DOI_MAT_KHAU', ND.nhanvien)).toHaveLength(0);
  });

  test('[XT-C-17] đổi thành công: token cũ 401, token mới 200, ghi DOI_MAT_KHAU', async () => {
    const tkCu = await layToken('nhanvien');
    const doi = await goi('post', '/xacThuc/doiMatKhau', tkCu)
      .set('X-Tra-Token', '1')
      .send({ matKhauCu: MAT_KHAU, matKhauMoi: MAT_KHAU_MOI });
    expect(doi.status).toBe(200);
    expect((await goi('get', '/xacThuc/toi', tkCu)).status).toBe(401);
    expect((await goi('get', '/xacThuc/toi', doi.body.data.token)).status).toBe(200);
    expect(await h.layNhatKy('DOI_MAT_KHAU', ND.nhanvien)).toHaveLength(1);
    expect((await dangNhap('nhanvien', MAT_KHAU_MOI)).status).toBe(200);
    expect((await dangNhap('nhanvien', MAT_KHAU)).status).toBe(401);
  });

  test('[XT-C-18] 2 phiên đổi mật khẩu đồng thời: một thành công, một 409', async () => {
    // Gọi service trực tiếp để hai yêu cầu chắc chắn cùng đọc mật khẩu cũ trước khi một bên ghi
    const kq = await Promise.allSettled([
      xacThucService.doiMatKhau(ND.nhanvien, MAT_KHAU, 'PhienMot2031', '127.0.0.1'),
      xacThucService.doiMatKhau(ND.nhanvien, MAT_KHAU, 'PhienHai2031', '127.0.0.1'),
    ]);
    const thanhCong = kq.filter((x) => x.status === 'fulfilled');
    const thatBai = kq.filter((x) => x.status === 'rejected');
    expect(thanhCong).toHaveLength(1);
    expect(thatBai).toHaveLength(1);
    expect(thatBai[0].reason).toBeInstanceOf(LoiUngDung);
    expect(thatBai[0].reason.code).toBe(409);
    expect(await h.layNhatKy('DOI_MAT_KHAU', ND.nhanvien)).toHaveLength(1);
  });

  test('[XT-C-19] admin khóa trong lúc đổi mật khẩu: 401, mật khẩu không đổi', async () => {
    const truoc = await h.layTaiKhoanCsdl(ND.nhanvien);
    // Khóa giữa lúc kiểm tra token và transaction đổi mật khẩu (giả lập bằng cập nhật trước khi gọi service)
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = ?", [ND.nhanvien]);
    await expect(xacThucService.doiMatKhau(ND.nhanvien, MAT_KHAU, MAT_KHAU_MOI, '127.0.0.1')).rejects.toMatchObject({ code: 401 });
    expect((await h.layTaiKhoanCsdl(ND.nhanvien)).matKhauMaHoa).toBe(truoc.matKhauMaHoa);
    expect(await h.layNhatKy('DOI_MAT_KHAU', ND.nhanvien)).toHaveLength(0);
    // Qua HTTP: token đã bị chặn ngay ở bước xác thực
    await pool.execute("UPDATE nguoidung SET trangThai = 'DANG_HOAT_DONG' WHERE id = ?", [ND.nhanvien]);
    const tk = await layToken('nhanvien');
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = ?", [ND.nhanvien]);
    expect((await goi('post', '/xacThuc/doiMatKhau', tk).send({ matKhauCu: MAT_KHAU, matKhauMoi: MAT_KHAU_MOI })).status).toBe(401);
    expect((await h.layTaiKhoanCsdl(ND.nhanvien)).matKhauMaHoa).toBe(truoc.matKhauMaHoa);
  });
});

describe('XT loại C: phiên, token, cookie', () => {
  test('[XT-C-21] đã đăng xuất: dùng lại token 401, ghi DANG_XUAT maPhien=<jti>, phiên khác vẫn sống', async () => {
    const tk1 = await layToken('nhanvien');
    const tk2 = await layToken('nhanvien');
    expect((await goi('post', '/xacThuc/dangXuat', tk1)).status).toBe(200);
    const res = await goi('get', '/xacThuc/toi', tk1);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Phiên đăng nhập đã đăng xuất, vui lòng đăng nhập lại');
    const nk = await h.layNhatKy('DANG_XUAT', ND.nhanvien);
    expect(nk).toHaveLength(1);
    expect(nk[0].chiTiet).toBe(`maPhien=${jwt.decode(tk1).jti}`);
    expect((await goi('get', '/xacThuc/toi', tk2)).status).toBe(200);
  });

  test('[XT-C-22] POST /dangXuat với token hỏng / đã thu hồi: 200, xóa cookie, không ghi nhật ký', async () => {
    const hong = await goi('post', '/xacThuc/dangXuat', 'abc.def.ghi');
    expect(hong.status).toBe(200);
    expect(hong.headers['set-cookie'].join(';')).toMatch(/smartHrmToken=;/);
    const tk = await layToken('nhanvien');
    expect((await goi('post', '/xacThuc/dangXuat', tk)).status).toBe(200);
    const moc = (await pool.query('SELECT MAX(id) AS m FROM nhatkyhethong'))[0][0].m;
    const lan2 = await goi('post', '/xacThuc/dangXuat', tk);
    expect(lan2.status).toBe(200);
    expect(lan2.headers['set-cookie'].join(';')).toMatch(/smartHrmToken=;/);
    expect((await pool.query('SELECT COUNT(*) AS n FROM nhatkyhethong WHERE id > ?', [moc]))[0][0].n).toBe(0);
    expect((await goi('post', '/xacThuc/dangXuat')).status).toBe(200);
  });

  test('[XT-C-23] token hết hạn: 401 "Phiên đăng nhập đã hết hạn"', async () => {
    const tk = kyTokenGia({ ...payloadHopLe(), exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_BI_MAT, {
      jwtid: crypto.randomUUID(),
    });
    const res = await goi('get', '/xacThuc/toi', tk);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/Phiên đăng nhập đã hết hạn/);
  });

  test.each([
    ['ký sai bí mật', () => kyTokenGia(payloadHopLe(), 'bi-mat-sai-dai-hon-32-ky-tu-0123456789', { jwtid: crypto.randomUUID() })],
    ['alg none', () => jwt.sign({ ...payloadHopLe(), jti: crypto.randomUUID() }, null, { algorithm: 'none' })],
    ['HS512', () => jwt.sign(payloadHopLe(), process.env.JWT_BI_MAT, { algorithm: 'HS512', jwtid: crypto.randomUUID() })],
  ])('[XT-C-24] token %s: 401 "Token không hợp lệ"', async (_mo, taoToken) => {
    const res = await goi('get', '/xacThuc/toi', taoToken());
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Token không hợp lệ');
  });

  test.each([
    ['thiếu jti', () => kyTokenGia(payloadHopLe())],
    ['thiếu mocNhatKy', () => kyTokenGia({ nguoiDungId: ND.nhanvien }, process.env.JWT_BI_MAT, { jwtid: crypto.randomUUID() })],
    [
      'nguoiDungId không phải số',
      () => kyTokenGia({ nguoiDungId: '5', mocNhatKy: 0 }, process.env.JWT_BI_MAT, { jwtid: crypto.randomUUID() }),
    ],
    ['jti sai định dạng', () => kyTokenGia(payloadHopLe(), process.env.JWT_BI_MAT, { jwtid: 'khong-phai-uuid' })],
  ])('[XT-C-25] chữ ký đúng nhưng %s: 401', async (_mo, taoToken) => {
    const res = await goi('get', '/xacThuc/toi', taoToken());
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Token không hợp lệ');
  });

  test('[XT-C-25] đối chứng: token tự ký đủ trường hợp lệ được chấp nhận (nên các ca trên bị chặn đúng lý do)', async () => {
    const tk = kyTokenGia({ nguoiDungId: ND.nhanvien, mocNhatKy: h.layMoc() }, process.env.JWT_BI_MAT, {
      jwtid: crypto.randomUUID(),
      expiresIn: '1h',
    });
    expect((await goi('get', '/xacThuc/toi', tk)).status).toBe(200);
  });

  test('[XT-C-26] không token / cookie sai định dạng: 401 "Bạn chưa đăng nhập"', async () => {
    const khong = await goi('get', '/xacThuc/toi');
    expect(khong.status).toBe(401);
    expect(khong.body.message).toBe('Bạn chưa đăng nhập');
    const cookieSai = await goi('get', '/xacThuc/toi').set('Cookie', 'smartHrmToken=<script>;');
    expect(cookieSai.status).toBe(401);
    expect(cookieSai.body.message).toBe('Bạn chưa đăng nhập');
    const bearerRong = await goi('get', '/xacThuc/toi').set('Authorization', 'Bearer ');
    expect(bearerRong.status).toBe(401);
  });

  test('[XT-C-26] đối chứng: cookie hợp lệ được chấp nhận', async () => {
    const tk = await layToken('nhanvien');
    expect((await goi('get', '/xacThuc/toi').set('Cookie', `smartHrmToken=${tk}`)).status).toBe(200);
  });

  test('[XT-C-27] Origin lạ: POST /xacThuc/dangXuat, POST /nguoiDung/5/khoa bị 403, DB không đổi', async () => {
    const tkNv = await layToken('nhanvien');
    const tkAdmin = await layToken('admin');
    const dx = await goi('post', '/xacThuc/dangXuat', tkNv).set('Origin', 'http://evil.local');
    expect(dx.status).toBe(403);
    expect(dx.body.message).toBe('Nguồn gửi yêu cầu không được phép');
    expect((await goi('get', '/xacThuc/toi', tkNv)).status).toBe(200);
    const khoa = await goi('post', `/nguoiDung/${ND.nhanvien}/khoa`, tkAdmin).set('Origin', 'http://evil.local').send({});
    expect(khoa.status).toBe(403);
    expect(khoa.body.message).toBe('Nguồn gửi yêu cầu không được phép');
    expect((await h.layTaiKhoanCsdl(ND.nhanvien)).trangThai).toBe('DANG_HOAT_DONG');
    expect(await h.layNhatKy('KHOA_TAI_KHOAN')).toHaveLength(0);
    expect(await h.layNhatKy('DANG_XUAT')).toHaveLength(0);
  });

  test('[XT-C-28] Set-Cookie khi đăng nhập: HttpOnly; SameSite=Strict; Path=/api; Max-Age = hạn token; no-store', async () => {
    const res = await dangNhap('nhanvien');
    expect(res.status).toBe(200);
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('smartHrmToken='));
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api/);
    // NODE_ENV=test nên không Secure (Secure chỉ bật khi production)
    expect(cookie).not.toMatch(/Secure/);
    const maxAge = Number(/Max-Age=(\d+)/.exec(cookie)[1]);
    const { exp, iat } = jwt.decode(res.body.data.token);
    expect(Math.abs(maxAge - (exp - iat))).toBeLessThanOrEqual(5);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  test('[XT-C-29] tài khoản không vai trò: 403 "chưa được gán vai trò", không cấp token', async () => {
    const tam = await h.taoTaiKhoanTam({ vaiTro: [] });
    const res = await dangNhap(tam.ten);
    expect(res.status).toBe(403);
    expect(res.body.message).toBe('Tài khoản chưa được gán vai trò');
    expect(res.body.data).toBeNull();
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await h.layNhatKy('DANG_NHAP_KHONG_VAI_TRO', tam.id)).toHaveLength(1);
    expect(await h.layNhatKy('DANG_NHAP', tam.id)).toHaveLength(0);
  });

  test('[XT-C-30] GET /sucKhoe ẩn danh: 200, không lộ cấu hình hay chi tiết CSDL', async () => {
    const res = await goi('get', '/sucKhoe');
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.mayChu).toBe('HOAT_DONG');
    expect(['KET_NOI', 'MAT_KET_NOI']).toContain(data.csdl);
    expect(data.ai).not.toBe('SAI_KHOA_NOI_BO');
    const chuoi = JSON.stringify(res.body);
    for (const bienMoiTruong of ['DB_MAT_KHAU', 'DB_HOST', 'JWT_BI_MAT', 'AI_SERVICE_KEY', 'CSDL_MAT_KHAU']) {
      if (process.env[bienMoiTruong]) expect(chuoi).not.toContain(process.env[bienMoiTruong]);
    }
    expect(chuoi).not.toMatch(/quanlydoanhnghiepthongminh|localhost:\d+|password|mysql/i);
  });
});

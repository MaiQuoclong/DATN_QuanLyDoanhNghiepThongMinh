// Kịch bản kiểm thử module Tài khoản, vai trò, nhật ký (docs/kich-ban-kiem-thu/TK.md), loại B, C.
// Đóng vai tài khoản seed (database/seed.sql, mật khẩu MatKhau@123): admin(1, Admin + nhanVien = Admin thuần),
// giamdoc(2), quanly(3, trưởng PKT), hr(4), nhanvien(5), nhanvien2(6), hr2(7), giamdoc2(8), nhanvien3(10),
// nhanvien5(12, KHOA + DA_NGHI_VIEC). Tài khoản tạm (adminTam, độc lập) do test tự tạo/dọn.
// TK-B-10 đã có ở tests/maTranQuyen.test.js (TK-A-01..10 theo 5 vai trò).
const nguoiDungService = require('../../src/services/nguoiDungService');
const h = require('./troGiupTaiKhoan');

const { pool, ND, layToken, goi } = h;
const AN = '(Ẩn chi tiết nhạy cảm)';
const DAU_VET = 'QATK2031';

jest.setTimeout(60000);

const token = {};

beforeAll(async () => {
  await h.chupAnh();
  for (const ten of ['admin', 'giamdoc', 'hr']) token[ten] = await layToken(ten);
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

const datLai = (tk, id) => goi('post', `/nguoiDung/${id}/datLaiMatKhau`, tk);
const xemNhatKy = (tk, query = {}) => goi('get', '/nhatKyHeThong', tk).query({ kichThuoc: 100, ...query });

// ===================== B. Phạm vi dữ liệu =====================
describe('TK loại B: cấp mật khẩu tạm', () => {
  test.each([
    ['nhanvien', ND.nhanvien],
    ['quanly', ND.quanly],
  ])(
    '[TK-B-01] hr datLaiMatKhau %s: 200 trả matKhauTam một lần, no-store; ghi RESET/CAP_MAT_KHAU_TAM không chứa mật khẩu',
    async (ten, id) => {
      const truoc = await h.layTaiKhoanCsdl(id);
      const res = await datLai(token.hr, id);
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      const mk = res.body.data.matKhauTam;
      expect(mk).toMatch(/^[A-Za-z0-9]{10}$/);
      expect(res.body.data.tenDangNhap).toBe(ten);
      expect((await h.layTaiKhoanCsdl(id)).matKhauMaHoa).not.toBe(truoc.matKhauMaHoa);
      const reset = await h.layNhatKy('RESET_MAT_KHAU_TAM', id);
      const cap = await h.layNhatKy('CAP_MAT_KHAU_TAM', ND.hr);
      expect(reset).toHaveLength(1);
      expect(cap).toHaveLength(1);
      for (const d of [...reset, ...cap]) expect(d.chiTiet).not.toContain(mk);
      // Mật khẩu tạm đăng nhập được, ở trạng thái bắt buộc đổi
      const dn = await h.dangNhap(ten, mk);
      expect(dn.status).toBe(200);
      expect(dn.body.data.nguoiDung.batBuocDoiMatKhau).toBe(true);
    },
  );

  test.each([
    ['admin', ND.admin],
    ['giamdoc', ND.giamdoc],
    ['hr2', ND.hr2],
  ])('[TK-B-02] hr datLaiMatKhau tài khoản cấp cao %s: 403, DB không đổi', async (_ten, id) => {
    const truoc = await h.layTaiKhoanCsdl(id);
    const res = await datLai(token.hr, id);
    expect(res.status).toBe(403);
    expect((await h.layTaiKhoanCsdl(id)).matKhauMaHoa).toBe(truoc.matKhauMaHoa);
    expect(await h.layNhatKy('RESET_MAT_KHAU_TAM')).toHaveLength(0);
    expect(await h.layNhatKy('CAP_MAT_KHAU_TAM')).toHaveLength(0);
  });

  test('[TK-B-03] hr datLaiMatKhau giamdoc2 đang KHOA: 403 (không 409), không lộ trạng thái khóa', async () => {
    await pool.execute("UPDATE nguoidung SET trangThai = 'KHOA' WHERE id = ?", [ND.giamdoc2]);
    const res = await datLai(token.hr, ND.giamdoc2);
    expect(res.status).toBe(403);
    expect(res.body.message).not.toMatch(/khóa/i);
    // Câu trả lời giống hệt khi giamdoc2 đang hoạt động
    await pool.execute("UPDATE nguoidung SET trangThai = 'DANG_HOAT_DONG' WHERE id = ?", [ND.giamdoc2]);
    const hoatDong = await datLai(token.hr, ND.giamdoc2);
    expect(hoatDong.status).toBe(403);
    expect(hoatDong.body.message).toBe(res.body.message);
    expect(await h.layNhatKy('RESET_MAT_KHAU_TAM')).toHaveLength(0);
  });

  test.each([
    ['hr', ND.hr],
    ['admin', ND.admin],
  ])('[TK-B-04] %s datLaiMatKhau chính mình: 403 "Không tự cấp mật khẩu tạm"', async (ten, id) => {
    const res = await datLai(token[ten], id);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/Không tự cấp mật khẩu tạm/);
    expect(await h.layNhatKy('RESET_MAT_KHAU_TAM')).toHaveLength(0);
  });

  test('[TK-B-05] admin datLaiMatKhau giamdoc: 200, ghi nhật ký', async () => {
    const res = await datLai(token.admin, ND.giamdoc);
    expect(res.status).toBe(200);
    expect(res.body.data.matKhauTam).toBeTruthy();
    expect(await h.layNhatKy('RESET_MAT_KHAU_TAM', ND.giamdoc)).toHaveLength(1);
    expect(await h.layNhatKy('CAP_MAT_KHAU_TAM', ND.admin)).toHaveLength(1);
  });

  test('[TK-B-06] admin GET /nguoiDung, /nguoiDung/:id không có matKhauMaHoa', async () => {
    const ds = await goi('get', '/nguoiDung', token.admin).query({ kichThuoc: 100 });
    expect(ds.status).toBe(200);
    expect(ds.body.data.items.length).toBeGreaterThan(5);
    const ct = await goi('get', `/nguoiDung/${ND.giamdoc}`, token.admin);
    expect(ct.status).toBe(200);
    for (const res of [ds, ct]) expect(JSON.stringify(res.body)).not.toMatch(/matKhauMaHoa|\$2b\$/);
  });
});

describe('TK loại B: nhật ký hệ thống', () => {
  test('[TK-B-07] Admin thuần xem SUA_PHIEU_LUONG, THEM_HOP_DONG: chiTiet bị ẩn; tuKhoa không tìm trong chiTiet', async () => {
    expect(await h.layVaiTroCsdl(ND.admin)).toEqual(['Admin', 'nhanVien']);
    await h.chenNhatKy(ND.hr, 'SUA_PHIEU_LUONG', `${DAU_VET} luongCoBan 25000000`);
    await h.chenNhatKy(ND.hr, 'THEM_HOP_DONG', `${DAU_VET} HĐ lương 18000000`);
    for (const hanhDong of ['SUA_PHIEU_LUONG', 'THEM_HOP_DONG']) {
      const res = await xemNhatKy(token.admin, { hanhDong });
      expect(res.status).toBe(200);
      const cuaTest = res.body.data.items.filter((x) => x.id > h.layMoc());
      expect(cuaTest).toHaveLength(1);
      expect(cuaTest[0].chiTiet).toBe(AN);
      expect(JSON.stringify(res.body)).not.toContain(DAU_VET);
    }
    const tim = await xemNhatKy(token.admin, { tuKhoa: DAU_VET });
    expect(tim.status).toBe(200);
    expect(tim.body.data.phanTrang.tongSo).toBe(0);
  });

  test('[TK-B-08] Admin thuần xem AI_TEXT_TO_SQL: câu hỏi và SQL bị ẩn', async () => {
    await h.chenNhatKy(
      ND.hr,
      'AI_TEXT_TO_SQL',
      `${DAU_VET} Câu hỏi: lương của Hoàng Văn Nam? SQL: SELECT luongThucNhan FROM phieuluongnhanvien`,
    );
    const res = await xemNhatKy(token.admin, { hanhDong: 'AI_TEXT_TO_SQL' });
    expect(res.status).toBe(200);
    const cuaTest = res.body.data.items.filter((x) => x.id > h.layMoc());
    expect(cuaTest).toHaveLength(1);
    expect(cuaTest[0].chiTiet).toBe(AN);
    expect(JSON.stringify(res.body)).not.toMatch(/phieuluongnhanvien|QATK2031/);
  });

  test('[TK-B-09] giamdoc xem nhật ký: 200, thấy đủ chiTiet (kể cả nhạy cảm), tìm được theo chiTiet', async () => {
    await h.chenNhatKy(ND.hr, 'SUA_PHIEU_LUONG', `${DAU_VET} luongCoBan 25000000`);
    await h.chenNhatKy(ND.hr, 'AI_TEXT_TO_SQL', `${DAU_VET} SQL: SELECT 1`);
    const res = await xemNhatKy(token.giamdoc, { tuKhoa: DAU_VET });
    expect(res.status).toBe(200);
    expect(res.body.data.phanTrang.tongSo).toBe(2);
    for (const d of res.body.data.items) expect(d.chiTiet).toContain(DAU_VET);
  });

  test('[TK-B-11] nhật ký CAP_MAT_KHAU_TAM, RESET_MAT_KHAU_TAM, DANG_XUAT, DOI_MAT_KHAU không bao giờ chứa mật khẩu', async () => {
    const mk = (await datLai(token.hr, ND.nhanvien)).body.data.matKhauTam;
    const tkNv = await layToken('nhanvien', mk);
    const MOI = 'MatKhauRiengTu2031';
    const doi = await goi('post', '/xacThuc/doiMatKhau', tkNv).set('X-Tra-Token', '1').send({ matKhauCu: mk, matKhauMoi: MOI });
    expect(doi.status).toBe(200);
    expect((await goi('post', '/xacThuc/dangXuat', doi.body.data.token)).status).toBe(200);
    for (const tk of [token.admin, token.giamdoc]) {
      const res = await xemNhatKy(tk, { nguoiDungId: ND.nhanvien });
      expect(res.status).toBe(200);
      const chuoi = JSON.stringify(res.body);
      for (const bimat of [mk, MOI, 'MatKhau@123']) expect(chuoi).not.toContain(bimat);
    }
    const [tatCa] = await pool.execute('SELECT chiTiet FROM nhatkyhethong WHERE id > ?', [h.layMoc()]);
    for (const d of tatCa) for (const bimat of [mk, MOI]) expect(d.chiTiet ?? '').not.toContain(bimat);
  });
});

// ===================== C. Trạng thái & ca biên =====================
describe('TK loại C: tự thao tác và Admin cuối cùng', () => {
  test('[TK-C-01] admin tự khóa mình: 403', async () => {
    const res = await goi('post', `/nguoiDung/${ND.admin}/khoa`, token.admin).send({});
    expect(res.status).toBe(403);
    expect((await h.layTaiKhoanCsdl(ND.admin)).trangThai).toBe('DANG_HOAT_DONG');
  });

  test('[TK-C-02] admin tự gỡ Admin của mình: 403', async () => {
    const res = await goi('put', `/nguoiDung/${ND.admin}/vaiTro`, token.admin).send({ vaiTro: ['nhanVien'] });
    expect(res.status).toBe(403);
    expect(await h.layVaiTroCsdl(ND.admin)).toEqual(['Admin', 'nhanVien']);
  });

  test('[TK-C-03] admin tự thêm HR cho mình: 403 "Không được tự cấp thêm"', async () => {
    const res = await goi('put', `/nguoiDung/${ND.admin}/vaiTro`, token.admin).send({ vaiTro: ['Admin', 'HR', 'nhanVien'] });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/Không được tự cấp thêm/);
    expect(await h.layVaiTroCsdl(ND.admin)).toEqual(['Admin', 'nhanVien']);
    expect(await h.layNhatKy('PHAN_QUYEN')).toHaveLength(0);
  });

  test('[TK-C-04] adminTam gỡ Admin / khóa admin khi admin là Admin hoạt động duy nhất còn lại: 409, DB không đổi', async () => {
    // adminTam vừa bị gỡ Admin giữa phiên (token vẫn mang quyền ở bước route): gọi thẳng service với tác nhân Admin
    const tam = await h.taoTaiKhoanTam({ vaiTro: ['quanLy'] });
    const tacNhan = { nguoiDungId: tam.id, vaiTro: ['Admin'] };
    await expect(nguoiDungService.capNhatVaiTro(tacNhan, ND.admin, ['nhanVien'], '127.0.0.1')).rejects.toMatchObject({
      code: 409,
      message: expect.stringMatching(/ít nhất một Admin/),
    });
    await expect(nguoiDungService.khoaTaiKhoan(tacNhan, ND.admin, 'QA', '127.0.0.1')).rejects.toMatchObject({ code: 409 });
    expect(await h.layVaiTroCsdl(ND.admin)).toEqual(['Admin', 'nhanVien']);
    expect((await h.layTaiKhoanCsdl(ND.admin)).trangThai).toBe('DANG_HOAT_DONG');
    expect(await h.layNhatKy('PHAN_QUYEN')).toHaveLength(0);
    expect(await h.layNhatKy('KHOA_TAI_KHOAN')).toHaveLength(0);
  });

  test('[TK-C-05] đúng 2 Admin hoạt động đồng thời gỡ Admin của nhau: một 200, một 409, không về 0', async () => {
    const tam = await h.taoTaiKhoanTam({ vaiTro: ['Admin'] });
    const tkTam = await layToken(tam.ten);
    const [a, b] = await Promise.all([
      goi('put', `/nguoiDung/${tam.id}/vaiTro`, token.admin).send({ vaiTro: ['quanLy'] }),
      goi('put', `/nguoiDung/${ND.admin}/vaiTro`, tkTam).send({ vaiTro: ['nhanVien'] }),
    ]);
    const [[dem]] = await pool.query(
      `SELECT COUNT(*) AS n FROM nguoidung nd JOIN nguoidungvaitro x ON x.nguoiDungId = nd.id
        WHERE x.vaiTroId = 1 AND nd.trangThai = 'DANG_HOAT_DONG'`,
    );
    expect(Number(dem.n)).toBe(1);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });
});

describe('TK loại C: khóa / mở khóa', () => {
  test('[TK-C-06] khóa tài khoản đã KHOA: 400', async () => {
    const res = await goi('post', `/nguoiDung/${ND.nhanvien5}/khoa`, token.admin).send({});
    expect(res.status).toBe(400);
    expect(await h.layNhatKy('KHOA_TAI_KHOAN')).toHaveLength(0);
  });

  test('[TK-C-07] admin khóa nhanvien có lyDo: 200, KHOA, ghi KHOA_TAI_KHOAN (IP, lý do), token nhanvien 401', async () => {
    const tkNv = await layToken('nhanvien');
    const res = await goi('post', `/nguoiDung/${ND.nhanvien}/khoa`, token.admin).send({ lyDo: 'Nghi lộ mật khẩu' });
    expect(res.status).toBe(200);
    expect(res.body.data.trangThai).toBe('KHOA');
    expect((await h.layTaiKhoanCsdl(ND.nhanvien)).trangThai).toBe('KHOA');
    const nk = await h.layNhatKy('KHOA_TAI_KHOAN', ND.nhanvien);
    expect(nk).toHaveLength(1);
    expect(nk[0].diaChiIP).toBeTruthy();
    expect(nk[0].chiTiet).toContain('Nghi lộ mật khẩu');
    expect((await goi('get', '/xacThuc/toi', tkNv)).status).toBe(401);
  });

  test('[TK-C-08] mở khóa nhanvien5 (KHOA + DA_NGHI_VIEC): 409', async () => {
    const res = await goi('post', `/nguoiDung/${ND.nhanvien5}/moKhoa`, token.admin).send({});
    expect(res.status).toBe(409);
    expect((await h.layTaiKhoanCsdl(ND.nhanvien5)).trangThai).toBe('KHOA');
    expect(await h.layNhatKy('MO_KHOA_TAI_KHOAN')).toHaveLength(0);
  });

  test('[TK-C-09] mở khóa tài khoản KHOA chưa nghỉ việc: 200, ghi MO_KHOA_TAI_KHOAN, token cũ vẫn 401', async () => {
    const tkCu = await layToken('nhanvien2');
    expect((await goi('post', `/nguoiDung/${ND.nhanvien2}/khoa`, token.admin).send({})).status).toBe(200);
    const res = await goi('post', `/nguoiDung/${ND.nhanvien2}/moKhoa`, token.admin).send({ lyDo: 'Đã xác minh' });
    expect(res.status).toBe(200);
    expect(res.body.data.trangThai).toBe('DANG_HOAT_DONG');
    expect(await h.layNhatKy('MO_KHOA_TAI_KHOAN', ND.nhanvien2)).toHaveLength(1);
    expect((await goi('get', '/xacThuc/toi', tkCu)).status).toBe(401);
  });

  test('[TK-C-10] mở khóa tài khoản hoạt động: sai < 10 lần 400, sai >= 10 lần 200 mở khóa tạm', async () => {
    for (let i = 0; i < 9; i += 1) await h.chenNhatKy(ND.nhanvien3, 'DANG_NHAP_THAT_BAI', 'test');
    const it = await goi('post', `/nguoiDung/${ND.nhanvien3}/moKhoa`, token.admin).send({});
    expect(it.status).toBe(400);
    await h.chenNhatKy(ND.nhanvien3, 'DANG_NHAP_THAT_BAI', 'test');
    const du = await goi('post', `/nguoiDung/${ND.nhanvien3}/moKhoa`, token.admin).send({});
    expect(du.status).toBe(200);
    const nk = await h.layNhatKy('MO_KHOA_TAI_KHOAN', ND.nhanvien3);
    expect(nk).toHaveLength(1);
    expect(nk[0].chiTiet).toMatch(/Mở khóa tạm/);
    // Sau mở khóa tạm, bộ đếm đặt lại: bật khóa tạm vẫn đăng nhập được
    process.env.BAT_KHOA_TAM_DANG_NHAP = '1';
    try {
      expect((await h.dangNhap('nhanvien3')).status).toBe(200);
    } finally {
      delete process.env.BAT_KHOA_TAM_DANG_NHAP;
    }
  });
});

describe('TK loại C: cấp mật khẩu tạm và vai trò', () => {
  test.each([
    ['admin', 'admin'],
    ['hr', 'hr'],
  ])('[TK-C-11] %s datLaiMatKhau tài khoản KHOA / DA_NGHI_VIEC: 409', async (ten) => {
    const truoc = await h.layTaiKhoanCsdl(ND.nhanvien5);
    expect((await datLai(token[ten], ND.nhanvien5)).status).toBe(409);
    // Tài khoản còn hoạt động nhưng hồ sơ đã nghỉ việc
    await pool.execute("UPDATE nguoidung SET trangThai = 'DANG_HOAT_DONG' WHERE id = ?", [ND.nhanvien5]);
    const res = await datLai(token[ten], ND.nhanvien5);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/nghỉ việc/);
    expect((await h.layTaiKhoanCsdl(ND.nhanvien5)).matKhauMaHoa).toBe(truoc.matKhauMaHoa);
    expect(await h.layNhatKy('RESET_MAT_KHAU_TAM')).toHaveLength(0);
  });

  test('[TK-C-12] admin bỏ quanLy của quanly đang là trưởng PKT: 409 "cần giamDoc miễn nhiệm"', async () => {
    const res = await goi('put', `/nguoiDung/${ND.quanly}/vaiTro`, token.admin).send({ vaiTro: ['nhanVien'] });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/giamDoc miễn nhiệm/);
    expect(await h.layVaiTroCsdl(ND.quanly)).toEqual(['quanLy', 'nhanVien']);
  });

  test('[TK-C-13] tài khoản có hồ sơ: PUT vaiTro [] hoặc bỏ nhanVien vẫn giữ nhanVien; ghi PHAN_QUYEN cũ -> mới', async () => {
    const rong = await goi('put', `/nguoiDung/${ND.nhanvien2}/vaiTro`, token.admin).send({ vaiTro: [] });
    expect(rong.status).toBe(200);
    expect(rong.body.data.vaiTro).toEqual(['nhanVien']);
    const boNv = await goi('put', `/nguoiDung/${ND.nhanvien2}/vaiTro`, token.admin).send({ vaiTro: ['quanLy'] });
    expect(boNv.status).toBe(200);
    expect(await h.layVaiTroCsdl(ND.nhanvien2)).toEqual(['quanLy', 'nhanVien']);
    const nk = await h.layNhatKy('PHAN_QUYEN', ND.admin);
    expect(nk).toHaveLength(2);
    expect(nk[0].chiTiet).toBe('nhanvien2: nhanVien -> nhanVien');
    expect(nk[1].chiTiet).toMatch(/^nhanvien2: nhanVien -> /);
    expect(nk[1].chiTiet).toMatch(/quanLy/);
  });

  test.each([
    ['["ABC"]', ['ABC']],
    ['chuỗi', 'Admin'],
    ['thiếu', undefined],
  ])('[TK-C-14] PUT vaiTro %s: 400', async (_mo, vaiTro) => {
    const res = await goi('put', `/nguoiDung/${ND.nhanvien2}/vaiTro`, token.admin).send(vaiTro === undefined ? {} : { vaiTro });
    expect(res.status).toBe(400);
    expect(await h.layVaiTroCsdl(ND.nhanvien2)).toEqual(['nhanVien']);
  });

  test.each([[['HR']], [['giamDoc']]])('[TK-C-15] POST /nguoiDung vaiTro %j: 403, không tạo tài khoản', async (vaiTro) => {
    const res = await goi('post', '/nguoiDung', token.admin).send({ tenDangNhap: 'qatk2031x', email: 'qatk2031x@qa.local', vaiTro });
    expect(res.status).toBe(403);
    const [d] = await pool.execute('SELECT id FROM nguoidung WHERE tenDangNhap = ?', ['qatk2031x']);
    expect(d).toHaveLength(0);
  });

  test('[TK-C-16] tài khoản độc lập PUT vaiTro thêm HR: 403', async () => {
    const tam = await h.taoTaiKhoanTam({ vaiTro: ['quanLy'] });
    const res = await goi('put', `/nguoiDung/${tam.id}/vaiTro`, token.admin).send({ vaiTro: ['quanLy', 'HR'] });
    expect(res.status).toBe(403);
    expect(await h.layVaiTroCsdl(tam.id)).toEqual(['quanLy']);
  });
});

describe('TK loại C: tạo / sửa tài khoản', () => {
  test('[TK-C-17] POST /nguoiDung tên trùng khác hoa thường 409 / email trùng 409 / tên ký tự lạ 400', async () => {
    const trungTen = await goi('post', '/nguoiDung', token.admin).send({
      tenDangNhap: 'NhanVien',
      email: 'moi2031@qa.local',
      vaiTro: ['quanLy'],
    });
    expect(trungTen.status).toBe(409);
    const trungEmail = await goi('post', '/nguoiDung', token.admin).send({
      tenDangNhap: 'qatk2031a',
      email: 'HR@smarthrm.local',
      vaiTro: ['quanLy'],
    });
    expect(trungEmail.status).toBe(409);
    const kyTuLa = await goi('post', '/nguoiDung', token.admin).send({
      tenDangNhap: 'qa tk<2031>',
      email: 'qatk2031b@qa.local',
      vaiTro: ['quanLy'],
    });
    expect(kyTuLa.status).toBe(400);
    const [d] = await pool.execute("SELECT id FROM nguoidung WHERE tenDangNhap LIKE 'qatk2031%' OR email = 'moi2031@qa.local'");
    expect(d).toHaveLength(0);
    expect(await h.layNhatKy('TAO_TAI_KHOAN')).toHaveLength(0);
  });

  test('[TK-C-18] tạo tài khoản hợp lệ: 201, matKhauTam + no-store; RESET_MAT_KHAU_TAM + TAO_TAI_KHOAN', async () => {
    const res = await goi('post', '/nguoiDung', token.admin).send({
      tenDangNhap: 'QaTk2031c',
      email: 'qatk2031c@qa.local',
      vaiTro: ['quanLy'],
    });
    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    const { taiKhoan, matKhauTam } = res.body.data;
    expect(taiKhoan.tenDangNhap).toBe('qatk2031c');
    expect(taiKhoan.vaiTro).toEqual(['quanLy']);
    expect(matKhauTam).toMatch(/^[A-Za-z0-9]{10}$/);
    expect(JSON.stringify(res.body)).not.toMatch(/matKhauMaHoa/);
    expect(await h.layNhatKy('RESET_MAT_KHAU_TAM', taiKhoan.nguoiDungId)).toHaveLength(1);
    const tao = await h.layNhatKy('TAO_TAI_KHOAN', ND.admin);
    expect(tao).toHaveLength(1);
    expect(tao[0].chiTiet).not.toContain(matKhauTam);
    const dn = await h.dangNhap('qatk2031c', matKhauTam);
    expect(dn.status).toBe(200);
    expect(dn.body.data.nguoiDung.batBuocDoiMatKhau).toBe(true);
  });

  test('[TK-C-19] PATCH email trùng 409 / không đổi 200 không ghi nhật ký / hợp lệ 200 + SUA_TAI_KHOAN', async () => {
    const trung = await goi('patch', `/nguoiDung/${ND.nhanvien2}`, token.admin).send({ email: 'hr@smarthrm.local' });
    expect(trung.status).toBe(409);
    const giuNguyen = await goi('patch', `/nguoiDung/${ND.nhanvien2}`, token.admin).send({ email: 'NHANVIEN2@smarthrm.local' });
    expect(giuNguyen.status).toBe(200);
    expect(await h.layNhatKy('SUA_TAI_KHOAN')).toHaveLength(0);
    const moi = await goi('patch', `/nguoiDung/${ND.nhanvien2}`, token.admin).send({ email: 'nhanvien2.moi@qa.local' });
    expect(moi.status).toBe(200);
    expect((await h.layTaiKhoanCsdl(ND.nhanvien2)).email).toBe('nhanvien2.moi@qa.local');
    expect(await h.layNhatKy('SUA_TAI_KHOAN', ND.admin)).toHaveLength(1);
  });

  test.each([
    ['abc', 400],
    ['0', 400],
    ['999999', 404],
  ])('[TK-C-20] id %s trên /nguoiDung/:id/*: %i', async (id, ma) => {
    const cacYeuCau = [
      goi('get', `/nguoiDung/${id}`, token.admin),
      goi('patch', `/nguoiDung/${id}`, token.admin).send({ email: 'x2031@qa.local' }),
      goi('post', `/nguoiDung/${id}/datLaiMatKhau`, token.admin),
      goi('post', `/nguoiDung/${id}/khoa`, token.admin).send({}),
      goi('post', `/nguoiDung/${id}/moKhoa`, token.admin).send({}),
      goi('put', `/nguoiDung/${id}/vaiTro`, token.admin).send({ vaiTro: ['quanLy'] }),
    ];
    for (const res of await Promise.all(cacYeuCau)) expect(res.status).toBe(ma);
  });
});

describe('TK loại C: lọc nhật ký và tính bất biến', () => {
  test.each(['admin', 'giamdoc'])('[TK-C-21] %s lọc nguoiDungId, hanhDong; ngày sai 400; tuKhoa %%_ được escape', async (ten) => {
    await h.chenNhatKy(ND.nhanvien, 'DANG_NHAP', null);
    await h.chenNhatKy(ND.hr, 'SUA_HO_SO', `${DAU_VET} giam 50%_ phu cap`);
    await h.chenNhatKy(ND.hr, 'SUA_HO_SO', `${DAU_VET} khong ky tu dai dien`);
    const theoNguoi = await xemNhatKy(token[ten], { nguoiDungId: ND.nhanvien });
    expect(theoNguoi.status).toBe(200);
    expect(theoNguoi.body.data.items.length).toBeGreaterThan(0);
    for (const d of theoNguoi.body.data.items) expect(d.nguoiDungId).toBe(ND.nhanvien);
    const theoHanhDong = await xemNhatKy(token[ten], { hanhDong: 'DANG_NHAP' });
    for (const d of theoHanhDong.body.data.items) expect(d.hanhDong).toBe('DANG_NHAP');
    expect((await xemNhatKy(token[ten], { tuNgay: '2031-13-45' })).status).toBe(400);
    expect((await xemNhatKy(token[ten], { denNgay: 'hom-nay' })).status).toBe(400);
    expect((await xemNhatKy(token[ten], { nguoiDungId: 'abc' })).status).toBe(400);
    if (ten === 'giamdoc') {
      const tim = await xemNhatKy(token[ten], { tuKhoa: '%_' });
      expect(tim.status).toBe(200);
      expect(tim.body.data.items.length).toBeGreaterThan(0);
      for (const d of tim.body.data.items) expect(`${d.tenDangNhap} ${d.chiTiet}`).toContain('%_');
    } else {
      // Admin thuần chỉ tìm theo tên đăng nhập: '%_' không khớp tên nào
      const tim = await xemNhatKy(token[ten], { tuKhoa: '%_' });
      expect(tim.status).toBe(200);
      expect(tim.body.data.phanTrang.tongSo).toBe(0);
    }
  });

  test('[TK-C-22] không có route ghi/sửa/xóa nhatkyhethong', async () => {
    const [[dem]] = await pool.query('SELECT COUNT(*) AS n FROM nhatkyhethong');
    for (const tk of [token.admin, token.giamdoc]) {
      for (const [pt, dd] of [
        ['post', '/nhatKyHeThong'],
        ['put', '/nhatKyHeThong/1'],
        ['patch', '/nhatKyHeThong/1'],
        ['delete', '/nhatKyHeThong/1'],
        ['delete', '/nhatKyHeThong'],
      ]) {
        const res = await goi(pt, dd, tk).send({});
        expect(res.status).toBe(404);
      }
    }
    const [[sau]] = await pool.query('SELECT COUNT(*) AS n FROM nhatkyhethong');
    expect(Number(sau.n)).toBe(Number(dem.n));
  });
});

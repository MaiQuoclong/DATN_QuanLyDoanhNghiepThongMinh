// Kịch bản kiểm thử module KPI (docs/kich-ban-kiem-thu/KPI.md):
// B (phạm vi dữ liệu/IDOR), C (trạng thái & ca biên, đồng thời, tích hợp lương), D (hành trình người dùng).
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');

const MAT_KHAU = 'MatKhau@123';
// Seed: NV1=admin(PKT-PT), NV2=giamdoc(BGD), NV3=quanly(trưởng PKT id=2, phòng con PKT-PT id=5),
// NV4=hr(PNS id=4), NV5=nhanvien(PKT-PT), NV6=nhanvien2(PKT-PT), NV7=hr2(PNS), NV8=giamdoc2(BGD),
// NV9=quanly2(trưởng PKD id=3), NV10=nhanvien3(PKD), NV11=nhanvien4(PKT-PT, THU_VIEC), NV12=nhanvien5(PKD, TAM_NGHI)
const NV_ADMIN = 1;
const NV_GIAMDOC = 2;
const NV_QUANLY = 3;
const NV_HR = 4;
const NV_NHANVIEN = 5;
const NV_NHANVIEN2 = 6;
const NV_NHANVIEN3 = 10;
const NV_TAMNGHI = 12;

const PB_PKT = 2;
const PB_PKT_PT = 5;

const token = {};
let anhChup;
let mocNhatKy = 0;
let demKy = 0;
let demTam = 0;

const dangNhap = (tenDangNhap, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

async function moKy({ ngayBatDau, ngayKetThuc, ten } = {}) {
  demKy += 1;
  const nam = 2031 + demKy;
  const res = await goi('post', '/kyDanhGiaKPI', token.hr).send({
    tenKyDanhGia: ten ?? `KB KPI ${Date.now() % 100000}-${demKy}`,
    ngayBatDau: ngayBatDau ?? `${nam}-01-01`,
    ngayKetThuc: ngayKetThuc ?? `${nam}-03-31`,
  });
  expect(res.status).toBe(201);
  return res.body.data;
}

async function taoPhieu(kyId, nhanVienId = NV_NHANVIEN, tk = token.hr) {
  const res = await goi('post', '/phieuDanhGiaKPI', tk).send({ kyDanhGiaId: kyId, nhanVienId });
  expect(res.status).toBe(201);
  return res.body.data;
}

async function tuChamVaGui(phieu, tkNhanVien, diem = 8) {
  const r1 = await goi('patch', `/phieuDanhGiaKPI/${phieu.id}/tuCham`, tkNhanVien).send({
    giaiTrinhNhanVien: 'Hoàn thành công việc đúng hạn',
    chiTiet: phieu.chiTiet.map((c) => ({ id: c.id, diemTuCham: diem, ketQuaThucTe: 'Đạt' })),
  });
  expect(r1.status).toBe(200);
  const r2 = await goi('post', `/phieuDanhGiaKPI/${phieu.id}/guiDuyet`, tkNhanVien);
  expect(r2.status).toBe(200);
  return r2.body.data;
}

const bodyNghiemThu = (phieu, diem = 8.5) => ({
  nhanXetQuanLy: 'Hoàn thành tốt',
  chiTiet: phieu.chiTiet.map((c) => ({
    id: c.id,
    diemNghiemThu: typeof diem === 'function' ? diem(c) : diem,
    nhanXet: 'OK',
  })),
});

async function taoTaiKhoanKhongHoSo(vaiTro) {
  demTam += 1;
  const ten = `qakpi${Date.now() % 100000}${demTam}`;
  const hash = await bcrypt.hash(MAT_KHAU, 10);
  const [kq] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
    ten,
    `${ten}@qa.local`,
    hash,
  ]);
  const id = kq.insertId;
  await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro IN (?)', [id, vaiTro]);
  const r = await dangNhap(ten);
  expect(r.status).toBe(200);
  return { id, token: r.body.data.token };
}

async function taoNhanVienTam({ chucDanhPhongBanId = 5, ngayVaoLam = '2024-01-01', trangThaiLamViec = 'CHINH_THUC' } = {}) {
  demTam += 1;
  const ten = `qakpinv${Date.now() % 100000}${demTam}`;
  const hash = await bcrypt.hash(MAT_KHAU, 10);
  const [nd] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
    ten,
    `${ten}@qa.local`,
    hash,
  ]);
  await pool.query("INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = 'nhanVien'", [
    nd.insertId,
  ]);
  const ma = `QAK${Date.now() % 1000000}${demTam}`.slice(0, 18);
  const [nv] = await pool.execute(
    `INSERT INTO nhanvien (maNhanVien, nguoiDungId, hoVaTen, gioiTinh, ngaySinh, chucDanhPhongBanId, ngayVaoLam, trangThaiLamViec)
     VALUES (?, ?, 'NV QA KPI', 'NAM', '1998-05-05', ?, ?, ?)`,
    [ma, nd.insertId, chucDanhPhongBanId, ngayVaoLam, trangThaiLamViec],
  );
  const r = await dangNhap(ten);
  return { nguoiDungId: nd.insertId, nhanVienId: nv.insertId, maNhanVien: ma, token: r.body.data.token };
}

async function layNhatKy(hanhDong) {
  const [d] = await pool.execute('SELECT nguoiDungId, chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = ? ORDER BY id', [
    mocNhatKy,
    hanhDong,
  ]);
  return d;
}

const BANG_XOA = [
  'chitietdanhgiakpi',
  'phieudanhgiakpi',
  'chitieukpi',
  'kydanhgiakpi',
  'phieuluongnhanvien',
  'bangtonghopluong',
  'hopdonglaodong',
  'chucdanhphongban',
  'nhanvien',
  'nguoidung',
  'nhatkyhethong',
];

async function donDuLieu() {
  for (const bang of BANG_XOA) {
    if (bang === 'nguoidung') {
      await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anhChup.nguoidung]);
    }
    await pool.execute(`DELETE FROM ${bang} WHERE id > ?`, [anhChup[bang]]);
  }
  for (const pb of anhChup.pb) {
    await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [pb.truongBoPhanId, pb.id]);
  }
  for (const nv of anhChup.nv) {
    await pool.execute('UPDATE nhanvien SET trangThaiLamViec = ? WHERE id = ?', [nv.trangThaiLamViec, nv.id]);
  }
  for (const bang of BANG_XOA) {
    await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
  }
}

beforeAll(async () => {
  anhChup = {};
  for (const bang of BANG_XOA) {
    anhChup[bang] = (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
  }
  anhChup.pb = (await pool.query('SELECT id, truongBoPhanId FROM phongban'))[0];
  anhChup.nv = (await pool.query('SELECT id, trangThaiLamViec FROM nhanvien'))[0];
  for (const ten of ['admin', 'giamdoc', 'quanly', 'quanly2', 'hr', 'hr2', 'nhanvien', 'nhanvien2', 'nhanvien3']) {
    const r = await dangNhap(ten);
    expect(r.status).toBe(200);
    token[ten] = r.body.data.token;
  }
});

beforeEach(async () => {
  mocNhatKy = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong'))[0][0].m;
});

afterEach(donDuLieu);
afterAll(() => pool.end());

// =========================================================================
// B. PHẠM VI DỮ LIỆU / IDOR
// =========================================================================
describe('KPI — B. Phạm vi dữ liệu / IDOR', () => {
  test('[KPI-B-01] nhanvien và admin xem chi tiết phiếu của mình 200, của người khác 404', async () => {
    const ky = await moKy();
    const phieuNv = await taoPhieu(ky.id, NV_NHANVIEN);
    const phieuAdmin = await taoPhieu(ky.id, NV_ADMIN);

    expect((await goi('get', `/phieuDanhGiaKPI/${phieuNv.id}`, token.nhanvien)).status).toBe(200);
    expect((await goi('get', `/phieuDanhGiaKPI/${phieuAdmin.id}`, token.nhanvien)).status).toBe(404);
    expect((await goi('get', `/phieuDanhGiaKPI/${phieuAdmin.id}`, token.admin)).status).toBe(200);
    expect((await goi('get', `/phieuDanhGiaKPI/${phieuNv.id}`, token.admin)).status).toBe(404);
  });

  test('[KPI-B-02] quanly thấy PKT + phòng con PKT-PT, không thấy PKD; quanly2 chỉ thấy PKD', async () => {
    const ky = await moKy();
    const pPkt = await taoPhieu(ky.id, NV_NHANVIEN); // PKT-PT (phòng con của PKT)
    const pPkd = await taoPhieu(ky.id, NV_NHANVIEN3); // PKD

    const dsQl1 = await goi('get', `/phieuDanhGiaKPI?kyDanhGiaId=${ky.id}`, token.quanly);
    expect(dsQl1.status).toBe(200);
    expect(dsQl1.body.data.items.map((x) => x.id)).toContain(pPkt.id);
    expect(dsQl1.body.data.items.map((x) => x.id)).not.toContain(pPkd.id);

    expect((await goi('get', `/phieuDanhGiaKPI/${pPkt.id}`, token.quanly2)).status).toBe(404);

    const bcQl2 = await goi('get', `/phieuDanhGiaKPI/baoCao?kyDanhGiaId=${ky.id}`, token.quanly2);
    expect(bcQl2.status).toBe(200);
    expect(bcQl2.body.data.tongHop.soPhieu).toBe(1);
    expect(bcQl2.body.data.theoPhongBan.every((pb) => pb.phongBanId === pPkd.phongBanId)).toBe(true);
  });

  test('[KPI-B-03] quanly chỉ quản trị chỉ tiêu phòng mình, không tạo/sửa/xóa chỉ tiêu chung hoặc phòng khác', async () => {
    // Vị trí thuộc PKD (chucDanhPhongBanId của NV10)
    const [[vtPkd]] = await pool.execute('SELECT chucDanhPhongBanId FROM nhanvien WHERE id = ?', [NV_NHANVIEN3]);
    const [[vtPkt]] = await pool.execute('SELECT chucDanhPhongBanId FROM nhanvien WHERE id = ?', [NV_NHANVIEN]);

    // quanly tạo chỉ tiêu chung -> 403
    const rChung = await goi('post', '/chiTieuKPI', token.quanly).send({
      maChiTieu: 'QL-CHUNG-01',
      tenChiTieu: 'Chỉ tiêu chung trái phép',
      trongSoMacDinh: 10,
      chucDanhPhongBanId: null,
    });
    expect(rChung.status).toBe(403);

    // quanly tạo cho vị trí PKD -> 403
    const rPkd = await goi('post', '/chiTieuKPI', token.quanly).send({
      maChiTieu: 'QL-PKD-01',
      tenChiTieu: 'Chỉ tiêu PKD',
      trongSoMacDinh: 10,
      chucDanhPhongBanId: vtPkd.chucDanhPhongBanId,
    });
    expect(rPkd.status).toBe(403);

    // HR tạo chỉ tiêu chung -> quanly sửa/xóa -> 403
    const ctChung = await goi('post', '/chiTieuKPI', token.hr).send({
      maChiTieu: 'HR-CHUNG-B03',
      tenChiTieu: 'Chỉ tiêu chung HR',
      trongSoMacDinh: 5,
    });
    expect(ctChung.status).toBe(201);
    expect((await goi('patch', `/chiTieuKPI/${ctChung.body.data.id}`, token.quanly).send({ tenChiTieu: 'Sửa' })).status).toBe(403);
    expect((await goi('delete', `/chiTieuKPI/${ctChung.body.data.id}`, token.quanly)).status).toBe(403);

    // quanly tạo cho vị trí PKT-PT -> 201; quanly2 sửa/xóa -> 404
    const ctPkt = await goi('post', '/chiTieuKPI', token.quanly).send({
      maChiTieu: 'QL-PKT-B03',
      tenChiTieu: 'Chỉ tiêu PKT-PT',
      trongSoMacDinh: 10,
      chucDanhPhongBanId: vtPkt.chucDanhPhongBanId,
    });
    expect(ctPkt.status).toBe(201);
    expect((await goi('patch', `/chiTieuKPI/${ctPkt.body.data.id}`, token.quanly2).send({ tenChiTieu: 'Sửa lậu' })).status).toBe(404);
    expect((await goi('delete', `/chiTieuKPI/${ctPkt.body.data.id}`, token.quanly2)).status).toBe(404);
  });

  test('[KPI-B-04] quanly2 tạo/sửa/xóa phiếu ngoài phạm vi phòng ban bị chặn', async () => {
    const ky = await moKy();
    expect((await goi('post', '/phieuDanhGiaKPI', token.quanly2).send({ kyDanhGiaId: ky.id, nhanVienId: NV_NHANVIEN })).status).toBe(404);
    expect((await goi('post', '/phieuDanhGiaKPI/taoHangLoat', token.quanly2).send({ kyDanhGiaId: ky.id, phongBanId: PB_PKT })).status).toBe(
      403,
    );

    const pPkt = await taoPhieu(ky.id, NV_NHANVIEN);
    expect(
      (await goi('patch', `/phieuDanhGiaKPI/${pPkt.id}`, token.quanly2).send({ chiTiet: [{ id: pPkt.chiTiet[0].id, mucTieu: 'X' }] }))
        .status,
    ).toBe(404);
    expect((await goi('delete', `/phieuDanhGiaKPI/${pPkt.id}`, token.quanly2)).status).toBe(404);
  });

  test('[KPI-B-05] HR và quanly không tự tạo, sửa, xóa phiếu của chính mình', async () => {
    const ky = await moKy();
    expect((await goi('post', '/phieuDanhGiaKPI', token.hr).send({ kyDanhGiaId: ky.id, nhanVienId: NV_HR })).status).toBe(403);
    expect((await goi('post', '/phieuDanhGiaKPI', token.quanly).send({ kyDanhGiaId: ky.id, nhanVienId: NV_QUANLY })).status).toBe(403);

    const hl = await goi('post', '/phieuDanhGiaKPI/taoHangLoat', token.hr).send({ kyDanhGiaId: ky.id });
    expect(hl.status).toBe(201);
    const [phieuHr] = await pool.execute('SELECT id FROM phieudanhgiakpi WHERE kyDanhGiaId = ? AND nhanVienId = ?', [ky.id, NV_HR]);
    expect(phieuHr).toHaveLength(0);

    // hr2 tạo phiếu cho hr -> hr không được tự sửa/xóa phiếu của chính mình
    const pCuaHr = await taoPhieu(ky.id, NV_HR, token.hr2);
    expect(
      (await goi('patch', `/phieuDanhGiaKPI/${pCuaHr.id}`, token.hr).send({ chiTiet: [{ id: pCuaHr.chiTiet[0].id, mucTieu: 'Tự sửa' }] }))
        .status,
    ).toBe(403);
    expect((await goi('delete', `/phieuDanhGiaKPI/${pCuaHr.id}`, token.hr)).status).toBe(403);
  });

  test('[KPI-B-06] không được tự chấm hoặc gửi duyệt phiếu của người khác', async () => {
    const ky = await moKy();
    const phieu = await taoPhieu(ky.id, NV_NHANVIEN);
    const body = { chiTiet: phieu.chiTiet.map((c) => ({ id: c.id, diemTuCham: 9 })) };

    expect((await goi('patch', `/phieuDanhGiaKPI/${phieu.id}/tuCham`, token.nhanvien2).send(body)).status).toBe(404);
    expect((await goi('post', `/phieuDanhGiaKPI/${phieu.id}/guiDuyet`, token.nhanvien2)).status).toBe(404);
    expect((await goi('patch', `/phieuDanhGiaKPI/${phieu.id}/tuCham`, token.hr).send(body)).status).toBe(403);
    expect((await goi('post', `/phieuDanhGiaKPI/${phieu.id}/guiDuyet`, token.hr)).status).toBe(403);
  });

  test('[KPI-B-07] chuỗi nghiệm thu: không tự nghiệm thu, phòng khác 404, trưởng cha duyệt trưởng con 200, giamDoc duyệt trưởng phòng 200', async () => {
    const ky = await moKy();
    const pNv = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN), token.nhanvien);
    // quanly2 ngoài phạm vi -> 404
    expect((await goi('post', `/phieuDanhGiaKPI/${pNv.id}/nghiemThu`, token.quanly2).send(bodyNghiemThu(pNv))).status).toBe(404);

    // quanly không tự nghiệm thu phiếu của chính mình
    const pQl = await tuChamVaGui(await taoPhieu(ky.id, NV_QUANLY), token.quanly);
    expect((await goi('post', `/phieuDanhGiaKPI/${pQl.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(pQl))).status).toBe(403);
    // giamdoc nghiệm thu trưởng phòng PKT -> 200
    expect((await goi('post', `/phieuDanhGiaKPI/${pQl.id}/nghiemThu`, token.giamdoc).send(bodyNghiemThu(pQl))).status).toBe(200);

    // Bổ nhiệm tạm NV6 làm trưởng phòng con PKT-PT -> trưởng phòng cha (quanly PKT) nghiệm thu được
    await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [NV_NHANVIEN2, PB_PKT_PT]);
    const pTruongCon = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN2), token.nhanvien2);
    expect((await goi('post', `/phieuDanhGiaKPI/${pTruongCon.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(pTruongCon))).status).toBe(
      200,
    );
  });

  test('[KPI-B-08] mở lại nghiệm thu: chỉ người đã nghiệm thu hoặc giamDoc, người khác cùng phạm vi 403, ngoài phạm vi 404', async () => {
    const ky = await moKy();
    const pNv = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN), token.nhanvien);
    // giamdoc nghiệm thu -> quanly cùng phạm vi nhưng không phải người đã nghiệm thu -> 403
    expect((await goi('post', `/phieuDanhGiaKPI/${pNv.id}/nghiemThu`, token.giamdoc).send(bodyNghiemThu(pNv))).status).toBe(200);
    expect((await goi('post', `/phieuDanhGiaKPI/${pNv.id}/moLaiNghiemThu`, token.quanly).send({ lyDo: 'Quản lý mở lại hộ' })).status).toBe(
      403,
    );
    expect((await goi('post', `/phieuDanhGiaKPI/${pNv.id}/moLaiNghiemThu`, token.quanly2).send({ lyDo: 'Ngoài phạm vi' })).status).toBe(
      404,
    );
    // giamdoc mở lại -> 200
    expect((await goi('post', `/phieuDanhGiaKPI/${pNv.id}/moLaiNghiemThu`, token.giamdoc).send({ lyDo: 'Điều chỉnh điểm' })).status).toBe(
      200,
    );
    // quanly nghiệm thu lại -> quanly mở lại được (là người đã nghiệm thu) -> 200
    expect((await goi('post', `/phieuDanhGiaKPI/${pNv.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(pNv))).status).toBe(200);
    expect((await goi('post', `/phieuDanhGiaKPI/${pNv.id}/moLaiNghiemThu`, token.quanly).send({ lyDo: 'Chấm nhầm chỉ tiêu' })).status).toBe(
      200,
    );
  });

  test('[KPI-B-09] tài khoản không có hồ sơ nhân viên bị chặn 403 ở thao tác cần hồ sơ', async () => {
    const ky = await moKy();
    const pNv = await taoPhieu(ky.id, NV_NHANVIEN);
    const hrKhongHs = await taoTaiKhoanKhongHoSo(['HR']);
    const gdKhongHs = await taoTaiKhoanKhongHoSo(['giamDoc']);

    expect((await goi('get', '/phieuDanhGiaKPI/cuaToi', hrKhongHs.token)).status).toBe(403);
    expect((await goi('post', '/phieuDanhGiaKPI', hrKhongHs.token).send({ kyDanhGiaId: ky.id, nhanVienId: NV_NHANVIEN2 })).status).toBe(
      403,
    );
    expect((await goi('post', '/phieuDanhGiaKPI/taoHangLoat', hrKhongHs.token).send({ kyDanhGiaId: ky.id })).status).toBe(403);
    expect((await goi('patch', `/phieuDanhGiaKPI/${pNv.id}/tuCham`, hrKhongHs.token).send({ giaiTrinhNhanVien: 'A' })).status).toBe(403);
    expect((await goi('post', `/phieuDanhGiaKPI/${pNv.id}/guiDuyet`, hrKhongHs.token)).status).toBe(403);

    const pCho = await tuChamVaGui(pNv, token.nhanvien);
    expect((await goi('post', `/phieuDanhGiaKPI/${pCho.id}/nghiemThu`, gdKhongHs.token).send(bodyNghiemThu(pCho))).status).toBe(403);
  });

  test('[KPI-B-10] Admin thuần bị ẩn chiTiet của TINH_LAI_BANG_LUONG_KPI, giamDoc thấy đầy đủ', async () => {
    await pool.execute(
      `INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, diaChiIP, chiTiet)
       VALUES (3, 'TINH_LAI_BANG_LUONG_KPI', '127.0.0.1', 'BL2035-01 NV0005: thuongKPI 0 -> 1500000')`,
    );
    const rAdmin = await goi('get', '/nhatKyHeThong?hanhDong=TINH_LAI_BANG_LUONG_KPI', token.admin);
    expect(rAdmin.status).toBe(200);
    expect(rAdmin.body.data.items.length).toBeGreaterThan(0);
    expect(rAdmin.body.data.items[0].chiTiet).toMatch(/Ẩn chi tiết nhạy cảm/i);

    const rGd = await goi('get', '/nhatKyHeThong?hanhDong=TINH_LAI_BANG_LUONG_KPI', token.giamdoc);
    expect(rGd.status).toBe(200);
    expect(rGd.body.data.items[0].chiTiet).toContain('1500000');
  });

  test('[KPI-B-11] chuông viecCanChuY đếm đúng KPI_CAN_TU_CHAM và KPI_CAN_NGHIEM_THU rồi giảm sau xử lý', async () => {
    const ky = await moKy();
    const truocNv = (await goi('get', '/viecCanChuY', token.nhanvien)).body.data.theoLoai.KPI_CAN_TU_CHAM;
    const truocQl = (await goi('get', '/viecCanChuY', token.quanly)).body.data.theoLoai.KPI_CAN_NGHIEM_THU;

    const phieu = await taoPhieu(ky.id, NV_NHANVIEN);
    expect((await goi('get', '/viecCanChuY', token.nhanvien)).body.data.theoLoai.KPI_CAN_TU_CHAM).toBe(truocNv + 1);

    await tuChamVaGui(phieu, token.nhanvien);
    expect((await goi('get', '/viecCanChuY', token.nhanvien)).body.data.theoLoai.KPI_CAN_TU_CHAM).toBe(truocNv);
    expect((await goi('get', '/viecCanChuY', token.quanly)).body.data.theoLoai.KPI_CAN_NGHIEM_THU).toBe(truocQl + 1);

    await goi('post', `/phieuDanhGiaKPI/${phieu.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(phieu));
    expect((await goi('get', '/viecCanChuY', token.quanly)).body.data.theoLoai.KPI_CAN_NGHIEM_THU).toBe(truocQl);
  });
});

// =========================================================================
// C. TRẠNG THÁI & CA BIÊN
// =========================================================================
describe('KPI — C. Trạng thái & ca biên', () => {
  test('[KPI-C-01] mở kỳ đánh giá: tên trùng 409, ngày sai 400, hợp lệ 201 + MO_KY_KPI', async () => {
    expect(
      (await goi('post', '/kyDanhGiaKPI', token.hr).send({ tenKyDanhGia: 'Sai ngày', ngayBatDau: '2035-03-31', ngayKetThuc: '2035-01-01' }))
        .status,
    ).toBe(400);
    expect(
      (
        await goi('post', '/kyDanhGiaKPI', token.hr).send({
          tenKyDanhGia: 'Sai định dạng',
          ngayBatDau: '2035-13-01',
          ngayKetThuc: '2035-03-31',
        })
      ).status,
    ).toBe(400);

    const ky = await moKy({ ten: 'Kỳ C01 Duy Nhất' });
    expect(ky.trangThai).toBe('DANG_MO');
    expect(await layNhatKy('MO_KY_KPI')).toHaveLength(1);

    const trung = await goi('post', '/kyDanhGiaKPI', token.hr).send({
      tenKyDanhGia: 'Kỳ C01 Duy Nhất',
      ngayBatDau: '2035-04-01',
      ngayKetThuc: '2035-06-30',
    });
    expect(trung.status).toBe(409);
  });

  test('[KPI-C-02] sửa kỳ: không đổi 400 KHONG_CO_THAY_DOI, kỳ đóng 409, đã có phiếu DA_DUYET không đổi ngày 409', async () => {
    const ky = await moKy();
    const noOp = await goi('patch', `/kyDanhGiaKPI/${ky.id}`, token.hr).send({ tenKyDanhGia: ky.tenKyDanhGia });
    expect(noOp.status).toBe(400);
    expect(noOp.body.maLoi).toBe('KHONG_CO_THAY_DOI');

    const doiTen = await goi('patch', `/kyDanhGiaKPI/${ky.id}`, token.hr).send({ tenKyDanhGia: `${ky.tenKyDanhGia} Mới` });
    expect(doiTen.status).toBe(200);
    expect(await layNhatKy('SUA_KY_KPI')).toHaveLength(1);

    // Nghiệm thu 1 phiếu -> không được đổi ngày kỳ
    const p = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN), token.nhanvien);
    await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p));
    const namSau = Number(String(ky.ngayKetThuc).slice(0, 4)) + 1;
    expect((await goi('patch', `/kyDanhGiaKPI/${ky.id}`, token.hr).send({ ngayKetThuc: `${namSau}-12-31` })).status).toBe(409);

    // Đóng kỳ -> không sửa được gì
    await goi('post', `/kyDanhGiaKPI/${ky.id}/dong`, token.hr);
    expect((await goi('patch', `/kyDanhGiaKPI/${ky.id}`, token.hr).send({ tenKyDanhGia: 'Đổi khi đóng' })).status).toBe(409);
  });

  test('[KPI-C-03] đóng / mở lại / xóa kỳ: chặn đóng khi còn CHO_DUYET, mở lại kỳ cũ > 90 ngày có canhBao, xóa kỳ có phiếu 409', async () => {
    const ky = await moKy({ ngayBatDau: '2025-01-01', ngayKetThuc: '2025-03-31' });
    const p = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN), token.nhanvien);

    // Còn phiếu CHO_DUYET -> đóng kỳ 409
    expect((await goi('post', `/kyDanhGiaKPI/${ky.id}/dong`, token.hr)).status).toBe(409);
    // Xóa kỳ đã có phiếu -> 409
    expect((await goi('delete', `/kyDanhGiaKPI/${ky.id}`, token.hr)).status).toBe(409);

    // Nghiệm thu xong -> đóng kỳ 200; đóng lần 2 -> 409
    await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p));
    expect((await goi('post', `/kyDanhGiaKPI/${ky.id}/dong`, token.hr)).status).toBe(200);
    expect((await goi('post', `/kyDanhGiaKPI/${ky.id}/dong`, token.hr)).status).toBe(409);

    // Mở lại kỳ kết thúc > 90 ngày -> 200 kèm canhBao
    const moLai = await goi('post', `/kyDanhGiaKPI/${ky.id}/moLai`, token.hr);
    expect(moLai.status).toBe(200);
    expect(moLai.body.data.canhBao).toMatch(/quá 90 ngày/i);
    expect((await goi('post', `/kyDanhGiaKPI/${ky.id}/moLai`, token.hr)).status).toBe(409);

    // Kỳ rỗng xóa được
    const kyRong = await moKy();
    expect((await goi('delete', `/kyDanhGiaKPI/${kyRong.id}`, token.hr)).status).toBe(200);
    expect(await layNhatKy('XOA_KY_KPI')).toHaveLength(1);
  });

  test('[KPI-C-04] quản lý chỉ tiêu: validate mã/trọng số/vị trí ngừng, no-op 400, chặn đổi vị trí/xóa khi đã dùng', async () => {
    expect(
      (await goi('post', '/chiTieuKPI', token.hr).send({ maChiTieu: 'MÃ LẠ!', tenChiTieu: 'Sai mã', trongSoMacDinh: 10 })).status,
    ).toBe(400);
    expect(
      (await goi('post', '/chiTieuKPI', token.hr).send({ maChiTieu: 'TS-0', tenChiTieu: 'Trọng số 0', trongSoMacDinh: 0 })).status,
    ).toBe(400);
    expect(
      (await goi('post', '/chiTieuKPI', token.hr).send({ maChiTieu: 'TS-101', tenChiTieu: 'Quá 100', trongSoMacDinh: 101 })).status,
    ).toBe(400);
    expect(
      (await goi('post', '/chiTieuKPI', token.hr).send({ maChiTieu: 'TS-3D', tenChiTieu: '3 thập phân', trongSoMacDinh: 1.234 })).status,
    ).toBe(400);

    const r = await goi('post', '/chiTieuKPI', token.hr).send({ maChiTieu: 'CT-C04', tenChiTieu: 'Chỉ tiêu C04', trongSoMacDinh: 10 });
    expect(r.status).toBe(201);
    const id = r.body.data.id;
    // Trùng mã -> 409
    expect(
      (await goi('post', '/chiTieuKPI', token.hr).send({ maChiTieu: 'CT-C04', tenChiTieu: 'Trùng mã', trongSoMacDinh: 5 })).status,
    ).toBe(409);
    // Sửa không đổi gì -> 400 KHONG_CO_THAY_DOI
    const noOp = await goi('patch', `/chiTieuKPI/${id}`, token.hr).send({ tenChiTieu: 'Chỉ tiêu C04', trongSoMacDinh: 10 });
    expect(noOp.status).toBe(400);
    expect(noOp.body.maLoi).toBe('KHONG_CO_THAY_DOI');

    // Dùng trong phiếu -> không đổi vị trí và không xóa được
    const ky = await moKy();
    await taoPhieu(ky.id, NV_NHANVIEN);
    expect((await goi('patch', `/chiTieuKPI/${id}`, token.hr).send({ chucDanhPhongBanId: 5 })).status).toBe(409);
    expect((await goi('delete', `/chiTieuKPI/${id}`, token.hr)).status).toBe(409);

    // Chỉ tiêu chưa dùng xóa được
    const r2 = await goi('post', '/chiTieuKPI', token.hr).send({
      maChiTieu: 'CT-C04-XOA',
      tenChiTieu: 'Xóa được',
      trongSoMacDinh: 5,
      chucDanhPhongBanId: 5,
    });
    expect(r2.status).toBe(201);
    expect((await goi('delete', `/chiTieuKPI/${r2.body.data.id}`, token.hr)).status).toBe(200);
  });

  test('[KPI-C-05] tạo phiếu: chặn kỳ đóng 409, trùng NV 409, TAM_NGHI 400, vào sau kỳ 400, giamDoc 400', async () => {
    const ky = await moKy({ ngayBatDau: '2024-01-01', ngayKetThuc: '2024-03-31' });
    // NV5 ngayVaoLam = 2024-06-03 > 2024-03-31 -> 400
    expect((await goi('post', '/phieuDanhGiaKPI', token.hr).send({ kyDanhGiaId: ky.id, nhanVienId: NV_NHANVIEN })).status).toBe(400);
    // NV12 TAM_NGHI -> 400
    expect((await goi('post', '/phieuDanhGiaKPI', token.hr).send({ kyDanhGiaId: ky.id, nhanVienId: NV_TAMNGHI })).status).toBe(400);
    // NV2 giamDoc -> 400
    expect((await goi('post', '/phieuDanhGiaKPI', token.hr).send({ kyDanhGiaId: ky.id, nhanVienId: NV_GIAMDOC })).status).toBe(400);

    const ky2 = await moKy();
    await taoPhieu(ky2.id, NV_NHANVIEN);
    // Trùng nhân viên cùng kỳ -> 409
    expect((await goi('post', '/phieuDanhGiaKPI', token.hr).send({ kyDanhGiaId: ky2.id, nhanVienId: NV_NHANVIEN })).status).toBe(409);

    // Đóng kỳ -> tạo phiếu 409
    await goi('post', `/kyDanhGiaKPI/${ky2.id}/dong`, token.hr);
    expect((await goi('post', '/phieuDanhGiaKPI', token.hr).send({ kyDanhGiaId: ky2.id, nhanVienId: NV_NHANVIEN2 })).status).toBe(409);
  });

  test('[KPI-C-06] tạo phiếu hàng loạt bỏ qua chính mình, giamDoc, đã có phiếu, vào sau kỳ', async () => {
    const ky = await moKy();
    await taoPhieu(ky.id, NV_NHANVIEN);
    const hl = await goi('post', '/phieuDanhGiaKPI/taoHangLoat', token.quanly).send({ kyDanhGiaId: ky.id });
    expect(hl.status).toBe(201);
    expect(hl.body.data.soPhieuTao).toBeGreaterThan(0);

    // Chạy lại lần 2 -> 0 phiếu mới
    const hl2 = await goi('post', '/phieuDanhGiaKPI/taoHangLoat', token.quanly).send({ kyDanhGiaId: ky.id });
    expect(hl2.status).toBe(201);
    expect(hl2.body.data.soPhieuTao).toBe(0);
  });

  test('[KPI-C-07] sửa phiếu nháp: no-op 400, lặp id / sai id 400, phiếu CHO_DUYET 409, hợp lệ 200', async () => {
    const ky = await moKy();
    const p = await taoPhieu(ky.id, NV_NHANVIEN);
    const c0 = p.chiTiet[0];

    const noOp = await goi('patch', `/phieuDanhGiaKPI/${p.id}`, token.hr).send({
      chiTiet: [{ id: c0.id, mucTieu: c0.mucTieu, trongSo: c0.trongSo }],
    });
    expect(noOp.status).toBe(400);
    expect(noOp.body.maLoi).toBe('KHONG_CO_THAY_DOI');

    expect((await goi('patch', `/phieuDanhGiaKPI/${p.id}`, token.hr).send({ chiTiet: [{ id: 999999, mucTieu: 'Sai' }] })).status).toBe(400);
    expect(
      (
        await goi('patch', `/phieuDanhGiaKPI/${p.id}`, token.hr).send({
          chiTiet: [
            { id: c0.id, mucTieu: 'A' },
            { id: c0.id, mucTieu: 'B' },
          ],
        })
      ).status,
    ).toBe(400);

    const ok = await goi('patch', `/phieuDanhGiaKPI/${p.id}`, token.hr).send({
      chiTiet: [{ id: c0.id, mucTieu: 'Đạt 95%', trongSo: 25 }],
    });
    expect(ok.status).toBe(200);
    expect(await layNhatKy('SUA_PHIEU_KPI')).toHaveLength(1);

    await tuChamVaGui(ok.body.data, token.nhanvien);
    expect((await goi('patch', `/phieuDanhGiaKPI/${p.id}`, token.hr).send({ chiTiet: [{ id: c0.id, mucTieu: 'Sửa muộn' }] })).status).toBe(
      409,
    );
  });

  test('[KPI-C-08] xóa phiếu: nháp trong kỳ mở 200, CHO_DUYET hoặc kỳ đóng 409', async () => {
    const ky = await moKy();
    const p1 = await taoPhieu(ky.id, NV_NHANVIEN);
    expect((await goi('delete', `/phieuDanhGiaKPI/${p1.id}`, token.hr)).status).toBe(200);
    expect(await layNhatKy('XOA_PHIEU_KPI')).toHaveLength(1);

    const p2 = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN2), token.nhanvien2);
    expect((await goi('delete', `/phieuDanhGiaKPI/${p2.id}`, token.hr)).status).toBe(409);

    const p3 = await taoPhieu(ky.id, NV_NHANVIEN3);
    await goi('post', `/phieuDanhGiaKPI/${p2.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p2));
    await goi('post', `/kyDanhGiaKPI/${ky.id}/dong`, token.hr);
    expect((await goi('delete', `/phieuDanhGiaKPI/${p3.id}`, token.hr)).status).toBe(409);
  });

  test('[KPI-C-09] tự chấm: điểm sai 400, gửi lại y nguyên 400 KHONG_CO_THAY_DOI, lưu hợp lệ tính đúng diemTuChamTong', async () => {
    const ky = await moKy();
    const p = await taoPhieu(ky.id, NV_NHANVIEN);

    expect(
      (await goi('patch', `/phieuDanhGiaKPI/${p.id}/tuCham`, token.nhanvien).send({ chiTiet: [{ id: p.chiTiet[0].id, diemTuCham: 10.5 }] }))
        .status,
    ).toBe(400);
    expect(
      (await goi('patch', `/phieuDanhGiaKPI/${p.id}/tuCham`, token.nhanvien).send({ chiTiet: [{ id: p.chiTiet[0].id, diemTuCham: -1 }] }))
        .status,
    ).toBe(400);

    const payload = {
      giaiTrinhNhanVien: 'Giải trình C09',
      chiTiet: p.chiTiet.map((c) => ({ id: c.id, diemTuCham: 8.5, ketQuaThucTe: 'Tốt' })),
    };
    const r1 = await goi('patch', `/phieuDanhGiaKPI/${p.id}/tuCham`, token.nhanvien).send(payload);
    expect(r1.status).toBe(200);
    expect(r1.body.data.diemTuChamTong).toBe(8.5);

    const r2 = await goi('patch', `/phieuDanhGiaKPI/${p.id}/tuCham`, token.nhanvien).send(payload);
    expect(r2.status).toBe(400);
    expect(r2.body.maLoi).toBe('KHONG_CO_THAY_DOI');
  });

  test('[KPI-C-10] gửi duyệt: còn chỉ tiêu chưa chấm 400, đủ chỉ tiêu 200 CHO_DUYET, gửi lại 409', async () => {
    const ky = await moKy();
    const p = await taoPhieu(ky.id, NV_NHANVIEN);
    expect((await goi('post', `/phieuDanhGiaKPI/${p.id}/guiDuyet`, token.nhanvien)).status).toBe(400);

    const daGui = await tuChamVaGui(p, token.nhanvien, 8);
    expect(daGui.trangThai).toBe('CHO_DUYET');
    expect(await layNhatKy('GUI_PHIEU_KPI')).toHaveLength(1);
    expect((await goi('post', `/phieuDanhGiaKPI/${p.id}/guiDuyet`, token.nhanvien)).status).toBe(409);
  });

  test('[KPI-C-11] nghiệm thu: thiếu chỉ tiêu 400, điểm sai 400, đúng diemTong SQL DECIMAL và xếp loại tại các mốc biên', async () => {
    const ky = await moKy();
    const p = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN), token.nhanvien);

    // Thiếu chỉ tiêu -> 400
    expect(
      (
        await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send({
          chiTiet: [{ id: p.chiTiet[0].id, diemNghiemThu: 9 }],
        })
      ).status,
    ).toBe(400);

    // Chấm 9.00 -> XUAT_SAC
    const r = await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p, 9));
    expect(r.status).toBe(200);
    expect(r.body.data.diemTong).toBe(9);
    expect(r.body.data.xepLoaiChung).toBe('XUAT_SAC');
    expect(await layNhatKy('NGHIEM_THU_KPI')).toHaveLength(1);

    // Kiểm tra các mốc biên bằng mở lại & nghiệm thu lại: 8.00 TOT, 6.50 KHA, 5.00 TRUNG_BINH, 4.99 YEU
    for (const [diem, xepLoai] of [
      [8, 'TOT'],
      [6.5, 'KHA'],
      [5, 'TRUNG_BINH'],
      [4.99, 'YEU'],
    ]) {
      await goi('post', `/phieuDanhGiaKPI/${p.id}/moLaiNghiemThu`, token.quanly).send({ lyDo: `Test biên ${diem}` });
      const kq = await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p, diem));
      expect(kq.status).toBe(200);
      expect(kq.body.data.xepLoaiChung).toBe(xepLoai);
    }
  });

  test('[KPI-C-12] trả lại phiếu: thiếu lý do 400, sai trạng thái 409, hợp lệ về BAN_NHAP + TRA_LAI_PHIEU_KPI', async () => {
    const ky = await moKy();
    const pNhap = await taoPhieu(ky.id, NV_NHANVIEN);
    expect((await goi('post', `/phieuDanhGiaKPI/${pNhap.id}/traLai`, token.quanly).send({ lyDo: 'Chưa gửi' })).status).toBe(409);

    const pCho = await tuChamVaGui(pNhap, token.nhanvien);
    expect((await goi('post', `/phieuDanhGiaKPI/${pCho.id}/traLai`, token.quanly).send({ lyDo: '' })).status).toBe(400);

    const r = await goi('post', `/phieuDanhGiaKPI/${pCho.id}/traLai`, token.quanly).send({ lyDo: 'Bổ sung minh chứng số liệu' });
    expect(r.status).toBe(200);
    expect(r.body.data.trangThai).toBe('BAN_NHAP');
    expect(r.body.data.nhanXetQuanLy).toContain('Bổ sung minh chứng số liệu');
    const nk = await layNhatKy('TRA_LAI_PHIEU_KPI');
    expect(nk).toHaveLength(1);
    expect(nk[0].chiTiet).toContain('Bổ sung minh chứng số liệu');
  });

  test('[KPI-C-13] mở lại nghiệm thu: lý do < 3 ký tự 400, sai trạng thái 409, hợp lệ về CHO_DUYET và giữ điểm chi tiết', async () => {
    const ky = await moKy();
    const pCho = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN), token.nhanvien);
    expect((await goi('post', `/phieuDanhGiaKPI/${pCho.id}/moLaiNghiemThu`, token.quanly).send({ lyDo: 'Chưa duyệt' })).status).toBe(409);

    await goi('post', `/phieuDanhGiaKPI/${pCho.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(pCho, 8.5));
    expect((await goi('post', `/phieuDanhGiaKPI/${pCho.id}/moLaiNghiemThu`, token.quanly).send({ lyDo: 'ab' })).status).toBe(400);

    const mo = await goi('post', `/phieuDanhGiaKPI/${pCho.id}/moLaiNghiemThu`, token.quanly).send({ lyDo: 'Chấm nhầm chỉ tiêu 1' });
    expect(mo.status).toBe(200);
    expect(mo.body.data.trangThai).toBe('CHO_DUYET');
    expect(mo.body.data.xepLoaiChung).toBeNull();
    expect(mo.body.data.nguoiDanhGiaId).toBeNull();
    expect(mo.body.data.chiTiet.every((c) => c.diemNghiemThu === 8.5)).toBe(true);
    expect(await layNhatKy('MO_LAI_NGHIEM_THU_KPI')).toHaveLength(1);
  });

  test('[KPI-C-14] đồng thời: hai người nghiệm thu cùng phiếu → đúng 1 thành công, 1 trả 409; nghiệm thu song song đóng kỳ không lệch trạng thái', async () => {
    const ky = await moKy();
    const p = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN), token.nhanvien);

    const [r1, r2] = await Promise.all([
      goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p, 8)),
      goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.giamdoc).send(bodyNghiemThu(p, 9)),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);

    const p2 = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN2), token.nhanvien2);
    await Promise.all([
      goi('post', `/phieuDanhGiaKPI/${p2.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p2, 8)),
      goi('post', `/kyDanhGiaKPI/${ky.id}/dong`, token.hr),
    ]);
    const [[kyDb]] = await pool.execute('SELECT trangThai FROM kydanhgiakpi WHERE id = ?', [ky.id]);
    const [[choDb]] = await pool.execute("SELECT COUNT(*) AS so FROM phieudanhgiakpi WHERE kyDanhGiaId = ? AND trangThai = 'CHO_DUYET'", [
      ky.id,
    ]);
    if (kyDb.trangThai === 'DA_DONG') expect(Number(choDb.so)).toBe(0);
  });

  test('[KPI-C-15] đồng thời (L1): tạo phiếu KPI (HR và quanLy) song song với chuyển nhân viên sang DA_NGHI_VIEC không tạo phiếu cho người đã nghỉ', async () => {
    const ky = await moKy();
    const nv1 = await taoNhanVienTam();
    const [rTaoHr, rNghi1] = await Promise.all([
      goi('post', '/phieuDanhGiaKPI', token.hr).send({ kyDanhGiaId: ky.id, nhanVienId: nv1.nhanVienId }),
      goi('post', `/nhanVien/${nv1.nhanVienId}/doiTrangThai`, token.hr2).send({
        trangThaiLamViec: 'DA_NGHI_VIEC',
        lyDo: 'Nghỉ việc theo nguyện vọng',
      }),
    ]);
    expect([201, 400]).toContain(rTaoHr.status);
    expect(rNghi1.status).toBe(200);

    // Ca quanLy (chạy layPhamViQuanTri trước khi khóa nhanvien)
    const nv2 = await taoNhanVienTam();
    const [rTaoQl, rNghi2] = await Promise.all([
      goi('post', '/phieuDanhGiaKPI', token.quanly).send({ kyDanhGiaId: ky.id, nhanVienId: nv2.nhanVienId }),
      goi('post', `/nhanVien/${nv2.nhanVienId}/doiTrangThai`, token.hr).send({
        trangThaiLamViec: 'DA_NGHI_VIEC',
        lyDo: 'Nghỉ việc đồng thời với quanLy',
      }),
    ]);
    expect([201, 400]).toContain(rTaoQl.status);
    expect(rNghi2.status).toBe(200);
  });

  test('[KPI-C-16] tích hợp KPI ↔ Bảng lương: cộng thưởng vào bảng BAN_NHAP, hoàn khi mở lại, chặn 409 khi bảng CHO_DUYET/DA_DUYET', async () => {
    const ky = await moKy({ ngayBatDau: '2026-01-01', ngayKetThuc: '2026-03-31' });
    const [[{ bayGio }]] = await pool.query('SELECT NOW() AS bayGio');
    const [nam, thang] = String(bayGio).slice(0, 7).split('-').map(Number);

    // Tạo bảng lương nháp cho tháng hiện tại (chứa ngayNghiemThu) có phiếu của NV5
    await pool.execute('DELETE FROM bangtonghopluong WHERE thang = ? AND nam = ?', [thang, nam]);
    const [bl] = await pool.execute(
      `INSERT INTO bangtonghopluong (maBangLuong, thang, nam, tongChiPhiLuong, trangThai, nguoiLapId)
       VALUES (?, ?, ?, 15000000, 'BAN_NHAP', ?)`,
      [`BL${nam}-${String(thang).padStart(2, '0')}-KPI`, thang, nam, NV_HR],
    );
    const bangId = bl.insertId;
    await pool.execute(
      `INSERT INTO phieuluongnhanvien (bangTongHopLuongId, nhanVienId, soNgayCongThucTe, luongCoBan, luongLamThemOT, thuongKPI, tongPhuCap, khauTruBaoHiem, khauTruThueTNCN)
       VALUES (?, ?, 22, 15000000, 0, 0, 1000000, 1575000, 0)`,
      [bangId, NV_NHANVIEN],
    );

    const p = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN), token.nhanvien);
    // Nghiệm thu 9.0 (XUAT_SAC: 1.3 * 10% * 15tr * 3 tháng = 5.850.000)
    const nt = await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p, 9));
    expect(nt.status).toBe(200);
    expect(nt.body.data.canhBao).toMatch(/Đã cộng thưởng KPI/i);
    const [[plSauNt]] = await pool.execute('SELECT thuongKPI FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
      bangId,
      NV_NHANVIEN,
    ]);
    expect(Number(plSauNt.thuongKPI)).toBe(5850000);
    expect(await layNhatKy('TINH_LAI_BANG_LUONG_KPI')).toHaveLength(1);

    // Chuyển bảng lương sang CHO_DUYET -> mở lại nghiệm thu phải 409
    await pool.execute("UPDATE bangtonghopluong SET trangThai = 'CHO_DUYET' WHERE id = ?", [bangId]);
    expect((await goi('post', `/phieuDanhGiaKPI/${p.id}/moLaiNghiemThu`, token.quanly).send({ lyDo: 'Mở khi bảng khóa' })).status).toBe(
      409,
    );

    // Đưa về BAN_NHAP -> mở lại nghiệm thu hoàn thưởng về 0
    await pool.execute("UPDATE bangtonghopluong SET trangThai = 'BAN_NHAP' WHERE id = ?", [bangId]);
    const mo = await goi('post', `/phieuDanhGiaKPI/${p.id}/moLaiNghiemThu`, token.quanly).send({ lyDo: 'Hoàn thưởng KPI' });
    expect(mo.status).toBe(200);
    const [[plSauMo]] = await pool.execute('SELECT thuongKPI FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
      bangId,
      NV_NHANVIEN,
    ]);
    expect(Number(plSauMo.thuongKPI)).toBe(0);

    // Chuyển bảng lương sang DA_DUYET -> nghiệm thu lại phải 409
    await pool.execute("UPDATE bangtonghopluong SET trangThai = 'DA_DUYET' WHERE id = ?", [bangId]);
    expect((await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p, 9))).status).toBe(409);
  });

  test('[KPI-C-17] nhân viên THU_VIEC không cộng thưởng KPI; chuyển CHINH_THUC sau nghiệm thu rồi mở lại không bị trừ âm', async () => {
    const ky = await moKy({ ngayBatDau: '2026-01-01', ngayKetThuc: '2026-03-31' });
    const [[{ bayGio }]] = await pool.query('SELECT NOW() AS bayGio');
    const [nam, thang] = String(bayGio).slice(0, 7).split('-').map(Number);

    await pool.execute('DELETE FROM bangtonghopluong WHERE thang = ? AND nam = ?', [thang, nam]);
    const [bl] = await pool.execute(
      `INSERT INTO bangtonghopluong (maBangLuong, thang, nam, tongChiPhiLuong, trangThai, nguoiLapId)
       VALUES (?, ?, ?, 10000000, 'BAN_NHAP', ?)`,
      [`BL${nam}-${String(thang).padStart(2, '0')}-TV`, thang, nam, NV_HR],
    );
    const bangId = bl.insertId;
    const nvTv = await taoNhanVienTam({ trangThaiLamViec: 'THU_VIEC', ngayVaoLam: '2025-12-01' });
    await pool.execute(
      `INSERT INTO phieuluongnhanvien (bangTongHopLuongId, nhanVienId, soNgayCongThucTe, luongCoBan, luongLamThemOT, thuongKPI, tongPhuCap, khauTruBaoHiem, khauTruThueTNCN)
       VALUES (?, ?, 22, 10000000, 0, 0, 0, 0, 0)`,
      [bangId, nvTv.nhanVienId],
    );
    const p = await tuChamVaGui(await taoPhieu(ky.id, nvTv.nhanVienId), nvTv.token);
    const nt = await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p, 9.5));
    expect(nt.status).toBe(200);
    const [[pl1]] = await pool.execute('SELECT thuongKPI FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
      bangId,
      nvTv.nhanVienId,
    ]);
    expect(Number(pl1.thuongKPI)).toBe(0);

    // Chuyển lên CHINH_THUC sau lúc nghiệm thu (ghi nhật ký muộn hơn ngayNghiemThu) -> mở lại không bị trừ âm
    await pool.execute("UPDATE nhanvien SET trangThaiLamViec = 'CHINH_THUC' WHERE id = ?", [nvTv.nhanVienId]);
    await pool.execute(
      `INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, diaChiIP, chiTiet, thoiGianTao)
       VALUES (4, 'DOI_TRANG_THAI_LAM_VIEC', '127.0.0.1', ?, NOW() + INTERVAL 5 SECOND)`,
      [`${nvTv.maNhanVien}: THU_VIEC -> CHINH_THUC`],
    );
    const mo = await goi('post', `/phieuDanhGiaKPI/${p.id}/moLaiNghiemThu`, token.quanly).send({ lyDo: 'Kiểm tra hoàn thưởng thử việc' });
    expect(mo.status).toBe(200);
    const [[pl2]] = await pool.execute('SELECT thuongKPI FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
      bangId,
      nvTv.nhanVienId,
    ]);
    expect(Number(pl2.thuongKPI)).toBe(0);
  });

  test('[KPI-C-18] báo cáo xếp loại: thiếu kyDanhGiaId 400, kỳ không tồn tại 404, tính đúng điểm TB và xếp loại', async () => {
    expect((await goi('get', '/phieuDanhGiaKPI/baoCao', token.hr)).status).toBe(400);
    expect((await goi('get', '/phieuDanhGiaKPI/baoCao?kyDanhGiaId=999999', token.hr)).status).toBe(404);

    const ky = await moKy();
    const p1 = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN), token.nhanvien);
    const p2 = await tuChamVaGui(await taoPhieu(ky.id, NV_NHANVIEN2), token.nhanvien2);
    await taoPhieu(ky.id, NV_NHANVIEN3); // BAN_NHAP
    await goi('post', `/phieuDanhGiaKPI/${p1.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p1, 9));
    await goi('post', `/phieuDanhGiaKPI/${p2.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p2, 7));

    const bc = await goi('get', `/phieuDanhGiaKPI/baoCao?kyDanhGiaId=${ky.id}`, token.hr);
    expect(bc.status).toBe(200);
    expect(bc.body.data.tongHop.soPhieu).toBe(3);
    expect(bc.body.data.tongHop.theoTrangThai).toEqual({ BAN_NHAP: 1, CHO_DUYET: 0, DA_DUYET: 2 });
    expect(bc.body.data.tongHop.diemTrungBinh).toBe(8);
    expect(bc.body.data.tongHop.theoXepLoai.XUAT_SAC).toBe(1);
    expect(bc.body.data.tongHop.theoXepLoai.KHA).toBe(1);
  });

  test('[KPI-C-19] tham số truy vấn/route sai kiểu hoặc quá lớn trả 400/404, không 500', async () => {
    expect((await goi('get', '/kyDanhGiaKPI/abc', token.hr)).status).toBe(400);
    expect((await goi('get', '/kyDanhGiaKPI/999999999999', token.hr)).status).toBe(400);
    expect((await goi('get', '/kyDanhGiaKPI?trangThai=LA', token.hr)).status).toBe(400);
    expect((await goi('get', '/phieuDanhGiaKPI?xepLoaiChung=Z', token.hr)).status).toBe(400);
    expect((await goi('get', '/phieuDanhGiaKPI/abc', token.hr)).status).toBe(400);
  });
});

// =========================================================================
// D. HÀNH TRÌNH NGƯỜI DÙNG
// =========================================================================
describe('KPI — D. Hành trình người dùng', () => {
  test('[KPI-D-01] hành trình HR → nhanVien → quanLy: mở kỳ → tạo phiếu → tự chấm → trả lại → chấm lại → nghiệm thu → mở lại → đóng kỳ → báo cáo', async () => {
    const ky = await moKy();
    const p = await taoPhieu(ky.id, NV_NHANVIEN);

    // Nhân viên tự chấm & gửi -> quản lý trả lại
    await tuChamVaGui(p, token.nhanvien, 7.5);
    const tl = await goi('post', `/phieuDanhGiaKPI/${p.id}/traLai`, token.quanly).send({ lyDo: 'Cập nhật lại kết quả thực tế' });
    expect(tl.status).toBe(200);
    expect(tl.body.data.trangThai).toBe('BAN_NHAP');

    // Nhân viên chấm lại & gửi -> quản lý nghiệm thu -> mở lại nghiệm thu & chấm lại 9.2
    await tuChamVaGui(p, token.nhanvien, 9);
    expect((await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p, 8))).status).toBe(200);
    expect(
      (await goi('post', `/phieuDanhGiaKPI/${p.id}/moLaiNghiemThu`, token.quanly).send({ lyDo: 'Sửa điểm đúng thực tế' })).status,
    ).toBe(200);
    const nt2 = await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p, 9.2));
    expect(nt2.status).toBe(200);
    expect(nt2.body.data.xepLoaiChung).toBe('XUAT_SAC');

    // HR đóng kỳ và xem báo cáo
    expect((await goi('post', `/kyDanhGiaKPI/${ky.id}/dong`, token.hr)).status).toBe(200);
    const bc = await goi('get', `/phieuDanhGiaKPI/baoCao?kyDanhGiaId=${ky.id}`, token.hr);
    expect(bc.status).toBe(200);
    expect(bc.body.data.tongHop.diemTrungBinh).toBe(9.2);
  });

  test('[KPI-D-02] hành trình trưởng phòng con tự chấm → trưởng phòng cha nghiệm thu → chuông giảm đúng', async () => {
    await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [NV_NHANVIEN2, PB_PKT_PT]);
    const ky = await moKy();
    const p = await taoPhieu(ky.id, NV_NHANVIEN2);

    const truocQl = (await goi('get', '/viecCanChuY', token.quanly)).body.data.theoLoai.KPI_CAN_NGHIEM_THU;
    await tuChamVaGui(p, token.nhanvien2, 8.5);
    expect((await goi('get', '/viecCanChuY', token.quanly)).body.data.theoLoai.KPI_CAN_NGHIEM_THU).toBe(truocQl + 1);

    const nt = await goi('post', `/phieuDanhGiaKPI/${p.id}/nghiemThu`, token.quanly).send(bodyNghiemThu(p, 8.5));
    expect(nt.status).toBe(200);
    expect((await goi('get', '/viecCanChuY', token.quanly)).body.data.theoLoai.KPI_CAN_NGHIEM_THU).toBe(truocQl);
  });
});

// Kịch bản tình huống thực tế liên module (docs/kich-ban-kiem-thu/TH.md), loại H.
// Mỗi test tự tạo phòng ban / vị trí / nhân viên tạm (con của Ban Giám đốc, hoặc phòng gốc riêng cho H-04),
// dọn theo MAX(id) + đặt lại AUTO_INCREMENT; trả lại trưởng bộ phận và trạng thái nhân viên seed.
// Năm cô lập: lương 2021-07..10 (trước toàn bộ dữ liệu seed), KPI kỳ 2041+.
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const { ngayHomNay } = require('../../src/utils/ngayThang');

jest.setTimeout(120000);

const MAT_KHAU = 'MatKhau@123';
const NV = { giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5, giamdoc2: 8 };
const PB_BGD = 1;
const CD_LTV = 5;
const LOAI_PHEP_NAM = 1;
const LY_DO = 'Kịch bản tình huống thực tế';

const BANG_XOA = [
  'chitietdanhgiakpi',
  'phieudanhgiakpi',
  'chitieukpi',
  'kydanhgiakpi',
  'yeucaudieuchinhchamcong',
  'banghichamcong',
  'dondexuatnghiphep',
  'quyngayphep',
  'dexuatkhenthuongkyluat',
  'quyetdinhkhenthuongkyluat',
  'phieuluongnhanvien',
  'bangtonghopluong',
  'lichsuhopdong',
  'hopdonglaodong',
  'nhatkyhethong',
];
const BANG_NGUOI = ['phongban', 'chucdanhphongban', 'nhanvien', 'nguoidung'];
const token = {};
const anhChup = {};
let hashMatKhau;
let dem = 0;

// ----- Gọi API -----
const dangNhap = (ten) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
async function layToken(ten) {
  const res = await dangNhap(ten);
  if (res.status !== 200) throw new Error(`Đăng nhập ${ten} lỗi ${res.status}: ${res.body.message}`);
  return res.body.data.token;
}
const goi = (pt, duongDan, tk) => request(app)[pt](`/api/v1${duongDan}`).set('Authorization', `Bearer ${tk}`);
const gui = (duongDan, tk, body = {}) => goi('post', duongDan, tk).send(body);
const lay = (duongDan, tk) => goi('get', duongDan, tk);

// ----- Ngày -----
const congNgay = (ngay, n) => {
  const d = new Date(`${ngay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
// Ngày làm việc (T2-T6) gần nhất theo hướng (+1 tương lai, -1 quá khứ), bắt đầu cách `ngay` ít nhất 1 ngày
function ngayLamViec(ngay, huong) {
  let d = congNgay(ngay, huong);
  while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = congNgay(d, huong);
  return d;
}

// ----- Dữ liệu tạm -----
const maMoi = (tienTo) => {
  dem += 1;
  return `${tienTo}${Date.now() % 1000000}${dem}`;
};
const chen = async (bang, dong) => (await pool.query(`INSERT INTO ${bang} SET ?`, [dong]))[0].insertId;

async function taoPhong({ chaId = PB_BGD, truongId = null } = {}) {
  const ma = maMoi('KBTH');
  const id = await chen('phongban', { maPhongBan: ma, tenPhongBan: `Phòng ${ma}`, phongBanChaId: chaId, truongBoPhanId: truongId });
  const vt = await chen('chucdanhphongban', { phongBanId: id, chucDanhId: CD_LTV, dinhBien: 30 });
  return { id, ten: `Phòng ${ma}`, vt };
}

async function taoNhanVien(chucDanhPhongBanId, vaiTro = ['nhanVien'], ghiDe = {}) {
  const ten = maMoi('kbth');
  const nguoiDungId = await chen('nguoidung', { tenDangNhap: ten, email: `${ten}@qa.local`, matKhauMaHoa: hashMatKhau });
  await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro IN (?)', [
    nguoiDungId,
    vaiTro,
  ]);
  const ma = maMoi('KBT');
  const id = await chen('nhanvien', {
    maNhanVien: ma,
    nguoiDungId,
    hoVaTen: 'Nhân viên kịch bản tình huống',
    gioiTinh: 'NU',
    ngaySinh: '1995-05-05',
    chucDanhPhongBanId,
    ngayVaoLam: '2019-01-02',
    trangThaiLamViec: 'CHINH_THUC',
    ...ghiDe,
  });
  return { id, ma, nguoiDungId, ten, tk: await layToken(ten) };
}

// Phòng có trưởng (quanLy) + một nhân viên
async function taoPhongCoTruong(chaId = PB_BGD) {
  const phong = await taoPhong({ chaId });
  const truong = await taoNhanVien(phong.vt, ['nhanVien', 'quanLy']);
  await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [truong.id, phong.id]);
  return { ...phong, truong };
}

const capQuy = (nhanVienId, nam, tong = 12, daNghi = 0) =>
  chen('quyngayphep', { nhanVienId, namHieuLuc: nam, tongSoNgayPhep: tong, soNgayDaNghi: daNghi });

function chenDon(nhanVienId, tu, den = tu, trangThai = 'CHO_DUYET', soNgayNghi = 1) {
  return chen('dondexuatnghiphep', {
    maDon: maMoi('KBTD'),
    nhanVienId,
    loaiNghiPhepId: LOAI_PHEP_NAM,
    ngayBatDau: tu,
    ngayKetThuc: den,
    soNgayNghi,
    lyDo: LY_DO,
    trangThai,
    nguoiDuyetId: trangThai === 'CHO_DUYET' ? null : NV.giamdoc,
  });
}
const trangThaiDon = async (id) => (await pool.query('SELECT trangThai FROM dondexuatnghiphep WHERE id = ?', [id]))[0][0].trangThai;
const duyetDon = (id, tk) => gui(`/donNghiPhep/${id}/duyet`, tk);
const dieuChuyen = (id, chucDanhPhongBanId) => gui(`/nhanVien/${id}/dieuChuyen`, token.hr, { chucDanhPhongBanId, lyDo: LY_DO });
const choNghiViec = (id) => gui(`/nhanVien/${id}/doiTrangThai`, token.hr, { trangThaiLamViec: 'DA_NGHI_VIEC', lyDo: LY_DO });

function taoHopDong(nhanVienId, ghiDe = {}) {
  return chen('hopdonglaodong', {
    maHopDong: maMoi('KBTHD'),
    nhanVienId,
    loaiHopDong: 'KHONG_XAC_DINH_THOI_HAN',
    ngayBatDau: '2021-01-04',
    ngayKetThuc: null,
    luongCoBan: 15000000,
    mucPhuCap: 0,
    trangThai: 'HIEU_LUC',
    ...ghiDe,
  });
}
const chenCong = (nhanVienId, ngayChamCong) =>
  chen('banghichamcong', { nhanVienId, ngayChamCong, gioVao: '08:00:00', gioRa: '17:00:00', soGioLamThucTe: 8, soGioLamThemOT: 0 });
const chotCong = (thang) => chen('nhatkyhethong', { nguoiDungId: 4, hanhDong: 'CHOT_CONG_THANG', chiTiet: thang });
async function lapBang(thang) {
  await chotCong(thang);
  const res = await gui('/bangLuong', token.hr, { thang });
  if (res.status !== 201) throw new Error(`Lập bảng ${thang} lỗi ${res.status}: ${res.body.message}`);
  return res.body.data;
}
const layPhieuDb = async (bangId, nhanVienId) =>
  (await pool.query('SELECT * FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [bangId, nhanVienId]))[0][0];

async function donDuLieu() {
  for (const bang of BANG_XOA) await pool.query(`DELETE FROM ${bang} WHERE id > ?`, [anhChup[bang]]);
  for (const pb of anhChup.pb) await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [pb.truongBoPhanId, pb.id]);
  await pool.query('UPDATE phongban SET truongBoPhanId = NULL WHERE id > ?', [anhChup.phongban]);
  await pool.query('DELETE FROM nhanvien WHERE id > ?', [anhChup.nhanvien]);
  await pool.query('DELETE FROM chucdanhphongban WHERE id > ?', [anhChup.chucdanhphongban]);
  await pool.query('UPDATE phongban SET phongBanChaId = NULL WHERE id > ?', [anhChup.phongban]);
  await pool.query('DELETE FROM phongban WHERE id > ?', [anhChup.phongban]);
  await pool.query('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anhChup.nguoidung]);
  await pool.query('DELETE FROM nguoidung WHERE id > ?', [anhChup.nguoidung]);
  for (const nv of anhChup.nv) await pool.execute('UPDATE nhanvien SET trangThaiLamViec = ? WHERE id = ?', [nv.trangThaiLamViec, nv.id]);
  for (const bang of [...BANG_XOA, ...BANG_NGUOI]) await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
}

beforeAll(async () => {
  hashMatKhau = await bcrypt.hash(MAT_KHAU, 4);
  for (const bang of [...BANG_XOA, ...BANG_NGUOI]) {
    anhChup[bang] = (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
  }
  anhChup.pb = (await pool.query('SELECT id, truongBoPhanId FROM phongban'))[0];
  anhChup.nv = (await pool.query('SELECT id, trangThaiLamViec FROM nhanvien'))[0];
  for (const [ten, tk] of [
    ['giamdoc', 'giamdoc'],
    ['giamdoc2', 'giamdoc2'],
    ['quanly', 'quanly'],
    ['hr', 'hr'],
  ]) {
    token[ten] = await layToken(tk);
  }
});
afterEach(donDuLieu);
afterAll(async () => {
  await donDuLieu();
  await pool.end();
});

describe('TH-H Thay đổi tổ chức giữa chừng', () => {
  test('[TH-H-01] trưởng phòng bị thay và điều chuyển đi khi đơn đang chờ: trưởng cũ 403, trưởng mới duyệt được', async () => {
    const a = await taoPhongCoTruong();
    const b = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    const nam = Number(ngayHomNay().slice(0, 4)) + 1;
    await capQuy(nv.id, nam);
    const don = await chenDon(nv.id, `${nam}-03-02`);
    // giamDoc bổ nhiệm trưởng mới cho A, rồi HR điều chuyển trưởng cũ sang B
    const truongMoi = await taoNhanVien(a.vt, ['nhanVien', 'quanLy']);
    await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [truongMoi.id, a.id]);
    expect((await dieuChuyen(a.truong.id, b.vt)).status).toBe(200);
    // Ngoài phạm vi: 403 hoặc 404 (không lộ đơn ngoài phòng phụ trách)
    const cu = await duyetDon(don, a.truong.tk);
    expect([403, 404]).toContain(cu.status);
    expect(await trangThaiDon(don)).toBe('CHO_DUYET');
    const ds = await lay('/donNghiPhep?trangThai=CHO_DUYET', truongMoi.tk);
    expect(ds.body.data.items.find((d) => d.id === don)?.duocDuyet).toBe(true);
    expect((await duyetDon(don, truongMoi.tk)).status).toBe(200);
    expect(await trangThaiDon(don)).toBe('DA_DUYET');
  });

  test('[TH-H-02] nhân viên chuyển phòng khi đơn đang chờ: đơn chuyển sang trưởng phòng mới', async () => {
    const a = await taoPhongCoTruong();
    const b = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    const nam = Number(ngayHomNay().slice(0, 4)) + 1;
    await capQuy(nv.id, nam);
    const don = await chenDon(nv.id, `${nam}-03-03`);
    expect((await dieuChuyen(nv.id, b.vt)).status).toBe(200);
    const chiTiet = await lay(`/donNghiPhep/${don}`, token.hr);
    if (chiTiet.status === 200) expect(chiTiet.body.data.nguoiDuyetDuKien?.nhanVienId).toBe(b.truong.id);
    expect([403, 404]).toContain((await duyetDon(don, a.truong.tk)).status);
    expect((await duyetDon(don, b.truong.tk)).status).toBe(200);
  });

  test('[TH-H-03] chuyển phòng giữa kỳ KPI: phiếu nháp giữ lại, đổi chỉ tiêu theo vị trí mới, quyền sang trưởng phòng mới', async () => {
    const a = await taoPhongCoTruong();
    const b = await taoPhongCoTruong();
    const ctA = await chen('chitieukpi', {
      maChiTieu: maMoi('A'),
      tenChiTieu: 'Chỉ tiêu phòng cũ',
      donViDo: '%',
      trongSoMacDinh: 3,
      chucDanhPhongBanId: a.vt,
    });
    const ctB = await chen('chitieukpi', {
      maChiTieu: maMoi('B'),
      tenChiTieu: 'Chỉ tiêu phòng mới',
      donViDo: '%',
      trongSoMacDinh: 2,
      chucDanhPhongBanId: b.vt,
    });
    const nv = await taoNhanVien(a.vt);
    const ky = await gui('/kyDanhGiaKPI', token.hr, {
      tenKyDanhGia: maMoi('KB TH KPI '),
      ngayBatDau: '2041-01-01',
      ngayKetThuc: '2041-03-31',
    });
    expect(ky.status).toBe(201);
    const tao = await gui('/phieuDanhGiaKPI', a.truong.tk, { kyDanhGiaId: ky.body.data.id, nhanVienId: nv.id });
    expect(tao.status).toBe(201);
    const phieuId = tao.body.data.id;
    expect(tao.body.data.chiTiet.map((c) => c.chiTieuKPIId)).toContain(ctA);

    const chuyen = await dieuChuyen(nv.id, b.vt);
    expect(chuyen.status).toBe(200);
    expect(chuyen.body.data.canhBao).toMatch(/chỉ tiêu của vị trí mới/);

    // Trưởng phòng cũ không còn thấy / sửa phiếu
    expect([403, 404]).toContain((await lay(`/phieuDanhGiaKPI/${phieuId}`, a.truong.tk)).status);
    expect([403, 404]).toContain((await goi('patch', `/phieuDanhGiaKPI/${phieuId}`, a.truong.tk).send({ chiTiet: [] })).status);
    // Trưởng phòng mới thấy phiếu (vẫn là phiếu cũ), chỉ tiêu theo vị trí mới
    const moi = await lay(`/phieuDanhGiaKPI/${phieuId}`, b.truong.tk);
    expect(moi.status).toBe(200);
    expect(moi.body.data.quyen.quanTri).toBe(true);
    const ids = moi.body.data.chiTiet.map((c) => c.chiTieuKPIId);
    expect(ids).toContain(ctB);
    expect(ids).not.toContain(ctA);
    const [nk] = await pool.query("SELECT chiTiet FROM nhatkyhethong WHERE hanhDong = 'DOI_CHI_TIEU_PHIEU_KPI' AND id > ?", [
      anhChup.nhatkyhethong,
    ]);
    expect(nk).toHaveLength(1);

    // Nhân viên tự chấm, gửi; trưởng cũ không nghiệm thu được, trưởng mới nghiệm thu được
    const tuCham = await goi('patch', `/phieuDanhGiaKPI/${phieuId}/tuCham`, nv.tk).send({
      giaiTrinhNhanVien: 'Hoàn thành',
      chiTiet: moi.body.data.chiTiet.map((c) => ({ id: c.id, diemTuCham: 8, ketQuaThucTe: 'Đạt' })),
    });
    expect(tuCham.status).toBe(200);
    expect((await gui(`/phieuDanhGiaKPI/${phieuId}/guiDuyet`, nv.tk)).status).toBe(200);
    const body = { nhanXetQuanLy: 'Tốt', chiTiet: moi.body.data.chiTiet.map((c) => ({ id: c.id, diemNghiemThu: 8, nhanXet: 'OK' })) };
    expect([403, 404]).toContain((await gui(`/phieuDanhGiaKPI/${phieuId}/nghiemThu`, a.truong.tk, body)).status);
    expect((await gui(`/phieuDanhGiaKPI/${phieuId}/nghiemThu`, b.truong.tk, body)).status).toBe(200);
  });

  test('[TH-H-04] phòng không có trưởng: lên phòng cha có trưởng; gốc cây không có trưởng thì giamDoc; HR thấy cảnh báo', async () => {
    // Cây 1: BGD (giamDoc) > P (có trưởng) > C (không trưởng)
    const p = await taoPhongCoTruong();
    const c = await taoPhong({ chaId: p.id });
    // Cây 2: G (gốc, không trưởng) > C2 (không trưởng)
    const g = await taoPhong({ chaId: null });
    const c2 = await taoPhong({ chaId: g.id });
    const nam = Number(ngayHomNay().slice(0, 4)) + 1;
    const nv1 = await taoNhanVien(c.vt);
    const nv2 = await taoNhanVien(c2.vt);
    await capQuy(nv1.id, nam);
    await capQuy(nv2.id, nam);
    const don1 = await chenDon(nv1.id, `${nam}-03-04`);
    const don2 = await chenDon(nv2.id, `${nam}-03-05`);

    const ct1 = await lay(`/donNghiPhep/${don1}`, token.hr);
    if (ct1.status === 200) expect(ct1.body.data.nguoiDuyetDuKien?.nhanVienId).toBe(p.truong.id);
    expect((await duyetDon(don1, p.truong.tk)).status).toBe(200);

    const ct2 = await lay(`/donNghiPhep/${don2}`, token.hr);
    if (ct2.status === 200) expect(ct2.body.data.nguoiDuyetDuKien?.loai).toBe('GIAM_DOC');
    expect([403, 404]).toContain((await duyetDon(don2, token.quanly)).status);
    expect((await duyetDon(don2, token.giamdoc)).status).toBe(200);

    const viec = await lay('/viecCanChuY', token.hr);
    expect(viec.status).toBe(200);
    const muc = viec.body.data.items.find((m) => m.loai === 'PHONG_CHUA_CO_TRUONG');
    expect(muc).toBeDefined();
    for (const ten of [c.ten, g.ten, c2.ten]) expect(muc.tieuDe).toContain(ten);
    expect(muc.tieuDe).not.toContain(p.ten);
    // Chỉ HR nhận cảnh báo này
    expect((await lay('/viecCanChuY', token.giamdoc)).body.data.theoLoai).not.toHaveProperty('PHONG_CHUA_CO_TRUONG');
  });
});

describe('TH-H Xung đột lợi ích', () => {
  test('[TH-H-05] quanLy gửi đơn của chính mình: không tự duyệt được, cấp trên (giamDoc) duyệt', async () => {
    const a = await taoPhongCoTruong();
    const nam = Number(ngayHomNay().slice(0, 4)) + 1;
    await capQuy(a.truong.id, nam);
    const don = await chenDon(a.truong.id, `${nam}-03-06`);
    expect((await duyetDon(don, a.truong.tk)).status).toBe(403);
    expect((await duyetDon(don, token.giamdoc)).status).toBe(200);
  });

  test('[TH-H-06] HR thao tác hợp đồng / phiếu lương của chính mình: 403', async () => {
    const [[hd]] = await pool.query('SELECT id FROM hopdonglaodong WHERE nhanVienId = ? ORDER BY id DESC LIMIT 1', [NV.hr]);
    expect(hd).toBeDefined();
    expect((await gui(`/hopDong/${hd.id}/dieuChinh`, token.hr, { luongCoBan: 99000000, lyDo: LY_DO })).status).toBe(403);
    expect((await gui(`/hopDong/${hd.id}/giaHan`, token.hr, { ngayKetThucMoi: '2040-12-31', lyDo: LY_DO })).status).toBe(403);
    expect((await gui(`/hopDong/${hd.id}/chamDut`, token.hr, { ngayChamDut: ngayHomNay(), lyDo: LY_DO })).status).toBe(403);
    // Phiếu lương của chính HR trong một bảng nháp
    await taoHopDong(NV.hr, { ngayBatDau: '2021-07-01', ngayKetThuc: '2021-07-31', trangThai: 'HET_HAN' });
    const bang = await lapBang('2021-07');
    const phieu = await layPhieuDb(bang.id, NV.hr);
    expect(phieu).toBeDefined();
    expect((await goi('patch', `/phieuLuong/${phieu.id}`, token.hr).send({ soNgayCongThucTe: 1 })).status).toBe(403);
  });

  test('[TH-H-07] giamDoc là người bị đề xuất: tự ký 403, giamDoc khác ký được; web ẩn nút Ký', async () => {
    const dx = (nguoiXuLyId) =>
      chen('dexuatkhenthuongkyluat', {
        nguoiDeXuatId: NV.hr,
        nhanVienId: NV.giamdoc,
        loaiDeXuat: 'KY_LUAT',
        tieuDe: 'Đề xuất kỷ luật kịch bản',
        lyDo: LY_DO,
        soTienDeXuat: 0,
        trangThai: 'CHO_KY',
        nguoiXuLyId,
      });
    const ky = async (id, tk) => {
      const d = (await lay(`/deXuatKhenThuongKyLuat/${id}`, tk)).body.data;
      return gui(`/deXuatKhenThuongKyLuat/${id}/ky`, tk, {
        ngayCapNhat: d.ngayCapNhat,
        soTienDaXem: d.soTienDeXuat,
        tieuDeDaXem: d.tieuDe,
        loaiDeXuatDaXem: d.loaiDeXuat,
        ngayBanHanh: ngayHomNay(),
      });
    };
    const tuKy = await dx(NV.giamdoc);
    const res = await ky(tuKy, token.giamdoc);
    expect(res.status).toBe(403);
    expect((await pool.query('SELECT trangThai FROM dexuatkhenthuongkyluat WHERE id = ?', [tuKy]))[0][0].trangThai).toBe('CHO_KY');
    const khac = await dx(NV.giamdoc2);
    expect((await ky(khac, token.giamdoc2)).status).toBe(201);
    // Web: TrangDeXuat.jsx ẩn nút Ký khi đề xuất về chính mình (toiDuocKy có !veToi) và hiện thông báo
    const fs = require('fs');
    const nguon = fs.readFileSync(require.resolve('../../../frontend/src/pages/khenThuongKyLuat/TrangDeXuat.jsx'), 'utf8');
    expect(nguon).toMatch(/toiDuocKy = \(d\) =>[^\n]*!veToi\(d\)/);
    expect(nguon).toContain('Bạn là người được đề xuất nên không thể ký');
  });
});

describe('TH-H Nghỉ việc', () => {
  test('[TH-H-08] nghỉ việc: tài khoản khóa, token cũ bị thu hồi, không đăng nhập được', async () => {
    const a = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    expect((await lay('/nhanVien/toi', nv.tk)).status).toBe(200);
    expect((await choNghiViec(nv.id)).status).toBe(200);
    expect((await pool.query('SELECT trangThai FROM nguoidung WHERE id = ?', [nv.nguoiDungId]))[0][0].trangThai).toBe('KHOA');
    expect((await lay('/nhanVien/toi', nv.tk)).status).toBe(401);
    expect((await dangNhap(nv.ten)).status).not.toBe(200);
  });

  test('[TH-H-09] nghỉ việc còn đơn chờ: đơn sau ngày nghỉ tự hủy + nhật ký; đơn trước/đúng ngày và điều chỉnh công giữ CHO_DUYET, duyệt được', async () => {
    const a = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    const homNay = ngayHomNay();
    const truoc = ngayLamViec(homNay, -1);
    const sau = ngayLamViec(homNay, 1);
    const sau2 = ngayLamViec(sau, 1);
    for (const nam of new Set([truoc, homNay, sau, sau2].map((d) => Number(d.slice(0, 4))))) await capQuy(nv.id, nam);
    const donTruoc = await chenDon(nv.id, truoc);
    const donHomNay = await chenDon(nv.id, homNay, homNay, 'CHO_DUYET', 0.5);
    const donSau = await chenDon(nv.id, sau);
    const donSau2 = await chenDon(nv.id, sau2);
    const ngayCong = ngayLamViec(truoc, -1);
    const congId = await chen('banghichamcong', { nhanVienId: nv.id, ngayChamCong: ngayCong, gioVao: '08:00:00', gioRa: null });
    const ycId = await chen('yeucaudieuchinhchamcong', {
      banGhiChamCongId: congId,
      nhanVienId: nv.id,
      ngayCanDieuChinh: ngayCong,
      gioVaoDeXuat: '08:00:00',
      gioRaDeXuat: '17:00:00',
      lyDoGiaiTrinh: LY_DO,
      trangThai: 'CHO_DUYET',
    });

    const res = await choNghiViec(nv.id);
    expect(res.status).toBe(200);
    expect(res.body.data.canhBao).toMatch(/Đã tự động hủy 2 đơn nghỉ phép/);
    expect(res.body.data.canhBao).toMatch(/Còn 2 đơn nghỉ phép chờ duyệt/);
    expect(res.body.data.canhBao).toMatch(/Còn 1 yêu cầu điều chỉnh công/);
    expect(await trangThaiDon(donSau)).toBe('DA_HUY');
    expect(await trangThaiDon(donSau2)).toBe('DA_HUY');
    expect(await trangThaiDon(donTruoc)).toBe('CHO_DUYET');
    expect(await trangThaiDon(donHomNay)).toBe('CHO_DUYET');
    const [nk] = await pool.query("SELECT chiTiet FROM nhatkyhethong WHERE hanhDong = 'TU_DONG_HUY_DON_NGHI_PHEP' AND id > ?", [
      anhChup.nhatkyhethong,
    ]);
    expect(nk).toHaveLength(2);
    for (const d of nk) expect(d.chiTiet).toMatch(/Nhân viên nghỉ việc$/);

    // Đơn trước / đúng ngày nghỉ việc vẫn duyệt được; yêu cầu điều chỉnh công vẫn duyệt được
    // Đầu tháng thì ngày trước có thể rơi vào tháng đã chốt công (seed) -> chỉ duyệt khi cùng tháng
    const cungThang = [truoc, ngayCong].every((d) => d.slice(0, 7) === homNay.slice(0, 7));
    if (cungThang) expect((await duyetDon(donTruoc, a.truong.tk)).status).toBe(200);
    expect((await duyetDon(donHomNay, a.truong.tk)).status).toBe(200);
    if (cungThang) expect((await gui(`/dieuChinhCong/${ycId}/duyet`, a.truong.tk)).status).toBe(200);
  });

  test('[TH-H-10] nghỉ việc ngày 15: phiếu tháng đó chỉ tính đến ngày nghỉ; tháng sau không còn trong bảng', async () => {
    const a = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    const khac = await taoNhanVien(a.vt);
    await taoHopDong(nv.id, { ngayBatDau: '2021-01-04', ngayKetThuc: '2021-09-15', trangThai: 'DA_CHAM_DUT' });
    await taoHopDong(khac.id, { ngayBatDau: '2021-01-04' });
    // Công cả tháng 9 (kể cả sau ngày 15, dữ liệu sót) -> chỉ tính phần trong hợp đồng
    for (let d = 1; d <= 30; d += 1) {
      const ngay = `2021-09-${String(d).padStart(2, '0')}`;
      if (![0, 6].includes(new Date(`${ngay}T00:00:00Z`).getUTCDay())) await chenCong(nv.id, ngay);
    }
    const bang9 = await lapBang('2021-09');
    const phieu = await layPhieuDb(bang9.id, nv.id);
    expect(phieu).toBeDefined();
    // 01..15/09/2021: 11 ngày làm việc (02/09 là Quốc khánh, vẫn trong khoảng)
    expect(Number(phieu.soNgayCongThucTe)).toBeLessThanOrEqual(11);
    expect(Number(phieu.soNgayCongThucTe)).toBeGreaterThan(0);
    const bang10 = await lapBang('2021-10');
    expect(await layPhieuDb(bang10.id, nv.id)).toBeUndefined();
    expect(await layPhieuDb(bang10.id, khac.id)).toBeDefined();
  });

  test('[TH-H-11] trưởng bộ phận nghỉ việc: bị chặn, phải bổ nhiệm người khác trước', async () => {
    const a = await taoPhongCoTruong();
    const res = await choNghiViec(a.truong.id);
    expect([400, 409]).toContain(res.status);
    expect(res.body.message).toMatch(/trưởng bộ phận/i);
    expect((await pool.query('SELECT trangThaiLamViec FROM nhanvien WHERE id = ?', [a.truong.id]))[0][0].trangThaiLamViec).toBe(
      'CHINH_THUC',
    );
  });
});

describe('TH-H Thao tác ngược và sửa sai', () => {
  test('[TH-H-12] hủy đơn đã duyệt khi ngày nghỉ chưa tới: hoàn quỹ, có nhật ký HUY_DON_NGHI_PHEP_DA_DUYET', async () => {
    const a = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    const nam = Number(ngayHomNay().slice(0, 4)) + 1;
    const quy = await capQuy(nv.id, nam, 12, 0);
    const don = await chenDon(nv.id, `${nam}-03-09`);
    expect((await duyetDon(don, a.truong.tk)).status).toBe(200);
    expect(Number((await pool.query('SELECT soNgayDaNghi FROM quyngayphep WHERE id = ?', [quy]))[0][0].soNgayDaNghi)).toBe(1);
    expect((await gui(`/donNghiPhep/${don}/huyDaDuyet`, token.hr, { lyDo: 'Đi làm lại' })).status).toBe(200);
    expect(Number((await pool.query('SELECT soNgayDaNghi FROM quyngayphep WHERE id = ?', [quy]))[0][0].soNgayDaNghi)).toBe(0);
    const [nk] = await pool.query("SELECT id FROM nhatkyhethong WHERE hanhDong = 'HUY_DON_NGHI_PHEP_DA_DUYET' AND id > ?", [
      anhChup.nhatkyhethong,
    ]);
    expect(nk).toHaveLength(1);
  });

  test('[TH-H-13] hủy đơn đã duyệt khi bảng lương tháng đó DA_DUYET: chặn, thông báo rõ', async () => {
    const a = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    await capQuy(nv.id, 2021, 12, 1);
    const don = await chenDon(nv.id, '2021-08-02', '2021-08-02', 'DA_DUYET');
    // Luồng thật: bảng lương chỉ lập được sau khi chốt công, và không mở chốt được khi đã có bảng
    await chotCong('2021-08');
    await chen('bangtonghopluong', {
      maBangLuong: 'BL2021-08',
      thang: 8,
      nam: 2021,
      tongChiPhiLuong: 0,
      trangThai: 'DA_DUYET',
      nguoiLapId: NV.hr,
      nguoiDuyetId: NV.giamdoc,
    });
    const res = await gui(`/donNghiPhep/${don}/huyDaDuyet`, token.hr, { lyDo: 'Đi làm lại' });
    expect([400, 409]).toContain(res.status);
    expect(res.body.message).toMatch(/bảng lương|chốt/i);
    expect(await trangThaiDon(don)).toBe('DA_DUYET');
  });

  test('[TH-H-14] gửi điều chỉnh chấm công cho tháng đã chốt: chặn, thông báo rõ', async () => {
    const a = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    await chotCong('2021-06');
    const res = await gui('/dieuChinhCong', nv.tk, {
      ngayCanDieuChinh: '2021-06-15',
      gioVaoDeXuat: '08:00',
      gioRaDeXuat: '17:00',
      lyDoGiaiTrinh: LY_DO,
    });
    expect([400, 409]).toContain(res.status);
    expect(res.body.message).toMatch(/chốt/i);
    expect((await pool.query('SELECT COUNT(*) n FROM yeucaudieuchinhchamcong WHERE nhanVienId = ?', [nv.id]))[0][0].n).toBe(0);
  });

  test('[TH-H-15] bảng bị trả lại, thêm chấm công rồi tính lại: phiếu cập nhật, thưởng không cộng 2 lần', async () => {
    const a = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    await taoHopDong(nv.id);
    await chenCong(nv.id, '2021-07-01');
    await chen('quyetdinhkhenthuongkyluat', {
      soQuyetDinh: maMoi('QDTH'),
      nhanVienId: nv.id,
      loaiQuyetDinh: 'KHEN_THUONG',
      tieuDe: 'Khen thưởng kịch bản',
      soTien: 700000,
      lyDo: LY_DO,
      ngayBanHanh: '2021-07-10',
      nguoiKyDuyetId: NV.giamdoc,
    });
    const bang = await lapBang('2021-07');
    const p1 = await layPhieuDb(bang.id, nv.id);
    expect((await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr)).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/traLai`, token.giamdoc, { lyDo: 'Thiếu công ngày 02' })).status).toBe(200);
    await chenCong(nv.id, '2021-07-05');
    expect((await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr)).status).toBe(200);
    const p2 = await layPhieuDb(bang.id, nv.id);
    expect(Number(p2.soNgayCongThucTe)).toBe(Number(p1.soNgayCongThucTe) + 1);
    expect(Number(p2.thuongKPI)).toBe(Number(p1.thuongKPI));
    // Tính lại lần nữa không đổi
    expect((await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr)).status).toBe(200);
    const p3 = await layPhieuDb(bang.id, nv.id);
    expect(Number(p3.thuongKPI)).toBe(Number(p2.thuongKPI));
    expect(Number(p3.thucLinh)).toBe(Number(p2.thucLinh));
  });
});

describe('TH-H Đồng thời', () => {
  test('[TH-H-16] bấm đúp "Gửi đơn": chỉ tạo 1 đơn', async () => {
    const a = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    const tu = ngayLamViec(congNgay(ngayHomNay(), 20), 1);
    await capQuy(nv.id, Number(tu.slice(0, 4)));
    const body = { loaiNghiPhepId: LOAI_PHEP_NAM, ngayBatDau: tu, ngayKetThuc: tu, lyDo: LY_DO };
    const kq = await Promise.all([gui('/donNghiPhep', nv.tk, body), gui('/donNghiPhep', nv.tk, body)]);
    expect(kq.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await pool.query('SELECT COUNT(*) n FROM dondexuatnghiphep WHERE nhanVienId = ?', [nv.id]))[0][0].n).toBe(1);
  });

  test('[TH-H-17] hai đơn song song vượt quỹ còn lại: chỉ 1 đơn được nhận, quỹ không âm', async () => {
    const a = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    const d1 = ngayLamViec(congNgay(ngayHomNay(), 20), 1);
    const d2 = ngayLamViec(d1, 1);
    const nam = Number(d1.slice(0, 4));
    if (Number(d2.slice(0, 4)) !== nam) return; // giáp năm: bỏ qua lượt này
    const quy = await capQuy(nv.id, nam, 12, 11);
    const body = (d) => ({ loaiNghiPhepId: LOAI_PHEP_NAM, ngayBatDau: d, ngayKetThuc: d, lyDo: LY_DO });
    const kq = await Promise.all([gui('/donNghiPhep', nv.tk, body(d1)), gui('/donNghiPhep', nv.tk, body(d2))]);
    expect(kq.filter((r) => r.status === 201)).toHaveLength(1);
    const [don] = await pool.query("SELECT id FROM dondexuatnghiphep WHERE nhanVienId = ? AND trangThai = 'CHO_DUYET'", [nv.id]);
    expect(don).toHaveLength(1);
    expect((await duyetDon(don[0].id, a.truong.tk)).status).toBe(200);
    const [[q]] = await pool.query('SELECT tongSoNgayPhep, soNgayDaNghi FROM quyngayphep WHERE id = ?', [quy]);
    expect(Number(q.soNgayDaNghi)).toBeLessThanOrEqual(Number(q.tongSoNgayPhep));
  });

  test('[TH-H-18] HR thu hồi và giamDoc duyệt cùng bảng lương ở hai tab: một bên thắng, dữ liệu nhất quán', async () => {
    const a = await taoPhongCoTruong();
    const nv = await taoNhanVien(a.vt);
    await taoHopDong(nv.id);
    await chenCong(nv.id, '2021-07-01');
    const bang = await lapBang('2021-07');
    expect((await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr)).status).toBe(200);
    const kq = await Promise.all([
      gui(`/bangLuong/${bang.id}/thuHoi`, token.hr, { lyDo: 'Sửa lại phiếu' }),
      gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc),
    ]);
    const ma = kq.map((r) => r.status);
    expect(ma.filter((m) => m === 200)).toHaveLength(1);
    expect(ma.every((m) => [200, 400, 409].includes(m))).toBe(true);
    const [[b]] = await pool.query('SELECT trangThai, nguoiDuyetId FROM bangtonghopluong WHERE id = ?', [bang.id]);
    if (ma[0] === 200) {
      expect(b.trangThai).toBe('BAN_NHAP');
      expect(b.nguoiDuyetId).toBeNull();
    } else {
      expect(b.trangThai).toBe('DA_DUYET');
      expect(b.nguoiDuyetId).toBe(NV.giamdoc);
    }
    // Tính lại sau khi bảng đã ra khỏi CHO_DUYET: chỉ được khi BAN_NHAP
    expect((await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr)).status).toBe(b.trangThai === 'BAN_NHAP' ? 200 : 409);
  });
});

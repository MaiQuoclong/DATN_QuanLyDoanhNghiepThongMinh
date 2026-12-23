// Kịch bản kiểm thử loại G: tính toán và số liệu (docs/kich-ban-kiem-thu/SL.md).
// Đáp án tính tay: docs/kich-ban-kiem-thu/tinh-tay/SL-G.md. SL-G-05 tạm bỏ (chờ quyết định cách tính thuế khoản phạt).
// Tài khoản seed (mật khẩu MatKhau@123): NV0003 quanly, NV0004 hr.
// Tháng cô lập 2031/2032. Lập bảng lương chỉ cho tháng đã kết thúc nên giả lập đồng hồ (chỉ Date) ở 15/06/2032;
// timer thật giữ nguyên để supertest/mysql2 chạy bình thường. Token đăng nhập lấy sau khi đã giả lập giờ.
// afterEach xóa mọi dòng mới theo MAX(id) và đặt lại AUTO_INCREMENT.
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const TL = require('../../src/utils/tinhLuong');
const { tinhSoNgayNghi, layNgayLamViec } = require('../../src/utils/tinhNgayNghi');
const kpiRepository = require('../../src/repositories/kpiRepository');
const { xepLoaiTheoDiem } = require('../../src/services/kpiService');

jest.setTimeout(60000);

const MAT_KHAU = 'MatKhau@123';
const VT_PKT_PT = 5;
const GIO_GIA_LAP = new Date('2032-06-15T03:00:00Z'); // 10:00 15/06/2032 giờ Việt Nam
const KHONG_GIA_LAP = [
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'setImmediate',
  'clearImmediate',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
];
const T3 = '2031-03'; // 21 công chuẩn
const T5 = '2031-05'; // 21 công chuẩn (trừ 01/05)
const NGAY_T3 = layNgayLamViec('2031-03-01', '2031-03-31');
const NGAY_T5 = layNgayLamViec('2031-05-01', '2031-05-31');
const LOAI_PHEP_NAM = 1;
const LOAI_KHONG_LUONG = 5;

const BANG_XOA = [
  'phieuluongnhanvien',
  'bangtonghopluong',
  'quyetdinhkhenthuongkyluat',
  'chitietdanhgiakpi',
  'phieudanhgiakpi',
  'chitieukpi',
  'kydanhgiakpi',
  'dondexuatnghiphep',
  'quyngayphep',
  'banghichamcong',
  'lichsuhopdong',
  'hopdonglaodong',
  'nhatkyhethong',
];
const BANG_NGUOI = ['nhanvien', 'nguoidung'];
const token = {};
const maxId = {};
let hashMatKhau;
let dem = 0;

// ----- Gọi API -----
async function layToken(ten) {
  const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
  if (res.status !== 200) throw new Error(`Đăng nhập ${ten} lỗi ${res.status}: ${res.body.message}`);
  return res.body.data.token;
}
const goi = (pt, duongDan, tk) => request(app)[pt](`/api/v1${duongDan}`).set('Authorization', `Bearer ${tk}`);
const lay = (duongDan, tk) => goi('get', duongDan, tk);
const gui = (duongDan, tk, body = {}) => goi('post', duongDan, tk).send(body);

// ----- Dữ liệu tạm -----
const maMoi = (tienTo) => {
  dem += 1;
  return `${tienTo}${Date.now() % 1000000}${dem}`;
};
const chen = async (bang, dong) => (await pool.query(`INSERT INTO ${bang} SET ?`, [dong]))[0].insertId;

async function taoNhanVien(ghiDe = {}) {
  const ten = maMoi('kbsl');
  const nguoiDungId = await chen('nguoidung', { tenDangNhap: ten, email: `${ten}@qa.local`, matKhauMaHoa: hashMatKhau });
  await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = ?', [
    nguoiDungId,
    'nhanVien',
  ]);
  const ma = maMoi('KBS');
  const id = await chen('nhanvien', {
    maNhanVien: ma,
    nguoiDungId,
    hoVaTen: 'Nhân viên kịch bản số liệu',
    gioiTinh: 'NAM',
    ngaySinh: '1992-05-10',
    chucDanhPhongBanId: VT_PKT_PT,
    ngayVaoLam: '2020-01-02',
    trangThaiLamViec: 'CHINH_THUC',
    ...ghiDe,
  });
  return { id, ma, ten, nguoiDungId };
}

function chenHopDong(nhanVienId, ghiDe = {}) {
  return chen('hopdonglaodong', {
    maHopDong: maMoi('HDSL'),
    nhanVienId,
    loaiHopDong: 'XAC_DINH_THOI_HAN',
    ngayBatDau: '2031-01-01',
    ngayKetThuc: '2031-12-31',
    luongCoBan: 15000000,
    mucPhuCap: 0,
    trangThai: 'HIEU_LUC',
    ...ghiDe,
  });
}

function chenCong(nhanVienId, ngayChamCong, soGioLamThucTe = 8, soGioLamThemOT = 0, trangThai = 'HOP_LE') {
  return chen('banghichamcong', {
    nhanVienId,
    ngayChamCong,
    gioVao: '08:00:00',
    gioRa: '17:00:00',
    soGioLamThucTe,
    soGioLamThemOT,
    trangThai,
  });
}

async function chenCongNhieuNgay(nhanVienId, cacNgay) {
  for (const ngay of cacNgay) await chenCong(nhanVienId, ngay);
}

function chenNghiPhep(nhanVienId, loaiNghiPhepId, ngayBatDau, ngayKetThuc, soNgayNghi) {
  return chen('dondexuatnghiphep', {
    maDon: maMoi('DNP'),
    nhanVienId,
    loaiNghiPhepId,
    ngayBatDau,
    ngayKetThuc,
    soNgayNghi,
    lyDo: 'Nghỉ phép kịch bản số liệu',
    trangThai: 'DA_DUYET',
    nguoiDuyetId: 3,
  });
}

const chotCong = (thang) => chen('nhatkyhethong', { nguoiDungId: 4, hanhDong: 'CHOT_CONG_THANG', chiTiet: thang });

async function lapBang(thang) {
  await chotCong(thang);
  const res = await gui('/bangLuong', token.hr, { thang });
  if (res.status !== 201) throw new Error(`Lập bảng ${thang} lỗi ${res.status}: ${res.body.message}`);
  return res.body.data;
}

// Đọc phiếu qua API chi tiết của HR (có luongTheoCong, tongThuNhap, thucLinh), ép số
async function layPhieu(bangId, nhanVienId) {
  const [[dong]] = await pool.query('SELECT id FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
    bangId,
    nhanVienId,
  ]);
  if (!dong) throw new Error(`Không có phiếu của nhân viên ${nhanVienId}`);
  const res = await lay(`/phieuLuong/${dong.id}`, token.hr);
  expect(res.status).toBe(200);
  const d = res.body.data;
  const so = {};
  for (const k of [
    'soNgayCongThucTe',
    'luongCoBan',
    'luongTheoCong',
    'tongPhuCap',
    'luongLamThemOT',
    'thuongKPI',
    'khauTruBaoHiem',
    'khauTruThueTNCN',
    'tongThuNhap',
    'thucLinh',
  ]) {
    so[k] = Number(d[k]);
  }
  return { ...d, ...so };
}

const datGio = (iso) => jest.setSystemTime(new Date(iso));

beforeAll(async () => {
  jest.useFakeTimers({ now: GIO_GIA_LAP, doNotFake: KHONG_GIA_LAP });
  hashMatKhau = await bcrypt.hash(MAT_KHAU, 4);
  for (const ten of ['hr', 'quanly']) token[ten] = await layToken(ten);
  for (const bang of [...BANG_XOA, ...BANG_NGUOI]) {
    const [[dong]] = await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`);
    maxId[bang] = Number(dong.m);
  }
});

afterEach(async () => {
  jest.restoreAllMocks();
  datGio(GIO_GIA_LAP);
  for (const bang of BANG_XOA) {
    await pool.query(`DELETE FROM ${bang} WHERE id > ?`, [maxId[bang]]);
    await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
  }
  await pool.query('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [maxId.nguoidung]);
  for (const bang of BANG_NGUOI) {
    await pool.query(`DELETE FROM ${bang} WHERE id > ?`, [maxId[bang]]);
    await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
  }
});

afterAll(async () => {
  jest.useRealTimers();
  await pool.end();
});

// ===================== Tiền đề: công chuẩn =====================
describe('SL — G. Tiền đề công chuẩn', () => {
  test('[SL-G-11] demNgayCongChuan: 03/2031=21, 05/2031=21, 02/2031=20, 02/2032 (năm nhuận, Tết)=15', () => {
    expect(TL.demNgayCongChuan('2031-03')).toBe(21);
    expect(TL.demNgayCongChuan('2031-05')).toBe(21);
    expect(TL.demNgayCongChuan('2031-02')).toBe(20);
    expect(TL.demNgayCongChuan('2032-02')).toBe(15);
    expect(NGAY_T3.length).toBe(21);
    expect(NGAY_T5.length).toBe(21);
  });
});

// ===================== G. Đối chiếu tính tay (đầu-cuối qua API lập bảng) =====================
describe('SL — G. Đối chiếu tính tay', () => {
  test('[SL-G-01] Chính thức đủ 21/21 công, lương 15tr + phụ cấp 1tr: BH 1.575.000, thuế 0 (dưới giảm trừ 15,5tr), thực lĩnh 14.425.000', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 15000000, mucPhuCap: 1000000 });
    await chenCongNhieuNgay(nv.id, NGAY_T3);
    const bang = await lapBang(T3);
    const p = await layPhieu(bang.id, nv.id);
    expect(p.soNgayCongThucTe).toBe(21);
    expect(p.luongTheoCong).toBe(15000000);
    expect(p.tongPhuCap).toBe(1000000);
    expect(p.khauTruBaoHiem).toBe(1575000);
    expect(p.tongThuNhap).toBe(16000000);
    expect(p.khauTruThueTNCN).toBe(0);
    expect(p.thucLinh).toBe(14425000);
  });

  test('[SL-G-02] 2 ngày nghỉ không lương + 1 ngày phép năm: công 19, lương 13.571.429, phụ cấp 904.762, thuế 0, thực lĩnh 12.901.191', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 15000000, mucPhuCap: 1000000 });
    // 03, 04/03 không lương; 05/03 phép năm; còn lại đi làm
    await chenNghiPhep(nv.id, LOAI_KHONG_LUONG, '2031-03-03', '2031-03-04', 2);
    await chenNghiPhep(nv.id, LOAI_PHEP_NAM, '2031-03-05', '2031-03-05', 1);
    await chenCongNhieuNgay(
      nv.id,
      NGAY_T3.filter((n) => !['2031-03-03', '2031-03-04', '2031-03-05'].includes(n)),
    );
    const bang = await lapBang(T3);
    const p = await layPhieu(bang.id, nv.id);
    expect(p.soNgayCongThucTe).toBe(19);
    expect(p.luongTheoCong).toBe(13571429);
    expect(p.tongPhuCap).toBe(904762);
    expect(p.khauTruBaoHiem).toBe(1575000);
    expect(p.tongThuNhap).toBe(14476191);
    expect(p.khauTruThueTNCN).toBe(0);
    expect(p.thucLinh).toBe(12901191);
  });

  test('[SL-G-03] Hợp đồng THU_VIEC lương 12.750.000 đủ công: BH 0, thuế 0 (dưới giảm trừ), thực lĩnh 12.750.000', async () => {
    const nv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    await chenHopDong(nv.id, { loaiHopDong: 'THU_VIEC', ngayKetThuc: '2031-04-30', luongCoBan: 12750000 });
    await chenCongNhieuNgay(nv.id, NGAY_T3);
    const bang = await lapBang(T3);
    const p = await layPhieu(bang.id, nv.id);
    expect(p.luongCoBan).toBe(12750000); // bảng lương không tự nhân 85%
    expect(p.khauTruBaoHiem).toBe(0);
    expect(p.khauTruThueTNCN).toBe(0);
    expect(p.thucLinh).toBe(12750000);
  });

  test('[SL-G-04] OT 05/2031: 2h thứ Ba ×1,5, 4h thứ Bảy ×2, 3h ngày 01/05 ×3 → OT 2.000.000, thuế 21.800 (bậc 5%), thực lĩnh 17.014.200', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 16800000 });
    for (const ngay of NGAY_T5) await chenCong(nv.id, ngay, 8, ngay === '2031-05-06' ? 2 : 0);
    await chenCong(nv.id, '2031-05-10', 0, 4); // thứ Bảy
    await chenCong(nv.id, '2031-05-01', 0, 3); // Quốc tế Lao động
    // Hệ số theo loại ngày
    expect(TL.heSoLamThemCuaNgay('2031-05-06')).toBe(1.5);
    expect(TL.heSoLamThemCuaNgay('2031-05-10')).toBe(2);
    expect(TL.heSoLamThemCuaNgay('2031-05-01')).toBe(3);

    const bang = await lapBang(T5);
    const p = await layPhieu(bang.id, nv.id);
    expect(p.soNgayCongThucTe).toBe(21);
    expect(p.luongLamThemOT).toBe(2000000);
    expect(p.khauTruBaoHiem).toBe(1764000);
    expect(p.tongThuNhap).toBe(18800000);
    // Thu nhập tính thuế = 18.800.000 − 1.100.000 (miễn OT) − 1.764.000 − 11.000.000 = 4.936.000
    expect(p.khauTruThueTNCN).toBe(21800);
    expect(p.thucLinh).toBe(17014200);
  });

  test('[SL-G-05] Cùng tháng có khen thưởng 2tr và kỷ luật 0,5tr: phạt không làm giảm thu nhập chịu thuế (lương 20tr: thuế 220.000, thực lĩnh 19.180.000)', async () => {
    const nv = await taoNhanVien();
    // Lương 20tr để vẫn có thuế sau giảm trừ 15,5tr (kỳ 2026+), phân biệt được phạt có trừ vào thu nhập chịu thuế hay không
    await chenHopDong(nv.id, { luongCoBan: 20000000 });
    await chenCongNhieuNgay(nv.id, NGAY_T3);
    for (const [loai, soTien] of [
      ['KHEN_THUONG', 2000000],
      ['KY_LUAT', 500000],
    ]) {
      await chen('quyetdinhkhenthuongkyluat', {
        soQuyetDinh: maMoi('QDSL'),
        nhanVienId: nv.id,
        loaiQuyetDinh: loai,
        tieuDe: 'Thưởng phạt kịch bản SL-G-05',
        soTien,
        lyDo: 'Kịch bản SL-G-05',
        ngayBanHanh: '2031-03-20',
        nguoiKyDuyetId: 2,
      });
    }
    const bang = await lapBang(T3);
    const p = await layPhieu(bang.id, nv.id);
    // Cột thuongKPI lưu số ròng 1.500.000. Thu nhập chịu thuế tính đủ thưởng 2.000.000 (quyết định 2026-12-23):
    // 20.000.000 + 2.000.000 − BH 2.100.000 − giảm trừ 15.500.000 = 4.400.000 → thuế 5% = 220.000
    // (nếu phạt làm giảm thu nhập chịu thuế thì chỉ 3.900.000 → 195.000)
    expect(p.thuongKPI).toBe(1500000);
    expect(p.khauTruBaoHiem).toBe(2100000);
    expect(p.khauTruThueTNCN).toBe(220000);
    expect(p.thucLinh).toBe(19180000);
  });

  test('[SL-G-06] Vào làm 15/03/2031, 11 công, phụ cấp 1tr: lương 7.857.143, phụ cấp 523.810, BH 1.575.000, thuế 0, thực lĩnh 6.805.953', async () => {
    const nv = await taoNhanVien({ ngayVaoLam: '2031-03-15' });
    await chenHopDong(nv.id, { ngayBatDau: '2031-03-15', luongCoBan: 15000000, mucPhuCap: 1000000 });
    await chenCongNhieuNgay(
      nv.id,
      NGAY_T3.filter((n) => n >= '2031-03-15'),
    );
    const bang = await lapBang(T3);
    const p = await layPhieu(bang.id, nv.id);
    expect(p.soNgayCongThucTe).toBe(11);
    expect(p.luongTheoCong).toBe(7857143);
    expect(p.tongPhuCap).toBe(523810);
    expect(p.khauTruBaoHiem).toBe(1575000);
    expect(p.khauTruThueTNCN).toBe(0);
    expect(p.thucLinh).toBe(6805953);
  });

  test('[SL-G-07] Lương 13.333.333, 20 công: làm tròn từng khoản (lương 12.698.412, BH 1.400.000, thuế 0, thực lĩnh 11.298.412); tongChiPhiLuong = Σ tổng thu nhập', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 13333333 });
    await chenCongNhieuNgay(nv.id, NGAY_T3.slice(0, 20));
    const bang = await lapBang(T3);
    const p = await layPhieu(bang.id, nv.id);
    expect(p.soNgayCongThucTe).toBe(20);
    expect(p.luongTheoCong).toBe(12698412);
    expect(p.khauTruBaoHiem).toBe(1400000);
    expect(p.khauTruThueTNCN).toBe(0);
    expect(p.thucLinh).toBe(11298412);

    // Tổng chi phí của bảng = Σ (round(lương × công / 21) + OT + thưởng/phạt + phụ cấp) trên mọi phiếu
    const [cacPhieu] = await pool.query('SELECT * FROM phieuluongnhanvien WHERE bangTongHopLuongId = ?', [bang.id]);
    const tongTinhTay = cacPhieu.reduce(
      (s, r) =>
        s +
        Math.round((Number(r.luongCoBan) * Number(r.soNgayCongThucTe)) / 21) +
        Number(r.luongLamThemOT) +
        Number(r.thuongKPI) +
        Number(r.tongPhuCap),
      0,
    );
    const ct = await lay(`/bangLuong/${bang.id}`, token.hr);
    expect(ct.status).toBe(200);
    expect(Number(ct.body.data.bangLuong.tongChiPhiLuong)).toBe(tongTinhTay);
  });
});

// ===================== G. Ranh giới thời gian =====================
describe('SL — G. Ranh giới thời gian', () => {
  test('[SL-G-08] Tạo đơn nghỉ vắt năm 30/12/2031 → 02/01/2032 qua API → 400 yêu cầu tách hai đơn, không tạo bản ghi', async () => {
    const nv = await taoNhanVien();
    const tk = await layToken(nv.ten);
    const res = await gui('/donNghiPhep', tk, {
      loaiNghiPhepId: LOAI_KHONG_LUONG,
      ngayBatDau: '2031-12-30',
      ngayKetThuc: '2032-01-02',
      lyDo: 'Nghỉ vắt năm kiểm thử',
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/tách/i);
    const [[d]] = await pool.query('SELECT COUNT(*) AS c FROM dondexuatnghiphep WHERE nhanVienId = ?', [nv.id]);
    expect(Number(d.c)).toBe(0);
  });

  test('[SL-G-09] (đơn vị) tinhSoNgayNghi chỉ trừ ngày làm việc: 28/04–02/05/2031 = 3; 20/01–31/01/2031 (Tết) = 5', () => {
    expect(tinhSoNgayNghi('2031-04-28', '2031-05-02')).toBe(3);
    expect(tinhSoNgayNghi('2031-01-20', '2031-01-31')).toBe(5);
  });

  test('[SL-G-10] Nghỉ nửa ngày: tinhSoNgayNghi = 0,5; đơn qua API lưu 0,5 và duyệt trừ quỹ đúng 0,5', async () => {
    expect(tinhSoNgayNghi('2031-03-05', '2031-03-05', true)).toBe(0.5);
    const nv = await taoNhanVien();
    await chen('quyngayphep', { nhanVienId: nv.id, namHieuLuc: 2032, tongSoNgayPhep: 12, soNgayDaNghi: 0 });
    const tk = await layToken(nv.ten);
    const tao = await gui('/donNghiPhep', tk, {
      loaiNghiPhepId: LOAI_PHEP_NAM,
      ngayBatDau: '2032-06-17',
      ngayKetThuc: '2032-06-17',
      nuaNgay: true,
      lyDo: 'Nghỉ nửa ngày kiểm thử',
    });
    expect(tao.status).toBe(201);
    expect(Number(tao.body.data.soNgayNghi)).toBe(0.5);
    const duyet = await gui(`/donNghiPhep/${tao.body.data.id}/duyet`, token.quanly);
    expect(duyet.status).toBe(200);
    const [[quy]] = await pool.query('SELECT soNgayDaNghi FROM quyngayphep WHERE nhanVienId = ? AND namHieuLuc = 2032', [nv.id]);
    expect(Number(quy.soNgayDaNghi)).toBe(0.5);
  });

  test('[SL-G-12] Hợp đồng 12tr hết hạn 10/03, hợp đồng 15tr từ 11/03 (6 + 15 công): luongCoBanAp 14.142.857,14 (giữ 2 số lẻ, làm tròn 1 lần), BH 1.485.000', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { ngayBatDau: '2031-01-01', ngayKetThuc: '2031-03-10', luongCoBan: 12000000, trangThai: 'DA_CHAM_DUT' });
    await chenHopDong(nv.id, { ngayBatDau: '2031-03-11', ngayKetThuc: '2031-12-31', luongCoBan: 15000000 });
    await chenCongNhieuNgay(nv.id, NGAY_T3);
    const bang = await lapBang(T3);
    const p = await layPhieu(bang.id, nv.id);
    expect(p.soNgayCongThucTe).toBe(21);
    // 297.000.000 / 21 = 14.142.857,142… → lưu 2 số lẻ; lương theo công chỉ làm tròn một lần (quyết định 2026-12-23)
    expect(p.luongCoBan).toBeCloseTo(14142857.14, 2);
    expect(p.khauTruBaoHiem).toBe(1485000);
  });

  test('[SL-G-13] Check-in 23:59 và 00:01 giờ Việt Nam (giả lập đồng hồ UTC) rơi đúng ngày theo giờ Việt Nam', async () => {
    const nvA = await taoNhanVien();
    const nvB = await taoNhanVien();
    datGio('2031-03-04T16:59:30Z'); // 23:59:30 ngày 04/03 giờ VN, 16:59 UTC
    const a = await gui('/chamCong/checkIn', await layToken(nvA.ten));
    expect([200, 201]).toContain(a.status);
    datGio('2031-03-04T17:01:00Z'); // 00:01 ngày 05/03 giờ VN, vẫn 04/03 theo UTC
    const b = await gui('/chamCong/checkIn', await layToken(nvB.ten));
    expect([200, 201]).toContain(b.status);
    const [[ccA]] = await pool.query('SELECT ngayChamCong, gioVao FROM banghichamcong WHERE nhanVienId = ?', [nvA.id]);
    const [[ccB]] = await pool.query('SELECT ngayChamCong, gioVao FROM banghichamcong WHERE nhanVienId = ?', [nvB.id]);
    expect(ccA.ngayChamCong).toBe('2031-03-04');
    expect(ccA.gioVao.slice(0, 5)).toBe('23:59');
    expect(ccB.ngayChamCong).toBe('2031-03-05');
    expect(ccB.gioVao.slice(0, 5)).toBe('00:01');
  });

  test('[SL-G-14] (đơn vị) KPI trọng số 33,33 × 3, điểm 9/8/7 → điểm tổng 8,00 (DECIMAL(4,2)), xếp loại TOT', async () => {
    const nv = await taoNhanVien();
    const kyId = await chen('kydanhgiakpi', {
      tenKyDanhGia: 'Kỳ KPI kịch bản SL',
      ngayBatDau: '2031-03-01',
      ngayKetThuc: '2031-03-31',
      trangThai: 'DANG_MO',
    });
    const phieuId = await chen('phieudanhgiakpi', { kyDanhGiaId: kyId, nhanVienId: nv.id, nguoiDanhGiaId: 3, trangThai: 'CHO_DUYET' });
    for (const diem of [9, 8, 7]) {
      const ctId = await chen('chitieukpi', {
        maChiTieu: maMoi('CTSL'),
        tenChiTieu: `Chỉ tiêu ${diem}`,
        trongSoMacDinh: 33.33,
        chucDanhPhongBanId: VT_PKT_PT,
      });
      await chen('chitietdanhgiakpi', { phieuDanhGiaKPIId: phieuId, chiTieuKPIId: ctId, trongSo: 33.33, diemNghiemThu: diem });
    }
    const diemTong = await kpiRepository.tinhDiemTongNghiemThu(phieuId);
    expect(diemTong).toBe(8);
    expect(xepLoaiTheoDiem(diemTong)).toBe('TOT');
  });
});

// ===================== G. Kịch bản mới (rà soát 2026-12-23) =====================
describe('SL — G. Kịch bản mới', () => {
  test('[SL-G-15] Lương 50.000.000: mức đóng chặn ở trần 46.800.000 → BH 4.914.000', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 50000000 });
    await chenCongNhieuNgay(nv.id, NGAY_T3);
    const bang = await lapBang(T3);
    expect((await layPhieu(bang.id, nv.id)).khauTruBaoHiem).toBe(4914000);
  });

  test('[SL-G-16] Chỉ 7/21 công (không công 14 ngày) → BH 0', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 15000000 });
    await chenCongNhieuNgay(nv.id, NGAY_T3.slice(0, 7));
    const bang = await lapBang(T3);
    const p = await layPhieu(bang.id, nv.id);
    expect(p.soNgayCongThucTe).toBe(7);
    expect(p.khauTruBaoHiem).toBe(0);
  });

  test('[SL-G-17] Chỉ có quyết định phạt 10tr vượt 30% thực trả → cắt ở 4.027.500, ghi nhật ký phần bị bỏ 5.972.500', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 15000000 });
    await chenCongNhieuNgay(nv.id, NGAY_T3);
    await chen('quyetdinhkhenthuongkyluat', {
      soQuyetDinh: maMoi('QDSL'),
      nhanVienId: nv.id,
      loaiQuyetDinh: 'KY_LUAT',
      tieuDe: 'Bồi thường kịch bản SL',
      soTien: 10000000,
      lyDo: 'Phạt vượt trần 30%',
      ngayBanHanh: '2031-03-20',
      nguoiKyDuyetId: 2,
    });
    const bang = await lapBang(T3);
    const p = await layPhieu(bang.id, nv.id);
    // Thực trả trước phạt = 15.000.000 − 1.575.000 − thuế 0 = 13.425.000; 30% = 4.027.500
    expect(p.thuongKPI).toBe(-4027500);
    expect(p.khauTruThueTNCN).toBe(0); // dưới giảm trừ 15,5tr (tính chất "phạt không giảm thu nhập chịu thuế" kiểm ở SL-G-05)
    const [nk] = await pool.query("SELECT chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = 'LAP_BANG_LUONG'", [maxId.nhatkyhethong]);
    expect(nk.length).toBe(1);
    expect(nk[0].chiTiet).toMatch(/bị bỏ/);
    expect(nk[0].chiTiet).toContain(`${nv.ma} 5972500`);
  });

  test('[SL-G-18] Thử việc 01–10/03 → chính thức từ 11/03: 14 ngày tính trên đoạn chính thức, mức đóng theo lương chính thức', async () => {
    const dsTv = NGAY_T3.filter((n) => n <= '2031-03-10'); // 6 ngày
    const dsCt = NGAY_T3.filter((n) => n >= '2031-03-11'); // 15 ngày
    const taoNv = async (soNgayChinhThuc) => {
      const nv = await taoNhanVien();
      await chenHopDong(nv.id, {
        loaiHopDong: 'THU_VIEC',
        ngayBatDau: '2031-03-01',
        ngayKetThuc: '2031-03-10',
        luongCoBan: 12000000,
        trangThai: 'DA_CHAM_DUT',
      });
      await chenHopDong(nv.id, { ngayBatDau: '2031-03-11', luongCoBan: 15000000 });
      await chenCongNhieuNgay(nv.id, [...dsTv, ...dsCt.slice(0, soNgayChinhThuc)]);
      return nv;
    };
    const nv8 = await taoNv(8); // 21 − 8 = 13 < 14 → đóng trên 15tr
    const nv7 = await taoNv(7); // 21 − 7 = 14 → không đóng
    const bang = await lapBang(T3);
    const p8 = await layPhieu(bang.id, nv8.id);
    expect(p8.soNgayCongThucTe).toBe(14);
    expect(p8.khauTruBaoHiem).toBe(1575000);
    expect((await layPhieu(bang.id, nv7.id)).khauTruBaoHiem).toBe(0);
  });

  test('[SL-G-19] OT đang CHO_DUYET_OT không được tính tiền', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 15000000 });
    for (const ngay of NGAY_T3)
      await chenCong(nv.id, ngay, 8, ngay === '2031-03-04' ? 2 : 0, ngay === '2031-03-04' ? 'CHO_DUYET_OT' : 'HOP_LE');
    const bang = await lapBang(T3);
    const p = await layPhieu(bang.id, nv.id);
    expect(p.soNgayCongThucTe).toBe(21);
    expect(p.luongLamThemOT).toBe(0);
  });

  test('[SL-G-20] Check-out 00:30 khi hôm qua còn mở → chốt 23:59 hôm qua kèm cảnh báo; check-out 06:01 → 409 chưa check-in', async () => {
    const nvA = await taoNhanVien();
    const nvB = await taoNhanVien();
    datGio('2031-03-04T01:00:00Z'); // 08:00 04/03 giờ VN
    expect([200, 201]).toContain((await gui('/chamCong/checkIn', await layToken(nvA.ten))).status);
    expect([200, 201]).toContain((await gui('/chamCong/checkIn', await layToken(nvB.ten))).status);

    datGio('2031-03-04T17:30:00Z'); // 00:30 05/03 giờ VN
    const ra = await gui('/chamCong/checkOut', await layToken(nvA.ten));
    expect(ra.status).toBe(200);
    expect(ra.body.data.ngayChamCong).toBe('2031-03-04');
    expect(ra.body.data.gioRa.slice(0, 5)).toBe('23:59');
    expect(ra.body.data.canhBao).toMatch(/23:59/);

    datGio('2031-03-04T23:01:00Z'); // 06:01 05/03 giờ VN
    const muon = await gui('/chamCong/checkOut', await layToken(nvB.ten));
    expect(muon.status).toBe(409);
    expect(muon.body.message).toMatch(/chưa check-in/i);
    const [[ccB]] = await pool.query('SELECT gioRa FROM banghichamcong WHERE nhanVienId = ?', [nvB.id]);
    expect(ccB.gioRa).toBeNull();
  });

  test('[SL-G-21] Nhân viên thử việc có KPI TOT → thưởng KPI 0; đối chứng chính thức TOT kỳ 1 tháng = 1.650.000', async () => {
    const kyId = await chen('kydanhgiakpi', {
      tenKyDanhGia: 'Kỳ KPI T3/2031',
      ngayBatDau: '2031-03-01',
      ngayKetThuc: '2031-03-31',
      trangThai: 'DA_DONG',
    });
    const nvTv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    await chenHopDong(nvTv.id, { loaiHopDong: 'THU_VIEC', ngayKetThuc: '2031-04-30', luongCoBan: 15000000 });
    const nvCt = await taoNhanVien();
    await chenHopDong(nvCt.id, { luongCoBan: 15000000 });
    for (const nv of [nvTv, nvCt]) {
      await chenCongNhieuNgay(nv.id, NGAY_T3);
      await chen('phieudanhgiakpi', {
        kyDanhGiaId: kyId,
        nhanVienId: nv.id,
        xepLoaiChung: 'TOT',
        nguoiDanhGiaId: 3,
        ngayNghiemThu: '2031-03-28 10:00:00',
        trangThai: 'DA_DUYET',
      });
    }
    const bang = await lapBang(T3);
    const pTv = await layPhieu(bang.id, nvTv.id);
    expect(pTv.thuongKPI).toBe(0);
    expect(Number(pTv.thuongKpi)).toBe(0);
    // 1,1 × 15.000.000 × 10% × 1 tháng
    expect((await layPhieu(bang.id, nvCt.id)).thuongKPI).toBe(1650000);
  });

  test('[SL-G-22] Hai đơn nửa ngày cùng ngày (có lương + không lương) → công 0,5; đơn nửa ngày thứ ba qua API → 409', async () => {
    // Phần công: INSERT đơn tháng 2031 rồi lập bảng
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 15000000 });
    await chenNghiPhep(nv.id, LOAI_PHEP_NAM, '2031-03-05', '2031-03-05', 0.5);
    await chenNghiPhep(nv.id, LOAI_KHONG_LUONG, '2031-03-05', '2031-03-05', 0.5);
    await chenCongNhieuNgay(
      nv.id,
      NGAY_T3.filter((n) => n !== '2031-03-05'),
    );
    const bang = await lapBang(T3);
    expect((await layPhieu(bang.id, nv.id)).soNgayCongThucTe).toBe(20.5);

    // Phần chặn: qua API (ngày gần "hôm nay" giả lập 15/06/2032)
    const nv2 = await taoNhanVien();
    const tk = await layToken(nv2.ten);
    const donNua = () =>
      gui('/donNghiPhep', tk, {
        loaiNghiPhepId: LOAI_KHONG_LUONG,
        ngayBatDau: '2032-06-17',
        ngayKetThuc: '2032-06-17',
        nuaNgay: true,
        lyDo: 'Nghỉ nửa ngày kiểm thử',
      });
    expect((await donNua()).status).toBe(201);
    expect((await donNua()).status).toBe(201);
    const thuBa = await donNua();
    expect(thuBa.status).toBe(409);
    const [[d]] = await pool.query('SELECT COUNT(*) AS c FROM dondexuatnghiphep WHERE nhanVienId = ?', [nv2.id]);
    expect(Number(d.c)).toBe(2);
  });
});

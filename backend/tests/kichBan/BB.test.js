// Kịch bản kiểm thử bất biến nghiệp vụ (docs/kich-ban-kiem-thu/BB.md), loại F.
// Mỗi bất biến là một câu SQL trả 0 dòng khi đúng (một số dòng kèm phần kiểm bằng JS).
// 1. Chạy mọi bất biến trên seed vừa dựng.
// 2. Dựng một hành trình hỗn hợp qua API rồi chạy lại toàn bộ bất biến:
//    - Nghỉ phép: năm cô lập 2031 (đơn chèn CHO_DUYET → quanly duyệt → HR hủy đã duyệt; một đơn giữ DA_DUYET).
//    - Lương + KTKL: tháng 2021-07 (API ký quyết định chặn ngày ban hành sau tháng hiện tại nên không dùng 2031 được;
//      2021 nằm trước toàn bộ dữ liệu seed nên vẫn cô lập).
//    - Điều chỉnh chấm công: 2021-06-15 (yêu cầu chèn sẵn, HR duyệt qua API).
//    - Hợp đồng: lập/gia hạn/điều chỉnh theo ngày hôm nay (API giới hạn ngày bắt đầu quanh hôm nay), rồi cho nghỉ việc.
// Dọn theo MAX(id) + đặt lại AUTO_INCREMENT trong afterAll/finally.
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const { demNgayCongChuan, tinhChiTietPhieu } = require('../../src/utils/tinhLuong');
const { laNgayNghiChung } = require('../../src/utils/ngayLe');
const { tinhSoNgayNghi } = require('../../src/utils/tinhNgayNghi');
const { ngayHomNay, ngayHomNayCong } = require('../../src/utils/ngayThang');

jest.setTimeout(120000);

const MAT_KHAU = 'MatKhau@123';
const NV = { giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5 };
const VT_PKT_PT = 5;
const LOAI_PHEP_NAM = 1;
const THANG_LUONG = '2021-07';
const LY_DO = 'Kịch bản bất biến';

const BANG_XOA = [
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
const gui = (duongDan, tk, body = {}) => goi('post', duongDan, tk).send(body);
async function guiOk(duongDan, tk, body, ma) {
  const res = await gui(duongDan, tk, body);
  if (res.status !== ma) throw new Error(`${duongDan} mong ${ma}, nhận ${res.status}: ${res.body.message}`);
  return res.body.data;
}

// ----- Dữ liệu tạm -----
const maMoi = (tienTo) => {
  dem += 1;
  return `${tienTo}${Date.now() % 1000000}${dem}`;
};
const chen = async (bang, dong) => (await pool.query(`INSERT INTO ${bang} SET ?`, [dong]))[0].insertId;

async function taoNhanVien(ghiDe = {}) {
  const ten = maMoi('kbbb');
  const nguoiDungId = await chen('nguoidung', { tenDangNhap: ten, email: `${ten}@qa.local`, matKhauMaHoa: hashMatKhau });
  await pool.query("INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = 'nhanVien'", [
    nguoiDungId,
  ]);
  const ma = maMoi('KBB');
  const id = await chen('nhanvien', {
    maNhanVien: ma,
    nguoiDungId,
    hoVaTen: 'Nhân viên kịch bản bất biến',
    gioiTinh: 'NAM',
    ngaySinh: '1991-03-03',
    chucDanhPhongBanId: VT_PKT_PT,
    ngayVaoLam: '2019-01-02',
    trangThaiLamViec: 'CHINH_THUC',
    ...ghiDe,
  });
  return { id, ma, nguoiDungId };
}

function chenDonPhep(nhanVienId, tu, den, trangThai = 'CHO_DUYET') {
  return chen('dondexuatnghiphep', {
    maDon: maMoi('KBBD'),
    nhanVienId,
    loaiNghiPhepId: LOAI_PHEP_NAM,
    ngayBatDau: tu,
    ngayKetThuc: den,
    soNgayNghi: tinhSoNgayNghi(tu, den, false),
    lyDo: LY_DO,
    trangThai,
    nguoiDuyetId: trangThai === 'CHO_DUYET' ? null : NV.quanly,
  });
}

async function donDuLieu() {
  for (const bang of BANG_XOA) {
    await pool.query(`DELETE FROM ${bang} WHERE id > ?`, [maxId[bang]]);
  }
  await pool.query('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [maxId.nguoidung]);
  for (const bang of BANG_NGUOI) await pool.query(`DELETE FROM ${bang} WHERE id > ?`, [maxId[bang]]);
  for (const bang of [...BANG_XOA, ...BANG_NGUOI]) await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
}

// ----- Bất biến -----
// HUY(x): hợp đồng hủy trước hiệu lực (hopDongRepository.js:10-14)
const HUY = (x) =>
  `(${x}.trangThai = 'DA_CHAM_DUT' AND ${x}.ngayKetThuc = ${x}.ngayBatDau AND EXISTS (SELECT 1 FROM lichsuhopdong l WHERE l.hopDongLaoDongId = ${x}.id AND l.hanhDong = 'CHAM_DUT' AND l.ngayKetThucMoi = ${x}.ngayBatDau AND DATE(l.ngayGhiNhan) < ${x}.ngayBatDau))`;

const SQL = {
  'BB-F-01': `WITH s AS (SELECT d.nhanVienId, YEAR(d.ngayBatDau) nam, SUM(d.soNgayNghi) tong FROM dondexuatnghiphep d JOIN loainghiphep l ON l.id = d.loaiNghiPhepId
      WHERE d.trangThai = 'DA_DUYET' AND l.truVaoQuyPhepNam = 1 GROUP BY d.nhanVienId, YEAR(d.ngayBatDau))
    SELECT q.nhanVienId, q.namHieuLuc FROM quyngayphep q LEFT JOIN s ON s.nhanVienId = q.nhanVienId AND s.nam = q.namHieuLuc WHERE q.soNgayDaNghi <> COALESCE(s.tong, 0)
    UNION ALL SELECT s.nhanVienId, s.nam FROM s LEFT JOIN quyngayphep q ON q.nhanVienId = s.nhanVienId AND q.namHieuLuc = s.nam WHERE q.id IS NULL`,
  'BB-F-02': 'SELECT id FROM quyngayphep WHERE soNgayDaNghi < 0 OR soNgayDaNghi > tongSoNgayPhep',
  'BB-F-03': `SELECT x.nhanVienId FROM hopdonglaodong x WHERE x.ngayBatDau <= CURDATE() AND (x.ngayKetThuc IS NULL OR x.ngayKetThuc >= CURDATE())
    AND NOT ${HUY('x')} GROUP BY x.nhanVienId HAVING COUNT(*) > 1`,
  'BB-F-04': `SELECT a.id, b.id AS id2 FROM hopdonglaodong a JOIN hopdonglaodong b ON b.nhanVienId = a.nhanVienId AND a.id < b.id
    AND a.ngayBatDau <= COALESCE(b.ngayKetThuc, '9999-12-31') AND b.ngayBatDau <= COALESCE(a.ngayKetThuc, '9999-12-31')
    WHERE NOT ${HUY('a')} AND NOT ${HUY('b')}`,
  'BB-F-05': `SELECT hd.id FROM hopdonglaodong hd WHERE (SELECT COUNT(*) FROM nhatkyhethong n
      WHERE n.hanhDong IN ('THEM_HOP_DONG','GIA_HAN_HOP_DONG','DIEU_CHINH_HOP_DONG','CHAM_DUT_HOP_DONG') AND n.chiTiet LIKE CONCAT(hd.maHopDong, ' (%'))
    > (SELECT COUNT(*) FROM lichsuhopdong l WHERE l.hopDongLaoDongId = hd.id)`,
  'BB-F-06': `SELECT bangTongHopLuongId AS a, nhanVienId AS b FROM phieuluongnhanvien GROUP BY 1, 2 HAVING COUNT(*) > 1
    UNION ALL SELECT thang, nam FROM bangtonghopluong GROUP BY 1, 2 HAVING COUNT(*) > 1`,
  'BB-F-08': `SELECT d.id FROM nhatkyhethong d JOIN nhatkyhethong s ON s.id > d.id
      AND s.hanhDong IN ('SUA_PHIEU_LUONG','TINH_LAI_BANG_LUONG','TINH_LAI_BANG_LUONG_KTKL') AND s.chiTiet LIKE CONCAT(d.chiTiet, '%')
    WHERE d.hanhDong = 'DUYET_BANG_LUONG'`,
  'BB-F-09': `SELECT id FROM dexuatkhenthuongkyluat WHERE (trangThai = 'DA_DUYET' AND (quyetDinhId IS NULL OR nguoiXuLyId IS NULL))
    OR (trangThai <> 'DA_DUYET' AND quyetDinhId IS NOT NULL)`,
  'BB-F-12': 'SELECT nhanVienId, ngayChamCong FROM banghichamcong GROUP BY 1, 2 HAVING COUNT(*) > 1',
  'BB-F-13': `SELECT y.id FROM yeucaudieuchinhchamcong y LEFT JOIN banghichamcong c ON c.id = y.banGhiChamCongId
    WHERE y.trangThai = 'DA_DUYET'
      AND NOT EXISTS (SELECT 1 FROM yeucaudieuchinhchamcong y2 WHERE y2.nhanVienId = y.nhanVienId AND y2.ngayCanDieuChinh = y.ngayCanDieuChinh AND y2.trangThai = 'DA_DUYET' AND y2.id > y.id)
      AND (c.id IS NULL OR c.nhanVienId <> y.nhanVienId OR c.ngayChamCong <> y.ngayCanDieuChinh
        OR (y.gioVaoDeXuat IS NOT NULL AND c.gioVao <> y.gioVaoDeXuat)
        OR (y.gioRaDeXuat IS NOT NULL AND (c.gioRa IS NULL OR c.gioRa <> y.gioRaDeXuat)))`,
  'BB-F-14': `SELECT p.id FROM phongban p JOIN nhanvien n ON n.id = p.truongBoPhanId WHERE n.trangThaiLamViec IN ('DA_NGHI_VIEC','TAM_NGHI')
    UNION ALL SELECT goc FROM (
      WITH RECURSIVE d AS (SELECT id goc, phongBanChaId cha, 1 sau FROM phongban WHERE phongBanChaId IS NOT NULL
        UNION ALL SELECT d.goc, p.phongBanChaId, d.sau + 1 FROM d JOIN phongban p ON p.id = d.cha WHERE p.phongBanChaId IS NOT NULL AND d.cha <> d.goc AND d.sau < 100)
      SELECT goc FROM d WHERE cha = goc) vong`,
  'BB-F-15': `SELECT c.id FROM chitietdanhgiakpi c JOIN phieudanhgiakpi p ON p.id = c.phieuDanhGiaKPIId
    WHERE c.trongSo <= 0 OR c.trongSo > 100 OR c.diemTuCham NOT BETWEEN 0 AND 10 OR c.diemNghiemThu NOT BETWEEN 0 AND 10
      OR (p.trangThai = 'DA_DUYET' AND c.diemNghiemThu IS NULL)
    UNION ALL SELECT id FROM phieudanhgiakpi p WHERE (p.trangThai = 'DA_DUYET' AND p.xepLoaiChung IS NULL)
      OR NOT EXISTS (SELECT 1 FROM chitietdanhgiakpi c WHERE c.phieuDanhGiaKPIId = p.id)`,
  'BB-F-16': `SELECT nd.id FROM nguoidung nd LEFT JOIN nguoidungvaitro v ON v.nguoiDungId = nd.id WHERE v.nguoiDungId IS NULL
    UNION ALL SELECT nguoiDungId FROM nhanvien WHERE nguoiDungId IS NOT NULL GROUP BY nguoiDungId HAVING COUNT(*) > 1`,
  'BB-F-17': `SELECT h.id FROM hopdonglaodong h JOIN nhanvien n ON n.id = h.nhanVienId
    WHERE n.trangThaiLamViec = 'DA_NGHI_VIEC' AND h.trangThai = 'HIEU_LUC' AND (h.ngayKetThuc IS NULL OR h.ngayKetThuc > CURDATE())`,
  'BB-F-18': `SELECT d.id FROM dexuatkhenthuongkyluat d JOIN quyetdinhkhenthuongkyluat q ON q.id = d.quyetDinhId
    WHERE q.nhanVienId <> d.nhanVienId OR q.loaiQuyetDinh <> d.loaiDeXuat OR q.soTien <> d.soTienDeXuat OR q.nguoiKyDuyetId <> d.nguoiXuLyId`,
  'BB-F-19': `SELECT id FROM dondexuatnghiphep WHERE (trangThai IN ('DA_DUYET','TU_CHOI') AND nguoiDuyetId IS NULL)
    OR (trangThai = 'CHO_DUYET' AND nguoiDuyetId IS NOT NULL)`,
  'BB-F-20': `SELECT a.id, b.id AS id2 FROM dondexuatnghiphep a JOIN dondexuatnghiphep b ON b.nhanVienId = a.nhanVienId AND a.id < b.id
      AND a.ngayBatDau <= b.ngayKetThuc AND b.ngayBatDau <= a.ngayKetThuc
    WHERE a.trangThai IN ('CHO_DUYET','DA_DUYET') AND b.trangThai IN ('CHO_DUYET','DA_DUYET')
      AND NOT (a.ngayBatDau = a.ngayKetThuc AND b.ngayBatDau = b.ngayKetThuc AND a.ngayBatDau = b.ngayBatDau
        AND a.soNgayNghi = 0.5 AND b.soNgayNghi = 0.5)
    UNION ALL SELECT nhanVienId, ngayBatDau FROM dondexuatnghiphep
      WHERE trangThai IN ('CHO_DUYET','DA_DUYET') AND ngayBatDau = ngayKetThuc GROUP BY nhanVienId, ngayBatDau HAVING SUM(soNgayNghi) > 1`,
  'BB-F-21': `SELECT p.id FROM phieuluongnhanvien p JOIN bangtonghopluong b ON b.id = p.bangTongHopLuongId JOIN nhanvien n ON n.id = p.nhanVienId
    WHERE n.ngayVaoLam > LAST_DAY(CONCAT(b.nam, '-', b.thang, '-01'))`,
  'BB-F-23': `SELECT n.id FROM nhanvien n JOIN nguoidung u ON u.id = n.nguoiDungId WHERE NOT EXISTS (
      SELECT 1 FROM nguoidungvaitro v JOIN vaitro r ON r.id = v.vaiTroId WHERE v.nguoiDungId = u.id AND r.maVaiTro = 'nhanVien')`,
};

const chay = async (sql) => (await pool.query(sql))[0];
const maThang = (thang, nam) => `${nam}-${String(thang).padStart(2, '0')}`;

// BB-F-07: tongChiPhiLuong = tổng tinhChiTietPhieu().tongThuNhap của các phiếu (luongService.js:207-219), sai số ≤ 0,5đ/phiếu
async function kiemTongChiPhi() {
  const lech = [];
  for (const b of await chay('SELECT id, thang, nam, tongChiPhiLuong FROM bangtonghopluong')) {
    const congChuan = demNgayCongChuan(maThang(b.thang, b.nam));
    const cacPhieu = (await pool.query('SELECT * FROM phieuluongnhanvien WHERE bangTongHopLuongId = ?', [b.id]))[0];
    if (!cacPhieu.length) continue;
    const tong = cacPhieu.reduce((s, p) => s + tinhChiTietPhieu(p, congChuan).tongThuNhap, 0);
    if (Math.abs(Number(b.tongChiPhiLuong) - tong) > cacPhieu.length * 0.5) lech.push({ bang: b.id, luu: b.tongChiPhiLuong, tinh: tong });
  }
  return lech;
}

// BB-F-21 (phần JS): thực lĩnh mọi phiếu ≥ 0
async function kiemThucLinh() {
  const cacPhieu = await chay(
    'SELECT p.*, b.thang, b.nam FROM phieuluongnhanvien p JOIN bangtonghopluong b ON b.id = p.bangTongHopLuongId',
  );
  return cacPhieu
    .map((p) => ({ id: p.id, thucLinh: tinhChiTietPhieu(p, demNgayCongChuan(maThang(p.thang, p.nam))).thucLinh }))
    .filter((p) => p.thucLinh < 0);
}

// BB-F-22: chấm công trong ngày làm việc thuộc đơn nghỉ cả ngày đã duyệt
async function kiemCongTrongNgayNghi() {
  const dong = await chay(`SELECT c.id, DATE_FORMAT(c.ngayChamCong, '%Y-%m-%d') AS ngay, d.id AS donId
    FROM banghichamcong c JOIN dondexuatnghiphep d ON d.nhanVienId = c.nhanVienId AND c.ngayChamCong BETWEEN d.ngayBatDau AND d.ngayKetThuc
    WHERE d.trangThai = 'DA_DUYET' AND d.soNgayNghi >= 1`);
  return dong.filter((x) => !laNgayNghiChung(x.ngay));
}

const BAT_BIEN = [
  ...Object.entries(SQL).map(([ma, sql]) => [ma, 'SQL trả 0 dòng', () => chay(sql)]),
  ['BB-F-07', 'tongChiPhiLuong khớp tổng thu nhập các phiếu', kiemTongChiPhi],
  ['BB-F-21', 'thực lĩnh mọi phiếu ≥ 0 (JS)', kiemThucLinh],
  ['BB-F-22', 'không chấm công trong ngày nghỉ cả ngày đã duyệt (JS, loại lễ)', kiemCongTrongNgayNghi],
].sort((a, b) => a[0].localeCompare(b[0]));

beforeAll(async () => {
  hashMatKhau = await bcrypt.hash(MAT_KHAU, 4);
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr']) token[ten] = await layToken(ten);
  for (const bang of [...BANG_XOA, ...BANG_NGUOI]) {
    const [[dong]] = await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`);
    maxId[bang] = Number(dong.m);
  }
});

afterAll(async () => {
  await donDuLieu();
  await pool.end();
});

// =====================================================================
describe('BB loại F: bất biến trên seed', () => {
  test.each(BAT_BIEN)('[%s] trên seed: %s', async (_ma, _ten, kiem) => {
    expect(await kiem()).toEqual([]);
  });
});

// =====================================================================
describe('BB loại F: phần JS riêng', () => {
  afterEach(donDuLieu);

  test('[BB-F-02] quỹ lệch (soNgayDaNghi = 0) rồi HR hủy đơn đã duyệt → 409, đơn và quỹ không đổi', async () => {
    const quyId = await chen('quyngayphep', { nhanVienId: NV.nhanvien, namHieuLuc: 2031, tongSoNgayPhep: 12, soNgayDaNghi: 0 });
    const donId = await chenDonPhep(NV.nhanvien, '2031-03-03', '2031-03-04', 'DA_DUYET');
    const [[mocNk]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong');
    const res = await gui(`/donNghiPhep/${donId}/huyDaDuyet`, token.hr, { lyDo: 'Nhân viên đi làm lại' });
    expect(res.status).toBe(409);
    const [[don]] = await pool.query('SELECT trangThai FROM dondexuatnghiphep WHERE id = ?', [donId]);
    const [[quy]] = await pool.query('SELECT soNgayDaNghi FROM quyngayphep WHERE id = ?', [quyId]);
    expect(don.trangThai).toBe('DA_DUYET');
    expect(Number(quy.soNgayDaNghi)).toBe(0);
    const [nk] = await pool.query("SELECT id FROM nhatkyhethong WHERE id > ? AND hanhDong = 'HUY_DON_NGHI_PHEP_DA_DUYET'", [mocNk.m]);
    expect(nk).toEqual([]);
  });

  test('[BB-F-23] Admin gửi danh sách vai trò bỏ nhanVien cho tài khoản có hồ sơ → vai trò nhanVien vẫn còn', async () => {
    const nv = await taoNhanVien();
    const res = await goi('put', `/nguoiDung/${nv.nguoiDungId}/vaiTro`, token.admin).send({ vaiTro: [] });
    expect(res.status).not.toBe(500);
    const [vt] = await pool.query('SELECT r.maVaiTro FROM nguoidungvaitro v JOIN vaitro r ON r.id = v.vaiTroId WHERE v.nguoiDungId = ?', [
      nv.nguoiDungId,
    ]);
    expect(vt.map((x) => x.maVaiTro)).toContain('nhanVien');
    expect(await chay(SQL['BB-F-23'])).toEqual([]);
  });
});

// =====================================================================
describe('BB loại F: sau hành trình hỗn hợp', () => {
  let mocNhatKy;
  const nhatKyMongDoi = [];

  beforeAll(async () => {
    mocNhatKy = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong'))[0][0].m;

    // --- Nghỉ phép 2031: duyệt, hủy đã duyệt, một đơn giữ DA_DUYET ---
    await chen('quyngayphep', { nhanVienId: NV.nhanvien, namHieuLuc: 2031, tongSoNgayPhep: 12, soNgayDaNghi: 0 });
    const don1 = await chenDonPhep(NV.nhanvien, '2031-03-10', '2031-03-11');
    const don2 = await chenDonPhep(NV.nhanvien, '2031-03-13', '2031-03-13');
    await guiOk(`/donNghiPhep/${don1}/duyet`, token.quanly, {}, 200);
    await guiOk(`/donNghiPhep/${don2}/duyet`, token.quanly, {}, 200);
    await guiOk(`/donNghiPhep/${don1}/huyDaDuyet`, token.hr, { lyDo: 'Nhân viên đi làm lại' }, 200);
    nhatKyMongDoi.push('DUYET_DON_NGHI_PHEP', 'HUY_DON_NGHI_PHEP_DA_DUYET');

    // --- Điều chỉnh chấm công 2021-06-15, HR duyệt ---
    const nvCong = await taoNhanVien();
    const ycId = await chen('yeucaudieuchinhchamcong', {
      nhanVienId: nvCong.id,
      ngayCanDieuChinh: '2021-06-15',
      gioVaoDeXuat: '08:00:00',
      gioRaDeXuat: '17:00:00',
      lyDoGiaiTrinh: LY_DO,
    });
    await guiOk(`/dieuChinhCong/${ycId}/duyet`, token.hr, {}, 200);
    nhatKyMongDoi.push('DUYET_DIEU_CHINH_CONG');

    // --- Lương + KTKL tháng 2021-07 ---
    const nvLuong = await taoNhanVien();
    await chen('hopdonglaodong', {
      maHopDong: maMoi('HDBB'),
      nhanVienId: nvLuong.id,
      loaiHopDong: 'XAC_DINH_THOI_HAN',
      ngayBatDau: '2021-01-01',
      ngayKetThuc: '2021-12-31',
      luongCoBan: 20000000,
      mucPhuCap: 1000000,
      trangThai: 'HIEU_LUC',
    });
    for (const ngay of ['2021-07-01', '2021-07-02']) {
      await chen('banghichamcong', {
        nhanVienId: nvLuong.id,
        ngayChamCong: ngay,
        gioVao: '08:00:00',
        gioRa: '17:00:00',
        soGioLamThucTe: 8,
        soGioLamThemOT: 0,
        trangThai: 'HOP_LE',
      });
    }
    await chen('nhatkyhethong', { nguoiDungId: 4, hanhDong: 'CHOT_CONG_THANG', chiTiet: THANG_LUONG });
    const bang = await guiOk('/bangLuong', token.hr, { thang: THANG_LUONG }, 201);
    nhatKyMongDoi.push('LAP_BANG_LUONG');

    const taoVaKy = async () => {
      const dx = await guiOk(
        '/deXuatKhenThuongKyLuat',
        token.quanly,
        { nhanVienId: nvLuong.id, loaiDeXuat: 'KHEN_THUONG', tieuDe: 'Khen thưởng bất biến', lyDo: LY_DO, soTienDeXuat: 1000000 },
        201,
      );
      const trinh = await gui(`/deXuatKhenThuongKyLuat/${dx.id}/trinhKy`, token.hr, { nguoiKyDuyetId: NV.giamdoc });
      expect([200, 201]).toContain(trinh.status);
      const xem = (await goi('get', `/deXuatKhenThuongKyLuat/${dx.id}`, token.giamdoc)).body.data;
      const bodyKy = {
        ngayCapNhat: xem.ngayCapNhat,
        soTienDaXem: xem.soTienDeXuat,
        tieuDeDaXem: xem.tieuDe,
        loaiDeXuatDaXem: xem.loaiDeXuat,
        ngayBanHanh: '2021-07-15',
      };
      return { dx, bodyKy, ky: await gui(`/deXuatKhenThuongKyLuat/${dx.id}/ky`, token.giamdoc, bodyKy) };
    };
    const lan1 = await taoVaKy();
    expect(lan1.ky.status).toBe(201);
    nhatKyMongDoi.push('KY_QUYET_DINH_KTKL');

    // BB-F-10: tính lại bảng BAN_NHAP chưa sửa tay giữ nguyên thuongKPI; ký lại cùng đề xuất → 409
    const docThuong = async () =>
      // So theo nhân viên: "Tính lại" sinh lại phiếu nên id phiếu đổi
      (
        await pool.query('SELECT nhanVienId, thuongKPI FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? ORDER BY nhanVienId', [bang.id])
      )[0].map((p) => [p.nhanVienId, Number(p.thuongKPI)]);
    const thuongTruoc = await docThuong();
    expect(thuongTruoc.some(([, t]) => t > 0)).toBe(true);
    await guiOk(`/bangLuong/${bang.id}/tinhLai`, token.hr, {}, 200);
    nhatKyMongDoi.push('TINH_LAI_BANG_LUONG');
    expect(await docThuong()).toEqual(thuongTruoc);
    expect((await gui(`/deXuatKhenThuongKyLuat/${lan1.dx.id}/ky`, token.giamdoc, lan1.bodyKy)).status).toBe(409);

    await guiOk(`/bangLuong/${bang.id}/guiDuyet`, token.hr, {}, 200);
    nhatKyMongDoi.push('GUI_DUYET_BANG_LUONG');
    // Bảng đã rời BAN_NHAP: ký quyết định mới của tháng đó phải bị chặn
    const lan2 = await taoVaKy();
    expect(lan2.ky.status).toBe(409);
    await guiOk(`/bangLuong/${bang.id}/duyet`, token.giamdoc, {}, 200);
    nhatKyMongDoi.push('DUYET_BANG_LUONG');
    // Sau duyệt không còn tính lại được
    expect([409, 400]).toContain((await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr)).status);

    // --- Hợp đồng: lập, gia hạn, điều chỉnh, rồi cho nghỉ việc ---
    const nvHd = await taoNhanVien();
    const hd = await guiOk(
      '/hopDong',
      token.hr,
      {
        nhanVienId: nvHd.id,
        loaiHopDong: 'XAC_DINH_THOI_HAN',
        ngayBatDau: ngayHomNay(),
        ngayKetThuc: ngayHomNayCong(300),
        luongCoBan: 15000000,
        mucPhuCap: 500000,
      },
      201,
    );
    await guiOk(`/hopDong/${hd.id}/giaHan`, token.hr, { ngayKetThucMoi: ngayHomNayCong(400) }, 200);
    await guiOk(`/hopDong/${hd.id}/dieuChinh`, token.hr, { luongCoBan: 16000000, lyDo: LY_DO }, 200);
    nhatKyMongDoi.push('THEM_HOP_DONG', 'GIA_HAN_HOP_DONG', 'DIEU_CHINH_HOP_DONG');
    await guiOk(`/nhanVien/${nvHd.id}/doiTrangThai`, token.hr, { trangThaiLamViec: 'DA_NGHI_VIEC', lyDo: LY_DO }, 200);
    nhatKyMongDoi.push('DOI_TRANG_THAI_LAM_VIEC', 'KHOA_TAI_KHOAN_NGHI_VIEC');
  });

  test.each(BAT_BIEN)('[%s] sau hành trình: %s', async (_ma, _ten, kiem) => {
    expect(await kiem()).toEqual([]);
  });

  test('[BB-F-11] mỗi thao tác nhạy cảm của hành trình có nhật ký đúng hanhDong, đủ IP và thời gian', async () => {
    const [dong] = await pool.query('SELECT hanhDong, diaChiIP, thoiGianTao FROM nhatkyhethong WHERE id > ? AND hanhDong IN (?)', [
      mocNhatKy,
      nhatKyMongDoi,
    ]);
    const thieu = nhatKyMongDoi.filter((hd) => !dong.some((d) => d.hanhDong === hd && d.diaChiIP && d.thoiGianTao));
    expect(thieu).toEqual([]);
  });
});

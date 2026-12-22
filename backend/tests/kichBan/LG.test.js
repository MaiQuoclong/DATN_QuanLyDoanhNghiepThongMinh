// Kịch bản kiểm thử module Lương (docs/kich-ban-kiem-thu/LG.md), loại B, C, D.
// Tài khoản seed (mật khẩu MatKhau@123): NV0001 admin, NV0002 giamdoc, NV0003 quanly, NV0004 hr,
// NV0005 nhanvien, NV0007 hr2, NV0008 giamdoc2, NV0009 quanly2.
// Dùng năm 2021 (trước dữ liệu seed) để cách ly hoàn toàn; afterEach xóa mọi dòng mới theo MAX(id) và đặt lại AUTO_INCREMENT.
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const nhatKyRepository = require('../../src/repositories/nhatKyRepository');
const { MA_LOI } = require('../../src/utils/maLoi');

jest.setTimeout(60000);

const MAT_KHAU = 'MatKhau@123';
const VT_PKT_PT = 5; // Lập trình viên - PKT-PT
const THANG = '2021-06'; // 22 ngày công chuẩn (T2-T6, 01/06..30/06/2021)
const HAN_CHO_SONG_SONG = 30000;

const BANG_XOA = [
  'phieuluongnhanvien',
  'bangtonghopluong',
  'quyetdinhkhenthuongkyluat',
  'phieudanhgiakpi',
  'kydanhgiakpi',
  'dondexuatnghiphep',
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
const sua = (duongDan, tk, body = {}) => goi('patch', duongDan, tk).send(body);
const xoa = (duongDan, tk) => goi('delete', duongDan, tk);

function choToiDa(viec) {
  let hen;
  const hetGio = new Promise((_, tuChoi) => {
    hen = setTimeout(() => tuChoi(new Error('Quá hạn chưa có đủ phản hồi (backend treo?)')), HAN_CHO_SONG_SONG);
  });
  return Promise.race([viec, hetGio]).finally(() => clearTimeout(hen));
}
const maTrangThai = (cacRes) => cacRes.map((r) => r.status).sort();

// ----- Dữ liệu tạm -----
const maMoi = (tienTo) => {
  dem += 1;
  return `${tienTo}${Date.now() % 1000000}${dem}`;
};
const chen = async (bang, dong) => (await pool.query(`INSERT INTO ${bang} SET ?`, [dong]))[0].insertId;

async function taoTaiKhoan(vaiTro = ['nhanVien']) {
  const ten = maMoi('kblg');
  const id = await chen('nguoidung', { tenDangNhap: ten, email: `${ten}@qa.local`, matKhauMaHoa: hashMatKhau });
  await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro IN (?)', [id, vaiTro]);
  return { id, ten };
}

async function taoNhanVien({ vaiTro = ['nhanVien'], coToken = false, ...ghiDe } = {}) {
  const tk = await taoTaiKhoan(vaiTro);
  const ma = maMoi('KBL');
  const id = await chen('nhanvien', {
    maNhanVien: ma,
    nguoiDungId: tk.id,
    hoVaTen: 'Nhân viên kịch bản lương',
    gioiTinh: 'NAM',
    ngaySinh: '1992-05-10',
    chucDanhPhongBanId: VT_PKT_PT,
    ngayVaoLam: '2020-01-02',
    trangThaiLamViec: 'CHINH_THUC',
    ...ghiDe,
  });
  return { id, ma, nguoiDungId: tk.id, tk: coToken ? await layToken(tk.ten) : null };
}

function chenHopDong(nhanVienId, ghiDe = {}) {
  return chen('hopdonglaodong', {
    maHopDong: maMoi('HDLG'),
    nhanVienId,
    loaiHopDong: 'XAC_DINH_THOI_HAN',
    ngayBatDau: '2021-01-01',
    ngayKetThuc: '2021-12-31',
    luongCoBan: 22000000,
    mucPhuCap: 2200000,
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

function chenNghiPhep(nhanVienId, loaiNghiPhepId, ngayBatDau, ngayKetThuc, soNgayNghi, trangThai = 'DA_DUYET') {
  return chen('dondexuatnghiphep', {
    maDon: maMoi('DNP'),
    nhanVienId,
    loaiNghiPhepId,
    ngayBatDau,
    ngayKetThuc,
    soNgayNghi,
    lyDo: 'Nghỉ phép kịch bản lương',
    trangThai,
    nguoiDuyetId: 3,
  });
}

async function chotCong(thang = THANG) {
  await chen('nhatkyhethong', { nguoiDungId: 4, hanhDong: 'CHOT_CONG_THANG', chiTiet: thang });
}

async function lapBang(thang = THANG, tk = token.hr) {
  const res = await gui('/bangLuong', tk, { thang });
  if (res.status !== 201) throw new Error(`Lập bảng ${thang} lỗi ${res.status}: ${res.body.message}`);
  return res.body.data;
}

async function layPhieuCuaNv(bangId, nhanVienId) {
  const [[dong]] = await pool.query('SELECT * FROM phieuluongnhanvien WHERE bangTongHopLuongId = ? AND nhanVienId = ?', [
    bangId,
    nhanVienId,
  ]);
  return dong;
}

async function layNhatKyMoi(hanhDong) {
  const [rows] = await pool.query('SELECT * FROM nhatkyhethong WHERE id > ? AND hanhDong = ? ORDER BY id DESC', [
    maxId.nhatkyhethong,
    hanhDong,
  ]);
  return rows;
}

beforeAll(async () => {
  hashMatKhau = await bcrypt.hash(MAT_KHAU, 4);
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien', 'hr2', 'giamdoc2']) {
    token[ten] = await layToken(ten);
  }
  for (const bang of [...BANG_XOA, ...BANG_NGUOI]) {
    const [[dong]] = await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`);
    maxId[bang] = Number(dong.m);
  }
});

afterEach(async () => {
  jest.restoreAllMocks();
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
  await pool.end();
});

// ===================== B. Phạm vi dữ liệu / IDOR =====================
describe('LG — B. Phạm vi dữ liệu / IDOR', () => {
  test('[LG-B-01] HR và Giám đốc xem danh sách, chi tiết, báo cáo, xuất Excel không lộ trường nhạy cảm', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    for (const tk of [token.hr, token.giamdoc]) {
      const ds = await lay('/bangLuong', tk);
      expect(ds.status).toBe(200);
      const ct = await lay(`/bangLuong/${bang.id}`, tk);
      expect(ct.status).toBe(200);
      const chuoiCt = JSON.stringify(ct.body);
      expect(chuoiCt).not.toMatch(/matKhauMaHoa|soTaiKhoanNganHang|tenNganHang/);
      const bc = await lay('/bangLuong/baoCao?nam=2021', tk);
      expect(bc.status).toBe(200);
      const ex = await lay(`/bangLuong/${bang.id}/xuatExcel`, tk);
      expect(ex.status).toBe(200);
      expect(ex.text).not.toMatch(/soTaiKhoanNganHang|matKhauMaHoa/);
    }
  });

  test('[LG-B-02] quanLy, Admin, nhanVien bị chặn 403 SAI_VAI_TRO trên mọi route bảng lương và sửa phiếu', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const phieu = await layPhieuCuaNv(bang.id, 3);
    for (const tk of [token.quanly, token.admin, token.nhanvien]) {
      for (const res of [
        await lay('/bangLuong', tk),
        await lay(`/bangLuong/${bang.id}`, tk),
        await lay('/bangLuong/baoCao?nam=2021', tk),
        await lay(`/bangLuong/${bang.id}/xuatExcel`, tk),
        await gui('/bangLuong', tk, { thang: '2021-05' }),
        await gui(`/bangLuong/${bang.id}/tinhLai`, tk),
        await gui(`/bangLuong/${bang.id}/guiDuyet`, tk),
        await gui(`/bangLuong/${bang.id}/thuHoi`, tk, { lyDo: 'Thu hồi thử quyền' }),
        await gui(`/bangLuong/${bang.id}/duyet`, tk),
        await gui(`/bangLuong/${bang.id}/traLai`, tk, { lyDo: 'Trả lại thử quyền' }),
        await xoa(`/bangLuong/${bang.id}`, tk),
        await sua(`/phieuLuong/${phieu.id}`, tk, { thuongKPI: 999999 }),
      ]) {
        expect(res.status).toBe(403);
        expect(res.body.maLoi).toBe(MA_LOI.SAI_VAI_TRO);
      }
    }
  });

  test('[LG-B-03] /phieuLuong/cuaToi chỉ trả phiếu DA_DUYET của chính mình và bỏ qua ?nhanVienId', async () => {
    await chotCong('2024-07');
    await chotCong('2024-08');
    await chotCong('2024-09');
    const bNhap = await lapBang('2024-07');
    const bCho = await lapBang('2024-08');
    await gui(`/bangLuong/${bCho.id}/guiDuyet`, token.hr);
    const bDuyet = await lapBang('2024-09');
    await gui(`/bangLuong/${bDuyet.id}/guiDuyet`, token.hr);
    await gui(`/bangLuong/${bDuyet.id}/duyet`, token.giamdoc);

    for (const [vai, nvId] of [
      ['nhanvien', 5],
      ['quanly', 3],
      ['admin', 1],
    ]) {
      const res = await lay('/phieuLuong/cuaToi?nam=2024&nhanVienId=2', token[vai]);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].bangTongHopLuongId).toBe(bDuyet.id);
      expect(res.body.data[0].nhanVienId).toBe(nvId);
      expect(res.body.data.some((p) => p.bangTongHopLuongId === bNhap.id || p.bangTongHopLuongId === bCho.id)).toBe(false);
    }
  });

  test('[LG-B-04] GET /phieuLuong/:id: chính chủ xem được DA_DUYET kèm chiTietCong; nháp và phiếu người khác đều 404 giống id không tồn tại', async () => {
    await chotCong('2024-08');
    await chotCong('2024-09');
    const bNhap = await lapBang('2024-08');
    const bDuyet = await lapBang('2024-09');
    await gui(`/bangLuong/${bDuyet.id}/guiDuyet`, token.hr);
    await gui(`/bangLuong/${bDuyet.id}/duyet`, token.giamdoc);

    const pNv5Duyet = await layPhieuCuaNv(bDuyet.id, 5);
    const pNv5Nhap = await layPhieuCuaNv(bNhap.id, 5);
    const pNv3Duyet = await layPhieuCuaNv(bDuyet.id, 3);

    const xemCuaMinh = await lay(`/phieuLuong/${pNv5Duyet.id}`, token.nhanvien);
    expect(xemCuaMinh.status).toBe(200);
    expect(xemCuaMinh.body.data.chiTietCong).toBeDefined();

    const khongTonTai = await lay('/phieuLuong/999999', token.nhanvien);
    expect(khongTonTai.status).toBe(404);

    // Nháp của chính mình -> 404 giống không tồn tại
    const xemNhap = await lay(`/phieuLuong/${pNv5Nhap.id}`, token.nhanvien);
    expect(xemNhap.status).toBe(404);
    expect(xemNhap.body.message).toBe(khongTonTai.body.message);

    // Phiếu người khác (kể cả quanly xem NV cùng phòng PKT-PT là NV5, hoặc admin xem NV5) -> 404
    for (const [tk, phieuId] of [
      [token.nhanvien, pNv3Duyet.id],
      [token.quanly, pNv5Duyet.id],
      [token.admin, pNv5Duyet.id],
    ]) {
      const r = await lay(`/phieuLuong/${phieuId}`, tk);
      expect(r.status).toBe(404);
      expect(r.body.message).toBe(khongTonTai.body.message);
    }
  });

  test('[LG-B-05] HR và Giám đốc xem được GET /phieuLuong/:id của người khác ở mọi trạng thái kèm chiTietCong và tách thưởng', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const phieu = await layPhieuCuaNv(bang.id, 3);
    for (const tk of [token.hr, token.giamdoc]) {
      const res = await lay(`/phieuLuong/${phieu.id}`, tk);
      expect(res.status).toBe(200);
      expect(res.body.data.chiTietCong).toBeDefined();
      expect(res.body.data.thuongKpi).toBeDefined();
      expect(res.body.data.thuongPhatKhac).toBeDefined();
    }
  });

  test('[LG-B-06] HR không được tự sửa phiếu lương của chính mình (403 không có maLoi)', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const phieuHr = await layPhieuCuaNv(bang.id, 4);
    const res = await sua(`/phieuLuong/${phieuHr.id}`, token.hr, { thuongKPI: 5000000 });
    expect(res.status).toBe(403);
    expect(res.body.maLoi).toBeUndefined();
    const sau = await layPhieuCuaNv(bang.id, 4);
    expect(Number(sau.thuongKPI)).toBe(Number(phieuHr.thuongKPI));
  });

  test('[LG-B-07] Tài khoản kiêm HR + giamDoc không được tự duyệt hoặc trả lại bảng do mình lập', async () => {
    const kiem = await taoNhanVien({ vaiTro: ['HR', 'giamDoc'], coToken: true });
    await chotCong(THANG);
    const bang = await lapBang(THANG, kiem.tk);
    await gui(`/bangLuong/${bang.id}/guiDuyet`, kiem.tk);

    const duyet = await gui(`/bangLuong/${bang.id}/duyet`, kiem.tk);
    expect(duyet.status).toBe(403);
    expect(duyet.body.maLoi).toBeUndefined();

    const tra = await gui(`/bangLuong/${bang.id}/traLai`, kiem.tk, { lyDo: 'Tự trả lại bảng mình lập' });
    expect(tra.status).toBe(403);
    expect(tra.body.maLoi).toBeUndefined();
  });

  test('[LG-B-08] Tài khoản kiêm HR + giamDoc sửa phiếu / tính lại / gửi duyệt bảng của HR khác → bị chặn duyệt, chuông không đếm, duocDuyet=false', async () => {
    const kiem = await taoNhanVien({ vaiTro: ['HR', 'giamDoc'], coToken: true });
    await chotCong(THANG);
    const bang = await lapBang(THANG, token.hr);
    const phieuNv3 = await layPhieuCuaNv(bang.id, 3);
    expect((await sua(`/phieuLuong/${phieuNv3.id}`, kiem.tk, { thuongKPI: 100000 })).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr)).status).toBe(200);

    const ct = await lay(`/bangLuong/${bang.id}`, kiem.tk);
    expect(ct.status).toBe(200);
    expect(ct.body.data.bangLuong.duocDuyet).toBe(false);

    const chuong = await lay('/viecCanChuY', kiem.tk);
    expect(chuong.status).toBe(200);
    expect(chuong.body.data.theoLoai.BANG_LUONG_CHO_DUYET).toBe(0);

    const duyet = await gui(`/bangLuong/${bang.id}/duyet`, kiem.tk);
    expect(duyet.status).toBe(403);
    expect(duyet.body.maLoi).toBeUndefined();
  });

  test('[LG-B-09] Tài khoản HR/giamDoc không có hồ sơ nhân viên (nhanVienId=null): đọc 200, phieuCuaToi [], ghi 403', async () => {
    const tkKoHoSo = await taoTaiKhoan(['HR', 'giamDoc']);
    const jwt = await layToken(tkKoHoSo.ten);
    expect((await lay('/bangLuong', jwt)).status).toBe(200);
    const cuaToi = await lay('/phieuLuong/cuaToi', jwt);
    expect(cuaToi.status).toBe(200);
    expect(cuaToi.body.data).toEqual([]);

    await chotCong(THANG);
    const lap = await gui('/bangLuong', jwt, { thang: THANG });
    expect(lap.status).toBe(403);
    expect(lap.body.message).toMatch(/chưa có hồ sơ/i);
  });

  test('[LG-B-10] Xuất Excel trả Cache-Control: no-store, ghi nhật ký XUAT_EXCEL_BANG_LUONG; Admin không thấy chiTiet nhạy cảm', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const ex = await lay(`/bangLuong/${bang.id}/xuatExcel`, token.hr);
    expect(ex.status).toBe(200);
    expect(ex.headers['cache-control']).toMatch(/no-store/i);
    const nk = await layNhatKyMoi('XUAT_EXCEL_BANG_LUONG');
    expect(nk.length).toBe(1);

    const nkAdmin = await lay('/nhatKyHeThong?hanhDong=XUAT_EXCEL_BANG_LUONG', token.admin);
    expect(nkAdmin.status).toBe(200);
    const dongMoi = nkAdmin.body.data.items.find((d) => d.id === nk[0].id);
    expect(dongMoi).toBeDefined();
    expect(dongMoi.chiTiet).not.toContain(bang.maBangLuong);
    expect(dongMoi.chiTiet).toMatch(/Ẩn chi tiết nhạy cảm/i);
  });

  test('[LG-B-11] PATCH /phieuLuong/:id bỏ qua trường ngoài whitelist (luongCoBan, nhanVienId, bangTongHopLuongId)', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const phieu = await layPhieuCuaNv(bang.id, 3);

    // Chỉ gửi trường lạ -> 400 KHONG_CO_THAY_DOI
    const chiLa = await sua(`/phieuLuong/${phieu.id}`, token.hr, { luongCoBan: 99000000, nhanVienId: 2, bangTongHopLuongId: 999 });
    expect(chiLa.status).toBe(400);
    expect(chiLa.body.maLoi).toBe(MA_LOI.KHONG_CO_THAY_DOI);

    // Kèm trường hợp lệ -> chỉ sửa trường hợp lệ, giữ nguyên luongCoBan/nhanVienId
    const kemHopLe = await sua(`/phieuLuong/${phieu.id}`, token.hr, { luongCoBan: 99000000, thuongKPI: 250000 });
    expect(kemHopLe.status).toBe(200);
    const sau = await layPhieuCuaNv(bang.id, 3);
    expect(Number(sau.luongCoBan)).toBe(Number(phieu.luongCoBan));
    expect(Number(sau.nhanVienId)).toBe(3);
    expect(Number(sau.thuongKPI)).toBe(250000);
  });
});

// ===================== C. Trạng thái & ca biên =====================
describe('LG — C. Trạng thái & ca biên', () => {
  test('[LG-C-01] Lập bảng chặn 409 khi tháng hiện tại/tương lai, chưa chốt công, đã có bảng, hoặc không có NV đủ điều kiện', async () => {
    const homNay = new Date();
    const thangNay = `${homNay.getFullYear()}-${String(homNay.getMonth() + 1).padStart(2, '0')}`;
    expect((await gui('/bangLuong', token.hr, { thang: thangNay })).status).toBe(409);
    expect((await gui('/bangLuong', token.hr, { thang: '2099-01' })).status).toBe(409);

    // Chưa chốt công
    expect((await gui('/bangLuong', token.hr, { thang: '2021-03' })).status).toBe(409);

    // Đã chốt nhưng không có HĐ nào năm 2005
    await chotCong('2005-01');
    expect((await gui('/bangLuong', token.hr, { thang: '2005-01' })).status).toBe(409);

    // Trùng tháng đã có bảng
    await chotCong(THANG);
    await lapBang(THANG);
    expect((await gui('/bangLuong', token.hr, { thang: THANG })).status).toBe(409);
  });

  test('[LG-C-02] Lập bảng tháng quá khứ đã chốt tạo BAN_NHAP, mã BLYYYY-MM, gồm NV nghỉ việc có thưởng trong tháng, ghi LAP_BANG_LUONG', async () => {
    const nvNghi = await taoNhanVien({ trangThaiLamViec: 'DA_NGHI_VIEC' });
    await chenHopDong(nvNghi.id, { ngayBatDau: '2020-01-01', ngayKetThuc: '2021-05-31', trangThai: 'DA_CHAM_DUT', luongCoBan: 15000000 });
    await chen('quyetdinhkhenthuongkyluat', {
      soQuyetDinh: maMoi('QDLG'),
      nhanVienId: nvNghi.id,
      loaiQuyetDinh: 'KHEN_THUONG',
      tieuDe: 'Thưởng quyết toán',
      soTien: 2000000,
      lyDo: 'Hoàn thành bàn giao nghỉ việc',
      ngayBanHanh: '2021-06-10',
      nguoiKyDuyetId: 2,
    });
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    expect(bang.trangThai).toBe('BAN_NHAP');
    expect(bang.maBangLuong).toBe('BL2021-06');

    const pNghi = await layPhieuCuaNv(bang.id, nvNghi.id);
    expect(pNghi).toBeTruthy();
    expect(Number(pNghi.soNgayCongThucTe)).toBe(0);
    expect(Number(pNghi.thuongKPI)).toBe(2000000);

    const nk = await layNhatKyMoi('LAP_BANG_LUONG');
    expect(nk.length).toBe(1);
    expect(nk[0].diaChiIP).toBeTruthy();
  });

  test('[LG-C-03] Quy đổi công (<2h=0, 4h=0.5, 8h=1), nghỉ có/không lương, nửa ngày, OT 150%/200%/300%, bỏ CHO_DUYET_OT', async () => {
    // 2021-09 có 20 ngày công chuẩn (22 ngày T2-T6 trừ lễ 01/09 và 02/09)
    const thangLe = '2021-09';
    const nv = await taoNhanVien();
    // Lương 20.000.000 / 20 công chuẩn -> 1.000.000/ngày, 125.000/giờ
    await chenHopDong(nv.id, { luongCoBan: 20000000, mucPhuCap: 0 });
    // Ngày thường: <2h (0 công), 4h (0.5 công), 8h + 2h OT thường (150%), 8h + 2h CHO_DUYET_OT (bị bỏ OT, chỉ tính 1 công)
    await chenCong(nv.id, '2021-09-06', 1.5, 0, 'KHONG_HOP_LE');
    await chenCong(nv.id, '2021-09-07', 4, 0, 'HOP_LE');
    await chenCong(nv.id, '2021-09-08', 8, 2, 'HOP_LE');
    await chenCong(nv.id, '2021-09-09', 8, 2, 'CHO_DUYET_OT');
    // Cuối tuần 2021-09-04 (Thứ 7): 0 công, 2h OT (200%)
    await chenCong(nv.id, '2021-09-04', 0, 2, 'HOP_LE');
    // Ngày lễ 2021-09-02 (Quốc khánh): 1 công + 2h OT (300%)
    await chenCong(nv.id, '2021-09-02', 8, 2, 'HOP_LE');
    // Nghỉ phép năm (loai 1, có lương) 1 ngày + nửa ngày (0.5)
    await chenNghiPhep(nv.id, 1, '2021-09-10', '2021-09-10', 1);
    await chenNghiPhep(nv.id, 1, '2021-09-13', '2021-09-13', 0.5);
    // Nghỉ việc tang (loại 4, CÓ lương theo seed) 1 ngày -> 1 công
    await chenNghiPhep(nv.id, 4, '2021-09-14', '2021-09-14', 1);

    await chotCong(thangLe);
    const bang = await lapBang(thangLe);
    const p = await layPhieuCuaNv(bang.id, nv.id);
    // Tổng công = 06/09: 0 + 07/09: 0.5 + 08/09: 1 + 09/09: 1 + 10/09: 1 + 13/09: 0.5 + 14/09 (tang có lương): 1 = 5.0
    // (Thứ 7 04/09 và lễ 02/09 không thuộc công chuẩn nên không cộng công, chỉ tính OT)
    expect(Number(p.soNgayCongThucTe)).toBe(5);
    // Lương OT = 125.000 * (2*1.5 + 2*2.0 + 2*3.0) = 125.000 * (3 + 4 + 6) = 1.625.000
    expect(Number(p.luongLamThemOT)).toBe(1625000);
  });

  test('[LG-C-04] Chuyển thử việc → chính thức giữa tháng có OT cả 2 giai đoạn: tách lương công, phụ cấp, OT và BHXH riêng đoạn chính thức', async () => {
    const nv = await taoNhanVien();
    // 2021-06: 22 công chuẩn. GĐ1 thử việc 01..15/06 (11 ngày làm việc, lương 11tr -> 500k/ngày, 62.5k/h, phụ cấp 1.1tr)
    await chenHopDong(nv.id, {
      loaiHopDong: 'THU_VIEC',
      ngayBatDau: '2021-06-01',
      ngayKetThuc: '2021-06-15',
      luongCoBan: 11000000,
      mucPhuCap: 1100000,
      trangThai: 'DA_CHAM_DUT',
    });
    // GĐ2 chính thức 16..30/06 (11 ngày làm việc, lương 22tr -> 1tr/ngày, 125k/h, phụ cấp 2.2tr)
    await chenHopDong(nv.id, {
      loaiHopDong: 'XAC_DINH_THOI_HAN',
      ngayBatDau: '2021-06-16',
      ngayKetThuc: '2021-12-31',
      luongCoBan: 22000000,
      mucPhuCap: 2200000,
      trangThai: 'HIEU_LUC',
    });
    // Đi làm 10 ngày ở GĐ1 (01..14/06, ngày 01 có 2h OT thường) + 10 ngày ở GĐ2 (16..29/06, ngày 16 có 2h OT thường)
    const ngayGd1 = ['01', '02', '03', '04', '07', '08', '09', '10', '11', '14'];
    const ngayGd2 = ['16', '17', '18', '21', '22', '23', '24', '25', '28', '29'];
    for (const d of ngayGd1) await chenCong(nv.id, `2021-06-${d}`, 8, d === '01' ? 2 : 0);
    for (const d of ngayGd2) await chenCong(nv.id, `2021-06-${d}`, 8, d === '16' ? 2 : 0);

    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const p = await layPhieuCuaNv(bang.id, nv.id);

    expect(Number(p.soNgayCongThucTe)).toBe(20);
    // Lương công = 10*500k + 10*1tr = 15.000.000 -> luongCoBan quy đổi trên phiếu = 15tr * 22 / 20 = 16.500.000
    expect(Math.round((Number(p.luongCoBan) * Number(p.soNgayCongThucTe)) / 22)).toBe(15000000);
    // Phụ cấp = 1.1tr * 10/22 + 2.2tr * 10/22 = 500.000 + 1.000.000 = 1.500.000
    expect(Number(p.tongPhuCap)).toBe(1500000);
    // OT = 62.5k * 2 * 1.5 + 125k * 2 * 1.5 = 187.500 + 375.000 = 562.500
    expect(Number(p.luongLamThemOT)).toBe(562500);
    // BHXH: đoạn chính thức làm 10/22 ngày -> nghỉ 12 ngày < 14 -> đóng BH trên lương chính thức 22tr * 10.5% = 2.310.000
    expect(Number(p.khauTruBaoHiem)).toBe(2310000);
  });

  test('[LG-C-05] Bảo hiểm: thử việc = 0; chính thức nghỉ ≥ 14 ngày không lương = 0; lương > trần 46.8tr bị chặn ở trần', async () => {
    const nvTv = await taoNhanVien({ trangThaiLamViec: 'THU_VIEC' });
    await chenHopDong(nvTv.id, { loaiHopDong: 'THU_VIEC', luongCoBan: 20000000, mucPhuCap: 0 });
    const nvNghi14 = await taoNhanVien();
    await chenHopDong(nvNghi14.id, { luongCoBan: 20000000, mucPhuCap: 0 });
    const nvTran = await taoNhanVien();
    await chenHopDong(nvTran.id, { luongCoBan: 60000000, mucPhuCap: 0 });

    const ngayLam = [
      '01',
      '02',
      '03',
      '04',
      '07',
      '08',
      '09',
      '10',
      '11',
      '14',
      '15',
      '16',
      '17',
      '18',
      '21',
      '22',
      '23',
      '24',
      '25',
      '28',
    ];
    for (const d of ngayLam) {
      await chenCong(nvTv.id, `2021-06-${d}`, 8, 0);
      await chenCong(nvTran.id, `2021-06-${d}`, 8, 0);
    }
    // nvNghi14 chỉ đi làm 8 ngày -> nghỉ 22 - 8 = 14 ngày >= 14 -> BH = 0
    for (const d of ngayLam.slice(0, 8)) await chenCong(nvNghi14.id, `2021-06-${d}`, 8, 0);

    await chotCong(THANG);
    const bang = await lapBang(THANG);

    expect(Number((await layPhieuCuaNv(bang.id, nvTv.id)).khauTruBaoHiem)).toBe(0);
    expect(Number((await layPhieuCuaNv(bang.id, nvNghi14.id)).khauTruBaoHiem)).toBe(0);
    // Trần 46.800.000 * 10.5% = 4.914.000
    expect(Number((await layPhieuCuaNv(bang.id, nvTran.id)).khauTruBaoHiem)).toBe(4914000);
  });

  test('[LG-C-06] Thuế TNCN lũy tiến khớp tính tay: miễn phần chênh OT, khấu trừ bồi thường âm không làm giảm thu nhập chịu thuế', async () => {
    const nv = await taoNhanVien();
    // 2021-06: 22 công chuẩn. Lương 22tr (1tr/ngày, 125k/h), đi làm đủ 22 công + 4h OT cuối tuần (200%) + kỷ luật bồi thường 1tr
    await chenHopDong(nv.id, { luongCoBan: 22000000, mucPhuCap: 0 });
    const ngayThang = [
      '01',
      '02',
      '03',
      '04',
      '07',
      '08',
      '09',
      '10',
      '11',
      '14',
      '15',
      '16',
      '17',
      '18',
      '21',
      '22',
      '23',
      '24',
      '25',
      '28',
      '29',
      '30',
    ];
    for (const d of ngayThang) await chenCong(nv.id, `2021-06-${d}`, 8, 0);
    await chenCong(nv.id, '2021-06-05', 0, 4, 'HOP_LE'); // T7: 4h * 125k * 200% = 1.000.000 (miễn thuế 500.000)
    await chen('quyetdinhkhenthuongkyluat', {
      soQuyetDinh: maMoi('QDKL'),
      nhanVienId: nv.id,
      loaiQuyetDinh: 'KY_LUAT',
      tieuDe: 'Bồi thường thiết bị',
      soTien: 1000000,
      lyDo: 'Làm hỏng thiết bị kiểm thử',
      ngayBanHanh: '2021-06-15',
      nguoiKyDuyetId: 2,
    });

    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const p = await layPhieuCuaNv(bang.id, nv.id);

    // Tự tính tay:
    // Lương công = 22.000.000, OT = 1.000.000 (miễn thuế = 500.000), BH = 22tr * 10.5% = 2.310.000
    // Thu nhập chịu thuế (không trừ khoản bồi thường -1tr) = 22.000.000 + 1.000.000 - 500.000 = 22.500.000
    // Thu nhập tính thuế = 22.500.000 - 2.310.000 - 11.000.000 = 9.190.000
    // Bậc 1 (5tr * 5% = 250.000) + Bậc 2 (4.190.000 * 10% = 419.000) = 669.000
    expect(Number(p.luongLamThemOT)).toBe(1000000);
    expect(Number(p.khauTruBaoHiem)).toBe(2310000);
    expect(Number(p.khauTruThueTNCN)).toBe(669000);
    expect(Number(p.thuongKPI)).toBe(-1000000);
  });

  test('[LG-C-07] Khấu trừ bồi thường vượt 30% thực trả: lập bảng tự cắt về 30% và ghi nhật ký; sửa phiếu nhập âm vượt 30% bị chặn 400', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 11000000, mucPhuCap: 0 });
    for (const d of [
      '01',
      '02',
      '03',
      '04',
      '07',
      '08',
      '09',
      '10',
      '11',
      '14',
      '15',
      '16',
      '17',
      '18',
      '21',
      '22',
      '23',
      '24',
      '25',
      '28',
      '29',
      '30',
    ]) {
      await chenCong(nv.id, `2021-06-${d}`, 8, 0);
    }
    // Thực trả trước khấu trừ = 11.000.000 - 1.155.000 (BH) - 0 (thuế) = 9.845.000 -> 30% = 2.953.500
    await chen('quyetdinhkhenthuongkyluat', {
      soQuyetDinh: maMoi('QDKL30'),
      nhanVienId: nv.id,
      loaiQuyetDinh: 'KY_LUAT',
      tieuDe: 'Bồi thường lớn',
      soTien: 5000000,
      lyDo: 'Bồi thường vượt trần 30%',
      ngayBanHanh: '2021-06-15',
      nguoiKyDuyetId: 2,
    });

    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const p = await layPhieuCuaNv(bang.id, nv.id);
    expect(Number(p.thuongKPI)).toBe(-2953500);

    const nk = await layNhatKyMoi('LAP_BANG_LUONG');
    expect(nk[0].chiTiet).toMatch(/30%|cắt|bỏ/i);

    // HR sửa tay phiếu nhập âm vượt 30% -> 400
    const suaVuot = await sua(`/phieuLuong/${p.id}`, token.hr, { thuongKPI: -4000000 });
    expect(suaVuot.status).toBe(400);
    expect(suaVuot.body.message).toMatch(/30%/);
  });

  test('[LG-C-08] Tách thưởng KPI nghiệm thu trong tháng + quyết định khen thưởng/kỷ luật trong tháng', async () => {
    const nv = await taoNhanVien();
    await chenHopDong(nv.id, { luongCoBan: 20000000, mucPhuCap: 0 });
    const kyId = await chen('kydanhgiakpi', {
      tenKyDanhGia: 'Kỳ KPI T6/2021',
      ngayBatDau: '2021-06-01',
      ngayKetThuc: '2021-06-30',
      trangThai: 'DA_DONG',
    });
    // Xếp loại KHA (hệ số 1.0 * 10% * 1 tháng * 20tr = 2.000.000)
    await chen('phieudanhgiakpi', {
      kyDanhGiaId: kyId,
      nhanVienId: nv.id,
      xepLoaiChung: 'KHA',
      nguoiDanhGiaId: 3,
      ngayNghiemThu: '2021-06-28 10:00:00',
      trangThai: 'DA_DUYET',
    });
    await chen('quyetdinhkhenthuongkyluat', {
      soQuyetDinh: maMoi('QDKT'),
      nhanVienId: nv.id,
      loaiQuyetDinh: 'KHEN_THUONG',
      tieuDe: 'Thưởng sáng kiến',
      soTien: 1500000,
      lyDo: 'Sáng kiến cải tiến',
      ngayBanHanh: '2021-06-20',
      nguoiKyDuyetId: 2,
    });

    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const p = await layPhieuCuaNv(bang.id, nv.id);
    const ct = await lay(`/phieuLuong/${p.id}`, token.hr);
    expect(ct.status).toBe(200);
    expect(Number(ct.body.data.thuongKpi)).toBe(2000000);
    expect(Number(ct.body.data.thuongPhatKhac)).toBe(1500000);
    expect(Number(ct.body.data.thuongKPI)).toBe(3500000);
    expect(ct.body.data.cacQuyetDinhKtkl.length).toBe(1);
  });

  test('[LG-C-09] Sửa phiếu nháp đổi ngày công (1 HĐ và 2 HĐ thử việc → chính thức) & sửa tay thuế TNCN cập nhật tongChiPhiLuong và ghi nhật ký', async () => {
    const nv1 = await taoNhanVien();
    await chenHopDong(nv1.id, { luongCoBan: 22000000, mucPhuCap: 2200000 });
    for (const d of ['01', '02', '03', '04', '07', '08', '09', '10', '11', '14']) await chenCong(nv1.id, `2021-06-${d}`, 8, 0);

    // NV2 có 2 HĐ trong tháng: thử việc 01..15/06 (5 công) -> chính thức 16..30/06 (4 công, nghỉ >= 14 ngày -> BHXH = 0)
    const nv2 = await taoNhanVien();
    await chenHopDong(nv2.id, {
      loaiHopDong: 'THU_VIEC',
      ngayBatDau: '2021-06-01',
      ngayKetThuc: '2021-06-15',
      luongCoBan: 17000000,
      mucPhuCap: 0,
      trangThai: 'DA_CHAM_DUT',
    });
    await chenHopDong(nv2.id, {
      loaiHopDong: 'XAC_DINH_THOI_HAN',
      ngayBatDau: '2021-06-16',
      ngayKetThuc: '2021-12-31',
      luongCoBan: 20000000,
      mucPhuCap: 0,
      trangThai: 'HIEU_LUC',
    });
    for (const d of ['01', '02', '03', '04', '07', '16', '17', '18', '21']) await chenCong(nv2.id, `2021-06-${d}`, 8, 0);

    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const tongTruoc = Number(bang.tongChiPhiLuong);
    const p1 = await layPhieuCuaNv(bang.id, nv1.id);
    const p2 = await layPhieuCuaNv(bang.id, nv2.id);

    // Đổi công NV1 từ 10 lên 20 và sửa tay thuế = 0
    const kq = await sua(`/phieuLuong/${p1.id}`, token.hr, { soNgayCongThucTe: 20, khauTruThueTNCN: 0 });
    expect(kq.status).toBe(200);
    expect(Number(kq.body.data.soNgayCongThucTe)).toBe(20);
    expect(Number(kq.body.data.tongPhuCap)).toBe(2000000);
    expect(Number(kq.body.data.khauTruThueTNCN)).toBe(0);

    // Đổi công NV2 (2 HĐ) từ 9 xuống 8.5 -> không gộp công thử việc vào BHXH (BH vẫn = 0)
    const kq2 = await sua(`/phieuLuong/${p2.id}`, token.hr, { soNgayCongThucTe: 8.5 });
    expect(kq2.status).toBe(200);
    expect(Number(kq2.body.data.khauTruBaoHiem)).toBe(0);

    const ctBang = await lay(`/bangLuong/${bang.id}`, token.hr);
    expect(Number(ctBang.body.data.bangLuong.tongChiPhiLuong)).toBeGreaterThan(tongTruoc);
    expect((await layNhatKyMoi('SUA_PHIEU_LUONG')).length).toBe(2);
  });

  test('[LG-C-10] PATCH /phieuLuong/:id validation: bước công 0.3, âm, > công chuẩn, tiền âm/3 thập phân, thực lĩnh âm, không đổi gì trả KHONG_CO_THAY_DOI', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const p = await layPhieuCuaNv(bang.id, 3);

    for (const body of [
      { soNgayCongThucTe: 10.3 },
      { soNgayCongThucTe: -1 },
      { soNgayCongThucTe: 23 },
      { luongLamThemOT: -100 },
      { tongPhuCap: -50 },
      { khauTruBaoHiem: -10 },
      { khauTruThueTNCN: -10 },
      { luongLamThemOT: 100.123 },
      { khauTruBaoHiem: 999999999 }, // thực lĩnh âm
    ]) {
      const r = await sua(`/phieuLuong/${p.id}`, token.hr, body);
      expect(r.status).toBe(400);
    }

    // Gửi đúng giá trị hiện có -> 400 KHONG_CO_THAY_DOI (L6)
    const khongDoi = await sua(`/phieuLuong/${p.id}`, token.hr, { soNgayCongThucTe: Number(p.soNgayCongThucTe) });
    expect(khongDoi.status).toBe(400);
    expect(khongDoi.body.maLoi).toBe(MA_LOI.KHONG_CO_THAY_DOI);
  });

  test('[LG-C-11] Không thể sửa phiếu khi bảng đang CHO_DUYET hoặc DA_DUYET (409)', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const p = await layPhieuCuaNv(bang.id, 3);
    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    expect((await sua(`/phieuLuong/${p.id}`, token.hr, { thuongKPI: 500000 })).status).toBe(409);

    await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc);
    expect((await sua(`/phieuLuong/${p.id}`, token.hr, { thuongKPI: 500000 })).status).toBe(409);
  });

  test('[LG-C-12] Tính lại bảng nháp xóa chỉnh tay về gốc và ghi nhật ký; trạng thái khác trả 409', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const p = await layPhieuCuaNv(bang.id, 3);
    await sua(`/phieuLuong/${p.id}`, token.hr, { thuongKPI: 777000 });
    expect(Number((await layPhieuCuaNv(bang.id, 3)).thuongKPI)).toBe(777000);

    const tl = await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr);
    expect(tl.status).toBe(200);
    expect(Number((await layPhieuCuaNv(bang.id, 3)).thuongKPI)).toBe(Number(p.thuongKPI));
    expect((await layNhatKyMoi('TINH_LAI_BANG_LUONG')).length).toBe(1);

    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    expect((await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr)).status).toBe(409);
    await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc);
    expect((await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr)).status).toBe(409);
  });

  test('[LG-C-13] Xóa bảng nháp cascade xóa phiếu và lập lại được; CHO_DUYET/DA_DUYET trả 409', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    expect((await xoa(`/bangLuong/${bang.id}`, token.hr)).status).toBe(200);
    expect((await layNhatKyMoi('XOA_BANG_LUONG')).length).toBe(1);
    const [[demPhieu]] = await pool.query('SELECT COUNT(*) AS c FROM phieuluongnhanvien WHERE bangTongHopLuongId = ?', [bang.id]);
    expect(Number(demPhieu.c)).toBe(0);

    // Lập lại cùng tháng thành công
    const bang2 = await lapBang(THANG);
    await gui(`/bangLuong/${bang2.id}/guiDuyet`, token.hr);
    expect((await xoa(`/bangLuong/${bang2.id}`, token.hr)).status).toBe(409);
    await gui(`/bangLuong/${bang2.id}/duyet`, token.giamdoc);
    expect((await xoa(`/bangLuong/${bang2.id}`, token.hr)).status).toBe(409);
  });

  test('[LG-C-14] Gửi duyệt chặn 409 khi hợp đồng bị sửa sau lần tính bảng; tính lại xong gửi duyệt 200', async () => {
    const nv = await taoNhanVien();
    const hdId = await chenHopDong(nv.id, {
      loaiHopDong: 'KHONG_XAC_DINH_THOI_HAN',
      ngayKetThuc: null,
      luongCoBan: 18000000,
      mucPhuCap: 1000000,
    });
    await chotCong(THANG);
    const bang = await lapBang(THANG);

    // Sửa lương hợp đồng qua API thật sau khi lập bảng -> tạo lịch sử DIEU_CHINH + nhật ký sau mốc lập bảng
    const suaHd = await gui(`/hopDong/${hdId}/dieuChinh`, token.hr, { luongCoBan: 20000000, lyDo: 'Điều chỉnh lương kịch bản LG-C-14' });
    expect(suaHd.status).toBe(200);
    const guiCu = await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    expect(guiCu.status).toBe(409);
    expect(guiCu.body.message).toMatch(/Tính lại/i);

    // Tính lại -> gửi duyệt thành công
    expect((await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr)).status).toBe(200);
    const guiOk = await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    expect(guiOk.status).toBe(200);
    expect(guiOk.body.data.trangThai).toBe('CHO_DUYET');
    expect((await layNhatKyMoi('GUI_DUYET_BANG_LUONG')).length).toBe(1);
    expect((await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr)).status).toBe(409);
  });

  test('[LG-C-15] Thu hồi bảng CHO_DUYET bắt buộc lý do ≥ 5 ký tự, ghi nhật ký kèm lý do; BAN_NHAP/DA_DUYET trả 409', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    // BAN_NHAP -> 409
    expect((await gui(`/bangLuong/${bang.id}/thuHoi`, token.hr, { lyDo: 'Thử thu hồi khi nháp' })).status).toBe(409);

    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    // Thiếu hoặc ngắn lý do -> 400
    expect((await gui(`/bangLuong/${bang.id}/thuHoi`, token.hr, {})).status).toBe(400);
    expect((await gui(`/bangLuong/${bang.id}/thuHoi`, token.hr, { lyDo: 'abc' })).status).toBe(400);

    // Hợp lệ -> 200 BAN_NHAP + nhật ký có lý do
    const ok = await gui(`/bangLuong/${bang.id}/thuHoi`, token.hr, { lyDo: 'Bổ sung quyết định khen thưởng tháng 6' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.trangThai).toBe('BAN_NHAP');
    const nk = await layNhatKyMoi('THU_HOI_BANG_LUONG');
    expect(nk.length).toBe(1);
    expect(nk[0].chiTiet).toContain('Bổ sung quyết định khen thưởng tháng 6');
    // Admin thuần không được đọc chi tiết lý do thu hồi bảng lương
    const nkAdmin = await lay('/nhatKyHeThong?hanhDong=THU_HOI_BANG_LUONG', token.admin);
    const dongAdmin = nkAdmin.body.data.items.find((d) => d.id === nk[0].id);
    expect(dongAdmin.chiTiet).not.toContain('Bổ sung quyết định khen thưởng tháng 6');
    expect(dongAdmin.chiTiet).toMatch(/Ẩn chi tiết nhạy cảm/i);

    // Gửi duyệt rồi duyệt xong -> thu hồi trả 409
    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc);
    expect((await gui(`/bangLuong/${bang.id}/thuHoi`, token.hr, { lyDo: 'Thử thu hồi bảng đã duyệt' })).status).toBe(409);
  });

  test('[LG-C-16] Giám đốc duyệt bảng CHO_DUYET -> DA_DUYET, công bố cho NV; chặn nếu HĐ cũ hoặc sai trạng thái', async () => {
    const nv = await taoNhanVien();
    const hdId = await chenHopDong(nv.id, { loaiHopDong: 'KHONG_XAC_DINH_THOI_HAN', ngayKetThuc: null });
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    expect((await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc)).status).toBe(409);

    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    // Sửa HĐ qua API thật sau khi đã gửi duyệt -> chặn duyệt 409
    expect((await gui(`/hopDong/${hdId}/dieuChinh`, token.hr, { luongCoBan: 25000000, lyDo: 'Sửa lương khi chờ duyệt' })).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc)).status).toBe(409);

    // Thu hồi -> tính lại -> gửi lại -> duyệt 200
    expect((await gui(`/bangLuong/${bang.id}/thuHoi`, token.hr, { lyDo: 'Thu hồi tính lại sau khi sửa HĐ' })).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr)).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr)).status).toBe(200);
    const ok = await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc);
    expect(ok.status).toBe(200);
    expect(ok.body.data.trangThai).toBe('DA_DUYET');
    expect(ok.body.data.nguoiDuyetId).toBe(2);
    expect((await layNhatKyMoi('DUYET_BANG_LUONG')).length).toBe(1);
    expect((await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc)).status).toBe(409);
  });

  test('[LG-C-17] Giám đốc trả lại: thiếu/ngắn lý do 400; hợp lệ 200 BAN_NHAP + hiện lyDoTraLaiGanNhat; xóa lập lại thì về null', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);

    expect((await gui(`/bangLuong/${bang.id}/traLai`, token.giamdoc, {})).status).toBe(400);
    expect((await gui(`/bangLuong/${bang.id}/traLai`, token.giamdoc, { lyDo: 'sai' })).status).toBe(400);

    const tra = await gui(`/bangLuong/${bang.id}/traLai`, token.giamdoc, { lyDo: 'Kiểm tra lại phụ cấp phòng kỹ thuật' });
    expect(tra.status).toBe(200);
    expect(tra.body.data.trangThai).toBe('BAN_NHAP');
    expect(tra.body.data.nguoiDuyetId).toBeNull();

    const ct1 = await lay(`/bangLuong/${bang.id}`, token.hr);
    expect(ct1.body.data.bangLuong.lyDoTraLaiGanNhat).toBe('Kiểm tra lại phụ cấp phòng kỹ thuật');

    await xoa(`/bangLuong/${bang.id}`, token.hr);
    const bangMoi = await lapBang(THANG);
    const ct2 = await lay(`/bangLuong/${bangMoi.id}`, token.hr);
    expect(ct2.body.data.bangLuong.lyDoTraLaiGanNhat).toBeNull();
  });

  test('[LG-C-18] Đồng thời: 2 HR lập bảng cùng tháng -> đúng một 201, một 409', async () => {
    await chotCong(THANG);
    const kq = await choToiDa(Promise.all([gui('/bangLuong', token.hr, { thang: THANG }), gui('/bangLuong', token.hr2, { thang: THANG })]));
    expect(maTrangThai(kq)).toEqual([201, 409]);
  });

  test('[LG-C-19] Đồng thời trên CHO_DUYET: duyệt vs trả lại, duyệt vs thu hồi -> đúng một 200, một 409', async () => {
    await chotCong('2021-05');
    const b1 = await lapBang('2021-05');
    await gui(`/bangLuong/${b1.id}/guiDuyet`, token.hr);
    const kq1 = await choToiDa(
      Promise.all([
        gui(`/bangLuong/${b1.id}/duyet`, token.giamdoc),
        gui(`/bangLuong/${b1.id}/traLai`, token.giamdoc2, { lyDo: 'Trả lại song song kiểm tra' }),
      ]),
    );
    expect(maTrangThai(kq1)).toEqual([200, 409]);

    await chotCong('2021-06');
    const b2 = await lapBang('2021-06');
    await gui(`/bangLuong/${b2.id}/guiDuyet`, token.hr);
    const kq2 = await choToiDa(
      Promise.all([
        gui(`/bangLuong/${b2.id}/duyet`, token.giamdoc),
        gui(`/bangLuong/${b2.id}/thuHoi`, token.hr, { lyDo: 'Thu hồi song song kiểm tra' }),
      ]),
    );
    expect(maTrangThai(kq2)).toEqual([200, 409]);
  });

  test('[LG-C-20] Đồng thời trên BAN_NHAP: sửa phiếu và gửi duyệt chạy tuần tự theo khóa bảng, không lọt sửa sau khi CHO_DUYET', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const p = await layPhieuCuaNv(bang.id, 3);
    const kq = await choToiDa(
      Promise.all([sua(`/phieuLuong/${p.id}`, token.hr, { thuongKPI: 123000 }), gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr2)]),
    );
    const [rSua, rGui] = kq;
    expect(rGui.status).toBe(200);
    expect([200, 409]).toContain(rSua.status);
    const sau = await layPhieuCuaNv(bang.id, 3);
    if (rSua.status === 409) expect(Number(sau.thuongKPI)).toBe(Number(p.thuongKPI));
    else expect(Number(sau.thuongKPI)).toBe(123000);
  });

  test('[LG-C-21] Lỗi ghi nhật ký rollback hoàn toàn DB ở lapBang, tinhLaiBang, guiDuyet, thuHoiBang, duyetBang, suaPhieu', async () => {
    await chotCong(THANG);
    const giaLoi = () => jest.spyOn(nhatKyRepository, 'themNhatKy').mockRejectedValueOnce(new Error('Lỗi nhật ký giả lập'));

    // 1. lapBang
    giaLoi();
    expect((await gui('/bangLuong', token.hr, { thang: THANG })).status).toBe(500);
    expect((await lay('/bangLuong?nam=2021', token.hr)).body.data.length).toBe(0);

    // Lập thật để test các thao tác tiếp theo
    const bang = await lapBang(THANG);
    const p = await layPhieuCuaNv(bang.id, 3);

    // 2. suaPhieu
    giaLoi();
    expect((await sua(`/phieuLuong/${p.id}`, token.hr, { thuongKPI: 999000 })).status).toBe(500);
    expect(Number((await layPhieuCuaNv(bang.id, 3)).thuongKPI)).toBe(Number(p.thuongKPI));

    // 3. tinhLaiBang
    await sua(`/phieuLuong/${p.id}`, token.hr, { thuongKPI: 555000 });
    giaLoi();
    expect((await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr)).status).toBe(500);
    expect(Number((await layPhieuCuaNv(bang.id, 3)).thuongKPI)).toBe(555000);

    // 4. guiDuyet
    giaLoi();
    expect((await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr)).status).toBe(500);
    expect((await lay(`/bangLuong/${bang.id}`, token.hr)).body.data.bangLuong.trangThai).toBe('BAN_NHAP');

    // Gửi thật -> 5. thuHoiBang
    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    giaLoi();
    expect((await gui(`/bangLuong/${bang.id}/thuHoi`, token.hr, { lyDo: 'Kiểm tra rollback thu hồi' })).status).toBe(500);
    expect((await lay(`/bangLuong/${bang.id}`, token.hr)).body.data.bangLuong.trangThai).toBe('CHO_DUYET');

    // 6. duyetBang
    giaLoi();
    expect((await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc)).status).toBe(500);
    expect((await lay(`/bangLuong/${bang.id}`, token.hr)).body.data.bangLuong.trangThai).toBe('CHO_DUYET');
  });

  test('[LG-C-22] Báo cáo quỹ lương chỉ tính bảng DA_DUYET; tổng theoThang và theoPhongBan khớp tongNam', async () => {
    await chotCong('2021-04');
    await chotCong('2021-05');
    await chotCong('2021-06');
    await lapBang('2021-04'); // BAN_NHAP
    const bCho = await lapBang('2021-05');
    await gui(`/bangLuong/${bCho.id}/guiDuyet`, token.hr); // CHO_DUYET
    const bDuyet = await lapBang('2021-06');
    await gui(`/bangLuong/${bDuyet.id}/guiDuyet`, token.hr);
    await gui(`/bangLuong/${bDuyet.id}/duyet`, token.giamdoc); // DA_DUYET

    const bc = await lay('/bangLuong/baoCao?nam=2021', token.giamdoc);
    expect(bc.status).toBe(200);
    const { tongNam, theoThang, theoPhongBan } = bc.body.data;
    expect(theoThang.length).toBe(1);
    expect(theoThang[0].thang).toBe(6);
    const tongTheoThang = theoThang.reduce((s, t) => s + Number(t.tongThuNhap), 0);
    const tongTheoPb = theoPhongBan.reduce((s, p) => s + Number(p.tongThuNhap), 0);
    expect(Math.round(tongTheoThang)).toBe(Math.round(tongNam));
    expect(Math.round(tongTheoPb)).toBe(Math.round(tongNam));
  });

  test('[LG-C-23] Xuất Excel CSV có UTF-8 BOM, đủ 18 cột và vô hiệu hóa công thức (CSV injection)', async () => {
    const nv = await taoNhanVien({ hoVaTen: '=SUM(A1:A10)' });
    await chenHopDong(nv.id);
    await chotCong(THANG);
    const bang = await lapBang(THANG);

    const ex = await lay(`/bangLuong/${bang.id}/xuatExcel`, token.hr);
    expect(ex.status).toBe(200);
    expect(ex.text.startsWith('\uFEFF')).toBe(true);
    const dong = ex.text
      .replace(/^\uFEFF/, '')
      .trim()
      .split(/\r?\n/);
    expect(dong[0].split(',').length).toBe(18);
    expect(ex.text).toContain("'=SUM(A1:A10)");
  });

  test('[LG-C-24] Tham số sai / biên trả 400 hoặc 404, không bao giờ 500', async () => {
    for (const url of [
      '/bangLuong/abc',
      '/bangLuong/0',
      '/bangLuong/2147483648',
      '/bangLuong?nam=1999',
      '/bangLuong?nam=2101',
      '/bangLuong?nam=abc',
      '/bangLuong?trangThai=PENDING',
      '/bangLuong/baoCao?nam=1999',
      '/bangLuong/1?tuKhoa=a&tuKhoa=b',
    ]) {
      expect((await lay(url, token.hr)).status).toBe(400);
    }
    expect((await lay('/bangLuong/999999', token.hr)).status).toBe(404);
    expect((await gui('/bangLuong', token.hr, { thang: '2020-13' })).status).toBe(400);
    expect((await gui('/bangLuong', token.hr, { thang: '0000-01' })).status).toBe(400);
  });

  test('[LG-C-25] Chuông BANG_LUONG_CHO_DUYET của Giám đốc tăng khi gửi duyệt và về 0 khi thu hồi / trả lại / duyệt', async () => {
    const demChuong = async () => {
      const r = await lay('/viecCanChuY', token.giamdoc);
      return r.body.data.theoLoai?.BANG_LUONG_CHO_DUYET ?? 0;
    };
    const goc = await demChuong();
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    expect(await demChuong()).toBe(goc);

    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    expect(await demChuong()).toBe(goc + 1);

    await gui(`/bangLuong/${bang.id}/thuHoi`, token.hr, { lyDo: 'Thu hồi kiểm tra chuông' });
    expect(await demChuong()).toBe(goc);

    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    expect(await demChuong()).toBe(goc + 1);
    await gui(`/bangLuong/${bang.id}/traLai`, token.giamdoc, { lyDo: 'Trả lại kiểm tra chuông' });
    expect(await demChuong()).toBe(goc);

    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    expect(await demChuong()).toBe(goc + 1);
    await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc);
    expect(await demChuong()).toBe(goc);
  });

  test('[LG-C-26] Cờ duocDuyet trên GET /bangLuong/:id khớp tuyệt đối quyền POST /duyet', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    // BAN_NHAP -> cả HR lẫn giamDoc đều false
    expect((await lay(`/bangLuong/${bang.id}`, token.hr)).body.data.bangLuong.duocDuyet).toBe(false);
    expect((await lay(`/bangLuong/${bang.id}`, token.giamdoc)).body.data.bangLuong.duocDuyet).toBe(false);

    // CHO_DUYET -> HR false, giamDoc true
    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    expect((await lay(`/bangLuong/${bang.id}`, token.hr)).body.data.bangLuong.duocDuyet).toBe(false);
    expect((await lay(`/bangLuong/${bang.id}`, token.giamdoc)).body.data.bangLuong.duocDuyet).toBe(true);

    // DA_DUYET -> cả hai đều false
    await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc);
    expect((await lay(`/bangLuong/${bang.id}`, token.giamdoc)).body.data.bangLuong.duocDuyet).toBe(false);
  });

  test('[LG-C-27] Ban hành QĐ khen thưởng khi đã có bảng nháp sửa tay thuế -> cập nhật thưởng, giữ chỉnh tay cũ, trả canhBao ghi đè thuế', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    const p = await layPhieuCuaNv(bang.id, 3);
    expect((await sua(`/phieuLuong/${p.id}`, token.hr, { soNgayCongThucTe: 20, thuongKPI: 500000, khauTruThueTNCN: 0 })).status).toBe(200);

    const qd = await gui('/quyetDinhKhenThuongKyLuat', token.giamdoc, {
      nhanVienId: 3,
      loaiQuyetDinh: 'KHEN_THUONG',
      tieuDe: 'Thưởng dự án tháng 6',
      lyDo: 'Hoàn thành xuất sắc dự án tháng 6/2021',
      soTien: 1000000,
      ngayBanHanh: '2021-06-25',
    });
    expect(qd.status).toBe(201);
    expect(qd.body.data.canhBao).toMatch(/thuế TNCN/i);
    const pSau = await layPhieuCuaNv(bang.id, 3);
    expect(Number(pSau.thuongKPI)).toBe(1500000);
  });
});

// ===================== D. Hành trình người dùng =====================
describe('LG — D. Hành trình người dùng', () => {
  test('[LG-D-01] HR lập → sửa phiếu → gửi duyệt → giamDoc trả lại → HR sửa/tính lại → gửi lại → giamDoc duyệt → nhân viên xem phiếu kèm chiTietCong', async () => {
    const thang24 = '2024-09';
    await chotCong(thang24);
    const bang = await lapBang(thang24);
    const pNv5 = await layPhieuCuaNv(bang.id, 5);
    expect((await sua(`/phieuLuong/${pNv5.id}`, token.hr, { thuongKPI: 300000 })).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr)).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/traLai`, token.giamdoc, { lyDo: 'Cần kiểm tra lại thưởng NV0005' })).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/tinhLai`, token.hr)).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr)).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc)).status).toBe(200);

    const cuaToi = await lay('/phieuLuong/cuaToi?nam=2024', token.nhanvien);
    expect(cuaToi.status).toBe(200);
    expect(cuaToi.body.data.length).toBe(1);
    const chiTiet = await lay(`/phieuLuong/${cuaToi.body.data[0].id}`, token.nhanvien);
    expect(chiTiet.status).toBe(200);
    expect(chiTiet.body.data.chiTietCong).toBeDefined();
  });

  test('[LG-D-02] HR lập bảng → gửi duyệt → thu hồi có lý do về bản nháp → sửa phiếu → gửi duyệt lại', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    expect((await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr)).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/thuHoi`, token.hr, { lyDo: 'Cập nhật thêm phụ cấp nhân viên mới' })).status).toBe(200);
    const pNv3 = await layPhieuCuaNv(bang.id, 3);
    expect((await sua(`/phieuLuong/${pNv3.id}`, token.hr, { tongPhuCap: 2500000 })).status).toBe(200);
    expect((await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr)).status).toBe(200);
  });

  test('[LG-D-03] HR & Giám đốc duyệt bảng lương → Báo cáo quỹ lương và Xuất Excel CSV khớp số liệu', async () => {
    await chotCong(THANG);
    const bang = await lapBang(THANG);
    await gui(`/bangLuong/${bang.id}/guiDuyet`, token.hr);
    const duyet = await gui(`/bangLuong/${bang.id}/duyet`, token.giamdoc);
    expect(duyet.status).toBe(200);

    const bc = await lay('/bangLuong/baoCao?nam=2021', token.giamdoc);
    expect(bc.status).toBe(200);
    expect(Math.round(bc.body.data.tongNam)).toBe(Math.round(Number(duyet.body.data.tongChiPhiLuong)));

    const ex = await lay(`/bangLuong/${bang.id}/xuatExcel`, token.hr);
    expect(ex.status).toBe(200);
    const soDong = ex.text
      .replace(/^\uFEFF/, '')
      .trim()
      .split(/\r?\n/).length;
    expect(soDong).toBe(Number(duyet.body.data.soPhieu) + 1);
  });
});

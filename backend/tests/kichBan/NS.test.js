// Kịch bản kiểm thử module Hồ sơ nhân sự (docs/kich-ban-kiem-thu/NS.md), loại B, C.
// Tài khoản seed (database/seed.sql, mật khẩu MatKhau@123): NV0001 admin, NV0002 giamdoc, NV0003 quanly (trưởng PKT,
// phòng con PKT-PT), NV0004 hr, NV0005 nhanvien (PKT-PT), NV0007 hr2, NV0009 quanly2 (trưởng PKD), NV0011 TAM_NGHI.
// Phòng ban, vị trí, nhân viên, hợp đồng, đơn... tạm do test tự tạo. afterEach xóa mọi dòng mới theo MAX(id), trả lại
// các dòng seed bị đổi và đặt lại AUTO_INCREMENT. Ngày tính theo hôm nay để không phụ thuộc ngày chạy.
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const nhanVienRepository = require('../../src/repositories/nhanVienRepository');
const nghiPhepRepository = require('../../src/repositories/nghiPhepRepository');
const { SO_DONG_XUAT_TOI_DA } = require('../../src/services/nhanVienService');
const { ngayHomNay, ngayHomNayCong } = require('../../src/utils/ngayThang');
const { layNgayLamViec } = require('../../src/utils/tinhNgayNghi');

jest.setTimeout(60000);

const MAT_KHAU = 'MatKhau@123';
const BOM = String.fromCharCode(0xfeff);
const PB = { BGD: 1, PKT: 3, PKT_PT: 4, PKD: 5 };
const CD = { TP: 2, LTV: 5, NVKD: 7 };
const VT_NVKD = 8; // vị trí Nhân viên kinh doanh - PKD
const NV = { admin: 1, giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5, nhanvien2: 6, quanly2: 9, nhanvien3: 10, nhanvien4: 11 };
const ND = { giamdoc: 2, hr: 4, nhanvien: 5 };
const LOAI = { PHEP_NAM: 1, KHONG_LUONG: 5 };
const LY_DO = 'Kịch bản NS';
const COT_NGAN_HANG = ['soTaiKhoanNganHang', 'tenNganHang'];
const HAN_CHO_SONG_SONG = 30000;
const SO_LAN_LAP = 3; // lặp các cặp thao tác song song để tăng khả năng gặp cả hai thứ tự

// Xóa theo thứ tự khóa ngoại (chitietdanhgiakpi, nguoidungvaitro tự xóa theo CASCADE)
const BANG_XOA = [
  'lichsuhopdong',
  'hopdonglaodong',
  'dexuatkhenthuongkyluat',
  'yeucaudieuchinhchamcong',
  'banghichamcong',
  'phieuluongnhanvien',
  'bangtonghopluong',
  'chitietdanhgiakpi',
  'phieudanhgiakpi',
  'kydanhgiakpi',
  'dondexuatnghiphep',
  'quyngayphep',
  'nhanvien',
  'nguoidung',
  'chucdanhphongban',
  'chucdanh',
  'phongban',
];
const BANG_KHOI_PHUC = ['phongban', 'nhanvien', 'nguoidung', 'chucdanhphongban', 'hopdonglaodong', 'dondexuatnghiphep', 'quyngayphep'];

const token = {};
const maxId = {};
const anh = {};
let mocDauFile;
let mocNhatKy;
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
const sua = (id, body, tk = token.hr) => goi('patch', `/nhanVien/${id}`, tk).send(body);
const doiTrangThai = (id, body, tk = token.hr) => goi('post', `/nhanVien/${id}/doiTrangThai`, tk).send(body);
const choNghiViec = (id, tk = token.hr) => doiTrangThai(id, { trangThaiLamViec: 'DA_NGHI_VIEC', lyDo: LY_DO }, tk);
const dieuChuyen = (id, chucDanhPhongBanId, tk = token.hr) =>
  goi('post', `/nhanVien/${id}/dieuChuyen`, tk).send({ chucDanhPhongBanId, lyDo: LY_DO });
const them = (body, tk = token.hr) => goi('post', '/nhanVien', tk).send(body);

// Quá hạn mà chưa có đủ phản hồi (backend treo do cạn pool) thì báo lỗi rõ ràng
function choToiDa(viec, ms = HAN_CHO_SONG_SONG) {
  let hen;
  const hetGio = new Promise((_, tuChoi) => {
    hen = setTimeout(() => tuChoi(new Error(`Quá ${ms}ms chưa có đủ phản hồi`)), ms);
  });
  return Promise.race([viec, hetGio]).finally(() => clearTimeout(hen));
}

async function xuatExcel(tk, query = {}) {
  const res = await goi('get', '/nhanVien/xuatExcel', tk)
    .query(query)
    .buffer(true)
    .parse((r, cb) => {
      let s = '';
      r.setEncoding('utf8');
      r.on('data', (c) => (s += c));
      r.on('end', () => cb(null, s));
    });
  return { res, tho: res.body, bang: res.status === 200 ? tachCsv(res.body) : null };
}
// Đọc CSV có ô bọc nháy kép (chứa dấu phẩy, nháy kép, xuống dòng)
function tachCsv(chuoi) {
  const s = chuoi.replace(BOM, '');
  const bang = [];
  let dong = [];
  let o = '';
  let trongNhay = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (trongNhay) {
      if (c !== '"') o += c;
      else if (s[i + 1] === '"') {
        o += '"';
        i += 1;
      } else trongNhay = false;
    } else if (c === '"') {
      trongNhay = true;
    } else if (c === ',') {
      dong.push(o);
      o = '';
    } else if (c === '\r' && s[i + 1] === '\n') {
      bang.push([...dong, o]);
      dong = [];
      o = '';
      i += 1;
    } else {
      o += c;
    }
  }
  return bang;
}

// ----- Tạo dữ liệu tạm -----
const maMoi = (tienTo) => {
  dem += 1;
  return `${tienTo}${Date.now() % 1000000}${dem}`;
};
const chen = async (bang, dong) => (await pool.query(`INSERT INTO ${bang} SET ?`, [dong]))[0].insertId;

const taoViTri = (phongBanId, chucDanhId = CD.LTV, dinhBien = 30) => chen('chucdanhphongban', { phongBanId, chucDanhId, dinhBien });
// Phòng tạm kèm một vị trí
async function taoPhong(dinhBien = 30) {
  const maPhongBan = maMoi('KBNS');
  const tenPhongBan = `Phòng ${maPhongBan}`;
  const id = await chen('phongban', { maPhongBan, tenPhongBan, phongBanChaId: PB.BGD });
  return { id, tenPhongBan, vt: await taoViTri(id, CD.LTV, dinhBien) };
}
async function taoTaiKhoan(vaiTro = ['nhanVien']) {
  const ten = maMoi('kbns');
  const id = await chen('nguoidung', { tenDangNhap: ten, email: `${ten}@qa.local`, matKhauMaHoa: hashMatKhau });
  await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro IN (?)', [id, vaiTro]);
  return { id, ten };
}
async function taoNhanVien(chucDanhPhongBanId, { vaiTro, ...ghiDe } = {}) {
  const tk = await taoTaiKhoan(vaiTro);
  const ma = maMoi('KB');
  const id = await chen('nhanvien', {
    maNhanVien: ma,
    nguoiDungId: tk.id,
    hoVaTen: 'Nhân viên kịch bản',
    gioiTinh: 'NAM',
    ngaySinh: '1998-01-01',
    chucDanhPhongBanId,
    ngayVaoLam: '2024-01-02',
    trangThaiLamViec: 'CHINH_THUC',
    ...ghiDe,
  });
  return { id, ma, nguoiDungId: tk.id, ten: tk.ten };
}
const datTruong = (phongBanId, nhanVienId) => pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [nhanVienId, phongBanId]);
async function taoTruong(phong) {
  const truong = await taoNhanVien(phong.vt, { vaiTro: ['nhanVien', 'quanLy'] });
  await datTruong(phong.id, truong.id);
  return truong;
}
const taoHopDong = (nhanVienId, ghiDe = {}) =>
  chen('hopdonglaodong', {
    maHopDong: maMoi('KBHD'),
    nhanVienId,
    loaiHopDong: 'KHONG_XAC_DINH_THOI_HAN',
    ngayBatDau: '2024-01-02',
    ngayKetThuc: null,
    luongCoBan: 10000000,
    ...ghiDe,
  });
const taoDon = (nhanVienId, ghiDe = {}) =>
  chen('dondexuatnghiphep', {
    maDon: maMoi('KBDON'),
    nhanVienId,
    loaiNghiPhepId: LOAI.KHONG_LUONG,
    ngayBatDau: '2031-03-03',
    ngayKetThuc: '2031-03-03',
    soNgayNghi: 1,
    lyDo: 'Giải quyết việc gia đình',
    ...ghiDe,
  });
// Phiếu KPI trong kỳ đang mở, đã tự chấm đủ một chỉ tiêu chung
async function taoPhieuKpi(nhanVienId, trangThai) {
  const kyDanhGiaId = await chen('kydanhgiakpi', { tenKyDanhGia: maMoi('Kỳ KBNS '), ngayBatDau: '2031-01-01', ngayKetThuc: '2031-03-31' });
  const id = await chen('phieudanhgiakpi', { kyDanhGiaId, nhanVienId, trangThai });
  await chen('chitietdanhgiakpi', { phieuDanhGiaKPIId: id, chiTieuKPIId: 1, trongSo: 1, diemTuCham: 8 });
  return id;
}
function bodyMoi(chucDanhPhongBanId, ghiDe = {}) {
  const ten = maMoi('kbmoi');
  return {
    hoVaTen: 'Trần Văn Thử',
    gioiTinh: 'NAM',
    ngaySinh: '1999-01-01',
    ngayVaoLam: ngayHomNay(),
    chucDanhPhongBanId,
    tenDangNhap: ten,
    email: `${ten}@qa.local`,
    ...ghiDe,
  };
}

// ----- Đọc CSDL -----
const layDong = async (bang, id) => (await pool.query(`SELECT * FROM ${bang} WHERE id = ?`, [id]))[0][0];
const layNv = (id) => layDong('nhanvien', id);
const layTrangThai = async (id) => (await layNv(id)).trangThaiLamViec;
const layTrangThaiTk = async (nguoiDungId) => (await layDong('nguoidung', nguoiDungId)).trangThai;
const demDong = async (bang, dieuKien = '1 = 1', thamSo = []) =>
  Number((await pool.query(`SELECT COUNT(*) AS n FROM ${bang} WHERE ${dieuKien}`, thamSo))[0][0].n);
const layMax = async (bang) => (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
async function layNhatKy(hanhDong) {
  const sql = 'SELECT nguoiDungId, diaChiIP, chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = ? ORDER BY id';
  return (await pool.execute(sql, [mocNhatKy, hanhDong]))[0];
}
async function layVaiTro(nguoiDungId) {
  const sql = 'SELECT v.maVaiTro FROM nguoidungvaitro x JOIN vaitro v ON v.id = x.vaiTroId WHERE x.nguoiDungId = ?';
  return (await pool.execute(sql, [nguoiDungId]))[0].map((d) => d.maVaiTro);
}
async function layMaTrongPhong(phongBanIds) {
  const sql = `SELECT nv.maNhanVien FROM nhanvien nv JOIN chucdanhphongban c ON c.id = nv.chucDanhPhongBanId
                WHERE c.phongBanId IN (?) ORDER BY nv.maNhanVien`;
  return (await pool.query(sql, [phongBanIds]))[0].map((d) => d.maNhanVien);
}
// Bỏ dấu thời gian tự cập nhật khi so sánh hồ sơ trước/sau
function boNgayCapNhat({ ngayCapNhat: _ngayCapNhat, ...conLai }) {
  return conLai;
}

// Trả lại các dòng seed khác ảnh chụp
async function khoiPhucBang(bang) {
  const [nay] = await pool.query(`SELECT * FROM ${bang} WHERE id <= ?`, [maxId[bang]]);
  const theoId = new Map(nay.map((d) => [d.id, JSON.stringify(d)]));
  for (const dong of anh[bang]) {
    if (theoId.get(dong.id) !== JSON.stringify(dong)) await pool.query(`UPDATE ${bang} SET ? WHERE id = ?`, [dong, dong.id]);
  }
}
const datLaiTuTang = (bang) => pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);

beforeAll(async () => {
  hashMatKhau = await bcrypt.hash(MAT_KHAU, 10);
  mocDauFile = await layMax('nhatkyhethong');
  for (const bang of BANG_XOA) maxId[bang] = await layMax(bang);
  for (const bang of BANG_KHOI_PHUC) anh[bang] = (await pool.query(`SELECT * FROM ${bang}`))[0];
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr', 'hr2', 'nhanvien']) token[ten] = await layToken(ten);
});

beforeEach(async () => {
  mocNhatKy = await layMax('nhatkyhethong');
});

afterEach(async () => {
  jest.restoreAllMocks();
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
  await datLaiTuTang('nhatkyhethong');
  await pool.execute('UPDATE phongban SET truongBoPhanId = NULL, phongBanChaId = NULL WHERE id > ?', [maxId.phongban]);
  for (const bang of BANG_KHOI_PHUC) await khoiPhucBang(bang);
  for (const bang of BANG_XOA) {
    const [kq] = await pool.execute(`DELETE FROM ${bang} WHERE id > ?`, [maxId[bang]]);
    if (kq.affectedRows) await datLaiTuTang(bang);
  }
});

afterAll(async () => {
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocDauFile]);
  // Transaction bị rollback vẫn làm tăng AUTO_INCREMENT nên đặt lại toàn bộ ở cuối tệp
  for (const bang of ['nhatkyhethong', ...BANG_XOA]) await datLaiTuTang(bang);
  await pool.end();
});

// =========================================================================== B
describe('NS-B: phạm vi dữ liệu', () => {
  test.each(['hr', 'giamdoc'])('[NS-B-01] %s xem danh sách toàn công ty, không có cột ngân hàng, mật khẩu', async (vai) => {
    const res = await goi('get', '/nhanVien?kichThuoc=100', token[vai]);
    expect(res.status).toBe(200);
    expect(res.body.data.phanTrang.tongSo).toBe(await demDong('nhanvien'));
    const chuoi = JSON.stringify(res.body.data.items);
    [...COT_NGAN_HANG, 'matKhauMaHoa'].forEach((cot) => expect(chuoi).not.toContain(cot));
  });

  test('[NS-B-02] quanly xem danh sách → chỉ PKT và PKT-PT, không có cột ngân hàng', async () => {
    const res = await goi('get', '/nhanVien?kichThuoc=100', token.quanly);
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((x) => x.maNhanVien)).toEqual(await layMaTrongPhong([PB.PKT, PB.PKT_PT]));
    const chuoi = JSON.stringify(res.body.data.items);
    COT_NGAN_HANG.forEach((cot) => expect(chuoi).not.toContain(cot));
  });

  test.each(['phongBanId=5', 'tuKhoa=NV0010'])('[NS-B-03] quanly lọc ngoài phạm vi (%s) → rỗng, tongSo 0', async (query) => {
    const res = await goi('get', `/nhanVien?${query}`, token.quanly);
    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([]);
    expect(res.body.data.phanTrang.tongSo).toBe(0);
  });

  test('[NS-B-04] quanly xem NV phòng con → không có ngân hàng, thông tin tài khoản', async () => {
    const res = await goi('get', `/nhanVien/${NV.nhanvien2}`, token.quanly);
    expect(res.status).toBe(200);
    expect(res.body.data.maNhanVien).toBe('NV0006');
    [...COT_NGAN_HANG, 'nguoiDungId', 'tenDangNhap', 'email', 'trangThaiTaiKhoan', 'vaiTroTaiKhoan'].forEach((cot) =>
      expect(res.body.data).not.toHaveProperty(cot),
    );
  });

  test('[NS-B-05] quanly xem NV phòng khác và id không tồn tại → cùng 404, cùng thông báo', async () => {
    const khacPhong = await goi('get', `/nhanVien/${NV.nhanvien3}`, token.quanly);
    const khongCo = await goi('get', '/nhanVien/99999', token.quanly);
    expect(khacPhong.status).toBe(404);
    expect(khongCo.status).toBe(404);
    expect(khacPhong.body).toEqual(khongCo.body);
  });

  test('[NS-B-06] quanly xem hồ sơ của chính mình → có ngân hàng', async () => {
    const res = await goi('get', `/nhanVien/${NV.quanly}`, token.quanly);
    expect(res.status).toBe(200);
    const { soTaiKhoanNganHang, tenNganHang } = await layNv(NV.quanly);
    expect(res.body.data).toMatchObject({ soTaiKhoanNganHang, tenNganHang });
  });

  test.each([
    ['nhanvien', NV.nhanvien, NV.nhanvien2],
    ['admin', NV.admin, NV.nhanvien],
  ])('[NS-B-07] %s xem hồ sơ người khác → 404; của mình → đầy đủ', async (vai, cuaMinh, nguoiKhac) => {
    expect((await goi('get', `/nhanVien/${nguoiKhac}`, token[vai])).status).toBe(404);
    const res = await goi('get', `/nhanVien/${cuaMinh}`, token[vai]);
    expect(res.status).toBe(200);
    const { soTaiKhoanNganHang } = await layNv(cuaMinh);
    expect(res.body.data).toMatchObject({ soTaiKhoanNganHang, tenDangNhap: vai, email: expect.any(String) });
  });

  test.each(['hr', 'giamdoc'])('[NS-B-08] %s xem chi tiết → có ngân hàng, vaiTroTaiKhoan, không có mật khẩu', async (vai) => {
    const res = await goi('get', `/nhanVien/${NV.nhanvien}`, token[vai]);
    expect(res.status).toBe(200);
    const { soTaiKhoanNganHang, tenNganHang } = await layNv(NV.nhanvien);
    expect(res.body.data).toMatchObject({ soTaiKhoanNganHang, tenNganHang, vaiTroTaiKhoan: ['nhanVien'] });
    expect(JSON.stringify(res.body)).not.toContain('matKhauMaHoa');
  });

  test('[NS-B-09] quanly xuất Excel → 11 cột, chỉ phạm vi mình, không có ngân hàng kể cả dòng của mình', async () => {
    const { res, tho, bang } = await xuatExcel(token.quanly);
    expect(res.status).toBe(200);
    bang.forEach((dong) => expect(dong).toHaveLength(11));
    expect(bang.slice(1).map((d) => d[0])).toEqual(await layMaTrongPhong([PB.PKT, PB.PKT_PT]));
    expect(bang[0].join()).not.toMatch(/ngân hàng/i);
    expect(tho).not.toContain((await layNv(NV.quanly)).soTaiKhoanNganHang);
  });

  test.each(['hr', 'giamdoc'])('[NS-B-10] %s xuất Excel → 13 cột, no-store, nhật ký có IP và số dòng', async (vai) => {
    const { res, bang } = await xuatExcel(token[vai]);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    bang.forEach((dong) => expect(dong).toHaveLength(13));
    const tong = await demDong('nhanvien');
    expect(bang).toHaveLength(tong + 1);
    const nk = await layNhatKy('XUAT_EXCEL_NHAN_VIEN');
    expect(nk).toHaveLength(1);
    expect(nk[0]).toMatchObject({ nguoiDungId: ND[vai], diaChiIP: expect.any(String) });
    expect(nk[0].chiTiet).toMatch(new RegExp(`^${tong} dòng;`));
    expect(nk[0].chiTiet).toContain('kèm ngân hàng: có');
  });

  test.each(['nhanvien', 'hr'])('[NS-B-11] %s PATCH /toi kèm trường cấm → chỉ trường liên hệ đổi', async (vai) => {
    const truoc = await layNv(NV[vai]);
    const res = await goi('patch', '/nhanVien/toi', token[vai]).send({
      hoVaTen: 'Tên Khác',
      ngaySinh: '1990-01-01',
      ngayVaoLam: '2010-01-01',
      trangThaiLamViec: 'TAM_NGHI',
      chucDanhPhongBanId: 1,
      maNhanVien: 'NV9999',
      nguoiDungId: 1,
      soDienThoai: '0987654321',
    });
    expect(res.status).toBe(200);
    expect(boNgayCapNhat(await layNv(NV[vai]))).toEqual(boNgayCapNhat({ ...truoc, soDienThoai: '0987654321' }));
  });

  test('[NS-B-12] nhanvien PATCH /toi chỉ gửi trường cấm → 400, DB và nhật ký không đổi', async () => {
    const truoc = await layNv(NV.nhanvien);
    const res = await goi('patch', '/nhanVien/toi', token.nhanvien).send({ hoVaTen: 'Tên Khác', trangThaiLamViec: 'TAM_NGHI' });
    expect(res.status).toBe(400);
    expect(await layNv(NV.nhanvien)).toEqual(truoc);
    expect(await layNhatKy('CAP_NHAT_HO_SO_CA_NHAN')).toHaveLength(0);
  });

  test('[NS-B-13] hr tự sửa, tự đổi trạng thái, tự điều chuyển → 403 không có maLoi; DB không đổi', async () => {
    const truoc = await layNv(NV.hr);
    const { vt } = await taoPhong();
    const cacKq = [
      await sua(NV.hr, { diaChi: 'Địa chỉ mới' }),
      await doiTrangThai(NV.hr, { trangThaiLamViec: 'TAM_NGHI' }),
      await dieuChuyen(NV.hr, vt),
    ];
    for (const res of cacKq) {
      expect(res.status).toBe(403);
      expect(res.body).not.toHaveProperty('maLoi');
    }
    expect(await layNv(NV.hr)).toEqual(truoc);
  });

  test.each(['giamdoc', 'quanly', 'admin', 'nhanvien'])(
    '[NS-B-14] %s thêm/sửa/đổi trạng thái/điều chuyển → 403 SAI_VAI_TRO',
    async (vai) => {
      const truoc = await layNv(NV.nhanvien2);
      const { vt } = await taoPhong();
      const soNv = await demDong('nhanvien');
      const cacKq = [
        await them(bodyMoi(vt), token[vai]),
        await sua(NV.nhanvien2, { diaChi: 'Địa chỉ mới' }, token[vai]),
        await doiTrangThai(NV.nhanvien2, { trangThaiLamViec: 'TAM_NGHI' }, token[vai]),
        await dieuChuyen(NV.nhanvien2, vt, token[vai]),
      ];
      for (const res of cacKq) {
        expect(res.status).toBe(403);
        expect(res.body.maLoi).toBe('SAI_VAI_TRO');
      }
      expect(await layNv(NV.nhanvien2)).toEqual(truoc);
      expect(await demDong('nhanvien')).toBe(soNv);
    },
  );

  test('[NS-B-15] tài khoản quanLy chưa có hồ sơ → danh sách rỗng, chi tiết và /toi 404', async () => {
    const tk = await layToken((await taoTaiKhoan(['quanLy'])).ten);
    const ds = await goi('get', '/nhanVien', tk);
    expect(ds.status).toBe(200);
    expect(ds.body.data).toMatchObject({ items: [], phanTrang: { tongSo: 0 } });
    expect((await goi('get', `/nhanVien/${NV.nhanvien}`, tk)).status).toBe(404);
    expect((await goi('get', '/nhanVien/toi', tk)).status).toBe(404);
    const patch = await goi('patch', '/nhanVien/toi', tk).send({ soDienThoai: '0987654321' });
    expect(patch.status).toBe(404);
    expect(patch.body.message).toMatch(/chưa có hồ sơ/);
  });

  test('[NS-B-16] tài khoản kiêm quanLy + HR → quyền hợp: toàn công ty, có ngân hàng', async () => {
    const phong = await taoPhong();
    const nv = await taoNhanVien(phong.vt, { vaiTro: ['nhanVien', 'quanLy', 'HR'] });
    await datTruong(phong.id, nv.id);
    const tk = await layToken(nv.ten);
    const ds = await goi('get', '/nhanVien', tk);
    expect(ds.body.data.phanTrang.tongSo).toBe(await demDong('nhanvien'));
    const ct = await goi('get', `/nhanVien/${NV.nhanvien3}`, tk);
    expect(ct.status).toBe(200);
    expect(ct.body.data.soTaiKhoanNganHang).toBe((await layNv(NV.nhanvien3)).soTaiKhoanNganHang);
    const { bang } = await xuatExcel(tk);
    expect(bang[0]).toHaveLength(13);
    expect(bang).toHaveLength((await demDong('nhanvien')) + 1);
  });

  test('[NS-B-17] tài khoản kiêm Admin + nhanVien → danh sách 403, hồ sơ người khác 404', async () => {
    const { vt } = await taoPhong();
    const tk = await layToken((await taoNhanVien(vt, { vaiTro: ['Admin', 'nhanVien'] })).ten);
    expect((await goi('get', '/nhanVien', tk)).status).toBe(403);
    expect((await goi('get', `/nhanVien/${NV.nhanvien}`, tk)).status).toBe(404);
  });

  test.each([
    ['hr', `/nhanVien/${NV.nhanvien}`, 'SUA_NHAN_VIEN'],
    ['nhanvien', '/nhanVien/toi', 'CAP_NHAT_HO_SO_CA_NHAN'],
  ])('[NS-B-18] %s đổi STK, SĐT, địa chỉ → nhật ký có IP, che số', async (vai, duongDan, hanhDong) => {
    const cu = await layNv(NV.nhanvien);
    const moi = { soTaiKhoanNganHang: '9988776655', soDienThoai: '0912345678', diaChi: 'Số 1 Lê Lợi', tenNganHang: 'Sacombank' };
    expect((await goi('patch', duongDan, token[vai]).send(moi)).status).toBe(200);
    const nk = await layNhatKy(hanhDong);
    expect(nk).toHaveLength(1);
    expect(nk[0]).toMatchObject({ nguoiDungId: ND[vai], diaChiIP: expect.any(String) });
    const { chiTiet } = nk[0];
    expect(chiTiet).toContain(`soTaiKhoanNganHang: ****${cu.soTaiKhoanNganHang.slice(-4)} -> ****6655`);
    expect(chiTiet).toContain(`soDienThoai: ****${cu.soDienThoai.slice(-4)} -> ****5678`);
    expect(chiTiet).toContain('diaChi: đã thay đổi');
    expect(chiTiet).toContain('tenNganHang: đã thay đổi');
    for (const cot of Object.keys(moi)) {
      expect(chiTiet).not.toContain(moi[cot]);
      expect(chiTiet).not.toContain(cu[cot]);
    }
  });

  test('[NS-B-19] hr sửa ngày sinh, admin đọc nhật ký → chỉ thấy "ngaySinh: đã thay đổi"', async () => {
    const { ngaySinh } = await layNv(NV.nhanvien);
    expect((await sua(NV.nhanvien, { ngaySinh: '1999-10-02' })).status).toBe(200);
    const res = await goi('get', '/nhatKyHeThong?hanhDong=SUA_NHAN_VIEN&kichThuoc=1', token.admin);
    expect(res.status).toBe(200);
    const { chiTiet } = res.body.data.items[0];
    expect(chiTiet).toBe('NV0005: ngaySinh: đã thay đổi');
    expect(chiTiet).not.toContain(ngaySinh);
    expect(chiTiet).not.toContain('1999-10-02');
  });
});

// =========================================================================== C
describe('NS-C: thêm nhân viên', () => {
  test('[NS-C-01] gửi kèm maNhanVien → bỏ qua, sinh mã kế tiếp; đủ tài khoản, vai trò, quỹ phép, nhật ký', async () => {
    const { vt } = await taoPhong();
    const [[{ so }]] = await pool.query(
      "SELECT MAX(CAST(SUBSTRING(maNhanVien, 3) AS UNSIGNED)) AS so FROM nhanvien WHERE maNhanVien REGEXP '^NV[0-9]+$'",
    );
    const body = bodyMoi(vt, { maNhanVien: 'NV0001' });
    const res = await them(body);
    expect(res.status).toBe(201);
    const { id, maNhanVien, nguoiDungId } = res.body.data.nhanVien;
    expect(maNhanVien).toBe(`NV${String(Number(so) + 1).padStart(4, '0')}`);
    expect(res.body.data.taiKhoan).toMatchObject({ tenDangNhap: body.tenDangNhap, matKhauTam: expect.any(String) });
    expect(await layTrangThai(id)).toBe('THU_VIEC');
    expect(await layTrangThaiTk(nguoiDungId)).toBe('DANG_HOAT_DONG');
    expect(await layVaiTro(nguoiDungId)).toEqual(['nhanVien']);
    expect(await demDong('quyngayphep', 'nhanVienId = ?', [id])).toBe(1);
    const nk = await layNhatKy('THEM_NHAN_VIEN');
    expect(nk).toHaveLength(1);
    expect(nk[0]).toMatchObject({ nguoiDungId: ND.hr, diaChiIP: expect.any(String) });
    expect(nk[0].chiTiet).toContain(maNhanVien);
  });

  test('[NS-C-02] hai HR thêm song song vào hai phòng khác nhau → mã khác nhau', async () => {
    const [a, b] = [await taoPhong(), await taoPhong()];
    const kq = await Promise.all([them(bodyMoi(a.vt)), them(bodyMoi(b.vt), token.hr2)]);
    expect(kq.map((r) => r.status)).toEqual([201, 201]);
    expect(kq[0].body.data.nhanVien.maNhanVien).not.toBe(kq[1].body.data.nhanVien.maNhanVien);
  });

  test.each([
    ['tên đăng nhập khác hoa thường', { tenDangNhap: 'NhanVien' }, 'Tên đăng nhập đã tồn tại'],
    ['email', { email: 'NHANVIEN@smarthrm.local' }, 'Email đã được sử dụng'],
  ])('[NS-C-03] trùng %s → 409, không tạo bản ghi nào', async (_, ghiDe, thongBao) => {
    const { vt } = await taoPhong();
    const dem2Bang = async () => [await demDong('nguoidung'), await demDong('nhanvien')];
    const truoc = await dem2Bang();
    const res = await them(bodyMoi(vt, ghiDe));
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(thongBao);
    expect(await dem2Bang()).toEqual(truoc);
    expect(await layNhatKy('THEM_NHAN_VIEN')).toHaveLength(0);
  });

  test('[NS-C-04] song song cùng tenDangNhap ở hai phòng → một 201, một 409 nêu rõ tên đăng nhập', async () => {
    const [a, b] = [await taoPhong(), await taoPhong()];
    const tenDangNhap = maMoi('kbtrung');
    const kq = await Promise.all([them(bodyMoi(a.vt, { tenDangNhap })), them(bodyMoi(b.vt, { tenDangNhap }), token.hr2)]);
    expect(kq.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(kq.find((r) => r.status === 409).body.message).toBe('Tên đăng nhập đã tồn tại');
    expect(await demDong('nguoidung', 'tenDangNhap = ?', [tenDangNhap])).toBe(1);
    expect(await layNhatKy('THEM_NHAN_VIEN')).toHaveLength(1);
  });

  test('[NS-C-05] ngày sinh 1900, vào làm 1950 → 400', async () => {
    const { vt } = await taoPhong();
    const res = await them(bodyMoi(vt, { ngaySinh: '1900-01-01', ngayVaoLam: '1950-01-01' }));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/không hợp lệ/);
  });

  const NAM = Number(ngayHomNay().slice(0, 4));
  test.each([
    ['đủ 15 tuổi đúng ngày vào làm', { ngaySinh: `${NAM - 15}-01-15`, ngayVaoLam: `${NAM}-01-15` }, 201],
    ['thiếu 1 ngày đủ 15 tuổi', { ngaySinh: `${NAM - 15}-01-16`, ngayVaoLam: `${NAM}-01-15` }, 400],
    ['vào làm hôm nay +180', { ngayVaoLam: ngayHomNayCong(180) }, 201],
    ['vào làm hôm nay +181', { ngayVaoLam: ngayHomNayCong(181) }, 400],
    ['sinh 29/02, vào làm 28/02 năm đủ 15', { ngaySinh: '2008-02-29', ngayVaoLam: '2023-02-28' }, 400],
    ['sinh 29/02, vào làm 01/03 năm đủ 15', { ngaySinh: '2008-02-29', ngayVaoLam: '2023-03-01' }, 201],
    ['ngày sinh không có thật', { ngaySinh: '1999-02-30' }, 400],
    ['ngày vào làm không có thật', { ngayVaoLam: '2025-02-29' }, 400],
    ['ngày sinh tương lai', { ngaySinh: ngayHomNayCong(1) }, 400],
  ])('[NS-C-06] %s', async (_, ghiDe, ma) => {
    const { vt } = await taoPhong();
    expect((await them(bodyMoi(vt, ghiDe))).status).toBe(ma);
    expect(await demDong('nhanvien', 'chucDanhPhongBanId = ?', [vt])).toBe(ma === 201 ? 1 : 0);
  });

  test('[NS-C-07] họ tên Unicode tổ hợp (NFD) → 201, lưu dạng NFC', async () => {
    const { vt } = await taoPhong();
    const hoVaTen = 'Nguyễn Thị Thảo'.normalize('NFC');
    expect(hoVaTen.normalize('NFD')).not.toBe(hoVaTen);
    const res = await them(bodyMoi(vt, { hoVaTen: hoVaTen.normalize('NFD') }));
    expect(res.status).toBe(201);
    expect((await layNv(res.body.data.nhanVien.id)).hoVaTen).toBe(hoVaTen);
  });

  // Số tháng được tính phép của người vào làm trong năm = số ngày phép (12 ngày / 12 tháng)
  function soPhepTrongNam(ngay) {
    const [nam, thang] = ngay.split('-').map(Number);
    const cuoiThang = new Date(Date.UTC(nam, thang, 0)).toISOString().slice(0, 10);
    const caThang = layNgayLamViec(`${ngay.slice(0, 7)}-01`, cuoiThang).length;
    const conLai = layNgayLamViec(ngay, cuoiThang).length;
    return 12 - thang + (conLai * 2 >= caThang ? 1 : 0);
  }
  async function kiemTraQuyPhepOk(ngayVaoLam, nam, soNgay) {
    const { vt } = await taoPhong();
    const res = await them(bodyMoi(vt, { ngayVaoLam }));
    expect(res.status).toBe(201);
    const sql = 'SELECT namHieuLuc, tongSoNgayPhep, soNgayDaNghi FROM quyngayphep WHERE nhanVienId = ?';
    const [quy] = await pool.execute(sql, [res.body.data.nhanVien.id]);
    expect(quy.map((q) => [q.namHieuLuc, Number(q.tongSoNgayPhep), Number(q.soNgayDaNghi)])).toEqual([[nam, soNgay, 0]]);
  }

  test('[NS-C-46] vào làm hôm nay → quỹ phép năm nay theo tháng làm việc', async () => {
    await kiemTraQuyPhepOk(ngayHomNay(), NAM, soPhepTrongNam(ngayHomNay()));
  });

  test('[NS-C-46] vào làm ngày 31/12 → đúng năm, đúng số ngày', async () => {
    // Đầu năm thì 31/12 năm nay vượt 180 ngày: dùng 31/12 năm trước (quỹ năm nay đủ 12 ngày)
    if (`${NAM}-12-31` <= ngayHomNayCong(180)) await kiemTraQuyPhepOk(`${NAM}-12-31`, NAM, 0);
    else await kiemTraQuyPhepOk(`${NAM - 1}-12-31`, NAM, 12);
  });

  test('[NS-C-46] vào làm 01/01 năm sau → quỹ phép năm sau, đủ 12 ngày', async () => {
    const ngay = `${NAM + 1}-01-01`;
    if (ngay <= ngayHomNayCong(180)) {
      await kiemTraQuyPhepOk(ngay, NAM + 1, 12);
    } else {
      // Nửa đầu năm: ngày này quá 180 ngày nên bị từ chối
      const { vt } = await taoPhong();
      expect((await them(bodyMoi(vt, { ngayVaoLam: ngay }))).status).toBe(400);
    }
  });

  test('[NS-C-48] lỗi giữa transaction khi thêm → 500, không còn bản ghi mồ côi', async () => {
    const { vt } = await taoPhong();
    const body = bodyMoi(vt);
    const bangs = ['nguoidung', 'nguoidungvaitro', 'nhanvien', 'quyngayphep'];
    const demTatCa = () => Promise.all(bangs.map((bang) => demDong(bang)));
    const truoc = await demTatCa();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    // Để mọi bước chèn chạy thật (tài khoản, hồ sơ, quỹ phép, nhật ký cấp mật khẩu), chỉ hỏng ở câu ghi nhật ký cuối cùng
    const capQuyGoc = nghiPhepRepository.capQuyHangLoat;
    let daHong = false;
    jest.spyOn(nghiPhepRepository, 'capQuyHangLoat').mockImplementation(async (nam, cacQuy, ketNoi) => {
      const kq = await capQuyGoc(nam, cacQuy, ketNoi);
      const chayGoc = ketNoi.execute.bind(ketNoi);
      jest.spyOn(ketNoi, 'execute').mockImplementation((sql, thamSo) => {
        if (!thamSo?.includes('THEM_NHAN_VIEN')) return chayGoc(sql, thamSo);
        daHong = true;
        return Promise.reject(new Error('Lỗi giả lập giữa transaction'));
      });
      return kq;
    });
    const res = await them(body);
    expect(daHong).toBe(true);
    expect(res.status).toBe(500);
    expect(await demTatCa()).toEqual(truoc);
    expect(await demDong('nguoidung', 'tenDangNhap = ?', [body.tenDangNhap])).toBe(0);
    expect(await demDong('nhatkyhethong', 'id > ?', [mocNhatKy])).toBe(0);
  });

  test('[NS-C-49] bấm "Thêm nhân viên" hai lần → một bản ghi, một nhật ký, lần hai 409', async () => {
    const { vt } = await taoPhong();
    const body = bodyMoi(vt);
    const kq = await Promise.all([them(body), them(body)]);
    expect(kq.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await demDong('nhanvien', 'chucDanhPhongBanId = ?', [vt])).toBe(1);
    expect(await layNhatKy('THEM_NHAN_VIEN')).toHaveLength(1);
  });

  test('[NS-C-59] song song thêm nhân viên và tạo tài khoản độc lập trùng email → một 201, một 409', async () => {
    const { vt } = await taoPhong();
    const email = `${maMoi('kbemail')}@qa.local`;
    const kq = await Promise.all([
      them(bodyMoi(vt, { email })),
      goi('post', '/nguoiDung', token.admin).send({ tenDangNhap: maMoi('kbdl'), email, vaiTro: ['nhanVien'] }),
    ]);
    expect(kq.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(kq.find((r) => r.status === 409).body.message).toBe('Email đã được sử dụng');
    expect(await demDong('nguoidung', 'email = ?', [email])).toBe(1);
  });
});

describe('NS-C: danh sách, xuất Excel', () => {
  const SAI = ['trang=0', 'trang=abc', 'trang=1.5', 'trang=2147483648', 'kichThuoc=-1', 'phongBanId=x', 'trangThaiLamViec=PENDING'];
  test.each(SAI)('[NS-C-09] GET /nhanVien?%s → 400', async (query) => {
    expect((await goi('get', `/nhanVien?${query}`, token.hr)).status).toBe(400);
  });

  test('[NS-C-09] kichThuoc=1000 → giới hạn về 100', async () => {
    const res = await goi('get', '/nhanVien?kichThuoc=1000', token.hr);
    expect(res.status).toBe(200);
    expect(res.body.data.phanTrang.kichThuoc).toBe(100);
  });

  test.each(['%', '_', '\\', "' OR 1=1"])('[NS-C-10] tuKhoa = %j coi là ký tự thường', async (tuKhoa) => {
    const { vt } = await taoPhong();
    await taoNhanVien(vt, { hoVaTen: `Tên có ${tuKhoa} ở giữa` });
    const res = await goi('get', '/nhanVien', token.hr).query({ tuKhoa, kichThuoc: 100 });
    expect(res.status).toBe(200);
    const dieuKien = 'LOCATE(?, maNhanVien) > 0 OR LOCATE(?, hoVaTen) > 0 OR LOCATE(?, soDienThoai) > 0';
    const mongDoi = await demDong('nhanvien', dieuKien, [tuKhoa, tuKhoa, tuKhoa]);
    expect(mongDoi).toBeGreaterThan(0);
    expect(res.body.data.phanTrang.tongSo).toBe(mongDoi);
    expect(mongDoi).toBeLessThan(await demDong('nhanvien'));
  });

  test.each(['/nhanVien', '/nhanVien/xuatExcel'])('[NS-C-11] %s?tuKhoa lặp → 400, không trả/xuất toàn bộ', async (duongDan) => {
    const res = await goi('get', `${duongDan}?tuKhoa=a&tuKhoa=b`, token.hr);
    expect(res.status).toBe(400);
    expect(res.body.data).toBeNull();
    expect(await layNhatKy('XUAT_EXCEL_NHAN_VIEN')).toHaveLength(0);
  });

  test.each([
    ['=1+1', "'=1+1"],
    ['+84 905', "'+84 905"],
    ['-1+2', "'-1+2"],
    ['@SUM(1)', "'@SUM(1)"],
    ['=1+1, "A"\nB', '\'=1+1, "A"\nB'],
    ['Số 1, đường "A"\nTầng 2', 'Số 1, đường "A"\nTầng 2'],
  ])('[NS-C-12] xuất Excel địa chỉ %j → vô hiệu công thức, cột không lệch', async (diaChi, mongDoi) => {
    const phong = await taoPhong();
    const nv = await taoNhanVien(phong.vt, { diaChi });
    const { res, bang } = await xuatExcel(token.hr, { tuKhoa: nv.ma });
    expect(res.status).toBe(200);
    expect(bang).toHaveLength(2);
    expect(bang[1]).toHaveLength(13);
    expect(bang[1][5]).toBe(mongDoi);
    expect(bang[1][7]).toBe(phong.tenPhongBan);
  });

  test('[NS-C-13] xuất Excel giữ số 0 đầu và đủ chữ số của SĐT, STK', async () => {
    const { vt } = await taoPhong();
    const stkDai = '00110000000012345678';
    const nv = await taoNhanVien(vt, { soDienThoai: '0905000001', soTaiKhoanNganHang: stkDai, tenNganHang: 'Vietcombank' });
    const { tho, bang } = await xuatExcel(token.hr, { tuKhoa: nv.ma });
    expect(tho).toContain('"=""0905000001"""');
    expect(tho).toContain(`"=""${stkDai}"""`);
    expect(bang[1][4]).toBe('="0905000001"');
    expect(bang[1][11]).toBe(`="${stkDai}"`);
  });

  test('[NS-C-14] xuất vượt trần → 400, không ghi nhật ký', async () => {
    const dong = Array.from({ length: SO_DONG_XUAT_TOI_DA + 1 }, () => ({}));
    jest.spyOn(nhanVienRepository, 'layDanhSachXuat').mockResolvedValue(dong);
    const res = await goi('get', '/nhanVien/xuatExcel', token.hr);
    expect(res.status).toBe(400);
    expect(res.body.message).toContain(String(SO_DONG_XUAT_TOI_DA));
    expect(await layNhatKy('XUAT_EXCEL_NHAN_VIEN')).toHaveLength(0);
  });

  test('[NS-C-14] bộ lọc không khớp ai → 200 chỉ có dòng tiêu đề', async () => {
    const { res, bang } = await xuatExcel(token.hr, { tuKhoa: 'khongcoaitennhuvay' });
    expect(res.status).toBe(200);
    expect(bang).toHaveLength(1);
    expect(bang[0][0]).toBe('Mã NV');
  });

  test.each([
    ['abc', 400],
    ['0', 400],
    ['2147483648', 400],
    ['99999', 404],
  ])('[NS-C-15] GET /nhanVien/%s → %i', async (id, ma) => {
    expect((await goi('get', `/nhanVien/${id}`, token.hr)).status).toBe(ma);
  });
});

describe('NS-C: sửa hồ sơ', () => {
  test.each([
    ['nhanvien', '/nhanVien/toi'],
    ['hr', '/nhanVien/toi'],
    ['hr', `/nhanVien/${NV.nhanvien2}`],
  ])('[NS-C-08] %s PATCH %s không có body / sai Content-Type → 400', async (vai, duongDan) => {
    const khongBody = await goi('patch', duongDan, token[vai]);
    const saiKieu = await goi('patch', duongDan, token[vai]).set('Content-Type', 'text/plain').send('soDienThoai=0987654321');
    for (const res of [khongBody, saiKieu]) {
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Không có thông tin nào để cập nhật');
    }
  });

  test.each([
    ['chỉ STK, xóa tên ngân hàng', { soTaiKhoanNganHang: '123456789', tenNganHang: '' }],
    ['STK có chữ', { soTaiKhoanNganHang: '12A456789' }],
    ['STK kiểu số', { soTaiKhoanNganHang: 123456789 }],
    ['SĐT 9 số', { soDienThoai: '090500000' }],
    ['địa chỉ 256 ký tự', { diaChi: 'a'.repeat(256) }],
  ])('[NS-C-16] nhanvien PATCH /toi %s → 400, DB không đổi', async (_, body) => {
    const truoc = await layNv(NV.nhanvien);
    expect((await goi('patch', '/nhanVien/toi', token.nhanvien).send(body)).status).toBe(400);
    expect(await layNv(NV.nhanvien)).toEqual(truoc);
  });

  test('[NS-C-17] hr, nhanvien PATCH giá trị y nguyên → "Không có thông tin nào thay đổi", không ghi nhật ký', async () => {
    const truoc = await layNv(NV.nhanvien);
    const { soDienThoai, diaChi, soTaiKhoanNganHang, tenNganHang, hoVaTen, gioiTinh, ngaySinh, ngayVaoLam } = truoc;
    const lienHe = { soDienThoai, diaChi, soTaiKhoanNganHang, tenNganHang };
    const cacKq = [
      await sua(NV.nhanvien, { ...lienHe, hoVaTen, gioiTinh, ngaySinh, ngayVaoLam }),
      await goi('patch', '/nhanVien/toi', token.nhanvien).send(lienHe),
    ];
    for (const res of cacKq) {
      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Không có thông tin nào thay đổi');
    }
    expect(await layNv(NV.nhanvien)).toEqual(truoc);
    expect(await layNhatKy('SUA_NHAN_VIEN')).toHaveLength(0);
    expect(await layNhatKy('CAP_NHAT_HO_SO_CA_NHAN')).toHaveLength(0);
  });

  test.each(['hoVaTen', 'ngaySinh', 'ngayVaoLam', 'gioiTinh'])('[NS-C-18] PATCH %s = null hoặc "" → 400', async (cot) => {
    const truoc = await layNv(NV.nhanvien2);
    for (const giaTri of [null, '']) expect((await sua(NV.nhanvien2, { [cot]: giaTri })).status).toBe(400);
    expect(await layNv(NV.nhanvien2)).toEqual(truoc);
  });

  const MOC = '2024-03-01';
  test.each([
    ['hợp đồng', (id) => taoHopDong(id, { ngayBatDau: MOC })],
    ['chấm công', (id) => chen('banghichamcong', { nhanVienId: id, ngayChamCong: MOC, gioVao: '08:00:00', gioRa: '17:00:00' })],
    ['đơn nghỉ', (id) => taoDon(id, { ngayBatDau: MOC, ngayKetThuc: MOC, trangThai: 'DA_DUYET' })],
  ])('[NS-C-19] ngày vào làm sau ngày %s sớm nhất → 409; bằng đúng ngày đó → 200 kèm canhBao', async (_, taoPhatSinh) => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    await taoPhatSinh(nv.id);
    const sau = await sua(nv.id, { ngayVaoLam: '2024-03-02' });
    expect(sau.status).toBe(409);
    expect(sau.body.message).toContain(MOC);
    expect((await layNv(nv.id)).ngayVaoLam).toBe('2024-01-02');
    const bang = await sua(nv.id, { ngayVaoLam: MOC });
    expect(bang.status).toBe(200);
    expect(bang.body.data.canhBao).toMatch(/quỹ phép/);
    expect((await layNv(nv.id)).ngayVaoLam).toBe(MOC);
  });

  test('[NS-C-20] hai HR sửa song song khác trường → không mất thay đổi', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const kq = await Promise.all([sua(nv.id, { diaChi: 'Hội An' }), sua(nv.id, { soDienThoai: '0911222333' }, token.hr2)]);
    expect(kq.map((r) => r.status)).toEqual([200, 200]);
    expect(await layNv(nv.id)).toMatchObject({ diaChi: 'Hội An', soDienThoai: '0911222333' });
    expect(await layNhatKy('SUA_NHAN_VIEN')).toHaveLength(2);
  });

  test('[NS-C-20] hai HR sửa song song cùng trường → người sau thắng, nhật ký nối đúng cũ → mới', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt, { hoVaTen: 'Tên Gốc' });
    const kq = await Promise.all([sua(nv.id, { hoVaTen: 'Tên Một' }), sua(nv.id, { hoVaTen: 'Tên Hai' }, token.hr2)]);
    expect(kq.map((r) => r.status)).toEqual([200, 200]);
    const cuoi = (await layNv(nv.id)).hoVaTen;
    const giua = cuoi === 'Tên Một' ? 'Tên Hai' : 'Tên Một';
    expect((await layNhatKy('SUA_NHAN_VIEN')).map((d) => d.chiTiet)).toEqual([
      `${nv.ma}: hoVaTen: Tên Gốc -> ${giua}`,
      `${nv.ma}: hoVaTen: ${giua} -> ${cuoi}`,
    ]);
  });

  test('[NS-C-41] đổi ngày vào làm của NV chưa phát sinh gì → API trả canhBao quỹ phép', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const res = await sua(nv.id, { ngayVaoLam: '2024-06-03' });
    expect(res.status).toBe(200);
    expect(res.body.data.canhBao).toMatch(/kiểm tra lại quỹ phép/);
  });

  test('[NS-C-42] nhanvien sửa SĐT của mình → response vẫn có quản lý trực tiếp NV0003', async () => {
    const res = await goi('patch', '/nhanVien/toi', token.nhanvien).send({ soDienThoai: '0987654321' });
    expect(res.status).toBe(200);
    expect(res.body.data.quanLyTrucTiep).toMatchObject({ id: NV.quanly, maNhanVien: 'NV0003' });
    const xemLai = await goi('get', '/nhanVien/toi', token.nhanvien);
    expect(xemLai.body.data.quanLyTrucTiep).toEqual(res.body.data.quanLyTrucTiep);
  });

  test.each(['TAM_NGHI', 'DA_NGHI_VIEC'])('[NS-C-50] sửa STK của người %s để quyết toán → 200, có nhật ký', async (trangThaiLamViec) => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt, { trangThaiLamViec });
    const res = await sua(nv.id, { soTaiKhoanNganHang: '1234567890', tenNganHang: 'ACB' });
    expect(res.status).toBe(200);
    expect(await layNv(nv.id)).toMatchObject({ soTaiKhoanNganHang: '1234567890', tenNganHang: 'ACB', trangThaiLamViec });
    expect(await layNhatKy('SUA_NHAN_VIEN')).toHaveLength(1);
  });
});

describe('NS-C: điều chuyển', () => {
  test('[NS-C-21] sang phòng khác → nhật ký đủ; quanLy cũ mất, quanLy mới thấy ngay', async () => {
    const [a, b] = [await taoPhong(), await taoPhong()];
    const [tkCu, tkMoi] = [await layToken((await taoTruong(a)).ten), await layToken((await taoTruong(b)).ten)];
    const nv = await taoNhanVien(a.vt);
    const xem = async () => [(await goi('get', `/nhanVien/${nv.id}`, tkCu)).status, (await goi('get', `/nhanVien/${nv.id}`, tkMoi)).status];
    expect(await xem()).toEqual([200, 404]);
    expect((await dieuChuyen(nv.id, b.vt)).status).toBe(200);
    expect(await xem()).toEqual([404, 200]);
    const nk = await layNhatKy('DIEU_CHUYEN_NHAN_VIEN');
    expect(nk).toHaveLength(1);
    expect(nk[0]).toMatchObject({ nguoiDungId: ND.hr, diaChiIP: expect.any(String) });
    expect(nk[0].chiTiet).toBe(`${nv.ma}: Lập trình viên - ${a.tenPhongBan} -> Lập trình viên - ${b.tenPhongBan}. Lý do: ${LY_DO}`);
  });

  test('[NS-C-22] đúng vị trí hiện tại → 400; vị trí không tồn tại → 404', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    expect((await dieuChuyen(nv.id, vt)).status).toBe(400);
    expect((await dieuChuyen(nv.id, 2147483647)).status).toBe(404);
    expect((await layNv(nv.id)).chucDanhPhongBanId).toBe(vt);
  });

  test.each(['vị trí', 'phòng ban', 'chức danh'])('[NS-C-22] %s đích đã ngừng → 409', async (loai) => {
    const [a, b] = [await taoPhong(), await taoPhong()];
    const chucDanhId = await chen('chucdanh', { maChucDanh: maMoi('KBCD'), tenChucDanh: 'Chức danh kịch bản', capBac: 'Nhân viên' });
    const dich = await taoViTri(b.id, chucDanhId);
    const cauLenh = {
      'vị trí': ["UPDATE chucdanhphongban SET trangThai = 'NGUNG_AP_DUNG' WHERE id = ?", dich],
      'phòng ban': ["UPDATE phongban SET trangThai = 'NGUNG_HOAT_DONG' WHERE id = ?", b.id],
      'chức danh': ["UPDATE chucdanh SET trangThai = 'NGUNG_HOAT_DONG' WHERE id = ?", chucDanhId],
    };
    const [sql, id] = cauLenh[loai];
    await pool.execute(sql, [id]);
    const nv = await taoNhanVien(a.vt);
    const res = await dieuChuyen(nv.id, dich);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/ngừng hoạt động/);
    expect((await layNv(nv.id)).chucDanhPhongBanId).toBe(a.vt);
  });

  test('[NS-C-23] trưởng phòng đổi chức danh trong chính phòng mình → 200, vẫn là trưởng', async () => {
    const phong = await taoPhong();
    const truong = await taoTruong(phong);
    const vtKhac = await taoViTri(phong.id, CD.TP);
    expect((await dieuChuyen(truong.id, vtKhac)).status).toBe(200);
    expect((await layNv(truong.id)).chucDanhPhongBanId).toBe(vtKhac);
    expect((await layDong('phongban', phong.id)).truongBoPhanId).toBe(truong.id);
  });

  test('[NS-C-24] hai HR điều chuyển cùng NV sang hai vị trí song song → số nhật ký = số lần thành công', async () => {
    const [a, b, c] = [await taoPhong(), await taoPhong(), await taoPhong()];
    const nv = await taoNhanVien(a.vt);
    const kq = await Promise.all([dieuChuyen(nv.id, b.vt), dieuChuyen(nv.id, c.vt, token.hr2)]);
    const ma = kq.map((r) => r.status);
    expect(ma).toContain(200);
    ma.forEach((s) => expect([200, 409]).toContain(s));
    const nk = await layNhatKy('DIEU_CHUYEN_NHAN_VIEN');
    expect(nk).toHaveLength(ma.filter((s) => s === 200).length);
    const { chucDanhPhongBanId } = await layNv(nv.id);
    expect([b.vt, c.vt]).toContain(chucDanhPhongBanId);
    // Nhật ký cuối cùng dẫn tới đúng vị trí đang lưu
    const phongCuoi = chucDanhPhongBanId === b.vt ? b : c;
    expect(nk.at(-1).chiTiet).toContain(`-> Lập trình viên - ${phongCuoi.tenPhongBan}`);
  });

  test('[NS-C-39] còn 1 chỗ: thêm mới và điều chuyển vào song song → đúng một thành công', async () => {
    const [a, dich] = [await taoPhong(), await taoPhong(1)];
    const nv = await taoNhanVien(a.vt);
    const kq = await Promise.all([them(bodyMoi(dich.vt)), dieuChuyen(nv.id, dich.vt, token.hr2)]);
    const ma = kq.map((r) => r.status);
    expect(ma.filter((s) => s < 300)).toHaveLength(1);
    expect(ma.filter((s) => s === 409)).toHaveLength(1);
    expect(kq.find((r) => r.status === 409).body.message).toMatch(/đã đủ định biên/);
    expect(await demDong('nhanvien', 'chucDanhPhongBanId = ?', [dich.vt])).toBe(1);
  });

  test('[NS-C-43] điều chuyển NV0005 sang PKD → response có quản lý trực tiếp là trưởng PKD', async () => {
    const res = await dieuChuyen(NV.nhanvien, VT_NVKD);
    expect(res.status).toBe(200);
    expect(res.body.data.phongBanId).toBe(PB.PKD);
    expect(res.body.data.quanLyTrucTiep).toMatchObject({ id: NV.quanly2, maNhanVien: 'NV0009' });
  });

  test('[NS-C-49] bấm "Điều chuyển" hai lần → một nhật ký, lần hai 400 hoặc 409', async () => {
    const [a, b] = [await taoPhong(), await taoPhong()];
    const nv = await taoNhanVien(a.vt);
    const ma = (await Promise.all([dieuChuyen(nv.id, b.vt), dieuChuyen(nv.id, b.vt)])).map((r) => r.status).sort();
    expect(ma[0]).toBe(200);
    expect([400, 409]).toContain(ma[1]);
    expect((await layNv(nv.id)).chucDanhPhongBanId).toBe(b.vt);
    expect(await layNhatKy('DIEU_CHUYEN_NHAN_VIEN')).toHaveLength(1);
  });

  test('[NS-C-55] trưởng kiêm nhiệm phòng B chuyển từ A sang C → 200, vẫn là trưởng B, vẫn có quanLy', async () => {
    const [a, b, c] = [await taoPhong(), await taoPhong(), await taoPhong()];
    const nv = await taoNhanVien(a.vt, { vaiTro: ['nhanVien', 'quanLy'] });
    await datTruong(b.id, nv.id);
    expect((await dieuChuyen(nv.id, c.vt)).status).toBe(200);
    expect((await layNv(nv.id)).chucDanhPhongBanId).toBe(c.vt);
    expect((await layDong('phongban', b.id)).truongBoPhanId).toBe(nv.id);
    expect(await layVaiTro(nv.nguoiDungId)).toContain('quanLy');
  });

  test('[NS-C-55] người vừa thuộc vừa làm trưởng A chuyển sang C → 409, DB không đổi', async () => {
    const [a, c] = [await taoPhong(), await taoPhong()];
    const truong = await taoTruong(a);
    const res = await dieuChuyen(truong.id, c.vt);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/trưởng bộ phận/);
    expect((await layNv(truong.id)).chucDanhPhongBanId).toBe(a.vt);
  });
});

describe('NS-C: đổi trạng thái lao động', () => {
  test.each([
    ['THU_VIEC', 'CHINH_THUC'],
    ['THU_VIEC', 'TAM_NGHI'],
    ['THU_VIEC', 'DA_NGHI_VIEC'],
    ['CHINH_THUC', 'TAM_NGHI'],
    ['CHINH_THUC', 'DA_NGHI_VIEC'],
    ['TAM_NGHI', 'CHINH_THUC'],
    ['TAM_NGHI', 'DA_NGHI_VIEC'],
    ['DA_NGHI_VIEC', 'THU_VIEC'],
    ['DA_NGHI_VIEC', 'CHINH_THUC'],
  ])('[NS-C-25] %s → %s: 200, nhật ký có IP, cũ → mới, lý do', async (cu, moi) => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt, { trangThaiLamViec: cu });
    const res = await doiTrangThai(nv.id, { trangThaiLamViec: moi, lyDo: LY_DO });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('quanLyTrucTiep');
    expect(await layTrangThai(nv.id)).toBe(moi);
    expect(await layNhatKy('DOI_TRANG_THAI_LAM_VIEC')).toEqual([
      { nguoiDungId: ND.hr, diaChiIP: expect.any(String), chiTiet: `${nv.ma}: ${cu} -> ${moi}. Lý do: ${LY_DO}` },
    ]);
  });

  test.each([
    ['CHINH_THUC', 'THU_VIEC'],
    ['DA_NGHI_VIEC', 'TAM_NGHI'],
    ['THU_VIEC', 'THU_VIEC'],
    ['CHINH_THUC', 'CHINH_THUC'],
    ['TAM_NGHI', 'TAM_NGHI'],
    ['DA_NGHI_VIEC', 'DA_NGHI_VIEC'],
    ['CHINH_THUC', 'PENDING'],
    ['CHINH_THUC', undefined],
  ])('[NS-C-26] %s → %s: 400, DB không đổi', async (cu, moi) => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt, { trangThaiLamViec: cu });
    expect((await doiTrangThai(nv.id, { trangThaiLamViec: moi, lyDo: LY_DO })).status).toBe(400);
    expect(await layTrangThai(nv.id)).toBe(cu);
    expect(await layNhatKy('DOI_TRANG_THAI_LAM_VIEC')).toHaveLength(0);
  });

  test('[NS-C-27] tạm nghỉ từ thử việc → quay lại THU_VIEC 200', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt, { trangThaiLamViec: 'THU_VIEC' });
    expect((await doiTrangThai(nv.id, { trangThaiLamViec: 'TAM_NGHI' })).status).toBe(200);
    expect((await doiTrangThai(nv.id, { trangThaiLamViec: 'THU_VIEC' })).status).toBe(200);
    expect(await layTrangThai(nv.id)).toBe('THU_VIEC');
  });

  test('[NS-C-27] tạm nghỉ từ chính thức (NV0011) → THU_VIEC 400', async () => {
    expect((await doiTrangThai(NV.nhanvien4, { trangThaiLamViec: 'THU_VIEC' })).status).toBe(400);
    expect(await layTrangThai(NV.nhanvien4)).toBe('TAM_NGHI');
  });

  test('[NS-C-45] NV0011 chọn Thử việc bị từ chối bằng nhãn tiếng Việt, không lộ mã', async () => {
    const res = await doiTrangThai(NV.nhanvien4, { trangThaiLamViec: 'THU_VIEC' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Tạm nghỉ sang Thử việc/);
    expect(res.body.message).not.toMatch(/TAM_NGHI|THU_VIEC/);
    expect(await layTrangThai(NV.nhanvien4)).toBe('TAM_NGHI');
  });

  test('[NS-C-32] quay lại sau nghỉ việc → mở tài khoản, nhật ký; token cũ vẫn 401', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const tkCu = await layToken(nv.ten);
    expect((await choNghiViec(nv.id)).status).toBe(200);
    expect(await layTrangThaiTk(nv.nguoiDungId)).toBe('KHOA');
    expect((await goi('get', '/nhanVien/toi', tkCu)).status).toBe(401);
    const res = await doiTrangThai(nv.id, { trangThaiLamViec: 'CHINH_THUC' });
    expect(res.status).toBe(200);
    expect(res.body.data.canhBao ?? '').not.toMatch(/bị khóa/);
    expect(await layTrangThaiTk(nv.nguoiDungId)).toBe('DANG_HOAT_DONG');
    expect(await layNhatKy('MO_KHOA_TAI_KHOAN_NGHI_VIEC')).toHaveLength(1);
    expect((await goi('get', '/nhanVien/toi', tkCu)).status).toBe(401);
    expect((await dangNhap(nv.ten)).status).toBe(200);
  });

  test('[NS-C-33] tài khoản do Admin khóa trước → quay lại vẫn KHOA và báo cần Admin mở khóa', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    expect((await goi('post', `/nguoiDung/${nv.nguoiDungId}/khoa`, token.admin).send({ lyDo: LY_DO })).status).toBe(200);
    expect((await choNghiViec(nv.id)).status).toBe(200);
    const res = await doiTrangThai(nv.id, { trangThaiLamViec: 'CHINH_THUC' });
    expect(res.status).toBe(200);
    expect(res.body.data.canhBao).toMatch(/vẫn đang bị khóa, cần Admin mở khóa/);
    expect(await layTrangThaiTk(nv.nguoiDungId)).toBe('KHOA');
    expect(await layNhatKy('MO_KHOA_TAI_KHOAN_NGHI_VIEC')).toHaveLength(0);
  });

  test.each(['đã đủ định biên', 'đã ngừng'])(
    '[NS-C-34] vị trí cũ %s → quay lại 409; điều chuyển trước rồi quay lại → 200',
    async (loai) => {
      const [cu, moi] = [await taoPhong(1), await taoPhong()];
      const nv = await taoNhanVien(cu.vt);
      expect((await choNghiViec(nv.id)).status).toBe(200);
      if (loai === 'đã đủ định biên') await taoNhanVien(cu.vt);
      else await pool.execute("UPDATE chucdanhphongban SET trangThai = 'NGUNG_AP_DUNG' WHERE id = ?", [cu.vt]);
      expect((await doiTrangThai(nv.id, { trangThaiLamViec: 'CHINH_THUC' })).status).toBe(409);
      expect(await layTrangThai(nv.id)).toBe('DA_NGHI_VIEC');
      expect(await layTrangThaiTk(nv.nguoiDungId)).toBe('KHOA');
      expect((await dieuChuyen(nv.id, moi.vt)).status).toBe(200);
      expect((await doiTrangThai(nv.id, { trangThaiLamViec: 'CHINH_THUC' })).status).toBe(200);
      expect(await layTrangThaiTk(nv.nguoiDungId)).toBe('DANG_HOAT_DONG');
    },
  );

  test.each(['Admin', 'giamDoc', 'HR'])('[NS-C-35] đích có vai trò %s → nghỉ việc 403, tạm nghỉ 200', async (vaiTro) => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt, { vaiTro: ['nhanVien', vaiTro] });
    const nghi = await choNghiViec(nv.id);
    expect(nghi.status).toBe(403);
    expect(nghi.body.message).toMatch(/Admin thu hồi vai trò/);
    expect(await layTrangThai(nv.id)).toBe('CHINH_THUC');
    expect(await layTrangThaiTk(nv.nguoiDungId)).toBe('DANG_HOAT_DONG');
    expect((await doiTrangThai(nv.id, { trangThaiLamViec: 'TAM_NGHI' })).status).toBe(200);
  });

  test('[NS-C-36] song song ký HĐ chính thức và tạm nghỉ → nhật ký nối đúng trạng thái trước đó', async () => {
    const { vt } = await taoPhong();
    for (let lan = 0; lan < SO_LAN_LAP; lan += 1) {
      const nv = await taoNhanVien(vt, { trangThaiLamViec: 'THU_VIEC' });
      const hopDong = {
        nhanVienId: nv.id,
        loaiHopDong: 'KHONG_XAC_DINH_THOI_HAN',
        ngayBatDau: ngayHomNay(),
        luongCoBan: 10000000,
        chuyenChinhThuc: true,
      };
      const [ky, nghi] = await Promise.all([
        goi('post', '/hopDong', token.hr2).send(hopDong),
        doiTrangThai(nv.id, { trangThaiLamViec: 'TAM_NGHI' }),
      ]);
      expect([ky.status, nghi.status]).toEqual([201, 200]);
      const cacBuoc = (await layNhatKy('DOI_TRANG_THAI_LAM_VIEC'))
        .filter((d) => d.chiTiet.startsWith(`${nv.ma}: `))
        .map((d) =>
          d.chiTiet
            .match(/: (\w+) -> (\w+)/)
            .slice(1)
            .join('>'),
        );
      expect([
        ['THU_VIEC>CHINH_THUC', 'CHINH_THUC>TAM_NGHI'], // hợp đồng xong trước
        ['THU_VIEC>TAM_NGHI'], // tạm nghỉ xong trước: hợp đồng không tự đổi trạng thái người đang tạm nghỉ
      ]).toContainEqual(cacBuoc);
      expect(await layTrangThai(nv.id)).toBe('TAM_NGHI');
    }
  });

  test.each([
    ['lyDo 201 ký tự', 'a'.repeat(201)],
    ['lyDo không phải chuỗi', 12345],
  ])('[NS-C-40] %s → 400 ở đổi trạng thái và điều chuyển', async (_, lyDo) => {
    const [a, b] = [await taoPhong(), await taoPhong()];
    const nv = await taoNhanVien(a.vt);
    const truoc = await layNv(nv.id);
    expect((await doiTrangThai(nv.id, { trangThaiLamViec: 'TAM_NGHI', lyDo })).status).toBe(400);
    expect((await goi('post', `/nhanVien/${nv.id}/dieuChuyen`, token.hr).send({ chucDanhPhongBanId: b.vt, lyDo })).status).toBe(400);
    expect(await layNv(nv.id)).toEqual(truoc);
  });

  test('[NS-C-47] 15 request đổi trạng thái / điều chuyển song song → đều có phản hồi, backend không treo', async () => {
    const [a, b] = [await taoPhong(), await taoPhong()];
    const cacNv = [];
    for (let i = 0; i < 15; i += 1) cacNv.push(await taoNhanVien(a.vt));
    const thaoTac = (nv, i) => (i % 2 ? dieuChuyen(nv.id, b.vt) : doiTrangThai(nv.id, { trangThaiLamViec: 'TAM_NGHI' }));
    const kq = await choToiDa(Promise.all(cacNv.map(thaoTac)));
    expect(kq).toHaveLength(15);
    for (const [i, res] of kq.entries()) {
      expect([200, 409]).toContain(res.status);
      const nv = await layNv(cacNv[i].id);
      const daDoi = i % 2 ? nv.chucDanhPhongBanId === b.vt : nv.trangThaiLamViec === 'TAM_NGHI';
      expect(daDoi).toBe(res.status === 200);
    }
    expect((await choToiDa(goi('get', '/nhanVien', token.hr))).status).toBe(200);
  });

  test.each([
    ['không có HĐ', null, true],
    ['chỉ có HĐ thử việc', { loaiHopDong: 'THU_VIEC', ngayBatDau: ngayHomNayCong(-30), ngayKetThuc: ngayHomNayCong(30) }, true],
    ['HĐ chính thức đã hết hạn', { loaiHopDong: 'XAC_DINH_THOI_HAN', ngayKetThuc: ngayHomNayCong(-1) }, true],
    ['HĐ chính thức còn hạn', { loaiHopDong: 'XAC_DINH_THOI_HAN', ngayKetThuc: ngayHomNayCong(30) }, false],
  ])('[NS-C-52] THU_VIEC %s lên CHINH_THUC → 200, canhBao đúng', async (_, hopDong, coCanhBao) => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt, { trangThaiLamViec: 'THU_VIEC' });
    if (hopDong) await taoHopDong(nv.id, hopDong);
    const res = await doiTrangThai(nv.id, { trangThaiLamViec: 'CHINH_THUC' });
    expect(res.status).toBe(200);
    if (coCanhBao) expect(res.body.data.canhBao).toMatch(/chưa có hợp đồng lao động chính thức/);
    else expect(res.body.data).not.toHaveProperty('canhBao');
  });

  test('[NS-C-53] tạm nghỉ khi còn đơn chờ → 200, canhBao nêu số đơn, đơn giữ nguyên', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const donIds = [await taoDon(nv.id), await taoDon(nv.id, { ngayBatDau: '2031-03-04', ngayKetThuc: '2031-03-04' })];
    const res = await doiTrangThai(nv.id, { trangThaiLamViec: 'TAM_NGHI' });
    expect(res.status).toBe(200);
    expect(res.body.data.canhBao).toMatch(/2 đơn nghỉ phép chờ duyệt/);
    for (const id of donIds) expect((await layDong('dondexuatnghiphep', id)).trangThai).toBe('CHO_DUYET');
  });

  test.each(['TAM_NGHI', 'DA_NGHI_VIEC'])('[NS-C-56] %s không có HĐ chính thức lên CHINH_THUC → canhBao', async (trangThai) => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt, { trangThaiLamViec: 'THU_VIEC' });
    expect((await doiTrangThai(nv.id, { trangThaiLamViec: trangThai, lyDo: LY_DO })).status).toBe(200);
    const res = await doiTrangThai(nv.id, { trangThaiLamViec: 'CHINH_THUC' });
    expect(res.status).toBe(200);
    expect(res.body.data.canhBao).toMatch(/chưa có hợp đồng lao động chính thức/);
  });
});

describe('NS-C: cho nghỉ việc', () => {
  test('[NS-C-28] có HĐ, đơn chờ, phiếu KPI chờ → chấm dứt, hủy, trả nháp, khóa tài khoản, đủ nhật ký', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const hdId = await taoHopDong(nv.id);
    const donId = await taoDon(nv.id);
    const phieuId = await taoPhieuKpi(nv.id, 'CHO_DUYET');
    expect((await choNghiViec(nv.id)).status).toBe(200);
    expect(await layTrangThai(nv.id)).toBe('DA_NGHI_VIEC');
    expect(await layDong('hopdonglaodong', hdId)).toMatchObject({ trangThai: 'DA_CHAM_DUT', ngayKetThuc: ngayHomNay() });
    const [ls] = await pool.execute('SELECT * FROM lichsuhopdong WHERE hopDongLaoDongId = ?', [hdId]);
    expect(ls).toHaveLength(1);
    expect(ls[0]).toMatchObject({ hanhDong: 'CHAM_DUT', trangThaiCu: 'HIEU_LUC', trangThaiMoi: 'DA_CHAM_DUT', nguoiThucHienId: NV.hr });
    expect(ls[0].lyDoThayDoi).toContain(LY_DO);
    expect((await layDong('dondexuatnghiphep', donId)).trangThai).toBe('DA_HUY');
    expect((await layDong('phieudanhgiakpi', phieuId)).trangThai).toBe('BAN_NHAP');
    expect(await layTrangThaiTk(nv.nguoiDungId)).toBe('KHOA');
    for (const hanhDong of ['DOI_TRANG_THAI_LAM_VIEC', 'CHAM_DUT_HOP_DONG', 'KHOA_TAI_KHOAN_NGHI_VIEC']) {
      const nk = await layNhatKy(hanhDong);
      expect(nk).toHaveLength(1);
      expect(nk[0].diaChiIP).toEqual(expect.any(String));
      expect(nk[0].chiTiet).toContain(nv.ma);
    }
  });

  test('[NS-C-29] còn bảng lương nháp, yêu cầu công, đề xuất KTKL → canhBao đủ các mục', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    await taoHopDong(nv.id);
    await taoDon(nv.id);
    await taoPhieuKpi(nv.id, 'CHO_DUYET');
    const bangId = await chen('bangtonghopluong', { maBangLuong: 'BL2031-01', thang: 1, nam: 2031, nguoiLapId: NV.hr });
    await chen('phieuluongnhanvien', { bangTongHopLuongId: bangId, nhanVienId: nv.id, soNgayCongThucTe: 20, luongCoBan: 10000000 });
    await chen('yeucaudieuchinhchamcong', { nhanVienId: nv.id, ngayCanDieuChinh: ngayHomNay(), lyDoGiaiTrinh: 'Quên chấm công' });
    await chen('dexuatkhenthuongkyluat', {
      nguoiDeXuatId: NV.quanly,
      nhanVienId: nv.id,
      loaiDeXuat: 'KHEN_THUONG',
      tieuDe: 'Khen thưởng kịch bản',
      lyDo: LY_DO,
    });
    const res = await choNghiViec(nv.id);
    expect(res.status).toBe(200);
    for (const mau of [
      /Bảng lương nháp .*BL2031-01/,
      /hủy 1 đơn nghỉ phép có ngày sau ngày nghỉ việc/,
      /1 phiếu KPI chờ duyệt về bản nháp/,
      /1 yêu cầu điều chỉnh công/,
      /1 đề xuất KTKL/,
    ]) {
      expect(res.body.data.canhBao).toMatch(mau);
    }
  });

  test('[NS-C-30] HĐ đã quá hạn giữ nguyên; HĐ tương lai kết thúc = ngày bắt đầu', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const quaHan = await taoHopDong(nv.id, { loaiHopDong: 'XAC_DINH_THOI_HAN', ngayKetThuc: '2024-12-31' });
    const batDau = ngayHomNayCong(30);
    const tuongLai = await taoHopDong(nv.id, { loaiHopDong: 'XAC_DINH_THOI_HAN', ngayBatDau: batDau, ngayKetThuc: ngayHomNayCong(300) });
    expect((await choNghiViec(nv.id)).status).toBe(200);
    expect(await layDong('hopdonglaodong', quaHan)).toMatchObject({ trangThai: 'HIEU_LUC', ngayKetThuc: '2024-12-31' });
    expect(await layDong('hopdonglaodong', tuongLai)).toMatchObject({ trangThai: 'DA_CHAM_DUT', ngayBatDau: batDau, ngayKetThuc: batDau });
    expect(await demDong('lichsuhopdong', 'hopDongLaoDongId IN (?)', [[quaHan, tuongLai]])).toBe(1);
  });

  test('[NS-C-31] HR không có hồ sơ cho nghỉ việc người còn HĐ → 403, rollback toàn bộ', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const hdId = await taoHopDong(nv.id);
    const tk = await layToken((await taoTaiKhoan(['HR'])).ten);
    const truoc = [await layNv(nv.id), await layDong('hopdonglaodong', hdId)];
    const res = await choNghiViec(nv.id, tk);
    expect(res.status).toBe(403);
    expect([await layNv(nv.id), await layDong('hopdonglaodong', hdId)]).toEqual(truoc);
    expect(await layTrangThaiTk(nv.nguoiDungId)).toBe('DANG_HOAT_DONG');
    for (const hanhDong of ['DOI_TRANG_THAI_LAM_VIEC', 'CHAM_DUT_HOP_DONG', 'KHOA_TAI_KHOAN_NGHI_VIEC']) {
      expect(await layNhatKy(hanhDong)).toHaveLength(0);
    }
  });

  test('[NS-C-37] hai HR cùng cho nghỉ việc song song → một 200, một 400; một lịch sử HĐ, một nhật ký khóa', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const hdId = await taoHopDong(nv.id);
    const kq = await Promise.all([choNghiViec(nv.id), choNghiViec(nv.id, token.hr2)]);
    expect(kq.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(kq.find((r) => r.status === 400).body.message).toMatch(/đã ở trạng thái này/);
    expect(await demDong('lichsuhopdong', 'hopDongLaoDongId = ?', [hdId])).toBe(1);
    expect(await layNhatKy('KHOA_TAI_KHOAN_NGHI_VIEC')).toHaveLength(1);
    expect(await layNhatKy('DOI_TRANG_THAI_LAM_VIEC')).toHaveLength(1);
  });

  test('[NS-C-38] NV gửi đơn đúng lúc bị cho nghỉ việc → không còn đơn CHO_DUYET', async () => {
    const { vt } = await taoPhong();
    const ngay = layNgayLamViec(ngayHomNayCong(30), ngayHomNayCong(60))[0];
    for (let lan = 0; lan < SO_LAN_LAP; lan += 1) {
      const nv = await taoNhanVien(vt);
      const tk = await layToken(nv.ten);
      const don = { loaiNghiPhepId: LOAI.KHONG_LUONG, ngayBatDau: ngay, ngayKetThuc: ngay, lyDo: 'Giải quyết việc gia đình' };
      const [gui, nghi] = await Promise.all([goi('post', '/donNghiPhep', tk).send(don), choNghiViec(nv.id)]);
      expect(nghi.status).toBe(200);
      expect([201, 401, 409]).toContain(gui.status);
      expect(await layTrangThai(nv.id)).toBe('DA_NGHI_VIEC');
      expect(await demDong('dondexuatnghiphep', "nhanVienId = ? AND trangThai = 'CHO_DUYET'", [nv.id])).toBe(0);
    }
  });

  test.each([[undefined], ['   ']])('[NS-C-51] nghỉ việc với lyDo = %j → 400, DB không đổi', async (lyDo) => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const truoc = await layNv(nv.id);
    const res = await doiTrangThai(nv.id, { trangThaiLamViec: 'DA_NGHI_VIEC', lyDo });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Lý do nghỉ việc không được để trống');
    expect(await layNv(nv.id)).toEqual(truoc);
    expect(await layTrangThaiTk(nv.nguoiDungId)).toBe('DANG_HOAT_DONG');
  });

  test('[NS-C-51] trạng thái khác không có lyDo → 200', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    expect((await doiTrangThai(nv.id, { trangThaiLamViec: 'TAM_NGHI' })).status).toBe(200);
    expect(await layTrangThai(nv.id)).toBe('TAM_NGHI');
  });

  test('[NS-C-54] còn đơn đã duyệt sau hôm nay → canhBao nêu số đơn, đơn và quỹ phép giữ nguyên', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const quyId = await chen('quyngayphep', { nhanVienId: nv.id, namHieuLuc: 2031, tongSoNgayPhep: 12, soNgayDaNghi: 1 });
    const donId = await taoDon(nv.id, { loaiNghiPhepId: LOAI.PHEP_NAM, trangThai: 'DA_DUYET' });
    // Đơn đã nghỉ xong không được đếm
    await taoDon(nv.id, { ngayBatDau: '2024-03-04', ngayKetThuc: '2024-03-04', trangThai: 'DA_DUYET' });
    const truoc = [await layDong('dondexuatnghiphep', donId), await layDong('quyngayphep', quyId)];
    const res = await choNghiViec(nv.id);
    expect(res.status).toBe(200);
    expect(res.body.data.canhBao).toMatch(/Còn 1 đơn nghỉ phép đã duyệt/);
    expect([await layDong('dondexuatnghiphep', donId), await layDong('quyngayphep', quyId)]).toEqual(truoc);
  });

  test('[NS-C-57] song song với gia hạn HĐ → HĐ đã chấm dứt không mang ngày kết thúc mới', async () => {
    const { vt } = await taoPhong();
    const [ketThucCu, ketThucMoi] = [ngayHomNayCong(100), ngayHomNayCong(200)];
    for (let lan = 0; lan < SO_LAN_LAP; lan += 1) {
      const nv = await taoNhanVien(vt);
      const hd = { loaiHopDong: 'XAC_DINH_THOI_HAN', ngayBatDau: ngayHomNayCong(-100), ngayKetThuc: ketThucCu };
      const hdId = await taoHopDong(nv.id, hd);
      const [nghi, giaHan] = await Promise.all([
        choNghiViec(nv.id),
        goi('post', `/hopDong/${hdId}/giaHan`, token.hr2).send({ ngayKetThucMoi: ketThucMoi, lyDo: LY_DO }),
      ]);
      expect(nghi.status).toBe(200);
      expect([200, 409]).toContain(giaHan.status);
      expect(await layDong('hopdonglaodong', hdId)).toMatchObject({ trangThai: 'DA_CHAM_DUT', ngayKetThuc: ngayHomNay() });
      // Bên chạy sau thấy dữ liệu mới nhất: lịch sử chấm dứt ghi đúng ngày kết thúc ngay trước đó
      const sql = 'SELECT hanhDong, ngayKetThucCu FROM lichsuhopdong WHERE hopDongLaoDongId = ? ORDER BY id';
      const [ls] = await pool.execute(sql, [hdId]);
      const chamDut = { hanhDong: 'CHAM_DUT', ngayKetThucCu: giaHan.status === 200 ? ketThucMoi : ketThucCu };
      expect(ls).toEqual(giaHan.status === 200 ? [{ hanhDong: 'GIA_HAN', ngayKetThucCu: ketThucCu }, chamDut] : [chamDut]);
    }
  });
});

describe('NS-C: tải đồng thời ngoài module', () => {
  test('[NS-C-58] 30 request gửi duyệt cùng phiếu KPI → đều có phản hồi, đúng một lần thành công', async () => {
    const { vt } = await taoPhong();
    const nv = await taoNhanVien(vt);
    const tk = await layToken(nv.ten);
    const phieuId = await taoPhieuKpi(nv.id, 'BAN_NHAP');
    const gui = () => goi('post', `/phieuDanhGiaKPI/${phieuId}/guiDuyet`, tk).send({});
    const ma = (await choToiDa(Promise.all(Array.from({ length: 30 }, gui)))).map((r) => r.status);
    expect(ma).toHaveLength(30);
    expect(ma.filter((s) => s === 200)).toHaveLength(1);
    expect(ma.filter((s) => s === 409)).toHaveLength(29);
    expect((await layDong('phieudanhgiakpi', phieuId)).trangThai).toBe('CHO_DUYET');
    expect(await layNhatKy('GUI_PHIEU_KPI')).toHaveLength(1);
    expect((await choToiDa(goi('get', '/nhanVien/toi', tk))).status).toBe(200);
  });
});

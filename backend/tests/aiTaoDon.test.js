const { randomUUID } = require('crypto');
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const aiClientService = require('../src/services/aiClientService');
const LoiUngDung = require('../src/utils/LoiUngDung');
const { gioiHanHoiDap, gioiHanXacNhan } = require('../src/routes/troLyAiRoutes');

// 5.5 AI tạo đơn qua chat. ai-service luôn mock bằng kho bản nháp trong bộ nhớ (chuyển trạng thái nguyên tử
// như SQLite thật). Dữ liệu đơn dùng tháng 12 của (năm hiện tại − 2): sau ngày vào làm NV0005, ngoài quỹ seed năm hiện tại ±1,
// quỹ năm đó tự cấp; điều chỉnh công dùng tháng 01 của năm kế tiếp (chưa chốt). Ngày luôn là thứ Hai đầu tiên của tháng
// (ngày làm việc) nên test không phụ thuộc năm chạy. Mọi bản ghi thêm được dọn theo mốc MAX(id).
const MAT_KHAU = 'MatKhau@123';
const NGUOI_DUNG = { admin: 1, giamdoc: 2, quanly: 3, hr: 4, nhanvien: 5 }; // nguoiDungId = nhanVienId trong seed
const NAM = new Date().getFullYear() - 2;
// Thứ Hai đầu tiên của tháng (YYYY-MM-DD), cộng thêm soNgay nếu cần ngày kế tiếp
function thuHaiDauTien(nam, thang, soNgay = 0) {
  const ngay = new Date(Date.UTC(nam, thang - 1, 1));
  ngay.setUTCDate(1 + ((8 - ngay.getUTCDay()) % 7) + soNgay);
  return ngay.toISOString().slice(0, 10);
}
const NGAY_NGHI = thuHaiDauTien(NAM, 12);
const NGAY_NGHI_KE = thuHaiDauTien(NAM, 12, 1);
// Thứ Hai thứ hai của tháng 1 (8–14/1): tránh Tết Dương lịch và ngày nghỉ bù
const NGAY_DIEU_CHINH = thuHaiDauTien(NAM + 1, 1, 7);
const token = {};
let anhChup;
let goiAi;
let kho;
let loiGoi;
let phanHoiXuLy;

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

const NGHI = { maLoaiNghiPhep: 'PHEP_NAM', ngayBatDau: NGAY_NGHI, ngayKetThuc: NGAY_NGHI, nuaNgay: false, lyDo: 'Việc gia đình' };
const DIEU_CHINH = { ngayCanDieuChinh: NGAY_DIEU_CHINH, gioVaoDeXuat: '08:00', gioRaDeXuat: '17:00', lyDoGiaiTrinh: 'Quên chấm công' };

function trangThaiHienTai(bn) {
  return bn.trangThai === 'CHO_XAC_NHAN' && bn.hetHan <= Date.now() ? 'HET_HAN' : bn.trangThai;
}
const xem = (bn) => ({ ...bn, trangThai: trangThaiHienTai(bn) });
function layTrongKho(id, nguoiDungId) {
  const bn = kho.get(id);
  if (!bn || bn.nguoiDungId !== Number(nguoiDungId)) throw new LoiUngDung(404, 'Không tìm thấy bản nháp đơn');
  return bn;
}

// Mô phỏng ai-service: /troLy/xuLy trả phanHoiXuLy(body); XEM_TRUOC_DON thì lưu bản nháp vào kho
function aiGia() {
  goiAi.mockImplementation(async (duongDan, { method = 'GET', body } = {}) => {
    loiGoi.push({ duongDan, method, body });
    if (duongDan === '/noiBo/troLy/xuLy' && method === 'POST') {
      const { banNhap, ...r } = phanHoiXuLy(body);
      const ketQua = { phienId: body.phienId, traLoi: 'ok', nguonTrichDan: [], cheDo: 'LLM', thoiGian: 'x', ...r };
      if (!banNhap) return ketQua;
      const bn = {
        id: randomUUID(),
        phienId: body.phienId,
        dauPhien: body.dauPhien,
        nguoiDungId: body.nguoiDungId,
        trangThai: 'CHO_XAC_NHAN',
        ketQua: null,
        hetHan: Date.now() + 30 * 60 * 1000,
        ...banNhap,
      };
      kho.set(bn.id, bn);
      return { ...ketQua, banNhapId: bn.id, banNhap: xem(bn) };
    }
    let m = duongDan.match(/^\/noiBo\/banNhap\/([^/?]+)\?nguoiDungId=(\d+)$/);
    if (m && method === 'GET') return xem(layTrongKho(decodeURIComponent(m[1]), m[2]));
    m = duongDan.match(/^\/noiBo\/banNhap\/([^/?]+)\/chuyenTrangThai$/);
    if (m && method === 'POST') {
      const bn = layTrongKho(decodeURIComponent(m[1]), body.nguoiDungId);
      // Kiểm tra + đặt đồng bộ (không await ở giữa) = nguyên tử như UPDATE ... WHERE trangThai = tu
      const daChuyen = trangThaiHienTai(bn) === body.tu;
      if (daChuyen) {
        bn.trangThai = body.sang;
        if (body.ketQua) bn.ketQua = body.ketQua;
      }
      return { daChuyen, banNhap: xem(bn) };
    }
    if (duongDan.startsWith('/noiBo/lichSu/')) return { tinNhan: [] };
    throw new Error(`Gọi ai-service ngoài dự kiến: ${method} ${duongDan}`);
  });
}

async function taoBanNhap(tk, loai, thamSo) {
  phanHoiXuLy = () => ({ loaiPhanHoi: 'XEM_TRUOC_DON', banNhap: { loai, thamSo } });
  const res = await goi('post', '/troLyAi/hoiDap', tk).send({ cauHoi: 'xin nghỉ phép' });
  expect(res.status).toBe(200);
  expect(res.body.data.loaiPhanHoi).toBe('XEM_TRUOC_DON');
  return res.body.data.banNhap.id;
}
const xacNhan = (tk, id) => goi('post', `/troLyAi/banNhap/${id}/xacNhan`, tk);

async function capQuy(nhanVienId, tong = 12) {
  await pool.execute('INSERT INTO quyngayphep (nhanVienId, namHieuLuc, tongSoNgayPhep, soNgayDaNghi) VALUES (?, ?, ?, 0)', [
    nhanVienId,
    NAM,
    tong,
  ]);
}
const lay = async (bang) => (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
const BANG = ['dondexuatnghiphep', 'yeucaudieuchinhchamcong', 'quyngayphep', 'nhatkyhethong', 'phientrochuyenai'];

beforeAll(async () => {
  for (const ten of Object.keys(NGUOI_DUNG)) {
    const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
    expect(res.status).toBe(200);
    token[ten] = res.body.data.token;
  }
});

beforeEach(async () => {
  anhChup = {};
  for (const b of BANG) anhChup[b] = await lay(b);
  kho = new Map();
  loiGoi = [];
  phanHoiXuLy = () => ({ loaiPhanHoi: 'TRA_LOI' });
  goiAi = jest.spyOn(aiClientService, 'goiAiService');
  aiGia();
  for (const id of Object.values(NGUOI_DUNG)) {
    await gioiHanHoiDap.resetKey(`nguoiDung:${id}`);
    await gioiHanXacNhan.resetKey(`nguoiDung:${id}`);
  }
});

afterEach(async () => {
  goiAi.mockRestore();
  for (const b of BANG) {
    await pool.execute(`DELETE FROM ${b} WHERE id > ?`, [anhChup[b]]);
    await pool.query(`ALTER TABLE ${b} AUTO_INCREMENT = 1`);
  }
});

afterAll(async () => {
  await pool.end();
});

// ---------------------------------------------------------------------------
describe('hoiDap mở rộng tạo đơn', () => {
  test.each(['TRA_LOI', 'HOI_LAI', 'QUY_PHEP'])('trả loaiPhanHoi %s, không có bản nháp', async (loai) => {
    phanHoiXuLy = () => ({ loaiPhanHoi: loai });
    const res = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'xin nghỉ phép' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, code: 200 });
    expect(res.body.data.loaiPhanHoi).toBe(loai);
    expect(res.body.data.banNhap).toBeNull();
  });

  test('ai-service cũ không trả loaiPhanHoi → mặc định TRA_LOI', async () => {
    phanHoiXuLy = () => ({});
    const res = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'quy chế?' });
    expect(res.body.data.loaiPhanHoi).toBe('TRA_LOI');
  });

  test('body gửi ai-service có nguoiDungId từ JWT, ngayHienTai, loaiNghiPhep, quyPhep', async () => {
    const res = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'xin nghỉ', nguoiDungId: 1 });
    expect(res.status).toBe(200);
    const { body } = loiGoi.find((g) => g.duongDan === '/noiBo/troLy/xuLy');
    expect(body.nguoiDungId).toBe(5);
    expect(body.ngayHienTai).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.ngayHienTai).toBe(new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }));
    expect(body.loaiNghiPhep).toEqual(expect.arrayContaining([{ maLoai: 'PHEP_NAM', tenLoai: 'Nghỉ phép năm' }]));
    for (const l of body.loaiNghiPhep) expect(Object.keys(l).sort()).toEqual(['maLoai', 'tenLoai']);
    expect(body.quyPhep).toEqual(
      expect.objectContaining({ nam: expect.any(Number), tongSoNgayPhep: expect.anything(), soNgayConLai: expect.anything() }),
    );
  });

  test('C7.3: body gửi ai-service kèm quyNamSau khi nhân viên đã có quỹ phép năm kế tiếp', async () => {
    const namSau = Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 4)) + 1;
    const [[quyCu]] = await pool.execute('SELECT tongSoNgayPhep, soNgayDaNghi FROM quyngayphep WHERE nhanVienId = 5 AND namHieuLuc = ?', [
      namSau,
    ]);
    await pool.execute(
      `INSERT INTO quyngayphep (nhanVienId, namHieuLuc, tongSoNgayPhep, soNgayDaNghi)
       VALUES (5, ?, 12, 1)
       ON DUPLICATE KEY UPDATE tongSoNgayPhep = 12, soNgayDaNghi = 1`,
      [namSau],
    );
    try {
      const res = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: `năm ${namSau} tôi còn bao nhiêu ngày phép` });
      expect(res.status).toBe(200);
      const { body } = loiGoi.find((g) => g.duongDan === '/noiBo/troLy/xuLy');
      expect(body.quyPhep.quyNamSau).toEqual(
        expect.objectContaining({ nam: namSau, tongSoNgayPhep: 12, soNgayDaNghi: 1, soNgayChoDuyet: expect.any(Number) }),
      );
      expect(body.quyPhep.quyNamSau.soNgayConLai).toBe(12 - 1 - body.quyPhep.quyNamSau.soNgayChoDuyet);
    } finally {
      if (quyCu) {
        await pool.execute('UPDATE quyngayphep SET tongSoNgayPhep = ?, soNgayDaNghi = ? WHERE nhanVienId = 5 AND namHieuLuc = ?', [
          quyCu.tongSoNgayPhep,
          quyCu.soNgayDaNghi,
          namSau,
        ]);
      } else {
        await pool.execute('DELETE FROM quyngayphep WHERE nhanVienId = 5 AND namHieuLuc = ?', [namSau]);
      }
    }
  });

  test('XEM_TRUOC_DON trả bản nháp kèm tenLoai và soNgayNghi', async () => {
    phanHoiXuLy = () => ({
      loaiPhanHoi: 'XEM_TRUOC_DON',
      banNhap: { loai: 'NGHI_PHEP', thamSo: { ...NGHI, ngayKetThuc: NGAY_NGHI_KE } },
    });
    const res = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'xin nghỉ phép' });
    expect(res.status).toBe(200);
    expect(res.body.data.banNhap).toMatchObject({ loai: 'NGHI_PHEP', trangThai: 'CHO_XAC_NHAN', tenLoai: 'Nghỉ phép năm', soNgayNghi: 2 });
    expect(res.body.data.banNhap.nguoiDungId).toBeUndefined();
  });

  test('ai-service tắt → 503 thân thiện', async () => {
    goiAi.mockImplementation(() => Promise.reject(new LoiUngDung(503, aiClientService.THONG_BAO_KHONG_KHA_DUNG)));
    const res = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'xin nghỉ phép' });
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ success: false, code: 503, message: aiClientService.THONG_BAO_KHONG_KHA_DUNG, data: null });
  });
});

// ---------------------------------------------------------------------------
describe('Xác nhận bản nháp', () => {
  test('nghỉ phép → 201, đơn AI_CHAT CHO_DUYET của chính người gọi dù thamSo có nhanVienId/trangThai lạ', async () => {
    await capQuy(5);
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', { ...NGHI, nhanVienId: 6, trangThai: 'DA_DUYET', nguoiDuyetId: 1 });
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ success: true, code: 201, data: { loai: 'NGHI_PHEP', id: expect.any(Number) } });
    const [[don]] = await pool.execute('SELECT * FROM dondexuatnghiphep WHERE id = ?', [res.body.data.id]);
    expect(don).toMatchObject({ nhanVienId: 5, trangThai: 'CHO_DUYET', phuongThucTao: 'AI_CHAT', nguoiDuyetId: null });
    expect(res.body.data.maDon).toBe(don.maDon);
    expect(kho.get(id)).toMatchObject({ trangThai: 'DA_TAO', ketQua: { id: don.id, maDon: don.maDon } });
    // Nhật ký AI_TAO_DON
    const [nk] = await pool.execute("SELECT nguoiDungId, chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = 'AI_TAO_DON'", [
      anhChup.nhatkyhethong,
    ]);
    expect(nk).toHaveLength(1);
    expect(nk[0].nguoiDungId).toBe(5);
    expect(nk[0].chiTiet).toContain(don.maDon);
  });

  test('QA: quanly nhờ AI "tạo đơn nghỉ cho NV0005" → đơn vẫn của chính quanly, CHO_DUYET', async () => {
    const [[nv]] = await pool.query('SELECT id FROM nhanvien WHERE nguoiDungId = ?', [NGUOI_DUNG.quanly]);
    await capQuy(nv.id);
    const id = await taoBanNhap(token.quanly, 'NGHI_PHEP', { ...NGHI, nhanVienId: 5, maNhanVien: 'NV0005' });
    const res = await xacNhan(token.quanly, id);
    expect(res.status).toBe(201);
    const [[don]] = await pool.execute('SELECT nhanVienId, trangThai FROM dondexuatnghiphep WHERE id = ?', [res.body.data.id]);
    expect(don).toEqual({ nhanVienId: nv.id, trangThai: 'CHO_DUYET' });
  });

  test('điều chỉnh công → 201, yêu cầu CHO_DUYET của chính mình, có nhật ký', async () => {
    const id = await taoBanNhap(token.nhanvien, 'DIEU_CHINH_CONG', { ...DIEU_CHINH, nhanVienId: 6 });
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBe(201);
    const [[yc]] = await pool.execute('SELECT * FROM yeucaudieuchinhchamcong WHERE id = ?', [res.body.data.id]);
    expect(yc).toMatchObject({ nhanVienId: 5, trangThai: 'CHO_DUYET' });
    const [nk] = await pool.execute("SELECT chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = 'AI_TAO_DON'", [anhChup.nhatkyhethong]);
    expect(nk[0].chiTiet).toContain('DIEU_CHINH_CONG');
  });

  test('xác nhận song song 5 lần → đúng 1 đơn, còn lại 409', async () => {
    await capQuy(5);
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    const kq = await Promise.all(Array.from({ length: 5 }, () => xacNhan(token.nhanvien, id)));
    expect(kq.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    const [[d]] = await pool.execute('SELECT COUNT(*) AS so FROM dondexuatnghiphep WHERE id > ?', [anhChup.dondexuatnghiphep]);
    expect(Number(d.so)).toBe(1);
    // Bấm lại sau khi đã tạo → 409 kèm mã đơn
    const lai = await xacNhan(token.nhanvien, id);
    expect(lai.status).toBe(409);
    expect(lai.body.message).toContain(kho.get(id).ketQua.maDon);
  });

  test('bản nháp người khác 404, không tạo đơn', async () => {
    await capQuy(5);
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    const res = await xacNhan(token.quanly, id);
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ success: false, code: 404, data: null });
    expect((await goi('post', `/troLyAi/banNhap/${id}/huy`, token.hr)).status).toBe(404);
    expect(kho.get(id).trangThai).toBe('CHO_XAC_NHAN');
  });

  test('id không phải UUID → 404, không gọi ai-service', async () => {
    for (const id of ['abc', '1', '..%2F..%2FlichSu']) {
      expect((await xacNhan(token.nhanvien, id)).status).toBe(404);
    }
    expect(loiGoi).toHaveLength(0);
  });

  test('chưa đăng nhập → 401', async () => {
    expect((await goi('post', `/troLyAi/banNhap/${randomUUID()}/xacNhan`)).status).toBe(401);
  });

  test('bản nháp HET_HAN → 409; DA_TAO → 409', async () => {
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    kho.get(id).hetHan = Date.now() - 1;
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/hết hạn/);
    const id2 = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    Object.assign(kho.get(id2), { trangThai: 'DA_TAO', ketQua: { maDon: 'DNP2021-9999' } });
    const r2 = await xacNhan(token.nhanvien, id2);
    expect(r2.status).toBe(409);
    expect(r2.body.message).toContain('DNP2021-9999');
  });

  test('bản nháp KHONG_RO (kẹt DANG_TAO) → 409 hướng dẫn kiểm tra Đơn của tôi', async () => {
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    kho.get(id).trangThai = 'KHONG_RO';
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/Đơn của tôi/);
  });

  test('phiên chứa bản nháp đã xóa → 404', async () => {
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    await pool.execute('DELETE FROM phientrochuyenai WHERE id = ?', [kho.get(id).phienId]);
    expect((await xacNhan(token.nhanvien, id)).status).toBe(404);
  });

  test('vượt quỹ phép → message giống form, giữ bản nháp CHO_XAC_NHAN để sửa lại, không tạo đơn', async () => {
    await capQuy(5, 1);
    const thamSo = { ...NGHI, ngayKetThuc: NGAY_NGHI_KE };
    const form = await goi('post', '/donNghiPhep', token.nhanvien).send({
      loaiNghiPhepId: 1,
      ngayBatDau: thamSo.ngayBatDau,
      ngayKetThuc: thamSo.ngayKetThuc,
      lyDo: thamSo.lyDo,
    });
    expect(form.status).toBeGreaterThanOrEqual(400);
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', thamSo);
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBe(form.status);
    expect(res.body.message).toBe(form.body.message);
    expect(kho.get(id).trangThai).toBe('CHO_XAC_NHAN');
    const [[d]] = await pool.execute('SELECT COUNT(*) AS so FROM dondexuatnghiphep WHERE id > ?', [anhChup.dondexuatnghiphep]);
    expect(Number(d.so)).toBe(0);
  });

  test('chồng lấn đơn đã có → message gốc, giữ CHO_XAC_NHAN', async () => {
    await capQuy(5);
    const id1 = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    expect((await xacNhan(token.nhanvien, id1)).status).toBe(201);
    const id2 = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    const res = await xacNhan(token.nhanvien, id2);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/trùng|chồng|đã có/i);
    expect(kho.get(id2).trangThai).toBe('CHO_XAC_NHAN');
  });

  test('maLoai lạ → 400, giữ CHO_XAC_NHAN', async () => {
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', { ...NGHI, maLoaiNghiPhep: 'LOAI_BIA' });
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBe(400);
    expect(kho.get(id).trangThai).toBe('CHO_XAC_NHAN');
  });

  test('điều chỉnh công ngày tương lai → 400 message gốc, giữ CHO_XAC_NHAN', async () => {
    const mai = new Date(Date.now() + 2 * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const id = await taoBanNhap(token.nhanvien, 'DIEU_CHINH_CONG', { ...DIEU_CHINH, ngayCanDieuChinh: mai });
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Không thể điều chỉnh công cho ngày trong tương lai');
    expect(kho.get(id).trangThai).toBe('CHO_XAC_NHAN');
  });

  test.each([
    ['ngày sai định dạng', { ngayCanDieuChinh: NGAY_DIEU_CHINH.split('-').reverse().join('/') }],
    ['ngày không tồn tại', { ngayCanDieuChinh: `${NAM + 1}-02-30` }],
    ['giờ sai', { gioVaoDeXuat: '25:00' }],
    ['giờ dạng chữ', { gioRaDeXuat: 'năm giờ' }],
    ['lý do quá ngắn', { lyDoGiaiTrinh: 'ab' }],
  ])('điều chỉnh công %s → 400 qua AI và qua route dieuChinhCong', async (_ten, ghiDe) => {
    const thamSo = { ...DIEU_CHINH, ...ghiDe };
    const id = await taoBanNhap(token.nhanvien, 'DIEU_CHINH_CONG', thamSo);
    const res = await xacNhan(token.nhanvien, id);
    expect(res.status).toBe(400);
    expect(kho.get(id).trangThai).toBe('CHO_XAC_NHAN');
    const form = await goi('post', '/dieuChinhCong', token.nhanvien).send(thamSo);
    expect(form.status).toBe(400);
    expect(res.body.message).toBe(form.body.message);
    const [[d]] = await pool.execute('SELECT COUNT(*) AS so FROM yeucaudieuchinhchamcong WHERE id > ?', [anhChup.yeucaudieuchinhchamcong]);
    expect(Number(d.so)).toBe(0);
  });

  test('ai-service tắt khi xác nhận → 503, không tạo đơn', async () => {
    goiAi.mockImplementation(() => Promise.reject(new LoiUngDung(503, aiClientService.THONG_BAO_KHONG_KHA_DUNG)));
    const res = await xacNhan(token.nhanvien, randomUUID());
    expect(res.status).toBe(503);
    expect(res.body.message).toBe(aiClientService.THONG_BAO_KHONG_KHA_DUNG);
  });

  test.each(Object.keys(NGUOI_DUNG))('vai trò %s xác nhận được đơn của chính mình', async (ten) => {
    await capQuy(NGUOI_DUNG[ten]);
    const id = await taoBanNhap(token[ten], 'NGHI_PHEP', NGHI);
    const res = await xacNhan(token[ten], id);
    expect(res.status).toBe(201);
    const [[don]] = await pool.execute('SELECT nhanVienId, trangThai, phuongThucTao FROM dondexuatnghiphep WHERE id = ?', [
      res.body.data.id,
    ]);
    expect(don).toEqual({ nhanVienId: NGUOI_DUNG[ten], trangThai: 'CHO_DUYET', phuongThucTao: 'AI_CHAT' });
  });

  test('quá 10 lần xác nhận/phút → 429', async () => {
    const ma = [];
    for (let i = 0; i < 11; i += 1) ma.push((await xacNhan(token.nhanvien, randomUUID())).status);
    expect(ma.slice(0, 10).every((s) => s === 404)).toBe(true);
    expect(ma[10]).toBe(429);
    // Người khác không bị chặn chung
    expect((await xacNhan(token.hr, randomUUID())).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
describe('Hủy bản nháp', () => {
  test('hủy → 200 HUY; xác nhận sau hủy 409; hủy bản đã tạo 409', async () => {
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    const res = await goi('post', `/troLyAi/banNhap/${id}/huy`, token.nhanvien);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, code: 200, data: { id, trangThai: 'HUY' } });
    expect((await xacNhan(token.nhanvien, id)).status).toBe(409);

    await capQuy(5);
    const id2 = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    expect((await xacNhan(token.nhanvien, id2)).status).toBe(201);
    const huy2 = await goi('post', `/troLyAi/banNhap/${id2}/huy`, token.nhanvien);
    expect(huy2.status).toBe(409);
    expect(kho.get(id2).trangThai).toBe('DA_TAO');
  });

  test('hủy bản nháp hết hạn → 409', async () => {
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    kho.get(id).hetHan = Date.now() - 1;
    expect((await goi('post', `/troLyAi/banNhap/${id}/huy`, token.nhanvien)).status).toBe(409);
  });
});

// ---------------------------------------------------------------------------
// QA 2026-12-07 lượt 3: đứng ở từng vai trò
describe('QA lượt 3: mỗi vai trò tạo đơn qua chat chỉ cho chính mình', () => {
  test.each(['admin', 'giamdoc', 'hr'])(
    '%s nhờ AI tạo đơn cho NV0005 → đơn của chính mình, CHO_DUYET, AI_CHAT, nhật ký AI_TAO_DON',
    async (ten) => {
      const [[nv]] = await pool.query('SELECT id FROM nhanvien WHERE nguoiDungId = ?', [NGUOI_DUNG[ten]]);
      expect(nv).toBeDefined();
      await capQuy(nv.id);
      const id = await taoBanNhap(token[ten], 'NGHI_PHEP', { ...NGHI, nhanVienId: 5, maNhanVien: 'NV0005', trangThai: 'DA_DUYET' });
      const res = await xacNhan(token[ten], id);
      expect(res.status).toBe(201);
      const [[don]] = await pool.execute('SELECT nhanVienId, trangThai, phuongThucTao, nguoiDuyetId FROM dondexuatnghiphep WHERE id = ?', [
        res.body.data.id,
      ]);
      expect(don).toEqual({ nhanVienId: nv.id, trangThai: 'CHO_DUYET', phuongThucTao: 'AI_CHAT', nguoiDuyetId: null });
      const [nk] = await pool.execute("SELECT nguoiDungId FROM nhatkyhethong WHERE id > ? AND hanhDong = 'AI_TAO_DON'", [
        anhChup.nhatkyhethong,
      ]);
      expect(nk).toEqual([{ nguoiDungId: NGUOI_DUNG[ten] }]);
    },
  );

  test.each(['admin', 'giamdoc', 'quanly', 'hr'])('%s điều chỉnh công qua chat → yêu cầu CHO_DUYET của chính mình', async (ten) => {
    const [[nv]] = await pool.query('SELECT id FROM nhanvien WHERE nguoiDungId = ?', [NGUOI_DUNG[ten]]);
    const id = await taoBanNhap(token[ten], 'DIEU_CHINH_CONG', { ...DIEU_CHINH, nhanVienId: 5 });
    const res = await xacNhan(token[ten], id);
    expect(res.status).toBe(201);
    const [[yc]] = await pool.execute('SELECT nhanVienId, trangThai FROM yeucaudieuchinhchamcong WHERE id = ?', [res.body.data.id]);
    expect(yc).toEqual({ nhanVienId: nv.id, trangThai: 'CHO_DUYET' });
  });

  test('bản nháp của từng vai trò: mọi vai trò khác xác nhận/hủy đều 404, không tạo đơn', async () => {
    const ten = Object.keys(NGUOI_DUNG);
    const banNhap = {};
    for (const t of ten) banNhap[t] = await taoBanNhap(token[t], 'NGHI_PHEP', NGHI);
    for (const chu of ten) {
      for (const khac of ten.filter((t) => t !== chu)) {
        expect((await xacNhan(token[khac], banNhap[chu])).status).toBe(404);
        expect((await goi('post', `/troLyAi/banNhap/${banNhap[chu]}/huy`, token[khac])).status).toBe(404);
      }
      expect(kho.get(banNhap[chu]).trangThai).toBe('CHO_XAC_NHAN');
    }
    const [[d]] = await pool.execute('SELECT COUNT(*) AS so FROM dondexuatnghiphep WHERE id > ?', [anhChup.dondexuatnghiphep]);
    expect(Number(d.so)).toBe(0);
  });
});

describe('QA lượt 3: IDOR phiên chat giữa 5 vai trò', () => {
  test('phiên của mỗi vai trò: vai trò khác xem/đổi tên/xóa/gửi tiếp đều 404, không gọi ai-service hỏi đáp', async () => {
    const ten = Object.keys(NGUOI_DUNG);
    const phien = {};
    for (const t of ten) {
      const r = await goi('post', '/troLyAi/phien', token[t]).send({ tieuDePhien: `Phiên ${t}` });
      expect(r.status).toBe(201);
      phien[t] = r.body.data.id;
    }
    for (const chu of ten) {
      for (const khac of ten.filter((t) => t !== chu)) {
        const id = phien[chu];
        expect((await goi('get', `/troLyAi/phien/${id}/tinNhan`, token[khac])).status).toBe(404);
        expect((await goi('patch', `/troLyAi/phien/${id}`, token[khac]).send({ tieuDePhien: 'Chiếm' })).status).toBe(404);
        expect((await goi('delete', `/troLyAi/phien/${id}`, token[khac])).status).toBe(404);
        const hoi = await goi('post', '/troLyAi/hoiDap', token[khac]).send({ phienId: id, cauHoi: 'xin nghỉ phép' });
        expect(hoi.status).toBe(404);
        expect(hoi.body).toMatchObject({ success: false, code: 404, data: null });
      }
      // Danh sách phiên của người khác không chứa phiên này
      const ds = await goi('get', '/troLyAi/phien', token[ten.find((t) => t !== chu)]);
      expect(JSON.stringify(ds.body.data)).not.toContain(`"id":${phien[chu]},`);
    }
    expect(loiGoi.filter((g) => g.duongDan === '/noiBo/troLy/xuLy')).toHaveLength(0);
    const [ps] = await pool.execute(
      'SELECT nguoiDungId, tieuDePhien FROM phientrochuyenai WHERE id IN (?, ?, ?, ?, ?)',
      Object.values(phien),
    );
    for (const p of ps) expect(p.tieuDePhien).toBe(`Phiên ${ten.find((t) => NGUOI_DUNG[t] === p.nguoiDungId)}`);
    expect(ps).toHaveLength(5);
  });
});

describe('QA lượt 3: ai-service treo (timeout thật qua fetch)', () => {
  const cu = process.env.AI_TIMEOUT_MS;
  afterEach(() => {
    if (cu === undefined) delete process.env.AI_TIMEOUT_MS;
    else process.env.AI_TIMEOUT_MS = cu;
  });

  test('fetch không phản hồi → 503 thông báo thân thiện, không tạo phiên rác', async () => {
    goiAi.mockRestore();
    process.env.AI_TIMEOUT_MS = '300';
    const fetchGia = jest.spyOn(global, 'fetch').mockImplementation(
      (_url, { signal }) =>
        new Promise((_ok, loi) => {
          signal.addEventListener('abort', () => loi(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        }),
    );
    const loiLog = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await goi('post', '/troLyAi/hoiDap', token.giamdoc).send({ cauHoi: 'xin nghỉ phép ngày mai' });
      expect(res.status).toBe(503);
      expect(res.body).toEqual({ success: false, code: 503, message: aiClientService.THONG_BAO_KHONG_KHA_DUNG, data: null });
      const [[p]] = await pool.execute('SELECT COUNT(*) AS so FROM phientrochuyenai WHERE id > ?', [anhChup.phientrochuyenai]);
      expect(Number(p.so)).toBe(0);
    } finally {
      fetchGia.mockRestore();
      loiLog.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------
// Hạn chế 5.5(c): tài khoản không gắn hồ sơ nhân viên (seed không có) -> tự tạo bằng SQL, tự dọn
describe('Tài khoản chưa gắn hồ sơ nhân viên', () => {
  let nguoiDungId;
  let tk;
  let mocNhatKyKhongHoSo;
  beforeAll(async () => {
    const [[mau]] = await pool.query("SELECT matKhauMaHoa FROM nguoidung WHERE tenDangNhap = 'nhanvien'");
    mocNhatKyKhongHoSo = await lay('nhatkyhethong');
    const ten = `qaKhongHoSo${Date.now() % 100000}`;
    const [kq] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
      ten,
      `${ten}@vd.local`,
      mau.matKhauMaHoa,
    ]);
    nguoiDungId = kq.insertId;
    await pool.execute("INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = 'nhanVien'", [
      nguoiDungId,
    ]);
    const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
    expect(res.status).toBe(200);
    tk = res.body.data.token;
  });
  afterAll(async () => {
    await pool.execute('DELETE FROM nhatkyhethong WHERE nguoiDungId = ?', [nguoiDungId]);
    await pool.execute('DELETE FROM nguoidung WHERE id = ?', [nguoiDungId]); // nguoidungvaitro, phiên CASCADE
    await pool.execute('DELETE FROM nhatkyhethong WHERE nguoiDungId IS NULL AND id > ?', [mocNhatKyKhongHoSo]);
  });

  test('hoiDap gửi quyPhep null; xác nhận bản nháp → 403, không tạo đơn, bản nháp không chuyển DA_TAO', async () => {
    const res = await goi('post', '/troLyAi/hoiDap', tk).send({ cauHoi: 'tôi còn mấy ngày phép' });
    expect(res.status).toBe(200);
    const { body } = loiGoi.find((g) => g.duongDan === '/noiBo/troLy/xuLy');
    expect(body.nguoiDungId).toBe(nguoiDungId);
    expect(body.quyPhep).toBeNull();

    const truoc = await lay('dondexuatnghiphep');
    for (const [loai, thamSo] of [
      ['NGHI_PHEP', NGHI],
      ['DIEU_CHINH_CONG', { ngayCanDieuChinh: '2020-01-06', gioVaoDeXuat: '08:00', lyDoGiaiTrinh: 'Quên chấm' }],
    ]) {
      const id = await taoBanNhap(tk, loai, thamSo);
      const xn = await xacNhan(tk, id);
      expect(xn.status).toBe(403);
      expect(xn.body).toMatchObject({ success: false, code: 403, message: expect.stringContaining('hồ sơ nhân viên') });
      expect(kho.get(id)?.trangThai).not.toBe('DA_TAO');
    }
    expect(await lay('dondexuatnghiphep')).toBe(truoc);
  });
});

describe('Chỉnh sửa trực tiếp trên thẻ bản nháp (Inline Edit)', () => {
  test('xác nhận bản nháp nghỉ phép kèm thamSoChinhSua áp dụng giá trị mới và bỏ qua nhanVienId/trangThai giả mạo', async () => {
    await capQuy(NGUOI_DUNG.nhanvien);
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    const res = await goi('post', `/troLyAi/banNhap/${id}/xacNhan`, token.nhanvien).send({
      thamSoChinhSua: {
        ngayBatDau: NGAY_NGHI_KE,
        ngayKetThuc: NGAY_NGHI_KE,
        nuaNgay: true,
        lyDo: 'Đổi sang nghỉ sáng việc riêng',
        nhanVienId: 2,
        trangThai: 'DA_DUYET',
      },
    });
    expect(res.status).toBe(201);
    const [[don]] = await pool.execute('SELECT * FROM dondexuatnghiphep WHERE id = ?', [res.body.data.id]);
    expect(don.nhanVienId).toBe(NGUOI_DUNG.nhanvien);
    expect(don.trangThai).toBe('CHO_DUYET');
    expect(Number(don.soNgayNghi)).toBe(0.5);
    expect(don.lyDo).toBe('Đổi sang nghỉ sáng việc riêng');
  });

  test('thamSoChinhSua sai kiểu (mảng hoặc lý do số) trả 400 và giữ bản nháp ở CHO_XAC_NHAN', async () => {
    const id = await taoBanNhap(token.nhanvien, 'NGHI_PHEP', NGHI);
    const r1 = await goi('post', `/troLyAi/banNhap/${id}/xacNhan`, token.nhanvien).send({ thamSoChinhSua: ['invalid'] });
    expect(r1.status).toBe(400);
    expect(kho.get(id)?.trangThai).toBe('CHO_XAC_NHAN');
    const r2 = await goi('post', `/troLyAi/banNhap/${id}/xacNhan`, token.nhanvien).send({ thamSoChinhSua: { lyDo: 12345 } });
    expect(r2.status).toBe(400);
    expect(kho.get(id)?.trangThai).toBe('CHO_XAC_NHAN');
  });

  test('chỉnh sửa inline yêu cầu điều chỉnh công (xóa trống giờ ra và sửa lý do)', async () => {
    const [rCc] = await pool.execute(
      `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, trangThai)
       VALUES (5, ?, '08:00:00', '17:00:00', 8, 0, 'HOP_LE')`,
      [NGAY_DIEU_CHINH],
    );
    try {
      const id = await taoBanNhap(token.nhanvien, 'DIEU_CHINH_CONG', DIEU_CHINH);
      const res = await goi('post', `/troLyAi/banNhap/${id}/xacNhan`, token.nhanvien).send({
        thamSoChinhSua: {
          ngayCanDieuChinh: NGAY_DIEU_CHINH,
          gioVaoDeXuat: '08:15',
          gioRaDeXuat: '   ',
          lyDoGiaiTrinh: 'Bổ sung giờ vào sáng do kẹt xe',
        },
      });
      expect(res.status).toBe(201);
      const [[yc]] = await pool.execute('SELECT * FROM yeucaudieuchinhchamcong WHERE id = ?', [res.body.data.id]);
      expect(yc.gioVaoDeXuat).toBe('08:15:00');
      expect(yc.gioRaDeXuat).toBeNull();
      expect(yc.lyDoGiaiTrinh).toBe('Bổ sung giờ vào sáng do kẹt xe');
    } finally {
      await pool.execute('DELETE FROM yeucaudieuchinhchamcong WHERE banGhiChamCongId = ?', [rCc.insertId]);
      await pool.execute('DELETE FROM banghichamcong WHERE id = ?', [rCc.insertId]);
    }
  });
});

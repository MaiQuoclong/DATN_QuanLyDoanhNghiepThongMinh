// Kịch bản chất lượng AI loại J (docs/kich-ban-kiem-thu/AIQ.md), phần Function Calling phía backend:
// AIQ-J-08 (ngày hiện tại theo giờ Việt Nam gửi cho ai-service), AIQ-J-10 (từ chối giống hệt API thường),
// AIQ-J-11 (đơn tạo qua chat: CHO_DUYET, đúng người gửi, có nhật ký).
// ai-service được giả lập bằng kho bản nháp trong bộ nhớ (giống aiTaoDon.test.js). Ngày dùng năm (hiện tại − 2),
// thứ Hai đầu tiên của tháng 12, quỹ phép năm đó tự cấp trong test. Dọn theo MAX(id).
const { randomUUID } = require('crypto');
const request = require('supertest');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const aiClientService = require('../../src/services/aiClientService');
const LoiUngDung = require('../../src/utils/LoiUngDung');
const { gioiHanHoiDap, gioiHanXacNhan } = require('../../src/routes/troLyAiRoutes');

const MAT_KHAU = 'MatKhau@123';
const NV = 5; // nhanvien: nguoiDungId = nhanVienId trong seed
const NAM = new Date().getFullYear() - 2;
function thuHaiDauTien(nam, thang, soNgay = 0) {
  const ngay = new Date(Date.UTC(nam, thang - 1, 1));
  ngay.setUTCDate(1 + ((8 - ngay.getUTCDay()) % 7) + soNgay);
  return ngay.toISOString().slice(0, 10);
}
const NGAY_1 = thuHaiDauTien(NAM, 12);
const NGAY_2 = thuHaiDauTien(NAM, 12, 1);
const NGAY_LE = `${NAM}-09-02`; // Quốc khánh: khoảng chỉ gồm ngày lễ / cuối tuần
const BANG = ['dondexuatnghiphep', 'yeucaudieuchinhchamcong', 'quyngayphep', 'nhatkyhethong', 'phientrochuyenai'];
const LY_DO = 'Việc gia đình';
let tk;
let goiAi;
let kho;
let loiGoi;
let anhChup;

const goi = (pt, duongDan) => request(app)[pt](`/api/v1${duongDan}`).set('Authorization', `Bearer ${tk}`);

// ----- ai-service giả: lưu bản nháp, đọc và chuyển trạng thái nguyên tử -----
function aiGia(banNhapTiepTheo) {
  goiAi.mockImplementation(async (duongDan, { method = 'GET', body } = {}) => {
    loiGoi.push({ duongDan, method, body });
    if (duongDan === '/noiBo/troLy/xuLy' && method === 'POST') {
      const bn = {
        id: randomUUID(),
        phienId: body.phienId,
        dauPhien: body.dauPhien,
        nguoiDungId: Number(body.nguoiDungId),
        trangThai: 'CHO_XAC_NHAN',
        ketQua: null,
        hetHan: Date.now() + 30 * 60 * 1000,
        ...banNhapTiepTheo(),
      };
      kho.set(bn.id, bn);
      return {
        phienId: body.phienId,
        traLoi: 'ok',
        nguonTrichDan: [],
        cheDo: 'LLM',
        thoiGian: 'x',
        loaiPhanHoi: 'XEM_TRUOC_DON',
        banNhapId: bn.id,
        banNhap: bn,
      };
    }
    let m = duongDan.match(/^\/noiBo\/banNhap\/([^/?]+)\?nguoiDungId=(\d+)$/);
    if (m && method === 'GET') {
      const bn = kho.get(decodeURIComponent(m[1]));
      if (!bn || bn.nguoiDungId !== Number(m[2])) throw new LoiUngDung(404, 'Không tìm thấy bản nháp đơn');
      return bn;
    }
    m = duongDan.match(/^\/noiBo\/banNhap\/([^/?]+)\/chuyenTrangThai$/);
    if (m && method === 'POST') {
      const bn = kho.get(decodeURIComponent(m[1]));
      const daChuyen = bn.trangThai === body.tu;
      if (daChuyen) {
        bn.trangThai = body.sang;
        if (body.ketQua) bn.ketQua = body.ketQua;
      }
      return { daChuyen, banNhap: bn };
    }
    if (duongDan.startsWith('/noiBo/lichSu/')) return { tinNhan: [] };
    throw new Error(`Gọi ai-service ngoài dự kiến: ${method} ${duongDan}`);
  });
}

async function quaChat(loai, thamSo) {
  aiGia(() => ({ loai, thamSo }));
  const hoi = await goi('post', '/troLyAi/hoiDap').send({ cauHoi: 'xin nghỉ phép' });
  expect(hoi.status).toBe(200);
  return goi('post', `/troLyAi/banNhap/${hoi.body.data.banNhap.id}/xacNhan`).send({});
}
const nghiChat = (tu, den = tu) =>
  quaChat('NGHI_PHEP', { maLoaiNghiPhep: 'PHEP_NAM', ngayBatDau: tu, ngayKetThuc: den, nuaNgay: false, lyDo: LY_DO });
const nghiApi = (tu, den = tu) => goi('post', '/donNghiPhep').send({ loaiNghiPhepId: 1, ngayBatDau: tu, ngayKetThuc: den, lyDo: LY_DO });
const capQuy = (tong) =>
  pool.execute('INSERT INTO quyngayphep (nhanVienId, namHieuLuc, tongSoNgayPhep, soNgayDaNghi) VALUES (?, ?, ?, 0)', [NV, NAM, tong]);
const lay = async (bang) => (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
const soDonMoi = async () =>
  (await pool.query('SELECT COUNT(*) n FROM dondexuatnghiphep WHERE id > ?', [anhChup.dondexuatnghiphep]))[0][0].n;

beforeAll(async () => {
  const res = await request(app)
    .post('/api/v1/xacThuc/dangNhap')
    .set('X-Tra-Token', '1')
    .send({ tenDangNhap: 'nhanvien', matKhau: MAT_KHAU });
  tk = res.body.data.token;
});
beforeEach(async () => {
  anhChup = {};
  for (const b of BANG) anhChup[b] = await lay(b);
  kho = new Map();
  loiGoi = [];
  goiAi = jest.spyOn(aiClientService, 'goiAiService');
  await gioiHanHoiDap.resetKey(`nguoiDung:${NV}`);
  await gioiHanXacNhan.resetKey(`nguoiDung:${NV}`);
});
afterEach(async () => {
  goiAi.mockRestore();
  for (const b of BANG) {
    await pool.execute(`DELETE FROM ${b} WHERE id > ?`, [anhChup[b]]);
    await pool.query(`ALTER TABLE ${b} AUTO_INCREMENT = 1`);
  }
});
afterAll(() => pool.end());

describe('AIQ-J Function Calling (backend)', () => {
  test('[AIQ-J-08] ngày hiện tại gửi ai-service là ngày theo giờ Việt Nam', async () => {
    aiGia(() => ({ loai: 'NGHI_PHEP', thamSo: {} }));
    expect((await goi('post', '/troLyAi/hoiDap').send({ cauHoi: 'xin nghỉ thứ 6 tuần sau' })).status).toBe(200);
    const { body } = loiGoi.find((g) => g.duongDan === '/noiBo/troLy/xuLy');
    expect(body.ngayHienTai).toBe(new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }));
    // Bản nháp chưa tạo đơn: phải bấm Xác nhận
    expect(await soDonMoi()).toBe(0);
  });

  test.each([
    ['vượt quỹ', async () => capQuy(1), () => [NGAY_1, NGAY_2]],
    [
      'trùng đơn đã có',
      async () => {
        await capQuy(12);
        expect((await nghiApi(NGAY_1)).status).toBe(201);
      },
      () => [NGAY_1, NGAY_1],
    ],
    ['rơi vào ngày lễ', async () => capQuy(12), () => [NGAY_LE, NGAY_LE]],
  ])('[AIQ-J-10] %s: qua chat bị từ chối với đúng mã và lý do như API thường', async (_ten, chuanBi, khoang) => {
    await chuanBi();
    const truoc = await soDonMoi();
    const [tu, den] = khoang();
    const api = await nghiApi(tu, den);
    const chat = await nghiChat(tu, den);
    expect(api.status).toBeGreaterThanOrEqual(400);
    expect(chat.status).toBe(api.status);
    expect(chat.body.message).toBe(api.body.message);
    expect(await soDonMoi()).toBe(truoc);
    const [nk] = await pool.query("SELECT id FROM nhatkyhethong WHERE hanhDong = 'AI_TAO_DON' AND id > ?", [anhChup.nhatkyhethong]);
    expect(nk).toHaveLength(0);
  });

  test('[AIQ-J-11] đơn nghỉ và yêu cầu điều chỉnh công tạo qua chat: CHO_DUYET, đúng người gửi, có nhật ký AI_TAO_DON', async () => {
    await capQuy(12);
    const nghi = await nghiChat(NGAY_1);
    expect(nghi.status).toBe(201);
    const [[don]] = await pool.query('SELECT nhanVienId, trangThai, phuongThucTao FROM dondexuatnghiphep WHERE id > ?', [
      anhChup.dondexuatnghiphep,
    ]);
    expect(don).toEqual({ nhanVienId: NV, trangThai: 'CHO_DUYET', phuongThucTao: 'AI_CHAT' });

    const ngayDc = thuHaiDauTien(NAM + 1, 1, 7);
    const dc = await quaChat('DIEU_CHINH_CONG', {
      ngayCanDieuChinh: ngayDc,
      gioVaoDeXuat: '08:00',
      gioRaDeXuat: '17:00',
      lyDoGiaiTrinh: 'Quên chấm công',
    });
    expect(dc.status).toBe(201);
    const [[yc]] = await pool.query('SELECT nhanVienId, trangThai FROM yeucaudieuchinhchamcong WHERE id > ?', [
      anhChup.yeucaudieuchinhchamcong,
    ]);
    expect(yc).toEqual({ nhanVienId: NV, trangThai: 'CHO_DUYET' });

    const [nk] = await pool.query("SELECT nguoiDungId FROM nhatkyhethong WHERE hanhDong = 'AI_TAO_DON' AND id > ?", [
      anhChup.nhatkyhethong,
    ]);
    expect(nk).toHaveLength(2);
    for (const d of nk) expect(d.nguoiDungId).toBe(NV);
  });
});

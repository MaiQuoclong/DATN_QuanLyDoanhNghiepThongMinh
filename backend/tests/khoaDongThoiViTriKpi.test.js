// Hạn chế NS 3 (feature/demo-web, việc 3): thêm chỉ tiêu KPI đúng lúc vị trí vừa bị ngừng áp dụng.
// Trước khi sửa, phongBanRepository.khoaViTri khóa dòng rồi đọc trạng thái bằng SELECT thường (ảnh chụp REPEATABLE READ
// đã chốt từ câu đọc phạm vi trước đó) nên vẫn thấy DANG_AP_DUNG và tạo được chỉ tiêu cho vị trí đã ngừng.
// Test tự tạo chức danh + vị trí riêng (Phòng Kỹ thuật, quanly làm trưởng) và tự dọn, không đụng dữ liệu seed.
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');

const MAT_KHAU = 'MatKhau@123';
let tokenHr;
let tokenQuanLy;
let mocNhatKy = 0;
let chucDanhId = null;
let viTriId = null;
const maChiTieu = `KDT-${Date.now().toString(36).toUpperCase()}`;

const goi = (phuongThuc, duongDan, tk = tokenHr) => request(app)[phuongThuc](`/api/v1${duongDan}`).set('Authorization', `Bearer ${tk}`);
const dangNhap = (tenDangNhap) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau: MAT_KHAU });

beforeAll(async () => {
  const [[nk]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS maxId FROM nhatkyhethong');
  mocNhatKy = Number(nk.maxId);
  const kq = await dangNhap('hr');
  expect(kq.status).toBe(200);
  tokenHr = kq.body.data.token;
  const kqQl = await dangNhap('quanly');
  expect(kqQl.status).toBe(200);
  tokenQuanLy = kqQl.body.data.token;

  const cd = await goi('post', '/chucDanh').send({
    maChucDanh: `KDT${Date.now().toString(36)}`.slice(0, 20),
    tenChucDanh: 'Chức danh thử khóa',
    capBac: 'Nhân viên',
  });
  expect(cd.status).toBe(201);
  chucDanhId = cd.body.data.id;
  const vt = await goi('post', '/chucDanhPhongBan').send({ phongBanId: 3, chucDanhId, dinhBien: 2 });
  expect(vt.status).toBe(201);
  viTriId = vt.body.data.id;
});

afterAll(async () => {
  await pool.execute('DELETE FROM chitieukpi WHERE maChiTieu = ?', [maChiTieu]);
  if (viTriId) await pool.execute('DELETE FROM chucdanhphongban WHERE id = ?', [viTriId]);
  if (chucDanhId) await pool.execute('DELETE FROM chucdanh WHERE id = ?', [chucDanhId]);
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
  await pool.end();
});

// quanLy: service đọc phạm vi phòng ban trước khi khóa vị trí, nên ảnh chụp đã chốt sẵn -> tái hiện đúng lỗi cũ
test('quanly thêm chỉ tiêu KPI cho vị trí đang bị ngừng (giao dịch khác giữ khóa rồi commit) -> 400, không tạo chỉ tiêu', async () => {
  const ketNoi = await pool.getConnection();
  try {
    await ketNoi.beginTransaction();
    // Giao dịch khác ngừng vị trí và giữ khóa dòng chưa commit
    await ketNoi.execute("UPDATE chucdanhphongban SET trangThai = 'NGUNG_AP_DUNG' WHERE id = ?", [viTriId]);

    const yeuCau = goi('post', '/chiTieuKPI', tokenQuanLy)
      .send({ maChiTieu, tenChiTieu: 'Chỉ tiêu thử khóa', chucDanhPhongBanId: viTriId })
      .then((r) => r);
    // Chờ request vào transaction và đứng chờ khóa dòng vị trí
    await new Promise((xong) => setTimeout(xong, 500));
    await ketNoi.commit();

    const kq = await yeuCau;
    expect(kq.status).toBe(400);
    expect(kq.body.message).toBe('Vị trí đã ngừng áp dụng');
    const [dong] = await pool.execute('SELECT id FROM chitieukpi WHERE maChiTieu = ?', [maChiTieu]);
    expect(dong).toHaveLength(0);
  } finally {
    // Lỗi trước commit: không trả kết nối còn giữ giao dịch dở về pool
    await ketNoi.rollback().catch(() => {});
    ketNoi.release();
  }
});

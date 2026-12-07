const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const aiClientService = require('../src/services/aiClientService');

afterAll(() => pool.end());

describe('GET /api/v1/sucKhoe', () => {
  test('trả về JSON đúng chuẩn khi máy chủ hoạt động', async () => {
    const res = await request(app).get('/api/v1/sucKhoe');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, code: 200 });
    expect(res.body.data.mayChu).toBe('HOAT_DONG');
    expect(['KET_NOI', 'MAT_KET_NOI']).toContain(res.body.data.csdl);
    expect(['HOAT_DONG', 'MAT_KET_NOI']).toContain(res.body.data.ai);
  });

  test('token rác/hết hạn không làm hỏng /sucKhoe (vẫn 200)', async () => {
    const res = await request(app).get('/api/v1/sucKhoe').set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(200);
    expect(res.body.data.mayChu).toBe('HOAT_DONG');
  });

  test('chưa đăng nhập: SAI_KHOA_NOI_BO bị ẩn thành MAT_KET_NOI', async () => {
    const spy = jest.spyOn(aiClientService, 'kiemTraSucKhoeAi').mockResolvedValue({ ai: 'SAI_KHOA_NOI_BO', llm: 'DA_CAU_HINH' });
    try {
      const res = await request(app).get('/api/v1/sucKhoe');
      expect(res.body.data.ai).toBe('MAT_KET_NOI');
    } finally {
      spy.mockRestore();
    }
  });

  test('đã đăng nhập: thấy đúng SAI_KHOA_NOI_BO để báo cấu hình', async () => {
    // Đăng nhập có thể ghi nhatkyhethong -> dọn các dòng phát sinh sau mốc
    const [[{ moc }]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS moc FROM nhatkyhethong');
    const spy = jest.spyOn(aiClientService, 'kiemTraSucKhoeAi').mockResolvedValue({ ai: 'SAI_KHOA_NOI_BO', llm: 'DA_CAU_HINH' });
    try {
      const dn = await request(app)
        .post('/api/v1/xacThuc/dangNhap')
        .set('X-Tra-Token', '1')
        .send({ tenDangNhap: 'admin', matKhau: 'MatKhau@123' });
      expect(dn.status).toBe(200);
      const res = await request(app).get('/api/v1/sucKhoe').set('Authorization', `Bearer ${dn.body.data.token}`);
      expect(res.status).toBe(200);
      expect(res.body.data.ai).toBe('SAI_KHOA_NOI_BO');
    } finally {
      spy.mockRestore();
      await pool.query('DELETE FROM nhatkyhethong WHERE id > ?', [moc]);
      await pool.query('ALTER TABLE nhatkyhethong AUTO_INCREMENT = 1');
    }
  });
});

describe('Xử lý lỗi chung', () => {
  test('route không tồn tại trả về 404 chuẩn', async () => {
    const res = await request(app).get('/api/v1/khongTonTai');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, code: 404, message: expect.any(String), data: null });
  });

  test('JSON sai cú pháp trả về 400 chuẩn', async () => {
    const res = await request(app).post('/api/v1/sucKhoe').set('Content-Type', 'application/json').send('{sai');
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, code: 400, data: null });
  });

  test('body JSON lớn hơn 1MB trả 413 với JSON chuẩn', async () => {
    const res = await request(app)
      .post('/api/v1/xacThuc/dangNhap')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ tenDangNhap: 'x'.repeat(1024 * 1024 + 10), matKhau: 'a' }));
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ success: false, code: 413, message: expect.any(String), data: null });
  });

  test('body JSON dưới 1MB không bị chặn 413', async () => {
    const res = await request(app)
      .post('/api/v1/sucKhoe')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ duLieu: 'x'.repeat(1000) }));
    expect(res.status).not.toBe(413); // body parse được, đi tới 404 route không tồn tại
    expect(res.body.code).toBe(res.status);
  });
});

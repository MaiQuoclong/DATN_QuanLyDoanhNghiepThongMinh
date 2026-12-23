const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const { ngayHomNay, ngayHomNayCong } = require('../src/utils/ngayThang');

const MAT_KHAU = 'MatKhau@123';
const token = {};
let mocNhatKy = 0;

function dangNhap(tenDangNhap, matKhau = MAT_KHAU) {
  return request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
}

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

describe('Rà soát đợt 2 — Module Chấm công & Nghỉ phép (6 lỗi)', () => {
  const ccIdsCanXoa = [];
  const donIdsCanXoa = [];

  beforeAll(async () => {
    const [[maxNk]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS maxId FROM nhatkyhethong');
    mocNhatKy = Number(maxNk.maxId);
    for (const tk of ['hr', 'giamdoc', 'nhanvien']) {
      const kq = await dangNhap(tk);
      expect(kq.status).toBe(200);
      token[tk] = kq.body.data.token;
    }
  });

  afterAll(async () => {
    for (const id of ccIdsCanXoa) {
      await pool.execute('DELETE FROM banghichamcong WHERE id = ?', [id]);
    }
    for (const id of donIdsCanXoa) {
      await pool.execute('DELETE FROM dondexuatnghiphep WHERE id = ?', [id]);
    }
    // Khôi phục trạng thái giamdoc2 nếu đã tạm đổi trong test
    await pool.execute("UPDATE nhanvien SET trangThaiLamViec = 'CHINH_THUC' WHERE id = 8");
    await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
    await pool.end();
  });

  test('Lỗi 1: Giám đốc duy nhất hoạt động được tự duyệt OT của chính mình để không kẹt chốt công', async () => {
    // Tạo bản ghi CHO_DUYET_OT cho giamdoc (nhanVienId = 2) vào ngày quá khứ
    const [r] = await pool.execute(
      `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, trangThai)
       VALUES (2, '2020-06-13', '09:00:00', '11:00:00', 2, 2, 'CHO_DUYET_OT')`,
    );
    const bgId = r.insertId;
    ccIdsCanXoa.push(bgId);

    // Khi vẫn còn giamdoc2 (id=8) hoạt động -> giamdoc tự duyệt bị chặn 403
    const kqChan = await goi('post', `/chamCong/${bgId}/duyetOt`, token.giamdoc).send({ chapNhan: true });
    expect(kqChan.status).toBe(403);

    // Tạm chuyển giamdoc2 sang TAM_NGHI -> giamdoc là giám đốc hoạt động duy nhất -> được tự duyệt
    await pool.execute("UPDATE nhanvien SET trangThaiLamViec = 'TAM_NGHI' WHERE id = 8");
    const kqDuyet = await goi('post', `/chamCong/${bgId}/duyetOt`, token.giamdoc).send({ chapNhan: true });
    expect(kqDuyet.status).toBe(200);
    expect(kqDuyet.body.data.trangThai).toBe('HOP_LE');

    const [logs] = await pool.execute("SELECT chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = 'DUYET_OT' ORDER BY id DESC LIMIT 1", [
      mocNhatKy,
    ]);
    expect(logs[0]?.chiTiet).toMatch(/tự duyệt: không còn giám đốc khác/i);
    await pool.execute("UPDATE nhanvien SET trangThaiLamViec = 'CHINH_THUC' WHERE id = 8");
  });

  test('Lỗi 2: Điều chỉnh công cho ngày quá khứ chưa có bản ghi nhưng thiếu gioRaDeXuat bị chặn 400', async () => {
    // Chọn ngày cuối tuần gần nhất trước hôm nay: seed chỉ sinh công ngày thường nên chắc chắn chưa có bản ghi
    // (ngày cố định hôm nay - 3 có thể rơi vào ngày thường đã có công đủ giờ ra -> test phụ thuộc lịch)
    let lui = -1;
    while (![0, 6].includes(new Date(`${ngayHomNayCong(lui)}T00:00:00Z`).getUTCDay())) lui -= 1;
    const kq = await goi('post', '/dieuChinhCong', token.nhanvien).send({
      ngayCanDieuChinh: ngayHomNayCong(lui),
      gioVaoDeXuat: '08:00',
      lyDoGiaiTrinh: 'Quên chấm công sáng ngày quá khứ',
    });
    expect(kq.status).toBe(400);
    expect(kq.body.message).toMatch(/đủ giờ vào và giờ ra/i);
  });

  test('Lỗi 3: Nhân viên đang TAM_NGHI bị chặn gửi điều chỉnh công cho ngày hôm nay', async () => {
    const [[nv]] = await pool.execute('SELECT id, trangThaiLamViec FROM nhanvien WHERE id = 5');
    await pool.execute("UPDATE nhanvien SET trangThaiLamViec = 'TAM_NGHI' WHERE id = 5");
    try {
      const kq = await goi('post', '/dieuChinhCong', token.nhanvien).send({
        ngayCanDieuChinh: ngayHomNay(),
        gioVaoDeXuat: '00:01',
        gioRaDeXuat: '00:02',
        lyDoGiaiTrinh: 'Lách chấm công khi đang tạm nghỉ',
      });
      expect(kq.status).toBe(409);
      expect(kq.body.message).toMatch(/tạm nghỉ|nghỉ việc/i);
    } finally {
      await pool.execute('UPDATE nhanvien SET trangThaiLamViec = ? WHERE id = 5', [nv.trangThaiLamViec]);
    }
  });

  test('Lỗi 4: Hủy đơn nghỉ nửa ngày DA_DUYET tính lại cờ diMuon trên bản ghi chấm công cùng ngày', async () => {
    const ngay = '2020-06-16'; // Thứ 3
    const [rDon] = await pool.execute(
      `INSERT INTO dondexuatnghiphep (maDon, nhanVienId, loaiNghiPhepId, ngayBatDau, ngayKetThuc, soNgayNghi, lyDo, trangThai, nguoiDuyetId, phuongThucTao)
       VALUES ('NP2020-9904', 5, 5, ?, ?, 0.5, 'Nghỉ sáng khám bệnh', 'DA_DUYET', 2, 'FORM')`,
      [ngay, ngay],
    );
    donIdsCanXoa.push(rDon.insertId);

    // Chấm công chiều 13:00-17:00 với diMuon = 0 (đã được miễn nhờ đơn nghỉ nửa ngày)
    const [rCc] = await pool.execute(
      `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, diMuon, veSom, trangThai)
       VALUES (5, ?, '13:00:00', '17:00:00', 4, 0, 0, 0, 'HOP_LE')`,
      [ngay],
    );
    ccIdsCanXoa.push(rCc.insertId);

    const kqHuy = await goi('post', `/donNghiPhep/${rDon.insertId}/huyDaDuyet`, token.hr).send({
      lyDo: 'Nhân viên không nghỉ nữa, hủy đơn nửa ngày',
    });
    expect(kqHuy.status).toBe(200);

    const [[ccSau]] = await pool.execute('SELECT diMuon, veSom FROM banghichamcong WHERE id = ?', [rCc.insertId]);
    expect(Number(ccSau.diMuon)).toBe(1);
  });

  test('Lỗi 5: ngayHomNay và ngayHomNayCong trả định dạng YYYY-MM-DD cố định theo múi giờ Việt Nam', () => {
    expect(ngayHomNay()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ngayHomNayCong(0)).toBe(ngayHomNay());
    expect(ngayHomNayCong(-1) < ngayHomNay()).toBe(true);
    expect(ngayHomNayCong(1) > ngayHomNay()).toBe(true);
  });
});

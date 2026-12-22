const { pool } = require('../src/config/ketNoiCsdl');

// Chỉ đọc: kiểm tra seed sẵn dữ liệu cho "Demo luồng tháng trước" (docs/thiet-ke/kich-ban-test-web.md).
// Chạy trên DB vừa dựng lại (npm run khoiTaoCsdl); test khác tự dọn dữ liệu nên không làm lệch các điều kiện này.
const thangTruoc = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth() - 1, 1)).toISOString().slice(0, 7);
};

afterAll(async () => {
  await pool.end();
});

describe('Seed demo luồng tháng trước', () => {
  test('tháng trước có yêu cầu điều chỉnh CHO_DUYET của NV0005 và NV0010', async () => {
    const [dong] = await pool.execute(
      `SELECT DISTINCT nhanVienId FROM yeucaudieuchinhchamcong
        WHERE trangThai = 'CHO_DUYET' AND DATE_FORMAT(ngayCanDieuChinh, '%Y-%m') = ?`,
      [thangTruoc()],
    );
    expect(dong.map((d) => d.nhanVienId)).toEqual(expect.arrayContaining([5, 10]));
    // Gắn với bản ghi chấm công thật (không rơi vào ngày lễ/cuối tuần)
    const [thieu] = await pool.execute(
      `SELECT id FROM yeucaudieuchinhchamcong
        WHERE trangThai = 'CHO_DUYET' AND nhanVienId IN (5, 10) AND banGhiChamCongId IS NULL AND DATE_FORMAT(ngayCanDieuChinh, '%Y-%m') = ?`,
      [thangTruoc()],
    );
    expect(thieu).toHaveLength(0);
  });
  test('tháng trước có đơn nghỉ CHO_DUYET của NV0005', async () => {
    const [dong] = await pool.execute(
      "SELECT id FROM dondexuatnghiphep WHERE trangThai = 'CHO_DUYET' AND nhanVienId = 5 AND DATE_FORMAT(ngayBatDau, '%Y-%m') = ?",
      [thangTruoc()],
    );
    expect(dong.length).toBeGreaterThanOrEqual(1);
  });
  test('đơn nghỉ CHO_DUYET tháng trước không trùng ngày đã chấm công (duyệt được, không kẹt chốt công)', async () => {
    const [d] = await pool.query(
      `SELECT d.id FROM dondexuatnghiphep d
         JOIN banghichamcong cc ON cc.nhanVienId = d.nhanVienId AND cc.ngayChamCong BETWEEN d.ngayBatDau AND d.ngayKetThuc
        WHERE d.trangThai = 'CHO_DUYET' AND d.soNgayNghi >= 1 AND d.nhanVienId = 5`,
    );
    expect(d).toEqual([]);
  });

  test('tháng trước chưa chốt công, chưa có bảng lương và chưa có quyết định KT/KL', async () => {
    const [chot] = await pool.execute("SELECT id FROM nhatkyhethong WHERE hanhDong = 'CHOT_CONG_THANG' AND chiTiet = ?", [thangTruoc()]);
    expect(chot).toHaveLength(0);
    const [nam, thang] = thangTruoc().split('-').map(Number);
    const [bang] = await pool.execute('SELECT id FROM bangtonghopluong WHERE nam = ? AND thang = ?', [nam, thang]);
    expect(bang).toHaveLength(0);
    const [qd] = await pool.execute("SELECT id FROM quyetdinhkhenthuongkyluat WHERE DATE_FORMAT(ngayBanHanh, '%Y-%m') = ?", [thangTruoc()]);
    expect(qd).toHaveLength(0);
  });
  test('đề xuất CHO_KY vẫn còn để demo giám đốc ký', async () => {
    const [dong] = await pool.execute("SELECT id FROM dexuatkhenthuongkyluat WHERE trangThai = 'CHO_KY'");
    expect(dong.length).toBeGreaterThanOrEqual(1);
  });
});

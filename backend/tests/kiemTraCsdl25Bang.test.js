const fs = require('fs');
const path = require('path');
const { pool } = require('../src/config/ketNoiCsdl');

// C9.1–C9.6: Kiểm tra bất biến cấu trúc 25 bảng trong database/schema.sql và tính toàn vẹn dữ liệu mẫu seed.sql
const DANH_SACH_25_BANG = [
  'banghichamcong',
  'bangtonghopluong',
  'chitietdanhgiakpi',
  'chitieukpi',
  'chucdanh',
  'chucdanhphongban',
  'dexuatkhenthuongkyluat',
  'dondexuatnghiphep',
  'hopdonglaodong',
  'kydanhgiakpi',
  'lichsuhopdong',
  'loainghiphep',
  'nguoidung',
  'nguoidungvaitro',
  'nhanvien',
  'nhatkyhethong',
  'phieudanhgiakpi',
  'phieuluongnhanvien',
  'phientrochuyenai',
  'phongban',
  'quyetdinhkhenthuongkyluat',
  'quyngayphep',
  'tailieuquyche',
  'vaitro',
  'yeucaudieuchinhchamcong',
].sort();

describe('Kiểm tra bất biến CSDL 25 bảng (Commit 9 — C9.1..C9.6)', () => {
  afterAll(async () => {
    await pool.end();
  });

  test('file database/schema.sql định nghĩa đúng 25 bảng chuẩn, không thêm/bớt/đổi tên', () => {
    const schemaPath = path.resolve(__dirname, '../../database/schema.sql');
    const noiDung = fs.readFileSync(schemaPath, 'utf8');
    const cacBangTrongFile = [...noiDung.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([a-zA-Z0-9_]+)`?/gi)]
      .map((m) => m[1].toLowerCase())
      .sort();
    expect(cacBangTrongFile).toHaveLength(25);
    expect(cacBangTrongFile).toEqual(DANH_SACH_25_BANG);
  });

  test('CSDL MariaDB thực tế có đúng 25 bảng khớp với schema.sql', async () => {
    const [dong] = await pool.execute(
      `SELECT LOWER(TABLE_NAME) AS tenBang
         FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
        ORDER BY tenBang`,
    );
    const cacBangDb = dong.map((d) => d.tenBang);
    expect(cacBangDb).toHaveLength(25);
    expect(cacBangDb).toEqual(DANH_SACH_25_BANG);
  });

  test('dữ liệu mẫu seed.sql có đủ 5 vai trò, tài khoản gắn vai trò và tài liệu quy chế cho RAG', async () => {
    const [vaiTro] = await pool.execute('SELECT maVaiTro FROM vaitro');
    expect(vaiTro.map((v) => v.maVaiTro).sort()).toEqual(['Admin', 'HR', 'giamDoc', 'nhanVien', 'quanLy']);

    const [[tkKhongVaiTro]] = await pool.execute(
      `SELECT COUNT(*) AS so FROM nguoidung nd
        WHERE NOT EXISTS (SELECT 1 FROM nguoidungvaitro nv WHERE nv.nguoiDungId = nd.id)`,
    );
    expect(Number(tkKhongVaiTro.so)).toBe(0);

    const [[taiLieu]] = await pool.execute('SELECT COUNT(*) AS so FROM tailieuquyche');
    expect(Number(taiLieu.so)).toBeGreaterThanOrEqual(3);
  });
});

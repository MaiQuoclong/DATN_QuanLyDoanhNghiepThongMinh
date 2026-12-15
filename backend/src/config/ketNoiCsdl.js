const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.CSDL_HOST || 'localhost',
  port: Number(process.env.CSDL_CONG || 3306),
  user: process.env.CSDL_NGUOI_DUNG || 'root',
  password: process.env.CSDL_MAT_KHAU || '',
  database: process.env.CSDL_TEN || 'quanlydoanhnghiepthongminh',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
  // Rà soát F11: cố định múi giờ Việt Nam cho cả driver và phiên MySQL (NOW(), CURDATE(), TIMESTAMP)
  // để dữ liệu không lệch khi máy chủ CSDL đặt múi giờ khác.
  timezone: '+07:00',
});

// Mỗi kết nối mới đặt time_zone của phiên = +07:00 (dateStrings nên driver không tự đổi chuỗi ngày giờ)
pool.on('connection', (ketNoi) => {
  // Sự kiện 'connection' trả kết nối kiểu callback (không phải promise); lỗi sẽ báo ở câu lệnh kế tiếp
  ketNoi.query("SET time_zone = '+07:00'", () => {});
});

const LOI_THU_LAI = ['ER_LOCK_DEADLOCK'];
const SO_LAN_THU_TOI_DA = 3;

async function chayMotLan(congViec) {
  const ketNoi = await pool.getConnection();
  try {
    await ketNoi.beginTransaction();
    const ketQua = await congViec(ketNoi);
    await ketNoi.commit();
    return ketQua;
  } catch (loi) {
    // Rollback lỗi (vd. mất kết nối) không được che mất lỗi gốc
    try {
      await ketNoi.rollback();
    } catch {
      /* bỏ qua */
    }
    throw loi;
  } finally {
    ketNoi.release();
  }
}

// Chạy nhiều câu lệnh trong một transaction: lỗi ở bất kỳ bước nào thì rollback toàn bộ.
// InnoDB hủy một bên khi deadlock (vd. hai HR cùng thêm nhân viên) -> tự chạy lại cả transaction.
async function chayTransaction(congViec) {
  for (let lan = 1; ; lan += 1) {
    try {
      return await chayMotLan(congViec);
    } catch (loi) {
      if (!LOI_THU_LAI.includes(loi.code) || lan >= SO_LAN_THU_TOI_DA) throw loi;
    }
  }
}

async function kiemTraKetNoi() {
  const [dong] = await pool.query('SELECT 1 AS ok');
  return dong[0].ok === 1;
}

module.exports = { pool, chayTransaction, kiemTraKetNoi };

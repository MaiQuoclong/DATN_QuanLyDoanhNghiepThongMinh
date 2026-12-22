const { pool } = require('../config/ketNoiCsdl');

// Trạng thái HET_HAN không lưu trong CSDL mà suy ra khi đọc: hợp đồng HIEU_LUC đã qua ngày kết thúc
const TRANG_THAI_THUC_TE = `CASE WHEN hd.trangThai = 'HIEU_LUC' AND hd.ngayKetThuc IS NOT NULL AND hd.ngayKetThuc < CURDATE()
            THEN 'HET_HAN' ELSE hd.trangThai END`;

// Hợp đồng bị hủy trước khi bắt đầu: chấm dứt được ghi nhận TRƯỚC ngày bắt đầu nên ngày kết thúc = ngày bắt đầu
// (schema không cho ngày kết thúc trước ngày bắt đầu). Hợp đồng này chưa từng có hiệu lực: không chặn chồng lấn,
// không tính lương, không tính là một lần ký.
const laHuyTruocHieuLuc = (hd) => `(${hd}.trangThai = 'DA_CHAM_DUT' AND ${hd}.ngayKetThuc = ${hd}.ngayBatDau
          AND EXISTS (SELECT 1 FROM lichsuhopdong lsHuy
                       WHERE lsHuy.hopDongLaoDongId = ${hd}.id AND lsHuy.hanhDong = 'CHAM_DUT'
                         AND lsHuy.ngayKetThucMoi = ${hd}.ngayBatDau
                         AND DATE(lsHuy.ngayGhiNhan) < ${hd}.ngayBatDau))`;

// Hợp đồng có hiệu lực đúng hôm nay: xét theo ngày, kể cả DA_CHAM_DUT với ngày chấm dứt chưa tới
const laDangCoHieuLuc = (hd) => `(${hd}.ngayBatDau <= CURDATE() AND (${hd}.ngayKetThuc IS NULL OR ${hd}.ngayKetThuc >= CURDATE())
          AND NOT ${laHuyTruocHieuLuc(hd)})`;

const COT_HOP_DONG = `hd.id, hd.maHopDong, hd.nhanVienId, nv.maNhanVien, nv.hoVaTen, nv.trangThaiLamViec,
       pb.tenPhongBan, cd.tenChucDanh, hd.loaiHopDong, hd.ngayBatDau, hd.ngayKetThuc,
       hd.luongCoBan, hd.mucPhuCap, ${TRANG_THAI_THUC_TE} AS trangThai, hd.trangThai AS trangThaiLuu, hd.duongDanFileHopDong, hd.ngayTao`;

const BANG_NOI = `FROM hopdonglaodong hd
       JOIN nhanvien nv ON nv.id = hd.nhanVienId
       JOIN chucdanhphongban cdpb ON cdpb.id = nv.chucDanhPhongBanId
       JOIN phongban pb ON pb.id = cdpb.phongBanId
       JOIN chucdanh cd ON cd.id = cdpb.chucDanhId`;

const COT_CAP_NHAT = ['ngayKetThuc', 'luongCoBan', 'mucPhuCap', 'trangThai', 'duongDanFileHopDong'];

async function layDanhSach({ tuKhoa, nhanVienId, loaiHopDong, trangThai, viTri, soLuong }) {
  const dieuKien = [];
  const thamSo = [];
  if (tuKhoa) {
    dieuKien.push('(hd.maHopDong LIKE ? OR nv.maNhanVien LIKE ? OR nv.hoVaTen LIKE ?)');
    const mau = `%${tuKhoa.replace(/[\\%_]/g, '\\$&')}%`;
    thamSo.push(mau, mau, mau);
  }
  if (nhanVienId) {
    dieuKien.push('hd.nhanVienId = ?');
    thamSo.push(nhanVienId);
  }
  if (loaiHopDong) {
    dieuKien.push('hd.loaiHopDong = ?');
    thamSo.push(loaiHopDong);
  }
  if (trangThai) {
    dieuKien.push(`${TRANG_THAI_THUC_TE} = ?`);
    thamSo.push(trangThai);
  }
  const where = dieuKien.length ? `WHERE ${dieuKien.join(' AND ')}` : '';
  const [[dem]] = await pool.query(`SELECT COUNT(*) AS tongSo ${BANG_NOI} ${where}`, thamSo);
  const [items] = await pool.query(`SELECT ${COT_HOP_DONG} ${BANG_NOI} ${where} ORDER BY hd.ngayBatDau DESC, hd.id DESC LIMIT ? OFFSET ?`, [
    ...thamSo,
    soLuong,
    viTri,
  ]);
  return { items, tongSo: Number(dem.tongSo) };
}

async function layTheoNhanVien(nhanVienId) {
  const [dong] = await pool.execute(`SELECT ${COT_HOP_DONG} ${BANG_NOI} WHERE hd.nhanVienId = ? ORDER BY hd.ngayBatDau DESC, hd.id DESC`, [
    nhanVienId,
  ]);
  return dong;
}

async function layTheoId(id, ketNoi = pool) {
  const [dong] = await ketNoi.execute(`SELECT ${COT_HOP_DONG} ${BANG_NOI} WHERE hd.id = ?`, [id]);
  return dong[0] ?? null;
}

// Nhân viên của hợp đồng (đọc không khóa) để khóa dòng nhân viên trước, cùng thứ tự với luồng tạo hợp đồng
async function layNhanVienCuaHopDong(id, ketNoi) {
  const [dong] = await ketNoi.execute('SELECT nhanVienId FROM hopdonglaodong WHERE id = ?', [id]);
  return dong[0]?.nhanVienId ?? null;
}

async function khoaHopDong(id, ketNoi) {
  const [dong] = await ketNoi.execute('SELECT id FROM hopdonglaodong WHERE id = ? FOR UPDATE', [id]);
  return dong.length > 0;
}

// Hợp đồng bất kỳ (kể cả đã chấm dứt) có thời gian chồng lên [ngayBatDau, ngayKetThuc] của hợp đồng mới.
// Không lọc trạng thái: khi chấm dứt, ngayKetThuc đã gán bằng ngayChamDut (có thể ở tương lai),
// nên vẫn phải chặn hợp đồng mới chồng lên khoảng còn lại đó.
// Lỗi 5 (rà soát đợt 2): bỏ qua HĐ tương lai đã tự chấm dứt TRƯỚC ngày bắt đầu (ngayKetThuc = ngayBatDau và
// lịch sử CHAM_DUT ghi nhận trước ngayBatDau), tránh chặn tái tuyển đúng ngày đó.
// FOR UPDATE để hai HR cùng tạo hợp đồng cho một người không cùng lọt qua kiểm tra.
async function timHopDongChongLan(nhanVienId, ngayBatDau, ngayKetThuc, boQuaId, ketNoi) {
  const [dong] = await ketNoi.execute(
    `SELECT id, maHopDong, ngayBatDau, ngayKetThuc FROM hopdonglaodong
      WHERE nhanVienId = ? AND id <> ?
        AND (ngayKetThuc IS NULL OR ngayKetThuc >= ?)
        AND (? IS NULL OR ngayBatDau <= ?)
        AND NOT ${laHuyTruocHieuLuc('hopdonglaodong')}
      FOR UPDATE`,
    [nhanVienId, boQuaId ?? 0, ngayBatDau, ngayKetThuc, ngayKetThuc],
  );
  return dong[0] ?? null;
}

// Lỗi 3 (rà soát đợt 2): kiểm tra nhân viên đã từng có hợp đồng chính thức (XĐTH/KXĐ) hay chưa
async function daCoHopDongChinhThuc(nhanVienId, ketNoi = pool) {
  const [dong] = await ketNoi.execute("SELECT 1 FROM hopdonglaodong WHERE nhanVienId = ? AND loaiHopDong <> 'THU_VIEC' LIMIT 1", [
    nhanVienId,
  ]);
  return dong.length > 0;
}

// Ngày bắt đầu sớm nhất trong các hợp đồng của nhân viên (đối chiếu khi HR sửa ngày vào làm)
async function layNgayBatDauSomNhat(nhanVienId, ketNoi = pool) {
  const [dong] = await ketNoi.execute(`SELECT DATE_FORMAT(MIN(ngayBatDau), '%Y-%m-%d') AS ngay FROM hopdonglaodong WHERE nhanVienId = ?`, [
    nhanVienId,
  ]);
  return dong[0].ngay;
}

// Số thứ tự lớn nhất của mã HDyyyy-xxxx trong năm; FOR UPDATE để không sinh trùng mã
async function laySoMaLonNhat(nam, ketNoi) {
  const [dong] = await ketNoi.execute(
    `SELECT MAX(CAST(SUBSTRING(maHopDong, 8) AS UNSIGNED)) AS soLonNhat
       FROM hopdonglaodong
      WHERE maHopDong LIKE ?
      FOR UPDATE`,
    [`HD${nam}-%`],
  );
  return Number(dong[0].soLonNhat ?? 0);
}

async function them(hd, ketNoi) {
  const [ketQua] = await ketNoi.execute(
    `INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, ngayKetThuc,
                                 luongCoBan, mucPhuCap, trangThai, duongDanFileHopDong)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'HIEU_LUC', ?)`,
    [hd.maHopDong, hd.nhanVienId, hd.loaiHopDong, hd.ngayBatDau, hd.ngayKetThuc, hd.luongCoBan, hd.mucPhuCap, hd.duongDanFileHopDong],
  );
  return ketQua.insertId;
}

async function capNhat(id, truong, ketNoi) {
  const cot = Object.keys(truong).filter((ten) => COT_CAP_NHAT.includes(ten));
  if (cot.length === 0) return;
  await ketNoi.execute(`UPDATE hopdonglaodong SET ${cot.map((ten) => `${ten} = ?`).join(', ')} WHERE id = ?`, [
    ...cot.map((ten) => truong[ten]),
    id,
  ]);
}

// ls: { hopDongLaoDongId, hanhDong, cu: hợp đồng trước (null khi tạo mới), moi: hợp đồng sau, lyDo, nguoiThucHienId }
async function themLichSu({ hopDongLaoDongId, hanhDong, cu, moi, lyDo, nguoiThucHienId }, ketNoi) {
  await ketNoi.execute(
    `INSERT INTO lichsuhopdong (hopDongLaoDongId, hanhDong, loaiHopDongCu, loaiHopDongMoi, luongCoBanCu, luongCoBanMoi,
                                mucPhuCapCu, mucPhuCapMoi, ngayBatDauCu, ngayBatDauMoi, ngayKetThucCu, ngayKetThucMoi,
                                trangThaiCu, trangThaiMoi, lyDoThayDoi, nguoiThucHienId)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      hopDongLaoDongId,
      hanhDong,
      cu?.loaiHopDong ?? null,
      moi.loaiHopDong,
      cu?.luongCoBan ?? null,
      moi.luongCoBan,
      cu?.mucPhuCap ?? null,
      moi.mucPhuCap ?? 0,
      cu?.ngayBatDau ?? null,
      moi.ngayBatDau,
      cu?.ngayKetThuc ?? null,
      moi.ngayKetThuc ?? null,
      cu?.trangThai ?? null,
      moi.trangThai,
      lyDo ?? null,
      nguoiThucHienId,
    ],
  );
}

async function layLichSu(hopDongId) {
  const [dong] = await pool.execute(
    `SELECT ls.id, ls.hanhDong, ls.loaiHopDongCu, ls.loaiHopDongMoi, ls.luongCoBanCu, ls.luongCoBanMoi,
            ls.mucPhuCapCu, ls.mucPhuCapMoi, ls.ngayBatDauCu, ls.ngayBatDauMoi, ls.ngayKetThucCu, ls.ngayKetThucMoi,
            ls.trangThaiCu, ls.trangThaiMoi, ls.lyDoThayDoi, ls.nguoiThucHienId,
            nv.maNhanVien AS maNguoiThucHien, nv.hoVaTen AS tenNguoiThucHien, ls.ngayGhiNhan
       FROM lichsuhopdong ls
       JOIN nhanvien nv ON nv.id = ls.nguoiThucHienId
      WHERE ls.hopDongLaoDongId = ?
      ORDER BY ls.id DESC`,
    [hopDongId],
  );
  return dong;
}

// Hợp đồng còn hiệu lực sẽ hết hạn trong soNgay tới (kể cả đã quá hạn mà chưa xử lý), bỏ qua người đã nghỉ việc
// và hợp đồng đã có hợp đồng nối tiếp (kể cả nối tiếp đã chấm dứt: hợp đồng cũ không còn thao tác được nữa)
async function laySapHetHan(soNgay) {
  const [dong] = await pool.execute(
    `SELECT ${COT_HOP_DONG}, DATEDIFF(hd.ngayKetThuc, CURDATE()) AS soNgayConLai
       ${BANG_NOI}
      WHERE hd.trangThai = 'HIEU_LUC' AND hd.ngayKetThuc IS NOT NULL
        AND hd.ngayKetThuc <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
        AND nv.trangThaiLamViec <> 'DA_NGHI_VIEC'
        AND NOT EXISTS (
          SELECT 1 FROM hopdonglaodong tiep
           WHERE tiep.nhanVienId = hd.nhanVienId AND tiep.ngayBatDau > hd.ngayKetThuc
             AND NOT ${laHuyTruocHieuLuc('tiep')}
        )
      ORDER BY hd.ngayKetThuc, hd.id`,
    [soNgay],
  );
  return dong;
}

// Các hợp đồng đang hiệu lực của một nhân viên (khóa FOR UPDATE khi chấm dứt hàng loạt lúc nghỉ việc)
async function layHopDongHieuLucCuaNhanVien(nhanVienId, ketNoi) {
  const [dong] = await ketNoi.execute(
    `SELECT id, maHopDong, nhanVienId, loaiHopDong,
            DATE_FORMAT(ngayBatDau, '%Y-%m-%d') AS ngayBatDau,
            DATE_FORMAT(ngayKetThuc, '%Y-%m-%d') AS ngayKetThuc,
            luongCoBan, mucPhuCap, trangThai
       FROM hopdonglaodong
      WHERE nhanVienId = ? AND trangThai = 'HIEU_LUC'
      ORDER BY id FOR UPDATE`,
    [nhanVienId],
  );
  return dong;
}

// Khi nghỉ việc: hợp đồng đã chấm dứt với ngày ở tương lai phải rút về ngày nghỉ, nếu không sẽ chặn lập hợp đồng khi tái tuyển
async function layHopDongChamDutTuongLai(nhanVienId, ketNoi) {
  const [dong] = await ketNoi.execute(
    `SELECT id, maHopDong, nhanVienId, loaiHopDong,
            DATE_FORMAT(ngayBatDau, '%Y-%m-%d') AS ngayBatDau,
            DATE_FORMAT(ngayKetThuc, '%Y-%m-%d') AS ngayKetThuc,
            luongCoBan, mucPhuCap, trangThai
       FROM hopdonglaodong
      WHERE nhanVienId = ? AND trangThai = 'DA_CHAM_DUT' AND ngayKetThuc > GREATEST(CURDATE(), ngayBatDau)
      ORDER BY id FOR UPDATE`,
    [nhanVienId],
  );
  return dong;
}

// Các hợp đồng thực sự có hiệu lực (bỏ hợp đồng hủy trước ngày bắt đầu) của một nhân viên, cũ trước mới sau.
// soLanGiaHan: mỗi lần gia hạn tính là một lần ký thêm (BLLĐ 2019 Điều 20 khoản 2, Điều 22)
async function layChuoiHopDong(nhanVienId, ketNoi = pool) {
  const [dong] = await ketNoi.execute(
    `SELECT hd.id, hd.maHopDong, hd.loaiHopDong, hd.luongCoBan, hd.trangThai,
            DATE_FORMAT(hd.ngayBatDau, '%Y-%m-%d') AS ngayBatDau,
            DATE_FORMAT(hd.ngayKetThuc, '%Y-%m-%d') AS ngayKetThuc,
            DATE_FORMAT(hd.ngayTao, '%Y-%m-%d %H:%i:%s') AS ngayTao,
            (SELECT COUNT(*) FROM lichsuhopdong ls WHERE ls.hopDongLaoDongId = hd.id AND ls.hanhDong = 'GIA_HAN') AS soLanGiaHan
       FROM hopdonglaodong hd
      WHERE hd.nhanVienId = ? AND NOT ${laHuyTruocHieuLuc('hd')}
      ORDER BY hd.ngayBatDau, hd.id`,
    [nhanVienId],
  );
  return dong.map((d) => ({ ...d, soLanGiaHan: Number(d.soLanGiaHan) }));
}

// Ngày kết thúc theo thỏa thuận ban đầu của hợp đồng đã chấm dứt (null = không thời hạn, undefined = không có lịch sử chấm dứt)
async function layNgayKetThucTruocChamDut(id, ketNoi) {
  const [dong] = await ketNoi.execute(
    `SELECT DATE_FORMAT(ngayKetThucCu, '%Y-%m-%d') AS ngay FROM lichsuhopdong
      WHERE hopDongLaoDongId = ? AND hanhDong = 'CHAM_DUT' AND trangThaiCu = 'HIEU_LUC'
      ORDER BY id DESC LIMIT 1`,
    [id],
  );
  return dong[0]?.ngay;
}

// Nhân viên còn ở Thử việc trong khi hợp đồng chính thức đã bắt đầu: HR cần chuyển trạng thái (thưởng KPI phụ thuộc trạng thái)
async function demChoChuyenChinhThuc(boQuaNhanVienId) {
  const [[dong]] = await pool.execute(
    `SELECT COUNT(*) AS soLuong
       FROM nhanvien nv
      WHERE nv.trangThaiLamViec = 'THU_VIEC' AND nv.id <> ?
        AND EXISTS (SELECT 1 FROM hopdonglaodong hd
                     WHERE hd.nhanVienId = nv.id AND hd.loaiHopDong <> 'THU_VIEC' AND ${laDangCoHieuLuc('hd')})`,
    [boQuaNhanVienId ?? 0],
  );
  return Number(dong.soLuong);
}

// Đếm số nhân viên đang làm việc (đã vào làm, chưa nghỉ việc) nhưng không có hợp đồng nào có hiệu lực hôm nay
async function demNhanVienChuaCoHopDong() {
  const [[dong]] = await pool.execute(
    `SELECT COUNT(*) AS soLuong
       FROM nhanvien nv
      WHERE nv.trangThaiLamViec <> 'DA_NGHI_VIEC' AND nv.ngayVaoLam <= CURDATE()
        AND NOT EXISTS (SELECT 1 FROM hopdonglaodong hd WHERE hd.nhanVienId = nv.id AND ${laDangCoHieuLuc('hd')})`,
  );
  return Number(dong.soLuong);
}

// Lịch sử biến động lương & phụ cấp xuyên suốt các hợp đồng của một nhân viên (E8)
async function layLichSuLuong(nhanVienId) {
  const [dong] = await pool.execute(
    `SELECT ls.id, ls.hopDongLaoDongId, hd.maHopDong, hd.loaiHopDong,
            DATE_FORMAT(hd.ngayBatDau, '%Y-%m-%d') AS ngayBatDau,
            ls.hanhDong, ls.luongCoBanCu, ls.luongCoBanMoi, ls.mucPhuCapCu, ls.mucPhuCapMoi,
            ls.lyDoThayDoi AS lyDo, nv.hoVaTen AS tenNguoiThucHien, ls.ngayGhiNhan
       FROM lichsuhopdong ls
       JOIN hopdonglaodong hd ON hd.id = ls.hopDongLaoDongId
       JOIN nhanvien nv ON nv.id = ls.nguoiThucHienId
      WHERE hd.nhanVienId = ?
        AND (ls.hanhDong = 'TAO_MOI'
          OR (ls.hanhDong = 'DIEU_CHINH' AND (NOT (ls.luongCoBanCu <=> ls.luongCoBanMoi) OR NOT (ls.mucPhuCapCu <=> ls.mucPhuCapMoi))))
      ORDER BY ls.ngayGhiNhan DESC, ls.id DESC`,
    [nhanVienId],
  );
  return dong;
}

module.exports = {
  laHuyTruocHieuLuc,
  layHopDongChamDutTuongLai,
  layChuoiHopDong,
  layNgayKetThucTruocChamDut,
  demChoChuyenChinhThuc,
  layDanhSach,
  layTheoNhanVien,
  layTheoId,
  layNhanVienCuaHopDong,
  layHopDongHieuLucCuaNhanVien,
  daCoHopDongChinhThuc,
  demNhanVienChuaCoHopDong,
  layLichSuLuong,
  khoaHopDong,
  timHopDongChongLan,
  layNgayBatDauSomNhat,
  laySoMaLonNhat,
  them,
  capNhat,
  themLichSu,
  layLichSu,
  laySapHetHan,
};

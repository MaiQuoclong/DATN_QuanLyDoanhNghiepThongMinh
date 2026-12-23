const { pool } = require('../config/ketNoiCsdl');
const { HANH_DONG_CHOT_CONG, DO_DAI_MA_THANG } = require('../utils/mauNhatKy');

const COT_BAN_GHI = `id, nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT,
       diMuon, veSom, trangThai`;

// Các cột service được phép cập nhật (tên cột lấy từ code, không lấy từ request)
const COT_CAP_NHAT_BAN_GHI = ['gioVao', 'gioRa', 'soGioLamThucTe', 'soGioLamThemOT', 'diMuon', 'veSom', 'trangThai'];

function chuanHoaBanGhi(dong) {
  if (!dong) return null;
  return {
    ...dong,
    soGioLamThucTe: Number(dong.soGioLamThucTe),
    soGioLamThemOT: Number(dong.soGioLamThemOT),
    diMuon: Boolean(dong.diMuon),
    veSom: Boolean(dong.veSom),
  };
}

// Điều kiện phạm vi theo phòng ban hiện tại của nhân viên (null = toàn công ty, mảng = quanLy)
function themDieuKienPhamVi(dieuKien, thamSo, { phamViPhongBanIds, phongBanId, tuKhoa }) {
  if (phamViPhongBanIds) {
    dieuKien.push(`cdpb.phongBanId IN (${phamViPhongBanIds.map(() => '?').join(', ')})`);
    thamSo.push(...phamViPhongBanIds);
  }
  if (phongBanId) {
    dieuKien.push('cdpb.phongBanId = ?');
    thamSo.push(phongBanId);
  }
  if (tuKhoa) {
    dieuKien.push('(nv.maNhanVien LIKE ? OR nv.hoVaTen LIKE ?)');
    const mau = `%${tuKhoa.replace(/[\\%_]/g, '\\$&')}%`;
    thamSo.push(mau, mau);
  }
}

// ===================== Bản ghi chấm công =====================

// khoa = true: khóa bản ghi nếu đã có. Tìm id trước rồi khóa theo khóa chính: FOR UPDATE trên ngày CHƯA có bản ghi tạo
// khóa khoảng trống, nhiều người check-in cùng lúc sẽ deadlock lẫn nhau (CCG-C-30). Nơi gọi phải khóa dòng nhân viên trước
// nên không ai chen thêm bản ghi cho người này; UNIQUE (nhanVienId, ngayChamCong) là lớp chặn cuối.
async function layBanGhiTheoNgay(nhanVienId, ngay, ketNoi = pool, khoa = false) {
  if (khoa) {
    const [coSan] = await ketNoi.execute('SELECT id FROM banghichamcong WHERE nhanVienId = ? AND ngayChamCong = ?', [nhanVienId, ngay]);
    if (!coSan[0]) return null;
    const [dongKhoa] = await ketNoi.execute(`SELECT ${COT_BAN_GHI} FROM banghichamcong WHERE id = ? FOR UPDATE`, [coSan[0].id]);
    return chuanHoaBanGhi(dongKhoa[0]);
  }
  const [dong] = await ketNoi.execute(`SELECT ${COT_BAN_GHI} FROM banghichamcong WHERE nhanVienId = ? AND ngayChamCong = ?`, [
    nhanVienId,
    ngay,
  ]);
  return chuanHoaBanGhi(dong[0]);
}

async function layBanGhiTheoId(id, ketNoi = pool) {
  const [dong] = await ketNoi.execute(`SELECT ${COT_BAN_GHI} FROM banghichamcong WHERE id = ?`, [id]);
  return chuanHoaBanGhi(dong[0]);
}

async function themBanGhi(banGhi, ketNoi) {
  const [ketQua] = await ketNoi.execute(
    `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, diMuon, veSom, trangThai)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      banGhi.nhanVienId,
      banGhi.ngayChamCong,
      banGhi.gioVao,
      banGhi.gioRa ?? null,
      banGhi.soGioLamThucTe,
      banGhi.soGioLamThemOT,
      banGhi.diMuon ? 1 : 0,
      banGhi.veSom ? 1 : 0,
      banGhi.trangThai,
    ],
  );
  return ketQua.insertId;
}

async function capNhatBanGhi(id, truong, ketNoi) {
  const cot = Object.keys(truong).filter((ten) => COT_CAP_NHAT_BAN_GHI.includes(ten));
  if (cot.length === 0) return;
  const giaTri = cot.map((ten) => (typeof truong[ten] === 'boolean' ? Number(truong[ten]) : truong[ten]));
  await ketNoi.execute(`UPDATE banghichamcong SET ${cot.map((ten) => `${ten} = ?`).join(', ')} WHERE id = ?`, [...giaTri, id]);
}

async function layBanGhiTrongKhoang(nhanVienId, tuNgay, denNgay, ketNoi = pool) {
  const [dong] = await ketNoi.execute(
    `SELECT ${COT_BAN_GHI} FROM banghichamcong
      WHERE nhanVienId = ? AND ngayChamCong BETWEEN ? AND ? ORDER BY ngayChamCong`,
    [nhanVienId, tuNgay, denNgay],
  );
  return dong.map(chuanHoaBanGhi);
}

// Bảng công tháng: mỗi nhân viên một dòng tổng hợp. Lấy người đã vào làm trước cuối tháng và
// còn làm việc, hoặc đã nghỉ nhưng vẫn có bản ghi trong tháng (để chốt lương tháng cuối).
async function layBangCongThang({ tuNgay, denNgay, homNay, phamViPhongBanIds, phongBanId, tuKhoa, viTri, soLuong, kemTong = true }) {
  const tongRong = { tongDiMuon: 0, tongVeSom: 0, tongThieuCheckOut: 0, tongChoDuyetOt: 0 };
  if (phamViPhongBanIds && phamViPhongBanIds.length === 0) return { items: [], tongSo: 0, tongToanBo: kemTong ? tongRong : null };
  const dieuKien = [
    'nv.ngayVaoLam <= ?',
    `(nv.trangThaiLamViec <> 'DA_NGHI_VIEC' OR EXISTS (
        SELECT 1 FROM banghichamcong x WHERE x.nhanVienId = nv.id AND x.ngayChamCong BETWEEN ? AND ?))`,
  ];
  const thamSo = [denNgay, tuNgay, denNgay];
  themDieuKienPhamVi(dieuKien, thamSo, { phamViPhongBanIds, phongBanId, tuKhoa });
  const where = `WHERE ${dieuKien.join(' AND ')}`;
  // Đếm / tổng / lấy id trang chỉ lọc trên nv, cdpb -> không nối phongban (chỉ cần tên phòng ở câu chi tiết)
  const bangLoc = `FROM nhanvien nv
       JOIN chucdanhphongban cdpb ON cdpb.id = nv.chucDanhPhongBanId`;
  const bangNoi = `${bangLoc}
       JOIN phongban pb ON pb.id = cdpb.phongBanId`;

  // PCN-K-01: lấy trước id nhân viên của trang (ORDER BY + LIMIT trên nhanvien), rồi chỉ gộp công của các id đó;
  // trước đây gộp công toàn bộ nhân viên rồi mới cắt trang nên chậm tuyến tính theo số nhân viên.
  // Hạn chế H–K số 6: phần tổng toàn phạm vi phải đọc công cả tháng; chỉ chạy khi giao diện cần (kemTong),
  // chuyển trang thì bỏ qua.
  const [[[dem]], tongHopKq, [trangNv]] = await Promise.all([
    pool.query(`SELECT COUNT(*) AS tongSo ${bangLoc} ${where}`, thamSo),
    kemTong
      ? pool.query(
          `SELECT COALESCE(SUM(cc.diMuon), 0) AS tongDiMuon,
                  COALESCE(SUM(cc.veSom), 0) AS tongVeSom,
                  COALESCE(SUM(cc.gioRa IS NULL AND cc.ngayChamCong < ?), 0) AS tongThieuCheckOut,
                  COALESCE(SUM(cc.trangThai = 'CHO_DUYET_OT'), 0) AS tongChoDuyetOt
             ${bangLoc}
             JOIN banghichamcong cc ON cc.nhanVienId = nv.id AND cc.ngayChamCong BETWEEN ? AND ?
             ${where}`,
          [homNay, tuNgay, denNgay, ...thamSo],
        )
      : [[null]],
    pool.query(`SELECT nv.id ${bangLoc} ${where} ORDER BY nv.maNhanVien LIMIT ? OFFSET ?`, [...thamSo, soLuong, viTri]),
  ]);
  const [[tongHop]] = tongHopKq;
  let items = [];
  if (trangNv.length) {
    [items] = await pool.query(
      `SELECT nv.id AS nhanVienId, nv.maNhanVien, nv.hoVaTen, cdpb.phongBanId, pb.tenPhongBan, nv.trangThaiLamViec,
              COUNT(cc.id) AS soNgayChamCong,
              COALESCE(SUM(cc.gioRa IS NULL AND cc.ngayChamCong < ?), 0) AS soNgayThieuCheckOut,
              COALESCE(SUM(cc.trangThai = 'CHO_DUYET_OT'), 0) AS soNgayChoDuyetOt,
              COALESCE(SUM(cc.soGioLamThucTe), 0) AS tongGioLamThucTe,
              COALESCE(SUM(cc.soGioLamThemOT), 0) AS tongGioLamThem,
              COALESCE(SUM(cc.diMuon), 0) AS soLanDiMuon,
              COALESCE(SUM(cc.veSom), 0) AS soLanVeSom
         ${bangNoi}
         LEFT JOIN banghichamcong cc ON cc.nhanVienId = nv.id AND cc.ngayChamCong BETWEEN ? AND ?
        WHERE nv.id IN (?)
        GROUP BY nv.id
        ORDER BY nv.maNhanVien`,
      [homNay, tuNgay, denNgay, trangNv.map((d) => d.id)],
    );
  }
  return {
    items: items.map((d) => ({
      ...d,
      soNgayChamCong: Number(d.soNgayChamCong),
      soNgayThieuCheckOut: Number(d.soNgayThieuCheckOut),
      soNgayChoDuyetOt: Number(d.soNgayChoDuyetOt),
      tongGioLamThucTe: Number(d.tongGioLamThucTe),
      tongGioLamThem: Number(d.tongGioLamThem),
      soLanDiMuon: Number(d.soLanDiMuon),
      soLanVeSom: Number(d.soLanVeSom),
    })),
    tongSo: Number(dem.tongSo),
    tongToanBo: kemTong
      ? {
          tongDiMuon: Number(tongHop?.tongDiMuon ?? 0),
          tongVeSom: Number(tongHop?.tongVeSom ?? 0),
          tongThieuCheckOut: Number(tongHop?.tongThieuCheckOut ?? 0),
          tongChoDuyetOt: Number(tongHop?.tongChoDuyetOt ?? 0),
        }
      : null,
  };
}

// ===================== Chốt công tháng (suy ra từ nhatkyhethong) =====================
// Schema không có bảng/cột chốt công: tháng đang chốt khi hành động mới nhất (theo id) trong
// ('CHOT_CONG_THANG', 'MO_CHOT_CONG_THANG') với tiền tố chiTiet = 'YYYY-MM' là 'CHOT_CONG_THANG'.

async function layThongTinChot(thang, ketNoi = pool) {
  const [dong] = await ketNoi.execute(
    `SELECT nk.hanhDong, nk.thoiGianTao AS thoiGianChot, nd.tenDangNhap AS nguoiChot
       FROM nhatkyhethong nk LEFT JOIN nguoidung nd ON nd.id = nk.nguoiDungId
      WHERE nk.hanhDong IN (?, ?) AND LEFT(nk.chiTiet, ?) = ?
      ORDER BY nk.id DESC LIMIT 1`,
    [HANH_DONG_CHOT_CONG.CHOT, HANH_DONG_CHOT_CONG.MO_CHOT, DO_DAI_MA_THANG, thang],
  );
  if (!dong[0] || dong[0].hanhDong !== HANH_DONG_CHOT_CONG.CHOT) return null;
  return { thoiGianChot: dong[0].thoiGianChot, nguoiChot: dong[0].nguoiChot };
}

async function layDanhSachThangDaChot() {
  const n = DO_DAI_MA_THANG; // hằng số nguyên trong mã, không phải dữ liệu người dùng
  const [dong] = await pool.query(
    `SELECT LEFT(nk.chiTiet, ${n}) AS thang, nk.thoiGianTao AS thoiGianChot
       FROM nhatkyhethong nk
       JOIN (
         SELECT LEFT(chiTiet, ${n}) AS thangKey, MAX(id) AS idMoiNhat
           FROM nhatkyhethong
          WHERE hanhDong IN (?, ?)
          GROUP BY LEFT(chiTiet, ${n})
       ) m ON m.idMoiNhat = nk.id
      WHERE nk.hanhDong = ?
      ORDER BY thang DESC`,
    [HANH_DONG_CHOT_CONG.CHOT, HANH_DONG_CHOT_CONG.MO_CHOT, HANH_DONG_CHOT_CONG.CHOT],
  );
  return dong;
}

async function demNgayThieuCheckOutTrongKhoang(tuNgay, denNgay, ketNoi) {
  const [[dong]] = await ketNoi.execute(
    'SELECT COUNT(*) AS soLuong FROM banghichamcong WHERE gioRa IS NULL AND ngayChamCong BETWEEN ? AND ?',
    [tuNgay, denNgay],
  );
  return Number(dong.soLuong);
}

async function demNgayChoDuyetOtTrongKhoang(tuNgay, denNgay, ketNoi) {
  const [[dong]] = await ketNoi.execute(
    "SELECT COUNT(*) AS soLuong FROM banghichamcong WHERE trangThai = 'CHO_DUYET_OT' AND ngayChamCong BETWEEN ? AND ?",
    [tuNgay, denNgay],
  );
  return Number(dong.soLuong);
}

// Tổng giờ làm thêm đã duyệt trong khoảng (đối chiếu trần Điều 107)
async function tongGioOtDaDuyet(nhanVienId, tuNgay, denNgay, ketNoi) {
  const [[dong]] = await ketNoi.execute(
    `SELECT COALESCE(SUM(soGioLamThemOT), 0) AS tong FROM banghichamcong
      WHERE nhanVienId = ? AND trangThai <> 'CHO_DUYET_OT' AND ngayChamCong BETWEEN ? AND ?`,
    [nhanVienId, tuNgay, denNgay],
  );
  return Number(dong.tong);
}

// Số ngày OT chờ duyệt trong phạm vi + tháng cũ nhất 'YYYY-MM' (null khi không có)
async function demOtChoDuyet({ phamViPhongBanIds, boQuaNhanVienId }) {
  if (phamViPhongBanIds && phamViPhongBanIds.length === 0) return { soLuong: 0, thangCuNhat: null };
  const dieuKien = ["cc.trangThai = 'CHO_DUYET_OT'"];
  const thamSo = [];
  if (boQuaNhanVienId) {
    dieuKien.push('cc.nhanVienId <> ?');
    thamSo.push(boQuaNhanVienId);
  }
  themDieuKienPhamVi(dieuKien, thamSo, { phamViPhongBanIds });
  const [[dong]] = await pool.query(
    `SELECT COUNT(*) AS soLuong, DATE_FORMAT(MIN(cc.ngayChamCong), '%Y-%m') AS thangCuNhat
       FROM banghichamcong cc
       JOIN nhanvien nv ON nv.id = cc.nhanVienId
       JOIN chucdanhphongban cdpb ON cdpb.id = nv.chucDanhPhongBanId
      WHERE ${dieuKien.join(' AND ')}`,
    thamSo,
  );
  return { soLuong: Number(dong.soLuong), thangCuNhat: dong.thangCuNhat };
}

async function layDonNghiDaDuyetTheoNgay(nhanVienId, ngay, ketNoi = pool) {
  const [dong] = await ketNoi.execute(
    `SELECT id, maDon, soNgayNghi
       FROM dondexuatnghiphep
      WHERE nhanVienId = ? AND trangThai = 'DA_DUYET' AND ngayBatDau <= ? AND ngayKetThuc >= ?`,
    [nhanVienId, ngay, ngay],
  );
  return dong.map((d) => ({ ...d, soNgayNghi: Number(d.soNgayNghi) }));
}

// C4.2: Khi truyền danh sách cacNgay (ngày làm việc), chỉ kiểm tra trên các ngày đó để không chặn nhầm OT ngày T7/CN/Lễ
async function coBanGhiChamCongTrongKhoang(nhanVienId, tuNgay, denNgay, ketNoi = pool, cacNgay = null) {
  if (Array.isArray(cacNgay)) {
    if (cacNgay.length === 0) return null;
    const dauHoi = cacNgay.map(() => '?').join(', ');
    const [dong] = await ketNoi.execute(
      `SELECT ngayChamCong FROM banghichamcong WHERE nhanVienId = ? AND gioVao IS NOT NULL AND ngayChamCong IN (${dauHoi}) ORDER BY ngayChamCong ASC LIMIT 1`,
      [nhanVienId, ...cacNgay],
    );
    return dong[0]?.ngayChamCong ?? null;
  }
  const [dong] = await ketNoi.execute(
    'SELECT ngayChamCong FROM banghichamcong WHERE nhanVienId = ? AND gioVao IS NOT NULL AND ngayChamCong BETWEEN ? AND ? ORDER BY ngayChamCong ASC LIMIT 1',
    [nhanVienId, tuNgay, denNgay],
  );
  return dong[0]?.ngayChamCong ?? null;
}

// FOR UPDATE chỉ có tác dụng trong transaction (rà soát F4): bắt buộc truyền connection của transaction, không mặc định pool
async function coBangLuongThang(thang, nam, ketNoi) {
  if (!ketNoi || ketNoi === pool) throw new Error('coBangLuongThang cần connection của transaction');
  const [dong] = await ketNoi.execute(
    'SELECT id, maBangLuong, trangThai FROM bangtonghopluong WHERE thang = ? AND nam = ? LIMIT 1 FOR UPDATE',
    [thang, nam],
  );
  return dong[0] ?? null;
}

async function layNgayVaoLamSomNhat() {
  const [[dong]] = await pool.query('SELECT MIN(ngayVaoLam) AS ngay FROM nhanvien');
  return dong.ngay;
}

// QUY ƯỚC cho mọi module sau (nghỉ phép, lương...): luôn khóa nhanvien TRƯỚC các bảng nghiệp vụ khác,
// vì thao tác chốt công khóa toàn bộ nhanvien rồi mới đọc banghichamcong/yeucaudieuchinhchamcong.
// Chốt công khóa toàn bộ dòng nhanvien (theo id tăng dần): mọi luồng ghi công/điều chỉnh đều khóa dòng
// nhân viên trước, nên chúng chạy tuần tự với thao tác chốt và luôn thấy đúng trạng thái đã chốt hay chưa.
async function khoaTatCaNhanVien(ketNoi) {
  await ketNoi.query('SELECT id FROM nhanvien ORDER BY id FOR UPDATE');
}

// ===================== Yêu cầu điều chỉnh công =====================

const COT_YEU_CAU = `yc.id, yc.banGhiChamCongId, yc.nhanVienId, nv.maNhanVien, nv.hoVaTen, cdpb.phongBanId, pb.tenPhongBan,
       yc.ngayCanDieuChinh, yc.gioVaoDeXuat, yc.gioRaDeXuat, yc.lyDoGiaiTrinh, yc.trangThai, yc.lyDoTuChoi,
       yc.nguoiDuyetId, nd.maNhanVien AS maNguoiDuyet, nd.hoVaTen AS tenNguoiDuyet, yc.thoiGianDuyet, yc.ngayTao,
       cc.gioVao AS gioVaoHienTai, cc.gioRa AS gioRaHienTai`;

const BANG_NOI_YEU_CAU = `FROM yeucaudieuchinhchamcong yc
       JOIN nhanvien nv ON nv.id = yc.nhanVienId
       JOIN chucdanhphongban cdpb ON cdpb.id = nv.chucDanhPhongBanId
       JOIN phongban pb ON pb.id = cdpb.phongBanId
       LEFT JOIN nhanvien nd ON nd.id = yc.nguoiDuyetId
       LEFT JOIN banghichamcong cc ON cc.id = yc.banGhiChamCongId`;

async function layYeuCauTheoId(id, ketNoi = pool) {
  const [dong] = await ketNoi.execute(`SELECT ${COT_YEU_CAU} ${BANG_NOI_YEU_CAU} WHERE yc.id = ?`, [id]);
  return dong[0] ?? null;
}

async function khoaYeuCau(id, ketNoi) {
  const [dong] = await ketNoi.execute(
    'SELECT id, nhanVienId, ngayCanDieuChinh, gioVaoDeXuat, gioRaDeXuat, trangThai FROM yeucaudieuchinhchamcong WHERE id = ? FOR UPDATE',
    [id],
  );
  return dong[0] ?? null;
}

async function timYeuCauChoDuyetTheoNgay(nhanVienId, ngay, ketNoi) {
  const [dong] = await ketNoi.execute(
    `SELECT id FROM yeucaudieuchinhchamcong
      WHERE nhanVienId = ? AND ngayCanDieuChinh = ? AND trangThai = 'CHO_DUYET' LIMIT 1`,
    [nhanVienId, ngay],
  );
  return dong[0] ?? null;
}

async function demYeuCauChoDuyetTrongKhoang(tuNgay, denNgay, ketNoi) {
  const [[dong]] = await ketNoi.execute(
    `SELECT COUNT(*) AS soLuong FROM yeucaudieuchinhchamcong
      WHERE trangThai = 'CHO_DUYET' AND ngayCanDieuChinh BETWEEN ? AND ?`,
    [tuNgay, denNgay],
  );
  return Number(dong.soLuong);
}

async function themYeuCau(yc, ketNoi) {
  const [ketQua] = await ketNoi.execute(
    `INSERT INTO yeucaudieuchinhchamcong (banGhiChamCongId, nhanVienId, ngayCanDieuChinh, gioVaoDeXuat, gioRaDeXuat, lyDoGiaiTrinh)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [yc.banGhiChamCongId ?? null, yc.nhanVienId, yc.ngayCanDieuChinh, yc.gioVaoDeXuat ?? null, yc.gioRaDeXuat ?? null, yc.lyDoGiaiTrinh],
  );
  return ketQua.insertId;
}

async function capNhatKetQuaDuyet(id, { trangThai, nguoiDuyetId, lyDoTuChoi, banGhiChamCongId }, ketNoi) {
  await ketNoi.execute(
    `UPDATE yeucaudieuchinhchamcong
        SET trangThai = ?, nguoiDuyetId = ?, lyDoTuChoi = ?, thoiGianDuyet = NOW(),
            banGhiChamCongId = COALESCE(?, banGhiChamCongId)
      WHERE id = ?`,
    [trangThai, nguoiDuyetId, lyDoTuChoi ?? null, banGhiChamCongId ?? null, id],
  );
}

// boLoc.nhanVienId: chỉ yêu cầu của một người (Của tôi); boQuaNhanVienId: loại yêu cầu của một người
// (chuông đếm việc được duyệt, không tính của chính mình); phamViPhongBanIds: null = toàn công ty
function dieuKienYeuCau({ nhanVienId, boQuaNhanVienId, phamViPhongBanIds, phongBanId, tuKhoa, trangThai, tuNgay, denNgay }) {
  const dieuKien = [];
  const thamSo = [];
  if (nhanVienId) {
    dieuKien.push('yc.nhanVienId = ?');
    thamSo.push(nhanVienId);
  }
  if (boQuaNhanVienId) {
    dieuKien.push('yc.nhanVienId <> ?');
    thamSo.push(boQuaNhanVienId);
  }
  themDieuKienPhamVi(dieuKien, thamSo, { phamViPhongBanIds, phongBanId, tuKhoa });
  if (trangThai) {
    dieuKien.push('yc.trangThai = ?');
    thamSo.push(trangThai);
  }
  if (tuNgay && denNgay) {
    dieuKien.push('yc.ngayCanDieuChinh BETWEEN ? AND ?');
    thamSo.push(tuNgay, denNgay);
  }
  return { where: dieuKien.length ? `WHERE ${dieuKien.join(' AND ')}` : '', thamSo };
}

// Chỉ COUNT (chuông / trang Tổng quan), cùng điều kiện với layDanhSachYeuCau
async function demYeuCau(boLoc) {
  if (boLoc.phamViPhongBanIds && boLoc.phamViPhongBanIds.length === 0) return 0;
  const { where, thamSo } = dieuKienYeuCau(boLoc);
  const [[dem]] = await pool.query(`SELECT COUNT(*) AS tongSo ${BANG_NOI_YEU_CAU} ${where}`, thamSo);
  return Number(dem.tongSo);
}

async function layDanhSachYeuCau({ viTri, soLuong, ...boLoc }) {
  if (boLoc.phamViPhongBanIds && boLoc.phamViPhongBanIds.length === 0) return { items: [], tongSo: 0 };
  const { where, thamSo } = dieuKienYeuCau(boLoc);
  const [[dem]] = await pool.query(`SELECT COUNT(*) AS tongSo ${BANG_NOI_YEU_CAU} ${where}`, thamSo);
  const [items] = await pool.query(
    `SELECT ${COT_YEU_CAU} ${BANG_NOI_YEU_CAU} ${where}
      ORDER BY (yc.trangThai = 'CHO_DUYET') DESC, yc.ngayTao DESC, yc.id DESC
      LIMIT ? OFFSET ?`,
    [...thamSo, soLuong, viTri],
  );
  return { items, tongSo: Number(dem.tongSo) };
}

async function demYeuCauChoDuyetCuaNhanVien(nhanVienId, ketNoi = pool) {
  const [[d]] = await ketNoi.execute(
    "SELECT COUNT(*) AS so FROM yeucaudieuchinhchamcong WHERE nhanVienId = ? AND trangThai = 'CHO_DUYET'",
    [nhanVienId],
  );
  return Number(d.so);
}

module.exports = {
  layBanGhiTheoNgay,
  layBanGhiTheoId,
  themBanGhi,
  capNhatBanGhi,
  layBanGhiTrongKhoang,
  layBangCongThang,
  layThongTinChot,
  layDanhSachThangDaChot,
  khoaTatCaNhanVien,
  layYeuCauTheoId,
  khoaYeuCau,
  demNgayThieuCheckOutTrongKhoang,
  demNgayChoDuyetOtTrongKhoang,
  tongGioOtDaDuyet,
  demOtChoDuyet,
  layDonNghiDaDuyetTheoNgay,
  coBanGhiChamCongTrongKhoang,
  coBangLuongThang,
  layNgayVaoLamSomNhat,
  timYeuCauChoDuyetTheoNgay,
  demYeuCauChoDuyetTrongKhoang,
  themYeuCau,
  capNhatKetQuaDuyet,
  layDanhSachYeuCau,
  demYeuCau,
  demYeuCauChoDuyetCuaNhanVien,
};

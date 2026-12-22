const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const LoiUngDung = require('../utils/LoiUngDung');
const ghiNhatKy = require('../utils/ghiNhatKy');
const nguoiDungRepository = require('../repositories/nguoiDungRepository');
const {
  layMocMatKhau,
  demDangNhapThatBaiGanDay,
  themNhatKy,
  ghiDangXuatPhien,
  daDangXuatPhien,
  layIdNhatKyLonNhat,
} = require('../repositories/nhatKyRepository');
const { chayTransaction } = require('../config/ketNoiCsdl');

const SO_VONG_BAM = 10;
const SO_LAN_DANG_NHAP_SAI_KHOA_TAM = 10;
const PHUT_KHOA_TAM_DANG_NHAP = 15;
const HAN_MAT_KHAU_TAM_GIAY = 24 * 60 * 60;
const HAN_MAT_KHAU_TAO_MOI_GIAY = 72 * 60 * 60; // M3: mật khẩu tạm khi HR tạo nhân viên mới có hạn 72h kể từ MAX(thoiGianTao, ngayVaoLam)
const THUAT_TOAN_JWT = 'HS256';
const DINH_DANG_MA_PHIEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Hash giả: vẫn chạy bcrypt.compare khi không có tài khoản để thời gian phản hồi không lộ tên đăng nhập
const HASH_GIA = '$2b$10$S2YqVioREd9xLdhLS6LWzeuQmLUNR2cwgZa0wDBc1WwE/C88T8Fbi';

const BI_MAT_MAU = 'thay-bang-chuoi-ngau-nhien-dai'; // giá trị trong .env.example
const DO_DAI_BI_MAT_TOI_THIEU = 32;

// Chặn chạy với bí mật mẫu/quá ngắn: ai biết bí mật sẽ tự ký được token của bất kỳ tài khoản nào
function layBiMatJwt() {
  const biMat = process.env.JWT_BI_MAT;
  if (!biMat) throw new Error('Thiếu biến môi trường JWT_BI_MAT');
  if (biMat === BI_MAT_MAU || biMat.length < DO_DAI_BI_MAT_TOI_THIEU) {
    throw new Error(`JWT_BI_MAT phải là chuỗi ngẫu nhiên riêng, tối thiểu ${DO_DAI_BI_MAT_TOI_THIEU} ký tự (không dùng giá trị mẫu)`);
  }
  return biMat;
}

async function kyToken(thongTin) {
  // mocNhatKy: id nhật ký lớn nhất lúc cấp token. DANG_XUAT của token luôn có id lớn hơn -> kiểm tra thu hồi
  // chỉ quét khoảng khóa chính sau mốc, không quét toàn bộ lịch sử nhật ký của người dùng mỗi request.
  const mocNhatKy = await layIdNhatKyLonNhat();
  return jwt.sign(
    // Chỉ mang danh tính; vai trò, nhanVienId, trạng thái do kiemTraPhien đọc lại từ CSDL
    { nguoiDungId: thongTin.nguoiDungId, mocNhatKy },
    layBiMatJwt(),
    // jwtid: mã phiên ngẫu nhiên của riêng token này, dùng để thu hồi đúng token khi đăng xuất
    { algorithm: THUAT_TOAN_JWT, expiresIn: process.env.JWT_HET_HAN || '8h', jwtid: crypto.randomUUID() },
  );
}

function thongBaoHetHanMatKhauTam(laTaoMoiTaiKhoan) {
  return laTaoMoiTaiKhoan
    ? 'Mật khẩu tạm đã hết hạn (quá 72 giờ kể từ ngày vào làm hoặc quá 7 ngày kể từ lúc cấp), vui lòng liên hệ HR hoặc Admin để cấp lại'
    : 'Mật khẩu tạm đã hết hạn (quá 24 giờ), vui lòng liên hệ HR hoặc Admin để cấp lại';
}

// Schema không có cột cờ mật khẩu tạm: suy ra từ nhatkyhethong (docs/phan-quyen.md quy tắc 9).
// RESET_MAT_KHAU_TAM mới hơn DOI_MAT_KHAU -> bắt buộc đổi; quá 24 giờ (hoặc 72 giờ kể từ MAX(tạo, ngayVaoLam) với tạo mới) -> hết hạn.
async function kiemTraMatKhauTam(nguoiDungId) {
  const moc = await layMocMatKhau(nguoiDungId);
  const batBuocDoi = moc.idReset !== null && (moc.idDoi === null || moc.idReset > moc.idDoi);
  const hanGiay = moc.laTaoMoiTaiKhoan ? HAN_MAT_KHAU_TAO_MOI_GIAY : HAN_MAT_KHAU_TAM_GIAY;
  const giayTroiQua = moc.laTaoMoiTaiKhoan ? moc.giayTuMocTaoMoi : moc.giayTuReset;
  const hetHan = batBuocDoi && giayTroiQua > hanGiay;
  return {
    batBuocDoi,
    hetHan,
    laTaoMoiTaiKhoan: moc.laTaoMoiTaiKhoan,
    idThayDoiGanNhat: moc.idThayDoiGanNhat ?? null,
  };
}

// Gọi ở mọi request có token: token chỉ mang danh tính, còn trạng thái tài khoản, vai trò
// và cờ mật khẩu tạm luôn đọc lại từ CSDL để khóa/reset/gán quyền có hiệu lực ngay.
async function kiemTraPhien(token) {
  let noiDung;
  try {
    noiDung = jwt.verify(token, layBiMatJwt(), { algorithms: [THUAT_TOAN_JWT] });
  } catch (loi) {
    if (loi.name === 'TokenExpiredError') {
      throw new LoiUngDung(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
    }
    if (loi.name === 'JsonWebTokenError' || loi.name === 'NotBeforeError') {
      throw new LoiUngDung(401, 'Token không hợp lệ');
    }
    throw loi;
  }

  const { nguoiDungId, jti: maPhien, mocNhatKy } = noiDung;
  if (!Number.isInteger(nguoiDungId) || nguoiDungId <= 0) {
    throw new LoiUngDung(401, 'Token không hợp lệ');
  }
  // Token không có mã phiên (ký ngoài hệ thống hoặc trước khi có cơ chế thu hồi) không thể đăng xuất được -> từ chối
  if (typeof maPhien !== 'string' || !DINH_DANG_MA_PHIEN.test(maPhien) || !Number.isInteger(mocNhatKy) || mocNhatKy < 0) {
    throw new LoiUngDung(401, 'Token không hợp lệ');
  }
  const [thongTin, vaiTro, matKhauTam, daDangXuat] = await Promise.all([
    nguoiDungRepository.layThongTin(nguoiDungId),
    nguoiDungRepository.layDanhSachVaiTro(nguoiDungId),
    kiemTraMatKhauTam(nguoiDungId),
    daDangXuatPhien(nguoiDungId, maPhien, mocNhatKy),
  ]);
  if (thongTin?.trangThai !== 'DANG_HOAT_DONG') {
    throw new LoiUngDung(401, 'Tài khoản đã bị khóa hoặc không còn tồn tại');
  }
  // Schema không có bảng phiên: phiên đã đăng xuất suy ra từ bản ghi DANG_XUAT mang mã phiên trong nhatkyhethong
  if (daDangXuat) {
    throw new LoiUngDung(401, 'Phiên đăng nhập đã đăng xuất, vui lòng đăng nhập lại');
  }
  // Token phát hành trước lần đổi/reset mật khẩu hoặc khóa tài khoản gần nhất -> thu hồi ngay lập tức theo mocNhatKy
  // (so sánh khóa chính đơn điệu trong cùng MariaDB, không phụ thuộc đồng hồ giữa Node.js và DB)
  if (matKhauTam.idThayDoiGanNhat !== null && mocNhatKy < matKhauTam.idThayDoiGanNhat) {
    throw new LoiUngDung(401, 'Mật khẩu đã thay đổi, vui lòng đăng nhập lại');
  }
  if (matKhauTam.hetHan) {
    throw new LoiUngDung(401, thongBaoHetHanMatKhauTam(matKhauTam.laTaoMoiTaiKhoan));
  }

  // nhanVienId đọc lại từ CSDL: hồ sơ có thể được liên kết sau khi token đã cấp
  return { nguoiDungId, nhanVienId: thongTin.nhanVienId, vaiTro, batBuocDoiMatKhau: matKhauTam.batBuocDoi, maPhien };
}

async function dangNhap(tenDangNhap, matKhau, diaChiIP) {
  const taiKhoan = await nguoiDungRepository.timDeDangNhap(tenDangNhap);
  // C2.2 & Lỗi 3 (rà soát đợt 2): Khóa tạm theo tài khoản đang hoạt động (không ghi DANG_NHAP_TAM_KHOA cho tài khoản đã KHOA)
  const batKhoaTam = process.env.NODE_ENV !== 'test' || process.env.BAT_KHOA_TAM_DANG_NHAP === '1';
  if (taiKhoan && taiKhoan.trangThai === 'DANG_HOAT_DONG' && batKhoaTam) {
    const { soLanSai, daGhiTamKhoa } = await demDangNhapThatBaiGanDay(taiKhoan.id, PHUT_KHOA_TAM_DANG_NHAP);
    if (soLanSai >= SO_LAN_DANG_NHAP_SAI_KHOA_TAM) {
      // Vẫn chạy bcrypt.compare(HASH_GIA) để đồng nhất thời gian phản hồi và hãm tốc độ flood; chỉ ghi 1 dòng log/đợt
      await bcrypt.compare(matKhau, HASH_GIA);
      if (!daGhiTamKhoa) {
        await ghiNhatKy(taiKhoan.id, 'DANG_NHAP_TAM_KHOA', diaChiIP, `Sai ${soLanSai} lần trong ${PHUT_KHOA_TAM_DANG_NHAP} phút`);
      }
      // Dùng đúng câu của bộ giới hạn theo IP (xacThucRoutes.js): không lộ tên đăng nhập có tồn tại hay không (XT-C-07)
      throw new LoiUngDung(429, `Bạn thử sai quá nhiều lần, vui lòng thử lại sau ${PHUT_KHOA_TAM_DANG_NHAP} phút`);
    }
  }
  const dungMatKhau = await bcrypt.compare(matKhau, taiKhoan?.matKhauMaHoa ?? HASH_GIA);
  if (!taiKhoan || !dungMatKhau) {
    await ghiNhatKy(
      taiKhoan?.id ?? null,
      'DANG_NHAP_THAT_BAI',
      diaChiIP,
      // Chỉ ghi tên khi tài khoản tồn tại: chuỗi lạ có thể là mật khẩu gõ nhầm ô
      taiKhoan ? `tenDangNhap=${tenDangNhap}` : 'tenDangNhap không tồn tại',
    );
    throw new LoiUngDung(401, 'Tên đăng nhập hoặc mật khẩu không đúng');
  }
  if (taiKhoan.trangThai !== 'DANG_HOAT_DONG') {
    await ghiNhatKy(taiKhoan.id, 'DANG_NHAP_BI_KHOA', diaChiIP);
    throw new LoiUngDung(403, 'Tài khoản đã bị khóa, vui lòng liên hệ quản trị viên');
  }

  const { batBuocDoi, hetHan, laTaoMoiTaiKhoan } = await kiemTraMatKhauTam(taiKhoan.id);
  if (hetHan) {
    await ghiNhatKy(taiKhoan.id, 'DANG_NHAP_MAT_KHAU_TAM_HET_HAN', diaChiIP);
    throw new LoiUngDung(401, thongBaoHetHanMatKhauTam(laTaoMoiTaiKhoan));
  }

  const [thongTin, vaiTro] = await Promise.all([
    nguoiDungRepository.layThongTin(taiKhoan.id),
    nguoiDungRepository.layDanhSachVaiTro(taiKhoan.id),
  ]);
  if (vaiTro.length === 0) {
    await ghiNhatKy(taiKhoan.id, 'DANG_NHAP_KHONG_VAI_TRO', diaChiIP);
    throw new LoiUngDung(403, 'Tài khoản chưa được gán vai trò');
  }

  await nguoiDungRepository.capNhatLanDangNhapCuoi(taiKhoan.id);
  await ghiNhatKy(taiKhoan.id, 'DANG_NHAP', diaChiIP);

  return {
    token: await kyToken(thongTin),
    nguoiDung: { ...thongTin, vaiTro, batBuocDoiMatKhau: batBuocDoi },
  };
}

async function layThongTinCaNhan(nguoiDungId) {
  const [thongTin, vaiTro, { batBuocDoi }] = await Promise.all([
    nguoiDungRepository.layThongTin(nguoiDungId),
    nguoiDungRepository.layDanhSachVaiTro(nguoiDungId),
    kiemTraMatKhauTam(nguoiDungId),
  ]);
  if (!thongTin) throw new LoiUngDung(404, 'Không tìm thấy tài khoản');
  return { ...thongTin, vaiTro, batBuocDoiMatKhau: batBuocDoi };
}

async function doiMatKhau(nguoiDungId, matKhauCu, matKhauMoi, diaChiIP) {
  const matKhauMaHoa = await nguoiDungRepository.layMatKhauMaHoa(nguoiDungId);
  if (!matKhauMaHoa) throw new LoiUngDung(404, 'Không tìm thấy tài khoản');
  const kqMkTam = await kiemTraMatKhauTam(nguoiDungId);
  if (kqMkTam.hetHan) {
    throw new LoiUngDung(401, thongBaoHetHanMatKhauTam(kqMkTam.laTaoMoiTaiKhoan));
  }
  if (!(await bcrypt.compare(matKhauCu, matKhauMaHoa))) {
    throw new LoiUngDung(400, 'Mật khẩu hiện tại không đúng');
  }
  if (matKhauCu === matKhauMoi) {
    throw new LoiUngDung(400, 'Mật khẩu mới phải khác mật khẩu hiện tại');
  }

  const matKhauMoiMaHoa = await bcrypt.hash(matKhauMoi, SO_VONG_BAM);
  // Transaction: bản ghi DOI_MAT_KHAU quyết định cờ mật khẩu tạm nên phải ghi cùng lúc với mật khẩu
  await chayTransaction(async (ketNoi) => {
    // bcrypt chạy ngoài transaction (chậm); trong transaction đọc lại có khóa: kiểm tra cả trạng thái tài khoản
    // (tránh đổi mật khẩu sau khi Admin vừa khóa) lẫn mật khẩu cũ chưa bị thay ở phiên khác
    const trangThai = await nguoiDungRepository.khoaVaLayTrangThai(nguoiDungId, ketNoi);
    if (trangThai !== 'DANG_HOAT_DONG') {
      throw new LoiUngDung(401, 'Tài khoản đã bị khóa hoặc không còn tồn tại');
    }
    if ((await nguoiDungRepository.layMatKhauMaHoa(nguoiDungId, ketNoi)) !== matKhauMaHoa) {
      throw new LoiUngDung(409, 'Mật khẩu vừa được thay đổi ở phiên khác, vui lòng đăng nhập lại');
    }
    await nguoiDungRepository.capNhatMatKhau(nguoiDungId, matKhauMoiMaHoa, ketNoi);
    await themNhatKy(nguoiDungId, 'DOI_MAT_KHAU', diaChiIP ?? null, null, ketNoi);
  });

  // Token cũ bị thu hồi theo mốc DOI_MAT_KHAU, cấp token mới cho phiên hiện tại
  const nguoiDung = await layThongTinCaNhan(nguoiDungId);
  return { token: await kyToken(nguoiDung), nguoiDung };
}

// Không dùng ghiNhatKy (nuốt lỗi): ghi DANG_XUAT thất bại nghĩa là token chưa bị thu hồi, phải báo lỗi
async function dangXuat(nguoiDungId, maPhien, diaChiIP) {
  await ghiDangXuatPhien(nguoiDungId, maPhien, diaChiIP ?? null);
}

module.exports = {
  layBiMatJwt,
  dangNhap,
  kiemTraPhien,
  layThongTinCaNhan,
  doiMatKhau,
  dangXuat,
  kiemTraMatKhauTam,
};

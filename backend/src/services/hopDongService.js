const LoiUngDung = require('../utils/LoiUngDung');
const { MA_LOI } = require('../utils/maLoi');
const { chayTransaction } = require('../config/ketNoiCsdl');
const hopDongRepository = require('../repositories/hopDongRepository');
const nhanVienRepository = require('../repositories/nhanVienRepository');
const nhatKyRepository = require('../repositories/nhatKyRepository');
const luongService = require('./luongService');
const { LOAI_HOP_DONG } = require('../utils/trangThai');
const { ngayHomNayCong, congThang, ngayDauThangSau } = require('../utils/ngayThang');
const { layNgayLamViec } = require('../utils/tinhNgayNghi');
const { THAM_SO_HOP_DONG } = require('../config/thamSoNghiepVu');
const {
  HANH_DONG_HOP_DONG,
  HANH_DONG_DOI_TRANG_THAI_LAM_VIEC,
  chiTietHopDong,
  chiTietDoiTrangThaiLamViec,
  mauTimDoiTrangThai,
  tienToDoiTrangThai,
} = require('../utils/mauNhatKy');

// Bộ luật Lao động 2019: thử việc tối đa 180 ngày (Điều 25), hợp đồng xác định thời hạn tối đa 36 tháng (Điều 20)
const SO_NGAY_THU_VIEC_TOI_DA = 180;
const SO_THANG_XAC_DINH_TOI_DA = 36;
const SO_NGAY_BAT_DAU_TRUOC_TOI_DA = 180; // ngày bắt đầu không quá nửa năm sau hôm nay

function congNgay(ngay, soNgay) {
  const d = new Date(`${ngay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + soNgay);
  return d.toISOString().slice(0, 10);
}

// Ngày cuối của thời hạn soThang tháng tính từ ngayBatDau: 01/06/2024 + 36 tháng -> 31/05/2027.
// Tháng đích không có ngày tương ứng (bắt đầu 29/02) thì hết hạn vào ngày cuối tháng đó (Bộ luật Dân sự 2015 Điều 148)
function ngayCuoiThoiHan(ngayBatDau, soThang) {
  const ngayTuongUng = congThang(ngayBatDau, soThang);
  return ngayTuongUng.slice(8) === ngayBatDau.slice(8) ? congNgay(ngayTuongUng, -1) : ngayTuongUng;
}

const dinhDangNgay = (ngay) => ngay.split('-').reverse().join('/');
const dinhDangTien = (soTien) => `${Number(soTien).toLocaleString('vi-VN')}đ`;

function xemToanCongTy(vaiTro) {
  return vaiTro.includes('HR') || vaiTro.includes('giamDoc');
}

// HR không lập/sửa hợp đồng của chính mình (docs/phan-quyen.md quy tắc 1);
// lichsuhopdong.nguoiThucHienId bắt buộc nên người thực hiện phải có hồ sơ nhân viên
function kiemTraNguoiThucHien(nguoiDung, nhanVienId) {
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Tài khoản chưa có hồ sơ nhân viên nên không thể thao tác hợp đồng');
  if (nguoiDung.nhanVienId === nhanVienId) {
    throw new LoiUngDung(403, 'Bạn không được tự thao tác hợp đồng của chính mình, hãy nhờ HR khác thực hiện');
  }
}

// Kiểm tra thời hạn theo loại hợp đồng; trả ngayKetThuc đã chuẩn hóa (null với hợp đồng không xác định thời hạn)
function kiemTraThoiHan(loaiHopDong, ngayBatDau, ngayKetThuc) {
  if (loaiHopDong === 'KHONG_XAC_DINH_THOI_HAN') {
    if (ngayKetThuc) throw new LoiUngDung(400, 'Hợp đồng không xác định thời hạn không có ngày kết thúc');
    return null;
  }
  if (!ngayKetThuc) throw new LoiUngDung(400, 'Ngày kết thúc không được để trống với loại hợp đồng này');
  if (ngayKetThuc <= ngayBatDau) throw new LoiUngDung(400, 'Ngày kết thúc phải sau ngày bắt đầu');
  if (loaiHopDong === 'THU_VIEC' && ngayKetThuc > congNgay(ngayBatDau, SO_NGAY_THU_VIEC_TOI_DA - 1)) {
    throw new LoiUngDung(400, `Thời gian thử việc tối đa ${SO_NGAY_THU_VIEC_TOI_DA} ngày`);
  }
  if (loaiHopDong === 'XAC_DINH_THOI_HAN' && ngayKetThuc > ngayCuoiThoiHan(ngayBatDau, SO_THANG_XAC_DINH_TOI_DA)) {
    throw new LoiUngDung(
      400,
      `Hợp đồng xác định thời hạn tối đa ${SO_THANG_XAC_DINH_TOI_DA} tháng, quá hạn này phải ký hợp đồng không xác định thời hạn`,
    );
  }
  return ngayKetThuc;
}

async function chanChongLan(nhanVienId, ngayBatDau, ngayKetThuc, boQuaId, ketNoi) {
  const trung = await hopDongRepository.timHopDongChongLan(nhanVienId, ngayBatDau, ngayKetThuc, boQuaId, ketNoi);
  if (trung) {
    throw new LoiUngDung(409, `Thời gian trùng với hợp đồng ${trung.maHopDong} đang hiệu lực, cần chấm dứt hoặc chọn thời gian khác`);
  }
}

// ===================== Đối chiếu Bộ luật Lao động 2019 =====================

// Các hợp đồng của đợt làm việc hiện tại (sau lần nghỉ việc gần nhất), cũ trước mới sau; tái tuyển thì đếm lại từ đầu
async function layChuoiDotNay(nhanVien, ketNoi) {
  const tatCa = await hopDongRepository.layChuoiHopDong(nhanVien.id, ketNoi);
  const nghiViecLuc = await nhatKyRepository.layThoiDiemNghiViecGanNhat(nhanVien.maNhanVien, ketNoi);
  // So cả lúc tạo: nghỉ việc và tái tuyển cùng ngày thì hợp đồng mới có thể bắt đầu đúng ngày nghỉ việc
  const thuocDotNay = (hd) => hd.ngayBatDau > nghiViecLuc.slice(0, 10) || hd.ngayTao > nghiViecLuc;
  return { tatCa, dotNay: nghiViecLuc ? tatCa.filter(thuocDotNay) : tatCa };
}

// Số lần đã ký xác định thời hạn (gia hạn tính là một lần ký thêm)
const demLanKyXacDinh = (dsHopDong) =>
  dsHopDong.filter((hd) => hd.loaiHopDong === 'XAC_DINH_THOI_HAN').reduce((tong, hd) => tong + 1 + hd.soLanGiaHan, 0);

function chanVuotLanKyXacDinh(dsHopDong) {
  if (demLanKyXacDinh(dsHopDong) >= THAM_SO_HOP_DONG.soLanKyXacDinhToiDa) {
    throw new LoiUngDung(
      409,
      `Nhân viên đã ký hợp đồng xác định thời hạn ${THAM_SO_HOP_DONG.soLanKyXacDinhToiDa} lần (tính cả gia hạn), lần tiếp theo phải là hợp đồng không xác định thời hạn (Bộ luật Lao động 2019, Điều 20)`,
    );
  }
}

// Điều 90, 91: so với mức áp dụng tại ngày hợp đồng còn chạy (hợp đồng tương lai lấy ngày bắt đầu, đã hết hạn lấy ngày kết thúc).
// Thử việc so với 85% mức tối thiểu (Điều 26). Chỉ cảnh báo, không chặn.
function canhBaoLuongToiThieu({ loaiHopDong, luongCoBan, ngayBatDau, ngayKetThuc }) {
  const homNay = ngayHomNayCong(0);
  let ngayXet = homNay;
  if (ngayBatDau > homNay) ngayXet = ngayBatDau;
  else if (ngayKetThuc && ngayKetThuc < homNay) ngayXet = ngayKetThuc;
  const muc = THAM_SO_HOP_DONG.luongToiThieuThang.find(([hieuLuc]) => hieuLuc <= ngayXet)?.[1];
  if (!muc) return null;
  const laThuViec = loaiHopDong === 'THU_VIEC';
  const mucSoSanh = laThuViec ? Math.round(muc * THAM_SO_HOP_DONG.tyLeLuongThuViecToiThieu) : muc;
  if (Number(luongCoBan) >= mucSoSanh) return null;
  return `Lương cơ bản thấp hơn ${laThuViec ? '85% ' : ''}lương tối thiểu Vùng ${THAM_SO_HOP_DONG.vungLuongToiThieu} (${dinhDangTien(mucSoSanh)}/tháng)`;
}

// Cảnh báo theo luật khi lập hợp đồng mới (tatCa, dotNay: các hợp đồng có trước)
function canhBaoKhiLap(nhanVien, hopDong, { tatCa, dotNay }, daChuyenChinhThuc) {
  const cau = [canhBaoLuongToiThieu(hopDong)];
  if (hopDong.loaiHopDong === 'THU_VIEC') {
    const thuViecCu = tatCa.filter((hd) => hd.loaiHopDong === 'THU_VIEC').map((hd) => hd.maHopDong);
    if (thuViecCu.length) {
      cau.push(
        `Nhân viên đã thử việc theo ${thuViecCu.join(', ')}; mỗi công việc chỉ được thử việc một lần (Điều 25), chỉ ký tiếp nếu đây là công việc khác`,
      );
    }
    return cau;
  }
  // Điều 26: chỉ đối chiếu khi hợp đồng liền trước là thử việc (lên chính thức lần đầu)
  const lienTruoc = dotNay.filter((hd) => hd.ngayBatDau < hopDong.ngayBatDau).at(-1);
  const luongToiThieuThuViec = hopDong.luongCoBan * THAM_SO_HOP_DONG.tyLeLuongThuViecToiThieu;
  if (lienTruoc?.loaiHopDong === 'THU_VIEC' && Number(lienTruoc.luongCoBan) < luongToiThieuThuViec) {
    cau.push(`Lương thử việc theo ${lienTruoc.maHopDong} thấp hơn 85% lương chính thức (Điều 26), cần xem lại phần lương thử việc`);
  }
  if (nhanVien.trangThaiLamViec === 'THU_VIEC' && !daChuyenChinhThuc && hopDong.ngayBatDau > ngayHomNayCong(0)) {
    cau.push(`Nhân viên vẫn ở trạng thái Thử việc, nhớ chuyển sang Chính thức từ ngày ${dinhDangNgay(hopDong.ngayBatDau)}`);
  }
  return cau;
}

// Điều 35, 36: thời hạn báo trước khi đơn phương chấm dứt, tính từ hôm nay. Không áp dụng cho thử việc (Điều 27),
// hợp đồng chưa bắt đầu và chấm dứt đúng ngày hết hạn. Hai bên thỏa thuận thì không cần báo trước nên chỉ nhắc.
function canhBaoBaoTruoc({ loaiHopDong, ngayBatDau }, ngayKetThucThoaThuan, ngayChamDut) {
  const homNay = ngayHomNayCong(0);
  if (loaiHopDong === 'THU_VIEC' || ngayBatDau > homNay || ngayChamDut === ngayKetThucThoaThuan) return null;
  const { khongXacDinh, tu12Thang, duoi12ThangNgayLamViec } = THAM_SO_HOP_DONG.baoTruoc;
  let hanBaoTruoc;
  let duHan;
  if (ngayKetThucThoaThuan && ngayKetThucThoaThuan < ngayCuoiThoiHan(ngayBatDau, 12)) {
    hanBaoTruoc = `${duoi12ThangNgayLamViec} ngày làm việc`;
    duHan = ngayChamDut > homNay && layNgayLamViec(congNgay(homNay, 1), ngayChamDut).length >= duoi12ThangNgayLamViec;
  } else {
    const soNgay = ngayKetThucThoaThuan ? tu12Thang : khongXacDinh;
    hanBaoTruoc = `${soNgay} ngày`;
    duHan = ngayChamDut >= congNgay(homNay, soNgay);
  }
  return duHan
    ? null
    : `Ngày chấm dứt chưa đủ thời hạn báo trước ${hanBaoTruoc} nếu là đơn phương chấm dứt (Điều 35, 36); bỏ qua nếu hai bên đã thỏa thuận`;
}

const ghepCanhBao = (cacCau) => cacCau.filter(Boolean).join('. ') || null;

async function layHopDongHoacLoi(id, ketNoi) {
  const hopDong = await hopDongRepository.layTheoId(id, ketNoi);
  if (!hopDong) throw new LoiUngDung(404, 'Không tìm thấy hợp đồng');
  return hopDong;
}

// Khóa nhân viên rồi mới khóa hợp đồng (cùng thứ tự với taoHopDong): mọi thay đổi hợp đồng của một người
// chạy tuần tự, nên kiểm tra chồng thời gian không bị lọt khi gia hạn và tạo mới cùng lúc
// nhanVienId đọc trước transaction (hợp đồng không đổi chủ): đọc thường bên trong trước khi khóa sẽ chốt ảnh chụp cũ,
// khiến gia hạn ghi đè lên hợp đồng vừa bị chấm dứt
const docTruocHopDong = (id) => (ketNoi) => hopDongRepository.layNhanVienCuaHopDong(id, ketNoi);

async function khoaVaLayHopDong(nguoiDung, id, nhanVienId, ketNoi) {
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(403, 'Tài khoản chưa có hồ sơ nhân viên nên không thể thao tác hợp đồng');
  if (!nhanVienId) throw new LoiUngDung(404, 'Không tìm thấy hợp đồng');
  await nhanVienRepository.khoaNhanVien(nhanVienId, ketNoi);
  if (!(await hopDongRepository.khoaHopDong(id, ketNoi))) throw new LoiUngDung(404, 'Không tìm thấy hợp đồng');
  const hopDong = await layHopDongHoacLoi(id, ketNoi);
  kiemTraNguoiThucHien(nguoiDung, hopDong.nhanVienId);
  return hopDong;
}

// Ghi lichsuhopdong + nhatkyhethong trong cùng transaction với thay đổi hợp đồng
async function ghiDauVet(nguoiDung, { hopDongCu, hopDongMoi, hanhDongLichSu, hanhDongNhatKy, lyDo, chiTiet }, diaChiIP, ketNoi) {
  await hopDongRepository.themLichSu(
    {
      hopDongLaoDongId: hopDongMoi.id,
      hanhDong: hanhDongLichSu,
      // Lịch sử ghi trạng thái thực lưu trong bảng (HIEU_LUC/DA_CHAM_DUT), không ghi HET_HAN suy ra
      cu: hopDongCu && { ...hopDongCu, trangThai: hopDongCu.trangThaiLuu ?? hopDongCu.trangThai },
      moi: hopDongMoi,
      lyDo,
      nguoiThucHienId: nguoiDung.nhanVienId,
    },
    ketNoi,
  );
  await nhatKyRepository.themNhatKy(
    nguoiDung.nguoiDungId,
    hanhDongNhatKy,
    diaChiIP,
    chiTietHopDong(hopDongMoi.maHopDong, hopDongMoi.maNhanVien, `${chiTiet}${lyDo ? `. Lý do: ${lyDo}` : ''}`),
    ketNoi,
  );
}

// Khoảng ngày lương bị ảnh hưởng bởi một thay đổi hợp đồng (null = không ảnh hưởng). Khớp cách lập bảng chọn hợp đồng
// (luongRepository.layNhanVienTinhLuong: hợp đồng giao với tháng) và luongRepository.layThayDoiHopDongSauMoc:
// - tạo mới / điều chỉnh lương-phụ cấp: cả thời hạn hợp đồng (schema không có ngày hiệu lực phụ lục nên áp cả kỳ)
// - gia hạn: các tháng sau tháng chứa ngày kết thúc cũ, tới ngày kết thúc mới (tháng chứa ngày kết thúc cũ đã có hợp đồng)
// - chấm dứt: từ ngày chấm dứt tới ngày kết thúc cũ; sửa ngày chấm dứt ra xa hơn thì ngược lại, từ ngày cũ tới ngày mới
function khoangAnhHuong(hanhDong, cu, moi) {
  if (hanhDong === 'TAO_MOI') return { tuNgay: moi.ngayBatDau, denNgay: moi.ngayKetThuc };
  if (hanhDong === 'DIEU_CHINH') {
    const doiLuong = Number(cu.luongCoBan) !== Number(moi.luongCoBan) || Number(cu.mucPhuCap) !== Number(moi.mucPhuCap);
    return doiLuong ? { tuNgay: moi.ngayBatDau, denNgay: moi.ngayKetThuc } : null;
  }
  if (hanhDong === 'GIA_HAN') return { tuNgay: ngayDauThangSau(cu.ngayKetThuc), denNgay: moi.ngayKetThuc };
  // Lỗi 2 (rà soát đợt 2): chấm dứt giữa tháng có thể đổi phân bổ công 2 HĐ ngay trong tháng chứa ngày chấm dứt
  if (hanhDong === 'CHAM_DUT') {
    const luiRaXa = cu.ngayKetThuc && cu.ngayKetThuc < moi.ngayKetThuc;
    return luiRaXa ? { tuNgay: cu.ngayKetThuc, denNgay: moi.ngayKetThuc } : { tuNgay: moi.ngayKetThuc, denNgay: cu.ngayKetThuc };
  }
  return null;
}

async function timCanhBaoLuong(hanhDong, cu, moi, ketNoi) {
  const khoang = khoangAnhHuong(hanhDong, cu, moi);
  if (!khoang) return null;
  // H3: điều chỉnh lương giữa kỳ không cảnh báo các bảng lương DA_DUYET của những tháng quá khứ
  return luongService.canhBaoBangLuongAnhHuong(moi.nhanVienId, khoang.tuNgay, khoang.denNgay, ketNoi, {
    boQuaDaDuyetQuaKhu: hanhDong === 'DIEU_CHINH',
  });
}

// Chi tiết hợp đồng kèm cảnh báo bảng lương (chỉ thêm trường khi có cảnh báo)
async function layChiTietKemCanhBao(nguoiDung, id, canhBao) {
  const hopDong = await layChiTiet(nguoiDung, id);
  return canhBao ? { ...hopDong, canhBao } : hopDong;
}

// Hợp đồng đã chấm dứt với ngày chưa tới thì còn sửa được ngày (nhập nhầm); đã tới ngày hoặc đã nghỉ việc thì không
const duocSuaNgayChamDut = (hopDong) =>
  hopDong.trangThai === 'DA_CHAM_DUT' &&
  hopDong.trangThaiLamViec !== 'DA_NGHI_VIEC' &&
  hopDong.ngayKetThuc > ngayHomNayCong(0) &&
  // Đã hủy trước ngày bắt đầu: phải lập hợp đồng mới, nếu không sẽ lách được giới hạn số lần ký
  hopDong.ngayKetThuc !== hopDong.ngayBatDau;

async function layDanhSach(boLoc) {
  const { trang, kichThuoc } = boLoc;
  const { items, tongSo } = await hopDongRepository.layDanhSach({
    ...boLoc,
    viTri: (trang - 1) * kichThuoc,
    soLuong: kichThuoc,
  });
  return { items, phanTrang: { trang, kichThuoc, tongSo } };
}

async function layCuaToi(nguoiDung) {
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(404, 'Tài khoản chưa có hồ sơ nhân viên');
  return hopDongRepository.layTheoNhanVien(nguoiDung.nhanVienId);
}

// Hợp đồng là dữ liệu nhạy cảm: chỉ chính chủ, HR, giamDoc được xem (quy tắc 6; Admin, quanLy không xem của người khác)
async function layChiTiet(nguoiDung, id) {
  const hopDong = await layHopDongHoacLoi(id);
  if (hopDong.nhanVienId !== nguoiDung.nhanVienId && !xemToanCongTy(nguoiDung.vaiTro)) {
    // Ngoài phạm vi trả 404 (cùng quy ước nhanVien, lương, KPI) để không lộ id hợp đồng nào tồn tại
    throw new LoiUngDung(404, 'Không tìm thấy hợp đồng');
  }
  const [lichSu, { tatCa, dotNay }] = await Promise.all([
    hopDongRepository.layLichSu(id),
    layChuoiDotNay({ id: hopDong.nhanVienId, maNhanVien: hopDong.maNhanVien }),
  ]);
  const conLuotKyXacDinh = demLanKyXacDinh(dotNay) < THAM_SO_HOP_DONG.soLanKyXacDinhToiDa;
  return {
    ...hopDong,
    lichSu,
    // Cho giao diện ẩn thao tác chắc chắn bị từ chối
    conLuotKyXacDinh,
    duocGiaHan:
      hopDong.loaiHopDong === 'XAC_DINH_THOI_HAN' &&
      hopDong.trangThai === 'HIEU_LUC' &&
      conLuotKyXacDinh &&
      lichSu.filter((ls) => ls.hanhDong === 'GIA_HAN').length < THAM_SO_HOP_DONG.soLanGiaHanToiDa,
    duocSuaNgayChamDut: duocSuaNgayChamDut(hopDong),
    laHopDongMoiNhat: !tatCa.some((hd) => hd.ngayBatDau > hopDong.ngayBatDau),
  };
}

async function laySapHetHan(soNgay) {
  return hopDongRepository.laySapHetHan(soNgay);
}

// Năm chưa có mã HDyyyy-xxxx nào thì SELECT ... FOR UPDATE chỉ đặt gap lock, hai HR tạo cùng lúc
// (cho hai nhân viên khác nhau) có thể sinh trùng mã -> ER_DUP_ENTRY: chạy lại để lấy số kế tiếp
const SO_LAN_THU_TRUNG_MA = 3;
async function taoVoiThuLaiKhiTrungMa(congViec) {
  for (let lan = 1; ; lan += 1) {
    try {
      return await congViec();
    } catch (loi) {
      if (loi.code !== 'ER_DUP_ENTRY' || lan >= SO_LAN_THU_TRUNG_MA) throw loi;
    }
  }
}

async function taoHopDong(nguoiDung, body, diaChiIP) {
  const nhanVienId = Number(body.nhanVienId);
  kiemTraNguoiThucHien(nguoiDung, nhanVienId);
  const { loaiHopDong, ngayBatDau, chuyenChinhThuc } = body;
  if (chuyenChinhThuc !== undefined && chuyenChinhThuc !== null && typeof chuyenChinhThuc !== 'boolean') {
    throw new LoiUngDung(400, 'Chuyển chính thức phải là true hoặc false');
  }
  const ngayKetThuc = kiemTraThoiHan(loaiHopDong, ngayBatDau, body.ngayKetThuc || null);
  if (ngayBatDau > ngayHomNayCong(SO_NGAY_BAT_DAU_TRUOC_TOI_DA)) {
    throw new LoiUngDung(400, `Ngày bắt đầu không được sau hôm nay quá ${SO_NGAY_BAT_DAU_TRUOC_TOI_DA} ngày`);
  }

  const { id, canhBao } = await taoVoiThuLaiKhiTrungMa(() =>
    chayTransaction(async (ketNoi) => {
      if (!(await nhanVienRepository.khoaNhanVien(nhanVienId, ketNoi))) throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
      const nhanVien = await nhanVienRepository.layTheoId(nhanVienId, ketNoi);
      if (nhanVien.trangThaiLamViec === 'DA_NGHI_VIEC') {
        throw new LoiUngDung(409, 'Không thể lập hợp đồng cho nhân viên đã nghỉ việc');
      }
      // H2 & Lỗi 3 (rà soát đợt 2): nhân viên đã CHINH_THUC (kể cả đang TAM_NGHI từ CHINH_THUC hoặc đã có HĐ chính thức) không thể lập HĐ THU_VIEC
      if (loaiHopDong === 'THU_VIEC') {
        let daChinhThuc = nhanVien.trangThaiLamViec === 'CHINH_THUC';
        if (!daChinhThuc && nhanVien.trangThaiLamViec === 'TAM_NGHI') {
          const [coHdChinhThuc, nkGanNhat] = await Promise.all([
            hopDongRepository.daCoHopDongChinhThuc(nhanVienId, ketNoi),
            nhatKyRepository.layChiTietHanhDongGanNhat(HANH_DONG_DOI_TRANG_THAI_LAM_VIEC, mauTimDoiTrangThai(nhanVien.maNhanVien), ketNoi),
          ]);
          daChinhThuc =
            coHdChinhThuc || Boolean(nkGanNhat?.chiTiet?.startsWith(tienToDoiTrangThai(nhanVien.maNhanVien, 'CHINH_THUC', 'TAM_NGHI')));
        }
        if (daChinhThuc) {
          throw new LoiUngDung(409, 'Nhân viên đã là nhân viên chính thức, không thể lập hợp đồng thử việc');
        }
      }
      if (ngayBatDau < nhanVien.ngayVaoLam) throw new LoiUngDung(400, 'Ngày bắt đầu hợp đồng không được trước ngày vào làm');
      const canChuyenChinhThuc = nhanVien.trangThaiLamViec === 'THU_VIEC' && loaiHopDong !== 'THU_VIEC' && chuyenChinhThuc === true;
      // C3.2: kiểm tra trước khi lấy mã & INSERT để không giữ gap lock / hao AUTO_INCREMENT khi từ chối
      if (canChuyenChinhThuc && ngayBatDau > ngayHomNayCong(0)) {
        throw new LoiUngDung(
          400,
          'Chỉ có thể chuyển sang chính thức ngay khi hợp đồng đã bắt đầu hiệu lực (ngày bắt đầu không sau hôm nay)',
        );
      }
      if (canChuyenChinhThuc && ngayKetThuc && ngayKetThuc < ngayHomNayCong(0)) {
        throw new LoiUngDung(400, 'Hợp đồng đã hết hạn nên không thể dùng để chuyển nhân viên sang chính thức');
      }
      await chanChongLan(nhanVienId, ngayBatDau, ngayKetThuc, null, ketNoi);
      const chuoiHopDong = await layChuoiDotNay(nhanVien, ketNoi);
      if (loaiHopDong === 'XAC_DINH_THOI_HAN') chanVuotLanKyXacDinh(chuoiHopDong.dotNay);

      const nam = ngayBatDau.slice(0, 4);
      const soMa = (await hopDongRepository.laySoMaLonNhat(nam, ketNoi)) + 1;
      const hopDong = {
        maHopDong: `HD${nam}-${String(soMa).padStart(4, '0')}`,
        nhanVienId,
        loaiHopDong,
        ngayBatDau,
        ngayKetThuc,
        luongCoBan: Number(body.luongCoBan),
        mucPhuCap: Number(body.mucPhuCap ?? 0),
        duongDanFileHopDong: body.duongDanFileHopDong?.trim() || null,
      };
      const idMoi = await hopDongRepository.them(hopDong, ketNoi);
      // H2 & C3.2: nếu nhân viên đang THU_VIEC và ký hợp đồng chính thức có cờ chuyenChinhThuc -> chuyển sang CHINH_THUC
      if (canChuyenChinhThuc) {
        await nhanVienRepository.capNhat(nhanVienId, { trangThaiLamViec: 'CHINH_THUC' }, ketNoi);
        await nhatKyRepository.themNhatKy(
          nguoiDung.nguoiDungId,
          HANH_DONG_DOI_TRANG_THAI_LAM_VIEC,
          diaChiIP,
          chiTietDoiTrangThaiLamViec(nhanVien.maNhanVien, 'THU_VIEC', 'CHINH_THUC', ` (ký hợp đồng ${hopDong.maHopDong})`),
          ketNoi,
        );
      }
      await ghiDauVet(
        nguoiDung,
        {
          hopDongCu: null,
          hopDongMoi: { ...hopDong, id: idMoi, trangThai: 'HIEU_LUC', maNhanVien: nhanVien.maNhanVien },
          hanhDongLichSu: 'TAO_MOI',
          hanhDongNhatKy: HANH_DONG_HOP_DONG.TAO_MOI,
          lyDo: body.lyDo?.trim() || null,
          chiTiet: `${loaiHopDong} ${ngayBatDau} -> ${ngayKetThuc ?? 'không thời hạn'}`,
        },
        diaChiIP,
        ketNoi,
      );
      const canhBaoLuong = await timCanhBaoLuong('TAO_MOI', null, hopDong, ketNoi);
      return { id: idMoi, canhBao: ghepCanhBao([canhBaoLuong, ...canhBaoKhiLap(nhanVien, hopDong, chuoiHopDong, canChuyenChinhThuc)]) };
    }),
  );
  return layChiTietKemCanhBao(nguoiDung, id, canhBao);
}

// Gia hạn: chỉ hợp đồng xác định thời hạn (thử việc không được kéo dài, hết thử việc phải ký hợp đồng mới), tối đa 1 lần
// và tính là một lần ký thêm (người dùng quyết định 2026-12-22; Điều 22 không cho phụ lục sửa thời hạn, xem HD-E-04)
async function giaHanHopDong(nguoiDung, id, { ngayKetThucMoi, lyDo }, diaChiIP) {
  const canhBao = await chayTransaction(async (ketNoi, truoc) => {
    const hopDong = await khoaVaLayHopDong(nguoiDung, id, truoc, ketNoi);
    if (hopDong.trangThai === 'DA_CHAM_DUT') throw new LoiUngDung(409, 'Hợp đồng đã chấm dứt, không thể gia hạn');
    // Hết hạn rồi mới gia hạn sẽ hợp thức hóa ngược khoảng thời gian không có hợp đồng -> phải ký hợp đồng mới
    if (hopDong.trangThai === 'HET_HAN') throw new LoiUngDung(409, 'Hợp đồng đã hết hạn, cần lập hợp đồng mới thay vì gia hạn');
    if (hopDong.loaiHopDong !== 'XAC_DINH_THOI_HAN') {
      throw new LoiUngDung(409, 'Chỉ gia hạn được hợp đồng xác định thời hạn');
    }
    if (hopDong.trangThaiLamViec === 'DA_NGHI_VIEC') throw new LoiUngDung(409, 'Nhân viên đã nghỉ việc');
    if (ngayKetThucMoi <= hopDong.ngayKetThuc) throw new LoiUngDung(400, 'Ngày kết thúc mới phải sau ngày kết thúc hiện tại');
    kiemTraThoiHan(hopDong.loaiHopDong, hopDong.ngayBatDau, ngayKetThucMoi);
    await chanChongLan(hopDong.nhanVienId, hopDong.ngayBatDau, ngayKetThucMoi, id, ketNoi);
    const { tatCa, dotNay } = await layChuoiDotNay({ id: hopDong.nhanVienId, maNhanVien: hopDong.maNhanVien }, ketNoi);
    if ((tatCa.find((hd) => hd.id === hopDong.id)?.soLanGiaHan ?? 0) >= THAM_SO_HOP_DONG.soLanGiaHanToiDa) {
      throw new LoiUngDung(409, 'Hợp đồng đã gia hạn một lần, hết hạn phải ký hợp đồng không xác định thời hạn');
    }
    chanVuotLanKyXacDinh(dotNay);

    await hopDongRepository.capNhat(id, { ngayKetThuc: ngayKetThucMoi }, ketNoi);
    await ghiDauVet(
      nguoiDung,
      {
        hopDongCu: hopDong,
        hopDongMoi: { ...hopDong, ngayKetThuc: ngayKetThucMoi, trangThai: 'HIEU_LUC' },
        hanhDongLichSu: 'GIA_HAN',
        hanhDongNhatKy: HANH_DONG_HOP_DONG.GIA_HAN,
        lyDo: lyDo?.trim() || null,
        chiTiet: `ngày kết thúc ${hopDong.ngayKetThuc} -> ${ngayKetThucMoi}`,
      },
      diaChiIP,
      ketNoi,
    );
    return timCanhBaoLuong('GIA_HAN', hopDong, { ...hopDong, ngayKetThuc: ngayKetThucMoi }, ketNoi);
  }, docTruocHopDong(id));
  return layChiTietKemCanhBao(nguoiDung, id, canhBao);
}

// Điều chỉnh lương cơ bản, phụ cấp, file đính kèm của hợp đồng đang hiệu lực (phụ lục hợp đồng)
async function dieuChinhHopDong(nguoiDung, id, body, diaChiIP) {
  const lyDoSach = typeof body?.lyDo === 'string' ? body.lyDo.trim() : '';
  if (!lyDoSach) throw new LoiUngDung(400, 'Lý do điều chỉnh hợp đồng không được để trống');
  const canhBao = await chayTransaction(async (ketNoi, truoc) => {
    const hopDong = await khoaVaLayHopDong(nguoiDung, id, truoc, ketNoi);
    if (hopDong.trangThai !== 'HIEU_LUC') throw new LoiUngDung(409, 'Chỉ điều chỉnh được hợp đồng đang hiệu lực');
    if (hopDong.trangThaiLamViec === 'DA_NGHI_VIEC') throw new LoiUngDung(409, 'Nhân viên đã nghỉ việc, không thể điều chỉnh hợp đồng');

    const truong = {};
    const moTa = [];
    for (const cot of ['luongCoBan', 'mucPhuCap']) {
      if (body[cot] === undefined || body[cot] === null || body[cot] === '') continue;
      const giaTri = Number(body[cot]);
      if (giaTri !== Number(hopDong[cot])) {
        truong[cot] = giaTri;
        // Không ghi số tiền vào nhật ký (Admin xem được nhật ký nhưng không được xem lương); giá trị cũ/mới đã có ở lichsuhopdong
        moTa.push(`${cot}: đã thay đổi`);
      }
    }
    if (body.duongDanFileHopDong !== undefined) {
      const duongDan = body.duongDanFileHopDong?.trim() || null;
      if (duongDan !== hopDong.duongDanFileHopDong) {
        truong.duongDanFileHopDong = duongDan;
        // lichsuhopdong không có cột file: ghi đường dẫn cũ vào nhật ký để còn tìm lại được bản hợp đồng gốc
        moTa.push(`duongDanFileHopDong: đã thay đổi (${hopDong.duongDanFileHopDong ?? 'trống'} -> ${duongDan ?? 'trống'})`);
      }
    }
    if (moTa.length === 0) throw new LoiUngDung(400, 'Không có thông tin nào thay đổi', MA_LOI.KHONG_CO_THAY_DOI);

    await hopDongRepository.capNhat(id, truong, ketNoi);
    await ghiDauVet(
      nguoiDung,
      {
        hopDongCu: hopDong,
        hopDongMoi: { ...hopDong, ...truong },
        hanhDongLichSu: 'DIEU_CHINH',
        hanhDongNhatKy: HANH_DONG_HOP_DONG.DIEU_CHINH,
        lyDo: lyDoSach,
        chiTiet: moTa.join('; '),
      },
      diaChiIP,
      ketNoi,
    );
    const hopDongMoi = { ...hopDong, ...truong };
    return ghepCanhBao([
      await timCanhBaoLuong('DIEU_CHINH', hopDong, hopDongMoi, ketNoi),
      truong.luongCoBan !== undefined && canhBaoLuongToiThieu(hopDongMoi),
    ]);
  }, docTruocHopDong(id));
  return layChiTietKemCanhBao(nguoiDung, id, canhBao);
}

// Chấm dứt: ngày chấm dứt thành ngày kết thúc thực tế của hợp đồng.
// Gọi lại trên hợp đồng đã chấm dứt mà ngày cũ chưa tới = sửa ngày chấm dứt nhập nhầm (ghi thêm một dòng lịch sử)
async function chamDutHopDong(nguoiDung, id, { ngayChamDut, lyDo }, diaChiIP) {
  const lyDoSach = typeof lyDo === 'string' ? lyDo.trim() : '';
  if (!lyDoSach) throw new LoiUngDung(400, 'Lý do chấm dứt hợp đồng không được để trống');
  const canhBao = await chayTransaction(async (ketNoi, truoc) => {
    const hopDong = await khoaVaLayHopDong(nguoiDung, id, truoc, ketNoi);
    const laSuaNgay = duocSuaNgayChamDut(hopDong);
    if (hopDong.trangThai === 'DA_CHAM_DUT' && !laSuaNgay) throw new LoiUngDung(409, 'Hợp đồng đã chấm dứt trước đó');
    // C3.1: đồng nhất với giaHanHopDong & dieuChinhHopDong — không chấm dứt hợp đồng đã hết hạn
    if (hopDong.trangThai === 'HET_HAN') throw new LoiUngDung(409, 'Hợp đồng đã hết hạn, không thể chấm dứt');
    if (ngayChamDut < hopDong.ngayBatDau) throw new LoiUngDung(400, 'Ngày chấm dứt không được trước ngày bắt đầu hợp đồng');
    // Sửa ngày: giới hạn theo ngày kết thúc ban đầu, không phải ngày chấm dứt đang sửa
    let ngayKetThucThoaThuan = hopDong.ngayKetThuc;
    if (laSuaNgay) {
      const banDau = await hopDongRepository.layNgayKetThucTruocChamDut(id, ketNoi);
      ngayKetThucThoaThuan = banDau === undefined ? hopDong.ngayKetThuc : banDau;
      if (ngayChamDut === hopDong.ngayKetThuc) {
        throw new LoiUngDung(400, 'Ngày chấm dứt không thay đổi', MA_LOI.KHONG_CO_THAY_DOI);
      }
    }
    if (ngayKetThucThoaThuan && ngayChamDut > ngayKetThucThoaThuan) {
      throw new LoiUngDung(400, 'Ngày chấm dứt không được sau ngày kết thúc hợp đồng');
    }
    if (!ngayKetThucThoaThuan && ngayChamDut > ngayHomNayCong(SO_NGAY_BAT_DAU_TRUOC_TOI_DA)) {
      throw new LoiUngDung(400, `Ngày chấm dứt không được sau hôm nay quá ${SO_NGAY_BAT_DAU_TRUOC_TOI_DA} ngày`);
    }
    if (laSuaNgay) await chanChongLan(hopDong.nhanVienId, hopDong.ngayBatDau, ngayChamDut, id, ketNoi);

    await hopDongRepository.capNhat(id, { ngayKetThuc: ngayChamDut, trangThai: 'DA_CHAM_DUT' }, ketNoi);
    await ghiDauVet(
      nguoiDung,
      {
        hopDongCu: hopDong,
        hopDongMoi: { ...hopDong, ngayKetThuc: ngayChamDut, trangThai: 'DA_CHAM_DUT' },
        hanhDongLichSu: 'CHAM_DUT',
        hanhDongNhatKy: HANH_DONG_HOP_DONG.CHAM_DUT,
        lyDo: lyDoSach,
        chiTiet: laSuaNgay ? `sửa ngày chấm dứt ${hopDong.ngayKetThuc} -> ${ngayChamDut}` : `chấm dứt từ ${ngayChamDut}`,
      },
      diaChiIP,
      ketNoi,
    );
    const canhBaoLuong = await timCanhBaoLuong('CHAM_DUT', hopDong, { ...hopDong, ngayKetThuc: ngayChamDut }, ketNoi);
    // D3: Cảnh báo nếu sau ngày chấm dứt nhân viên đang làm việc không còn hợp đồng nào khác
    const homNay = ngayHomNayCong(0);
    const conLai = (await hopDongRepository.layChuoiHopDong(hopDong.nhanVienId, ketNoi)).filter((h) => h.id !== hopDong.id);
    const ngayKeTiep = congNgay(ngayChamDut, 1);
    const mocXet = ngayKeTiep > homNay ? ngayKeTiep : homNay;
    const conHdConHan = conLai.some((h) => !h.ngayKetThuc || h.ngayKetThuc >= mocXet);
    const thoiDiem = ngayChamDut > homNay ? `Từ ngày ${dinhDangNgay(ngayKeTiep)} nhân viên` : 'Nhân viên hiện';
    const canhBaoMoCoi =
      hopDong.trangThaiLamViec !== 'DA_NGHI_VIEC' && !conHdConHan
        ? `${thoiDiem} không còn hợp đồng hiệu lực nào — hãy lập hợp đồng mới hoặc cập nhật trạng thái nghỉ việc`
        : null;
    return ghepCanhBao([canhBaoLuong, canhBaoMoCoi, canhBaoBaoTruoc(hopDong, ngayKetThucThoaThuan, ngayChamDut)]);
  }, docTruocHopDong(id));
  return layChiTietKemCanhBao(nguoiDung, id, canhBao);
}

async function layLichSuLuong(nguoiDung, nhanVienIdTruyen) {
  const xemToanCongTy = nguoiDung.vaiTro.some((vt) => ['HR', 'giamDoc'].includes(vt));
  const nhanVienId = xemToanCongTy && nhanVienIdTruyen ? nhanVienIdTruyen : nguoiDung.nhanVienId;
  if (!nhanVienId) throw new LoiUngDung(404, 'Tài khoản chưa liên kết hồ sơ nhân viên');
  return hopDongRepository.layLichSuLuong(nhanVienId);
}

module.exports = {
  LOAI_HOP_DONG,
  layDanhSach,
  layCuaToi,
  layChiTiet,
  laySapHetHan,
  layLichSuLuong,
  demNhanVienChuaCoHopDong: hopDongRepository.demNhanVienChuaCoHopDong,
  demChoChuyenChinhThuc: hopDongRepository.demChoChuyenChinhThuc,
  taoHopDong,
  giaHanHopDong,
  dieuChinhHopDong,
  chamDutHopDong,
};

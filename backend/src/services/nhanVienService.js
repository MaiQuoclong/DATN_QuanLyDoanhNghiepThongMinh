const LoiUngDung = require('../utils/LoiUngDung');
const doiLoiTrungTaiKhoan = require('../utils/loiTrungTaiKhoan');
const { chayTransaction } = require('../config/ketNoiCsdl');
const nhanVienRepository = require('../repositories/nhanVienRepository');
const nguoiDungRepository = require('../repositories/nguoiDungRepository');
const phongBanRepository = require('../repositories/phongBanRepository');
const hopDongRepository = require('../repositories/hopDongRepository');
const nghiPhepRepository = require('../repositories/nghiPhepRepository');
const kpiRepository = require('../repositories/kpiRepository');
const chamCongRepository = require('../repositories/chamCongRepository');
const khenThuongKyLuatRepository = require('../repositories/khenThuongKyLuatRepository');
const luongService = require('./luongService');
const { themNhatKy, layHanhDongGanNhat, layChiTietHanhDongGanNhat } = require('../repositories/nhatKyRepository');
const { taoMatKhauTam, bamMatKhau, TIEN_TO_MAT_KHAU_TAM_TAO_MOI } = require('../utils/matKhauTam');
const { TRANG_THAI_LAM_VIEC } = require('../utils/trangThai');
const { taoNoiDungCsv, chuoiSo } = require('../utils/xuatCsv');
const { ngayHomNay, ngayHomNayCong } = require('../utils/ngayThang');
const { tinhSoNgayPhepNam } = require('../utils/tinhNgayNghi');
const {
  HANH_DONG_HOP_DONG,
  HANH_DONG_DOI_TRANG_THAI_LAM_VIEC,
  chiTietHopDong,
  mauTimDoiTrangThai,
  tienToDoiTrangThai,
  chiTietDoiTrangThaiLamViec,
} = require('../utils/mauNhatKy');

const TRANG_THAI_TAO_NHAN_VIEN = ['THU_VIEC', 'CHINH_THUC'];

const TUOI_LAO_DONG_TOI_THIEU = 15; // Bộ luật Lao động 2019: người lao động từ đủ 15 tuổi
const TUOI_TOI_DA = 80; // chặn ngày sinh nhập nhầm (vd. 1800-01-01)
const SO_NGAY_VAO_LAM_TRUOC_TOI_DA = 180; // ngày vào làm không quá nửa năm sau hôm nay
// Máy trạng thái lao động: chính thức không quay về thử việc (kể cả đi vòng qua TAM_NGHI);
// nghỉ việc chỉ quay lại khi tái tuyển
const CHUYEN_TRANG_THAI_HOP_LE = {
  THU_VIEC: ['CHINH_THUC', 'TAM_NGHI', 'DA_NGHI_VIEC'],
  CHINH_THUC: ['TAM_NGHI', 'DA_NGHI_VIEC'],
  TAM_NGHI: ['THU_VIEC', 'CHINH_THUC', 'DA_NGHI_VIEC'],
  DA_NGHI_VIEC: ['THU_VIEC', 'CHINH_THUC'],
};
// Tài khoản cấp cao: HR không được khóa qua nghiệp vụ nghỉ việc (docs/phan-quyen.md mục 1, quy tắc 9)
const VAI_TRO_CAP_CAO = ['Admin', 'giamDoc', 'HR'];
// Nhật ký khóa/mở tài khoản ghi theo người bị tác động (giống RESET_MAT_KHAU_TAM) để biết lần khóa gần nhất do đâu
const HANH_DONG_KHOA_MO = ['KHOA_TAI_KHOAN', 'MO_KHOA_TAI_KHOAN', 'KHOA_TAI_KHOAN_NGHI_VIEC', 'MO_KHOA_TAI_KHOAN_NGHI_VIEC'];
const COT_NGAN_HANG = ['soTaiKhoanNganHang', 'tenNganHang'];
const COT_TAI_KHOAN = ['nguoiDungId', 'tenDangNhap', 'email', 'trangThaiTaiKhoan'];
const COT_KHONG_DUOC_RONG = ['hoVaTen', 'gioiTinh', 'ngaySinh', 'ngayVaoLam'];
const COT_HO_SO_HR = ['hoVaTen', 'gioiTinh', 'ngaySinh', 'soDienThoai', 'diaChi', 'soTaiKhoanNganHang', 'tenNganHang', 'ngayVaoLam'];
const COT_HO_SO_CA_NHAN = ['soDienThoai', 'diaChi', 'soTaiKhoanNganHang', 'tenNganHang'];

function xemToanCongTy(vaiTro) {
  return vaiTro.includes('HR') || vaiTro.includes('giamDoc');
}

// quanLy chỉ xem hồ sơ cơ bản: ẩn ngân hàng (quy tắc 6) và thông tin tài khoản
function locHoSo(hoSo, xemDayDu) {
  if (xemDayDu) return hoSo;
  const ketQua = { ...hoSo };
  [...COT_NGAN_HANG, ...COT_TAI_KHOAN].forEach((cot) => delete ketQua[cot]);
  return ketQua;
}

// Chuỗi rỗng = xóa giá trị (null); chỉ giữ các trường có gửi lên
function chonTruong(body, danhSachCot) {
  const truong = {};
  for (const cot of danhSachCot) {
    if (body[cot] === undefined) continue;
    const giaTri = typeof body[cot] === 'string' ? body[cot].trim() : body[cot];
    if (giaTri === '' || giaTri === null) {
      if (COT_KHONG_DUOC_RONG.includes(cot)) throw new LoiUngDung(400, `Trường ${cot} không được để trống`);
      truong[cot] = null;
    } else {
      truong[cot] = giaTri;
    }
  }
  return truong;
}

function congNam(ngay, soNam) {
  return `${String(Number(ngay.slice(0, 4)) + soNam).padStart(4, '0')}${ngay.slice(4)}`;
}

function kiemTraNgayHoSo(ngaySinh, ngayVaoLam) {
  if (congNam(ngaySinh, TUOI_LAO_DONG_TOI_THIEU) > ngayVaoLam) {
    throw new LoiUngDung(400, `Nhân viên phải đủ ${TUOI_LAO_DONG_TOI_THIEU} tuổi tại ngày vào làm`);
  }
  // So cả với hôm nay: ngày sinh và ngày vào làm cùng lùi quá xa (1900/1950) cũng là nhập nhầm
  const homNay = ngayHomNay();
  if (congNam(ngaySinh, TUOI_TOI_DA) < (ngayVaoLam > homNay ? ngayVaoLam : homNay)) {
    throw new LoiUngDung(400, 'Ngày sinh không hợp lệ');
  }
  if (ngayVaoLam > ngayHomNayCong(SO_NGAY_VAO_LAM_TRUOC_TOI_DA)) {
    throw new LoiUngDung(400, `Ngày vào làm không được sau hôm nay quá ${SO_NGAY_VAO_LAM_TRUOC_TOI_DA} ngày`);
  }
}

// Nhật ký thay đổi: dữ liệu cá nhân nhạy cảm che bớt (số tài khoản, SĐT giữ 4 số cuối; ngày sinh, địa chỉ, ngân hàng chỉ ghi tên cột
// vì Admin đọc được nhật ký nhưng không được xem hồ sơ người khác)
const COT_CHE_SO = ['soTaiKhoanNganHang', 'soDienThoai'];
const COT_CHI_GHI_TEN = ['ngaySinh', 'diaChi', 'tenNganHang'];
const KHONG_DOI = 'không có trường nào thay đổi';
function moTaThayDoi(hoSoCu, truong) {
  const che = (giaTri) => (giaTri ? `****${String(giaTri).slice(-4)}` : 'trống');
  // Bỏ trường gửi lên nhưng giữ nguyên giá trị cũ để nhật ký không ghi sai "đã thay đổi"
  const cotDoi = Object.keys(truong).filter((cot) => String(hoSoCu[cot] ?? '') !== String(truong[cot] ?? ''));
  if (cotDoi.length === 0) return KHONG_DOI;
  return cotDoi
    .map((cot) => {
      if (COT_CHE_SO.includes(cot)) return `${cot}: ${che(hoSoCu[cot])} -> ${che(truong[cot])}`;
      if (COT_CHI_GHI_TEN.includes(cot)) return `${cot}: đã thay đổi`;
      return `${cot}: ${hoSoCu[cot] ?? 'trống'} -> ${truong[cot] ?? 'trống'}`;
    })
    .join('; ');
}

// Vị trí phải đang áp dụng, phòng ban/chức danh đang hoạt động và còn định biên
// Khóa phòng ban của vị trí trước (thứ tự phongban -> chucdanhphongban); luồng đã khóa sẵn thì khóa lại không tốn thêm.
// phongBanId đọc trước transaction: an toàn vì phòng của vị trí không sửa được (suaViTri chỉ đổi định biên/ghi chú/trạng thái).
async function kiemTraViTriTrong(chucDanhPhongBanId, phongBanId, boQuaNhanVienId, ketNoi) {
  await phongBanRepository.khoaCacPhongBan([phongBanId], ketNoi);
  const viTri = await phongBanRepository.khoaViTri(chucDanhPhongBanId, ketNoi);
  if (!viTri) throw new LoiUngDung(404, 'Không tìm thấy vị trí (chức danh trong phòng ban)');
  if (viTri.trangThai !== 'DANG_AP_DUNG' || viTri.trangThaiPhongBan !== 'DANG_HOAT_DONG' || viTri.trangThaiChucDanh !== 'DANG_HOAT_DONG') {
    throw new LoiUngDung(409, 'Vị trí, phòng ban hoặc chức danh đã ngừng hoạt động');
  }
  const daCo = await nhanVienRepository.demTheoViTri(chucDanhPhongBanId, boQuaNhanVienId, ketNoi);
  if (daCo >= viTri.dinhBien) {
    throw new LoiUngDung(409, `Vị trí ${viTri.tenChucDanh} - ${viTri.tenPhongBan} đã đủ định biên (${viTri.dinhBien} người)`);
  }
  return viTri;
}

async function layHoSoHoacLoi(id, ketNoi) {
  const hoSo = await nhanVienRepository.layTheoId(id, ketNoi);
  if (!hoSo) throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
  return hoSo;
}

// Khóa dòng nhân viên (câu đọc có khóa đầu tiên của transaction) rồi mới đọc hồ sơ mới nhất
async function khoaVaLayHoSo(id, ketNoi) {
  if (!(await nhanVienRepository.khoaNhanVien(id, ketNoi))) throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
  return layHoSoHoacLoi(id, ketNoi);
}

// Luồng có thể chạm phongban (kiểm tra trưởng bộ phận, khóa vị trí): khóa phongban trước rồi mới nhanvien,
// cùng thứ tự với ngừng phòng ban / bổ nhiệm (phongBanRepository.khoaCacPhongBan) để tránh deadlock.
// Khóa phòng hiện tại, phòng đích khi điều chuyển và các phòng đang làm trưởng (kể cả kiêm nhiệm).
// docTruocHoSo chạy trước khi mở transaction; trong transaction chỉ dùng câu đọc có khóa cho tới khi khóa xong nhanvien,
// nhờ đó hồ sơ đọc sau cùng là bản mới nhất. Vị trí (cũ + đích) cũng khóa trước nhanvien.
const docTruocHoSo = (id, viTriDichId) => async (ketNoi) => {
  const hoSo = await layHoSoHoacLoi(id, ketNoi);
  return {
    phongBanId: hoSo.phongBanId,
    chucDanhPhongBanId: hoSo.chucDanhPhongBanId,
    phongLamTruong: await phongBanRepository.layIdPhongBanLamTruong(id, ketNoi),
    phongBanDichId: viTriDichId ? await phongBanRepository.layPhongBanCuaViTri(viTriDichId, ketNoi) : null,
  };
};

async function khoaPhongBanRoiHoSo(id, viTriDichId, truoc, ketNoi) {
  await phongBanRepository.khoaCacPhongBan([truoc.phongBanId, truoc.phongBanDichId, ...truoc.phongLamTruong], ketNoi);
  await phongBanRepository.khoaCacViTri([truoc.chucDanhPhongBanId, viTriDichId], ketNoi);
  const hoSo = await khoaVaLayHoSo(id, ketNoi);
  if (hoSo.phongBanId !== truoc.phongBanId || hoSo.chucDanhPhongBanId !== truoc.chucDanhPhongBanId) {
    throw new LoiUngDung(409, 'Hồ sơ nhân viên vừa được người khác thay đổi, vui lòng tải lại và thử lại');
  }
  return hoSo;
}

// HR không sửa hồ sơ của chính mình (docs/phan-quyen.md quy tắc 1)
function chanTuSua(nguoiDung, nhanVienId) {
  if (nguoiDung.nhanVienId === nhanVienId) {
    throw new LoiUngDung(403, 'Bạn không được tự thay đổi hồ sơ của chính mình, hãy nhờ HR khác thực hiện');
  }
}

// phongBanRoiId: chỉ xét phòng sắp rời (điều chuyển, vẫn giữ các phòng kiêm nhiệm); null = mọi phòng (tạm nghỉ, nghỉ việc)
async function chanNeuLaTruongBoPhan(nhanVienId, phongBanRoiId, ketNoi) {
  const phongLamTruong = await phongBanRepository.layPhongBanLamTruong(nhanVienId, ketNoi);
  const phongBiBoTrong = phongLamTruong.filter((p) => phongBanRoiId === null || p.id === phongBanRoiId);
  if (phongBiBoTrong.length) {
    throw new LoiUngDung(
      409,
      `Nhân viên đang là trưởng bộ phận ${phongBiBoTrong.map((p) => p.tenPhongBan).join(', ')}, cần bổ nhiệm người thay thế trước`,
    );
  }
}

async function layDanhSach(nguoiDung, boLoc) {
  let phamViPhongBanIds = null;
  if (!xemToanCongTy(nguoiDung.vaiTro)) {
    phamViPhongBanIds = await phongBanRepository.layPhongBanQuanLy(nguoiDung.nhanVienId ?? 0);
  }
  const { trang, kichThuoc } = boLoc;
  const { items, tongSo } = await nhanVienRepository.layDanhSach({
    ...boLoc,
    phamViPhongBanIds,
    viTri: (trang - 1) * kichThuoc,
    soLuong: kichThuoc,
  });
  return { items, phanTrang: { trang, kichThuoc, tongSo } };
}

// Tìm quản lý trực tiếp (trưởng bộ phận gần nhất đi ngược cây phòng ban, khác chính mình)
async function timQuanLyTrucTiep(hoSo) {
  if (!hoSo?.phongBanId) return null;
  const cay = await phongBanRepository.layCayPhongBan();
  const theoId = new Map(cay.map((pb) => [pb.id, pb]));
  const daTham = new Set();
  let hienTai = theoId.get(hoSo.phongBanId);
  while (hienTai && !daTham.has(hienTai.id)) {
    daTham.add(hienTai.id);
    if (hienTai.truongBoPhanId && hienTai.truongBoPhanId !== hoSo.id) {
      const ql = await nhanVienRepository.layTheoId(hienTai.truongBoPhanId);
      if (ql && ql.trangThaiLamViec !== 'DA_NGHI_VIEC') {
        return { id: ql.id, maNhanVien: ql.maNhanVien, hoVaTen: ql.hoVaTen, tenPhongBan: hienTai.tenPhongBan };
      }
    }
    hienTai = hienTai.phongBanChaId ? theoId.get(hienTai.phongBanChaId) : null;
  }
  return null;
}

// Hồ sơ trả về sau thao tác ghi: kèm quản lý trực tiếp mới nhất để giao diện không giữ giá trị cũ (đọc sau khi commit)
async function layHoSoKemQuanLy(id) {
  const hoSo = await layHoSoHoacLoi(id);
  return { ...hoSo, quanLyTrucTiep: await timQuanLyTrucTiep(hoSo) };
}

async function layChiTiet(nguoiDung, id) {
  const hoSo = await layHoSoHoacLoi(id);
  const laMinh = nguoiDung.nhanVienId === hoSo.id;
  const toanCongTy = xemToanCongTy(nguoiDung.vaiTro);
  let duocXem = laMinh || toanCongTy;
  if (!duocXem && nguoiDung.vaiTro.includes('quanLy') && nguoiDung.nhanVienId) {
    const phamVi = await phongBanRepository.layPhongBanQuanLy(nguoiDung.nhanVienId);
    duocXem = phamVi.includes(hoSo.phongBanId);
  }
  // Ngoài phạm vi trả 404 như id không tồn tại: không để lộ id nào là hồ sơ có thật
  if (!duocXem) throw new LoiUngDung(404, 'Không tìm thấy nhân viên');
  const ketQua = locHoSo(hoSo, laMinh || toanCongTy);
  ketQua.quanLyTrucTiep = await timQuanLyTrucTiep(hoSo);
  // Vai trò tài khoản chỉ trả cho người xem toàn công ty: giao diện ẩn nút "Cấp mật khẩu tạm"
  // khi HR mở hồ sơ người có vai trò cấp cao (backend vẫn chặn 403 ở nguoiDungService.datLaiMatKhau)
  if (toanCongTy && hoSo.nguoiDungId) {
    ketQua.vaiTroTaiKhoan = await nguoiDungRepository.layDanhSachVaiTro(hoSo.nguoiDungId);
  }
  return ketQua;
}

async function layHoSoCuaToi(nguoiDung) {
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(404, 'Tài khoản chưa có hồ sơ nhân viên');
  return layHoSoKemQuanLy(nguoiDung.nhanVienId);
}

// HR thêm nhân viên: tạo tài khoản (mật khẩu tạm, vai trò nhanVien) + hồ sơ trong một transaction.
// Mật khẩu tạm đánh dấu bằng RESET_MAT_KHAU_TAM trong nhatkyhethong -> bắt buộc đổi ở lần đăng nhập đầu, hết hạn sau 24 giờ.
async function themNhanVien(nguoiDung, body, diaChiIP) {
  const hoSo = chonTruong(body, COT_HO_SO_HR);
  hoSo.chucDanhPhongBanId = Number(body.chucDanhPhongBanId);
  hoSo.trangThaiLamViec = body.trangThaiLamViec || 'THU_VIEC';
  // C3.5: Phòng thủ đầu vào tại tầng service (kể cả khi không gọi qua route)
  if (!TRANG_THAI_TAO_NHAN_VIEN.includes(hoSo.trangThaiLamViec)) {
    throw new LoiUngDung(400, 'Trạng thái khi tạo nhân viên mới phải là THU_VIEC hoặc CHINH_THUC');
  }
  const tenDangNhap = typeof body.tenDangNhap === 'string' ? body.tenDangNhap.trim().toLowerCase() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!tenDangNhap || !email) throw new LoiUngDung(400, 'Tên đăng nhập và email không được để trống');
  kiemTraNgayHoSo(hoSo.ngaySinh, hoSo.ngayVaoLam);
  if (Boolean(String(hoSo.soTaiKhoanNganHang ?? '').trim()) !== Boolean(String(hoSo.tenNganHang ?? '').trim())) {
    throw new LoiUngDung(400, 'Vui lòng nhập đầy đủ cả số tài khoản và tên ngân hàng (hoặc để trống cả hai)');
  }

  const matKhauTam = taoMatKhauTam();
  const matKhauMaHoa = await bamMatKhau(matKhauTam);

  const nhanVienId = await chayTransaction(
    async (ketNoi, phongBanId) => {
      await kiemTraViTriTrong(hoSo.chucDanhPhongBanId, phongBanId, null, ketNoi);
      const trung = await nguoiDungRepository.timTheoTenHoacEmail(tenDangNhap, email, ketNoi);
      if (trung) {
        throw new LoiUngDung(409, trung.tenDangNhap === tenDangNhap ? 'Tên đăng nhập đã tồn tại' : 'Email đã được sử dụng');
      }

      const nguoiDungMoiId = await nguoiDungRepository
        .themNguoiDung({ tenDangNhap, email, matKhauMaHoa }, ketNoi)
        .catch(doiLoiTrungTaiKhoan);
      if ((await nguoiDungRepository.ganVaiTro(nguoiDungMoiId, 'nhanVien', ketNoi)) !== 1) {
        throw new Error('Không tìm thấy vai trò nhanVien trong bảng vaitro');
      }
      const soMa = (await nhanVienRepository.laySoMaLonNhat(ketNoi)) + 1;
      hoSo.maNhanVien = `NV${String(soMa).padStart(4, '0')}`;
      const idMoi = await nhanVienRepository.them(
        {
          soDienThoai: null,
          diaChi: null,
          soTaiKhoanNganHang: null,
          tenNganHang: null,
          ...hoSo,
          nguoiDungId: nguoiDungMoiId,
        },
        ketNoi,
      );

      // D4: Tự động khởi tạo quỹ phép năm cho nhân viên mới theo công thức prorate BLLĐ 2019
      const namHienTai = Number(ngayHomNay().slice(0, 4));
      const namVaoLam = Number(hoSo.ngayVaoLam.slice(0, 4));
      const namCapQuy = Math.max(namVaoLam, namHienTai);
      if (namCapQuy <= namHienTai + 1) {
        const tongNgay = tinhSoNgayPhepNam(hoSo.ngayVaoLam, namCapQuy);
        await nghiPhepRepository.capQuyHangLoat(namCapQuy, [{ nhanVienId: idMoi, tongSoNgayPhep: tongNgay }], ketNoi);
      }

      await themNhatKy(nguoiDungMoiId, 'RESET_MAT_KHAU_TAM', diaChiIP, `${TIEN_TO_MAT_KHAU_TAM_TAO_MOI} ${hoSo.maNhanVien}`, ketNoi);
      await themNhatKy(nguoiDung.nguoiDungId, 'THEM_NHAN_VIEN', diaChiIP, `${hoSo.maNhanVien} - ${hoSo.hoVaTen} (${tenDangNhap})`, ketNoi);
      return idMoi;
    },
    (ketNoi) => phongBanRepository.layPhongBanCuaViTri(hoSo.chucDanhPhongBanId, ketNoi),
  );

  return {
    nhanVien: await layHoSoHoacLoi(nhanVienId),
    // Chỉ trả một lần để HR bàn giao; hệ thống không lưu mật khẩu gốc
    taiKhoan: { tenDangNhap, matKhauTam },
  };
}

// Cập nhật + ghi nhật ký cùng transaction: không bao giờ có thay đổi hồ sơ mà thiếu dấu vết.
// Trả { hoSo, daThayDoi } để controller báo đúng khi người dùng bấm lưu mà không đổi gì
async function capNhatCoNhatKy(nguoiDung, id, truong, hanhDong, diaChiIP, kiemTraThem) {
  if (Object.keys(truong).length === 0) throw new LoiUngDung(400, 'Không có thông tin nào để cập nhật');
  const daThayDoi = await chayTransaction(async (ketNoi) => {
    const hoSo = await khoaVaLayHoSo(id, ketNoi);
    // Bấm lưu mà không đổi gì: không kiểm tra lại, không UPDATE, không ghi nhật ký rỗng
    const moTa = moTaThayDoi(hoSo, truong);
    if (moTa === KHONG_DOI) return false;
    // E9: Bắt buộc nhập đủ cặp số tài khoản + tên ngân hàng (hoặc để trống cả hai) khi thay đổi thông tin ngân hàng
    if (truong.soTaiKhoanNganHang !== undefined || truong.tenNganHang !== undefined) {
      const stk = (truong.soTaiKhoanNganHang !== undefined ? truong.soTaiKhoanNganHang : hoSo.soTaiKhoanNganHang) ?? '';
      const nganHang = (truong.tenNganHang !== undefined ? truong.tenNganHang : hoSo.tenNganHang) ?? '';
      if (Boolean(String(stk).trim()) !== Boolean(String(nganHang).trim())) {
        throw new LoiUngDung(400, 'Vui lòng nhập đầy đủ cả số tài khoản và tên ngân hàng (hoặc để trống cả hai)');
      }
    }
    if (kiemTraThem) await kiemTraThem(hoSo, ketNoi);
    await nhanVienRepository.capNhat(id, truong, ketNoi);
    await themNhatKy(nguoiDung.nguoiDungId, hanhDong, diaChiIP, `${hoSo.maNhanVien}: ${moTa}`, ketNoi);
    return true;
  });
  return { hoSo: await layHoSoKemQuanLy(id), daThayDoi };
}

// Mọi người tự sửa SĐT, địa chỉ, ngân hàng của mình
async function capNhatHoSoCuaToi(nguoiDung, body, diaChiIP) {
  if (!nguoiDung.nhanVienId) throw new LoiUngDung(404, 'Tài khoản chưa có hồ sơ nhân viên');
  const truong = chonTruong(body, COT_HO_SO_CA_NHAN);
  return capNhatCoNhatKy(nguoiDung, nguoiDung.nhanVienId, truong, 'CAP_NHAT_HO_SO_CA_NHAN', diaChiIP);
}

// HR sửa thông tin hồ sơ (không gồm vị trí/trạng thái: dùng điều chuyển/đổi trạng thái)
async function capNhatHoSo(nguoiDung, id, body, diaChiIP) {
  chanTuSua(nguoiDung, id);
  const truong = chonTruong(body, COT_HO_SO_HR);
  let daDoiNgayVaoLam = false;
  const ketQua = await capNhatCoNhatKy(nguoiDung, id, truong, 'SUA_NHAN_VIEN', diaChiIP, async (hoSo, ketNoi) => {
    // Chỉ kiểm tra ngày thực sự đổi: form gửi lại ngày cũ không bị chặn bởi dữ liệu có sẵn
    const doiNgaySinh = truong.ngaySinh !== undefined && String(truong.ngaySinh ?? '') !== String(hoSo.ngaySinh ?? '');
    const doiNgayVaoLam = truong.ngayVaoLam !== undefined && String(truong.ngayVaoLam ?? '') !== String(hoSo.ngayVaoLam ?? '');
    if (doiNgaySinh || doiNgayVaoLam) {
      kiemTraNgayHoSo(truong.ngaySinh ?? hoSo.ngaySinh, truong.ngayVaoLam ?? hoSo.ngayVaoLam);
    }
    // Hợp đồng, chấm công, đơn nghỉ không được phát sinh trước ngày vào làm (đã khóa dòng nhân viên)
    if (doiNgayVaoLam) {
      const [ngayHopDongSomNhat, { ngayChamCongSomNhat, ngayNghiSomNhat }] = await Promise.all([
        hopDongRepository.layNgayBatDauSomNhat(id, ketNoi),
        nhanVienRepository.layNgayPhatSinhSomNhat(id, ketNoi),
      ]);
      if (ngayHopDongSomNhat && ngayHopDongSomNhat < truong.ngayVaoLam) {
        throw new LoiUngDung(409, `Ngày vào làm không được sau ngày bắt đầu hợp đồng sớm nhất (${ngayHopDongSomNhat})`);
      }
      if (ngayChamCongSomNhat && ngayChamCongSomNhat < truong.ngayVaoLam) {
        throw new LoiUngDung(409, `Ngày vào làm không được sau ngày chấm công sớm nhất (${ngayChamCongSomNhat})`);
      }
      if (ngayNghiSomNhat && ngayNghiSomNhat < truong.ngayVaoLam) {
        throw new LoiUngDung(409, `Ngày vào làm không được sau ngày nghỉ phép sớm nhất (${ngayNghiSomNhat})`);
      }
      daDoiNgayVaoLam = true;
    }
  });
  if (ketQua.daThayDoi && daDoiNgayVaoLam) {
    ketQua.hoSo = {
      ...ketQua.hoSo,
      canhBao: 'Đã thay đổi ngày vào làm, vui lòng kiểm tra lại quỹ phép năm của nhân viên',
    };
  }
  return ketQua;
}

// Đổi trạng thái lao động theo máy trạng thái.
// Nghỉ việc -> khóa tài khoản. Quay lại làm việc -> chỉ mở khóa nếu lần khóa gần nhất là do nghỉ việc
// (tài khoản Admin chủ động khóa vì lý do khác thì giữ nguyên).
async function doiTrangThai(nguoiDung, id, { trangThaiLamViec, lyDo: lyDoGoc }, diaChiIP) {
  chanTuSua(nguoiDung, id);
  const lyDo = lyDoGoc?.trim();
  // Nghỉ việc tự chấm dứt hợp đồng nên bắt buộc lý do như chấm dứt hợp đồng riêng (Q1, người dùng duyệt 2026-12-22)
  if (trangThaiLamViec === 'DA_NGHI_VIEC' && !lyDo) throw new LoiUngDung(400, 'Lý do nghỉ việc không được để trống');
  const canhBao = await chayTransaction(async (ketNoi, truoc) => {
    const hoSo = await khoaPhongBanRoiHoSo(id, null, truoc, ketNoi);
    const trangThaiCu = hoSo.trangThaiLamViec;
    if (trangThaiCu === trangThaiLamViec) throw new LoiUngDung(400, 'Nhân viên đã ở trạng thái này');
    if (!(CHUYEN_TRANG_THAI_HOP_LE[trangThaiCu] ?? []).includes(trangThaiLamViec)) {
      throw new LoiUngDung(
        400,
        `Không thể chuyển trạng thái từ ${NHAN_TRANG_THAI[trangThaiCu] ?? trangThaiCu} sang ${NHAN_TRANG_THAI[trangThaiLamViec]}`,
      );
    }
    // M4 & C3.4: TAM_NGHI -> THU_VIEC chỉ hợp lệ khi trước khi tạm nghỉ nhân viên đang ở trạng thái THU_VIEC
    if (trangThaiCu === 'TAM_NGHI' && trangThaiLamViec === 'THU_VIEC') {
      const lanDoiGanNhat = await layChiTietHanhDongGanNhat(HANH_DONG_DOI_TRANG_THAI_LAM_VIEC, mauTimDoiTrangThai(hoSo.maNhanVien), ketNoi);
      const truocDoLaThuViec = lanDoiGanNhat?.chiTiet?.startsWith(tienToDoiTrangThai(hoSo.maNhanVien, 'THU_VIEC', 'TAM_NGHI'));
      if (!truocDoLaThuViec) {
        throw new LoiUngDung(
          400,
          'Không thể chuyển trạng thái từ Tạm nghỉ sang Thử việc vì trước đó nhân viên không ở trạng thái thử việc',
        );
      }
    }

    const nghiViec = trangThaiLamViec === 'DA_NGHI_VIEC';
    const quayLaiLamViec = trangThaiCu === 'DA_NGHI_VIEC';
    const cacCanhBao = [];
    // Trưởng bộ phận tạm nghỉ/nghỉ việc thì phòng ban mất người duyệt -> giamDoc phải bổ nhiệm người khác trước
    if (nghiViec || trangThaiLamViec === 'TAM_NGHI') await chanNeuLaTruongBoPhan(id, null, ketNoi);
    if (nghiViec) {
      if (hoSo.nguoiDungId && !nguoiDung.vaiTro.includes('Admin')) {
        const vaiTroDich = await nguoiDungRepository.layDanhSachVaiTro(hoSo.nguoiDungId, ketNoi);
        if (vaiTroDich.some((vt) => VAI_TRO_CAP_CAO.includes(vt))) {
          throw new LoiUngDung(403, 'Nhân viên có vai trò Admin/giamDoc/HR, cần Admin thu hồi vai trò trước khi cho nghỉ việc');
        }
      }
    }
    if (quayLaiLamViec) await kiemTraViTriTrong(hoSo.chucDanhPhongBanId, hoSo.phongBanId, id, ketNoi);

    await nhanVienRepository.capNhat(id, { trangThaiLamViec }, ketNoi);
    // Khóa dòng nguoidung rồi đọc lại trạng thái, tránh ghi đè thao tác khóa/mở tài khoản chạy song song
    if (hoSo.nguoiDungId) {
      hoSo.trangThaiTaiKhoan = await nguoiDungRepository.khoaVaLayTrangThai(hoSo.nguoiDungId, ketNoi);
    }
    if (hoSo.nguoiDungId && nghiViec && hoSo.trangThaiTaiKhoan !== 'KHOA') {
      const vaiTroDich = await nguoiDungRepository.layDanhSachVaiTro(hoSo.nguoiDungId, ketNoi);
      if (vaiTroDich.includes('Admin') && (await nguoiDungRepository.demAdminHoatDong(ketNoi)) <= 1) {
        throw new LoiUngDung(409, 'Không thể cho nghỉ việc: hệ thống phải còn ít nhất một Admin đang hoạt động');
      }
      await nguoiDungRepository.capNhatTrangThai(hoSo.nguoiDungId, 'KHOA', ketNoi);
      await themNhatKy(hoSo.nguoiDungId, 'KHOA_TAI_KHOAN_NGHI_VIEC', diaChiIP, hoSo.maNhanVien, ketNoi);
    } else if (hoSo.nguoiDungId && quayLaiLamViec && hoSo.trangThaiTaiKhoan === 'KHOA') {
      const vaiTroDich = await nguoiDungRepository.layDanhSachVaiTro(hoSo.nguoiDungId, ketNoi);
      const duocTuMoKhoa = nguoiDung.vaiTro.includes('Admin') || !vaiTroDich.some((vt) => VAI_TRO_CAP_CAO.includes(vt));
      const lanGanNhat = duocTuMoKhoa ? await layHanhDongGanNhat(hoSo.nguoiDungId, HANH_DONG_KHOA_MO, ketNoi) : null;
      if (lanGanNhat === 'KHOA_TAI_KHOAN_NGHI_VIEC') {
        await nguoiDungRepository.capNhatTrangThai(hoSo.nguoiDungId, 'DANG_HOAT_DONG', ketNoi);
        await themNhatKy(hoSo.nguoiDungId, 'MO_KHOA_TAI_KHOAN_NGHI_VIEC', diaChiIP, hoSo.maNhanVien, ketNoi);
      } else {
        cacCanhBao.push('Tài khoản đăng nhập vẫn đang bị khóa, cần Admin mở khóa');
      }
    }
    // H1, F1 & D1: khi cho nhân viên nghỉ việc -> chấm dứt HĐ hiệu lực, tự hủy đơn nghỉ/trả phiếu KPI chờ duyệt, cảnh báo việc tồn
    if (nghiViec) {
      const homNay = ngayHomNay();
      // Lỗi 1 (rà soát đợt 2): chỉ tự chấm dứt hợp đồng thực sự còn hạn, giữ nguyên hợp đồng đã HET_HAN trong quá khứ
      const cacHopDongHieuLuc = (await hopDongRepository.layHopDongHieuLucCuaNhanVien(id, ketNoi)).filter(
        (hd) => !hd.ngayKetThuc || hd.ngayKetThuc >= homNay,
      );
      // HD-C-14: hợp đồng đã chấm dứt với ngày ở tương lai cũng dừng từ hôm nay, nếu không tái tuyển sẽ bị báo chồng thời gian
      cacHopDongHieuLuc.push(...(await hopDongRepository.layHopDongChamDutTuongLai(id, ketNoi)));
      if (cacHopDongHieuLuc.length > 0 && !nguoiDung.nhanVienId) {
        throw new LoiUngDung(403, 'Tài khoản chưa có hồ sơ nhân viên nên không thể tự động chấm dứt hợp đồng hiện có');
      }
      for (const hd of cacHopDongHieuLuc) {
        let ngayChamDut = homNay;
        if (ngayChamDut < hd.ngayBatDau) ngayChamDut = hd.ngayBatDau;
        await hopDongRepository.capNhat(hd.id, { trangThai: 'DA_CHAM_DUT', ngayKetThuc: ngayChamDut }, ketNoi);
        await hopDongRepository.themLichSu(
          {
            hopDongLaoDongId: hd.id,
            hanhDong: 'CHAM_DUT',
            cu: hd,
            moi: { ...hd, trangThai: 'DA_CHAM_DUT', ngayKetThuc: ngayChamDut },
            lyDo: lyDo ? `Nhân viên nghỉ việc: ${lyDo}` : 'Nhân viên nghỉ việc',
            nguoiThucHienId: nguoiDung.nhanVienId,
          },
          ketNoi,
        );
        await themNhatKy(
          nguoiDung.nguoiDungId,
          HANH_DONG_HOP_DONG.CHAM_DUT,
          diaChiIP ?? null,
          chiTietHopDong(hd.maHopDong, hoSo.maNhanVien, `Tự động chấm dứt khi nghỉ việc (${ngayChamDut})`),
          ketNoi,
        );
        if (hd.trangThai === 'DA_CHAM_DUT') {
          cacCanhBao.push(`Ngày chấm dứt hợp đồng ${hd.maHopDong} đã đổi từ ${hd.ngayKetThuc} về ${ngayChamDut} theo ngày nghỉ việc`);
        }
        // C3.3 & Lỗi 2 (rà soát đợt 2): cảnh báo bảng lương từ tháng chứa ngày chấm dứt đến hết hạn cũ
        const canhBaoLuong = await luongService.canhBaoBangLuongAnhHuong(id, ngayChamDut, hd.ngayKetThuc, ketNoi);
        if (canhBaoLuong && !cacCanhBao.includes(canhBaoLuong)) cacCanhBao.push(canhBaoLuong);
      }
      // D1 & TH-H-09: tự hủy đơn nghỉ CHO_DUYET có ngày sau ngày nghỉ việc (hôm nay), mỗi đơn một dòng nhật ký;
      // đơn trước hoặc đúng ngày nghỉ việc giữ CHO_DUYET (vẫn duyệt được) và được báo là còn treo
      const donDaHuy = await nghiPhepRepository.huyDonChoDuyetCuaNhanVien(id, 'Nhân viên nghỉ việc', ketNoi, homNay);
      for (const maDon of donDaHuy) {
        await themNhatKy(
          nguoiDung.nguoiDungId,
          'TU_DONG_HUY_DON_NGHI_PHEP',
          diaChiIP,
          `${maDon} (${hoSo.maNhanVien}): Nhân viên nghỉ việc`,
          ketNoi,
        );
      }
      if (donDaHuy.length > 0) cacCanhBao.push(`Đã tự động hủy ${donDaHuy.length} đơn nghỉ phép có ngày sau ngày nghỉ việc`);
      const soDonConTreo = await nghiPhepRepository.demDonChoDuyetCuaNhanVien(id, ketNoi);
      if (soDonConTreo > 0) cacCanhBao.push(`Còn ${soDonConTreo} đơn nghỉ phép chờ duyệt (trước hoặc đúng ngày nghỉ việc) cần xử lý`);
      // D1: Tự động chuyển phiếu KPI CHO_DUYET thuộc kỳ đang mở về BAN_NHAP để không chặn đóng kỳ cả công ty
      const soPhieuKpi = await kpiRepository.chuyenPhieuChoDuyetVeNhapKhiNghiViec(
        id,
        'Tự động chuyển về bản nháp do nhân viên nghỉ việc',
        ketNoi,
      );
      if (soPhieuKpi > 0) cacCanhBao.push(`Đã chuyển ${soPhieuKpi} phiếu KPI chờ duyệt về bản nháp`);
      // D1: Đếm yêu cầu điều chỉnh công / đề xuất KTKL còn tồn cần HR/Quản lý xử lý quyết toán
      const soDieuChinh = await chamCongRepository.demYeuCauChoDuyetCuaNhanVien(id, ketNoi);
      const soDeXuat = await khenThuongKyLuatRepository.demDeXuatDangXuLyCuaNhanVien(id, ketNoi);
      if (soDieuChinh > 0) cacCanhBao.push(`Còn ${soDieuChinh} yêu cầu điều chỉnh công chờ duyệt cần xử lý`);
      if (soDeXuat > 0) cacCanhBao.push(`Còn ${soDeXuat} đề xuất KTKL đang chờ xử lý/ký`);
      // Q4: đơn đã duyệt không tự hủy/hoàn quỹ; lương không sai vì đã cắt theo ngày kết thúc hợp đồng
      const soDonDaDuyet = await nghiPhepRepository.demDonDaDuyetSauNgay(id, homNay, ketNoi);
      if (soDonDaDuyet > 0) cacCanhBao.push(`Còn ${soDonDaDuyet} đơn nghỉ phép đã duyệt có ngày nghỉ sau hôm nay`);
    }
    // Q3: đơn chờ duyệt của người tạm nghỉ vẫn được duyệt/từ chối bình thường, chỉ nhắc HR
    if (trangThaiLamViec === 'TAM_NGHI') {
      const soDonCho = await nghiPhepRepository.demDonChoDuyetCuaNhanVien(id, ketNoi);
      if (soDonCho > 0) cacCanhBao.push(`Còn ${soDonCho} đơn nghỉ phép chờ duyệt cần xử lý`);
    }
    // Q2: thử việc đạt thì phải giao kết hợp đồng lao động (BLLĐ 2019 Điều 27)
    if (trangThaiLamViec === 'CHINH_THUC') {
      const homNay = ngayHomNay();
      // Kể cả hợp đồng đã chấm dứt mà ngày chấm dứt chưa tới (khớp mục chuông CHO_CHUYEN_CHINH_THUC)
      const coHopDongChinhThuc = (await hopDongRepository.layChuoiHopDong(id, ketNoi)).some(
        (hd) => hd.loaiHopDong !== 'THU_VIEC' && (!hd.ngayKetThuc || hd.ngayKetThuc >= homNay),
      );
      if (!coHopDongChinhThuc) cacCanhBao.push('Nhân viên chưa có hợp đồng lao động chính thức, cần lập hợp đồng');
    }
    const chiTiet = chiTietDoiTrangThaiLamViec(hoSo.maNhanVien, trangThaiCu, trangThaiLamViec, lyDo ? `. Lý do: ${lyDo}` : '');
    await themNhatKy(nguoiDung.nguoiDungId, HANH_DONG_DOI_TRANG_THAI_LAM_VIEC, diaChiIP, chiTiet, ketNoi);
    return cacCanhBao.join('. ');
  }, docTruocHoSo(id));
  const hoSoMoi = await layHoSoKemQuanLy(id);
  return canhBao ? { ...hoSoMoi, canhBao } : hoSoMoi;
}

// Điều chuyển sang vị trí khác (đổi chucDanhPhongBanId)
async function dieuChuyen(nguoiDung, id, { chucDanhPhongBanId, lyDo: lyDoGoc }, diaChiIP) {
  chanTuSua(nguoiDung, id);
  const lyDo = lyDoGoc?.trim();
  const viTriMoiId = Number(chucDanhPhongBanId);
  const canhBao = await chayTransaction(
    async (ketNoi, truoc) => {
      const hoSo = await khoaPhongBanRoiHoSo(id, viTriMoiId, truoc, ketNoi);
      // Người đã nghỉ việc vẫn được điều chuyển: để tái tuyển khi vị trí cũ đã đủ định biên hoặc đã ngừng
      // (kiemTraViTriTrong vẫn kiểm tra vị trí đích đang áp dụng và còn chỗ)
      if (hoSo.chucDanhPhongBanId === viTriMoiId) {
        throw new LoiUngDung(400, 'Nhân viên đang ở vị trí này');
      }
      const viTriMoi = await kiemTraViTriTrong(viTriMoiId, truoc.phongBanDichId, id, ketNoi);
      // Trưởng bộ phận rời phòng ban mình phụ trách sẽ làm sai phạm vi quanLy -> phải bổ nhiệm người khác trước
      // Lỗi 4 (rà soát đợt 2): chỉ kiểm tra khi thực sự chuyển sang phòng ban khác, không chặn đổi chức danh trong cùng phòng
      // Q6: trưởng kiêm nhiệm phòng khác vẫn giữ kiêm nhiệm sau khi điều chuyển nên không bị chặn
      if (viTriMoi.phongBanId !== hoSo.phongBanId) {
        await chanNeuLaTruongBoPhan(id, hoSo.phongBanId, ketNoi);
      }

      await nhanVienRepository.capNhat(id, { chucDanhPhongBanId: viTriMoiId }, ketNoi);
      const chiTiet = `${hoSo.maNhanVien}: ${hoSo.tenChucDanh} - ${hoSo.tenPhongBan} -> ${viTriMoi.tenChucDanh} - ${viTriMoi.tenPhongBan}${lyDo ? `. Lý do: ${lyDo}` : ''}`;
      await themNhatKy(nguoiDung.nguoiDungId, 'DIEU_CHUYEN_NHAN_VIEN', diaChiIP, chiTiet, ketNoi);
      // TH-H-03 (chốt 2026-12-23): quyền đánh giá đi theo phòng hiện tại (kpiService đọc cdpb.phongBanId lúc truy vấn);
      // phiếu nháp chưa gửi của kỳ đang mở được giữ lại nhưng đổi sang chỉ tiêu của vị trí mới.
      // Phiếu đã gửi (CHO_DUYET/DA_DUYET) giữ nguyên chỉ tiêu cũ vì đã có điểm tự chấm.
      const cacPhieuNhap = await kpiRepository.khoaPhieuNhapKyMoCuaNhanVien(id, ketNoi);
      if (!cacPhieuNhap.length) return '';
      const chiTieuMoi = await kpiRepository.layChiTieuChoViTri(viTriMoiId, ketNoi);
      if (!chiTieuMoi.length) {
        return `Vị trí mới chưa có chỉ tiêu KPI nên ${cacPhieuNhap.length} phiếu KPI nháp vẫn giữ chỉ tiêu cũ`;
      }
      let soDiemMat = 0;
      for (const phieu of cacPhieuNhap) {
        soDiemMat += await kpiRepository.xoaChiTietPhieu(phieu.id, ketNoi);
        await kpiRepository.themChiTietPhieu(phieu.id, chiTieuMoi, ketNoi);
        await themNhatKy(
          nguoiDung.nguoiDungId,
          'DOI_CHI_TIEU_PHIEU_KPI',
          diaChiIP,
          `${phieu.tenKyDanhGia}: ${hoSo.maNhanVien} đổi sang chỉ tiêu vị trí ${viTriMoi.tenChucDanh} - ${viTriMoi.tenPhongBan} (điều chuyển)`,
          ketNoi,
        );
      }
      const ghiChuDiem = soDiemMat ? `; ${soDiemMat} điểm tự chấm nháp theo chỉ tiêu cũ đã bị xóa, nhân viên cần tự chấm lại` : '';
      return `Đã đổi ${cacPhieuNhap.length} phiếu KPI nháp sang chỉ tiêu của vị trí mới, trưởng phòng mới tiếp tục đánh giá${ghiChuDiem}`;
    },
    docTruocHoSo(id, viTriMoiId),
  );
  const hoSoMoi = await layHoSoKemQuanLy(id);
  return canhBao ? { ...hoSoMoi, canhBao } : hoSoMoi;
}

// ===================== Xuất Excel danh sách nhân viên =====================
const SO_DONG_XUAT_TOI_DA = 5000;
const NHAN_GIOI_TINH = { NAM: 'Nam', NU: 'Nữ', KHAC: 'Khác' };
const NHAN_TRANG_THAI = { THU_VIEC: 'Thử việc', CHINH_THUC: 'Chính thức', TAM_NGHI: 'Tạm nghỉ', DA_NGHI_VIEC: 'Đã nghỉ việc' };
const TIEU_DE_CO_BAN = [
  'Mã NV',
  'Họ và tên',
  'Giới tính',
  'Ngày sinh',
  'Số điện thoại',
  'Địa chỉ',
  'Mã phòng ban',
  'Phòng ban',
  'Chức danh',
  'Ngày vào làm',
  'Trạng thái',
];
const TIEU_DE_NGAN_HANG = ['Số tài khoản ngân hàng', 'Ngân hàng'];
const SO_KY_TU_TU_KHOA_NHAT_KY = 100;

// 'YYYY-MM-DD' (dateStrings) -> 'DD/MM/YYYY'
const dinhDangNgay = (ngay) => (ngay ? String(ngay).slice(0, 10).split('-').reverse().join('/') : '');
const haiSo = (n) => String(n).padStart(2, '0');

// HR/giamDoc toàn công ty, kèm cột ngân hàng; quanLy phòng mình phụ trách + phòng con, ẩn ngân hàng (quy tắc 6).
// Xuất dữ liệu cá nhân hàng loạt -> luôn ghi nhật ký để truy vết.
async function xuatExcel(nguoiDung, boLoc, diaChiIP) {
  const kemNganHang = xemToanCongTy(nguoiDung.vaiTro);
  const phamViPhongBanIds = kemNganHang ? null : await phongBanRepository.layPhongBanQuanLy(nguoiDung.nhanVienId ?? 0);
  const dong = await nhanVienRepository.layDanhSachXuat({ ...boLoc, phamViPhongBanIds, kemNganHang, gioiHan: SO_DONG_XUAT_TOI_DA + 1 });
  if (dong.length > SO_DONG_XUAT_TOI_DA) {
    throw new LoiUngDung(400, `Kết quả vượt ${SO_DONG_XUAT_TOI_DA} nhân viên, vui lòng thu hẹp bộ lọc`);
  }
  const tieuDe = kemNganHang ? [...TIEU_DE_CO_BAN, ...TIEU_DE_NGAN_HANG] : TIEU_DE_CO_BAN;
  const cacDong = dong.map((nv) => {
    const coBan = [
      nv.maNhanVien,
      nv.hoVaTen,
      NHAN_GIOI_TINH[nv.gioiTinh] ?? nv.gioiTinh,
      dinhDangNgay(nv.ngaySinh),
      chuoiSo(nv.soDienThoai),
      nv.diaChi,
      nv.maPhongBan,
      nv.tenPhongBan,
      nv.tenChucDanh,
      dinhDangNgay(nv.ngayVaoLam),
      NHAN_TRANG_THAI[nv.trangThaiLamViec] ?? nv.trangThaiLamViec,
    ];
    return kemNganHang ? [...coBan, chuoiSo(nv.soTaiKhoanNganHang), nv.tenNganHang] : coBan;
  });

  const moTaLoc = [
    boLoc.tuKhoa && `tuKhoa=${boLoc.tuKhoa.slice(0, SO_KY_TU_TU_KHOA_NHAT_KY)}`,
    boLoc.phongBanId && `phongBanId=${boLoc.phongBanId}`,
    boLoc.trangThaiLamViec?.length && `trangThai=${boLoc.trangThaiLamViec.join(',')}`,
  ].filter(Boolean);
  await themNhatKy(
    nguoiDung.nguoiDungId,
    'XUAT_EXCEL_NHAN_VIEN',
    diaChiIP,
    `${dong.length} dòng; lọc: ${moTaLoc.join('; ') || 'không'}; kèm ngân hàng: ${kemNganHang ? 'có' : 'không'}`,
  );

  const luc = new Date();
  const ngayGio = `${luc.getFullYear()}${haiSo(luc.getMonth() + 1)}${haiSo(luc.getDate())}_${haiSo(luc.getHours())}${haiSo(luc.getMinutes())}`;
  return { tenFile: `DanhSachNhanVien_${ngayGio}.csv`, noiDung: taoNoiDungCsv(tieuDe, cacDong), soDong: dong.length };
}

module.exports = {
  TRANG_THAI_LAM_VIEC,
  SO_DONG_XUAT_TOI_DA,
  xuatExcel,
  layDanhSach,
  layChiTiet,
  layHoSoCuaToi,
  themNhanVien,
  capNhatHoSoCuaToi,
  capNhatHoSo,
  doiTrangThai,
  dieuChuyen,
};

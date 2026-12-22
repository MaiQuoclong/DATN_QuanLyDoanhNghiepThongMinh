const LoiUngDung = require('../utils/LoiUngDung');
const doiLoiTrungTaiKhoan = require('../utils/loiTrungTaiKhoan');
const { chayTransaction } = require('../config/ketNoiCsdl');
const nguoiDungRepository = require('../repositories/nguoiDungRepository');
const phongBanRepository = require('../repositories/phongBanRepository');
const nhanVienRepository = require('../repositories/nhanVienRepository');
const { themNhatKy, layDanhSachNhatKy, demDangNhapThatBaiGanDay } = require('../repositories/nhatKyRepository');
const { taoMatKhauTam, bamMatKhau, TIEN_TO_MAT_KHAU_TAM_ADMIN_TAO } = require('../utils/matKhauTam');
const { TRANG_THAI_TAI_KHOAN } = require('../utils/trangThai');

const MA_VAI_TRO = ['Admin', 'giamDoc', 'quanLy', 'HR', 'nhanVien'];
// HR chỉ cấp mật khẩu tạm cho tài khoản không có các vai trò này (docs/phan-quyen.md quy tắc 9)
const VAI_TRO_CAP_CAO = ['Admin', 'giamDoc', 'HR'];
// C2.1 (SoD): Tài khoản độc lập do Admin tạo không được gán trực tiếp vai trò xem lương/hợp đồng (tránh Admin tạo tài khoản ảo lách SoD)
const VAI_TRO_CAM_TAO_DOC_LAP = ['giamDoc', 'HR'];
// Nhật ký nhạy cảm về lương/hợp đồng/KTKL: Admin thuần (không có giamDoc/HR) không được thấy chi tiết số tiền/nội dung
const HANH_DONG_NHAY_CAM_CHI_TIET = new Set([
  'SUA_PHIEU_LUONG',
  'LAP_BANG_LUONG',
  'TINH_LAI_BANG_LUONG',
  'TRA_LAI_BANG_LUONG',
  'THU_HOI_BANG_LUONG',
  'TINH_LAI_BANG_LUONG_KTKL',
  'TINH_LAI_BANG_LUONG_KPI',
  'XUAT_EXCEL_BANG_LUONG',
  'TAO_DE_XUAT_KTKL',
  'SUA_DE_XUAT_KTKL',
  'XOA_DE_XUAT_KTKL',
  'TU_CHOI_DE_XUAT_KTKL',
  'THU_HOI_DE_XUAT_KTKL',
  'TRA_LAI_DE_XUAT_KTKL',
  'KY_QUYET_DINH_KTKL',
  'LAP_QUYET_DINH_KTKL',
  'HUY_QUYET_DINH_KTKL',
  'TRINH_KY_KTKL',
  'THEM_HOP_DONG',
  'GIA_HAN_HOP_DONG',
  'DIEU_CHINH_HOP_DONG',
  'CHAM_DUT_HOP_DONG',
  // Câu hỏi + SQL Báo cáo AI của HR/giamDoc có thể chứa tên, lương (rà soát kịch bản TK-B-08)
  'AI_TEXT_TO_SQL',
]);

function chanTuThaoTac(nguoiDung, nguoiDungId, thongBao) {
  if (nguoiDung.nguoiDungId === nguoiDungId) throw new LoiUngDung(403, thongBao);
}

// Giữ thứ tự khóa phongban -> nhanvien -> nguoidung (giống bổ nhiệm, đổi trạng thái lao động) để tránh deadlock:
// đọc hồ sơ liên kết trước transaction (docTruocTaiKhoan), khóa phòng ban hiện tại + phòng đang làm trưởng, rồi nhân viên, rồi tài khoản.
const docTruocTaiKhoan = (nguoiDungId) => async (ketNoi) => {
  const hoSo = await nguoiDungRepository.layHoSoLienKet(nguoiDungId, ketNoi);
  return { hoSo, phongLamTruong: hoSo ? await phongBanRepository.layIdPhongBanLamTruong(hoSo.nhanVienId, ketNoi) : [] };
};

async function khoaTaiKhoanHoacLoi(nguoiDungId, { hoSo, phongLamTruong }, ketNoi) {
  if (hoSo) {
    await phongBanRepository.khoaCacPhongBan([hoSo.phongBanId, ...phongLamTruong], ketNoi);
    await nhanVienRepository.khoaNhanVien(hoSo.nhanVienId, ketNoi);
    const sauKhiKhoa = await nhanVienRepository.layTheoId(hoSo.nhanVienId, ketNoi);
    if (sauKhiKhoa && sauKhiKhoa.phongBanId !== hoSo.phongBanId) {
      throw new LoiUngDung(409, 'Nhân viên vừa được điều chuyển, vui lòng tải lại và thử lại');
    }
  }
  const taiKhoan = await nguoiDungRepository.khoaTaiKhoan(nguoiDungId, ketNoi);
  if (!taiKhoan) throw new LoiUngDung(404, 'Không tìm thấy tài khoản');
  return taiKhoan;
}

// Hệ thống luôn phải còn ít nhất 1 Admin hoạt động, nếu không sẽ không ai quản trị được tài khoản
async function chanMatAdminCuoiCung(ketNoi) {
  if ((await nguoiDungRepository.demAdminHoatDong(ketNoi)) <= 1) {
    throw new LoiUngDung(409, 'Không thể thực hiện: hệ thống phải còn ít nhất một Admin đang hoạt động');
  }
}

async function layDanhSachTaiKhoan(boLoc) {
  const { trang, kichThuoc } = boLoc;
  const { items, tongSo } = await nguoiDungRepository.layDanhSachTaiKhoan(boLoc);
  return {
    items: items.map(({ dsVaiTro, ...taiKhoan }) => ({ ...taiKhoan, vaiTro: dsVaiTro ? dsVaiTro.split(',') : [] })),
    phanTrang: { trang, kichThuoc, tongSo },
  };
}

function layDanhSachVaiTro() {
  return nguoiDungRepository.layTatCaVaiTro();
}

// Cấp mật khẩu tạm: Admin cho mọi tài khoản, HR chỉ cho tài khoản không có vai trò cấp cao.
// Ghi RESET_MAT_KHAU_TAM theo người bị reset -> bắt buộc đổi ở lần đăng nhập tới, hết hạn sau 24 giờ,
// đồng thời là mốc thu hồi mọi token cũ của người đó.
async function datLaiMatKhau(nguoiDung, nguoiDungId, diaChiIP) {
  chanTuThaoTac(nguoiDung, nguoiDungId, 'Không tự cấp mật khẩu tạm cho mình, hãy dùng chức năng đổi mật khẩu');
  const matKhauTam = taoMatKhauTam();
  const matKhauMaHoa = await bamMatKhau(matKhauTam);

  const taiKhoan = await chayTransaction(async (ketNoi, truoc) => {
    const tk = await khoaTaiKhoanHoacLoi(nguoiDungId, truoc, ketNoi);
    // Kiểm tra quyền trên tài khoản đích TRƯỚC trạng thái: HR không dò được tài khoản cấp cao đang khóa (TK-B-03)
    if (!nguoiDung.vaiTro.includes('Admin')) {
      const vaiTroDich = await nguoiDungRepository.layDanhSachVaiTro(nguoiDungId, ketNoi);
      if (vaiTroDich.some((vt) => VAI_TRO_CAP_CAO.includes(vt))) {
        throw new LoiUngDung(403, 'HR chỉ được cấp mật khẩu tạm cho tài khoản nhân viên/quản lý, hãy liên hệ Admin');
      }
    }
    if (tk.trangThai === 'KHOA') {
      throw new LoiUngDung(409, 'Tài khoản đang bị khóa, cần mở khóa trước khi cấp mật khẩu tạm');
    }
    if (tk.trangThaiLamViec === 'DA_NGHI_VIEC') {
      throw new LoiUngDung(409, 'Nhân viên đã nghỉ việc, không thể cấp mật khẩu tạm');
    }
    await nguoiDungRepository.capNhatMatKhau(nguoiDungId, matKhauMaHoa, ketNoi);
    await themNhatKy(nguoiDungId, 'RESET_MAT_KHAU_TAM', diaChiIP, `Cấp bởi nguoiDungId=${nguoiDung.nguoiDungId}`, ketNoi);
    await themNhatKy(nguoiDung.nguoiDungId, 'CAP_MAT_KHAU_TAM', diaChiIP, `Cho tài khoản ${tk.tenDangNhap}`, ketNoi);
    return tk;
  }, docTruocTaiKhoan(nguoiDungId));

  return {
    tenDangNhap: taiKhoan.tenDangNhap,
    matKhauTam, // chỉ trả một lần để bàn giao; hệ thống không lưu mật khẩu gốc
    trangThai: taiKhoan.trangThai,
  };
}

// Admin khóa tài khoản (vd. nghi lộ mật khẩu). Ghi theo người bị khóa: là mốc thu hồi token
// và giúp luồng tái tuyển không tự mở khóa (xem nhanVienService.doiTrangThai).
async function khoaTaiKhoan(nguoiDung, nguoiDungId, lyDo, diaChiIP) {
  chanTuThaoTac(nguoiDung, nguoiDungId, 'Không thể tự khóa tài khoản của mình');
  await chayTransaction(async (ketNoi, truoc) => {
    const tk = await khoaTaiKhoanHoacLoi(nguoiDungId, truoc, ketNoi);
    if (tk.trangThai === 'KHOA') throw new LoiUngDung(400, 'Tài khoản đã bị khóa');
    const vaiTroDich = await nguoiDungRepository.layDanhSachVaiTro(nguoiDungId, ketNoi);
    if (vaiTroDich.includes('Admin')) await chanMatAdminCuoiCung(ketNoi);
    await nguoiDungRepository.capNhatTrangThai(nguoiDungId, 'KHOA', ketNoi);
    const chiTiet = `Bởi nguoiDungId=${nguoiDung.nguoiDungId}${lyDo ? `. Lý do: ${lyDo}` : ''}`;
    await themNhatKy(nguoiDungId, 'KHOA_TAI_KHOAN', diaChiIP, chiTiet, ketNoi);
  }, docTruocTaiKhoan(nguoiDungId));
  return layTaiKhoan(nguoiDungId);
}

async function moKhoaTaiKhoan(nguoiDung, nguoiDungId, lyDo, diaChiIP) {
  chanTuThaoTac(nguoiDung, nguoiDungId, 'Không thể tự mở khóa tài khoản của mình');
  await chayTransaction(async (ketNoi, truoc) => {
    const tk = await khoaTaiKhoanHoacLoi(nguoiDungId, truoc, ketNoi);
    // Lỗi 3 (rà soát đợt 2): cho phép Admin mở khóa tạm 15 phút (khi đăng nhập sai >= 10 lần) mà không phải reset mật khẩu
    if (tk.trangThai !== 'KHOA') {
      const { soLanSai } = await demDangNhapThatBaiGanDay(nguoiDungId, 15, ketNoi);
      if (soLanSai < 10) throw new LoiUngDung(400, 'Tài khoản đang hoạt động');
      const chiTiet = `Mở khóa tạm bởi nguoiDungId=${nguoiDung.nguoiDungId}${lyDo ? `. Lý do: ${lyDo}` : ''}`;
      await themNhatKy(nguoiDungId, 'MO_KHOA_TAI_KHOAN', diaChiIP, chiTiet, ketNoi);
      return;
    }
    // Người đã nghỉ việc phải được HR cho quay lại làm việc (kiểm tra định biên) thay vì mở khóa trực tiếp
    if (tk.trangThaiLamViec === 'DA_NGHI_VIEC') {
      throw new LoiUngDung(409, 'Nhân viên đã nghỉ việc, HR cần chuyển trạng thái quay lại làm việc trước');
    }
    await nguoiDungRepository.capNhatTrangThai(nguoiDungId, 'DANG_HOAT_DONG', ketNoi);
    const chiTiet = `Bởi nguoiDungId=${nguoiDung.nguoiDungId}${lyDo ? `. Lý do: ${lyDo}` : ''}`;
    await themNhatKy(nguoiDungId, 'MO_KHOA_TAI_KHOAN', diaChiIP, chiTiet, ketNoi);
  }, docTruocTaiKhoan(nguoiDungId));
  return layTaiKhoan(nguoiDungId);
}

// Gán lại toàn bộ vai trò. Ai có hồ sơ nhân viên luôn giữ vai trò nhanVien (quy tắc 3).
async function capNhatVaiTro(nguoiDung, nguoiDungId, dsVaiTro, diaChiIP) {
  if (!Array.isArray(dsVaiTro) || dsVaiTro.some((vt) => !MA_VAI_TRO.includes(vt))) {
    throw new LoiUngDung(400, `Vai trò phải là mảng gồm các giá trị: ${MA_VAI_TRO.join(', ')}`);
  }
  const vaiTroMoi = new Set(dsVaiTro);

  await chayTransaction(async (ketNoi, truoc) => {
    const tk = await khoaTaiKhoanHoacLoi(nguoiDungId, truoc, ketNoi);
    if (tk.nhanVienId) vaiTroMoi.add('nhanVien');
    if (vaiTroMoi.size === 0) throw new LoiUngDung(400, 'Tài khoản phải có ít nhất một vai trò');

    const vaiTroCu = await nguoiDungRepository.layDanhSachVaiTro(nguoiDungId, ketNoi);
    // Admin không tự cấp thêm vai trò cho mình (tránh tự mở quyền xem lương/hợp đồng), chỉ được giữ hoặc bớt.
    // Bỏ qua 'nhanVien' tự động giữ cho tài khoản có hồ sơ để Admin vẫn có thể gỡ bớt vai trò khác của mình.
    const tuCapThem = [...vaiTroMoi].some((vt) => !vaiTroCu.includes(vt) && !(tk.nhanVienId && vt === 'nhanVien'));
    if (nguoiDung.nguoiDungId === nguoiDungId && tuCapThem) {
      throw new LoiUngDung(403, 'Không được tự cấp thêm vai trò cho chính mình');
    }
    // C2.1 (SoD): chặn lách 2 bước (tạo tài khoản độc lập rồi gán thêm giamDoc/HR)
    const themVaiTroCamDocLap = [...vaiTroMoi].some((vt) => !vaiTroCu.includes(vt) && VAI_TRO_CAM_TAO_DOC_LAP.includes(vt));
    if (!tk.nhanVienId && themVaiTroCamDocLap) {
      throw new LoiUngDung(
        403,
        'Không được gán vai trò Giám đốc hoặc Nhân sự cho tài khoản độc lập chưa có hồ sơ nhân viên (nguyên tắc tách bạch nhiệm vụ)',
      );
    }
    if (vaiTroCu.includes('Admin') && !vaiTroMoi.has('Admin')) {
      if (nguoiDung.nguoiDungId === nguoiDungId) throw new LoiUngDung(403, 'Không thể tự gỡ vai trò Admin của mình');
      if (tk.trangThai === 'DANG_HOAT_DONG') await chanMatAdminCuoiCung(ketNoi);
    }

    // Trưởng bộ phận cần quanLy (hoặc giamDoc) để dùng API phạm vi phòng mình: phải được giamDoc miễn nhiệm trước
    const matQuyenQuanLy =
      (vaiTroCu.includes('quanLy') || vaiTroCu.includes('giamDoc')) && !vaiTroMoi.has('quanLy') && !vaiTroMoi.has('giamDoc');
    if (matQuyenQuanLy && tk.nhanVienId) {
      const phongLamTruong = await phongBanRepository.layPhongBanLamTruong(tk.nhanVienId, ketNoi);
      if (phongLamTruong.length) {
        throw new LoiUngDung(
          409,
          `Tài khoản đang là trưởng bộ phận ${phongLamTruong.map((p) => p.tenPhongBan).join(', ')}, cần giamDoc miễn nhiệm trước khi gỡ quanLy`,
        );
      }
    }

    const ds = [...vaiTroMoi];
    if ((await nguoiDungRepository.thayVaiTro(nguoiDungId, ds, ketNoi)) !== ds.length) {
      throw new Error('Số vai trò gán được không khớp bảng vaitro');
    }
    const chiTiet = `${tk.tenDangNhap}: ${vaiTroCu.join(',') || 'trống'} -> ${ds.join(',')}`;
    await themNhatKy(nguoiDung.nguoiDungId, 'PHAN_QUYEN', diaChiIP, chiTiet, ketNoi);
    // Ghi theo người bị tác động: đánh dấu vai trò do Admin quyết định -> luồng miễn nhiệm không tự gỡ quanLy.
    // Chỉ ghi khi Admin thực sự thêm/gỡ quanLy, đổi vai trò khác không làm mất cơ chế tự gỡ khi miễn nhiệm.
    if (vaiTroCu.includes('quanLy') !== vaiTroMoi.has('quanLy'))
      await themNhatKy(nguoiDungId, 'DUOC_PHAN_QUYEN', diaChiIP, `${ds.join(',')} bởi nguoiDungId=${nguoiDung.nguoiDungId}`, ketNoi);
  }, docTruocTaiKhoan(nguoiDungId));
  return layTaiKhoan(nguoiDungId);
}

async function layTaiKhoan(nguoiDungId) {
  const [thongTin, vaiTro] = await Promise.all([
    nguoiDungRepository.layThongTin(nguoiDungId),
    nguoiDungRepository.layDanhSachVaiTro(nguoiDungId),
  ]);
  if (!thongTin) throw new LoiUngDung(404, 'Không tìm thấy tài khoản');
  return { ...thongTin, vaiTro };
}

async function layNhatKy(nguoiDung, boLoc) {
  const { trang, kichThuoc } = boLoc;
  // Route cho Admin, giamDoc. Nhánh HR KHÔNG thừa (rà soát F12): tài khoản kiêm Admin + HR vào được route và được xem
  // chi tiết như HR; chỉ Admin thuần (không giamDoc/HR) bị ẩn phần nhạy cảm.
  const xemChiTietNhayCam = nguoiDung?.vaiTro?.includes('giamDoc') || nguoiDung?.vaiTro?.includes('HR');
  const { items, tongSo } = await layDanhSachNhatKy({ ...boLoc, timChiTiet: Boolean(xemChiTietNhayCam) });
  const ketQuaItems = xemChiTietNhayCam
    ? items
    : items.map((dong) =>
        HANH_DONG_NHAY_CAM_CHI_TIET.has(dong.hanhDong) && dong.chiTiet ? { ...dong, chiTiet: '(Ẩn chi tiết nhạy cảm)' } : dong,
      );
  return { items: ketQuaItems, phanTrang: { trang, kichThuoc, tongSo } };
}

const EMAIL_HOP_LE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEN_DANG_NHAP_HOP_LE = /^[a-zA-Z0-9._-]{3,50}$/;

// H5 & Lỗi 1 (rà soát đợt 2): Admin tạo tài khoản độc lập, chuẩn hóa tên đăng nhập chữ thường đồng nhất với nhanVienService
async function taoTaiKhoan(nguoiDung, body, diaChiIP) {
  const tenDangNhap = typeof body?.tenDangNhap === 'string' ? body.tenDangNhap.trim().toLowerCase() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!TEN_DANG_NHAP_HOP_LE.test(tenDangNhap)) {
    throw new LoiUngDung(400, 'Tên đăng nhập gồm 3-50 ký tự chữ, số hoặc dấu . _ -');
  }
  if (!EMAIL_HOP_LE.test(email) || email.length > 100) {
    throw new LoiUngDung(400, 'Email không hợp lệ');
  }
  const dsVaiTro = Array.isArray(body?.vaiTro) ? [...new Set(body.vaiTro)] : [];
  if (!dsVaiTro.length || dsVaiTro.some((vt) => !MA_VAI_TRO.includes(vt))) {
    throw new LoiUngDung(400, `Vai trò phải là mảng không rỗng gồm các giá trị: ${MA_VAI_TRO.join(', ')}`);
  }
  if (dsVaiTro.some((vt) => VAI_TRO_CAM_TAO_DOC_LAP.includes(vt))) {
    throw new LoiUngDung(
      403,
      'Không được tạo tài khoản độc lập mang vai trò Giám đốc hoặc Nhân sự (nguyên tắc tách bạch nhiệm vụ); hãy tạo hồ sơ nhân viên trước rồi phân quyền',
    );
  }

  const matKhauTam = taoMatKhauTam();
  const matKhauMaHoa = await bamMatKhau(matKhauTam);

  const idMoi = await chayTransaction(async (ketNoi) => {
    const trung = await nguoiDungRepository.timTheoTenHoacEmail(tenDangNhap, email, ketNoi);
    if (trung) {
      throw new LoiUngDung(409, trung.tenDangNhap.toLowerCase() === tenDangNhap ? 'Tên đăng nhập đã tồn tại' : 'Email đã được sử dụng');
    }
    const nguoiDungMoiId = await nguoiDungRepository.themNguoiDung({ tenDangNhap, email, matKhauMaHoa }, ketNoi).catch(doiLoiTrungTaiKhoan);
    if ((await nguoiDungRepository.thayVaiTro(nguoiDungMoiId, dsVaiTro, ketNoi)) !== dsVaiTro.length) {
      throw new Error('Số vai trò gán được không khớp bảng vaitro');
    }
    await themNhatKy(nguoiDungMoiId, 'RESET_MAT_KHAU_TAM', diaChiIP, `${TIEN_TO_MAT_KHAU_TAM_ADMIN_TAO} ${tenDangNhap}`, ketNoi);
    await themNhatKy(nguoiDung.nguoiDungId, 'TAO_TAI_KHOAN', diaChiIP, `${tenDangNhap} (${dsVaiTro.join(',')})`, ketNoi);
    return nguoiDungMoiId;
  });

  return {
    taiKhoan: await layTaiKhoan(idMoi),
    matKhauTam,
  };
}

// H5: Admin sửa email tài khoản
async function suaTaiKhoan(nguoiDung, nguoiDungId, body, diaChiIP) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!EMAIL_HOP_LE.test(email) || email.length > 100) {
    throw new LoiUngDung(400, 'Email không hợp lệ');
  }
  await chayTransaction(async (ketNoi, truoc) => {
    const tk = await khoaTaiKhoanHoacLoi(nguoiDungId, truoc, ketNoi);
    // Lỗi 5 (rà soát đợt 2): bỏ qua no-op update nếu email không thay đổi, tránh ghi nhật ký thừa
    if ((tk.email || '').toLowerCase() === email) return;
    const trung = await nguoiDungRepository.timEmailTrungKhacId(email, nguoiDungId, ketNoi);
    if (trung) throw new LoiUngDung(409, 'Email đã được sử dụng bởi tài khoản khác');
    await nguoiDungRepository.capNhatEmail(nguoiDungId, email, ketNoi).catch(doiLoiTrungTaiKhoan);
    await themNhatKy(nguoiDung.nguoiDungId, 'SUA_TAI_KHOAN', diaChiIP, `${tk.tenDangNhap}: cập nhật email -> ${email}`, ketNoi);
  }, docTruocTaiKhoan(nguoiDungId));
  return layTaiKhoan(nguoiDungId);
}

module.exports = {
  MA_VAI_TRO,
  TRANG_THAI_TAI_KHOAN,
  layDanhSachTaiKhoan,
  layDanhSachVaiTro,
  taoTaiKhoan,
  suaTaiKhoan,
  datLaiMatKhau,
  khoaTaiKhoan,
  moKhoaTaiKhoan,
  capNhatVaiTro,
  layTaiKhoan,
  layNhatKy,
};

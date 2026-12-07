import { LayoutGrid, Users, Clock, CalendarDays, Wallet, Target, Award, ShieldCheck, Bot } from 'lucide-react';

const TAT_CA = ['Admin', 'giamDoc', 'quanLy', 'HR', 'nhanVien'];
const QUAN_LY_NHAN_SU = ['giamDoc', 'quanLy', 'HR'];

// Menu thanh icon + tab con trên thanh trên cùng, theo docs/phan-quyen.md.
// vaiTro của tab mặc định bằng vaiTro của module. Tab có duongDan '' là trang index của module.
// Đây chỉ là lớp giao diện, backend vẫn kiểm tra quyền và phạm vi dữ liệu.
const danhSachMenu = [
  { duongDan: '/', ten: 'Tổng quan', bieuTuong: LayoutGrid, vaiTro: TAT_CA },
  {
    duongDan: '/nhanSu',
    ten: 'Nhân sự',
    bieuTuong: Users,
    vaiTro: TAT_CA,
    tab: [
      { duongDan: '', ten: 'Hồ sơ của tôi' },
      { duongDan: 'danhSach', ten: 'Nhân viên', vaiTro: QUAN_LY_NHAN_SU },
      // quanLy không xem hợp đồng người khác; ai có vai trò nhanVien vẫn xem hợp đồng của mình
      { duongDan: 'hopDong', ten: 'Hợp đồng', vaiTro: ['Admin', 'giamDoc', 'HR', 'nhanVien'] },
      { duongDan: 'phongBan', ten: 'Phòng ban' },
    ],
  },
  {
    duongDan: '/chamCong',
    ten: 'Chấm công',
    bieuTuong: Clock,
    vaiTro: TAT_CA,
    tab: [
      { duongDan: '', ten: 'Lịch công' },
      { duongDan: 'dieuChinh', ten: 'Điều chỉnh công' },
      { duongDan: 'bangCong', ten: 'Bảng công', vaiTro: QUAN_LY_NHAN_SU },
    ],
  },
  {
    duongDan: '/nghiPhep',
    ten: 'Nghỉ phép',
    bieuTuong: CalendarDays,
    vaiTro: TAT_CA,
    tab: [
      { duongDan: '', ten: 'Đơn của tôi' },
      { duongDan: 'duyetDon', ten: 'Duyệt đơn', vaiTro: ['giamDoc', 'quanLy'] },
      { duongDan: 'lichNghi', ten: 'Lịch nghỉ', vaiTro: QUAN_LY_NHAN_SU },
      // HR quản lý loại nghỉ, cấp quỹ; giamDoc xem toàn bộ, quanLy xem phòng mình
      { duongDan: 'quyPhep', ten: 'Quỹ phép', vaiTro: QUAN_LY_NHAN_SU },
    ],
  },
  {
    duongDan: '/luong',
    ten: 'Lương',
    bieuTuong: Wallet,
    vaiTro: TAT_CA,
    tab: [
      { duongDan: '', ten: 'Phiếu lương' },
      { duongDan: 'bangLuong', ten: 'Bảng lương', vaiTro: ['giamDoc', 'HR'] },
    ],
  },
  {
    duongDan: '/kpi',
    ten: 'KPI',
    bieuTuong: Target,
    vaiTro: TAT_CA,
    tab: [
      { duongDan: '', ten: 'Phiếu của tôi' },
      // HR, quanLy PM tạo phiếu; giamDoc, quanLy nghiệm thu; giamDoc/HR xem toàn bộ
      { duongDan: 'danhGia', ten: 'Đánh giá', vaiTro: QUAN_LY_NHAN_SU },
      { duongDan: 'chiTieu', ten: 'Chỉ tiêu', vaiTro: QUAN_LY_NHAN_SU },
      { duongDan: 'kyDanhGia', ten: 'Kỳ đánh giá', vaiTro: QUAN_LY_NHAN_SU },
      { duongDan: 'baoCao', ten: 'Báo cáo', vaiTro: QUAN_LY_NHAN_SU },
    ],
  },
  {
    duongDan: '/khenThuongKyLuat',
    ten: 'Khen thưởng - Kỷ luật',
    tenNgan: 'KT - KL',
    bieuTuong: Award,
    vaiTro: TAT_CA,
    tab: [
      { duongDan: '', ten: 'Quyết định' },
      { duongDan: 'deXuat', ten: 'Đề xuất', vaiTro: QUAN_LY_NHAN_SU },
    ],
  },
  {
    duongDan: '/heThong',
    ten: 'Hệ thống',
    bieuTuong: ShieldCheck,
    vaiTro: ['Admin', 'giamDoc'],
    tab: [
      // Danh sách tài khoản chỉ Admin; HR cấp mật khẩu tạm ngay trong hồ sơ nhân viên
      { duongDan: 'taiKhoan', ten: 'Tài khoản', vaiTro: ['Admin'] },
      { duongDan: 'nhatKy', ten: 'Nhật ký', vaiTro: ['Admin', 'giamDoc'] },
    ],
  },
  {
    duongDan: '/troLyAi',
    ten: 'Trợ lý AI',
    bieuTuong: Bot,
    vaiTro: TAT_CA,
    tab: [
      { duongDan: '', ten: 'Hỏi đáp' },
      // Mọi vai trò xem, tải về quy chế; chỉ HR tải lên, xóa (nút ẩn với vai trò khác, backend vẫn chặn)
      { duongDan: 'taiLieu', ten: 'Tài liệu quy chế' },
      // Text-to-SQL (5.6, mở rộng 2026-12-07): mọi vai trò; phạm vi do backend quyết định
      // (giamDoc/HR toàn công ty, quanLy phòng mình, nhanVien của mình, Admin dữ liệu hệ thống)
      { duongDan: 'baoCao', ten: 'Báo cáo dữ liệu', vaiTro: TAT_CA },
    ],
  },
];

export const NHAN_VAI_TRO = {
  Admin: 'Quản trị hệ thống',
  giamDoc: 'Giám đốc',
  quanLy: 'Quản lý',
  HR: 'Nhân sự',
  nhanVien: 'Nhân viên',
};

export function coQuyen(vaiTroNguoiDung = [], vaiTroChoPhep = TAT_CA) {
  return vaiTroNguoiDung.some((vt) => vaiTroChoPhep.includes(vt));
}

// Tab con mà người dùng được xem trong một module
export function layTabDuocXem(module, vaiTroNguoiDung) {
  return (module.tab ?? []).filter((tab) => coQuyen(vaiTroNguoiDung, tab.vaiTro ?? module.vaiTro));
}

export default danhSachMenu;

// Danh sách phẳng các trang (module + tab) người dùng được vào, dùng cho hộp Tìm nhanh
export function layMucTimKiem(vaiTroNguoiDung) {
  return danhSachMenu
    .filter((m) => coQuyen(vaiTroNguoiDung, m.vaiTro))
    .flatMap((m) => {
      const tab = layTabDuocXem(m, vaiTroNguoiDung);
      if (!tab.length) return [{ ten: m.ten, nhom: m.ten, duongDan: m.duongDan, bieuTuong: m.bieuTuong }];
      return tab.map((t) => ({
        ten: t.ten,
        nhom: m.ten,
        duongDan: t.duongDan ? `${m.duongDan}/${t.duongDan}` : m.duongDan,
        bieuTuong: m.bieuTuong,
      }));
    });
}

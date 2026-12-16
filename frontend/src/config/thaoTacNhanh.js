import { Award, BarChart3, Bot, CalendarPlus, ClockAlert, FileSignature, FileUp, ShieldPlus, UserPlus, Wallet } from 'lucide-react';
import { coQuyen } from './danhSachMenu';

// Menu nút "+" (Tạo nhanh). ?tao=1: trang đích tự mở hộp thoại tạo mới (hook useMoKhiCoThamSo).
// canHoSo: tài khoản chưa liên kết hồ sơ nhân viên không tạo được đơn/yêu cầu -> ẩn.
const thaoTacNhanh = [
  { ma: 'donNghiPhep', ten: 'Tạo đơn nghỉ phép', bieuTuong: CalendarPlus, duongDan: '/nghiPhep?tao=1', canHoSo: true },
  { ma: 'dieuChinhCong', ten: 'Gửi điều chỉnh công', bieuTuong: ClockAlert, duongDan: '/chamCong/dieuChinh?tao=1', canHoSo: true },
  { ma: 'troLyAi', ten: 'Hỏi Trợ lý AI', bieuTuong: Bot, duongDan: '/troLyAi' },
  {
    ma: 'baoCaoAi',
    ten: 'Báo cáo dữ liệu AI',
    bieuTuong: BarChart3,
    duongDan: '/troLyAi/baoCao',
    vaiTro: ['giamDoc', 'HR', 'quanLy'],
  },
  { ma: 'taoTaiKhoan', ten: 'Tạo tài khoản', bieuTuong: ShieldPlus, duongDan: '/heThong/taiKhoan?tao=1', vaiTro: ['Admin'] },
  { ma: 'themNhanVien', ten: 'Thêm nhân viên', bieuTuong: UserPlus, duongDan: '/nhanSu/danhSach?tao=1', vaiTro: ['HR'] },
  {
    ma: 'lapHopDong',
    ten: 'Lập hợp đồng',
    bieuTuong: FileSignature,
    duongDan: '/nhanSu/hopDong?tao=1',
    vaiTro: ['HR'],
    canHoSo: true,
  },
  {
    ma: 'lapBangLuong',
    ten: 'Lập bảng lương',
    bieuTuong: Wallet,
    duongDan: '/luong/bangLuong?tao=1',
    vaiTro: ['HR'],
    canHoSo: true,
  },
  {
    ma: 'deXuatKtkl',
    ten: 'Tạo đề xuất KTKL',
    bieuTuong: Award,
    duongDan: '/khenThuongKyLuat/deXuat?tao=1',
    vaiTro: ['quanLy', 'HR', 'giamDoc'],
    canHoSo: true,
  },
  {
    ma: 'taiLieuQuyChe',
    ten: 'Tải tài liệu quy chế',
    bieuTuong: FileUp,
    duongDan: '/troLyAi/taiLieu?tao=1',
    vaiTro: ['HR'],
    canHoSo: true,
  },
];

export function layThaoTacDuocDung(nguoiDung) {
  return thaoTacNhanh.filter((t) => (!t.vaiTro || coQuyen(nguoiDung.vaiTro, t.vaiTro)) && (!t.canHoSo || nguoiDung.nhanVienId));
}

import './ChipTrangThai.css';

// Map mã trạng thái -> nhãn tiếng Việt + nhóm màu. Phải khớp backend/src/utils/trangThai.js
const BANG_TRANG_THAI = {
  DA_DUYET: ['Đã duyệt', 'xanh'],
  HIEU_LUC: ['Hiệu lực', 'xanh'],
  DANG_HOAT_DONG: ['Hoạt động', 'xanh'],
  CHINH_THUC: ['Chính thức', 'xanh'],
  HOP_LE: ['Hợp lệ', 'xanh'],
  DANG_MO: ['Đang mở', 'xanh'],
  DANG_AP_DUNG: ['Đang áp dụng', 'xanh'],
  CHO_DUYET: ['Chờ duyệt', 'cam'],
  CHO_KY: ['Chờ ký', 'cam'],
  THU_VIEC: ['Thử việc', 'cam'],
  TU_CHOI: ['Từ chối', 'do'],
  KHOA: ['Bị khóa', 'do'],
  DA_NGHI_VIEC: ['Đã nghỉ việc', 'do'],
  TAM_NGHI: ['Tạm nghỉ', 'cam'],
  NGUNG_HOAT_DONG: ['Ngừng hoạt động', 'xam'],
  NGUNG_AP_DUNG: ['Ngừng áp dụng', 'xam'],
  BAN_NHAP: ['Bản nháp', 'xam'],
  HET_HAN: ['Hết hạn', 'cam'],
  DA_CHAM_DUT: ['Đã chấm dứt', 'xam'],
  DA_DIEU_CHINH: ['Đã điều chỉnh', 'xanh'],
  CHO_DUYET_OT: ['Chờ duyệt OT', 'cam'],
  DA_HUY: ['Đã hủy', 'xam'],
  DA_DONG: ['Đã đóng', 'xam'],
  // Xếp loại KPI (phieudanhgiakpi.xepLoaiChung)
  XUAT_SAC: ['Xuất sắc', 'xanh'],
  TOT: ['Tốt', 'xanh'],
  KHA: ['Khá', 'cam'],
  TRUNG_BINH: ['Trung bình', 'cam'],
  YEU: ['Yếu', 'do'],
  // Khen thưởng - kỷ luật (loaiQuyetDinh / loaiDeXuat)
  KHEN_THUONG: ['Khen thưởng', 'xanh'],
  KY_LUAT: ['Kỷ luật', 'do'],
  // Chỉ mục RAG của tài liệu quy chế (frontend suy ra từ soDoanChiMuc, không lưu CSDL)
  DA_LAP_CHI_MUC: ['Đã lập chỉ mục', 'xanh'],
  CHUA_LAP_CHI_MUC: ['Chưa lập chỉ mục', 'cam'],
  KHONG_RO_CHI_MUC: ['Không rõ', 'xam'],
};

// kieu: 'cham' (chấm tròn + chữ, dùng trong bảng) | 'chip' (nền nhạt, dùng ở header)
function ChipTrangThai({ trangThai, nhan, kieu = 'cham' }) {
  const [nhanMacDinh, mau] = BANG_TRANG_THAI[trangThai] ?? [trangThai, 'xam'];
  return <span className={`trangThai ${kieu} ${mau}`}>{nhan ?? nhanMacDinh}</span>;
}

export default ChipTrangThai;

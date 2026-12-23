import { RotateCw } from 'lucide-react';
import NutBam from './NutBam';

// Thông báo lỗi dùng chung. Chỉ truyền onThuLai khi lỗi xảy ra lúc tải dữ liệu (dữ liệu còn null):
// lỗi của thao tác (duyệt, lưu, xóa) không có nút để tránh gửi trùng thao tác.
function ThongBaoLoi({ loi, onThuLai }) {
  if (!loi) return null;
  return (
    <div className="thongBao loi coNutThuLai" role="alert">
      <span>{loi}</span>
      {onThuLai && (
        <NutBam bienThe="phu" bieuTuong={RotateCw} onClick={onThuLai}>
          Thử lại
        </NutBam>
      )}
    </div>
  );
}

export default ThongBaoLoi;

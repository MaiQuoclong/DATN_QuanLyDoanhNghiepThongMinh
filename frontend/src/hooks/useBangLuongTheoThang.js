import { useCallback, useEffect, useRef, useState } from 'react';
import goiApi from '../services/goiApi';

// Trạng thái bảng lương theo tháng (GET /bangLuong?nam=, chỉ HR/giamDoc) để báo trước quyết định KT/KL rơi vào lương tháng nào.
// Mỗi lần hộp thoại mở thì xóa bộ đệm và tải lại; chỉ tải năm hiện tại ±1 (tránh gọi API khi đang gõ dở năm). Dữ liệu có thể cũ vài giây — backend vẫn chặn 409 khi bảng đã gửi/duyệt.
// Trả hàm thongTinThang('YYYY-MM') -> { dangTai } | { loi } | { bang: {maBangLuong, trangThai} | null }
const namHienTai = () => Number(new Date().toLocaleDateString('en-CA').slice(0, 4));

function useBangLuongTheoThang(batDau = true) {
  const [theoNam, setTheoNam] = useState({});
  const dangTaiRef = useRef(new Set());

  // lamMoi: lần mở hộp thoại mới -> thay cả bộ đệm bằng dữ liệu vừa tải (bỏ năm cũ đã lỗi thời)
  const taiNam = useCallback((nam, lamMoi = false) => {
    if (dangTaiRef.current.has(nam)) return;
    dangTaiRef.current.add(nam);
    goiApi
      .get('/bangLuong', { params: { nam } })
      .then((kq) => setTheoNam((cu) => ({ ...(lamMoi ? {} : cu), [nam]: kq.data })))
      .catch(() => {
        dangTaiRef.current.delete(nam); // lần mở sau thử lại
        setTheoNam((cu) => ({ ...cu, [nam]: null }));
      });
  }, []);

  useEffect(() => {
    if (!batDau) return;
    dangTaiRef.current.clear();
    taiNam(namHienTai(), true);
  }, [batDau, taiNam]);

  return useCallback(
    (thangNam) => {
      const [nam, thang] = String(thangNam ?? '')
        .split('-')
        .map(Number);
      if (!nam || !thang) return { dangTai: true };
      if (Math.abs(nam - namHienTai()) > 1) return { loi: true };
      if (!(nam in theoNam)) {
        // Không gọi API trong render: hẹn sang lượt sau
        queueMicrotask(() => taiNam(nam));
        return { dangTai: true };
      }
      if (theoNam[nam] === null) return { loi: true };
      return { bang: theoNam[nam].find((b) => Number(b.thang) === thang) ?? null };
    },
    [theoNam, taiNam],
  );
}

// Thông điệp cho hộp thoại KT/KL: tháng lương nhận khoản tiền + tình trạng bảng lương tháng đó.
// Trả { loai: 'loi'|'canhBao'|'thanhCong', noiDung, khoaGui } hoặc null khi chưa đủ dữ liệu.
export function thongDiepThangLuong(ngayBanHanh, thongTinThang) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ngayBanHanh ?? ''))) return null;
  const thangNam = ngayBanHanh.slice(0, 7);
  const nhan = `${thangNam.slice(5, 7)}/${thangNam.slice(0, 4)}`;
  const tt = thongTinThang(thangNam);
  const dau = `Khoản này sẽ tính vào lương tháng ${nhan}.`;
  if (tt.dangTai) return { loai: 'canhBao', noiDung: `${dau} Đang kiểm tra bảng lương tháng này...` };
  if (tt.loi) return { loai: 'canhBao', noiDung: `${dau} Không kiểm tra được bảng lương tháng này.` };
  if (!tt.bang) return { loai: 'thanhCong', noiDung: `${dau} Chưa có bảng lương tháng này: sẽ tính khi HR lập bảng.` };
  if (tt.bang.trangThai === 'BAN_NHAP') {
    return { loai: 'thanhCong', noiDung: `${dau} Bảng ${tt.bang.maBangLuong} đang nháp: phiếu lương sẽ được tự cộng/trừ.` };
  }
  return {
    loai: 'loi',
    khoaGui: true,
    noiDung: `Bảng lương tháng ${nhan} (${tt.bang.maBangLuong}) đã gửi duyệt/đã duyệt nên không thể ban hành quyết định trong tháng này. Hãy chọn ngày ban hành ở tháng sau.`,
  };
}

export default useBangLuongTheoThang;

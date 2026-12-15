import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import goiApi, { SU_KIEN_CAN_DOI_MAT_KHAU, SU_KIEN_HET_PHIEN } from '../services/goiApi';

const NguCanhXacThuc = createContext(null);

// Rà soát B9: lịch sử Báo cáo AI (có thể chứa số liệu lương) nằm trong sessionStorage → xóa khi phiên kết thúc
const TIEN_TO_LUU_PHIEN = 'smartHrm_baoCaoAi_';
function xoaDuLieuLuuPhien() {
  try {
    Object.keys(sessionStorage)
      .filter((khoa) => khoa.startsWith(TIEN_TO_LUU_PHIEN))
      .forEach((khoa) => sessionStorage.removeItem(khoa));
  } catch {
    // Trình duyệt chặn sessionStorage: không có gì để xóa
  }
}

// Giữ thông tin người dùng; token nằm trong cookie httpOnly nên client không lưu.
// Mở trang / F5 thì gọi /xacThuc/toi: còn cookie hợp lệ -> khôi phục phiên, không thì về đăng nhập.
export function NhaCungCapXacThuc({ children }) {
  const [nguoiDung, setNguoiDung] = useState(null);
  const [dangTai, setDangTai] = useState(true);
  const [lyDoHetPhien, setLyDoHetPhien] = useState('');
  const daDangNhapRef = useRef(false);
  useEffect(() => {
    daDangNhapRef.current = Boolean(nguoiDung);
  }, [nguoiDung]);

  const xoaPhien = useCallback(() => {
    xoaDuLieuLuuPhien();
    setNguoiDung(null);
  }, []);
  const xuLyHetPhien = useCallback(() => {
    xoaDuLieuLuuPhien();
    if (daDangNhapRef.current) {
      setLyDoHetPhien('Phiên đăng nhập đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.');
    }
    setNguoiDung(null);
  }, []);

  const taiThongTin = useCallback(() => goiApi.get('/xacThuc/toi').then((ketQua) => setNguoiDung(ketQua.data)), []);

  // Backend xóa cookie và ghi DANG_XUAT; chờ xong mới xóa phiên để Set-Cookie xóa của lần đăng xuất
  // không ghi đè cookie của lần đăng nhập ngay sau đó. Lỗi mạng cũng không chặn đăng xuất ở client.
  // Máy chủ lỗi (5xx) nghĩa là chưa ghi được DANG_XUAT -> token chưa bị thu hồi: trả cảnh báo để báo người dùng.
  const dangXuat = useCallback(async () => {
    const canhBao = await goiApi
      .post('/xacThuc/dangXuat')
      .then(() => null)
      .catch((loi) =>
        loi?.code >= 500 ? 'Đã đăng xuất trên trình duyệt nhưng máy chủ chưa thu hồi được phiên. Hãy đăng nhập rồi đăng xuất lại.' : null,
      );
    setLyDoHetPhien('');
    xoaPhien();
    return canhBao;
  }, [xoaPhien]);

  useEffect(() => {
    taiThongTin()
      .catch(xoaPhien)
      .finally(() => setDangTai(false));
  }, [taiThongTin, xoaPhien]);

  // Phiên bị backend từ chối (hết hạn, bị khóa, đổi mật khẩu nơi khác) -> xóa phiên kèm thông báo ở client (D11).
  // Bị reset mật khẩu tạm giữa phiên -> tải lại thông tin (batBuocDoiMatKhau = true).
  useEffect(() => {
    const canDoiMatKhau = () => taiThongTin().catch(xuLyHetPhien);
    window.addEventListener(SU_KIEN_HET_PHIEN, xuLyHetPhien);
    window.addEventListener(SU_KIEN_CAN_DOI_MAT_KHAU, canDoiMatKhau);
    return () => {
      window.removeEventListener(SU_KIEN_HET_PHIEN, xuLyHetPhien);
      window.removeEventListener(SU_KIEN_CAN_DOI_MAT_KHAU, canDoiMatKhau);
    };
  }, [taiThongTin, xuLyHetPhien]);

  const dangNhap = async (tenDangNhap, matKhau) => {
    const ketQua = await goiApi.post('/xacThuc/dangNhap', { tenDangNhap, matKhau });
    setLyDoHetPhien('');
    setNguoiDung(ketQua.data.nguoiDung);
    return ketQua.data.nguoiDung;
  };

  const doiMatKhau = async (matKhauCu, matKhauMoi) => {
    const ketQua = await goiApi.post('/xacThuc/doiMatKhau', { matKhauCu, matKhauMoi });
    setNguoiDung(ketQua.data.nguoiDung);
  };

  return (
    <NguCanhXacThuc.Provider value={{ nguoiDung, dangTai, lyDoHetPhien, dangNhap, dangXuat, doiMatKhau }}>
      {children}
    </NguCanhXacThuc.Provider>
  );
}

export function useXacThuc() {
  return useContext(NguCanhXacThuc);
}

import axios from 'axios';

export const SU_KIEN_HET_PHIEN = 'smartHrm:hetPhien';
export const SU_KIEN_CAN_DOI_MAT_KHAU = 'smartHrm:canDoiMatKhau';

// Axios dùng chung: mọi request đi qua proxy /api của Vite tới backend.
// Token nằm trong cookie httpOnly do backend đặt -> trình duyệt tự gửi, JavaScript không đọc được (chống XSS lấy token).
const goiApi = axios.create({
  baseURL: '/api/v1',
  timeout: 10000,
  withCredentials: true,
});

const DUONG_DAN_DANG_NHAP = '/xacThuc/dangNhap';
// Rà soát C1: nhận diện theo mã lỗi máy đọc do backend trả (utils/maLoi.js), không so khớp câu thông báo
const MA_LOI_CAN_DOI_MAT_KHAU = 'CAN_DOI_MAT_KHAU';

// Trả thẳng phần body chuẩn { success, code, message, data }
goiApi.interceptors.response.use(
  (phanHoi) => phanHoi.data,
  async (loi) => {
    if (axios.isCancel(loi)) {
      return Promise.reject(loi);
    }
    let body = loi.response?.data;
    // Request responseType 'blob' (tải tệp): body lỗi là Blob JSON -> đọc lại để xét thông báo và trả message
    if (body instanceof Blob) {
      try {
        body = JSON.parse(await body.text());
      } catch {
        body = undefined;
      }
    }
    const trangThai = loi.response?.status;
    // Phiên bị từ chối -> báo NguCanhXacThuc đăng xuất (không áp dụng cho sai mật khẩu khi đăng nhập)
    if (trangThai === 401 && loi.config?.url !== DUONG_DAN_DANG_NHAP) {
      window.dispatchEvent(new Event(SU_KIEN_HET_PHIEN));
    }
    // Bị HR/Admin reset mật khẩu giữa phiên -> tải lại thông tin để TuyenBaoVe chuyển sang /doiMatKhau
    if (trangThai === 403 && body?.maLoi === MA_LOI_CAN_DOI_MAT_KHAU) {
      window.dispatchEvent(new Event(SU_KIEN_CAN_DOI_MAT_KHAU));
    }
    const bodyHopLe = body && typeof body === 'object' && typeof body.message === 'string' && body.message.trim() !== '' ? body : null;
    if (bodyHopLe) {
      return Promise.reject(bodyHopLe);
    }
    const thongBaoMacDinh =
      loi.code === 'ECONNABORTED'
        ? 'Hết thời gian chờ phản hồi từ máy chủ, vui lòng thử lại'
        : trangThai >= 500
          ? 'Máy chủ đang gặp sự cố, vui lòng thử lại sau'
          : trangThai >= 400
            ? 'Yêu cầu không hợp lệ hoặc vượt quá giới hạn cho phép'
            : 'Không kết nối được máy chủ';
    return Promise.reject({ success: false, code: trangThai ?? 0, message: thongBaoMacDinh, data: null });
  },
);

export default goiApi;

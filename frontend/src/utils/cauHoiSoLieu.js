import { boDauTiengViet } from './timKiem';

// Vai trò dùng được tab Báo cáo dữ liệu (Text-to-SQL) - khớp phanQuyen của /baoCaoAi/truyVan.
// Phạm vi dữ liệu do backend quyết định (nhanVien: của mình, Admin: dữ liệu hệ thống).
export const VAI_TRO_BAO_CAO = ['Admin', 'giamDoc', 'quanLy', 'HR', 'nhanVien'];

// Câu gợi ý theo vai trò (lấy theo vai trò "rộng" nhất của người dùng)
const GOI_Y_THEO_VAI_TRO = {
  giamDoc: [
    'Tổng chi phí lương và thực lĩnh theo phòng ban kỳ gần nhất',
    'Số nhân viên đang làm việc theo từng phòng ban',
    'Điểm KPI trung bình theo phòng ban kỳ gần nhất',
    'Hợp đồng nào hết hạn trong 60 ngày tới?',
    'Năm nay có bao nhiêu quyết định khen thưởng và kỷ luật?',
  ],
  HR: [
    'Số đơn nghỉ phép đang chờ duyệt theo phòng ban',
    'Nhân viên vào làm trong 3 tháng gần đây',
    'Top 10 nhân viên đi muộn nhiều nhất tháng này',
    'Tổng thuế TNCN và bảo hiểm khấu trừ tháng gần nhất',
    'Số ngày phép đã nghỉ và còn lại của từng nhân viên năm nay',
  ],
  quanLy: [
    'Phòng tôi có bao nhiêu người, mấy người đang thử việc?',
    'Ai trong phòng đi muộn nhiều nhất tháng này?',
    'Điểm KPI từng người trong phòng kỳ gần nhất',
    'Đơn nghỉ phép của phòng đang chờ duyệt',
    'Lương thực lĩnh của tôi tháng gần nhất',
  ],
  nhanVien: [
    'Tháng này tôi thiếu check-out mấy ngày?',
    'Tôi còn bao nhiêu ngày phép năm nay?',
    'Tháng này tôi đi muộn mấy lần?',
    'Lương thực lĩnh và các khoản khấu trừ của tôi kỳ gần nhất',
    'Điểm KPI của tôi các kỳ gần đây',
  ],
  Admin: [
    'Có bao nhiêu tài khoản đang bị khóa?',
    'Số tài khoản theo từng vai trò',
    'Tài khoản nào đăng nhập thất bại nhiều nhất 7 ngày qua?',
    'Số lượt đăng nhập mỗi ngày trong tuần này',
    'Tài khoản nào chưa đăng nhập trong 30 ngày?',
  ],
};
const THU_TU_UU_TIEN = ['giamDoc', 'HR', 'quanLy', 'Admin', 'nhanVien'];

// Ưu tiên phạm vi thật backend trả (GET /baoCaoAi/phamVi): quanLy chưa phụ trách phòng → CA_NHAN,
// kiêm Admin + quanLy có phòng → PHONG_BAN. Chưa có phạm vi thì tạm đoán theo vai trò.
export function layGoiYBaoCao(vaiTro = [], cheDoPhamVi = null) {
  if (cheDoPhamVi === 'TOAN_CONG_TY') return GOI_Y_THEO_VAI_TRO[vaiTro.includes('giamDoc') ? 'giamDoc' : 'HR'];
  if (cheDoPhamVi === 'PHONG_BAN') return GOI_Y_THEO_VAI_TRO.quanLy;
  if (cheDoPhamVi === 'HE_THONG') return GOI_Y_THEO_VAI_TRO.Admin;
  if (cheDoPhamVi === 'CA_NHAN') return GOI_Y_THEO_VAI_TRO.nhanVien;
  const vt = THU_TU_UU_TIEN.find((v) => vaiTro.includes(v)) ?? 'nhanVien';
  return GOI_Y_THEO_VAI_TRO[vt];
}

// Dấu hiệu câu hỏi số liệu/thống kê (so khớp không dấu). Tab chat chỉ tra cứu quy chế nên câu loại này
// thường nhận "chưa quy định" → gợi ý chuyển sang Báo cáo dữ liệu.
const MAU_SO_LIEU = [
  /\bbao nhieu\b/,
  /\bmay (ngay|lan|nguoi|don|nhan vien)\b/,
  /\bthong ke\b/,
  /\bdem\b/,
  /\btop \d+/,
  /\btong (so|cong|quy|luong)\b/,
  /\btrung binh\b/,
  /\b(nhieu|cao|thap|it) nhat\b/,
  /\bdanh sach\b/,
  /\bliet ke\b/,
  /\bty le\b/,
  /\bxep hang\b/,
  /\bso luong\b/,
  /\bmay (thang|ky|tai khoan|quyet dinh|hop dong)\b/,
  /\bbieu do\b/,
  /\bso sanh\b/,
  /\bai\b.*\bnhieu nhat\b/,
  // Dữ liệu gắn với người/kỳ cụ thể: "lương tháng 11 của tôi", "kpi kỳ này", "ot tháng này", "nv phòng IT"
  /\b(luong|kpi|ot|tang ca|cham cong|cong|di muon|ve som|phep|don|hop dong|thuong|ky luat)\b.*\b(cua toi|thang \d+|thang nay|thang truoc|ky nay|tuan nay|hom nay|nam nay)\b/,
  /\b(cua toi|thang nay|thang \d+)\b.*\b(luong|kpi|ot|tang ca|cham cong|di muon|ve som|phep)\b/,
  /\btoi\b.*\b(hom|ngay|lan) nao\b/,
  /\bnv\b/,
];

// Câu hỏi quy định ("được nghỉ bao nhiêu ngày", "tối đa", "quy định") là việc của tra cứu quy chế...
const MAU_QUY_DINH = [/\bduoc\b.*\bbao nhieu\b/, /\btoi da\b/, /\btoi thieu\b/, /\bquy (dinh|che)\b/, /\btheo luat\b/];
// ...trừ khi hỏi dữ liệu thật của một người/kỳ cụ thể ("tháng này tôi được bao nhiêu lương", "còn bao nhiêu")
const MAU_DU_LIEU_CU_THE = [
  /\bcua toi\b/,
  // không dùng "toi da" vì trùng "tối đa" khi bỏ dấu
  /\btoi (con|bi)\b/,
  /\bcon (lai )?bao nhieu\b/,
  /\b(thang|nam|tuan|ky) (nay|truoc|gan nhat)\b/,
];

export function laCauHoiSoLieu(cauHoi = '') {
  const chuoi = boDauTiengViet(cauHoi);
  const laQuyDinh = MAU_QUY_DINH.some((mau) => mau.test(chuoi));
  if (laQuyDinh && !MAU_DU_LIEU_CU_THE.some((mau) => mau.test(chuoi))) return false;
  return MAU_SO_LIEU.some((mau) => mau.test(chuoi));
}

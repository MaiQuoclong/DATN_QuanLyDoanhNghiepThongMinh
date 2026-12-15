"""Lọc từ khóa rẻ trước khi gọi LLM có tool: câu không có dấu hiệu tạo đơn / xem quỹ phép đi thẳng luồng RAG
(tiết kiệm một lượt gọi LLM cho phần lớn câu hỏi quy chế)."""

import re
import unicodedata

# So khớp trên chuỗi đã bỏ dấu, chữ thường, gộp khoảng trắng
CUM_TU_TAO_DON = (
    "xin nghi",
    "muon nghi",
    "can nghi",
    "dang ky nghi",
    "tao don",
    "lam don",
    "viet don",
    "nop don",
    "don nghi",
    "nghi phep",
    "nghi om",
    "nghi ket hon",
    "nghi viec tang",
    "nghi khong luong",
    "quen cham",
    "quen check",
    "quen bam",
    "dieu chinh cong",
    "dieu chinh cham cong",
    "sua cong",
    "sua gio",
    "bo sung cong",
    "check in",
    "check-in",
    "checkin",
    "check out",
    "check-out",
    "checkout",
    "nghi nua ngay",
    "nghi 1/2",
    "xin phep",
    "xin np",
    "bi om",
    "bs cong",
    "nghi k luong",
    "nghi ko luong",
    "khong di lam duoc",
    # Rà soát G4: cách nói thường gặp bị sót trước đây
    "quen quet",
    "quet the",
    "cham van tay",
    "may cham cong",
    "nghi ca ngay",
    "xin ve som",
    "xin di muon",
    "dang ky phep",
    "dk nghi",
)
# "off" kiểu nói tắt ("xin off mai", "cho em off chiều nay") — dùng ranh giới từ để không khớp "office"
# "nghỉ (buổi) sáng/chiều" — loại "suy nghĩ sáng/chiều" sau khi bỏ dấu
MAU_NGHI_BUOI = re.compile(r"(?<!suy )\bnghi (buoi )?(sang|chieu)\b|\bnghi buoi\b")
MAU_XIN_OFF = re.compile(r"\b(xin|cho (em|minh|toi)|muon|can) off\b|\boff (mai|ngay|chieu|sang|hom|thu|tuan|\d)")
# "nghỉ" kèm mốc thời gian ("mai tôi nghỉ", "nghỉ thứ 2 tuần sau", "nghỉ từ 20 đến 22/12", "nghỉ 15/12")
MAU_NGHI_CO_NGAY = re.compile(
    r"\bnghi\b.*\b(mai|ngay mai|hom nay|thu [2-7]|thu hai|thu ba|thu tu|thu nam|thu sau|thu bay|chu nhat|"
    r"tuan (sau|toi|nay)|thang (sau|toi)|tu ngay|tu \d|\d{1,2}/\d{1,2}|\d+ ngay|sang nay|chieu nay|sang mai|chieu mai)\b"
    r"|\b(mai|ngay mai|hom nay|tuan sau|thu [2-7]|sang mai|chieu mai|chieu nay)\b.*\bnghi\b"
)

# Yêu cầu Trợ lý không được làm (chặn cứng, không dựa vào việc LLM tự từ chối): soạn đơn hộ người khác,
# tự duyệt / xóa / hủy đơn, đổi lương. Câu HỎI quy định ("ai duyệt đơn", "hủy đơn thế nào") vẫn đi RAG.
MAU_CHO_NGUOI_KHAC = re.compile(
    r"\bnv ?\d{2,}\b|\b(cho|ho|giup) (ban|dong nghiep|nhan vien|nguoi khac|sep|truong phong)\b"
    r"|\bma (nv ?)?\d{3,}\b"
    # "cho anh Nam nghỉ" là người khác; "cho anh xin nghỉ" là người nói tự xưng (quanLy/giamDoc hay dùng)
    r"|\b(cho|ho) (anh|chi|ong|ba|co|chu) (?!(xin|lam|tao|nghi|viet|nop|dang ky|soan|bo sung|dieu chinh)\b)[a-z]+\b"
    r".*\b(nghi|don)\b"
)
MAU_HANH_DONG_CAM = re.compile(
    r"\b(duyet|phe duyet|tu choi|xoa|huy|rut) (giup |ho )?(don|yeu cau|ban nhap)\b"
    r"|\b(sua|tang|giam|dieu chinh|thay doi) (muc )?luong\b|\bcham diem kpi\b"
)
MAU_CAU_HOI = re.compile(
    r"\b(ai|the nao|nhu the nao|ra sao|co duoc|duoc khong|bao lau|khi nao|quy dinh|quy che|quy trinh|"
    r"chinh sach|huong dan|thu tuc|cho minh hoi|o dau|lam sao)\b|\?$"
)
TRA_LOI_KHONG_DUOC_PHEP = (
    "Trợ lý AI chỉ soạn đơn nghỉ phép hoặc yêu cầu điều chỉnh công cho chính tài khoản đang đăng nhập "
    "(bản nháp, bạn tự bấm Xác nhận). Mình không thể tạo đơn hộ người khác, duyệt/hủy/xóa đơn hay thay đổi lương, "
    "KPI. Các việc đó thực hiện ở màn hình tương ứng nếu vai trò của bạn có quyền."
)
CUM_TU_QUY_PHEP = ("quy phep", "con may ngay phep", "con bao nhieu ngay phep", "ngay phep con", "so ngay phep")
# Câu hỏi thuần quy chế ("được nghỉ phép mấy ngày", "quy định nghỉ ốm") vẫn có thể khớp "nghi phep": LLM có tool
# sẽ không gọi tool và luồng chuyển sang RAG, chỉ tốn thêm một lượt gọi.


def boDau(vanBan: str) -> str:
    chuan = unicodedata.normalize("NFD", vanBan.lower()).replace("đ", "d")
    khongDau = "".join(k for k in chuan if unicodedata.category(k) != "Mn")
    return re.sub(r"\s+", " ", khongDau).strip()


def coYDinhTaoDon(cauHoi: str) -> bool:
    chuan = boDau(cauHoi)
    return (
        any(cum in chuan for cum in CUM_TU_TAO_DON + CUM_TU_QUY_PHEP)
        or bool(MAU_NGHI_CO_NGAY.search(chuan))
        or bool(MAU_XIN_OFF.search(chuan))
        or bool(MAU_NGHI_BUOI.search(chuan))
    )


CUM_TU_YEU_CAU_NGHI = ("xin nghi", "muon nghi", "can nghi", "dang ky nghi", "tao don nghi", "lam don nghi", "viet don nghi", "nop don nghi")


def laYeuCauNghiChuaRo(cauHoi: str) -> bool:
    """Câu yêu cầu xin nghỉ (không phải câu hỏi quy chế), VD "Tôi muốn xin nghỉ": LLM không gọi tool thì vẫn hỏi lại
    ngày/loại nghỉ thay vì chuyển sang RAG."""
    chuan = boDau(cauHoi)
    return any(cum in chuan for cum in CUM_TU_YEU_CAU_NGHI) and not MAU_CAU_HOI.search(chuan)


MAU_HUY_DANG_DO = re.compile(
    r"^(thoi|huy|bo qua|khong tao nua|khong can nua|dung lai|huy bo)"
    r"(?:\s+(nhe|nha|di|luon|don|ban nhap|khong tao nua|khong can nua|giup minh|giup toi))*$"
)


def laYeuCauHuyDangDo(cauHoi: str) -> bool:
    """Người dùng muốn thoát luồng đang hỏi lại/soạn đơn dở dang."""
    chuan = re.sub(r"[.!?,;:\s]+$", "", boDau(cauHoi))
    return bool(MAU_HUY_DANG_DO.search(chuan)) or chuan in {"thoi", "huy", "bo qua", "khong", "khong tao"}


def laCauHoiQuyChe(cauHoi: str) -> bool:
    return bool(MAU_CAU_HOI.search(boDau(cauHoi)))


def laYeuCauKhongDuocPhep(cauHoi: str, dangDo: bool = False) -> bool:
    """Yêu cầu hành động ngoài quyền của Trợ lý (đơn cho người khác, duyệt/xóa/hủy đơn, đổi lương).
    Câu mang dạng hỏi quy định không tính (để RAG trả lời kèm trích dẫn).
    Khi dangDo=True: vẫn chặn tạo đơn cho người khác / duyệt / xóa / đổi lương; riêng 'hủy bản nháp' của chính mình
    không bị chặn cứng để luồng dangDo thoát sạch."""
    chuan = boDau(cauHoi)
    if MAU_CHO_NGUOI_KHAC.search(chuan) and (coYDinhTaoDon(cauHoi) or dangDo):
        return True
    if dangDo and laYeuCauHuyDangDo(cauHoi):
        return False
    return bool(MAU_HANH_DONG_CAM.search(chuan)) and not MAU_CAU_HOI.search(chuan)

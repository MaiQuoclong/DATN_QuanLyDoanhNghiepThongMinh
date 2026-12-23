"""AIQ-J-03: chuẩn hóa câu hỏi trước khi truy hồi.

Người dùng hay gõ không dấu ("so ngay phep nam") hoặc viết tắt ("np", "bhxh"): cả embedding e5 lẫn embedding
giả đều cho điểm dưới ngưỡng → RAG trả "không tìm thấy" dù quy chế có quy định.
1. Mở rộng từ viết tắt phổ biến trong nghiệp vụ nhân sự.
2. Câu hỏi gần như không có dấu → khôi phục dấu theo từ vựng của CHÍNH các đoạn quy chế đã lập chỉ mục
   (ghép tham lam cụm 3 → 1 từ, chọn dạng có dấu xuất hiện nhiều nhất). Từ không có trong quy chế giữ nguyên.
Câu hỏi đã có dấu thì chỉ mở rộng viết tắt, không đổi gì khác.
"""

import re
import threading
import unicodedata
from collections import Counter, defaultdict

TU_VIET_TAT = {
    "np": "nghỉ phép",
    "pn": "phép năm",
    "bhxh": "bảo hiểm xã hội",
    "bhyt": "bảo hiểm y tế",
    "bhtn": "bảo hiểm thất nghiệp",
    "bh": "bảo hiểm",
    "tncn": "thu nhập cá nhân",
    "nld": "người lao động",
    "nlđ": "người lao động",
    "hdld": "hợp đồng lao động",
    "hđlđ": "hợp đồng lao động",
    "ktkl": "khen thưởng kỷ luật",
    "ot": "làm thêm giờ",
    "blld": "Bộ luật Lao động",
    "bllđ": "Bộ luật Lao động",
}
DO_DAI_CUM_TOI_DA = 3
TY_LE_KHONG_DAU = 0.9  # ≥ 90% từ chữ cái không dấu thì coi là câu không dấu

_MAU_TU = re.compile(r"\w+", re.UNICODE)
_khoa = threading.Lock()
_boNho: dict = {"khoa": None, "tuDien": {}}


def boDau(vanBan: str) -> str:
    chuan = unicodedata.normalize("NFD", vanBan.lower()).replace("đ", "d")
    return "".join(k for k in chuan if unicodedata.category(k) != "Mn")


def _laTuKhongDau(tu: str) -> bool:
    return tu.isascii()


def moRongVietTat(cauHoi: str) -> str:
    return _MAU_TU.sub(lambda m: TU_VIET_TAT.get(m.group(0).lower(), m.group(0)), cauHoi)


def taoTuDien(cacDoan: list[str]) -> dict[str, str]:
    """{cụm không dấu: cụm có dấu thường gặp nhất} cho cụm 1..3 từ liên tiếp trong quy chế."""
    dem: dict[str, Counter] = defaultdict(Counter)
    for doan in cacDoan:
        tu = [t.lower() for t in _MAU_TU.findall(unicodedata.normalize("NFC", doan))]
        for n in range(1, DO_DAI_CUM_TOI_DA + 1):
            for i in range(len(tu) - n + 1):
                cum = " ".join(tu[i : i + n])
                dem[boDau(cum)][cum] += 1
    return {khoa: c.most_common(1)[0][0] for khoa, c in dem.items()}


def khoiPhucDau(cauHoi: str, tuDien: dict[str, str]) -> str:
    tu = _MAU_TU.findall(cauHoi)
    chu = [t for t in tu if not t.isdigit()]
    if not chu or not tuDien or sum(map(_laTuKhongDau, chu)) / len(chu) < TY_LE_KHONG_DAU:
        return cauHoi
    ketQua: list[str] = []
    i = 0
    while i < len(tu):
        for n in range(min(DO_DAI_CUM_TOI_DA, len(tu) - i), 0, -1):
            khoa = boDau(" ".join(tu[i : i + n]))
            if khoa in tuDien:
                ketQua.append(tuDien[khoa])
                i += n
                break
        else:
            ketQua.append(tu[i])
            i += 1
    return " ".join(ketQua)


def _layTuDien() -> dict[str, str]:
    from rag import khoVector

    soDoan, cacDoan = khoVector.layTatCaNoiDung()
    with _khoa:
        # Lập lại từ điển khi số đoạn đổi (thêm/xóa/lập lại chỉ mục); đủ cho quy mô vài chục tài liệu
        khoa = (soDoan, hash("\n".join(cacDoan)))
        if _boNho["khoa"] != khoa:
            _boNho["tuDien"] = taoTuDien(cacDoan)
            _boNho["khoa"] = khoa
        return _boNho["tuDien"]


def chuanHoaCauHoi(cauHoi: str) -> str:
    daMoRong = moRongVietTat(cauHoi)
    try:
        return khoiPhucDau(daMoRong, _layTuDien())
    except Exception:
        # Kho vector lỗi: vẫn truy hồi bằng câu đã mở rộng viết tắt (truyHoi sẽ báo lỗi kho nếu có)
        return daMoRong


# AIQ-J-02: âm tiết chức năng / chung chung, không đủ để coi một đoạn quy chế là liên quan tới câu hỏi
# (danh sách so không dấu). Đoạn đạt ngưỡng vector nhưng không chung âm tiết nội dung nào với câu hỏi bị loại.
TU_CHUNG = set(
    boDau(
        "công ty nhân viên người lao động có không của là gì nào như thế bao nhiêu được cho và các những một hay "
        "hoặc thì khi nếu ở trong theo với về tại do bị đã sẽ đang này đó ra vào mấy ai sao vậy nhé ạ hỏi muốn "
        "biết quy định chính sách chế độ thủ tục tôi mình bạn em anh chị hôm nay mai ngày tháng năm cần phải làm "
        "gì đâu khác ở hiện bên"
    ).split()
)


def amTietNoiDung(vanBan: str) -> set[str]:
    """So khớp CÓ dấu (câu hỏi đã được khôi phục dấu ở trên): so không dấu làm "đón" trùng "đóng", "trợ" trùng "trở"."""
    tu = unicodedata.normalize("NFC", vanBan.lower()).split() if vanBan else []
    return {t for t in tu if t.isalnum() and not t.isdigit() and boDau(t) not in TU_CHUNG}


def coTuNoiDungChung(cauHoi: str, noiDung: str) -> bool:
    tuHoi = amTietNoiDung(" ".join(_MAU_TU.findall(cauHoi)))
    # Câu hỏi toàn từ chung (hiếm) thì không lọc, để ngưỡng vector quyết định
    return not tuHoi or bool(tuHoi & amTietNoiDung(" ".join(_MAU_TU.findall(noiDung))))

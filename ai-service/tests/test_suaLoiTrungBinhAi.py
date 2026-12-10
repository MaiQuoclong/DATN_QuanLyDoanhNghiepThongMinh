"""Kiểm thử Nhóm II — M10 (AI Agent: mở rộng MAU_CAU_HOI & hạn mức theo loại trong XEM_QUY_PHEP)."""

from functionCalling.api import QuyPhep
from functionCalling.trichXuat import _traLoiQuyPhep
from functionCalling.tuKhoa import laCauHoiQuyChe, laYeuCauNghiChuaRo


def test_m10_pydantic_quy_phep_giu_han_muc_va_chap_nhan_null():
    qp = QuyPhep(
        nam=2026,
        tongSoNgayPhep=None,
        soNgayDaNghi=None,
        soNgayChoDuyet=0,
        soNgayConLai=None,
        hanMucTheoLoai=[{"tenLoai": "Nghỉ ốm đau", "mucNam": 30, "soNgayConLai": 30}],
    )
    duLieu = qp.model_dump()
    assert duLieu["soNgayConLai"] is None
    assert len(duLieu["hanMucTheoLoai"]) == 1
    assert duLieu["hanMucTheoLoai"][0]["tenLoai"] == "Nghỉ ốm đau"


def test_m10_mau_cau_hoi_mo_rong():
    for cau in [
        "Quy trình xin nghỉ phép gồm những bước nào",
        "Chính sách nghỉ ốm của công ty",
        "Hướng dẫn chấm công bù khi quên check-out",
        "Thủ tục xin nghỉ việc riêng",
        "Cho mình hỏi về nghỉ kết hôn",
    ]:
        assert laCauHoiQuyChe(cau) is True
        assert laYeuCauNghiChuaRo(cau) is False


def test_m10_tra_loi_quy_phep_kem_han_muc_theo_loai():
    quy = {
        "nam": 2026,
        "tongSoNgayPhep": 12,
        "soNgayDaNghi": 2,
        "soNgayChoDuyet": 1,
        "soNgayConLai": 9,
        "hanMucTheoLoai": [
            {"tenLoai": "Nghỉ ốm đau", "mucNam": 30, "soNgayConLai": 28},
        ],
    }
    traLoi = _traLoiQuyPhep(quy, 2026)
    assert "còn lại 9 ngày" in traLoi
    assert "Nghỉ ốm đau: còn 28/30 ngày" in traLoi


def test_m10_tra_loi_quy_phep_chua_co_quy_nhung_co_han_muc():
    quy = {
        "nam": 2026,
        "tongSoNgayPhep": None,
        "soNgayDaNghi": None,
        "soNgayChoDuyet": 0,
        "soNgayConLai": None,
        "hanMucTheoLoai": [
            {"tenLoai": "Nghỉ ốm đau", "mucNam": 30, "soNgayConLai": 30},
        ],
    }
    traLoi = _traLoiQuyPhep(quy, 2026)
    assert "chưa được cấp quỹ phép năm 2026" in traLoi
    assert "Nghỉ ốm đau: còn 30/30 ngày" in traLoi

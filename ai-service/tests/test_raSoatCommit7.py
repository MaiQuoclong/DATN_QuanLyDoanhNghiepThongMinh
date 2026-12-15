"""Kiểm thử hồi quy cho Commit 7 (AI Agent: C7.1, C7.2, C7.3, C7.5, C7.6)."""

from functionCalling.trichXuat import _traLoiQuyPhep
from rag import chiaDoan, hoiDap, nhung
from textToSql.sinhSql import LoiSqlKhongHopLe, _docJson
import pytest


def test_c71_chia_doan_gioi_han_trong_cua_so_512_token():
    assert chiaDoan.TOI_DA_KY_TU == 1600
    assert chiaDoan.CHONG_KY_TU == 250
    vanBanDai = "Điều 1. Quy định chung\n" + ("Nội dung quy chế làm việc nội bộ. " * 120)
    cacDoan = chiaDoan.chiaDoan(vanBanDai)
    assert len(cacDoan) >= 3
    for d in cacDoan:
        assert len(d.noiDung) <= chiaDoan.TOI_DA_KY_TU + 200


def test_c72_lexical_boost_uu_tien_khop_dung_dieu_va_ma_tai_lieu():
    doanKhac = {
        "taiLieuId": 1,
        "maTaiLieu": "QC-CHUNG",
        "tieuDe": "Quy chế chung",
        "dieu": 2,
        "khoan": 1,
        "noiDung": "Quy định chung về nghỉ phép hàng năm.",
        "diem": 0.78,
    }
    doanDungDieu = {
        "taiLieuId": 2,
        "maTaiLieu": "QC-NGHIPHEP",
        "tieuDe": "Quy chế nghỉ phép",
        "dieu": 5,
        "khoan": 2,
        "noiDung": "Nhân viên xin nghỉ phép năm nộp đơn trước 3 ngày làm việc.",
        "diem": 0.75,
    }
    cauHoi = "Theo QC-NGHIPHEP Điều 5 khoản 2 thì xin nghỉ phép năm thế nào?"
    assert hoiDap._tinhDiemKetHop(cauHoi, doanDungDieu) > hoiDap._tinhDiemKetHop(cauHoi, doanKhac)


def test_c73_tra_loi_quy_phep_ho_tro_nam_ke_tiep():
    quy = {
        "nam": 2026,
        "tongSoNgayPhep": 12,
        "soNgayDaNghi": 4,
        "soNgayChoDuyet": 1,
        "soNgayConLai": 7,
        "hanMucTheoLoai": [],
        "quyNamSau": {
            "nam": 2027,
            "tongSoNgayPhep": 13,
            "soNgayDaNghi": 0,
            "soNgayChoDuyet": 0,
            "soNgayConLai": 13,
            "hanMucTheoLoai": [],
        },
    }
    tl2027 = _traLoiQuyPhep(quy, 2027)
    assert "năm 2027" in tl2027
    assert "còn lại 13 ngày" in tl2027
    assert "chỉ xem được" not in tl2027

    tl2029 = _traLoiQuyPhep(quy, 2029)
    assert "2026 và 2027" in tl2029

    # Năm sau chưa cấp phép năm nhưng có hạn mức nghỉ ốm -> vẫn trả lời hợp lý
    quyChuaCap = {
        **quy,
        "quyNamSau": {
            "nam": 2027,
            "soNgayConLai": None,
            "hanMucTheoLoai": [{"tenLoai": "Nghỉ ốm", "soNgayConLai": 30, "mucNam": 30}],
        },
    }
    tlChuaCap = _traLoiQuyPhep(quyChuaCap, 2027)
    assert "chưa được cấp quỹ phép năm 2027" in tlChuaCap
    assert "Nghỉ ốm" in tlChuaCap

    # Validate Pydantic QuyPhep có quyNamSau
    from functionCalling.api import QuyPhep

    model = QuyPhep(**quy)
    assert model.quyNamSau is not None and model.quyNamSau.nam == 2027


def test_c75_doc_json_raw_decode_bo_qua_ngoac_nhon_thua_va_json_phu():
    vanBan = (
        'Tham số {"phongBan": 1} -> '
        '{"sql": "SELECT COUNT(*) AS so FROM nhanvien", "giaiThich": "Đếm NV", "bieuDo": "BANG"} '
        "ghi chú {thêm}"
    )
    kq = _docJson(vanBan)
    assert kq["sql"] == "SELECT COUNT(*) AS so FROM nhanvien"
    assert kq["bieuDo"] == "BANG"

    with pytest.raises(LoiSqlKhongHopLe):
        _docJson("Không có JSON hợp lệ ở đây {abc}")


def test_c76_nhung_tach_khoa_nap_model_va_encode_theo_lo_nho():
    assert hasattr(nhung, "_khoaNap")
    assert hasattr(nhung, "_khoaEncode")
    assert nhung._khoaNap is not nhung._khoaEncode
    assert nhung.KICH_THUOC_LO == 8

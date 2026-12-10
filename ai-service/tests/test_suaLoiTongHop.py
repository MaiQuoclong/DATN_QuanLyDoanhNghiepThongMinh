"""QA tests tổng hợp cho các cải tiến AI Service trên nhánh feature/sua-loi (A7, B2, B3, E12)."""

from unittest.mock import patch

from fastapi.testclient import TestClient

import main
from rag import hoiDap
from textToSql import sinhSql


def test_suc_khoe_co_truong_nhung():
    client = TestClient(main.app)
    res = client.get("/sucKhoe")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["mayChu"] == "HOAT_DONG"
    assert data["nhung"] in ("DANG_NAP", "SAN_SANG", "LOI")


def test_sinh_sql_tu_choi_theo_pham_vi_khong_ro_ri_llm():
    gia = {"tuChoi": "Câu hỏi yêu cầu dữ liệu toàn công ty, vượt quá phạm vi phòng ban của bạn"}
    with patch("textToSql.sinhSql._goiLlmSinhSql", return_value=gia):
        kq = sinhSql.xuLyBaoCao(
            "Tổng lương toàn công ty tháng trước?",
            "PHONG_BAN",
            [3, 4],
            "2026-12-10",
            nhanVienIdNguoiHoi=3,
        )
    assert kq["loaiPhanHoi"] == sinhSql.TU_CHOI
    assert "phạm vi dữ liệu phòng ban" in kq["lyDo"]
    assert "ngân hàng" not in kq["lyDo"]


def test_rag_giu_trich_dan_khi_neu_ro_dieu_khoan():
    doan = [
        {
            "taiLieuId": 2,
            "maTaiLieu": "QC-NGHIPHEP",
            "tieuDe": "Quy chế nghỉ phép",
            "dieu": "Điều 2. Các loại nghỉ",
            "noiDung": "Nghỉ không lương không giới hạn số ngày.",
            "diem": 0.91,
        }
    ]
    traLoi = "Theo Điều 2, quy chế không giới hạn số ngày nghỉ không lương [1]."
    vanBan, nguon = hoiDap.hauKiemTrichDan(traLoi, doan)
    assert "[1]" in vanBan
    assert len(nguon) == 1

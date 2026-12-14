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


def test_moTaSchema_co_join_hints_chong_nhan_ban_dong():
    from textToSql import moTaSchema

    toanCongTy = moTaSchema.moTaChoLlm(moTaSchema.TOAN_CONG_TY)
    assert "Quy tắc JOIN chuẩn" in toanCongTy
    assert "KHÔNG JOIN hopdonglaodong cùng phieuluongnhanvien" in toanCongTy

    phongBan = moTaSchema.moTaChoLlm(moTaSchema.PHONG_BAN)
    assert "Quy tắc JOIN chuẩn" in phongBan
    assert "lichsuhopdong" not in phongBan

    caNhan = moTaSchema.moTaChoLlm(moTaSchema.CA_NHAN)
    assert "Quy tắc JOIN chuẩn" in caNhan
    assert "lichsuhopdong" not in caNhan

    heThong = moTaSchema.moTaChoLlm(moTaSchema.HE_THONG)
    assert "phieuluongnhanvien" not in heThong
    assert "Quy tắc JOIN chuẩn" not in heThong
    assert moTaSchema.moTaChoLlm("KHONG_HOP_LE") == ""


def test_baoCao_tu_choi_cau_hoi_chi_khoang_trang(monkeypatch):
    khoaTest = "khoa-test-ci-du-32-ky-tu-an-toan-2026"
    monkeypatch.setenv("AI_SERVICE_KEY", khoaTest)
    client = TestClient(main.app)
    res = client.post(
        "/noiBo/baoCao/truyVan",
        json={"cauHoi": "     ", "cheDoPhamVi": "TOAN_CONG_TY", "ngayHienTai": "2026-12-14"},
        headers={"X-Khoa-Noi-Bo": khoaTest},
    )
    assert res.status_code == 400


def test_huy_ban_nhap_bang_chat_chuyen_trang_thai_huy():
    from functionCalling import trichXuat

    dangDo = {"nguon": "BAN_NHAP", "banNhapId": 99, "loaiDon": "NGHI_PHEP", "thamSo": {}}
    with (
        patch("functionCalling.trichXuat._ngocCanhDangDo", return_value=dangDo),
        patch("lichSu.khoLichSu.chuyenTrangThaiBanNhap") as mockChuyen,
        patch(
            "lichSu.khoLichSu.themLuotHoiDap",
            return_value={"tinNhanId": 11, "thoiGian": "2026-12-14T00:00:00Z"},
        ),
    ):
        kq = trichXuat.xuLy(
            phienId=1,
            dauPhien="dau-phien",
            nguoiDungId=1,
            cauHoi="thôi không tạo nữa",
            ngayHienTai="2026-12-14",
            loaiNghiPhep=[],
        )
    assert kq["loaiPhanHoi"] == "TRA_LOI"
    mockChuyen.assert_called_once_with(99, 1, "CHO_XAC_NHAN", "HUY")

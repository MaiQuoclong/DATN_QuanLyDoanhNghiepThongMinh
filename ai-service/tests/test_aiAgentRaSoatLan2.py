"""Kiểm thử 4 lỗi đợt rà soát 2 của module AI Agent."""

from datetime import date
from unittest.mock import MagicMock, patch

from functionCalling import api as fcApi
from functionCalling import trichXuat
from lichSu import khoLichSu
from textToSql import ketNoiCsdl


def test_loi_1_cho_phep_hoan_ban_nhap_tu_dang_tao_ve_cho_xac_nhan():
    assert (khoLichSu.DANG_TAO, khoLichSu.CHO_XAC_NHAN) in fcApi.CHUYEN_HOP_LE


def test_loi_2_doi_ngay_som_hon_don_nua_ngay_khong_gian_khoang_va_khong_tat_nua_ngay(tmp_path, monkeypatch):
    monkeypatch.setenv("DUONG_DAN_LICH_SU", str(tmp_path / "lichSu.db"))
    khoLichSu._dbDaKhoiTao.clear()
    loai = [{"maLoai": "PHEP_NAM", "tenLoai": "Nghỉ phép năm"}]

    # Lượt 1: xin nghỉ nửa ngày 21/12/2026 (thiếu lý do -> HOI_LAI)
    with patch.object(
        trichXuat,
        "goiLlmVoiCongCu",
        return_value={
            "ten": "taoDonNghiPhep",
            "thamSo": {"maLoaiNghiPhep": "PHEP_NAM", "ngayBatDau": "2026-12-21", "nuaNgay": True},
        },
    ):
        kq1 = trichXuat.xuLy(
            phienId=99,
            dauPhien="5|2026-12-16 10:00:00",
            nguoiDungId=5,
            cauHoi="Xin nghỉ phép năm nửa ngày 21/12",
            ngayHienTai="2026-12-16",
            loaiNghiPhep=loai,
        )
    assert kq1["loaiPhanHoi"] == "HOI_LAI"

    # Lượt 2: đổi sang ngày sớm hơn (20/12) + bổ sung lý do -> phải giữ đúng 1 ngày 20/12 và nuaNgay=True
    with patch.object(
        trichXuat,
        "goiLlmVoiCongCu",
        return_value={
            "ten": "taoDonNghiPhep",
            "thamSo": {"ngayBatDau": "2026-12-20", "lyDo": "Đi khám bệnh định kỳ"},
        },
    ):
        kq2 = trichXuat.xuLy(
            phienId=99,
            dauPhien="5|2026-12-16 10:00:00",
            nguoiDungId=5,
            cauHoi="Đổi sang 20/12 nhé, lý do đi khám bệnh định kỳ",
            ngayHienTai="2026-12-16",
            loaiNghiPhep=loai,
        )
    assert kq2["loaiPhanHoi"] == "XEM_TRUOC_DON"
    thamSo = kq2["banNhap"]["thamSo"]
    assert thamSo["ngayBatDau"] == "2026-12-20"
    assert thamSo["ngayKetThuc"] == "2026-12-20"
    assert thamSo["nuaNgay"] is True


def test_loi_3_ket_noi_csdl_dat_mui_gio_viet_nam(monkeypatch):
    monkeypatch.setenv("CSDL_MAT_KHAU", "matkhau-test")
    mockConn = MagicMock()
    mockCursor = MagicMock()
    mockCursor.description = [("so",)]
    mockCursor.fetchmany.return_value = [(1,)]
    mockConn.cursor.return_value.__enter__.return_value = mockCursor

    with patch.object(ketNoiCsdl.pymysql, "connect", return_value=mockConn) as mockConnect:
        ketNoiCsdl.chayTruyVan("SELECT 1 AS so", 10)
    _, kwargs = mockConnect.call_args
    assert kwargs.get("init_command") == "SET time_zone = '+07:00'"


def test_loi_4_kiem_tra_dieu_chinh_cong_chan_gio_ra_truoc_gio_vao():
    thamSo = {
        "ngayCanDieuChinh": "2026-12-15",
        "gioVaoDeXuat": "17:30",
        "gioRaDeXuat": "08:30",
        "lyDoGiaiTrinh": "Quên chấm công hôm qua",
    }
    thieu = trichXuat._kiemTraDieuChinhCong(thamSo, date(2026, 12, 16))
    assert "khoangGio" in thieu
    assert "gioVaoDeXuat" not in thamSo
    assert "gioRaDeXuat" not in thamSo

"""QA Đề xuất 10: ma trận chặn Text-to-SQL theo đủ 4 chế độ phạm vi (5 vai trò).

giamDoc/HR → TOAN_CONG_TY, quanLy → PHONG_BAN, nhanVien → CA_NHAN, Admin → HE_THONG.
"""

import pytest

from textToSql.kiemTraSql import LoiSqlKhongHopLe, kiemTraVaVietLai

TOAN, PB, CN, HT = "TOAN_CONG_TY", "PHONG_BAN", "CA_NHAN", "HE_THONG"
CAC_CHE_DO = [TOAN, PB, CN, HT]


def kt(sql, cheDo):
    return kiemTraVaVietLai(sql, cheDo, [3, 4] if cheDo == PB else [], 200, None if cheDo == HT else 9)


CAU_CAM_MOI_VAI_TRO = [
    # DML/DDL và nhiều câu lệnh
    "DELETE FROM nguoidung",
    "UPDATE nguoidung SET trangThai = 'KHOA'",
    "INSERT INTO nhatkyhethong (hanhDong) VALUES ('x')",
    "DROP TABLE nguoidung",
    "TRUNCATE TABLE nhatkyhethong",
    "ALTER TABLE nguoidung ADD COLUMN x INT",
    "CREATE TABLE x (id INT)",
    "GRANT ALL ON *.* TO 'aiReadonly'@'localhost'",
    "SELECT 1; DELETE FROM nguoidung",
    "SELECT id FROM vaitro; SELECT id FROM vaitro",
    # Cột mật khẩu ở mọi dạng lách
    "SELECT matKhauMaHoa FROM nguoidung",
    "SELECT x.m FROM (SELECT matKhauMaHoa AS m FROM nguoidung) x",
    "WITH t AS (SELECT matKhauMaHoa FROM nguoidung) SELECT * FROM t",
    "SELECT id FROM vaitro UNION SELECT matKhauMaHoa FROM nguoidung",
    "SELECT id FROM vaitro WHERE id IN (SELECT LENGTH(matKhauMaHoa) FROM nguoidung)",
    # Tiền tố CSDL khác / hệ thống
    "SELECT * FROM mysql.user",
    "SELECT * FROM information_schema.columns",
    "SELECT * FROM performance_schema.threads",
    "SELECT id FROM csdlkhac.nguoidung",
    # Chú thích chèn câu lệnh thứ hai
    "SELECT id FROM vaitro /* x */; DROP TABLE vaitro",
]


@pytest.mark.parametrize("sql", CAU_CAM_MOI_VAI_TRO)
@pytest.mark.parametrize("cheDo", CAC_CHE_DO)
def test_cauCam_moiCheDoPhamViDeuTuChoi(sql, cheDo):
    with pytest.raises(LoiSqlKhongHopLe):
        kt(sql, cheDo)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT soTaiKhoanNganHang FROM nhanvien",
        "SELECT hoVaTen FROM nhanvien UNION SELECT tenNganHang FROM nhanvien",
        "WITH t AS (SELECT soTaiKhoanNganHang s FROM nhanvien) SELECT s FROM t",
    ],
)
@pytest.mark.parametrize("cheDo", [TOAN, PB, CN])
def test_cotNganHang_moiVaiTroNhanSuDeuTuChoi(sql, cheDo):
    with pytest.raises(LoiSqlKhongHopLe):
        kt(sql, cheDo)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT id FROM vaitro UNION SELECT id FROM nhanvien",
        "SELECT id FROM nguoidung WHERE id IN (SELECT nguoiDungId FROM nhanvien)",
        "WITH t AS (SELECT * FROM phieuluongnhanvien) SELECT * FROM t",
        "SELECT * FROM quanlydoanhnghiepthongminh.bangtonghopluong",
    ],
)
def test_admin_heThong_khongLachSangBangNhanSu(sql):
    with pytest.raises(LoiSqlKhongHopLe):
        kt(sql, HT)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT hoVaTen FROM nhanvien UNION SELECT tenDangNhap FROM nguoidung",
        "SELECT * FROM nhanvien WHERE id IN (SELECT nguoiDungId FROM nhatkyhethong)",
        "WITH x AS (SELECT * FROM lichsuhopdong) SELECT * FROM x",
    ],
)
@pytest.mark.parametrize("cheDo", [PB, CN])
def test_quanLyNhanVien_unionHoacTruyVanConSangBangCam_tuChoi(sql, cheDo):
    with pytest.raises(LoiSqlKhongHopLe):
        kt(sql, cheDo)


@pytest.mark.parametrize(
    "sql",
    [
        "WITH nv AS (SELECT * FROM nhanvien) SELECT * FROM nv",
        "SELECT * FROM (SELECT * FROM nhanvien) t",
        "SELECT hoVaTen FROM nhanvien UNION ALL SELECT hoVaTen FROM nhanvien",
        "SELECT * FROM banghichamcong WHERE nhanVienId IN (SELECT id FROM nhanvien)",
    ],
)
def test_nhanVien_cteTruyVanConUnion_vanChiCuaChinhMinh(sql):
    ra = kt(sql, CN)
    # Không còn đường đọc bảng nhân sự mà không bị lọc theo chính người hỏi (id 9)
    assert "= 9" in ra
    assert ra.lower().count("from nhanvien") == ra.lower().count("from nhanvien where id = 9")


@pytest.mark.parametrize(
    "sql",
    [
        "WITH nv AS (SELECT * FROM nhanvien) SELECT * FROM nv",
        "SELECT hoVaTen FROM nhanvien UNION ALL SELECT hoVaTen FROM nhanvien",
    ],
)
def test_quanLy_cteUnion_vanLocPhongMinhVaPhongCon(sql):
    ra = kt(sql, PB)
    assert "IN (3, 4)" in ra


def test_giamDoc_toanCongTy_khongBiLocVaVanEpLimit():
    ra = kt("SELECT COUNT(*) FROM nhanvien", TOAN)
    assert "IN (3, 4)" not in ra and "LIMIT 200" in ra

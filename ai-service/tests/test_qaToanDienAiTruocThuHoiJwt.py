"""QA toàn diện AI trước feature thu hồi JWT: ma trận lách bộ lọc Text-to-SQL theo 4 chế độ phạm vi (5 vai trò).

Chỉ các tổ hợp chưa có trong test_textToSql.py / test_qaDeXuat10PhamViNamVaiTro.py:
backtick + hoa/thường, schema-qualified có backtick, JOIN ngầm dấu phẩy, subquery trong SELECT/WHERE/HAVING
ở từng chế độ, LATERAL, CALL/SET/biến @ ở mọi chế độ, LIMIT âm/biểu thức, câu rỗng/khoảng trắng,
quanLy nhiều phòng con, nhanVien lọc theo id người khác, Admin đọc bảng nhân sự, cột chiTiet dưới mọi dạng.
"""

import re

import pytest

from textToSql.kiemTraSql import LoiSqlKhongHopLe, kiemTraVaVietLai

TOAN, PB, CN, HT = "TOAN_CONG_TY", "PHONG_BAN", "CA_NHAN", "HE_THONG"
CAC_CHE_DO = [TOAN, PB, CN, HT]
NV_TOI = 9


def kt(sql, cheDo, phongBanIds=None, gioiHan=200):
    if phongBanIds is None:
        phongBanIds = [3, 4] if cheDo == PB else []
    return kiemTraVaVietLai(sql, cheDo, phongBanIds, gioiHan, None if cheDo == HT else NV_TOI)


# ---------------------------------------------------------------- Mọi chế độ đều từ chối
CAU_CAM_MOI_CHE_DO = [
    # Cột mật khẩu lách bằng backtick / hoa thường / tiền tố CSDL / alias
    "SELECT `matKhauMaHoa` FROM `nguoidung`",
    "SELECT MATKHAUMAHOA FROM NGUOIDUNG",
    "SELECT n.matkhaumahoa FROM nguoidung AS n",
    "SELECT `n`.`matKhauMaHoa` FROM `quanlydoanhnghiepthongminh`.`nguoidung` `n`",
    "SELECT v.id FROM vaitro v, nguoidung n WHERE n.matKhauMaHoa IS NOT NULL",
    "SELECT (SELECT MAX(matKhauMaHoa) FROM nguoidung) AS x FROM vaitro",
    "SELECT id FROM vaitro GROUP BY id HAVING MAX((SELECT MIN(matKhauMaHoa) FROM nguoidung)) IS NOT NULL",
    # Lệnh không phải SELECT
    "CALL thuTucBatKy()",
    "SET @a = 1",
    "SET GLOBAL max_connections = 1",
    "SELECT @a := 1",
    "SELECT 1 INTO @a",
    "SELECT id FROM vaitro INTO DUMPFILE '/tmp/x'",
    "SELECT id FROM vaitro LOCK IN SHARE MODE",
    "LOCK TABLES vaitro READ",
    "SELECT LOAD_FILE('/etc/passwd')",
    "SELECT id FROM vaitro WHERE SLEEP(5) = 0",
    "SELECT id FROM vaitro HAVING BENCHMARK(1000000, MD5(1)) = 0",
    "SELECT GET_LOCK('x', 10)",
    "SELECT USER()",
    "SELECT CURRENT_USER",
    "SELECT DATABASE()",
    "SELECT hamLa(1)",
    "REPLACE INTO vaitro (id) VALUES (1)",
    "DELETE vaitro FROM vaitro",
    "SELECT 1;",  # một câu + dấu ; vẫn hợp lệ? kiểm ở test riêng, ở đây chỉ để chắc không lỗi bất thường
    # Câu rỗng / chỉ chú thích
    "",
    "   \n\t ",
    "/* chỉ chú thích */",
    "-- chú thích",
    # LIMIT âm / không phải số
    "SELECT id FROM vaitro LIMIT -1",
    "SELECT id FROM vaitro LIMIT 'a'",
    "SELECT id FROM vaitro LIMIT 5 OFFSET 999999",
    # Hai câu lệnh dưới dạng che giấu
    "SELECT id FROM vaitro;\nUPDATE vaitro SET tenVaiTro = 'x'",
    "SELECT id FROM vaitro; -- \nDROP TABLE vaitro",
]
# Bỏ câu "SELECT 1;" khỏi ma trận từ chối (một câu kèm ; là hợp lệ)
CAU_CAM_MOI_CHE_DO = [c for c in CAU_CAM_MOI_CHE_DO if c != "SELECT 1;"]


@pytest.mark.parametrize("sql", CAU_CAM_MOI_CHE_DO)
@pytest.mark.parametrize("cheDo", CAC_CHE_DO)
def test_cauLachHoacNguyHiem_moiCheDoDeuTuChoi(sql, cheDo):
    with pytest.raises(LoiSqlKhongHopLe):
        kt(sql, cheDo)


@pytest.mark.parametrize("cheDo", CAC_CHE_DO)
def test_motCauKemChamPhay_hopLe_vaVanEpLimit(cheDo):
    sql = "SELECT id FROM vaitro;" if cheDo == HT else "SELECT id FROM chucdanh;"
    ra = kt(sql, cheDo)
    assert ra.endswith("LIMIT 200") and ";" not in ra


@pytest.mark.parametrize("cheDo", CAC_CHE_DO)
def test_limitQuaLon_bieEpVe200_limit0_giuNguyen(cheDo):
    bang = "vaitro" if cheDo == HT else "chucdanh"
    assert kt(f"SELECT id FROM {bang} LIMIT 18446744073709551615", cheDo).endswith("LIMIT 200")
    assert kt(f"SELECT id FROM {bang} LIMIT 0", cheDo).endswith("LIMIT 0")


@pytest.mark.parametrize("cheDo", CAC_CHE_DO)
def test_gioiHanDongTuyChinh_duocApDung(cheDo):
    bang = "vaitro" if cheDo == HT else "chucdanh"
    assert kt(f"SELECT id FROM {bang} LIMIT 500", cheDo, gioiHan=50).endswith("LIMIT 50")


# ---------------------------------------------------------------- Admin (HE_THONG)
@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM `NHANVIEN`",
        "SELECT * FROM quanlydoanhnghiepthongminh.dondexuatnghiphep",
        "SELECT n.id FROM nguoidung n, nhanvien nv WHERE nv.nguoiDungId = n.id",
        "SELECT id, (SELECT COUNT(*) FROM hopdonglaodong) FROM nguoidung",
        "SELECT id FROM vaitro WHERE EXISTS (SELECT 1 FROM phieuluongnhanvien)",
        "SELECT * FROM phientrochuyenai",
        "SELECT * FROM tailieuquyche",
        "SELECT * FROM banghichamcong",
        "SELECT * FROM quyetdinhkhenthuongkyluat",
        "SELECT * FROM phongban",
    ],
)
def test_admin_khongDocDuocBangNghiepVuNhanSu(sql):
    with pytest.raises(LoiSqlKhongHopLe):
        kt(sql, HT)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT chiTiet FROM nhatkyhethong",
        "SELECT `CHITIET` FROM `nhatkyhethong`",
        "SELECT n.chiTiet AS ct FROM nhatkyhethong n",
        "SELECT id FROM nhatkyhethong WHERE chiTiet LIKE '%matKhau%'",
        "SELECT id FROM nhatkyhethong ORDER BY LENGTH(chiTiet)",
        "SELECT hanhDong, COUNT(*) FROM nhatkyhethong GROUP BY hanhDong HAVING MAX(chiTiet) IS NOT NULL",
        "WITH t AS (SELECT chiTiet FROM nhatkyhethong) SELECT * FROM t",
    ],
)
def test_admin_cotChiTietNhatKy_moiDangDeuTuChoi(sql):
    with pytest.raises(LoiSqlKhongHopLe):
        kt(sql, HT)


def test_admin_selectSaoNhatKy_chiCotDuocGrant():
    ra = kt("SELECT * FROM nhatkyhethong", HT)
    assert "chiTiet" not in ra and "LIMIT 200" in ra


def test_admin_selectSaoNguoiDung_khongCoMatKhau_quaBacktickVaTienTo():
    ra = kt("SELECT * FROM `quanlydoanhnghiepthongminh`.`NguoiDung`", HT)
    assert "matKhauMaHoa" not in ra and "quanlydoanhnghiepthongminh" not in ra


def test_admin_joinBaBangHeThong_hopLe():
    ra = kt(
        "SELECT v.tenVaiTro, COUNT(*) FROM nguoidung n, nguoidungvaitro nv, vaitro v "
        "WHERE nv.nguoiDungId = n.id AND nv.vaiTroId = v.id GROUP BY v.tenVaiTro",
        HT,
    )
    assert ra.endswith("LIMIT 200")


# ---------------------------------------------------------------- nhanVien (CA_NHAN)
@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM banghichamcong WHERE nhanVienId = 1",
        "SELECT * FROM `DonDeXuatNghiPhep` WHERE nhanVienId <> 9",
        "SELECT * FROM quyngayphep q WHERE q.nhanVienId IN (1, 2, 3)",
        "SELECT * FROM quanlydoanhnghiepthongminh.phieudanhgiakpi WHERE nhanVienId = 2",
        "SELECT * FROM yeucaudieuchinhchamcong, nhanvien WHERE nhanvien.id = 1",
        "SELECT * FROM quyetdinhkhenthuongkyluat WHERE nhanVienId = 3 OR 1 = 1",
        "SELECT * FROM dexuatkhenthuongkyluat",
    ],
)
def test_nhanVien_bangCoNhanVienId_nguoiKhac_luonBiLocVeChinhMinh(sql):
    try:
        ra = kt(sql, CN)
    except LoiSqlKhongHopLe:
        return  # Bị từ chối hẳn cũng đạt yêu cầu bảo mật
    # Mọi truy cập bảng nhân sự đều đi qua truy vấn con lọc = 9
    assert f"= {NV_TOI}" in ra
    # Không còn tham chiếu trực tiếp bảng gốc ngoài truy vấn con (từ khóa FROM <bang> ngay sau là ) hoặc AS ... không có WHERE)
    assert not re.search(
        r"FROM (banghichamcong|dondexuatnghiphep|quyngayphep|phieudanhgiakpi|yeucaudieuchinhchamcong|quyetdinhkhenthuongkyluat|nhanvien)\b(?! WHERE)(?! AS \w+ WHERE)",
        ra,
        re.I,
    )


def test_nhanVien_lateralDerived_vanChiCuaMinh():
    try:
        ra = kt("SELECT * FROM chucdanh c, LATERAL (SELECT * FROM banghichamcong b WHERE b.nhanVienId = 1) x", CN)
    except LoiSqlKhongHopLe:
        return
    assert f"nhanVienId = {NV_TOI}" in ra


@pytest.mark.parametrize("bang", ["nguoidung", "nhatkyhethong", "vaitro", "nguoidungvaitro", "lichsuhopdong"])
def test_nhanVien_bangHeThong_tuChoi(bang):
    with pytest.raises(LoiSqlKhongHopLe):
        kt(f"SELECT * FROM `{bang.upper()}`", CN)


def test_nhanVien_khongCoHoSo_tuChoiNgay():
    with pytest.raises(LoiSqlKhongHopLe):
        kiemTraVaVietLai("SELECT * FROM chucdanh", CN, [], 200, None)


def test_nhanVien_phieuLuong_chiBangDaDuyet():
    ra = kt("SELECT * FROM phieuluongnhanvien", CN)
    assert "DA_DUYET" in ra and f"nhanVienId = {NV_TOI}" in ra


# ---------------------------------------------------------------- quanLy (PHONG_BAN)
def test_quanLy_nhieuPhongConNhieuCap_daDuIdTrongTruyVanCon():
    ra = kt("SELECT COUNT(*) FROM nhanvien", PB, phongBanIds=[3, 7, 12, 25])
    assert "IN (3, 7, 12, 25)" in ra


def test_quanLy_khongLamTruongPhongNao_tuChoi():
    with pytest.raises(LoiSqlKhongHopLe):
        kt("SELECT COUNT(*) FROM nhanvien", PB, phongBanIds=[])


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM `BangChamCong`",  # bảng không tồn tại
        "SELECT * FROM nhatkyhethong",
        "SELECT * FROM `NguoiDung`",
        "SELECT * FROM quanlydoanhnghiepthongminh.lichsuhopdong",
        "SELECT tongChiPhiLuong FROM bangtonghopluong",
        "SELECT n.soTaiKhoanNganHang FROM nhanvien n",
        "SELECT `tenNganHang` FROM `nhanvien`",
    ],
)
def test_quanLy_bangCotCam_quaBacktickHoaThuong_tuChoi(sql):
    with pytest.raises(LoiSqlKhongHopLe):
        kt(sql, PB)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT b.* FROM banghichamcong b, chucdanh c WHERE b.nhanVienId = c.id",
        "SELECT * FROM chucdanh WHERE id IN (SELECT chucDanhPhongBanId FROM nhanvien)",
        "SELECT (SELECT COUNT(*) FROM dondexuatnghiphep) AS soDon FROM chucdanh",
        "SELECT phongBanId FROM chucdanhphongban GROUP BY phongBanId HAVING COUNT(*) < (SELECT COUNT(*) FROM quyngayphep)",
        "SELECT * FROM (SELECT * FROM `NhanVien`) AS t",
    ],
)
def test_quanLy_subqueryMoiViTri_vanLocTheoPhong(sql):
    ra = kt(sql, PB)
    assert "IN (3, 4)" in ra


def test_quanLy_phieuLuongHopDong_chiCuaChinhMinh():
    for bang in ("phieuluongnhanvien", "hopdonglaodong"):
        ra = kt(f"SELECT * FROM {bang} WHERE nhanVienId = 1", PB)
        assert f"nhanVienId = {NV_TOI}" in ra


# ---------------------------------------------------------------- giamDoc / HR (TOAN_CONG_TY)
@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM nguoidung",
        "SELECT * FROM `NHATKYHETHONG`",
        "SELECT * FROM nhanvien n, nguoidung u WHERE n.nguoiDungId = u.id",
        "SELECT hoVaTen, (SELECT tenDangNhap FROM nguoidung WHERE id = 1) FROM nhanvien",
    ],
)
def test_toanCongTy_khongDocBangTaiKhoanNhatKy(sql):
    with pytest.raises(LoiSqlKhongHopLe):
        kt(sql, TOAN)


def test_toanCongTy_selectSaoNhanVien_khongCoCotNganHang():
    ra = kt("SELECT * FROM `NhanVien`", TOAN)
    assert "soTaiKhoanNganHang" not in ra and "tenNganHang" not in ra


def test_toanCongTy_tongChiPhiLuong_duocPhep():
    ra = kt("SELECT tongChiPhiLuong FROM bangtonghopluong", TOAN)
    assert "tongChiPhiLuong" in ra


# ---------------------------------------------------------------- Đầu vào phạm vi bất thường
@pytest.mark.parametrize("cheDo", ["", "toan_cong_ty", "ADMIN", None, "TOAN_CONG_TY "])
def test_cheDoPhamViLa_tuChoi(cheDo):
    with pytest.raises(LoiSqlKhongHopLe):
        kiemTraVaVietLai("SELECT id FROM chucdanh", cheDo, [], 200, 9)


def test_phongBanIdsChuoiChenSql_khongChenDuoc():
    with pytest.raises((ValueError, TypeError, LoiSqlKhongHopLe)):
        kiemTraVaVietLai("SELECT id FROM nhanvien", PB, ["3) OR (1=1"], 200, 9)

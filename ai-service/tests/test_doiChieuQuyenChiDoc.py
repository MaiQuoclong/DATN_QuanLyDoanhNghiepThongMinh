"""Rà soát G5: whitelist Text-to-SQL (textToSql/moTaSchema.py) phải khớp GRANT của tài khoản chỉ đọc
(database/taoTaiKhoanChiDoc.sql) và cột có thật trong database/schema.sql. Hai danh sách viết tay ở hai nơi,
test này bắt lệch khi sửa một bên mà quên bên kia."""

import re
from pathlib import Path

from textToSql.moTaSchema import BANG, BANG_HE_THONG_BAO_CAO, COT_CAM_TOAN_CUC

GOC = Path(__file__).resolve().parents[2] / "database"
MAU_GRANT = re.compile(
    r"GRANT SELECT\s*(?:\(([^)]*)\))?\s*ON\s+quanlydoanhnghiepthongminh\.(\w+)\s+TO", re.IGNORECASE | re.DOTALL
)


def _docGrant() -> dict[str, set[str] | None]:
    """bảng -> tập cột được GRANT (None = cả bảng)."""
    vanBan = re.sub(r"--[^\n]*", "", (GOC / "taoTaiKhoanChiDoc.sql").read_text(encoding="utf-8"))
    ketQua: dict[str, set[str] | None] = {}
    for cot, bang in MAU_GRANT.findall(vanBan):
        ketQua[bang] = {c.strip() for c in cot.split(",")} if cot.strip() else None
    return ketQua


def _docSchema() -> dict[str, set[str]]:
    vanBan = (GOC / "schema.sql").read_text(encoding="utf-8")
    ketQua = {}
    for bang, than in re.findall(r"CREATE TABLE `(\w+)` \((.*?)\n\) ENGINE", vanBan, re.DOTALL):
        ketQua[bang] = set(re.findall(r"^\s+`(\w+)`", than, re.MULTILINE))
    return ketQua


GRANT = _docGrant()
SCHEMA = _docSchema()
WHITELIST = {ten: set(cot) for ten, (_, cot) in {**BANG, **BANG_HE_THONG_BAO_CAO}.items()}


def test_doc_duoc_hai_file():
    assert len(GRANT) >= 20 and len(SCHEMA) == 25


def test_moi_bang_whitelist_deu_duoc_grant_va_nguoc_lai():
    assert set(WHITELIST) == set(GRANT), "Bảng whitelist và bảng GRANT lệch nhau"


def test_cot_whitelist_ton_tai_trong_schema():
    for bang, cot in WHITELIST.items():
        assert cot <= SCHEMA[bang], f"{bang}: cột không có trong schema {cot - SCHEMA[bang]}"


def test_cot_whitelist_nam_trong_grant_theo_cot():
    for bang, cot in WHITELIST.items():
        if GRANT[bang] is not None:
            assert cot <= GRANT[bang], f"{bang}: whitelist có cột chưa GRANT {cot - GRANT[bang]}"


def test_cot_cam_khong_nam_trong_whitelist_hay_grant():
    for bang, cot in WHITELIST.items():
        assert not cot & COT_CAM_TOAN_CUC, f"{bang}: whitelist chứa cột cấm"
        if GRANT[bang] is not None:
            assert not GRANT[bang] & COT_CAM_TOAN_CUC, f"{bang}: GRANT cột cấm"


def test_bang_grant_ca_bang_khong_chua_cot_cam():
    # GRANT cả bảng thì bảng đó không được có cột cấm (vd matKhauMaHoa, soTaiKhoanNganHang) trong schema
    for bang, cot in GRANT.items():
        if cot is None:
            assert not SCHEMA[bang] & COT_CAM_TOAN_CUC, f"{bang}: GRANT cả bảng nhưng có cột cấm"

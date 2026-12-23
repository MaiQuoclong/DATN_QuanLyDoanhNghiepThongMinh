"""Kiểm tra + viết lại SQL do LLM sinh trước khi chạy bằng tài khoản chỉ đọc.

Nhiều lớp (lớp chính vẫn là quyền DB của aiReadonly): một câu SELECT/UNION, cấm DML/DDL/khóa/biến/hàm nguy hiểm,
bảng/cột theo danh sách trắng của vai trò, thay bảng nhân sự bằng truy vấn con theo phạm vi, ép LIMIT.
Phạm vi: TOAN_CONG_TY (giamDoc/HR) | PHONG_BAN (quanLy; riêng lương/hợp đồng chỉ của chính mình) |
CA_NHAN (nhanVien: mọi bảng ép nhanVienId = chính mình, phiếu lương chỉ kỳ đã duyệt) | HE_THONG (Admin: chỉ tài khoản,
vai trò, nhật ký; cột theo GRANT). Phạm vi được ép bằng truy vấn con thay bảng, không dựa vào việc LLM tự lọc.
Với quanLy, cột tham chiếu người (nguoiDuyetId, truongBoPhanId...) ngoài phạm vi bị che thành NULL trong truy vấn con,
nên SELECT *, bí danh, JOIN, WHERE, GROUP BY trên cột đó đều chỉ thấy id trong phạm vi.
Chỉ chạy chuỗi SQL sinh lại từ cây cú pháp (bỏ chú thích), không bao giờ chạy chuỗi gốc LLM trả về.
"""

import sqlglot
from sqlglot import exp
from sqlglot.errors import SqlglotError

from textToSql.moTaSchema import (
    BANG,
    BANG_BAN_THAN_PHONG_BAN,
    BANG_CO_NHAN_VIEN_ID,
    BANG_HE_THONG_BAO_CAO,
    CA_NHAN,
    CHE_DO_PHAM_VI,
    COT_CAM_TOAN_CUC,
    COT_NHAN_VIEN_CAM,
    COT_THAM_CHIEU_NGUOI,
    HE_THONG,
    PHONG_BAN,
    TOAN_CONG_TY,
    bangDuocPhep,
    cotCuaBang,
)

# Bảng không có trong danh sách trắng (CTE không được đặt trùng tên, kể cả ở vai trò không được dùng)
BANG_HE_THONG = {"nguoidung", "nguoidungvaitro", "vaitro", "nhatkyhethong", "phientrochuyenai", "tailieuquyche"}
# quanLy: bảng danh mục không lọc (tường minh; bảng ngoài danh sách này phải có nhánh lọc)
BANG_DANH_MUC = {"phongban", "chucdanh", "chucdanhphongban", "loainghiphep", "kydanhgiakpi", "chitieukpi"}

DO_DAI_TOI_DA = 4000
OFFSET_TOI_DA = 10000
SO_BANG_TOI_DA = 8
SO_JOIN_TOI_DA = 6
DO_SAU_TRUY_VAN_CON_TOI_DA = 3

HAM_CAM = {
    "SLEEP",
    "BENCHMARK",
    "LOAD_FILE",
    "GET_LOCK",
    "RELEASE_LOCK",
    "RELEASE_ALL_LOCKS",
    "IS_FREE_LOCK",
    "IS_USED_LOCK",
    "MASTER_POS_WAIT",
    "MASTER_GTID_WAIT",
    "USER",
    "CURRENT_USER",
    "SESSION_USER",
    "SYSTEM_USER",
    "DATABASE",
    "SCHEMA",
    "VERSION",
    "UUID",
    "UUID_SHORT",
    "CONNECTION_ID",
    "LAST_INSERT_ID",
    "ROW_COUNT",
    "FOUND_ROWS",
    "SYS_EVAL",
    "SYS_EXEC",
    "EXTRACTVALUE",
    "UPDATEXML",
    # Chống SQL DoS (cạn RAM / CPU / ReDoS)
    "REPEAT",
    "PAD",
    "LPAD",
    "RPAD",
    "SPACE",
    "POW",
    "POWER",
    "EXP",
    "REGEXP",
    "RLIKE",
    "REGEXP_LIKE",
    "REGEXP_REPLACE",
    "REGEXP_SUBSTR",
    "REGEXP_INSTR",
    "WEIGHT_STRING",
    "REPLACE",
}

# Hàm CURRENT_* chỉ cho phép ngày/giờ (chặn CURRENT_USER, CURRENT_SCHEMA = DATABASE(), CURRENT_VERSION = VERSION())
HAM_HIEN_TAI_DUOC_PHEP = tuple(
    getattr(exp, ten) for ten in ("CurrentDate", "CurrentTime", "CurrentTimestamp", "CurrentDatetime") if hasattr(exp, ten)
)

# Hàm sqlglot không nhận ra (exp.Anonymous) chỉ cho phép khi nằm trong danh sách này
HAM_LA_DUOC_PHEP = {
    "NOW",
    "SYSDATE",
    "MONTHNAME",
    "DAYNAME",
    "PERIOD_DIFF",
    "ADDDATE",
    "SUBDATE",
    "DATE_FORMAT",
    "DATEDIFF",
    "TIMESTAMPDIFF",
    "WEEK",
    "WEEKDAY",
    "DAYOFWEEK",
    "DAYOFMONTH",
    "QUARTER",
    "LAST_DAY",
    "CURDATE",
    "CURTIME",
    "MAKEDATE",
    "FIELD",
    "TIME_TO_SEC",
    "SEC_TO_TIME",
    "TIMEDIFF",
    "IFNULL",
    "NULLIF",
    "GROUP_CONCAT",
    "FORMAT",
    "TRUNCATE",
}

NODE_CAM = tuple(
    getattr(exp, ten)
    for ten in (
        "Insert",
        "Update",
        "Delete",
        "Drop",
        "Create",
        "Alter",
        "Command",
        "Set",
        "Into",
        "Lock",
        "Merge",
        "TruncateTable",
        "Use",
        "Grant",
        "Transaction",
        "Commit",
        "Rollback",
        "Parameter",
        "SessionParameter",
        "Placeholder",
        "LoadData",
    )
    if hasattr(exp, ten)
)


class LoiSqlKhongHopLe(Exception):
    """SQL bị từ chối; message là lý do tiếng Việt hiển thị cho người dùng."""


# 25 bảng thật của database/schema.sql: phân biệt "bảng không tồn tại" (LLM gõ sai) với "bảng có thật nhưng không được phép"
BANG_TRONG_SCHEMA = frozenset(
    "banghichamcong bangtonghopluong chitietdanhgiakpi chitieukpi chucdanh chucdanhphongban dexuatkhenthuongkyluat "
    "dondexuatnghiphep hopdonglaodong kydanhgiakpi lichsuhopdong loainghiphep nguoidung nguoidungvaitro nhanvien "
    "nhatkyhethong phientrochuyenai phieudanhgiakpi phieuluongnhanvien phongban quyetdinhkhenthuongkyluat quyngayphep "
    "tailieuquyche vaitro yeucaudieuchinhchamcong".split()
)


class LoiBangKhongTonTai(LoiSqlKhongHopLe):
    """Tên bảng không có trong schema (thường do LLM gõ sai): sinhSql cho LLM sửa đúng một lần (AIQ-J-04)."""


def _phanTich(sql: str) -> exp.Expression:
    if not sql or not sql.strip():
        raise LoiSqlKhongHopLe("Không sinh được câu truy vấn")
    if len(sql) > DO_DAI_TOI_DA:
        raise LoiSqlKhongHopLe("Câu truy vấn quá dài")
    try:
        cauLenh = [c for c in sqlglot.parse(sql, read="mysql") if c is not None]
    except SqlglotError as loi:
        raise LoiSqlKhongHopLe("Câu truy vấn không đúng cú pháp hỗ trợ") from loi
    if len(cauLenh) != 1:
        raise LoiSqlKhongHopLe("Chỉ được chạy đúng một câu truy vấn")
    goc = cauLenh[0]
    if not isinstance(goc, (exp.Select, exp.SetOperation)) or isinstance(goc, exp.Subquery):
        raise LoiSqlKhongHopLe("Chỉ hỗ trợ truy vấn đọc dữ liệu (SELECT)")
    return goc


def _tenHam(node: exp.Func) -> str:
    if isinstance(node, exp.Anonymous):
        return str(node.name).upper()
    return node.sql_name().upper()


def _doSauTruyVanCon(node: exp.Expression) -> int:
    sau = 0
    cha = node.parent
    while cha is not None:
        if isinstance(cha, exp.Subquery):
            sau += 1
        cha = cha.parent
    return sau


def _coDieuKienNoiTrongWhere(where: exp.Expression | None) -> bool:
    """Kiểm tra WHERE có chứa phép so sánh nối giữa 2 cột khác bảng (hoặc 2 cột khác nhau) để chống lách bằng WHERE a.id > 0 AND b.id > 0."""
    if where is None:
        return False
    for cmp_node in where.find_all((exp.EQ, exp.NEQ, exp.GT, exp.GTE, exp.LT, exp.LTE)):
        if isinstance(cmp_node.left, exp.Column) and isinstance(cmp_node.right, exp.Column):
            bangTrai = (cmp_node.left.table or "").lower()
            bangPhai = (cmp_node.right.table or "").lower()
            if bangTrai and bangPhai and bangTrai != bangPhai:
                return True
            if not (bangTrai and bangPhai) and cmp_node.left.sql() != cmp_node.right.sql():
                return True
    return False


def _kiemTraCauTruc(goc: exp.Expression) -> None:
    soJoin = 0
    for node in goc.walk():
        if isinstance(node, NODE_CAM):
            raise LoiSqlKhongHopLe("Chỉ hỗ trợ truy vấn đọc dữ liệu (SELECT)")
        if isinstance(node, exp.Select) and node.args.get("locks"):
            raise LoiSqlKhongHopLe("Không được khóa dữ liệu khi truy vấn")
        if isinstance(node, exp.Subquery) and _doSauTruyVanCon(node) + 1 > DO_SAU_TRUY_VAN_CON_TOI_DA:
            raise LoiSqlKhongHopLe("Câu truy vấn lồng nhau quá sâu")
        if isinstance(node, exp.Join):
            soJoin += 1
            if soJoin > SO_JOIN_TOI_DA:
                raise LoiSqlKhongHopLe("Câu truy vấn ghép quá nhiều bảng")
            phia = str(node.args.get("side") or "").upper()
            kieu = str(node.args.get("kind") or "").upper()
            phuongThuc = str(node.args.get("method") or "").upper()
            khongDieuKien = node.args.get("on") is None and node.args.get("using") is None
            whereCha = node.parent.args.get("where") if isinstance(node.parent, exp.Select) else None
            laTichDeCacAn = khongDieuKien and phia == "" and kieu == "" and not _coDieuKienNoiTrongWhere(whereCha)
            if (
                kieu == "CROSS"
                or phuongThuc == "NATURAL"
                or laTichDeCacAn
                or (khongDieuKien and (phia in {"LEFT", "RIGHT", "FULL"} or kieu in {"INNER", "OUTER", "STRAIGHT", "STRAIGHT_JOIN"}))
            ):
                raise LoiSqlKhongHopLe("Không hỗ trợ phép ghép tích Đề-các hoặc NATURAL JOIN")
        if isinstance(node, exp.RegexpLike) or type(node).__name__.startswith("Regexp"):
            raise LoiSqlKhongHopLe("Không được dùng biểu thức chính quy (REGEXP/RLIKE)")
        if isinstance(node, exp.Func):
            ten = _tenHam(node)
            if ten in HAM_CAM or (type(node).__name__.startswith("Current") and type(node) not in HAM_HIEN_TAI_DUOC_PHEP):
                raise LoiSqlKhongHopLe(f"Không được dùng hàm {ten}")
            if isinstance(node, exp.Anonymous) and ten not in HAM_LA_DUOC_PHEP:
                # Tên hàm lạ do LLM sinh: không đưa nguyên văn lên giao diện (chống chèn chữ qua prompt injection)
                raise LoiSqlKhongHopLe("Câu truy vấn dùng hàm không được hỗ trợ")


def _tenCsdlDuAn() -> str:
    from cauHinh import layCauHinh

    return (layCauHinh().csdlTen or "quanlydoanhnghiepthongminh").lower()


def _kiemTraBangCot(goc: exp.Expression, cheDoPhamVi: str) -> list[exp.Table]:
    """Trả danh sách node bảng thật (không tính CTE) để viết lại phạm vi."""
    duocPhep = bangDuocPhep(cheDoPhamVi)
    # CTE chỉ được khai báo ở cấp gốc: CTE lồng trong truy vấn con chỉ có hiệu lực trong scope đó, nếu gom tên
    # toàn cây thì bảng thật cùng tên ở ngoài bị bỏ qua kiểm tra (lỗ quanLy đọc phieuluongnhanvien).
    withGoc = goc.args.get("with_") or goc.args.get("with")
    for w in goc.find_all(exp.With):
        if w is not withGoc:
            raise LoiSqlKhongHopLe("Chỉ hỗ trợ WITH ở đầu câu truy vấn")
        if w.args.get("recursive"):
            raise LoiSqlKhongHopLe("Không hỗ trợ truy vấn đệ quy (WITH RECURSIVE)")
    tenCte = {cte.alias_or_name.lower() for cte in goc.find_all(exp.CTE)}
    if tenCte & (set(BANG) | BANG_HE_THONG):
        raise LoiSqlKhongHopLe("Tên CTE không được trùng tên bảng")

    bangThat = []
    for bang in goc.find_all(exp.Table):
        if not bang.name:
            raise LoiSqlKhongHopLe("Nguồn dữ liệu không được hỗ trợ")
        tienTo = bang.args.get("db")
        # Chấp nhận tiền tố đúng CSDL của dự án (LLM hay sinh `quanlydoanhnghiepthongminh.nhanvien`): bỏ tiền tố
        # để bảng vẫn bị thay bằng truy vấn con phạm vi. CSDL khác / information_schema / catalog → từ chối.
        if tienTo is not None and not bang.args.get("catalog") and tienTo.name.lower() == _tenCsdlDuAn():
            bang.set("db", None)
        elif tienTo is not None or bang.args.get("catalog"):
            raise LoiSqlKhongHopLe("Không được truy vấn CSDL hệ thống hoặc CSDL khác")
        ten = bang.name.lower()
        if ten in tenCte:
            continue
        if ten not in duocPhep:
            if ten in {"hopdonglaodong", "lichsuhopdong", "bangtonghopluong", "phieuluongnhanvien"}:
                raise LoiSqlKhongHopLe("Bạn không có quyền truy vấn dữ liệu lương/hợp đồng")
            # Chỉ nêu tên khi là bảng thật trong schema; tên lạ do LLM sinh không hiện nguyên văn
            if ten in BANG:
                raise LoiSqlKhongHopLe(f"Không được truy vấn bảng {ten}")
            if ten not in BANG_TRONG_SCHEMA:
                raise LoiBangKhongTonTai("Câu truy vấn dùng bảng không được hỗ trợ")
            raise LoiSqlKhongHopLe("Câu truy vấn dùng bảng không được hỗ trợ")
        bangThat.append(bang)
    if len(bangThat) > SO_BANG_TOI_DA:
        raise LoiSqlKhongHopLe("Câu truy vấn dùng quá nhiều bảng")

    # HE_THONG không có bảng nhanvien; nguoiDungId ở đó là khóa liên kết tài khoản (nguoidungvaitro, nhatkyhethong)
    cotCam = COT_CAM_TOAN_CUC if cheDoPhamVi == HE_THONG else COT_CAM_TOAN_CUC | COT_NHAN_VIEN_CAM
    cotCam = {c.lower() for c in cotCam}
    if cheDoPhamVi != TOAN_CONG_TY:
        # Tổng quỹ lương công ty chỉ giamDoc/HR xem (tên cột chỉ có ở bangtonghopluong): từ chối rõ ràng
        cotCam.add("tongchiphiluong")
    if cheDoPhamVi == HE_THONG:
        # Nội dung nhật ký (chiTiet) không được GRANT cho Admin: từ chối rõ ràng thay vì để CSDL báo lỗi cột
        cotCam.add("chitiet")
    for cot in goc.find_all(exp.Column):
        if cot.name.lower() in cotCam:
            raise LoiSqlKhongHopLe(f"Không được truy vấn cột {cot.name}")
    return bangThat


class _PhamVi:
    """Phạm vi đã chuẩn hóa: dieuKienNguoi là vế phải SQL cho "id nhân viên này được thấy" (IN (...) / = id)."""

    def __init__(self, cheDo: str, phongBanIds: list[int], nhanVienId: int | None):
        self.cheDo = cheDo
        self.phongBanIds = phongBanIds
        # -1: không khớp nhân viên nào (người hỏi không có hồ sơ) → bảng "của chính mình" rỗng, không lỗi
        self.nhanVienId = int(nhanVienId) if nhanVienId else -1
        if cheDo == PHONG_BAN:
            self.dieuKienNguoi = f"IN ({_truyVanNhanVienTrongPhamVi(phongBanIds, self.nhanVienId)})"
        else:
            self.dieuKienNguoi = f"= {self.nhanVienId}"


def _truyVanNhanVienTrongPhamVi(phongBanIds: list[int], nhanVienId: int = -1) -> str:
    danhSach = ", ".join(str(int(i)) for i in phongBanIds)
    themBanThan = f" OR id = {int(nhanVienId)}" if nhanVienId > 0 else ""
    return (
        "SELECT id FROM nhanvien WHERE chucDanhPhongBanId IN "
        f"(SELECT id FROM chucdanhphongban WHERE phongBanId IN ({danhSach})){themBanThan}"
    )


def _danhSachCotDaChe(tenBang: str, phamVi: _PhamVi) -> str:
    """Danh sách cột của bảng, cột tham chiếu người ngoài phạm vi -> NULL (giữ tên cột)."""
    return ", ".join(
        f"CASE WHEN {cot} {phamVi.dieuKienNguoi} THEN {cot} ELSE NULL END AS {cot}" if cot in COT_THAM_CHIEU_NGUOI else cot
        for cot in cotCuaBang(tenBang, phamVi.cheDo)
    )


def _coCotThamChieuNguoi(tenBang: str) -> bool:
    return any(cot in COT_THAM_CHIEU_NGUOI for cot in cotCuaBang(tenBang))


def _bangCuaBanThan(tenBang: str, phamVi: _PhamVi) -> str:
    """Bảng lương/hợp đồng: chỉ của chính người hỏi; phiếu lương chỉ thuộc bảng lương đã duyệt."""
    if tenBang == "bangtonghopluong":
        return f"SELECT {', '.join(cotCuaBang(tenBang, phamVi.cheDo))} FROM bangtonghopluong WHERE trangThai = 'DA_DUYET'"
    sql = f"SELECT {_danhSachCotDaChe(tenBang, phamVi)} FROM {tenBang} WHERE nhanVienId = {phamVi.nhanVienId}"
    if tenBang == "phieuluongnhanvien":
        sql += " AND bangTongHopLuongId IN (SELECT id FROM bangtonghopluong WHERE trangThai = 'DA_DUYET')"
    return sql


def _truyVanThayThe(tenBang: str, phamVi: _PhamVi) -> str:
    """Truy vấn con thay cho bảng gốc. nhanvien luôn thay (chỉ cột được GRANT, để `*` không lỗi quyền cột)."""
    cheDo = phamVi.cheDo
    if cheDo == HE_THONG:
        if tenBang not in BANG_HE_THONG_BAO_CAO:
            raise LoiSqlKhongHopLe(f"Không được truy vấn bảng {tenBang}")
        # Chỉ cột được GRANT (nguoidung không có matKhauMaHoa, nhatkyhethong không có chiTiet)
        return f"SELECT {', '.join(cotCuaBang(tenBang, cheDo))} FROM {tenBang}"
    if tenBang == "nhanvien":
        sql = f"SELECT {', '.join(cotCuaBang('nhanvien'))} FROM nhanvien"
        if cheDo == PHONG_BAN:
            danhSach = ", ".join(str(int(i)) for i in phamVi.phongBanIds)
            themBanThan = f" OR id = {int(phamVi.nhanVienId)}" if phamVi.nhanVienId > 0 else ""
            sql += f" WHERE chucDanhPhongBanId IN (SELECT id FROM chucdanhphongban WHERE phongBanId IN ({danhSach})){themBanThan}"
        elif cheDo == CA_NHAN:
            sql += f" WHERE id = {phamVi.nhanVienId}"
        return sql
    if cheDo == TOAN_CONG_TY:
        # hopdonglaodong có GRANT theo cột (ẩn duongDanFileHopDong): viết lại giống nhanvien để SELECT * không lỗi 1143
        if tenBang == "hopdonglaodong":
            return f"SELECT {', '.join(cotCuaBang('hopdonglaodong'))} FROM hopdonglaodong"
        return ""
    if tenBang in BANG_BAN_THAN_PHONG_BAN:
        return _bangCuaBanThan(tenBang, phamVi)
    if tenBang == "dexuatkhenthuongkyluat":
        # quanLy chỉ xem đề xuất DO MÌNH TẠO, không xem đề xuất về chính mình (khớp web + phan-quyen.md)
        return (
            f"SELECT {_danhSachCotDaChe(tenBang, phamVi)} FROM dexuatkhenthuongkyluat "
            f"WHERE nguoiDeXuatId = {int(phamVi.nhanVienId)} AND nhanVienId <> {int(phamVi.nhanVienId)}"
        )
    if tenBang in BANG_CO_NHAN_VIEN_ID:
        cot = _danhSachCotDaChe(tenBang, phamVi) if _coCotThamChieuNguoi(tenBang) else "*"
        return f"SELECT {cot} FROM {tenBang} WHERE nhanVienId {phamVi.dieuKienNguoi}"
    if tenBang == "chitietdanhgiakpi":
        return (
            "SELECT * FROM chitietdanhgiakpi WHERE phieuDanhGiaKPIId IN "
            f"(SELECT id FROM phieudanhgiakpi WHERE nhanVienId {phamVi.dieuKienNguoi})"
        )
    if tenBang in BANG_DANH_MUC:
        if _coCotThamChieuNguoi(tenBang):
            # phongban: giữ mọi phòng nhưng che truongBoPhanId ngoài phạm vi
            return f"SELECT {_danhSachCotDaChe(tenBang, phamVi)} FROM {tenBang}"
        return ""  # bảng danh mục: không chứa dữ liệu cá nhân, không lọc
    # Bảng mới thêm vào BANG mà chưa khai báo cách lọc → từ chối (mặc định đóng, không lộ toàn công ty)
    raise LoiSqlKhongHopLe(f"Không được truy vấn bảng {tenBang}")


def _vietLaiPhamVi(bangThat: list[exp.Table], phamVi: _PhamVi) -> None:
    for bang in bangThat:
        ten = bang.name.lower()
        sqlThay = _truyVanThayThe(ten, phamVi)
        if not sqlThay:
            continue
        bietDanh = bang.alias or bang.name
        truyVanCon = sqlglot.parse_one(sqlThay, read="mysql").subquery(exp.to_identifier(bietDanh))
        bang.replace(truyVanCon)


def _giaTriSo(node: exp.Expression | None) -> int | None:
    if node is None:
        return None
    if isinstance(node, exp.Literal) and not node.is_string:
        try:
            return int(node.this)
        except ValueError:
            pass
    raise LoiSqlKhongHopLe("LIMIT/OFFSET phải là số nguyên")


def _epLimit(goc: exp.Expression, gioiHanDong: int) -> exp.Expression:
    # Kiểm tra mọi LIMIT/OFFSET trong toàn cây (kể cả bên trong UNION/subquery) trước khi bọc gốc
    for nodeLimit in goc.find_all(exp.Limit):
        soDong = _giaTriSo(nodeLimit.expression)
        if soDong is None or soDong < 0:
            raise LoiSqlKhongHopLe("LIMIT phải là số nguyên không âm")
        if nodeLimit.args.get("offset") is not None:
            off = _giaTriSo(nodeLimit.args["offset"])
            if off is None or not 0 <= off <= OFFSET_TOI_DA:
                raise LoiSqlKhongHopLe(f"OFFSET tối đa {OFFSET_TOI_DA}")
    for nodeOffset in goc.find_all(exp.Offset):
        off = _giaTriSo(nodeOffset.expression)
        if off is None or not 0 <= off <= OFFSET_TOI_DA:
            raise LoiSqlKhongHopLe(f"OFFSET tối đa {OFFSET_TOI_DA}")

    if isinstance(goc, exp.SetOperation):
        # UNION: bọc ngoài để LIMIT áp cho toàn bộ kết quả
        goc = exp.select("*").from_(goc.subquery("ketQua"))

    limit = goc.args.get("limit")
    if isinstance(limit, exp.Limit):
        soDong = _giaTriSo(limit.expression)
        if soDong is None or soDong > gioiHanDong:
            limit.set("expression", exp.Literal.number(gioiHanDong))
    else:
        goc = goc.limit(gioiHanDong)
    return goc


def kiemTraVaVietLai(
    sql: str,
    cheDoPhamVi: str,
    phongBanIds: list[int] | None,
    gioiHanDong: int = 200,
    nhanVienId: int | None = None,
) -> str:
    """Trả SQL an toàn để chạy (đã viết lại phạm vi, ép LIMIT). Ném LoiSqlKhongHopLe nếu bị từ chối.

    nhanVienId: hồ sơ của người hỏi (Express lấy từ JWT) - bắt buộc với CA_NHAN; với PHONG_BAN dùng cho
    bảng lương/hợp đồng của chính mình."""
    if cheDoPhamVi not in CHE_DO_PHAM_VI:
        raise LoiSqlKhongHopLe("Phạm vi truy vấn không hợp lệ")
    phongBanIds = [int(i) for i in (phongBanIds or [])]
    if cheDoPhamVi == PHONG_BAN and not phongBanIds:
        raise LoiSqlKhongHopLe("Bạn chưa phụ trách phòng ban nào")
    if cheDoPhamVi == CA_NHAN and not nhanVienId:
        raise LoiSqlKhongHopLe("Tài khoản chưa gắn hồ sơ nhân viên nên không có dữ liệu cá nhân để báo cáo")
    phamVi = _PhamVi(cheDoPhamVi, phongBanIds, nhanVienId)

    goc = _phanTich(sql)
    _kiemTraCauTruc(goc)
    bangThat = _kiemTraBangCot(goc, cheDoPhamVi)
    _vietLaiPhamVi(bangThat, phamVi)
    goc = _epLimit(goc, gioiHanDong)
    return goc.sql(dialect="mysql", comments=False)

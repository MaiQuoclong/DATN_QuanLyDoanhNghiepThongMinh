"""Đọc văn bản thuần từ tệp quy chế (.md, .pdf, .docx) và chặn đường dẫn ra ngoài thư mục tài liệu."""

import unicodedata
import zipfile
from pathlib import Path, PureWindowsPath

DUOI_HO_TRO = {".md", ".pdf", ".docx"}
SO_TRANG_PDF_TOI_DA = 300
DUNG_LUONG_DOCX_GIAI_NEN_TOI_DA = 20 * 1024 * 1024  # 20MB chống ZIP bomb
SO_MUC_DOCX_TOI_DA = 500
DO_DAI_VAN_BAN_TOI_DA = 500_000


class LoiDocTaiLieu(Exception):
    """Lỗi nghiệp vụ khi đọc tệp; code là HTTP trả về cho Express (400/404)."""

    def __init__(self, code: int, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def giaiDuongDan(thuMucGoc: Path, duongDanTep: str) -> Path:
    """Đường dẫn tuyệt đối của tệp; giá trị trỏ ra ngoài thư mục gốc (../, tuyệt đối) bị từ chối."""
    try:
        goc = thuMucGoc.resolve()
        tuongDoi = Path(duongDanTep.replace("\\", "/"))
        # PureWindowsPath: chặn "C:/..." cả khi chạy Linux (Path Linux coi "C:" là tên thư mục thường)
        if not duongDanTep or "\x00" in duongDanTep or tuongDoi.is_absolute() or PureWindowsPath(duongDanTep).drive:
            raise LoiDocTaiLieu(400, "Đường dẫn tệp tài liệu không hợp lệ")
        tuyetDoi = (goc / tuongDoi).resolve()
        if tuyetDoi == goc or not tuyetDoi.is_relative_to(goc):
            raise LoiDocTaiLieu(400, "Đường dẫn tệp tài liệu không hợp lệ")
        return tuyetDoi
    except LoiDocTaiLieu:
        raise
    except (ValueError, OSError) as loi:
        raise LoiDocTaiLieu(400, "Đường dẫn tệp tài liệu không hợp lệ") from loi


def _docPdf(duongDan: Path) -> str:
    from pypdf import PdfReader

    trang = PdfReader(str(duongDan)).pages
    if len(trang) > SO_TRANG_PDF_TOI_DA:
        raise LoiDocTaiLieu(400, f"Tệp PDF vượt quá giới hạn {SO_TRANG_PDF_TOI_DA} trang")
    cacTrang = []
    tongKyTu = 0
    for t in trang:
        chu = t.extract_text() or ""
        tongKyTu += len(chu) + 1
        if tongKyTu > DO_DAI_VAN_BAN_TOI_DA:
            raise LoiDocTaiLieu(400, f"Nội dung tài liệu vượt quá giới hạn {DO_DAI_VAN_BAN_TOI_DA} ký tự")
        cacTrang.append(chu)
    return "\n".join(cacTrang)


def _docDocx(duongDan: Path) -> str:
    with zipfile.ZipFile(duongDan) as tepNen:
        thongTin = tepNen.infolist()
        if len(thongTin) > SO_MUC_DOCX_TOI_DA or sum(m.file_size for m in thongTin) > DUNG_LUONG_DOCX_GIAI_NEN_TOI_DA:
            raise LoiDocTaiLieu(400, "Tệp .docx có dung lượng giải nén vượt quá giới hạn cho phép")
        # Đọc thực tế theo khối 64KB: không tin header file_size (kẻ tấn công có thể giả mạo header nhỏ hơn thực tế)
        tongByte = 0
        for muc in thongTin:
            with tepNen.open(muc) as luong:
                while khoi := luong.read(65536):
                    tongByte += len(khoi)
                    if tongByte > DUNG_LUONG_DOCX_GIAI_NEN_TOI_DA:
                        raise LoiDocTaiLieu(400, "Tệp .docx có dung lượng giải nén vượt quá giới hạn cho phép")
    from docx import Document

    taiLieu = Document(str(duongDan))
    cacDong = [doan.text for doan in taiLieu.paragraphs if doan.text.strip()]
    for bang in taiLieu.tables:
        for hang in bang.rows:
            o = [cell.text.strip().replace("\n", " ") for cell in hang.cells]
            if any(o):
                cacDong.append(" | ".join(o))
    return "\n".join(cacDong)


def docVanBan(duongDan: Path) -> str:
    """Văn bản đã chuẩn hóa Unicode NFC (chữ Việt tổ hợp "Điều" vẫn khớp regex chia đoạn)."""
    duoi = duongDan.suffix.lower()
    if duoi not in DUOI_HO_TRO:
        raise LoiDocTaiLieu(400, "Chỉ hỗ trợ tệp .pdf, .docx hoặc .md")
    if not duongDan.is_file():
        raise LoiDocTaiLieu(404, "Không tìm thấy tệp tài liệu trên máy chủ")
    try:
        if duoi == ".md":
            if duongDan.stat().st_size > DO_DAI_VAN_BAN_TOI_DA * 4:
                raise LoiDocTaiLieu(400, "Nội dung tài liệu quá dài so với giới hạn lập chỉ mục")
            vanBan = duongDan.read_text(encoding="utf-8")
        elif duoi == ".pdf":
            vanBan = _docPdf(duongDan)
        else:
            vanBan = _docDocx(duongDan)
    except LoiDocTaiLieu:
        raise
    except Exception as loi:  # pypdf/python-docx ném nhiều loại lỗi khi tệp hỏng
        raise LoiDocTaiLieu(400, f"Tệp {duoi} bị hỏng hoặc không đọc được") from loi
    vanBan = unicodedata.normalize("NFC", vanBan).replace("\r\n", "\n").replace("\r", "\n")
    if len(vanBan) > DO_DAI_VAN_BAN_TOI_DA:
        raise LoiDocTaiLieu(400, "Nội dung tài liệu quá dài so với giới hạn lập chỉ mục")
    if not vanBan.strip():
        # PDF scan (chỉ có ảnh) không có lớp chữ: chưa hỗ trợ OCR
        raise LoiDocTaiLieu(400, "Tài liệu không có nội dung văn bản (PDF dạng ảnh scan chưa được hỗ trợ)")
    return vanBan

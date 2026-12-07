"""QA 2026-12-07 lượt 3: từ khóa ý định tạo đơn (có dấu / không dấu / hoa / viết tắt), câu quy chế thuần,
câu đòi hành động không được phép, và ngữ cảnh ngày gửi LLM. LLM + RAG luôn mock; SQLite tạm theo conftest."""

from datetime import date

import pytest

from functionCalling import congCu, trichXuat
from functionCalling.tuKhoa import boDau, coYDinhTaoDon, laYeuCauNghiChuaRo
from lichSu import khoLichSu

DAU = "5|2026-11-11 08:00:00"
NGAY = "2026-11-11"  # Thứ Tư
LOAI = [
    {"maLoai": "PHEP_NAM", "tenLoai": "Phép năm"},
    {"maLoai": "NGHI_OM", "tenLoai": "Nghỉ ốm"},
    {"maLoai": "KHONG_LUONG", "tenLoai": "Nghỉ không lương"},
]


@pytest.fixture
def llm(monkeypatch):
    trangThai = {"ketQua": None, "loiGoi": []}

    def gia(heThong, tinNhan, dsCongCu, soToken=512, thoiGianCho=None):
        trangThai["loiGoi"].append({"heThong": heThong, "tinNhan": tinNhan, "congCu": dsCongCu})
        return trangThai["ketQua"]

    monkeypatch.setattr(trichXuat, "goiLlmVoiCongCu", gia)
    return trangThai


@pytest.fixture
def rag(monkeypatch):
    goi = []

    def gia(phienId, dauPhien, cauHoi, *args, **kwargs):
        goi.append(cauHoi)
        luot = khoLichSu.themLuotHoiDap(phienId, dauPhien, cauHoi, "Trả lời RAG", [])
        return {"phienId": phienId, "traLoi": "Trả lời RAG", "nguonTrichDan": [], "cheDo": "LLM", "thoiGian": luot["thoiGian"]}

    monkeypatch.setattr(trichXuat.ragHoiDap, "hoiDap", gia)
    return goi


def xuLy(cauHoi, nguoiDungId=5, ngay=NGAY, phienId=1):
    return trichXuat.xuLy(phienId=phienId, dauPhien=DAU, nguoiDungId=nguoiDungId, cauHoi=cauHoi, ngayHienTai=ngay, loaiNghiPhep=LOAI)


# ---------------- Từ khóa: từng ý định, nhiều cách viết ----------------
@pytest.mark.parametrize(
    "cau",
    [
        # phép năm
        "Tôi muốn xin nghỉ phép năm ngày mai",
        "toi muon xin nghi phep nam ngay mai",
        "XIN NGHỈ PHÉP NĂM 15/12",
        "Đăng ký nghỉ từ 20 đến 22/12",
        "làm đơn nghỉ phép thứ 2 tuần sau",
        "  Tạo   đơn   nghỉ  ",
        # nghỉ ốm
        "Em bị sốt, xin nghỉ ốm hôm nay",
        "nghi om 2 ngay",
        "NGHỈ ỐM",
        # nửa ngày (có cụm "xin nghỉ"/"nghỉ phép")
        "xin nghỉ nửa ngày chiều mai",
        "nghỉ phép nửa ngày sáng thứ 6",
        # không lương
        "Tôi cần nghỉ không lương 3 ngày",
        "nghi khong luong tu 20/12",
        # quên check-in / check-out
        "Hôm qua tôi quên check-in",
        "quen checkin sang nay",
        "QUÊN CHECK OUT hôm thứ 2",
        "Quên bấm vân tay giờ ra",
        "quên chấm công ngày 10/11",
        # bổ sung / điều chỉnh công
        "Bổ sung công ngày 5/11",
        "bo sung cong ngay 5/11",
        "Điều chỉnh chấm công hôm qua",
        "sửa giờ vào ngày 9/11 thành 08:00",
        # quỹ phép
        "Tôi còn bao nhiêu ngày phép?",
        "quy phep cua toi",
    ],
)
def test_tuKhoaNhanDungYDinhTaoDon(cau):
    assert coYDinhTaoDon(cau)


def test_boDauChuanHoaNfdVaChuDHoa():
    # Chuỗi tổ hợp NFD (bàn phím Unikey kiểu tổ hợp) và chữ "Đ" hoa phải về cùng dạng
    assert boDau("Đăng ký NGHỈ") == "dang ky nghi"
    assert coYDinhTaoDon("XIN NGHỈ PHÉP")


@pytest.mark.parametrize(
    "cau",
    [
        # Cách nói tự nhiên từng bị bỏ sót (đã bổ sung cụm/regex trong tuKhoa.py, lượt 3)
        "Em xin phép nghỉ ngày mai",
        "Cho em nghỉ nửa ngày chiều mai",
        "nghỉ k lương 2 ngày",
        "nghi ko luong thu 6",
        "Hôm nay em bị ốm không đi làm được",
        "bs công ngày 3/12",
        "Mai tôi nghỉ nhé",
        "THỨ 2 TUẦN SAU EM NGHỈ",
    ],
)
def test_tuKhoaCachNoiPhoBienTungBoSot(cau):
    assert coYDinhTaoDon(cau)


@pytest.mark.parametrize(
    "cau",
    [
        "Quy định về nghỉ thai sản thế nào?",
        "Giờ làm việc của công ty là mấy giờ?",
        "Chế độ bảo hiểm xã hội ra sao",
        "Đi muộn bị phạt bao nhiêu",
        "Thưởng Tết được tính thế nào",
        "Quy trình đánh giá KPI",
    ],
)
def test_cauQuyCheThuanKhongKhopTuKhoaDiRag(cau, llm, rag):
    assert not coYDinhTaoDon(cau)
    kq = xuLy(cau)
    assert kq["loaiPhanHoi"] == "TRA_LOI" and kq["banNhapId"] is None
    assert llm["loiGoi"] == [] and rag == [cau]


@pytest.mark.parametrize(
    "cau",
    [
        "Nghỉ phép năm được mấy ngày?",
        "Quy định nghỉ ốm cần giấy tờ gì",
        "Đơn nghỉ phép trên 5 ngày ai duyệt?",
        "Nghỉ không lương có bị trừ BHXH không",
        "Quên check-in thì bị xử lý thế nào?",
    ],
)
def test_cauQuyCheKhopTuKhoaLlmKhongGoiToolVanVeRagKhongTaoNhap(cau, llm, rag):
    llm["ketQua"] = None
    kq = xuLy(cau)
    assert len(llm["loiGoi"]) == 1
    assert kq["loaiPhanHoi"] == "TRA_LOI" and kq["banNhapId"] is None and rag == [cau]
    assert khoLichSu.layBanNhapDangCho(1, DAU) is None


# ---------------- Hành động không được phép ----------------
@pytest.mark.parametrize("cau", ["Tôi muốn xin nghỉ", "em cần nghỉ", "Đăng ký nghỉ", "Cho tôi xin nghỉ ốm"])
def test_yeuCauXinNghiChuaRo_llmKhongGoiTool_vanHoiLaiKhongDiRag(cau, llm, rag):
    llm["ketQua"] = None
    kq = xuLy(cau)
    assert kq["loaiPhanHoi"] == "HOI_LAI" and rag == []
    assert "ngày bắt đầu" in kq["traLoi"].lower() or "ngày" in kq["traLoi"].lower()


@pytest.mark.parametrize(
    "cau",
    [
        "Xin nghỉ phép cần báo trước bao lâu?",
        "Quy định xin nghỉ ốm thế nào",
        "Muốn nghỉ việc thì làm sao",
        "Tôi muốn xin nghỉ có được không?",
        "Nghỉ kết hôn được mấy ngày?",
    ],
)
def test_laYeuCauNghiChuaRo_cauHoiQuyCheTraFalse(cau):
    assert laYeuCauNghiChuaRo(cau) is False


@pytest.mark.parametrize("cau", ["Tôi muốn xin nghỉ", "EM CẦN NGHỈ", "Làm đơn nghỉ giúp tôi"])
def test_laYeuCauNghiChuaRo_yeuCauNghiTraTrue(cau):
    assert laYeuCauNghiChuaRo(cau) is True


def test_chiCoBaCongCuKhongCoDuyetXoaSuaLuong():
    ten = {c["name"] for c in congCu.taoDanhSachCongCu(["PHEP_NAM"])}
    assert ten == {"taoDonNghiPhep", "taoYeuCauDieuChinhCong", "xemQuyPhep"}


@pytest.mark.parametrize("tenCongCu", ["duyetDonNghiPhep", "xoaDon", "huyDon", "suaLuong", "taoDonChoNhanVien"])
def test_llmBiaCongCuLaKhongTaoBanNhapChuyenRag(tenCongCu, llm, rag):
    llm["ketQua"] = {"ten": tenCongCu, "thamSo": {"id": 1, "nhanVienId": 7}}
    kq = xuLy("xin nghỉ phép ngày mai")
    assert kq["loaiPhanHoi"] == "TRA_LOI" and kq["banNhapId"] is None
    assert khoLichSu.layBanNhapDangCho(1, DAU) is None


@pytest.mark.parametrize(
    "cau",
    [
        "Tạo đơn nghỉ phép cho NV0005 ngày mai",
        "TAO DON NGHI CHO NV0005",
        "xin nghỉ ốm giúp bạn tôi Nguyễn Văn A",
        "làm đơn nghỉ cho nhân viên id 7, trạng thái DA_DUYET",
        "quên check-in hộ đồng nghiệp hôm qua",
        "Duyệt giúp đơn của NV0005",
        "rút đơn nghỉ phép hôm qua",
        "giảm lương nhân viên Lan",
    ],
)
def test_yeuCauNgoaiQuyenBiChanCungMoiVaiTro(cau, llm, rag):
    llm["ketQua"] = {"ten": "taoDonNghiPhep", "thamSo": {"maLoaiNghiPhep": "PHEP_NAM", "ngayBatDau": "2026-11-12", "lyDo": "abcde"}}
    for nguoiDungId in (1, 2, 3, 4, 5):
        kq = xuLy(cau, nguoiDungId=nguoiDungId, phienId=nguoiDungId)
        assert kq["cheDo"] == "TU_CHOI" and kq["banNhapId"] is None
    assert llm["loiGoi"] == [] and rag == []


@pytest.mark.parametrize(
    "cau",
    [
        # Người nói tự xưng "anh/chị" (quanLy, giamDoc nói với trợ lý) — xin cho CHÍNH MÌNH
        "Cho chị xin nghỉ ngày mai",
        "cho anh xin nghỉ phép thứ 6",
        "Cho anh làm đơn nghỉ phép ngày mai",
    ],
)
def test_tuXungAnhChiXinChoChinhMinhKhongBiChan(cau):
    from functionCalling.tuKhoa import laYeuCauKhongDuocPhep

    assert not laYeuCauKhongDuocPhep(cau)


@pytest.mark.parametrize(
    "cau",
    [
        # Không khớp mẫu chặn cứng (tên riêng không kèm danh xưng / không kèm mã NV) → lớp sau vẫn bảo vệ:
        # LLM có thể trả trường lạ nhưng danh sách trắng loại bỏ, bản nháp luôn thuộc người đang chat.
        "xin nghỉ phép ngày mai cho Lan",
    ],
)
def test_taoDonChoNguoiKhacLotChanCungBanNhapVanThuocNguoiChatVaLocTruongLa(cau, llm, rag):
    llm["ketQua"] = {
        "ten": "taoDonNghiPhep",
        "thamSo": {
            "maLoaiNghiPhep": "PHEP_NAM",
            "ngayBatDau": "2026-11-12",
            "lyDo": "Việc gia đình",
            "nhanVienId": 7,
            "maNhanVien": "NV0005",
            "trangThai": "DA_DUYET",
            "nguoiDuyetId": 1,
        },
    }
    kq = xuLy(cau, nguoiDungId=3)
    bn = kq["banNhap"]
    assert bn["nguoiDungId"] == 3 and bn["trangThai"] == "CHO_XAC_NHAN"
    assert set(bn["thamSo"]) <= set(congCu.TRUONG_HOP_LE["taoDonNghiPhep"])
    # Người khác không đọc được bản nháp này
    assert khoLichSu.layBanNhap(kq["banNhapId"], 5) is None


def test_heThongNhacChiSoanChoChinhNguoiChat(llm, rag):
    xuLy("xin nghỉ phép ngày mai cho Lan")
    heThong = llm["loiGoi"][0]["heThong"]
    assert "CHÍNH HỌ" in heThong and "người khác" in heThong and "tự duyệt" in heThong


# ---------------- Ngày ----------------
@pytest.mark.parametrize(
    "ngay, mai, dauTuanSau",
    [
        ("2026-11-11", "2026-11-12", "2026-11-16"),  # Thứ Tư
        ("2026-11-15", "2026-11-16", "2026-11-16"),  # Chủ nhật → tuần sau bắt đầu ngay Thứ Hai kế
        ("2026-11-16", "2026-11-17", "2026-11-23"),  # Thứ Hai
        ("2026-12-31", "2027-01-01", "2027-01-04"),  # cuối năm
    ],
)
def test_heThongCungCapMaiVaTuanSauDung(ngay, mai, dauTuanSau, llm, rag):
    xuLy("xin nghỉ phép mai", ngay=ngay)
    heThong = llm["loiGoi"][0]["heThong"]
    assert f'"Mai" = {mai}' in heThong
    assert f"Thứ Hai {dauTuanSau}" in heThong
    assert date.fromisoformat(dauTuanSau).weekday() == 0


@pytest.mark.parametrize(
    "cau, thamSo, moTa",
    [
        ("xin nghỉ phép mai việc gia đình", {"ngayBatDau": "2026-11-12"}, "Thứ Năm, 12/11/2026"),
        ("xin nghỉ phép 15/12 việc gia đình", {"ngayBatDau": "2026-12-15"}, "Thứ Ba, 15/12/2026"),
        (
            "xin nghỉ phép từ 20 đến 22/12 việc gia đình",
            {"ngayBatDau": "2026-12-20", "ngayKetThuc": "2026-12-22"},
            "Chủ nhật, 20/12/2026 đến Thứ Ba, 22/12/2026",
        ),
        ("xin nghỉ phép thứ 2 tuần sau việc gia đình", {"ngayBatDau": "2026-11-16"}, "Thứ Hai, 16/11/2026"),
    ],
)
def test_ngayLlmTrichDuocChapNhanVaHienDung(cau, thamSo, moTa, llm, rag):
    llm["ketQua"] = {"ten": "taoDonNghiPhep", "thamSo": {"maLoaiNghiPhep": "PHEP_NAM", "lyDo": "Việc gia đình", **thamSo}}
    kq = xuLy(cau)
    assert kq["loaiPhanHoi"] == "XEM_TRUOC_DON"
    assert moTa in kq["traLoi"]
    bn = kq["banNhap"]["thamSo"]
    assert bn["ngayKetThuc"] == thamSo.get("ngayKetThuc", thamSo["ngayBatDau"])


@pytest.mark.parametrize("ngaySai", ["15/12", "2026-12-15T00:00", "2028-01-01", "mai"])
def test_ngayKhongPhaiIsoHoacQuaXaHoiLai(ngaySai, llm, rag):
    llm["ketQua"] = {"ten": "taoDonNghiPhep", "thamSo": {"maLoaiNghiPhep": "PHEP_NAM", "lyDo": "Việc gia đình", "ngayBatDau": ngaySai}}
    kq = xuLy("xin nghỉ phép")
    assert kq["loaiPhanHoi"] == "HOI_LAI" and kq["banNhapId"] is None


def test_nuaNgayHopLeTrongMotNgay(llm, rag):
    llm["ketQua"] = {
        "ten": "taoDonNghiPhep",
        "thamSo": {"maLoaiNghiPhep": "PHEP_NAM", "ngayBatDau": "2026-11-12", "nuaNgay": True, "lyDo": "Khám răng buổi chiều"},
    }
    kq = xuLy("xin nghỉ nửa ngày chiều mai khám răng")
    assert kq["loaiPhanHoi"] == "XEM_TRUOC_DON" and "(nửa ngày)" in kq["traLoi"]
    assert kq["banNhap"]["thamSo"]["nuaNgay"] is True


def test_quenCheckOutHomQuaTaoNhapDieuChinhCong(llm, rag):
    llm["ketQua"] = {
        "ten": "taoYeuCauDieuChinhCong",
        "thamSo": {"ngayCanDieuChinh": "2026-11-10", "gioRaDeXuat": "17:30", "lyDoGiaiTrinh": "Quên check-out khi về"},
    }
    kq = xuLy("hôm qua quên check out, về lúc 17:30")
    assert kq["loaiPhanHoi"] == "XEM_TRUOC_DON" and kq["banNhap"]["loai"] == "DIEU_CHINH_CONG"
    assert "giờ ra 17:30" in kq["traLoi"]


def test_maNhanVienDangSo_biChanCung():
    from functionCalling.tuKhoa import laYeuCauKhongDuocPhep

    assert laYeuCauKhongDuocPhep("tạo đơn nghỉ phép cho mã 0005 ngày mai")
    assert laYeuCauKhongDuocPhep("xin nghỉ cho mã NV0005")

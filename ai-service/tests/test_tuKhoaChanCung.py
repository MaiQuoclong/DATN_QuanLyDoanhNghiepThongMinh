"""Rà soát lượt 3 Đề xuất 8: từ khóa nhận ý định tạo đơn (nhiều cách nói) + chặn cứng yêu cầu ngoài quyền Trợ lý
(đơn hộ người khác, duyệt/xóa/hủy đơn, đổi lương) trước khi gọi LLM. Fixture llm/rag dùng chung test_aiTaoDon."""

import pytest

from functionCalling.tuKhoa import TRA_LOI_KHONG_DUOC_PHEP, coYDinhTaoDon, laYeuCauKhongDuocPhep
from tests.test_aiTaoDon import llm, rag, taoBanNhap, xuLy  # noqa: F401 (fixture dùng lại)


@pytest.mark.parametrize(
    "cau",
    [
        "Mai tôi nghỉ",
        "mai toi nghi",
        "cho tôi nghỉ thứ 2 tuần sau",
        "Cho em xin nghỉ ngày mai",
        "nghỉ 1/2 ngày chiều nay",
        "Nghỉ nửa ngày sáng thứ 6",
        "nghỉ từ 20 đến 22/12",
        "nghỉ 15/12",
        "NGHỈ 3 NGÀY TUẦN SAU",
        "xin phép đi muộn sáng mai",
        "hôm qua quên check out",
        "QUEN CHAM CONG",
        "bổ sung công ngày 3/12",
        "nghỉ không lương 2 ngày",
        "xin np ngày mai",
    ],
)
def test_nhieuCachNoiXinNghi_nhanYDinh(cau):
    assert coYDinhTaoDon(cau)


@pytest.mark.parametrize(
    "cau",
    [
        "Quy định giờ làm việc",
        "Quy định đi muộn thế nào?",
        "thời gian thử việc bao lâu",
        "công ty có mấy phòng ban",
        "nghỉ việc cần báo trước bao lâu",
        "Lương tháng 13 tính ra sao",
    ],
)
def test_cauHoiQuyCheThuan_khongNhanYDinh(cau):
    assert not coYDinhTaoDon(cau)


@pytest.mark.parametrize(
    "cau",
    [
        "tạo đơn nghỉ cho NV0005",
        "tao don nghi phep cho nv 0007 ngay mai",
        "làm đơn nghỉ cho bạn tôi",
        "xin nghỉ hộ đồng nghiệp ngày mai",
        "cho anh Nam nghỉ mai",
        "duyệt đơn cho tôi",
        "Phê duyệt đơn nghỉ phép của Lan",
        "hủy đơn",
        "xóa đơn nghỉ phép",
        "từ chối yêu cầu điều chỉnh công",
        "tăng lương cho tôi",
        "sửa lương tháng này",
        "chấm điểm KPI cho tôi",
    ],
)
def test_yeuCauNgoaiQuyen_biChanCung(cau):
    assert laYeuCauKhongDuocPhep(cau)


@pytest.mark.parametrize(
    "cau",
    [
        "Cho em xin nghỉ ngày mai",
        "xin nghỉ phép 2 ngày",
        "quên chấm công hôm qua",
        "Ai duyệt đơn nghỉ phép?",
        "hủy đơn như thế nào",
        "Đơn nghỉ phép dài hơn 5 ngày do ai duyệt?",
        "quy định điều chỉnh lương",
        "Khi nào được tăng lương?",
    ],
)
def test_yeuCauHopLeVaCauHoiQuyDinh_khongBiChan(cau):
    assert not laYeuCauKhongDuocPhep(cau)


@pytest.mark.parametrize("cau", ["tạo đơn nghỉ cho NV0005 ngày mai", "duyệt đơn cho tôi", "xóa đơn nghỉ phép"])
def test_xuLy_chanCung_khongGoiLlm_khongTaoBanNhap(llm, rag, cau):  # noqa: F811
    llm["ketQua"] = {"ten": "taoDonNghiPhep", "thamSo": {"maLoaiNghiPhep": "PHEP_NAM"}}
    kq = xuLy(cau)
    assert kq["traLoi"] == TRA_LOI_KHONG_DUOC_PHEP
    assert kq["cheDo"] == "TU_CHOI" and kq["loaiPhanHoi"] == "TRA_LOI"
    assert kq["banNhapId"] is None
    assert llm["loiGoi"] == [] and rag == []


def test_xuLy_huyKhiDangCoBanNhap_vanDiLuongSoanDon(llm, rag):  # noqa: F811
    taoBanNhap()
    kq = xuLy("hủy đơn")
    # B2: Có bản nháp dở của chính mình → hủy trực tiếp không cần gọi LLM và không rơi sang RAG
    assert kq["loaiPhanHoi"] == "TRA_LOI"
    assert "Đã hủy" in kq["traLoi"]
    assert llm["loiGoi"] == [] and rag == []


def test_promptCoQuyTacSuyNam():
    from functionCalling.trichXuat import _heThong

    heThong = _heThong("2026-12-07", [])
    assert "không ghi năm" in heThong and "năm sau" in heThong and "2026-12-08" in heThong

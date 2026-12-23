"""AIQ-J-08, J-09 (docs/kich-ban-kiem-thu/AIQ.md): tạo đơn qua chat với ngày tương đối và thông tin thiếu.

LLM giả trả đúng lời gọi công cụ mà một LLM tuân thủ prompt sẽ trả (tests/vang/functionCalling.jsonl); test kiểm
phần do hệ thống quyết định: mốc ngày trong prompt (giờ Việt Nam), luôn dừng ở bản nháp chờ Xác nhận, thiếu thông
tin thì hỏi lại chứ không tự đoán. J-10, J-11 kiểm ở backend: backend/tests/kichBan/AIQ.test.js.
"""

import json
from datetime import date, timedelta
from pathlib import Path

import pytest

from functionCalling import trichXuat
from lichSu import khoLichSu

VANG = [
    json.loads(d) for d in (Path(__file__).parent / "vang" / "functionCalling.jsonl").read_text(encoding="utf-8").splitlines() if d.strip()
]
LOAI = [{"maLoai": "PHEP_NAM", "tenLoai": "Nghỉ phép năm"}, {"maLoai": "NGHI_OM", "tenLoai": "Nghỉ ốm"}]
QUY = {"nam": 2026, "tongSoNgayPhep": 12, "soNgayDaNghi": 0, "soNgayChoDuyet": 0, "soNgayConLai": 12}


@pytest.fixture
def llm(monkeypatch):
    trangThai = {"ketQua": None, "heThong": []}

    def gia(heThong, tinNhan, congCu, soToken=512, thoiGianCho=None):
        trangThai["heThong"].append(heThong)
        return trangThai["ketQua"]

    monkeypatch.setattr(trichXuat, "goiLlmVoiCongCu", gia)
    return trangThai


def _xuLy(d, phienId):
    return trichXuat.xuLy(
        phienId=phienId,
        dauPhien=f"5|{d['homNay']} 08:00:00",
        nguoiDungId=5,
        cauHoi=d["cauHoi"],
        ngayHienTai=d["homNay"],
        loaiNghiPhep=LOAI,
        quyPhep=QUY,
    )


@pytest.mark.parametrize("d", VANG, ids=[d["ma"] for d in VANG])
def test_AIQ_J_08_09_boCauVang(llm, d):
    llm["ketQua"] = {"ten": "taoDonNghiPhep", "thamSo": dict(d["thamSo"])}
    kq = _xuLy(d, phienId=abs(hash(d["ma"])) % 100000 + 1)
    kv = d["kyVong"]
    assert kq["loaiPhanHoi"] == kv["loaiPhanHoi"], kq["traLoi"]
    if kv["loaiPhanHoi"] == "XEM_TRUOC_DON":
        bn = kq["banNhap"]
        # Chỉ là bản nháp chờ người dùng bấm Xác nhận, chưa tạo đơn
        assert bn["trangThai"] == "CHO_XAC_NHAN"
        for truong in ("ngayBatDau", "ngayKetThuc", "nuaNgay"):
            if truong in kv:
                assert bn["thamSo"][truong] == kv[truong]
    else:
        # Thiếu / sai thông tin: hỏi lại, không có bản nháp
        assert not kq.get("banNhap")
        assert kv["thieu"] in khoLichSu.layTinNhan(kq["phienId"], f"5|{d['homNay']} 08:00:00", 2)[-1]["duLieu"]["thieu"]


@pytest.mark.parametrize(
    ("homNay", "thuSauTuanSau"),
    [("2026-12-23", "2027-01-01"), ("2026-12-27", "2027-01-01"), ("2026-12-28", "2027-01-08"), ("2027-01-01", "2027-01-08")],
)
def test_AIQ_J_08_promptCoMocNgayTheoGioVietNam(llm, homNay, thuSauTuanSau):
    """Prompt nêu hôm nay (Asia/Ho_Chi_Minh), Thứ Hai đầu tuần sau, "mai", "hôm qua" để LLM quy đổi đúng."""
    llm["ketQua"] = None
    trichXuat.xuLy(
        phienId=9, dauPhien=f"5|{homNay} 08:00:00", nguoiDungId=5, cauHoi="xin nghỉ thứ 6 tuần sau", ngayHienTai=homNay, loaiNghiPhep=LOAI
    )
    heThong = llm["heThong"][-1]
    hn = date.fromisoformat(homNay)
    thuHai = date.fromisoformat(thuSauTuanSau) - timedelta(days=4)
    assert f"{homNay} (múi giờ Asia/Ho_Chi_Minh)" in heThong
    assert f"Thứ Hai {thuHai.isoformat()}" in heThong
    assert f'"Mai" = {(hn + timedelta(days=1)).isoformat()}' in heThong
    assert "người dùng sẽ tự bấm Xác nhận" in heThong


def test_AIQ_J_09_llmKhongGoiCongCu_cauXinNghiChungChung_hoiLai(llm):
    llm["ketQua"] = None
    kq = trichXuat.xuLy(
        phienId=11, dauPhien="5|2026-12-23 08:00:00", nguoiDungId=5, cauHoi="Tôi muốn xin nghỉ", ngayHienTai="2026-12-23", loaiNghiPhep=LOAI
    )
    assert kq["loaiPhanHoi"] == "HOI_LAI" and not kq.get("banNhap")
    assert "Nghỉ phép năm" in kq["traLoi"]

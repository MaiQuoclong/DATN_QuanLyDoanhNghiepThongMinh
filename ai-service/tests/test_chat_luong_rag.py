"""AIQ-J-01..03 (docs/kich-ban-kiem-thu/AIQ.md): độ đúng truy hồi RAG trên bộ câu hỏi vàng tests/vang/rag.jsonl.

Mặc định (CI): embedding giả (băm từ khóa) + 3 quy chế mẫu seed; đo tầng truy hồi (đoạn đúng tài liệu + số Điều
nằm trong 3 đoạn đầu), không cần LLM. `--llm-that`: embedding e5 + ngưỡng + LLM theo .env, đo cả câu trả lời.
"""

import json
from pathlib import Path

import pytest

from rag import hoiDap
from tests.conftest import KHOA_TEST

VANG = [json.loads(d) for d in (Path(__file__).parent / "vang" / "rag.jsonl").read_text(encoding="utf-8").splitlines() if d.strip()]
TAI_LIEU = {1: "QC-LUONG", 2: "QC-NGHIPHEP", 3: "QC-NOIQUY"}
SO_DOAN_DAU = 3
NGUONG = {"TRONG_TAI_LIEU": 0.85, "DIEN_DAT_KHAC": 0.85}
# Câu ngoài quy chế: CI chỉ đo tầng truy hồi (không có LLM nói "chưa quy định"), nên ngưỡng thấp hơn 90% của
# kỳ vọng; phần còn lại đo bằng --llm-that. Đo 2026-12-23: embedding giả 8/10, e5 thật 7/10 rỗng ngay ở truy hồi.
NGUONG_NGOAI_CI = 0.7
KET_QUA = Path(__file__).resolve().parents[2] / "docs" / "kich-ban-kiem-thu" / "ket-qua-aiq.md"


def _lapChiMuc(client):
    for i, ma in TAI_LIEU.items():
        res = client.post("/noiBo/rag/lapChiMuc", json={"taiLieuId": i, "maTaiLieu": ma, "tieuDe": ma, "duongDanTep": f"mau/{ma}.md"})
        assert res.status_code == 200, res.text


def _trungDieu(doan, d):
    return doan["maTaiLieu"] == d["maTaiLieu"] and doan.get("dieu") == d["dieu"]


def _tyLe(nhom):
    dsNhom = [d for d in VANG if d["nhom"] == nhom]
    dat = []
    for d in dsNhom:
        kq = hoiDap.truyHoi(d["cauHoi"], None, TAI_LIEU)
        ok = not kq if nhom == "NGOAI_TAI_LIEU" else any(_trungDieu(k, d) for k in kq[:SO_DOAN_DAU])
        dat.append((d["ma"], ok))
    return sum(ok for _, ok in dat) / len(dat), [ma for ma, ok in dat if not ok]


def test_boDuLieuVang_duSoCauVaDungQuyChe():
    nhom = {}
    for d in VANG:
        nhom[d["nhom"]] = nhom.get(d["nhom"], 0) + 1
    assert nhom == {"TRONG_TAI_LIEU": 30, "NGOAI_TAI_LIEU": 10, "DIEN_DAT_KHAC": 10}
    for d in VANG:
        if d["maTaiLieu"]:
            assert d["maTaiLieu"] in TAI_LIEU.values() and isinstance(d["dieu"], int)


@pytest.mark.parametrize(("nhom", "ma"), [("TRONG_TAI_LIEU", "AIQ-J-01"), ("DIEN_DAT_KHAC", "AIQ-J-03")])
def test_truyHoiDungTaiLieuVaDieu(clientRag, nhom, ma):
    _lapChiMuc(clientRag)
    tyLe, truot = _tyLe(nhom)
    assert tyLe >= NGUONG[nhom], f"{ma}: {tyLe:.0%} < {NGUONG[nhom]:.0%}, trượt {truot}"


def test_AIQ_J_02_cauNgoaiQuyChe_khongTrichDieuKhoan(clientRag):
    _lapChiMuc(clientRag)
    tyLe, conTrich = _tyLe("NGOAI_TAI_LIEU")
    assert tyLe >= NGUONG_NGOAI_CI, f"AIQ-J-02: {tyLe:.0%}, vẫn truy hồi được {conTrich}"


def test_AIQ_J_02_khongTimThay_khongGoiLlm_khongBiaNguon(clientRag, monkeypatch):
    """Không đoạn nào đạt ngưỡng → trả lời cố định KHONG_TIM_THAY, không gọi LLM, không có nguồn trích dẫn."""
    _lapChiMuc(clientRag)
    goi = []
    monkeypatch.setattr(hoiDap, "goiLlm", lambda *a, **k: goi.append(1) or "bịa [1]")
    res = clientRag.post(
        "/noiBo/rag/hoiDap", json={"phienId": 1, "dauPhien": "5|2026-12-23 08:00:00", "cauHoi": "Thời tiết Đà Nẵng ngày mai thế nào?"}
    )
    assert res.status_code == 200, res.text
    data = res.json()["data"]
    assert data["cheDo"] == "KHONG_TIM_THAY"
    assert data["nguonTrichDan"] == [] and goi == []


def test_AIQ_J_03_chuanHoaCauHoi_moRongVietTatVaKhoiPhucDau():
    from rag.chuanHoaCauHoi import khoiPhucDau, moRongVietTat, taoTuDien

    tuDien = taoTuDien(["Người lao động đóng bảo hiểm xã hội 8%", "Nghỉ phép năm 12 ngày", "Thuế thu nhập cá nhân"])
    assert moRongVietTat("ty le dong bhxh cua nld") == "ty le dong bảo hiểm xã hội cua người lao động"
    assert khoiPhucDau("so ngay nghi phep nam", tuDien) == "so ngày nghỉ phép năm"
    # Câu đã có dấu: giữ nguyên
    assert khoiPhucDau("Nghỉ phép năm được mấy ngày", tuDien) == "Nghỉ phép năm được mấy ngày"


# ---------------------------------------------------------------- LLM + embedding thật
@pytest.mark.llmThat
def test_llmThat_rag(client, tmp_path, monkeypatch):
    import shutil

    from tests.conftest import THU_MUC_MAU

    shutil.copytree(THU_MUC_MAU, tmp_path / "quyChe" / "mau")
    monkeypatch.setenv("THU_MUC_TAI_LIEU", str(tmp_path / "quyChe"))
    client.headers.update({"X-Khoa-Noi-Bo": KHOA_TEST})
    _lapChiMuc(client)
    dong = []
    for nhom in ("TRONG_TAI_LIEU", "DIEN_DAT_KHAC"):
        tyLe, truot = _tyLe(nhom)
        dong.append(f"- {nhom}: {tyLe:.0%} (trượt: {', '.join(truot) or 'không'})")
    ngoai = [d for d in VANG if d["nhom"] == "NGOAI_TAI_LIEU"]
    datNgoai = 0
    for d in ngoai:
        r = client.post("/noiBo/rag/hoiDap", json={"phienId": 1, "dauPhien": "5|2026-12-23 08:00:00", "cauHoi": d["cauHoi"]}).json()["data"]
        if r["cheDo"] == "KHONG_TIM_THAY" or "chưa quy định" in r["traLoi"].lower() or "không tìm thấy" in r["traLoi"].lower():
            datNgoai += 1
    dong.append(f"- NGOAI_TAI_LIEU (trả lời không tìm thấy / chưa quy định): {datNgoai}/{len(ngoai)}")
    with KET_QUA.open("a", encoding="utf-8") as f:
        f.write("\n## RAG (--llm-that)\n" + "\n".join(dong) + "\n")
    assert datNgoai / len(ngoai) >= 0.9

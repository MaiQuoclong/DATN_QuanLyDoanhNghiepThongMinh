import json

import httpx
import pytest

from llm import claudeClient, openaiTuongThichClient
from llm.loiLlm import LoiLlm

CONG_CU = [
    {
        "name": "taoDonNghiPhep",
        "description": "Tạo đơn",
        "input_schema": {"type": "object", "properties": {"tuNgay": {"type": "string"}}},
    }
]


@pytest.fixture
def gemini(monkeypatch):
    monkeypatch.setenv("NHA_CUNG_CAP_LLM", "openai_tuong_thich")
    monkeypatch.setenv("LLM_BASE_URL", "https://vi-du.test/v1beta/openai/")
    monkeypatch.setenv("LLM_API_KEY", "khoa-test")
    monkeypatch.setenv("MO_HINH_LLM", "gemini-2.5-flash")
    monkeypatch.setenv("LLM_TIMEOUT_GIAY", "25")
    daGoi = {}

    def _gan(phanHoi=None, loi=None):
        def postGia(url, headers, json, timeout):
            daGoi.update(url=url, headers=headers, json=json, timeout=timeout)
            if loi:
                raise loi
            return phanHoi

        monkeypatch.setattr(openaiTuongThichClient.httpx, "post", postGia)
        return daGoi

    return _gan


def _res(maTrangThai=200, thongDiep=None, lyDo="stop"):
    req = httpx.Request("POST", "https://vi-du.test")
    noiDung = {"choices": [{"finish_reason": lyDo, "message": thongDiep or {}}]}
    return httpx.Response(maTrangThai, json=noiDung, request=req)


def test_goiLlm_quaDiemVaoChung_traVanBan(gemini):
    daGoi = gemini(_res(thongDiep={"content": " Trả lời "}))
    assert claudeClient.goiLlm("hệ thống", [{"role": "user", "content": "hỏi"}], thoiGianCho=3.5) == "Trả lời"
    assert daGoi["url"] == "https://vi-du.test/v1beta/openai/chat/completions"
    assert daGoi["headers"]["Authorization"] == "Bearer khoa-test"
    assert daGoi["json"]["model"] == "gemini-2.5-flash"
    assert daGoi["json"]["messages"][0] == {"role": "system", "content": "hệ thống"}
    # Không phải endpoint Google (có thể là proxy) → không gửi tham số riêng của Gemini
    assert "reasoning_effort" not in daGoi["json"]
    # timeout = thời gian còn lại trong hạn chót (trừ vài µs đã trôi qua), không bằng đúng 3.5
    assert 3.4 < daGoi["timeout"] <= 3.5


def test_geminiQuaGoogle_guiReasoningEffort(gemini, monkeypatch):
    monkeypatch.setenv("LLM_BASE_URL", "https://generativelanguage.googleapis.com/v1beta/openai/")
    daGoi = gemini(_res(thongDiep={"content": "ok"}))
    claudeClient.goiLlm("x", [{"role": "user", "content": "y"}], thoiGianCho=3)
    assert daGoi["json"]["reasoning_effort"] == "low"


def test_hetThoiGianTruocKhiGoi_nemLoiLlm_khongGoiHttp(gemini):
    daGoi = gemini(_res(thongDiep={"content": "ok"}))
    with pytest.raises(LoiLlm, match="quá thời gian"):
        claudeClient.goiLlm("x", [{"role": "user", "content": "y"}], thoiGianCho=0)
    assert "url" not in daGoi


def test_goiLlmVoiCongCu_chuyenDinhDangVaDocThamSo(gemini):
    goi = {"function": {"name": "taoDonNghiPhep", "arguments": json.dumps({"tuNgay": "2026-12-10"})}}
    daGoi = gemini(_res(thongDiep={"tool_calls": [goi]}, lyDo="tool_calls"))
    ketQua = claudeClient.goiLlmVoiCongCu("x", [{"role": "user", "content": "y"}], CONG_CU)
    assert ketQua == {"ten": "taoDonNghiPhep", "thamSo": {"tuNgay": "2026-12-10"}}
    congCu = daGoi["json"]["tools"][0]
    assert congCu["type"] == "function"
    assert congCu["function"]["parameters"] == CONG_CU[0]["input_schema"]
    assert daGoi["json"]["tool_choice"] == "auto"


def test_goiLlmVoiCongCu_khongGoiTool_traNone(gemini):
    gemini(_res(thongDiep={"content": "Bạn muốn nghỉ ngày nào?"}))
    assert claudeClient.goiLlmVoiCongCu("x", [{"role": "user", "content": "y"}], CONG_CU) is None


def test_thamSoToolKhongPhaiJson_nemLoiLlm(gemini):
    gemini(_res(thongDiep={"tool_calls": [{"function": {"name": "a", "arguments": "{hỏng"}}]}))
    with pytest.raises(LoiLlm, match="JSON"):
        claudeClient.goiLlmVoiCongCu("x", [{"role": "user", "content": "y"}], CONG_CU)


@pytest.mark.parametrize(
    "phanHoi, loi, thongBao",
    [
        (_res(429), None, "vượt hạn mức"),
        (_res(503), None, "HTTP 503"),
        (_res(thongDiep={"content": "  "}), None, "rỗng"),
        (_res(lyDo="content_filter"), None, "từ chối"),
        (httpx.Response(200, text="khong phai json", request=httpx.Request("POST", "https://x")), None, "định dạng"),
        (None, httpx.ReadTimeout("het gio"), "quá thời gian"),
        (None, httpx.ConnectError("mat mang"), "Không kết nối"),
    ],
)
def test_loi_quyVeLoiLlm(gemini, phanHoi, loi, thongBao):
    gemini(phanHoi, loi)
    with pytest.raises(LoiLlm, match=thongBao):
        claudeClient.goiLlm("x", [{"role": "user", "content": "y"}])


def test_thieuBaseUrl_nemLoiLlm_vaChuaCauHinh(gemini, monkeypatch):
    monkeypatch.setenv("LLM_BASE_URL", "")
    assert claudeClient.daCauHinhLlm() is False
    with pytest.raises(LoiLlm, match="LLM_BASE_URL"):
        claudeClient.goiLlm("x", [{"role": "user", "content": "y"}])


def test_khongCoKhoa_khongGuiAuthorization(gemini, monkeypatch):
    # Ollama local không cần khóa
    monkeypatch.setenv("LLM_API_KEY", "")
    daGoi = gemini(_res(thongDiep={"content": "ok"}))
    assert claudeClient.daCauHinhLlm() is True
    assert claudeClient.goiLlm("x", [{"role": "user", "content": "y"}]) == "ok"
    assert "Authorization" not in daGoi["headers"]


def _resJson(noiDung):
    return httpx.Response(200, json=noiDung, request=httpx.Request("POST", "https://x"))


@pytest.mark.parametrize(
    "noiDung, thongBao",
    [
        ({"choices": [None]}, "định dạng"),
        ({"choices": [{"message": "chuoi"}]}, "định dạng"),
        ({"choices": [{"finish_reason": "stop", "message": {"content": None, "refusal": "không"}}]}, "từ chối"),
        ({"choices": [{"finish_reason": "length", "message": {"content": '{"sql": "SEL'}}]}, "token"),
        ({"choices": [{"finish_reason": "stop", "message": {"content": 123}}]}, "rỗng"),
    ],
)
def test_phanHoiSaiCauTruc_quyVeLoiLlm(gemini, noiDung, thongBao):
    gemini(_resJson(noiDung))
    with pytest.raises(LoiLlm, match=thongBao):
        claudeClient.goiLlm("x", [{"role": "user", "content": "y"}])


def test_contentDangDanhSach_ghepPhanText(gemini):
    phan = [{"type": "text", "text": "Xin "}, {"type": "image"}, {"type": "text", "text": "chào"}]
    gemini(_res(thongDiep={"content": phan}))
    assert claudeClient.goiLlm("x", [{"role": "user", "content": "y"}]) == "Xin chào"


def test_argumentsDangDict_dungLuon(gemini):
    gemini(_res(thongDiep={"tool_calls": [{"function": {"name": "a", "arguments": {"tuNgay": "2026-12-10"}}}]}))
    assert claudeClient.goiLlmVoiCongCu("x", [{"role": "user", "content": "y"}], CONG_CU) == {
        "ten": "a",
        "thamSo": {"tuNgay": "2026-12-10"},
    }


def test_toolCallSaiCauTruc_nemLoiLlm(gemini):
    gemini(_res(thongDiep={"tool_calls": ["hong"]}))
    with pytest.raises(LoiLlm, match="định dạng"):
        claudeClient.goiLlmVoiCongCu("x", [{"role": "user", "content": "y"}], CONG_CU)


@pytest.mark.parametrize(
    "giaTri, mongDoi",
    [("gemini", "openai_tuong_thich"), ("OpenAI", "openai_tuong_thich"), ("claude", "anthropic"), ("", "anthropic")],
)
def test_nhaCungCap_nhanBiDanh(monkeypatch, giaTri, mongDoi):
    from cauHinh import layCauHinh

    monkeypatch.setenv("NHA_CUNG_CAP_LLM", giaTri)
    assert layCauHinh().nhaCungCapLlm == mongDoi


def test_nhaCungCap_giaTriLa_canhBaoVaDungAnthropic(monkeypatch, caplog):
    from cauHinh import layCauHinh

    monkeypatch.setenv("NHA_CUNG_CAP_LLM", "gemni")
    assert layCauHinh().nhaCungCapLlm == "anthropic"
    assert "không hợp lệ" in caplog.text


def test_daCauHinhLlm_theoNhaCungCap(gemini, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")
    assert claudeClient.daCauHinhLlm() is True
    monkeypatch.setenv("NHA_CUNG_CAP_LLM", "anthropic")
    assert claudeClient.daCauHinhLlm() is False


@pytest.fixture
def chuoiPhanHoi(gemini, monkeypatch):
    """Gắn lần lượt nhiều phản hồi; không ngủ thật."""
    monkeypatch.setattr(openaiTuongThichClient.time, "sleep", lambda _: None)
    daGoi = []

    def _gan(*phanHoi):
        hang = list(phanHoi)

        def postGia(url, headers, json, timeout):
            daGoi.append(timeout)
            return hang.pop(0)

        monkeypatch.setattr(openaiTuongThichClient.httpx, "post", postGia)
        return daGoi

    return _gan


@pytest.mark.parametrize("ma", [503, 429])
def test_quaTaiThoangQua_thuLaiMotLan(chuoiPhanHoi, ma):
    daGoi = chuoiPhanHoi(_res(ma), _res(thongDiep={"content": "ok"}))
    assert claudeClient.goiLlm("x", [{"role": "user", "content": "y"}]) == "ok"
    assert len(daGoi) == 2 and daGoi[1] <= 25


def test_quaTaiHaiLan_nemLoiLlm_khongThuLaiLanBa(chuoiPhanHoi):
    daGoi = chuoiPhanHoi(_res(503), _res(503), _res(thongDiep={"content": "ok"}))
    with pytest.raises(LoiLlm, match="HTTP 503"):
        claudeClient.goiLlm("x", [{"role": "user", "content": "y"}])
    assert len(daGoi) == 2


def test_khongDuThoiGian_khongThuLai(chuoiPhanHoi):
    daGoi = chuoiPhanHoi(_res(503), _res(thongDiep={"content": "ok"}))
    with pytest.raises(LoiLlm, match="HTTP 503"):
        claudeClient.goiLlm("x", [{"role": "user", "content": "y"}], thoiGianCho=3)
    assert len(daGoi) == 1


def test_loi4xxKhac_khongThuLai(chuoiPhanHoi):
    daGoi = chuoiPhanHoi(_res(400), _res(thongDiep={"content": "ok"}))
    with pytest.raises(LoiLlm, match="HTTP 400"):
        claudeClient.goiLlm("x", [{"role": "user", "content": "y"}])
    assert len(daGoi) == 1


def test_goiLlmVoiCongCu_biCatDoHetToken_nemLoiLlm(gemini):
    """Rà soát G3: finish_reason == length → tham số tool dở dang, không được dùng."""
    goi = {"function": {"name": "taoDonNghiPhep", "arguments": '{"tuNgay": "2026-'}}
    gemini(_res(thongDiep={"tool_calls": [goi]}, lyDo="length"))
    with pytest.raises(LoiLlm, match="token"):
        claudeClient.goiLlmVoiCongCu("x", [{"role": "user", "content": "y"}], CONG_CU)

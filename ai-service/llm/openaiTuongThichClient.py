"""Client LLM theo chuẩn API OpenAI (/chat/completions) gọi bằng httpx.

Dùng chung cho mọi nhà cung cấp có endpoint tương thích OpenAI: Google Gemini (AI Studio, có gói miễn phí),
Groq, OpenRouter, Ollama chạy local... Chỉ cần đổi LLM_BASE_URL / LLM_API_KEY / MO_HINH_LLM trong .env.
Giao diện giống claudeClient (goiLlm, goiLlmVoiCongCu) và mọi lỗi quy về LoiLlm để tầng trên trả lời dự phòng."""

import json
import time

import httpx

from cauHinh import layCauHinh
from llm.loiLlm import LoiLlm


def _chuyenCongCu(congCu: list[dict]) -> list[dict]:
    """Định nghĩa tool dạng Anthropic {name, description, input_schema} -> dạng OpenAI {type: function, ...}."""
    return [
        {
            "type": "function",
            "function": {
                "name": cc["name"],
                "description": cc.get("description", ""),
                "parameters": cc.get("input_schema", {"type": "object", "properties": {}}),
            },
        }
        for cc in congCu
    ]


GIAY_CHO_THU_LAI = 1.0
GIAY_TOI_THIEU_THU_LAI = 6.0


def _goi(heThong: str, tinNhan: list[dict], soTokenToiDa: int, thoiGianCho: float | None, them: dict) -> dict:
    cauHinh = layCauHinh()
    if not cauHinh.llmBaseUrl:
        raise LoiLlm("Chưa cấu hình LLM_BASE_URL")
    duLieu = {
        "model": cauHinh.moHinhLlm,
        "max_tokens": soTokenToiDa,
        "messages": [{"role": "system", "content": heThong}, *tinNhan],
        **them,
    }
    # Gemini 2.5+ tính token "suy nghĩ" vào max_tokens: hạ mức suy nghĩ để không cạn token trước khi trả lời
    # Chỉ gửi khi gọi thẳng endpoint Google: proxy (OpenRouter...) có thể từ chối tham số lạ bằng 400
    if "gemini" in cauHinh.moHinhLlm.lower() and "googleapis.com" in cauHinh.llmBaseUrl.lower():
        duLieu["reasoning_effort"] = "low"
    tongThoiGian = thoiGianCho if thoiGianCho is not None else cauHinh.thoiGianChoLlm
    batDau = time.monotonic()
    for lanThu in range(2):
        conLai = tongThoiGian - (time.monotonic() - batDau)
        if conLai <= 0:
            raise LoiLlm("LLM phản hồi quá thời gian")
        try:
            phanHoi = httpx.post(
                cauHinh.llmBaseUrl.rstrip("/") + "/chat/completions",
                # Ollama local không cần khóa: chỉ gửi Authorization khi có
                headers={"Authorization": f"Bearer {cauHinh.llmApiKey}"} if cauHinh.llmApiKey else {},
                json=duLieu,
                timeout=conLai,
            )
        except httpx.TimeoutException as loi:
            raise LoiLlm("LLM phản hồi quá thời gian") from loi
        except httpx.HTTPError as loi:
            raise LoiLlm("Không kết nối được LLM") from loi
        # Gói miễn phí (Gemini) hay trả 503 "quá tải"/429 thoáng qua: thử lại đúng 1 lần nếu còn đủ thời gian
        # trong hạn chót (tổng thời gian không vượt thoiGianCho, giữ cam kết với timeout phía Express)
        conLai = tongThoiGian - (time.monotonic() - batDau)
        if phanHoi.status_code in (429, 503) and lanThu == 0 and conLai > GIAY_TOI_THIEU_THU_LAI:
            time.sleep(GIAY_CHO_THU_LAI)
            continue
        break
    if phanHoi.status_code == 429:
        raise LoiLlm("LLM vượt hạn mức gọi")
    if phanHoi.status_code >= 400:
        raise LoiLlm(f"LLM trả lỗi HTTP {phanHoi.status_code}")
    try:
        luaChon = phanHoi.json()["choices"][0]
    except (ValueError, KeyError, IndexError, TypeError) as loi:
        raise LoiLlm("LLM trả dữ liệu không đúng định dạng") from loi
    thongDiep = luaChon.get("message") if isinstance(luaChon, dict) else None
    if not isinstance(thongDiep, dict):
        raise LoiLlm("LLM trả dữ liệu không đúng định dạng")
    if luaChon.get("finish_reason") == "content_filter" or thongDiep.get("refusal"):
        raise LoiLlm("LLM từ chối trả lời")
    thongDiep["_lyDoDung"] = luaChon.get("finish_reason")
    return thongDiep


def _layVanBan(noiDung) -> str:
    """content là chuỗi (chuẩn) hoặc danh sách phần [{type: text, text}] (một số proxy/OpenRouter)."""
    if isinstance(noiDung, str):
        return noiDung
    if isinstance(noiDung, list):
        return "".join(p.get("text") or "" for p in noiDung if isinstance(p, dict) and p.get("type") == "text")
    return ""


def goiLlm(
    heThong: str, tinNhan: list[dict], soTokenToiDa: int = 2048, mucNoLuc: str = "low", thoiGianCho: float | None = None
) -> str:
    thongDiep = _goi(heThong, tinNhan, soTokenToiDa, thoiGianCho, {})
    vanBan = _layVanBan(thongDiep.get("content")).strip()
    if thongDiep["_lyDoDung"] == "length":
        # Bị cắt giữa chừng (Gemini tính cả token suy nghĩ): JSON/câu trả lời dở dang không dùng được
        raise LoiLlm("LLM hết hạn mức token trước khi trả lời xong")
    if not vanBan:
        raise LoiLlm("LLM trả nội dung rỗng")
    return vanBan


def goiLlmVoiCongCu(
    heThong: str, tinNhan: list[dict], congCu: list[dict], soTokenToiDa: int = 1024, thoiGianCho: float | None = None
) -> dict | None:
    them = {"tools": _chuyenCongCu(congCu), "tool_choice": "auto"}
    thongDiep = _goi(heThong, tinNhan, soTokenToiDa, thoiGianCho, them)
    if thongDiep["_lyDoDung"] == "length":
        # Rà soát G3: bị cắt giữa chừng thì JSON tham số tool dở dang, không dùng được
        raise LoiLlm("LLM hết hạn mức token trước khi trả lời xong")
    dsGoi = thongDiep.get("tool_calls")
    for goi in dsGoi if isinstance(dsGoi, list) else []:
        hamGoi = goi.get("function") if isinstance(goi, dict) else None
        if not isinstance(hamGoi, dict):
            raise LoiLlm("LLM trả dữ liệu không đúng định dạng")
        thamSo = hamGoi.get("arguments") or {}
        if isinstance(thamSo, str):
            # Chuẩn OpenAI: chuỗi JSON; một số bản Ollama/LM Studio trả sẵn dict
            try:
                thamSo = json.loads(thamSo)
            except (ValueError, TypeError) as loi:
                raise LoiLlm("LLM trả tham số tool không phải JSON") from loi
        return {"ten": hamGoi.get("name"), "thamSo": thamSo if isinstance(thamSo, dict) else {}}
    return None

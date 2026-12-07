"""Lỗi chung cho mọi client LLM (Claude, chuẩn OpenAI)."""


class LoiLlm(Exception):
    """LLM không trả được câu trả lời dùng được (mất mạng, hết hạn mức, từ chối, thiếu khóa...)."""

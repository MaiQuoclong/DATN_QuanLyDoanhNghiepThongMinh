import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


# C10.3: Hướng dẫn chạy 9 test tích hợp MariaDB thật (@pytest.mark.csdl) ở máy local (XAMPP cổng 3307):
#   1) Dựng CSDL & tài khoản aiReadonly: `cd backend && npm run khoiTaoCsdl`
#   2) Chạy pytest kèm biến môi trường:
#      CSDL_HOST_TEST=127.0.0.1 CSDL_CONG_TEST=3307 CSDL_MAT_KHAU_TEST=<AI_CSDL_MAT_KHAU> .venv/Scripts/python -m pytest -m csdl -v
def pytest_configure(config):
    config.addinivalue_line("markers", "csdl: test tích hợp MariaDB thật (cần CSDL_MAT_KHAU_TEST)")
    config.addinivalue_line("markers", "llmThat: đo chất lượng AI với LLM + embedding thật theo .env (chỉ chạy khi có --llm-that)")


# AIQ (docs/kich-ban-kiem-thu/AIQ.md): mặc định đo bằng LLM giả lập / embedding giả (CI);
# `pytest --llm-that -m llmThat` chạy bộ câu hỏi vàng với LLM, embedding và CSDL thật theo .env, ghi kết quả
# vào docs/kich-ban-kiem-thu/ket-qua-aiq.md.
def pytest_addoption(parser):
    parser.addoption("--llm-that", action="store_true", default=False, help="Chạy test chất lượng AI với LLM thật")


def pytest_collection_modifyitems(config, items):
    if config.getoption("--llm-that"):
        return
    boQua = pytest.mark.skip(reason="cần --llm-that (LLM + embedding thật)")
    for item in items:
        if "llmThat" in item.keywords:
            item.add_marker(boQua)


KHOA_TEST = "khoa-noi-bo-dung-cho-test-dai-toi-thieu-32-ky-tu"


@pytest.fixture(autouse=True)
def cachLyMoiTruong(tmp_path, monkeypatch, request):
    """Mọi test: kho vector, lịch sử chat, embedding không dùng giá trị .env thật của máy dev
    (cauHinh gọi load_dotenv khi import) → kết quả giống nhau trên máy dev và CI, không ghi vào repo."""
    if "llmThat" in request.keywords:
        # Đo với cấu hình thật (.env) nhưng vẫn không ghi kho vector / lịch sử vào repo
        monkeypatch.setenv("DUONG_DAN_CHROMA", str(tmp_path / "chromaThat"))
        monkeypatch.setenv("DUONG_DAN_LICH_SU", str(tmp_path / "lichSu.db"))
        return
    monkeypatch.setenv("MO_HINH_NHUNG", "gia")
    monkeypatch.setenv("DUONG_DAN_CHROMA", str(tmp_path / "chromaMacDinh"))
    monkeypatch.setenv("DUONG_DAN_LICH_SU", str(tmp_path / "lichSu.db"))
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")
    # .env máy dev có thể chọn Gemini: test luôn chạy nhánh mặc định, không có khóa thật
    monkeypatch.setenv("NHA_CUNG_CAP_LLM", "anthropic")
    monkeypatch.setenv("LLM_API_KEY", "")
    monkeypatch.setenv("LLM_BASE_URL", "")
    # C10.6: dùng tên model giả rõ nghĩa cho môi trường test
    monkeypatch.setenv("MO_HINH_LLM", "mock-llm-test")
    monkeypatch.setenv("LLM_TIMEOUT_GIAY", "25")
    monkeypatch.setenv("NGUONG_DIEM_RAG", "0.3")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_KEY", KHOA_TEST)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")
    from main import app

    return TestClient(app)


THU_MUC_MAU = Path(__file__).resolve().parent.parent.parent / "backend" / "uploads" / "quyChe" / "mau"


@pytest.fixture
def moiTruongRag(tmp_path, monkeypatch):
    """Kho Chroma + thư mục tài liệu tạm (bản sao tệp mẫu seed), embedding giả: không đụng dữ liệu thật."""
    import shutil

    thuMuc = tmp_path / "quyChe"
    shutil.copytree(THU_MUC_MAU, thuMuc / "mau")
    monkeypatch.setenv("MO_HINH_NHUNG", "gia")
    monkeypatch.setenv("DUONG_DAN_CHROMA", str(tmp_path / "chroma"))
    monkeypatch.setenv("THU_MUC_TAI_LIEU", str(thuMuc))
    return thuMuc


@pytest.fixture
def clientRag(client, moiTruongRag):
    client.headers.update({"X-Khoa-Noi-Bo": KHOA_TEST})
    return client

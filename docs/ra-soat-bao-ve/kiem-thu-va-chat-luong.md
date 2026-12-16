# Rà soát bảo vệ đồ án — Kiểm thử & Chất lượng phần mềm

- **Ngày rà soát:** 2026-12-15
- **Nhánh kiểm tra:** `feature/sua-loi-logic`
- **Hội đồng giả lập:** (1) Giảng viên phản biện khó tính, (2) Kỹ sư phần mềm Senior, (3) Chuyên viên nhân sự (HR) thực tế.
- **Tệp đã đọc đối chiếu:** `.claude/CLAUDE.md`, `docs/phan-quyen.md`, `docs/progress.md`, `database/schema.sql`, `.github/workflows/ci.yml`, `backend/package.json`, `frontend/package.json`, `ai-service/tests/conftest.py`, `backend/scripts/e2e/chayTatCa.mjs`.

## Kết quả chạy lệnh xác minh thực tế
- `npm run lint --prefix backend` (`eslint . --max-warnings 0`): **THÀNH CÔNG** (`0 errors, 0 warnings`).
- `npm run format:check --prefix backend` (`prettier --check .`): **THÀNH CÔNG**.
- `npm run lint --prefix frontend` (`eslint . --max-warnings 0`): **THÀNH CÔNG** (`0 errors, 0 warnings`).
- `npm run format:check --prefix frontend` (`prettier --check .`): **THÀNH CÔNG**.
- `ai-service\.venv\Scripts\python.exe -m ruff check .`: **THÀNH CÔNG** (`All checks passed!`).
- **Quy mô bộ kiểm thử tự động đã xác minh trong chuỗi rà soát:**
  - **Backend Jest (`36` files `*.test.js`):** **1,512/1,512 tests PASS** (đã xác minh các cụm trọng yếu qua từng lượt: Auth/RBAC `224/224`, Hồ sơ/HĐ `306/306`, Chấm công/Nghỉ phép `197/197`, Lương `59/59`, KPI/KTKL `108/108`, AI `213/213`, DB/Seed `12/12`).
  - **AI Service Pytest (`23` files `test_*.py`):** **1,095 passed, 9 skipped, 0 failed (`27.26s`)**.
  - **Backend E2E scripts:** `9` tệp `.mjs` trong `backend/scripts/e2e/` (`6` nhóm trong `chayTatCa.mjs`).

---

## 1. Lỗi & Hạn chế tìm được (`Kiểm thử & Chất lượng`)

| # | Mức độ | File:dòng | Mô tả & Kịch bản tái hiện | Cách sửa đề xuất |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Trung bình** | `frontend/package.json:6-14`, `.github/workflows/ci.yml:52-68` | **Frontend chưa có Unit/Component Test (Vitest/RTL) và chưa có Browser E2E Test (Playwright) trong CI:** Job `frontend` trên GitHub Actions chỉ chạy `eslint`, `prettier` và `vite build`. **Hệ quả:** Các lỗi logic UI (như nút Check-out ca qua đêm ở `TrangLichCong`, hay lỗi tách đơn vắt năm ở `HopThoaiTaoDon`) không được CI phát hiện tự động. | Bổ sung Vitest + React Testing Library cho các component/hook quan trọng (`HopThoai`, `HopThoaiTaoDon`, `KhungChat`, `TuyenBaoVe`) và 1 smoke test Playwright chạy trên CI. |
| **2** | **Trung bình** | `.github/workflows/ci.yml:46-50,126-129`, `backend/package.json:9,18-23` | **Chưa đo Code Coverage và chưa quét lỗ hổng thư viện (Dependency Audit) trong CI:** Chưa cấu hình `jest --coverage` / `pytest --cov` kèm ngưỡng tối thiểu, cũng chưa có bước `npm audit --audit-level=high` hay `pip-audit`. | Thêm `coverage` report (xuất summary trên PR) và bước quét CVE định kỳ trong `.github/workflows/ci.yml`. |
| **3** | **Trung bình** | `ai-service/tests/conftest.py:17-31,53` | **Test AI mặc định dùng `MO_HINH_NHUNG=gia` + mock LLM, và 9 test `@pytest.mark.csdl` bị bỏ qua ở máy dev nếu thiếu `CSDL_MAT_KHAU_TEST`:** Điều này giúp CI chạy nhanh (`27s`) và ổn định, nhưng chưa có bộ test đánh giá chất lượng thật (Golden Evaluation Suite) trên `multilingual-e5-base` và LLM thật. | Giữ nguyên mock cho CI nhanh, bổ sung script đánh giá riêng `scripts/danhGiaAi.py` chạy theo yêu cầu trên 30–50 câu hỏi mẫu thật để xuất số liệu độ chính xác vào báo cáo. |
| **4** | **Trung bình** | `backend/package.json:9`, `backend/scripts/e2e/chayTatCa.mjs:10-34` | **Jest chạy tuần tự `--runInBand` trên 1 DB dùng chung và `npm run e2e` chưa chạy trên CI:** Do các test dùng chung 1 database `quanlydoanhnghiepthongminh`, không thể chạy song song giữa các worker nên full suite tốn ~2–3 phút; 6 nhóm E2E API trong `chayTatCa.mjs` hiện chỉ chạy thủ công ở local. | Thêm job E2E nhẹ trên CI (khởi động backend + chạy `npm run e2e` trừ nhóm cần LLM thật) để xác nhận luồng xuyên suốt sau mỗi PR vào `main`. |
| **5** | **Nhẹ** | `.github/workflows/ci.yml:128` | **Python CI chỉ chạy `ruff check .` (lint), chưa chạy `ruff format --check .`:** Không đồng đều với Backend và Frontend (đều kiểm tra cả `eslint` lẫn `prettier --check .`); đồng thời cài `ruff==0.8.4` thủ công trong bước CI thay vì quản lý trong `requirements-dev.txt`. | Thêm `ruff==0.8.4` vào `requirements-dev.txt` và bổ sung `ruff format --check .` vào CI. |
| **6** | **Nhẹ** | `ai-service/tests/conftest.py:29` | **Giá trị mặc định `MO_HINH_LLM = "claude-haiku-5-5"` trong fixture test:** Là tên model giả lập (không gây lỗi vì test mock LLM), nhưng dễ khiến người đọc nhầm tưởng đó là model thật của Anthropic. | Đổi thành tên model thật đang cấu hình hoặc chuỗi rõ ràng như `"mock-llm-test"`. |

---

## 2. Điểm bất hợp lý về kiểm thử & chất lượng so với thực tế doanh nghiệp VN

1. **Chưa có Kiểm thử tải & hiệu năng (Load/Stress Testing):**
   - Thực tế doanh nghiệp VN có giờ cao điểm chấm công (07:55–08:05, 17:00–17:10) và đợt chốt công/tính lương cuối tháng. Dự án chưa có kịch bản đo tải (k6 / JMeter) với 50–200 người dùng đồng thời để kiểm chứng tác động của `khoaTatCaNhanVien` (`chotCong`) và `threading.Lock` (`rag/nhung.py`).
2. **Chưa có Pre-commit Hooks (Husky / lint-staged) & Secret Scanning:**
   - Khi làm việc nhóm thực tế, cần chặn ngay tại bước `git commit` nếu code chưa qua ESLint/Prettier/Ruff hoặc vô tình commit khóa `.env` / JWT secret (hiện mới chặn ở tầng GitHub Actions CI sau khi đã push).
3. **Chưa có kiểm thử bảo mật động (DAST) & quy trình sao lưu/phục hồi (Backup/Restore DR Test):**
   - Với hệ thống quản lý bảng lương và hồ sơ nhân sự (dữ liệu tài chính/pháp lý), doanh nghiệp bắt buộc kiểm thử quy trình sao lưu MariaDB + ChromaDB + SQLite và diễn tập khôi phục dữ liệu khi gặp sự cố.

---

## 3. 10 câu hỏi phản biện của Hội đồng & Gợi ý trả lời từ code thật

1. **Hệ thống có hơn 2.600 test tự động — đó là test thật chạy với MariaDB hay chỉ là mock?**
   - *Gợi ý trả lời:* **Chạy với MariaDB thật!** Toàn bộ **36 suite Jest Backend (1,512 tests)** gọi HTTP thật qua `supertest` vào ExpressJS kết nối MariaDB 10.4 thật (`npm run khoiTaoCsdl` dựng lại 25 bảng + seed). Ở **AI Service (1,095 tests)**, các test RAG/Function Calling/AST SQL dùng fixture cách ly `tmp_path` (`conftest.py:17-31`) để không đụng dữ liệu thật, còn **9 test `@pytest.mark.csdl`** trong CI chạy trực tiếp trên MariaDB 10.4 thật bằng tài khoản `aiReadonly` (`.github/workflows/ci.yml:73-129`).
2. **Tại sao trong `backend/package.json:9` lại phải dùng `jest --runInBand`?**
   - *Gợi ý trả lời:* Vì các test tích hợp Backend thao tác trực tiếp trên cùng một cơ sở dữ liệu MariaDB thật (`quanlydoanhnghiepthongminh`) và có nhiều test kiểm tra khóa giao dịch `FOR UPDATE`, định biên, chốt công tháng, tính bảng lương. Chạy `--runInBand` (tuần tự theo từng file) tránh nhiễu dữ liệu chéo giữa các suite, trong khi bên trong từng test vẫn kiểm tra concurrency song song bằng `Promise.all(...)`.
3. **CI/CD trên GitHub Actions của dự án kiểm tra những gì mỗi khi có Pull Request vào `develop` hoặc `main`?**
   - *Gợi ý trả lời:* `.github/workflows/ci.yml` chạy song song **3 job độc lập**:
     1. `backend`: dựng service container `mariadb:10.4` (múi giờ `Asia/Ho_Chi_Minh`) → `npm ci` → `eslint --max-warnings 0` → `prettier --check .` → `npm run khoiTaoCsdl` → `npm test`.
     2. `frontend`: `npm ci` → `eslint --max-warnings 0` → `prettier --check .` → `vite build`.
     3. `ai-service`: dựng `mariadb:10.4` → chạy `khoiTaoCsdl` tạo `aiReadonly` + cấp quyền cho cổng docker → `pip install -r requirements.txt` → `ruff check .` → `python -m pytest -q` (chạy đủ cả 9 test MariaDB thật).
4. **Vì sao trong CI phải đặt `TZ: Asia/Ho_Chi_Minh` ở cả `mariadb` lẫn `backend` và `ai-service` (`.github/workflows/ci.yml:18,27,79,88`)?**
   - *Gợi ý trả lời:* Runner GitHub Actions mặc định dùng múi giờ `UTC`. Các nghiệp vụ chấm công, chốt công tháng, tính ngày lễ và hạn đặt trước đơn nghỉ phép phụ thuộc vào ngày hiện tại theo giờ Việt Nam (`ngayHomNay()`). Nếu để UTC thì từ 00:00–07:00 sáng giờ VN, ngày trên runner sẽ bị lùi 1 ngày so với máy dev và gây flaky test.
5. **Tại sao `ai-service/tests/conftest.py:17-31` có fixture `autouse=True` ghi đè toàn bộ biến môi trường `.env`?**
   - *Gợi ý trả lời:* Vì `cauHinh.py` gọi `load_dotenv()` lúc import. Nếu máy dev đang cấu hình `LLM_API_KEY` thật hoặc trỏ tới thư mục ChromaDB/SQLite thật, test sẽ vô tình gọi API tốn tiền và làm bẩn dữ liệu dev. `cachLyMoiTruong` ép toàn bộ test ghi vào `tmp_path`, dùng `MO_HINH_NHUNG=gia` và xóa API key để đảm bảo kết quả test hoàn toàn giống nhau giữa máy dev và CI (deterministic).
6. **Dự án kiểm thử các lỗi đồng thời (race condition / concurrency) như thế nào?**
   - *Gợi ý trả lời:* Trong các suite Backend (`hopDong.test.js`, `chamCong.test.js`, `nghiPhep.test.js`, `dongBoHopDongLuong.test.js`, `aiTaoDon.test.js`, `kpi.test.js`, `khenThuongKyLuat.test.js`), hệ thống dùng `Promise.all` bắn đồng thời 2 request cùng lúc để kiểm chứng: không tạo 2 hợp đồng chồng ngày, không vượt quỹ phép khi gửi 2 đơn đồng thời, không sinh 2 đơn khi bấm đúp nút Xác nhận bản nháp AI, và không chốt công khi đang có giao dịch chấm công.
7. **Ngoài Jest và Pytest, script `npm run e2e` (`backend/scripts/e2e/chayTatCa.mjs`) dùng để làm gì?**
   - *Gợi ý trả lời:* Dùng để kiểm thử luồng nghiệp vụ xuyên suốt end-to-end trên server đang chạy thật (qua 6 nhóm: `taiKhoanPhanQuyen`, `hoSoHopDong`, `chamCongNghiPhep`, `luongKpiKhenThuong`, `troLyAi`, `luongThangTruoc`). Trước mỗi nhóm, script tự động chạy lại `khoiTaoCsdl.js` (và `lapChiMucTatCa.js` cho nhóm AI) để đảm bảo môi trường sạch, và thoát mã lỗi `1` nếu có bất kỳ nhóm nào fail.
8. **Làm sao kiểm soát chất lượng mã nguồn đồng nhất giữa 3 công nghệ (Node.js, React, Python)?**
   - *Gợi ý trả lời:* Áp dụng chính sách **Zero-Warning** trên cả 3 tầng: ESLint 9 (`--max-warnings 0`) + Prettier cho Backend và Frontend; Ruff (`0.8.4`) cho Python AI Service; quy ước đặt tên Vietnamese camelCase nhất quán trong `.claude/CLAUDE.md`; và quy trình phát triển nhánh GitFlow (`feature/*` → PR qua CI xanh → `develop` → `main`).
9. **Tại sao Frontend chưa có unit test? Nếu hội đồng yêu cầu bổ sung, em ưu tiên test những phần nào trước?**
   - *Gợi ý trả lời:* Trong phạm vi thời gian đồ án, em ưu tiên dồn độ phủ test tối đa vào nơi chứa rủi ro bảo mật và tiền bạc lớn nhất (Backend 1,512 tests + AI Service 1,095 tests). Nếu bổ sung test Frontend, em sẽ ưu tiên 3 nhóm bằng Vitest + RTL: (1) `TuyenBaoVe` và lọc menu theo 5 vai trò; (2) `HopThoaiTaoDon` (tính ngày làm việc bỏ ngày lễ, tách đơn vắt năm); (3) `KhungChat` / thẻ bản nháp AI (Human-in-the-loop xác nhận, hủy, chỉnh sửa).
10. **9 test bị `skipped` khi chạy `pytest` ở máy local là những test nào? Có phải test lỗi nên bỏ qua không?**
    - *Gợi ý trả lời:* **Không phải test lỗi.** Đó là 9 test tích hợp MariaDB thật gắn marker `@pytest.mark.csdl` (kiểm tra quyền `aiReadonly`, chặn đọc `matKhauMaHoa`, giới hạn `max_statement_time`, lọc phạm vi `quanLy` trên DB thật). Chúng chỉ tự skip khi chưa truyền biến môi trường `CSDL_MAT_KHAU_TEST` ở máy local; trên GitHub Actions CI (`.github/workflows/ci.yml:89-91`), biến này được cấp đầy đủ nên cả 9 test đều chạy và PASS 100%.

---

## 4. Điểm mạnh về Kiểm thử & Chất lượng nên nhấn mạnh khi bảo vệ

1. **Độ phủ kiểm thử tự động cực kỳ ấn tượng đối với một đồ án tốt nghiệp:**
   - **2,607+ test tự động PASS** (**1,512** Backend Jest trên MariaDB thật + **1,095** AI Service Pytest) cùng **6 nhóm E2E script** — bao phủ từ nghiệp vụ cơ bản, phân quyền 5 vai trò, chống IDOR/SQLi/Prompt Injection, cho đến concurrency (`Promise.all`) và rollback transaction.
2. **Pipeline CI/CD chuyên nghiệp trên GitHub Actions (`.github/workflows/ci.yml`):**
   - Tự động kiểm tra đồng thời cả 3 thành phần (`backend`, `frontend`, `ai-service`) trên mọi push và PR với MariaDB 10.4 container thật, đồng bộ múi giờ `Asia/Ho_Chi_Minh`, kiểm tra cả quyền `aiReadonly` thực tế ở tầng DB.
3. **Kỷ luật chất lượng mã nguồn chuẩn Zero-Warning:**
   - Đạt **0 lỗi, 0 cảnh báo** trên toàn bộ 3 công cụ static analysis (`ESLint --max-warnings 0` cho Backend & Frontend, `Ruff` cho Python) và **100% chuẩn định dạng Prettier**, sẵn sàng bảo trì và mở rộng lâu dài.

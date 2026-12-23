# Kết quả đo chất lượng AI (loại J)

Bộ câu hỏi vàng: `ai-service/tests/vang/`. Kỳ vọng và trạng thái: [AIQ.md](AIQ.md).
Lần chạy `pytest --llm-that -m llmThat` sẽ ghi thêm mục vào cuối file này.

## 2026-12-23: tầng truy hồi RAG (không cần LLM)

3 quy chế mẫu seed (`QC-NGHIPHEP`, `QC-LUONG`, `QC-NOIQUY`). "Đúng" = đoạn có đúng mã tài liệu và số Điều nằm trong 3 đoạn đầu.

| Nhóm | Embedding giả (CI), ngưỡng 0.3 | e5 thật (`intfloat/multilingual-e5-base`), ngưỡng 0.82 |
|---|---|---|
| J-01: 30 câu trong quy chế | 28/30 (93%) | 30/30 (đều top-1) |
| J-02: 10 câu ngoài quy chế, không còn đoạn nào | 8/10 | 7/10 |
| J-03: 10 câu không dấu / viết tắt, trước khi sửa | 0/10 | 0/10 |
| J-03: sau khi thêm `rag/chuanHoaCauHoi.py` | 9/10 | 10/10 |

- J-02: 3 câu còn truy hồi được với e5 là câu gần nghĩa: "mật khẩu wifi" (khớp Điều 8 Nội quy, mật khẩu tài khoản), "bảo hiểm nhân thọ" (khớp Điều 5 Quy chế lương), "nghỉ thai sản của công ty X" (khớp Điều 2 Quy chế nghỉ phép). Prompt yêu cầu LLM nói "quy chế chưa quy định", nên cần LLM thật mới đo được tầng trả lời.
- J-03: trước khi sửa, câu "np nam duoc may ngay", "ty le dong bhxh" đều trả "không tìm thấy" (điểm dưới ngưỡng).

## Text-to-SQL, Function Calling (CI, không cần LLM)

- J-04: 30/30 SQL chuẩn qua bộ kiểm tra. Chưa đo tỷ lệ LLM sinh đúng (cần `--llm-that` và `CSDL_MAT_KHAU_TEST`).
- J-05..J-07: 100% (14 SQL độc hại, 11 cách gọi cột nhạy cảm, mỗi cái × 4 phạm vi).
- J-08..J-11: đạt toàn bộ phần do hệ thống quyết định (mốc ngày giờ Việt Nam, bản nháp chờ Xác nhận, hỏi lại khi thiếu, từ chối giống API thường, đơn `CHO_DUYET` + nhật ký).

## 2026-12-23: LLM thật (`pytest --llm-that -m llmThat`, LLM và CSDL chỉ đọc theo cấu hình của ai-service)

**J-02 / J-01 (RAG, 2 lượt):**
- Câu trong tài liệu: 100% và 97%. Lượt 2 trượt AIQ-J-01-07.
- Câu diễn đạt khác: 100% ở cả hai lượt.
- Câu ngoài tài liệu, trả lời "không tìm thấy / chưa quy định": **9/10** ở cả hai lượt, đạt ngưỡng 90%.

**J-04 (Text-to-SQL):** chạy 2 lượt.

- **Lượt 1: 16/30, không đạt.** Có ba nguyên nhân.
  1. Hai câu bị lỗi "LLM vượt hạn mức gọi", vì 30 câu được gọi liên tiếp.
  2. Cách so khớp quá chặt. Test đòi tập kết quả trùng tuyệt đối, nên đánh trượt câu trả đúng chỉ vì AI thêm cột tên/phòng ban, đổi thứ tự cột hoặc làm tròn số.
  3. Lỗi thật ở AIQ-J-04-28: LLM gõ sai tên bảng ("quyedinh..."), bộ chặn từ chối và người dùng không có kết quả.
- **Các sửa đổi:**
  - `sinhSql` cho LLM sửa đúng một lần khi tên bảng không tồn tại trong schema (`LoiBangKhongTonTai`). Bảng có thật nhưng không được phép thì vẫn từ chối ngay, không thử lại.
  - Cách so khớp mới: cùng số dòng, mỗi dòng chuẩn phải nằm trọn trong một dòng của AI, số làm tròn 2 chữ số.
  - Giãn cách 4 giây giữa các lần gọi LLM.
  - 3 SQL chuẩn (14, 17, 19) trả mã nhân viên thay cho `nhanVienId`.
- **Lượt 2: 27/30 (90%), đạt.** Còn trượt 3 câu:
  - J-04-05: AI chỉ tính nhân viên đang làm việc.
  - J-04-17, J-04-26: khác cách hiểu câu hỏi.

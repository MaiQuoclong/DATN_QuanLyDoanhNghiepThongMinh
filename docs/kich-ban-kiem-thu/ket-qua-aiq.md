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

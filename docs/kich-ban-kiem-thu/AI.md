# AI: Trợ lý AI, RAG, Text-to-SQL

Route: `/taiLieuQuyChe, /troLyAi, /baoCaoAi`. Ánh xạ ma trận 666 cũ: M10 (KB-577..636) (chuyển dần sang mã mới, ghi mã KB cũ ở cột Căn cứ).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `AI-A-xx`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|

## C. Trạng thái & ca biên
Gợi ý cần phủ: loại tài liệu bị cấm theo vai trò, RAG phải trích dẫn điều khoản, Function Calling chỉ tạo bản nháp/đơn CHO_DUYET cho chính mình, xác nhận bản nháp của người khác, Text-to-SQL vượt phạm vi theo vai trò (xem rules/database.md), ai-service tắt -> thông báo thân thiện.

| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|

## E. Đối chiếu nghiệp vụ thực tế
Gợi ý: nội dung quy chế mẫu khớp luật (đối chiếu E của NP, LG, KT). Phải trích điều khoản; không chắc mức hiện hành thì ghi `CẦN XÁC MINH`.

| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|

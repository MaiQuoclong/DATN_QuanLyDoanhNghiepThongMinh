# CCG: Chấm công, chốt công, điều chỉnh công, OT

Route: `/chamCong, /dieuChinhCong`. Ánh xạ ma trận 666 cũ: M5 (KB-261..325) (chuyển dần sang mã mới, ghi mã KB cũ ở cột Căn cứ).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `CCG-A-xx`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|

## C. Trạng thái & ca biên
Gợi ý cần phủ: check-in 2 lần, quên check-out, ca đêm qua nửa đêm, điều chỉnh sau chốt công, chốt khi còn đơn CHO_DUYET, duyệt OT (giamDoc/quanLy), mở chốt khi bảng lương đã duyệt.

| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|

## E. Đối chiếu nghiệp vụ thực tế
Gợi ý: OT ngày thường 150%, nghỉ tuần 200%, lễ 300% (Điều 98); trần OT 40 giờ/tháng, 200/300 giờ/năm (Điều 107); làm đêm +30%. Phải trích điều khoản; không chắc mức hiện hành thì ghi `CẦN XÁC MINH`.

| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|

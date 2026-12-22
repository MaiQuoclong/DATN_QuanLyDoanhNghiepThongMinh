# KT: Khen thưởng, kỷ luật

Route: `/deXuatKhenThuongKyLuat, /quyetDinhKhenThuongKyLuat`. Ánh xạ ma trận 666 cũ: M9 (KB-521..576) (chuyển dần sang mã mới, ghi mã KB cũ ở cột Căn cứ).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `KT-A-xx`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|

## C. Trạng thái & ca biên
Gợi ý cần phủ: chuỗi CHO_DUYET -> CHO_KY -> DA_DUYET, ký khi không ở CHO_KY, quanLy sửa đề xuất người khác, hủy quyết định khi bảng lương tháng đã DA_DUYET, khoản trừ vượt thu nhập.

| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|

## E. Đối chiếu nghiệp vụ thực tế
Gợi ý: hình thức kỷ luật chỉ gồm khiển trách, kéo dài nâng lương, cách chức, sa thải (Điều 124); cấm phạt tiền, cắt lương thay xử lý kỷ luật (Điều 127); khoản trừ lương là bồi thường thiệt hại (Điều 129), khấu trừ tối đa 30% lương thực trả (Điều 102). Phải trích điều khoản; không chắc mức hiện hành thì ghi `CẦN XÁC MINH`.

| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|

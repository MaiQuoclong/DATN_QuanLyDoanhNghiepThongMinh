# HD: Hợp đồng lao động

Route: `/hopDong`. Ánh xạ ma trận 666 cũ: M4 (KB-196..260) (chuyển dần sang mã mới, ghi mã KB cũ ở cột Căn cứ).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `HD-A-xx`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|

## C. Trạng thái & ca biên
Gợi ý cần phủ: chồng lấn thời gian hợp đồng, transaction hopdonglaodong + lichsuhopdong, HR tự sửa hợp đồng của mình, chấm dứt hợp đồng không xác định thời hạn.

| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|

## E. Đối chiếu nghiệp vụ thực tế
Gợi ý: HĐ xác định thời hạn ≤ 36 tháng, chỉ ký thêm 1 lần rồi phải là không xác định thời hạn (Điều 20); thời hạn báo trước khi chấm dứt (Điều 35, 36). Phải trích điều khoản; không chắc mức hiện hành thì ghi `CẦN XÁC MINH`.

| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|

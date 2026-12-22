# LG: Lương

Route: `/bangLuong, /phieuLuong`. Ánh xạ ma trận 666 cũ: M7 (KB-396..460) (chuyển dần sang mã mới, ghi mã KB cũ ở cột Căn cứ).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `LG-A-xx`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|

## C. Trạng thái & ca biên
Gợi ý cần phủ: người lập không tự duyệt, sửa tay phiếu khi BAN_NHAP, tính lại giữ chỉnh tay, lập bảng khi chưa chốt công, sửa phiếu sau DA_DUYET (409), trả lại/thu hồi.

| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|

## E. Đối chiếu nghiệp vụ thực tế
Gợi ý: BHXH 8% + BHYT 1,5% + BHTN 1% phía NLĐ, trần 20 lần lương cơ sở/lương tối thiểu vùng; giảm trừ gia cảnh và biểu thuế TNCN hiện hành 2026 (CẦN XÁC MINH mức áp dụng); phần OT vượt giờ thường miễn thuế TNCN. Phải trích điều khoản; không chắc mức hiện hành thì ghi `CẦN XÁC MINH`.

| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|

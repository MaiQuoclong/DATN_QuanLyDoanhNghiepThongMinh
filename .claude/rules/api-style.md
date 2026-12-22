# Quy chuẩn API (ExpressJS)

## Cấu trúc response
Thành công:
```json
{ "success": true, "code": 200, "message": "Lấy danh sách nhân viên thành công", "data": { } }
```
Có phân trang: `data = { "items": [...], "phanTrang": { "trang": 1, "kichThuoc": 20, "tongSo": 135 } }`.

Lỗi (do global error middleware trả về):
```json
{ "success": false, "code": 400, "message": "Thông báo lỗi tiếng Việt", "data": null }
```
Trường tùy chọn `maLoi` (chuỗi chữ hoa không dấu) chỉ có khi frontend cần nhận diện lỗi bằng máy, không so khớp câu `message`:
```json
{ "success": false, "code": 403, "message": "Bạn cần đổi mật khẩu tạm trước khi tiếp tục", "data": null, "maLoi": "CAN_DOI_MAT_KHAU" }
```
- Khai báo mã trong `backend/src/utils/maLoi.js` (`MA_LOI`), ném bằng `new LoiUngDung(code, message, MA_LOI.X)`; không có mã thì bỏ hẳn trường.
- Mã hiện có: `CAN_DOI_MAT_KHAU`, `KHONG_CO_THAY_DOI`, `SAI_VAI_TRO` (do `phanQuyen` trả khi sai vai trò; 403 vượt phạm vi dữ liệu ở service không có mã này).

## Route
- Tiền tố `/api/v1`, tài nguyên viết camelCase tiếng Việt số nhiều theo nghĩa: `/api/v1/nhanVien`, `/api/v1/donNghiPhep/:id/duyet`.
- Đúng HTTP method: GET đọc, POST tạo, PUT/PATCH sửa, DELETE xóa. Hành động nghiệp vụ dùng POST `/:id/<hanhDong>`.
- Mã trạng thái: 200, 201 (tạo), 400 (dữ liệu sai), 401 (chưa đăng nhập), 403 (sai quyền), 404, 409 (trùng), 500.

## Tầng mã nguồn
`routes` → `middlewares` (xacThucJwt, phanQuyen([...vaiTro]), kiemTraDuLieu) → `controllers` (chỉ nhận req/trả res) → `services` (nghiệp vụ, transaction) → `repositories` (SQL).
- Controller bọc bằng `batLoiBatDongBo` để lỗi tự chuyển tới error middleware.
- Ném lỗi bằng class `LoiUngDung(code, message)`.
- Thao tác nhạy cảm gọi `ghiNhatKy(nguoiDungId, hanhDong, ip)` vào `nhatkyhethong`.

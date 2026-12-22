# DM: Danh mục, tham số, việc cần chú ý

Route: `/ngayLe, /thamSo, /viecCanChuY`. Ánh xạ ma trận 666 cũ: M6 (phần ngày lễ), M11.
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `DM-A-01..03`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

Rà soát 2026-12-22: không phát hiện lỗi mã nguồn ở `ngayLeRoutes/Controller`, `thamSoRoutes/Controller`, `viecCanChuYRoutes/Controller/Service`.

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện + thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| DM-B-01 | 5 vai trò (`admin`, `giamdoc`, `quanly`, `hr`, `nhanvien`) | Gọi `GET /viecCanChuY` cho từng vai trò | Trả đúng tập nguồn `theoLoai` theo vai trò và phạm vi phòng ban | `viecCanChuYService.NGUON`; phan-quyen mục 10 | `kichBan/DM.test.js › [DM-B-01]` | DAT |
| DM-B-02 | Tài khoản tạm `nhanVienId = null` (HR, Admin) | Gọi `GET /viecCanChuY` khi chưa gắn hồ sơ nhân viên | Không lỗi 500; HR không hồ sơ chỉ có `HOP_DONG_SAP_HET_HAN`; Admin không hồ sơ trả `tongSo = 0`, `items = []` | `viecCanChuYService.coHoSo` | `kichBan/DM.test.js › [DM-B-02]` | DAT |
| DM-B-03 | `nhanvien`, `admin` | Gọi `GET /thamSo` | Trả 200 các tham số quy chế công khai (`nhanHanhDong`, `chamCong`, `luong`, `kpi`, `nghiPhep`), không lộ dữ liệu nhạy cảm | `thamSoController.layThamSo` | `kichBan/DM.test.js › [DM-B-03]` | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện + thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| DM-C-01 | `nhanvien` | Gọi `GET /ngayLe` không truyền `nam`, năm `2026` (đã khai báo), năm `2029` (dự kiến) | Mặc định năm hiện tại; `2026` có `daKhaiBaoAmLich: true` (11 ngày, gồm bù 27/4); `2029` có `daKhaiBaoAmLich: false` và mọi ngày nghỉ làm việc không rơi T7/CN | `ngayLeController`, `utils/ngayLe.js` | `kichBan/DM.test.js › [DM-C-01]` | DAT |
| DM-C-02 | `nhanvien` | Gọi `GET /ngayLe?nam=...` với `abc`, `1999`, `2101`, `2026.5` | Trả 400 (`Năm phải là số từ 2000 đến 2100`), không 500 | `ngayLeController.layNgayLe` | `kichBan/DM.test.js › [DM-C-02]` | DAT |
| DM-C-03 | `nhanvien` | Kiểm tra nghỉ bù lễ cố định trùng cuối tuần tránh đè lễ khác (`nam=2028`: 30/4 CN, 01/5 T2) | `2028-05-02` xuất hiện trong `cacNgay`, `2028-04-30` không nằm trong `cacNgay` | `utils/ngayLe.js:56-68` | `kichBan/DM.test.js › [DM-C-03]` | DAT |
| DM-C-04 | `hr`, `giamdoc` | Kiểm tra `tongSo` của `GET /viecCanChuY` khớp tổng `items[].soLuong` và `theoLoai`, `nguonLoi` rỗng | Đúng số tổng hợp và `nguonLoi = []` | `viecCanChuYService.layViecCanChuY` | `kichBan/DM.test.js › [DM-C-04]` | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| DM-D-01 | 5 vai trò | Đăng nhập từng vai trò → nạp cấu hình khởi động (`/thamSo`, `/ngayLe`, `/viecCanChuY`) → nhận đủ dữ liệu không lỗi 403/500 | `kichBan/DM.test.js › [DM-D-01]` | DAT |

## E. Đối chiếu nghiệp vụ thực tế
| Mã | Quy tắc thực tế (điều khoản BLLĐ 2019) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|
| DM-E-01 | 11 ngày lễ, Tết hưởng nguyên lương (Điều 112 khoản 1); trùng ngày nghỉ hằng tuần được nghỉ bù ngày làm việc kế tiếp (Điều 111 khoản 3) | `THAM_SO_NGAY_LE` (`thamSoNghiepVu.js:46-56`) và `utils/ngayLe.js:27-69`: các năm 2025–2027 khai báo chính thức đủ 11 ngày + nghỉ bù (`KHOP`); các năm chưa có thông báo chính thức (`>= 2028`) tính dự kiến bằng `lichAm.js` kèm cờ `daKhaiBaoAmLich: false` (Quyết định 13) | GIAN_LUOC | C-01, C-03 | KET_LUAN |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| DM-B-01..03, C-01..04, D-01 | Lập đủ bộ kịch bản cho 3 route danh mục/tham số/chuông (đã có test) | phiên chính | 2026-12-22 |

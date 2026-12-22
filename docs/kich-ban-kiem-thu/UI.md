# UI: Giao diện theo vai trò

Route: `(frontend)`. Ánh xạ ma trận 666 cũ: M11 (KB-637..666).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Không có route backend riêng; quyền xem trang đối chiếu `frontend/src/config/danhSachMenu.js` và `frontend/src/App.jsx` với `backend/tests/maTran/maTranQuyen.js`.

Lỗi đã sửa ở lượt 2026-12-22:

| Lỗi | Mức | Nội dung |
|---|---|---|
| L1 | Trung bình | Web (`TrangTongQuan.jsx:208-360`): các `useEffect` tải dữ liệu tổng quan và `taiChamCongCaNhan` thiếu `daHuy`/`lanTaiChamCongRef` chống race condition khi unmount hoặc gọi chồng → đã bổ sung |
| L2 | Thấp | Web (`frontend/src/config/thaoTacNhanh.js:10-16`): nút tìm nhanh `baoCaoAi` vẫn giới hạn `['giamDoc', 'HR', 'quanLy']` trong khi `danhSachMenu.js:105` đã mở `/troLyAi/baoCao` cho cả 5 vai trò → đã mở đồng bộ (Quyết định 13) |

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện + thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| UI-B-01 | 5 vai trò (`admin`, `giamdoc`, `quanly`, `hr`, `nhanvien`) | Đối chiếu `danhSachMenu.js`, `thaoTacNhanh.js`, `App.jsx` và `TuyenBaoVe.jsx` | Mọi module/tab đều bọc `TuyenBaoVe` đúng quyền; mọi thao tác nhanh trỏ tới đường dẫn hợp lệ trong menu; `baoCaoAi` đồng bộ cả 5 vai trò | `danhSachMenu.js`, `App.jsx`, `thaoTacNhanh.js`; **L2**; KB-637..645 | `kichBan/UI.test.js › [UI-B-01]` | DAT |
| UI-B-02 | 5 vai trò (`admin`, `giamdoc`, `quanly`, `hr`, `nhanvien`) | Gọi toàn bộ tập API mà `TrangTongQuan.jsx` gọi khi từng vai trò đăng nhập | 100% request của cả 5 vai trò trả 200 (0 lỗi 403/500) | `TrangTongQuan.jsx`; phan-quyen mục 10; KB-646..655 | `kichBan/UI.test.js › [UI-B-02]` | DAT |
| UI-B-03 | Tài khoản tạm `Admin` không có hồ sơ (`nhanVienId = null`) | Gọi tập API hệ thống `TrangTongQuan.jsx` khi `coHoSo === false` | Đều trả 200, không gọi API cá nhân cần hồ sơ | `TrangTongQuan.jsx` | `kichBan/UI.test.js › [UI-B-03]` | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện + thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| UI-C-01 | 5 vai trò | Kiểm tra hàm lọc menu/tìm nhanh (`layMucTimKiem`) cho từng vai trò đơn lẻ | Ẩn/hiện đúng mọi tab quản trị, hệ thống, cá nhân cho cả 5 vai trò | `danhSachMenu.js`; KB-656..660 | `kichBan/UI.test.js › [UI-C-01]` | DAT |
| UI-C-02 | 5 vai trò | Đối chiếu 1-1 `danhSachMenu.js` với `maTranQuyen.js`: mọi tab cho phép vai trò nào thì API đọc chính của tab cho phép vai trò đó | 0 lệch quyền giữa menu UI và ma trận API backend | `danhSachMenu.js`, `maTranQuyen.js` | `kichBan/UI.test.js › [UI-C-02]` | DAT |
| UI-C-03 | 5 vai trò (trình duyệt) | Kiểm tra giao diện thực tế ở 1366px và 390px: không tràn ngang, điều hướng từ chuông/tìm nhanh, gõ URL trang cấm chuyển về `/`, giữ trạng thái sau F5 | 5/5 vai trò không tràn ngang ở 1366px/390px, mở chuông, ẩn nút sửa theo quyền, giữ phiên sau F5 và chuyển URL cấm về `/` | KB-661..666 | `frontend/e2e/{nhanVien,quanLy,HR,giamDoc,Admin}.spec.js › [UI-C-03]` | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| UI-D-01 | 5 vai trò | Đăng nhập → tải Trang Tổng quan đúng số liệu theo vai trò → kiểm tra thao tác nhanh khớp quyền | `kichBan/UI.test.js › [UI-D-01]` | DAT |

## E. Đối chiếu nghiệp vụ thực tế
Không áp dụng (UI tuân thủ `docs/design-system.md` và `docs/phan-quyen.md`).

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| UI-L1, UI-L2 | Thiếu `daHuy`/`lanTaiChamCongRef` trong `TrangTongQuan.jsx` và lệch `vaiTro` của `baoCaoAi` trong `thaoTacNhanh.js` (đã sửa) | auditor | 2026-12-22 |

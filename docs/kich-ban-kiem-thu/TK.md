# TK: Tài khoản, vai trò, nhật ký

Route: `/nguoiDung, /vaiTro, /nhatKyHeThong`. Ánh xạ ma trận 666 cũ: M1 (phần tài khoản).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`; dòng E dùng `KET_LUAN` (đã có kết luận, không cần test tự động).
Kịch bản do reviewer soạn 2026-12-22, kỳ vọng theo `docs/phan-quyen.md` và OWASP ASVS, không theo code. Tài khoản seed: `admin` (Admin duy nhất), `giamdoc`/`giamdoc2`, `quanly`/`quanly2`, `hr`/`hr2`, `nhanvien`..`nhanvien4`, `nhanvien5` (KHOA, DA_NGHI_VIEC). Mật khẩu `MatKhau@123`.
Test: `backend/tests/kichBan/TK.test.js` (tiện ích chung `kichBan/troGiupTaiKhoan.js`), lượt qa-tester 2026-12-22.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (dòng `TK-A-01..10`), test `backend/tests/maTranQuyen.test.js`.

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân | Tiền điều kiện | Thao tác | Kỳ vọng | Căn cứ (code) | Test | Trạng thái |
|---|---|---|---|---|---|---|---|
| TK-B-01 | hr | đích là nhanvien hoặc quanly | POST /nguoiDung/:id/datLaiMatKhau | 200 trả `matKhauTam` một lần, `no-store`; ghi `RESET_MAT_KHAU_TAM` và `CAP_MAT_KHAU_TAM`, không ghi mật khẩu | phan-quyen QT9 | TK.test.js › [TK-B-01] (nhanvien, quanly) | DAT |
| TK-B-02 | hr | đích là admin / giamdoc / hr2 | datLaiMatKhau | 403; DB không đổi | phan-quyen QT9 | TK.test.js › [TK-B-02] (3 đích) | DAT |
| TK-B-03 | hr | đích là tài khoản cấp cao đang KHOA (test tự khóa giamdoc2) | datLaiMatKhau | 403, không lộ trạng thái khóa (đã sửa 2026-12-22) | `nguoiDungService.js` datLaiMatKhau | TK.test.js › [TK-B-03] | DAT |
| TK-B-04 | hr / admin | đích là chính mình | datLaiMatKhau | 403 "Không tự cấp mật khẩu tạm" | `nguoiDungService.js:86` | TK.test.js › [TK-B-04] (hr, admin) | DAT |
| TK-B-05 | admin | đích là giamdoc | datLaiMatKhau | 200; ghi nhật ký | phan-quyen QT9 | TK.test.js › [TK-B-05] | DAT |
| TK-B-06 | admin |  | GET /nguoiDung, /nguoiDung/:id | không có `matKhauMaHoa` | CLAUDE.md | TK.test.js › [TK-B-06] | DAT |
| TK-B-07 | admin (Admin thuần) | có nhật ký `SUA_PHIEU_LUONG`, `THEM_HOP_DONG` | GET /nhatKyHeThong | `chiTiet` bị ẩn; `tuKhoa` không tìm trong chiTiet | phan-quyen QT6 | TK.test.js › [TK-B-07] | DAT |
| TK-B-08 | admin (Admin thuần) | hr đã hỏi Báo cáo AI về lương | GET /nhatKyHeThong?hanhDong=AI_TEXT_TO_SQL | câu hỏi và SQL bị ẩn (đã sửa 2026-12-22) | phan-quyen QT6 | TK.test.js › [TK-B-08] (nhật ký chèn trực tiếp, không gọi AI) | DAT |
| TK-B-09 | giamdoc |  | GET /nhatKyHeThong | 200, thấy đủ chiTiet | phan-quyen §1 | TK.test.js › [TK-B-09] | DAT |
| TK-B-10 | hr, quanly, nhanvien |  | GET /nhatKyHeThong, /nguoiDung, /vaiTro | 403 `SAI_VAI_TRO` | maTranQuyen TK-A | maTranQuyen.test.js › [TK-A-01], [TK-A-03], [TK-A-09], [TK-A-10] | DAT |
| TK-B-11 | mọi vai trò được xem | nhật ký `CAP_MAT_KHAU_TAM`, `DANG_XUAT` | xem nhật ký | không bao giờ chứa mật khẩu | ASVS V7.1.1 | TK.test.js › [TK-B-11] | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân | Tiền điều kiện | Thao tác | Kỳ vọng | Căn cứ (code) | Test | Trạng thái |
|---|---|---|---|---|---|---|---|
| TK-C-01 | admin |  | POST /nguoiDung/1/khoa (tự khóa) | 403 | `nguoiDungService.js:120` | TK.test.js › [TK-C-01] | DAT |
| TK-C-02 | admin |  | PUT /nguoiDung/1/vaiTro `["nhanVien"]` (tự gỡ Admin) | 403 |  | TK.test.js › [TK-C-02] | DAT |
| TK-C-03 | admin |  | PUT vaiTro của mình thêm `HR` | 403 "Không được tự cấp thêm" | tách bạch nhiệm vụ | TK.test.js › [TK-C-03] | DAT |
| TK-C-04 | adminTam (test tạo) | admin là Admin hoạt động duy nhất còn lại | gỡ Admin hoặc khóa admin | 409 "phải còn ít nhất một Admin"; DB không đổi |  | TK.test.js › [TK-C-04] (gọi service: adminTam vừa mất Admin trong DB) | DAT |
| TK-C-05 | 2 Admin | đúng 2 Admin hoạt động | đồng thời gỡ Admin của nhau | một 200, một 409 (không về 0) | rules/database.md | TK.test.js › [TK-C-05] (HTTP đồng thời) | DAT |
| TK-C-06 | admin | tài khoản đã KHOA | khóa lại | 400 |  | TK.test.js › [TK-C-06] | DAT |
| TK-C-07 | admin | nhanvien hoạt động | khóa có `lyDo` | 200; `KHOA`; ghi `KHOA_TAI_KHOAN` (IP, lý do); token nhanvien 401 | CLAUDE.md nhật ký | TK.test.js › [TK-C-07] | DAT |
| TK-C-08 | admin | nhanvien5 KHOA + DA_NGHI_VIEC | POST /moKhoa | 409 | phan-quyen §3 | TK.test.js › [TK-C-08] | DAT |
| TK-C-09 | admin | tài khoản KHOA chưa nghỉ việc | moKhoa | 200; ghi `MO_KHOA_TAI_KHOAN`; token cũ vẫn 401 |  | TK.test.js › [TK-C-09] | DAT |
| TK-C-10 | admin | tài khoản hoạt động, sai < 10 / ≥ 10 lần | moKhoa | 400 / 200 mở khóa tạm | `nguoiDungService.js:138-143` | TK.test.js › [TK-C-10] | DAT |
| TK-C-11 | admin/hr | đích KHOA / DA_NGHI_VIEC | datLaiMatKhau | 409 |  | TK.test.js › [TK-C-11] (admin, hr) | DAT |
| TK-C-12 | admin | quanly là trưởng PKT | PUT vaiTro bỏ `quanLy` | 409 "cần giamDoc miễn nhiệm trước" | phan-quyen §2 | TK.test.js › [TK-C-12] | DAT |
| TK-C-13 | admin | tài khoản có hồ sơ | PUT vaiTro `[]` hoặc bỏ `nhanVien` | luôn giữ `nhanVien`; ghi `PHAN_QUYEN` cũ → mới | phan-quyen QT3 | TK.test.js › [TK-C-13] | DAT |
| TK-C-14 | admin |  | PUT vaiTro `["ABC"]` / không phải mảng | 400 |  | TK.test.js › [TK-C-14] (3 ca) | DAT |
| TK-C-15 | admin |  | POST /nguoiDung vaiTro `["HR"]` / `["giamDoc"]` | 403 | phan-quyen §1 | TK.test.js › [TK-C-15] (2 ca) | DAT |
| TK-C-16 | admin | tài khoản độc lập | PUT vaiTro thêm `HR` | 403 |  | TK.test.js › [TK-C-16] | DAT |
| TK-C-17 | admin |  | POST /nguoiDung tên trùng (khác hoa/thường) / email trùng / tên ký tự lạ | 409 / 409 / 400 |  | TK.test.js › [TK-C-17] | DAT |
| TK-C-18 | admin |  | tạo tài khoản hợp lệ | 201, `matKhauTam` + `no-store`; `RESET_MAT_KHAU_TAM` + `TAO_TAI_KHOAN` cùng transaction |  | TK.test.js › [TK-C-18] | DAT |
| TK-C-19 | admin |  | PATCH email trùng / không đổi / hợp lệ | 409 / 200 không ghi nhật ký / 200 + `SUA_TAI_KHOAN` |  | TK.test.js › [TK-C-19] | DAT |
| TK-C-20 | admin |  | id `abc`, `0`, `999999` trên /nguoiDung/:id/* | 400 / 400 / 404 | api-style | TK.test.js › [TK-C-20] (6 route × 3 id) | DAT |
| TK-C-21 | admin, giamdoc |  | /nhatKyHeThong lọc nguoiDungId, hanhDong, ngày sai định dạng, tuKhoa `%_` | lọc đúng; ngày sai 400; ký tự đại diện được escape |  | TK.test.js › [TK-C-21] (admin, giamdoc) | DAT |
| TK-C-22 |  |  | tìm API xóa/sửa nhatkyhethong | không có route ghi/xóa nhật ký | ASVS V7.3.3 | TK.test.js › [TK-C-22] | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| TK-D-01 | Admin | tạo tài khoản độc lập quanLy → bàn giao mật khẩu tạm → người đó đăng nhập, đổi → Admin xem nhật ký thấy `TAO_TAI_KHOAN`, `DANG_NHAP`, `DOI_MAT_KHAU` | `hanhTrinh/Admin.test.js › [TK-D-01]` | DAT |
| TK-D-02 | Admin → giamDoc | Admin đổi vai trò nhanvien2 sang quanLy → menu quản lý hiện ngay request kế → giamdoc xem nhật ký thấy `PHAN_QUYEN` | `hanhTrinh/Admin.test.js › [TK-D-02]` | DAT |

## E. Đối chiếu nghiệp vụ thực tế
| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code | Kết luận | Test | Trạng thái |
|---|---|---|---|---|---|
| TK-E-01 | NĐ 13/2023/NĐ-CP, Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (hiệu lực 01/01/2026): biện pháp bảo vệ, nhật ký xử lý (CẦN XÁC MINH điều khoản) | nhật ký thêm/sửa tài khoản, phân quyền, reset, khóa, kèm IP + thời gian | KHOP (CẦN XÁC MINH) | | KET_LUAN |
| TK-E-02 | Tối thiểu quyền, tách bạch nhiệm vụ (ASVS V4.1.3) | Admin không tự cấp quyền, không tạo độc lập giamDoc/HR | KHOP | | KET_LUAN |
| TK-E-03 | Quản trị viên không tự chiếm tài khoản đặc quyền | Admin reset được mật khẩu giamDoc/HR (phan-quyen QT9 cho phép) rồi đăng nhập xem lương | GIAN_LUOC (người dùng quyết định; đề xuất thông báo cho chủ tài khoản) | | KET_LUAN |
| TK-E-04 | Dữ liệu tài chính là dữ liệu nhạy cảm; QT6 chỉ HR/giamDoc xem | Admin thuần bị ẩn chiTiet nhạy cảm, gồm `AI_TEXT_TO_SQL` | KHOP (sau sửa 2026-12-22) | | KET_LUAN |
| TK-E-05 | ASVS V7.1.1/V7.1.2: không ghi thông tin xác thực/dữ liệu nhạy cảm vào log | không ghi mật khẩu; số tài khoản/SĐT chỉ giữ 4 số cuối | KHOP | | KET_LUAN |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| TK-G-01 | Gợi ý UX: nút "Mở khóa" vẫn hiện với tài khoản DA_NGHI_VIEC (`TrangTaiKhoan.jsx:304`); chưa có UI mở khóa tạm; comment `seed.sql:94` sai | reviewer | 2026-12-22 |
| TK-C-23 | Đồng thời 2 Admin gỡ Admin của nhau có thể deadlock (admin có hồ sơ khóa phongban → nhanvien → nguoidung, adminTam không hồ sơ khóa thẳng nguoidung, rồi cả hai `demAdminHoatDong ... FOR UPDATE`); lượt này TK-C-05 ra đúng 200/409, nên chạy lặp nhiều lần để chắc không có 500 | qa-tester | 2026-12-22 |
| TK-C-24 | Admin thuần tìm `tuKhoa` chỉ khớp tên đăng nhập: tìm theo IP hoặc nội dung chiTiet không nhạy cảm (vd. `DANG_XUAT maPhien`) cũng không ra; xem có cần tách tìm chiTiet cho hành động không nhạy cảm | qa-tester | 2026-12-22 |

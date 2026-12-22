# KT: Khen thưởng, kỷ luật

Route: `/deXuatKhenThuongKyLuat, /quyetDinhKhenThuongKyLuat`. Ánh xạ ma trận 666 cũ: M9 (KB-521..576).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `KT-A-01..15`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

Viết tắt ở cột Căn cứ: `SV` = khenThuongKyLuatService, `RP` = khenThuongKyLuatRepository. Lỗi đã sửa ở lượt 2026-12-22:

| Lỗi | Mức | Nội dung |
|---|---|---|
| L1 | Trung bình | `RP.layNhanVienCoBan` không khóa dòng `nhanvien` trong transaction (`taoDeXuat`, `suaDeXuat`, `trinhKy`, `kyDeXuat`, `taoQuyetDinh`) → đã bổ sung khóa chia sẻ (`LOCK IN SHARE MODE` current read) tránh đọc snapshot cũ `REPEATABLE READ` khi nhân viên vừa nghỉ việc/tạm nghỉ đồng thời |
| L2 | Trung bình | `SV.huyQuyetDinh` đọc `layQuyetDinhTheoId(id)` qua `pool` trước `chayTransaction` → đã chuyển sang `docTruoc` trên cùng kết nối |
| L3 | Trung bình | Web (`TrangDeXuat.jsx`, `TrangQuyetDinh.jsx`): thiếu gọi `taiLaiViecCanChuY?.()` sau thao tác đề xuất / lập / hủy quyết định → đã bổ sung (chờ Playwright kiểm giao diện) |
| L4 | Trung bình | Web (`TrangDeXuat.jsx`, `TrangQuyetDinh.jsx`): thiếu `lanTaiRef` chống race condition khi đổi bộ lọc/năm nhanh → đã bổ sung (chờ Playwright kiểm giao diện) |
| L5 | Trung bình | `RP.khoaDeXuat` thiếu cột `ghiChuXuLy` trong `SELECT`, khiến kiểm tra no-op `KHONG_CO_THAY_DOI` khi HR trình ký lại cùng `ghiChuXuLy` bị lọt (phát hiện bởi `[KT-C-03]`) → đã bổ sung `ghiChuXuLy` |

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện + thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| KT-B-01 | `quanly`, `quanly2` | Xem danh sách/chi tiết đề xuất (`GET /deXuatKhenThuongKyLuat`, `/:id`) | Chỉ thấy đề xuất do chính mình tạo; gọi `GET /:id` đề xuất của người khác → 404 | `SV.boLocDeXuatTheoQuyen`, `duocXemDeXuat`; KB-521..523 | `kichBan/KT.test.js › [KT-B-01]` | DAT |
| KT-B-02 | `quanly`, `quanly2` | Tạo đề xuất cho nhân viên phòng khác hoặc cho chính mình | Phòng khác → 404; cho chính mình → 400; phòng con (PKT-PT bởi `quanly`) → 201 | `SV.kiemTraNhanVienDuocDeXuat`; KB-524..526 | `kichBan/KT.test.js › [KT-B-02]` | DAT |
| KT-B-03 | `quanly`, `hr`, `giamdoc` | Sửa / xóa đề xuất của người khác (`PATCH/DELETE /deXuatKhenThuongKyLuat/:id`) | `quanly2` sửa/xóa đề xuất của `quanly` → 404; `hr`/`giamdoc` sửa/xóa đề xuất do `quanly` tạo → 403 | `SV.khoaDeXuatCuaMinh`; KB-529..531 | `kichBan/KT.test.js › [KT-B-03]` | DAT |
| KT-B-04 | `hr`, `giamdoc`, `giamdoc2` | Không tự xử lý / tự ký đề xuất về chính mình; `giamdoc2` không ký/trả lại/từ chối đề xuất trình cho `giamdoc` | HR từ chối / trình ký / thu hồi đề xuất về chính mình → 403; `giamdoc2` gọi `ky`/`traLai`/`tuChoi` trên đề xuất `nguoiXuLyId = giamdoc` → 403 | `SV.khoaDeXuatChoXuLy`, `khoaDeXuatChoKy`; KB-534..542 | `kichBan/KT.test.js › [KT-B-04]` | DAT |
| KT-B-05 | `nhanvien`, `admin`, `quanly`, `hr`, `giamdoc` | Xem danh sách/chi tiết quyết định (`GET /quyetDinhKhenThuongKyLuat`, `/:id`) | `nhanvien`/`admin` chỉ thấy quyết định của mình (người khác → 404); `quanly` thấy PM + phòng con + của mình (phòng khác → 404); `hr`/`giamdoc` thấy toàn công ty | `SV.layPhamViQuyetDinh`; KB-551..555 | `kichBan/KT.test.js › [KT-B-05]` | DAT |
| KT-B-06 | `giamdoc`, `giamdoc2` | Lập quyết định trực tiếp và hủy quyết định (`POST/DELETE /quyetDinhKhenThuongKyLuat`) | Không tự lập cho chính mình (400); không tự hủy QĐ về chính mình (403); chỉ người ký hủy khi còn hiệu lực (`giamdoc2` → 403), người ký bị khóa TK thì `giamdoc2` hủy thay → 200 | `SV.taoQuyetDinh`, `huyQuyetDinh`; KB-556..560 | `kichBan/KT.test.js › [KT-B-06]` | DAT |
| KT-B-07 | Tài khoản tạm HR/giamDoc `nhanVienId = null` | Gọi thao tác ghi đề xuất/quyết định (`taoDeXuat`, `trinhKy`, `taoQuyetDinh`) | Trả 403 (`Tài khoản chưa gắn hồ sơ nhân viên`) | `SV.canHoSo` | `kichBan/KT.test.js › [KT-B-07]` | DAT |
| KT-B-08 | `admin`, `giamdoc` | Kiểm tra nhật ký hành động KTKL trên `GET /nhatKyHeThong` | `admin` thuần bị ẩn `chiTiet` (`Ẩn chi tiết nhạy cảm`), `giamdoc` thấy đầy đủ | `nguoiDungService.HANH_DONG_NHAY_CAM_CHI_TIET` | `kichBan/KT.test.js › [KT-B-08]` | DAT |
| KT-B-09 | `hr`, `giamdoc`, `giamdoc2` | Kiểm tra chuông `GET /viecCanChuY` (`DE_XUAT_CHO_XU_LY`, `DE_XUAT_CHO_KY`) | HR đếm `CHO_DUYET`; `giamdoc` chỉ đếm `CHO_KY` có `nguoiXuLyId = mình` (không đếm đề xuất trình cho `giamdoc2`) | `viecCanChuYService` | `kichBan/KT.test.js › [KT-B-09]` | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện + thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| KT-C-01 | `quanly`, `hr` | Tạo đề xuất: tiêu đề < 3 ký tự / số tiền âm / loại sai → 400; NV `TAM_NGHI` + `KY_LUAT` → 409, `TAM_NGHI` + `KHEN_THUONG` → 201; HR tạo trực tiếp bắt buộc `nguoiKyDuyetId` và vào thẳng `CHO_KY` | Đúng mã HTTP, trạng thái DB và nhật ký | `SV.taoDeXuat`, `kiemTraTrangThaiNhanVienKtkl`; KB-527..528 | `kichBan/KT.test.js › [KT-C-01]` | DAT |
| KT-C-02 | `quanly` | Sửa / xóa đề xuất: không đổi gì → 400 `KHONG_CO_THAY_DOI`; đã `CHO_KY` → 409; NV chuyển sang phòng khác → sửa bị 404; hợp lệ khi `CHO_DUYET` → 200 | Đúng mã HTTP và nhật ký (`SUA_DE_XUAT_KTKL` / `XOA_DE_XUAT_KTKL`) | `SV.suaDeXuat`, `xoaDeXuat`; KB-532..533 | `kichBan/KT.test.js › [KT-C-02]` | DAT |
| KT-C-03 | `hr` | HR trình ký (`POST /:id/trinhKy`): chỉnh tiền che giá trị trong `TRINH_KY_KTKL`; đổi Giám đốc ký khi `CHO_KY` → 200; gửi lại y hệt gồm `ghiChuXuLy` → 400 `KHONG_CO_THAY_DOI`; người ký không phải `giamDoc` hoặc bị khóa TK → 400 | Đúng mã HTTP, DB và nhật ký | `SV.trinhKy`, `kiemTraNguoiKy`; **L5**; KB-536..539 | `kichBan/KT.test.js › [KT-C-03]` | DAT |
| KT-C-04 | `hr`, `giamdoc` | Từ chối đề xuất (`POST /:id/tuChoi`): thiếu lý do / < 3 ký tự → 400; HR từ chối `CHO_DUYET` → 200, `CHO_KY` → 409; `giamdoc` từ chối `CHO_DUYET` → 403, `CHO_KY` → 200; từ chối lại → 409 | Đúng mã HTTP và trạng thái DB | `SV.tuChoiDeXuat`; KB-535, 546 | `kichBan/KT.test.js › [KT-C-04]` | DAT |
| KT-C-05 | `hr`, `giamdoc` | Giám đốc trả lại (`POST /:id/traLai`, `CHO_KY → CHO_DUYET`) và HR thu hồi (`POST /:id/thuHoi`, `CHO_KY → CHO_DUYET`) | Trả lại thiếu lý do → 400; trả lại hợp lệ ghi `"Trả lại: ..."`; thu hồi khi không ở `CHO_KY` → 409, hợp lệ về `CHO_DUYET` + `THU_HOI_DE_XUAT_KTKL` | `SV.traLaiDeXuat`, `thuHoiDeXuat`; Quyết định 12; KB-547..548 | `kichBan/KT.test.js › [KT-C-05]` | DAT |
| KT-C-06 | `giamdoc`, `hr` | Giám đốc ký đề xuất (`POST /:id/ky`): thiếu `ngayCapNhat` → 400; lệch `soTienDaXem` → 409; `ngayBanHanh` tương lai hoặc trước `ngayVaoLam` → 400; hợp lệ → 201 tạo QĐ + đề xuất `DA_DUYET` + `quyetDinhId` + `KY_QUYET_DINH_KTKL` | Đúng mã HTTP, transaction 2 bảng và bảo vệ optimistic lock | `SV.kyDeXuat`; KB-543..545 | `kichBan/KT.test.js › [KT-C-06]` | DAT |
| KT-C-07 | `giamdoc` | Lập quyết định trực tiếp (`POST /quyetDinhKhenThuongKyLuat`): số QĐ tự sinh không trùng số vừa hủy xóa cứng; NV `TAM_NGHI` + `KY_LUAT` → 409, `TAM_NGHI` + `KHEN_THUONG` → 201; không có HĐ trong tháng có `canhBao` | Đúng mã HTTP, số QĐ và cảnh báo | `SV.taoQuyetDinh`, `RP.laySoQuyetDinhTiepTheo`; KB-561..564 | `kichBan/KT.test.js › [KT-C-07]` | DAT |
| KT-C-08 | `giamdoc`, `hr` | Tích hợp KTKL ↔ Bảng lương: bảng `BAN_NHAP` → tự cộng/trừ `thuongKPI`, kỷ luật vượt 30% thực trả bị cắt + `canhBao`; bảng `CHO_DUYET` → 409 | Đúng mã HTTP, công thức trần 30% và cảnh báo | `SV.ghiQuyetDinh`, `tinhLuong.apThuongPhat`; KB-565..568 | `kichBan/KT.test.js › [KT-C-08]` | DAT |
| KT-C-09 | `giamdoc` | Hủy quyết định (`DELETE /quyetDinhKhenThuongKyLuat/:id`): thiếu lý do → 400; bảng lương `DA_DUYET` → 409; bảng `BAN_NHAP` → 200, hoàn tiền phiếu lương, đưa đề xuất về `CHO_DUYET` (`quyetDinhId = null`, `nguoiXuLyId = null`) + `HUY_QUYET_DINH_KTKL` | Đúng mã HTTP, hoàn tiền và trạng thái đề xuất | `SV.huyQuyetDinh`; **L2**; KB-569..572 | `kichBan/KT.test.js › [KT-C-09]` | DAT |
| KT-C-10 | `giamdoc`, `hr` | Đồng thời: 2 request ký cùng đề xuất `CHO_KY` → đúng 1 tạo QĐ (201), 1 trả 409; 2 request lập QĐ tự sinh số cùng lúc không trùng số QĐ | Đúng trạng thái và không trùng số QĐ | `SV.kyDeXuat`, `ghiQuyetDinh` | `kichBan/KT.test.js › [KT-C-10]` | DAT |
| KT-C-11 | `giamdoc`, `hr` | Đồng thời: lập quyết định song song chuyển nhân viên sang `DA_NGHI_VIEC` | Không deadlock/500, chỉ 201 hoặc 409 | **L1**; `RP.layNhanVienCoBan` | `kichBan/KT.test.js › [KT-C-11]` | DAT |
| KT-C-12 | `hr`, `giamdoc` | Tham số truy vấn/route sai kiểu hoặc quá lớn (`id=abc`, `nam=99999999999`, `trangThai=LA`, `loaiQuyetDinh=SAI`) | Trả 400/404, không bao giờ 500 | `khenThuongKyLuatController` | `kichBan/KT.test.js › [KT-C-12]` | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| KT-D-01 | quanLy → HR → giamDoc | Quản lý tạo đề xuất khen thưởng → HR chỉnh tiền & trình Giám đốc ký → Giám đốc trả lại → HR trình ký lại → Giám đốc ký ban hành (cộng vào bảng lương nháp) → Giám đốc hủy quyết định (hoàn tiền, đề xuất về `CHO_DUYET`) | `kichBan/KT.test.js › [KT-D-01]` | DAT |
| KT-D-02 | HR → giamDoc → nhanVien | HR lập trực tiếp đề xuất kỷ luật bồi thường (`CHO_KY`) → Giám đốc ký → nhân viên xem quyết định của mình | `kichBan/KT.test.js › [KT-D-02]` | DAT |

## E. Đối chiếu nghiệp vụ thực tế
| Mã | Quy tắc thực tế (điều khoản BLLĐ 2019) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|
| KT-E-01 | Cấm phạt tiền, cắt lương thay cho xử lý kỷ luật lao động (Điều 127 khoản 2); hình thức kỷ luật gồm khiển trách, kéo dài nâng lương ≤ 6 tháng, cách chức, sa thải (Điều 124) | Đã đổi nhãn UI & `QC-LUONG.md` Điều 8 / `QC-NOIQUY.md` Điều 9 theo Quyết định 6; cột `soTien` khi `KY_LUAT` quy ước là khoản bồi thường thiệt hại vật chất (Điều 129), không lưu loại hình thức kỷ luật riêng | GIAN_LUOC | C-08 | KET_LUAN |
| KT-E-02 | Khấu trừ bồi thường thiệt hại tối đa 30% tiền lương thực trả hằng tháng sau khi trích nộp BHXH, BHYT, BHTN, thuế TNCN (Điều 102 khoản 3, Điều 129) | `THAM_SO_LUONG.tyLeKhauTruKyLuatToiDa = 0.3` (`thamSoNghiepVu.js:69`), áp trần tại `tinhLuong.apThuongPhat` và cảnh báo sớm ở `khenThuongKyLuatService.js:516-525` | KHOP | C-08 | KET_LUAN |
| KT-E-03 | Không xử lý kỷ luật lao động trong thời gian nghỉ ốm đau, điều dưỡng, nghỉ việc có đồng ý, thai sản... (Điều 122 khoản 4) | Chặn `KY_LUAT` với nhân viên `TAM_NGHI` (409), vẫn cho `KHEN_THUONG` (`khenThuongKyLuatService.js:21-28`) | KHOP | C-01, C-07 | KET_LUAN |
| KT-E-04 | Nguyên tắc trình tự xử lý kỷ luật: có sự tham gia của tổ chức đại diện NLĐ, biên bản cuộc họp, thời hiệu 6 tháng (Điều 122, 123) | Hệ thống chỉ lưu quy trình đề xuất → HR thẩm định → Giám đốc ký (`dexuatkhenthuongkyluat`, `quyetdinhkhenthuongkyluat`), không bắt buộc đính kèm biên bản họp / kiểm thời hiệu (Quyết định 12) | GIAN_LUOC | | KET_LUAN |
| KT-E-05 | Khen thưởng/kỷ luật bằng tiền tính vào lương tháng ban hành; tháng đã khóa bảng lương phải chọn tháng sau (`QC-LUONG.md` Điều 1 khoản 4, Điều 8) | `khoaThangLuong` chặn tháng có bảng lương `CHO_DUYET`/`DA_DUYET` (409), tự cộng/trừ bảng `BAN_NHAP` (`khenThuongKyLuatService.js:402-414, 484-505`) | KHOP | C-08, C-09 | KET_LUAN |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| KT-C-11, L1..L5 | Rà soát code KTKL đợt kịch bản 5 vai trò & lỗi `khoaDeXuat` thiếu `ghiChuXuLy` (đã sửa và có test) | phiên chính + reviewer | 2026-12-22 |

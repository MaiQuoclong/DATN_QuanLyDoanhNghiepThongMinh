# NP: Nghỉ phép

Route: `/loaiNghiPhep`, `/quyPhep`, `/donNghiPhep`. Ánh xạ ma trận 666 cũ: M6 (KB-326..395).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.
Module mẫu: các module khác viết theo đúng cấu trúc và độ chi tiết này.

Tài khoản seed liên quan (`database/seed.sql`, mật khẩu `MatKhau@123`): `quanly` (NV0003, trưởng PKT, có phòng con PKT-PT), `quanly2` (NV0009, trưởng PKD), `nhanvien`/`nhanvien2` (NV0005/NV0006, thuộc PKT-PT), `giamdoc`/`giamdoc2`, `hr`/`hr2`.

Test B/C/E: `backend/tests/kichBan/NP.test.js` (viết tắt `KB` bên dưới; tên test bắt đầu bằng mã kịch bản). Đơn chèn thẳng bằng SQL dùng năm 2031; đơn tạo qua API dùng năm 2024 vì service chỉ cho bắt đầu trong vòng 365 ngày tới (`nghiPhepService.js:412`), không tạo được đơn 2031.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (dòng `NP-A-01` → `NP-A-16`), test: `backend/tests/maTranQuyen.test.js`.

Tóm tắt để đọc nhanh (nếu lệch, file `.js` là chuẩn):

| Mã | Route | Vai trò qua phanQuyen | Ghi chú phạm vi (kiểm ở B) |
|---|---|---|---|
| NP-A-01 | GET /loaiNghiPhep | cả 5 | |
| NP-A-02, 03 | POST /loaiNghiPhep, PATCH /loaiNghiPhep/:id | HR | |
| NP-A-04 | GET /quyPhep/cuaToi | cả 5 | chỉ quỹ của mình |
| NP-A-05 | GET /quyPhep | HR, giamDoc, quanLy | quanLy: phòng mình + phòng con |
| NP-A-06, 07 | POST /quyPhep/capNam, PATCH /quyPhep/:id | HR | |
| NP-A-08, 10 | GET /donNghiPhep, /donNghiPhep/lich | HR, giamDoc, quanLy | quanLy: phòng mình + phòng con |
| NP-A-09, 11, 12 | GET cuaToi, POST tạo, POST /:id/huy | cả 5 | chỉ đơn của mình |
| NP-A-13 → 15 | hanMuc, duyet, tuChoi | giamDoc, quanLy | chuỗi duyệt ở service |
| NP-A-16 | POST /:id/huyDaDuyet | HR, giamDoc, quanLy | quanLy/giamDoc chỉ đơn do mình duyệt |

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân | Tiền điều kiện | Thao tác | Kỳ vọng | Căn cứ | Test | Trạng thái |
|---|---|---|---|---|---|---|---|
| NP-B-01 | nhanvien | nhanvien2 có đơn CHO_DUYET | POST /donNghiPhep/:id/huy đơn của nhanvien2 | 403/404, đơn không đổi | phan-quyen §6 | KB › [NP-B-01] | DAT |
| NP-B-02 | nhanvien | | GET /quyPhep/cuaToi?nhanVienId=<NV0006> | chỉ trả quỹ của NV0005 | KB-346 | KB › [NP-B-02] | DAT |
| NP-B-03 | quanly2 (PKD) | nhanvien (PKT-PT) có đơn CHO_DUYET | duyệt đơn đó | 404, đơn vẫn CHO_DUYET | phan-quyen §6 | KB › [NP-B-03] | DAT |
| NP-B-04 | quanly (PKT) | nhanvien thuộc phòng con PKT-PT có đơn PHEP_NAM CHO_DUYET | duyệt | 200, DA_DUYET, `quyngayphep.soNgayDaNghi` cộng đúng số ngày | phan-quyen quy tắc 4 | KB › [NP-B-04] | DAT |
| NP-B-05 | quanly | | GET /donNghiPhep, /donNghiPhep/lich, /quyPhep | mọi `nhanVienId` thuộc PKT hoặc PKT-PT, không có PKD | phan-quyen quy tắc 4 | KB › [NP-B-05] | DAT |
| NP-B-06 | quanly | đơn do giamdoc duyệt | POST /:id/huyDaDuyet | 403 | phan-quyen §6 | KB › [NP-B-06] | DAT |
| NP-B-07 | quanly | quanly tự tạo đơn | quanly duyệt đơn của mình | 403/404; người duyệt đúng là giamDoc | phan-quyen quy tắc 1, 5 | KB › [NP-B-07] | DAT |
| NP-B-08 | hr | có đơn CHO_DUYET bất kỳ | POST /:id/duyet | 403 `SAI_VAI_TRO` | phan-quyen §6 | `maTranQuyen.test.js` › NP-A-14 | DAT |
| NP-B-09 | giamdoc | giamdoc2 đang hoạt động | giamdoc duyệt đơn của chính mình | bị chặn | phan-quyen §6 | KB › [NP-B-09] | DAT |
| NP-B-10 | giamdoc | test tạm khóa giamdoc2, `finally` mở lại | giamdoc duyệt đơn của chính mình | 200 + ghi nhật ký | phan-quyen §6 | KB › [NP-B-10] | DAT |
| NP-B-11 | quanly | test tạm đặt `truongBoPhanId` PKT-PT = NV0005, `finally` đặt lại | NV0005 tạo đơn | người duyệt là quanly (trưởng phòng cha) | phan-quyen quy tắc 5 | KB › [NP-B-11] | DAT |
| NP-B-12 | quanly2 (PKD) | nhanvien (PKT-PT) có đơn DA_DUYET | POST /:id/huyDaDuyet | 404, quỹ không đổi | reviewer 2026-12-22 | KB › [NP-B-12] | DAT |
| NP-B-13 | quanly2 | đơn CHO_DUYET của nhanvien (PKT-PT) | GET /donNghiPhep/:id/hanMuc | 404, không lộ quỹ người phòng khác | reviewer 2026-12-22 | KB › [NP-B-13] | DAT |
| NP-B-14 | quanly | | GET /donNghiPhep?phongBanId=<PKD> | rỗng, không lọt dữ liệu PKD | reviewer 2026-12-22 | KB › [NP-B-14] | DAT |
| NP-B-15 | hr | quỹ của chính hr | PATCH /quyPhep/:id | 403 | `nghiPhepService.js:323` | KB › [NP-B-15] | DAT |
| NP-B-16 | quanly | nhanvien gửi đơn rồi bị điều chuyển sang PKD (trả lại ở `finally`) | quanly duyệt | 403/404, chuỗi duyệt tính lại trong transaction | reviewer 2026-12-22 | KB › [NP-B-16] | DAT |

## C. Trạng thái & ca biên
Máy trạng thái `dondexuatnghiphep`: CHO_DUYET → DA_DUYET (duyet, transaction cộng quỹ) / TU_CHOI / DA_HUY (người gửi tự hủy); DA_DUYET → DA_HUY (huyDaDuyet, hoàn quỹ, tháng chưa chốt công).

| Mã | Tác nhân | Tiền điều kiện | Thao tác | Kỳ vọng | Căn cứ | Test | Trạng thái |
|---|---|---|---|---|---|---|---|
| NP-C-01 | quanly | đơn đã DA_DUYET / TU_CHOI / DA_HUY | duyệt lại | 409, trạng thái và quỹ không đổi | `nghiPhepService.js` (duyetDon) | KB › [NP-C-01] | DAT |
| NP-C-02 | nhanvien | đơn của mình đã DA_DUYET | POST /:id/huy | 409 | | KB › [NP-C-02] | DAT |
| NP-C-03 | quanly | 1 đơn CHO_DUYET | 2 request duyệt đồng thời (`Promise.all`) | đúng một 200, một 409; quỹ chỉ cộng một lần | rules/database.md transaction | KB › [NP-C-03] | DAT |
| NP-C-04 | quanly | tạo 2 đơn hợp lệ, rồi SQL trực tiếp hạ `quyngayphep.tongSoNgayPhep` để tổng vượt quỹ (API không cho tạo tình huống này; trả lại ở `finally`) | duyệt đồng thời | đúng một đơn được duyệt | | KB › [NP-C-04] | DAT |
| NP-C-05 | quanly | mock repository ném lỗi sau UPDATE đơn | duyệt | 500; rollback: đơn vẫn CHO_DUYET, quỹ không đổi | rules/database.md | KB › [NP-C-05] | DAT |
| NP-C-06 | nhanvien | | tạo đơn: vượt quỹ / trùng ngày / vắt năm / toàn T7-CN-lễ / nửa ngày nhưng khác ngày | 409 / 409 / 400 / 400 / 400 | KB-348..353 | KB › [NP-C-06] | DAT |
| NP-C-07 | nhanvien, quanly | tháng đã chốt công | tạo, duyệt, từ chối, hủy đơn trong tháng đó | 409 | | KB › [NP-C-07] | DAT |
| NP-C-08 | hr | tháng còn đơn CHO_DUYET | POST /chamCong/chotCong | 409 | | KB › [NP-C-08] | DAT |
| NP-C-09 | hr | đơn DA_DUYET, tháng đã chốt công | huyDaDuyet | 409, quỹ không hoàn | | KB › [NP-C-09] | DAT |
| NP-C-10 | quanly, giamdoc | đơn dài hơn `soNgayChuyenGiamDoc` ngày làm việc | quanly duyệt / giamdoc duyệt | quanly bị chặn, giamdoc 200 | `config/thamSoNghiepVu.js` | KB › [NP-C-10] | DAT |
| NP-C-11 | nhanvien | token hết hạn / tài khoản bị khóa giữa phiên / mật khẩu tạm chưa đổi | POST /donNghiPhep | 401 / 401 / 403 `CAN_DOI_MAT_KHAU` | | KB › [NP-C-11] (tài khoản tạm tự tạo) | DAT |
| NP-C-12 | nhanvien | | body sai kiểu: id > 2147483647, mảng `[]`, ngày sai định dạng | 400, không 500 | | KB › [NP-C-12] | DAT |
| NP-C-13 | nhanvien | đã có 1 đơn nửa ngày CHO_DUYET ngày X | tạo đơn nửa ngày thứ 2, rồi thứ 3 | 201, rồi 409 | reviewer 2026-12-22 | KB › [NP-C-13] | DAT |
| NP-C-14 | nhanvien | đã check-in ngày X | tạo đơn cả ngày X | 409 | reviewer 2026-12-22 | KB › [NP-C-14] (X = 2024-10-16, bản ghi chèn SQL) | DAT |
| NP-C-15 | hr | đơn nửa ngày DA_DUYET, nhân viên đi muộn ngày đó | huyDaDuyet | 200; `banghichamcong.diMuon` tính lại | `nghiPhepService.js:767-776` | KB › [NP-C-15] | DAT |
| NP-C-16 | hr | loại OM_DAU đã có đơn | PATCH /loaiNghiPhep/:id đổi `truVaoQuyPhepNam` | 409 | reviewer 2026-12-22 | KB › [NP-C-16] | DAT |
| NP-C-17 | hr | | 2 request POST /quyPhep/capNam đồng thời | mỗi nhân viên đúng 1 dòng quỹ | reviewer 2026-12-22 | KB › [NP-C-17] | DAT |
| NP-C-18 | nhanvien | | tạo đơn OM_DAU vượt mức năm (đã duyệt + chờ duyệt + mới > 30) | 409, thông báo số ngày còn lại | reviewer 2026-12-22 | KB › [NP-C-18] | DAT |
| NP-C-19 | nhanvien | | ngày bắt đầu > hôm nay + 365, hoặc trước `ngayVaoLam` | 400 / 400 | reviewer 2026-12-22 | KB › [NP-C-19] | DAT |
| NP-C-20 | nhanvien | loại đã NGUNG_AP_DUNG | tạo đơn | 409 | reviewer 2026-12-22 | KB › [NP-C-20] | DAT |
| NP-C-21 | quanly | NV DA_NGHI_VIEC còn đơn CHO_DUYET | duyệt / từ chối | 409 "chỉ có thể từ chối" / 200 | reviewer 2026-12-22 | KB › [NP-C-21] | DAT |
| NP-C-22 | nhanvien qua AI | | `loaiNghiPhepId` = 9999999999 hoặc `nuaNgay` = "true" qua `troLyAiService` | 400, không 500 | đã sửa `nghiPhepService.kiemTraDuLieuDon` | KB › [NP-C-22] (gọi trực tiếp `nghiPhepService.taoDon(..., 'AI_CHAT')`) | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| NP-D-01 | nhanvien → quanly | xem quỹ → tạo đơn 2 ngày → quanly thấy ở việc cần chú ý → duyệt → quỹ tăng → lịch nghỉ hiện → bảng công tháng có ngày phép → phiếu lương không trừ công | `hanhTrinh/nhanVien.test.js › [NP-D-01]` | DAT |
| NP-D-02 | quanly → giamdoc | trưởng phòng gửi đơn → giamdoc thấy ở việc cần chú ý → duyệt | `hanhTrinh/quanLy.test.js › [NP-D-02]` | DAT |
| NP-D-03 | nhanvien qua AI → quanly | chat "xin nghỉ phép thứ 2 tuần sau" → bản nháp → xác nhận → đơn CHO_DUYET (qua `nghiPhepService`) → quanly duyệt | `hanhTrinh/nhanVien.test.js › [NP-D-03]` | DAT |
| NP-D-04 | hr → nhanvien | cấp quỹ năm mới → nhân viên thấy số mới; hủy đơn đã duyệt → quỹ hoàn → bảng công cập nhật | `hanhTrinh/HR.test.js › [NP-D-04]` | DAT |

## E. Đối chiếu nghiệp vụ thực tế
| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code (file:dòng) | Kết luận | Test | Trạng thái |
|---|---|---|---|---|---|
| NP-E-01 | BLLĐ 2019 Điều 113: 12 ngày phép năm khi đủ 12 tháng; chưa đủ 12 tháng thì theo tỷ lệ số tháng làm việc | `utils/tinhNgayNghi.js:50-67` tỷ lệ theo tháng, làm tròn hàng đơn vị | KHOP | KB › [NP-E-01] | DAT |
| NP-E-02 | Điều 114: cứ đủ 5 năm làm việc cho một người sử dụng lao động thì thêm 1 ngày phép năm | `tinhNgayNghi.js:55-58` floor(năm/5) tính đến 01/01 | KHOP | KB › [NP-E-02] | DAT |
| NP-E-03 | Điều 115: nghỉ việc riêng có lương: kết hôn 3 ngày; con đẻ/con nuôi kết hôn 1 ngày; cha mẹ (cả bên vợ/chồng), vợ/chồng, con chết 3 ngày | `seed.sql:144-145`, `thamSoNghiepVu.js:23` | KHOP kết hôn/tang; GIAN_LUOC thiếu loại "con kết hôn 1 ngày" (HR tự tạo được) | | CHUA_TEST |
| NP-E-04 | Người thử việc: thời gian thử việc được tính để hưởng phép năm nếu tiếp tục làm việc (NĐ 145/2020 Điều 65, CẦN XÁC MINH) | `tinhNgayNghi.js:50-67` tính từ `ngayVaoLam`, không phân biệt THU_VIEC | KHOP nếu `ngayVaoLam` là ngày bắt đầu thử việc | | CHUA_TEST |
| NP-E-05 | Nghỉ ốm đau do BHXH chi trả, không trừ quỹ phép năm; 30/40/60 ngày theo số năm đóng BHXH (<15/15-30/≥30), nặng nhọc 40/50/70 (Luật BHXH 2024, CẦN XÁC MINH số điều) | `gioiHanNghiPhep.js:31-38`, `thamSoNghiepVu.js:18-28` theo thâm niên `ngayVaoLam` | GIAN_LUOC (schema không có số năm đóng BHXH; chưa có ốm dài ngày, nặng nhọc) | `nghiPhepGioiHanNam.test.js` | CHUA_TEST |
| NP-E-06 | Điều 112: ngày lễ, Tết và ngày nghỉ bù không tính vào số ngày của đơn nghỉ phép | `tinhNgayNghi.js:12-24`, `ngayLe.js` | KHOP | KB › [NP-E-06] | DAT |
| NP-E-07 | Điều 113 khoản 1: nghề nặng nhọc, độc hại được 14 hoặc 16 ngày | chỉ 12 ngày mặc định, HR sửa tay quỹ từng người (`tinhNgayNghi.js:44-45`) | GIAN_LUOC | | CHUA_TEST |
| NP-E-08 | NĐ 145/2020 Điều 66: số ngày phép theo tỷ lệ lấy tròn hàng đơn vị, phần thập phân ≥ 0,5 làm tròn lên | `tinhNgayNghi.js:66` `Math.round` hàng đơn vị (sửa 2026-12-22 theo quyết định người dùng) | KHOP | KB › [NP-E-08] (mô tả hành vi hiện tại: cơ bản 14 × 3/12 → 3,5, không làm tròn lên 4; với cơ bản 12 kết quả luôn nguyên nên lệch chưa lộ ra) | DAT |

Ghi chú E: `DAT` ở cột Trạng thái nghĩa là đã có test khóa hành vi hiện tại; kết luận `LECH`/`GIAN_LUOC` giữ nguyên, chờ người dùng quyết định.

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| (đã chuyển) | NP-B-12..16, NP-C-13..22, NP-E-07..08 đã đưa vào bảng chính | reviewer | 2026-12-22 |
| NP-G-01 | Gợi ý UX: HR chỉ hủy được đơn đã duyệt qua Lịch nghỉ, chưa tìm theo mã đơn; tạo đơn chưa ghi nhật ký; loại theo sự kiện không giới hạn số đơn/năm | reviewer | 2026-12-22 |
| NP-C-23 | quanly bấm "Từ chối" hai lần đồng thời cùng một đơn → đúng một 200, một 409, chỉ một nhật ký TU_CHOI (tương tự NP-C-03 cho tuChoi) | qa-tester | 2026-12-22 |
| NP-C-24 | nhanvien gửi hai đơn trùng ngày đồng thời (bấm "Gửi" hai lần) → đúng một 201, một 409, không trùng mã DNP | qa-tester | 2026-12-22 |
| NP-C-25 | quanly bị gỡ vai trò quanLy giữa phiên (token cũ còn hạn) rồi duyệt đơn → 403 `SAI_VAI_TRO` (vai trò đọc lại từ CSDL mỗi request) | qa-tester | 2026-12-22 |
| NP-C-26 | Không thể tạo đơn qua API cho ngày đã có trong năm cô lập 2031 (giới hạn 365 ngày tới); test tạo đơn phải dùng năm quá khứ không có dữ liệu seed (2024). Ghi lại để các module sau không dùng 2031 cho luồng tạo đơn | qa-tester | 2026-12-22 |

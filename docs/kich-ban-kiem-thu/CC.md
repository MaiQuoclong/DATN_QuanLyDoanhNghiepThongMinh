# CC: Cơ cấu tổ chức

Route: `/phongBan`, `/chucDanh`, `/chucDanhPhongBan`, `/phongBan/:id/boNhiem|mienNhiem`. Ánh xạ ma trận 666 cũ: M3 (KB-136..195).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`; dòng E dùng `KET_LUAN`.
Kịch bản do reviewer soạn 2026-12-22, kỳ vọng theo `docs/phan-quyen.md` §2 và nghiệp vụ hợp lý, không theo code. Tài khoản seed như [TK.md](TK.md); "phòng con" là PKT-PT (con của PKT do quanly làm trưởng) hoặc phòng do test tự tạo.
Test: `backend/tests/kichBan/CC.test.js` (viết tắt `CC.test.js`), lượt qa-tester 2026-12-22.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (dòng `CC-A-01..15`), test `backend/tests/maTranQuyen.test.js`.

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân | Tiền điều kiện | Thao tác | Kỳ vọng | Căn cứ (code) | Test | Trạng thái |
|---|---|---|---|---|---|---|---|
| CC-B-01 | admin, nhanvien | | GET /phongBan, /phongBan/:id | 200: cây, tên trưởng, quân số; `viTri` không có `dinhBien/conTrong/soDangGiu/ghiChu` | `coCauToChucService.js:13-24,62` | `CC.test.js › [CC-B-01]` | DAT |
| CC-B-02 | quanly | phòng X ngoài phạm vi | GET /phongBan/X | 200 nhưng ẩn định biên, ghi chú | `coCauToChucService.js:62-66` | `CC.test.js › [CC-B-02]` | DAT |
| CC-B-03 | quanly | phòng con của phòng mình | GET /phongBan/:id | thấy định biên (phạm vi gồm phòng con đệ quy) | `phongBanRepository.js:6-17` | `CC.test.js › [CC-B-03]` | DAT |
| CC-B-04 | quanly, nhanvien, admin | | GET /chucDanhPhongBan | 403 | CC-A-04 | `maTranQuyen.test.js › [CC-A-04]`; `CC.test.js › [CC-B-04]` | DAT |
| CC-B-05 | hr, giamdoc | | GET /chucDanhPhongBan?phongBanId= | 200 có `dinhBien, soDangGiu, conTrong` | `phongBanRepository.js:119-136` | `CC.test.js › [CC-B-05]` | DAT |
| CC-B-06 | hr | | POST /phongBan/:id/boNhiem (kể cả bổ nhiệm chính mình) | 403 `SAI_VAI_TRO` | phan-quyen §2 | `CC.test.js › [CC-B-06]` | DAT |
| CC-B-07 | giamdoc | nhanVienId = chính mình | POST boNhiem | 403 "Không được tự bổ nhiệm chính mình"; DB không đổi | `coCauToChucService.js` boNhiem | `CC.test.js › [CC-B-07]` | DAT |
| CC-B-08 | giamdoc | giamdoc là trưởng phòng P | POST /phongBan/P/mienNhiem | 403 tự miễn nhiệm | `coCauToChucService.js` mienNhiem | `CC.test.js › [CC-B-08]` | DAT |
| CC-B-09 | quanly | | POST/PATCH phongBan, chucDanh, chucDanhPhongBan; boNhiem | 403 | CC-A-05..15 | `maTranQuyen.test.js › [CC-A-05..15]`; `CC.test.js › [CC-B-09]` | DAT |
| CC-B-10 | giamdoc | | PATCH /phongBan/:id | 403 (sửa cơ cấu chỉ HR) | phan-quyen §2 | `CC.test.js › [CC-B-10]` | DAT |
| CC-B-11 | giamdoc | | bổ nhiệm, miễn nhiệm, ngừng phòng có trưởng | nhật ký `BO_NHIEM_TRUONG_BO_PHAN` / `MIEN_NHIEM_TRUONG_BO_PHAN` kèm IP, mã phòng, mã NV | CLAUDE.md nhật ký; sửa 2026-12-22 (`coCauToChucService.js` moTaNhanVien) | `CC.test.js › [CC-B-11]` | DAT |
| CC-B-12 | hr | | thêm/sửa/ngừng phòng, chức danh, vị trí | nhật ký `THEM_/SUA_/NGUNG_/KICH_HOAT_...`, `*_VI_TRI` | | `CC.test.js › [CC-B-12]` | DAT |
| CC-B-13 | mọi vai trò | | GET /phongBan/:id | không có `matKhauMaHoa`, cột ngân hàng của trưởng | `phongBanRepository.js:84-87` | `CC.test.js › [CC-B-13]` | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân | Tiền điều kiện | Thao tác | Kỳ vọng | Căn cứ (code) | Test | Trạng thái |
|---|---|---|---|---|---|---|---|
| CC-C-01 | hr | | PATCH /phongBan/A `phongBanChaId=A` | 409; DB không đổi | | `CC.test.js › [CC-C-01]` | DAT |
| CC-C-02 | hr | A→B→C | PATCH /phongBan/A `phongBanChaId=C` | 409 (vòng gián tiếp) | `phongBanRepository.js:186-197` | `CC.test.js › [CC-C-02]` | DAT |
| CC-C-03 | hr | A, B cùng gốc | 2 request song song A.cha=B và B.cha=A | đúng một 200, một 409; không có vòng | khóa bảng phongban | `CC.test.js › [CC-C-03]` | DAT |
| CC-C-04 | hr | | PATCH `phongBanChaId=null` | 200, thành phòng gốc; nhật ký `phongBanChaId: X -> trống` | | `CC.test.js › [CC-C-04]` | DAT |
| CC-C-05 | hr | | PATCH `phongBanChaId` = `"null"` / `0` / `-1` / `"abc"` | 400 | `kiemTraDuLieu.js` | `CC.test.js › [CC-C-05]` (thêm 1.5) | DAT |
| CC-C-06 | hr | | PATCH /phongBan/999999; POST /phongBan/abc/doiTrangThai | 404 / 400 | | `CC.test.js › [CC-C-06]` | DAT |
| CC-C-07 | hr | P đang `NGUNG_HOAT_DONG` | thêm phòng con của P; đổi cha thành P | 409 "Phòng ban cha đã ngừng hoạt động" | | `CC.test.js › [CC-C-07]` | DAT |
| CC-C-08 | hr | phòng còn NV (kể cả THU_VIEC, TAM_NGHI) | ngừng | 409 "còn N nhân viên" | | `CC.test.js › [CC-C-08]` | DAT |
| CC-C-09 | hr | phòng còn phòng con hoạt động | ngừng | 409 | | `CC.test.js › [CC-C-09]` | DAT |
| CC-C-10 | hr | phòng rỗng, có trưởng được tự gán quanLy, có vị trí | ngừng | 200: `truongBoPhanId=NULL`, vị trí `NGUNG_AP_DUNG`, gỡ quanLy tự gán nếu hết phòng, nhật ký MIEN_NHIEM + NGUNG_PHONG_BAN | | `CC.test.js › [CC-C-10]` | DAT |
| CC-C-11 | hr | phòng đã ngừng, cha hoạt động | kích hoạt | 200; vị trí vẫn ngừng (đã ghi rõ ở hộp xác nhận ngừng, sửa 2026-12-22) | `TrangPhongBan.jsx` | `CC.test.js › [CC-C-11]` | DAT |
| CC-C-12 | hr | | thêm phòng trùng `maPhongBan` (kể cả khác hoa/thường `pns`) | 409 "Mã phòng ban PNS đã tồn tại" (sửa 2026-12-22) | `coCauToChucService.js` themPhongBan | `CC.test.js › [CC-C-12]` | DAT |
| CC-C-13 | hr | | thêm chức danh trùng mã | 409 nêu mã trùng (sửa 2026-12-22) | themChucDanh | `CC.test.js › [CC-C-13]` | DAT |
| CC-C-14 | hr | vị trí (P, CD) đã có, đang NGUNG_AP_DUNG | POST /chucDanhPhongBan cùng cặp | 409 gợi ý kích hoạt lại vị trí cũ (sửa 2026-12-22) | themViTri | `CC.test.js › [CC-C-14]` | DAT |
| CC-C-15 | hr | vị trí có 3 người giữ | PATCH dinhBien=2 | 409 "không được nhỏ hơn số người đang giữ (3)" | | `CC.test.js › [CC-C-15]` | DAT |
| CC-C-16 | hr | vị trí đủ định biên | thêm/điều chuyển NV vào | 409 "đã đủ định biên" | `nhanVienService.js:121-124` | `CC.test.js › [CC-C-16]` | DAT |
| CC-C-17 | hr | | dinhBien 0, 1001, 1.5, "abc" | 400 | | `CC.test.js › [CC-C-17]` | DAT |
| CC-C-18 | hr | vị trí còn người giữ | ngừng vị trí | 409 | | `CC.test.js › [CC-C-18]` | DAT |
| CC-C-19 | hr | chức danh còn vị trí áp dụng | ngừng chức danh | 409 | | `CC.test.js › [CC-C-19]` | DAT |
| CC-C-20 | hr | | PATCH /chucDanh `trangThai` = `""` / `null` / `"ABC"` | 400 | | `CC.test.js › [CC-C-20]` | DAT |
| CC-C-21 | giamdoc | NV phòng khác, không gửi kiemNhiem | boNhiem | 409 "cần điều chuyển... hoặc kiêm nhiệm" | | `CC.test.js › [CC-C-21]` | DAT |
| CC-C-22 | giamdoc | như C-21, gửi `kiemNhiem: "false"` | boNhiem | 409 (chuỗi "false" không bật kiêm nhiệm; sửa 2026-12-22) | `coCauToChucController.js` | `CC.test.js › [CC-C-22]` (thêm "0", false, "yes") | DAT |
| CC-C-23 | giamdoc | NV `DA_NGHI_VIEC` (nhanvien5) / `TAM_NGHI` | boNhiem | 409 "Chỉ bổ nhiệm nhân viên đang làm việc" | | `CC.test.js › [CC-C-23]` | DAT |
| CC-C-24 | giamdoc | NV có tài khoản KHOA / chưa có tài khoản | boNhiem | 409 | | `CC.test.js › [CC-C-24]` | DAT |
| CC-C-25 | giamdoc | NV là trưởng phòng khác, `kiemNhiem: true` | boNhiem | 200, trưởng cả hai phòng; nhật ký "[kiêm nhiệm từ ...]" | | `CC.test.js › [CC-C-25]` | DAT |
| CC-C-26 | giamdoc | NV đã là trưởng phòng này | boNhiem | 400 | | `CC.test.js › [CC-C-26]` | DAT |
| CC-C-27 | giamdoc | phòng NGUNG_HOAT_DONG | boNhiem | 409 | | `CC.test.js › [CC-C-27]` | DAT |
| CC-C-28 | giamdoc | phòng chưa có trưởng | mienNhiem | 400 | | `CC.test.js › [CC-C-28]` | DAT |
| CC-C-29 | giamdoc | NV thường (không có quanLy) | boNhiem | 200; tự gán `quanLy` + nhật ký `TU_DONG_GAN_QUAN_LY`; request kế tiếp của NV đó có phạm vi phòng (không cần đăng nhập lại) | `xacThucJwt.js:16` | `CC.test.js › [CC-C-29]` | DAT |
| CC-C-30 | giamdoc | trưởng được tự gán quanLy, chỉ trưởng 1 phòng | mienNhiem | gỡ `quanLy`, nhật ký `TU_DONG_GO_QUAN_LY`; ngay sau đó GET /nhanVien 403 | | `CC.test.js › [CC-C-30]` | DAT |
| CC-C-31 | giamdoc | quanly có vai trò từ seed | mienNhiem | giữ vai trò quanLy, phạm vi rỗng (danh sách trống) | thiết kế | `CC.test.js › [CC-C-31]` | DAT |
| CC-C-32 | giamdoc | đơn nghỉ CHO_DUYET của NV phòng P chờ trưởng T | mienNhiem T, rồi T duyệt | T bị 403; người duyệt chuyển lên trưởng phòng cha / giamDoc | `nghiPhepService.js:77-110` | `CC.test.js › [CC-C-32]` (T nhận 403 hoặc 404 ngoài phạm vi; quanly trưởng phòng cha duyệt được) | DAT |
| CC-C-33 | giamdoc | như C-32 | bổ nhiệm T2 làm trưởng P | T2 duyệt được ngay; T cũ thì không | | `CC.test.js › [CC-C-33]` | DAT |
| CC-C-34 | hr | NV là trưởng phòng | điều chuyển / cho nghỉ việc | 409 yêu cầu miễn nhiệm trước | `nhanVienService.js:167-171` | `CC.test.js › [CC-C-34]` (thêm TAM_NGHI) | DAT |
| CC-C-35 | giamdoc + hr | | đồng thời bổ nhiệm NV X và HR cho X nghỉ việc | chỉ một bên thành công; không có trưởng `DA_NGHI_VIEC` | khóa phongban → nhanvien | `CC.test.js › [CC-C-35]` | DAT |
| CC-C-36 | giamdoc × 2 | | 2 giamDoc bổ nhiệm 2 người khác nhau vào cùng phòng song song | một 200, bên kia chờ khóa rồi thay (nhật ký "thay") hoặc 409; DB nhất quán | | `CC.test.js › [CC-C-36]` (kiểm cả vai trò quanLy chỉ còn ở người thắng) | DAT |
| CC-C-37 | hr | đổi cha của phòng P sang nhánh khác | PATCH | phạm vi trưởng phòng cha cũ mất P, trưởng phòng cha mới có P ngay | `phongBanRepository.js:6-17` | `CC.test.js › [CC-C-37]` | DAT |
| CC-C-38 | hr | | POST /phongBan `tenPhongBan` toàn khoảng trắng; mã có dấu/khoảng trắng | 400 | | `CC.test.js › [CC-C-38]` | DAT |
| CC-C-41 | giamdoc | NV `THU_VIEC` / `CHINH_THUC` | boNhiem | 200 kèm `canhBao` và nhật ký "(đang thử việc)" / 200, `canhBao` null | CC-E-05, quyết định 8 | `CC.test.js › [CC-C-41]` | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| CC-D-01 | hr → giamdoc → nhanvien làm trưởng | HR tạo phòng con + chức danh + vị trí → điều chuyển NV vào → giamDoc bổ nhiệm → NV (không đăng nhập lại) thấy phòng mình ở Nhân viên, duyệt đơn nghỉ của cấp dưới | `hanhTrinh/giamDoc.test.js › [CC-D-01]` | DAT |
| CC-D-02 | giamdoc → hr | giamDoc miễn nhiệm trưởng → HR điều chuyển hết NV → ngừng phòng → kích hoạt lại → kích hoạt từng vị trí → thêm NV lại được | `hanhTrinh/HR.test.js › [CC-D-02]` | DAT |
| CC-D-03 | quanly, nhanvien, admin | mở `/nhanSu/phongBan`: không có nút sửa/bổ nhiệm; quanly chỉ có "Xem nhân viên" ở phòng trong phạm vi; gọi tay API sửa → 403 | `hanhTrinh/giamDoc.test.js › [CC-D-03]` (phần nút UI chờ Playwright) | DAT |

## E. Đối chiếu nghiệp vụ thực tế
| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code | Kết luận | Test | Trạng thái |
|---|---|---|---|---|---|
| CC-E-01 | Bổ nhiệm, miễn nhiệm chức danh quản lý thuộc Giám đốc/Tổng giám đốc trừ chức danh thuộc HĐQT/HĐTV (Luật Doanh nghiệp 2020 Điều 162, Điều 63; CẦN XÁC MINH khoản/điểm) | chỉ giamDoc | KHOP | | KET_LUAN |
| CC-E-02 | Bổ nhiệm có quyết định bằng văn bản (số, ngày hiệu lực) theo điều lệ/quy chế nội bộ | chỉ có `nhatkyhethong`; hồ sơ quyết định lưu ngoài hệ thống (phan-quyen §2) | GIAN_LUOC (schema không có cột) | | KET_LUAN |
| CC-E-03 | Điều chuyển tạm thời làm công việc khác tối đa 60 ngày làm việc cộng dồn/năm, báo trước 3 ngày làm việc (BLLĐ 2019 Điều 29); thay đổi lâu dài cần sửa đổi hợp đồng (Điều 33). CẦN XÁC MINH | bổ nhiệm/điều chuyển không ràng buộc phụ lục hợp đồng | GIAN_LUOC | | KET_LUAN |
| CC-E-04 | Không có quy định luật về định biên, cây phòng ban, kiêm nhiệm trưởng bộ phận; theo điều lệ nội bộ | định biên 1-1000, không giảm dưới số người giữ, kiêm nhiệm khi bật cờ | KHOP (nội bộ) | | KET_LUAN |
| CC-E-05 | Người đang thử việc thường không giữ chức danh quản lý (thông lệ, không có điều luật; CẦN XÁC MINH quy chế công ty) | cho bổ nhiệm `THU_VIEC` | KHOP (cho phép, có cảnh báo và ghi nhật ký; người dùng quyết định 2026-12-22, xem CC-C-41) | | KET_LUAN |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| (đã chuyển) | CC-C-14, CC-C-22, CC-C-32/33 đã đưa vào bảng chính | reviewer | 2026-12-22 |
| CC-G-01 | Gợi ý: frontend không làm mới vai trò khi quanLy được tự gán/gỡ giữa phiên (menu còn tab, bấm 403); nên gọi lại `/xacThuc/toi` khi nhận 403 `SAI_VAI_TRO` | reviewer | 2026-12-22 |
| CC-G-02 | Gợi ý: không chặn trùng `tenPhongBan` trong cùng phòng cha; lỗi 409 khi ngừng phòng nên kèm nút "Xem nhân viên" | reviewer | 2026-12-22 |
| CC-C-39 | (Đề xuất, CHUA_TEST) Trưởng T bị miễn nhiệm nhận 404 thay vì 403 khi duyệt đơn cũ trong phòng không còn thuộc phạm vi: frontend còn mở trang chi tiết đơn (bấm duyệt sau khi đổi vai trò giữa phiên) nên hiển thị "Đơn không còn thuộc phạm vi duyệt của bạn" thay vì "Không tìm thấy" | qa-tester | 2026-12-22 |
| CC-C-40 | (Đề xuất, CHUA_TEST) giamDoc bấm "Bổ nhiệm" hai lần liên tiếp cùng NV: lần 2 phải 400 "đã là trưởng bộ phận này", chỉ một dòng nhật ký `BO_NHIEM_TRUONG_BO_PHAN` và một `TU_DONG_GAN_QUAN_LY` | qa-tester | 2026-12-22 |

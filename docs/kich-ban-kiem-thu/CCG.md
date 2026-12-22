# CCG: Chấm công, chốt công, điều chỉnh công, OT

Route: `/chamCong, /dieuChinhCong`. Ánh xạ ma trận 666 cũ: M5 (KB-261..325).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `CCG-A-xx`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

Viết tắt ở cột Căn cứ: `SV` = chamCongService, `RP` = chamCongRepository. Lỗi đã sửa ở lượt 2026-12-22:

| Lỗi | Mức | Nội dung |
|---|---|---|
| L1 | Nghiêm trọng | Nhiều người check-in / được duyệt công cùng lúc: khóa khoảng trống gây deadlock, thử lại 3 lần vẫn lỗi 409 (tái hiện 4/20 lượt check-in) |
| L2 | Trung bình | `khongHopLe: "false"` được hiểu là đúng nên ngày công bị ghi thành 0 giờ |
| L3 | Trung bình | Chốt ca qua đêm hướng dẫn gửi điều chỉnh công cho hôm nay: OT tính ra 0 và chiếm mất bản ghi của ca hôm nay |
| L4 | Trung bình | Duyệt đơn nghỉ nửa ngày sau khi đã chấm công không gỡ cờ đi muộn / về sớm |
| L5 | Nhẹ | `?thang=0000-01` trả 500 |
| L6 | Nhẹ | Lý do bắt buộc trên web nhưng backend không kiểm: xử lý thiếu check-out, mở chốt công; từ chối OT không cần lý do |
| L7 | Bổ sung | Không cảnh báo khi OT vượt trần Điều 107 |
| L8 | Trung bình | OT chờ duyệt chặn chốt công nhưng không báo cho người duyệt; seed không có OT chờ duyệt để demo |
| L9 | Trung bình | Web: đổi tháng nhanh ở Bảng công, số liệu và cờ "đã chốt" của tháng cũ ghi đè tháng mới (chỉ kiểm bằng đọc mã) |
| L10 | Trung bình | Mở chốt công đúng lúc HR khác lập bảng lương: có thể vừa mở chốt vừa có bảng nháp (reviewer) |
| L11 | Trung bình | Web mở form duyệt OT / xử lý thiếu check-out cho dòng chắc chắn bị 403 (của mình, ngoài phạm vi); nay backend trả cờ từng dòng (reviewer) |
| L12 | Trung bình | Nhân viên không biết OT bị từ chối và lý do (reviewer) |
| L13 | Trung bình | Chuông không giảm ngay sau khi duyệt OT / điều chỉnh công tại chỗ (reviewer; chỉ kiểm bằng đọc mã) |
| L14 | Trung bình | Seed: đơn nghỉ chờ duyệt tháng trước của NV0005 trùng ngày đã chấm công nên không duyệt được, demo chốt công và lập lương tháng trước bị kẹt; kịch bản demo thiếu bước duyệt OT |

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân | Tiền điều kiện + thao tác | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| CCG-B-01 | nhanvien tạm | nhanvien gọi cuaToi kèm nhanVienId người khác | chỉ nhận dữ liệu của mình | `SV.layCuaToi` | `kichBan/CCG.test.js › [CCG-B-01]` | DAT |
| CCG-B-02 | nhanvien, admin | nhanvien và admin xem bangCong/:id | của mình 200, của người khác 404 giống id không tồn tại | `SV.layCongNhanVien`; KB-324 | `kichBan/CCG.test.js › [CCG-B-02]` | DAT |
| CCG-B-03 | quanly | quanly chỉ thấy bảng công phòng mình và phòng con; lọc phòng khác trả rỗng | như mô tả | phan-quyen quy tắc 4; KB-323 | `kichBan/CCG.test.js › [CCG-B-03]` | DAT |
| CCG-B-04 | quanly2 | quanly2 duyệt / từ chối yêu cầu của phòng khác | 403 không có maLoi, yêu cầu giữ nguyên | KB-310 | `kichBan/CCG.test.js › [CCG-B-04]` | DAT |
| CCG-B-05 | quanly2, quanly | duyệt OT | quanly2 ngoài phạm vi 403; quanly duyệt nhân viên phòng con 200, ghi nhật ký | phan-quyen mục 5 | `kichBan/CCG.test.js › [CCG-B-05]` | DAT |
| CCG-B-06 | hr, quanly, giamdoc | không tự xử lý của chính mình | thiếu check-out (hr), OT (quanly), điều chỉnh (hr, quanly, giamdoc) | phan-quyen quy tắc 1; KB-309 | `kichBan/CCG.test.js › [CCG-B-06]` | DAT |
| CCG-B-07 | giamdoc | giamdoc tự duyệt OT | còn giám đốc khác 403; là giám đốc duy nhất 200 và nhật ký ghi rõ | `SV.duyetOt` | `kichBan/CCG.test.js › [CCG-B-07]` | DAT |
| CCG-B-08 | nhanvien, hr, quanly | hủy yêu cầu của người khác | 404, yêu cầu giữ nguyên (kể cả HR) | `SV.huyYeuCau` | `kichBan/CCG.test.js › [CCG-B-08]` | DAT |
| CCG-B-09 | quanly | danh sách yêu cầu | quanly chỉ thấy phạm vi mình, chiDuocDuyet bỏ yêu cầu của chính mình | `SV.layDanhSachYeuCau` | `kichBan/CCG.test.js › [CCG-B-09]` | DAT |
| CCG-B-10 | tài khoản tạm HR, `nhanVienId = null` | tài khoản không có hồ sơ nhân viên | thao tác cá nhân và xử lý công 403 | KB-293 | `kichBan/CCG.test.js › [CCG-B-10]` | DAT |
| CCG-B-11 | quanly, quanly2 | nhân viên bị điều chuyển sau khi gửi yêu cầu | trưởng phòng cũ 403, trưởng phòng mới 200 | `SV.khoaYeuCauChoDuyet` | `kichBan/CCG.test.js › [CCG-B-11]` | DAT |
| CCG-B-12 | tài khoản tạm HR + quanLy | kiêm HR + quanLy không phụ trách phòng nào | xem toàn công ty nhưng không duyệt được OT | `SV.duyetOt` | `kichBan/CCG.test.js › [CCG-B-12]` | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân | Tiền điều kiện + thao tác | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| CCG-C-01 | nhân viên tạm | 5 lượt check-in đồng thời | đúng một 201, một bản ghi | KB-288 | `kichBan/CCG.test.js › [CCG-C-01]` | DAT |
| CCG-C-02 | nhân viên tạm | check-out khi chưa check-in 409; check-out 2 lần 409, giờ ra không đổi | như mô tả | KB-289, 290 | `kichBan/CCG.test.js › [CCG-C-02]` | DAT |
| CCG-C-03 | nhân viên tạm | ca qua đêm | check-out 00:30 chốt ngày hôm qua 23:59, OT chờ duyệt, vẫn check-in được ca hôm nay | **L3**; `SV.checkOut` | `kichBan/CCG.test.js › [CCG-C-03]` | DAT |
| CCG-C-04 | nhân viên tạm | sau 06:00 không chốt được ca hôm qua nữa | 409, bản ghi hôm qua vẫn mở | `SV` | `kichBan/CCG.test.js › [CCG-C-04]` | DAT |
| CCG-C-05 | nhân viên tạm | check-in ngày có đơn nghỉ cả ngày 409; hai đơn nửa ngày 409; một đơn nửa ngày 201 không tính đi muộn | như mô tả | `SV` | `kichBan/CCG.test.js › [CCG-C-05]` | DAT |
| CCG-C-06 | nhân viên tạm | check-in khi TAM_NGHI hoặc trước ngày vào làm | 409, không có bản ghi | KB-291 | `kichBan/CCG.test.js › [CCG-C-06]` | DAT |
| CCG-C-07 | hr | HR xử lý thiếu check-out với khongHopLe sai kiểu ("false", 1, null) | 400, không bị ghi thành 0 giờ công | **L2** | `kichBan/CCG.test.js › [CCG-C-07]` | DAT |
| CCG-C-08 | hr | HR xử lý thiếu check-out | thiếu lý do / giờ ra 400, giờ ra không sau giờ vào 400, đã có giờ ra 409, hôm nay 409 | **L6** | `kichBan/CCG.test.js › [CCG-C-08]` | DAT |
| CCG-C-09 | hr | HR chốt giờ ra có làm thêm | OT vẫn phải chờ quản lý duyệt | `SV` | `kichBan/CCG.test.js › [CCG-C-09]` | DAT |
| CCG-C-10 | quanly | duyệt OT | thiếu / sai kiểu chapNhan 400; từ chối không lý do 400; từ chối có lý do đưa OT về 0 | **L6** | `kichBan/CCG.test.js › [CCG-C-10]` | DAT |
| CCG-C-11 | quanly, giamdoc | duyệt và từ chối cùng một OT đồng thời | đúng một 200, một 409, một nhật ký | `SV` | `kichBan/CCG.test.js › [CCG-C-11]` | DAT |
| CCG-C-12 | quanly | duyệt OT vượt trần ngày / tháng / năm | vẫn 200, có canhBao và nhật ký; trong trần thì không cảnh báo | **L7**; Điều 107 | `kichBan/CCG.test.js › [CCG-C-12]` | DAT |
| CCG-C-13 | quanly | OT cuối tuần dùng trần 12 giờ/ngày; từ chối OT không cảnh báo | như mô tả | **L7** | `kichBan/CCG.test.js › [CCG-C-13]` | DAT |
| CCG-C-14 | quanly, hr | lỗi ghi nhật ký khi duyệt OT / xử lý thiếu check-out | 500 và rollback | rules/database.md | `kichBan/CCG.test.js › [CCG-C-14]` | DAT |
| CCG-C-15 | quanly | duyệt đơn nửa ngày sau khi đã chấm công | gỡ cờ đi muộn; hủy đơn thì tính lại đi muộn | **L4**; `nghiPhepService.duyetDon` | `kichBan/CCG.test.js › [CCG-C-15]` | DAT |
| CCG-C-16 | quanly, hr | hai người duyệt cùng yêu cầu đồng thời | đúng một 200, một 409, một bản ghi công | `SV` | `kichBan/CCG.test.js › [CCG-C-16]` | DAT |
| CCG-C-17 | hr | 12 yêu cầu của 12 người được duyệt cùng lúc | tất cả 200, backend không treo | **L1**; NS-C-47 | `kichBan/CCG.test.js › [CCG-C-17]` | DAT |
| CCG-C-18 | quanly | duyệt yêu cầu khi dữ liệu đã đổi | giờ ra không còn sau giờ vào 409; ngày đã có đơn nghỉ cả ngày 409 | `SV` | `kichBan/CCG.test.js › [CCG-C-18]` | DAT |
| CCG-C-19 | quanly, nhân viên tạm | yêu cầu đã xử lý | duyệt / từ chối / hủy lại đều 409; từ chối thiếu lý do 400 | `SV` | `kichBan/CCG.test.js › [CCG-C-19]` | DAT |
| CCG-C-20 | nhân viên tạm | gửi yêu cầu dữ liệu sai | không giờ nào, tương lai, trước ngày vào làm, thiếu giờ ra ngày cũ, ra trước vào, trùng giờ | KB-299..305 | `kichBan/CCG.test.js › [CCG-C-20]` | DAT |
| CCG-C-21 | hr, quanly | duyệt điều chỉnh làm phát sinh OT | ngày đó chuyển CHO_DUYET_OT, chưa tính là OT đã duyệt | `SV` | `kichBan/CCG.test.js › [CCG-C-21]` | DAT |
| CCG-C-22 | hr | chốt công bị chặn khi tháng còn yêu cầu, đơn nghỉ, thiếu check-out, OT chờ duyệt; sạch thì 200 | như mô tả | KB-318..321 | `kichBan/CCG.test.js › [CCG-C-22]` | DAT |
| CCG-C-23 | cả nhóm xử lý | tháng đã chốt | gửi, duyệt, từ chối, hủy, duyệt OT, xử lý thiếu check-out đều 409, dữ liệu không đổi | KB-306, 314 | `kichBan/CCG.test.js › [CCG-C-23]` | DAT |
| CCG-C-24 | hr, nhân viên tạm | chốt công đồng thời với gửi yêu cầu | không bao giờ vừa chốt vừa còn yêu cầu chờ duyệt | `SV.chotCong` | `kichBan/CCG.test.js › [CCG-C-24]` | DAT |
| CCG-C-25 | hr | mở chốt | chưa chốt 409; thiếu lý do 400 và vẫn đang chốt; có lý do 200, nhật ký ghi lý do | **L6** | `kichBan/CCG.test.js › [CCG-C-25]` | DAT |
| CCG-C-26 | hr | mở chốt khi tháng đã có bảng lương (nháp, chờ duyệt, đã duyệt) | 409 | `SV` | `kichBan/CCG.test.js › [CCG-C-26]` | DAT |
| CCG-C-27 | hr | tham số sai định dạng hoặc quá lớn | 400 / 404 / 409, không bao giờ 500 | **L5**; `utils/thamSoTruyVan.js` | `kichBan/CCG.test.js › [CCG-C-27]` | DAT |
| CCG-C-28 | quanly, quanly2, giamdoc | chuông OT chờ duyệt | đúng phạm vi, mở tháng cũ nhất, bỏ OT của chính mình, duyệt xong thì giảm | **L8**; `viecCanChuYService` | `kichBan/CCG.test.js › [CCG-C-28]` | DAT |
| CCG-C-29 | nhân viên tạm | nhân viên TAM_NGHI | gửi điều chỉnh cho ngày đã làm 201, cho ngày từ lúc nghỉ trở đi 409 | `SV` | `kichBan/CCG.test.js › [CCG-C-29]` | DAT |
| CCG-C-30 | nhân viên tạm | 20 người check-in cùng lúc đầu ca | tất cả 201, không ai bị báo "dữ liệu đang được cập nhật" | **L1**; `RP.layBanGhiTheoNgay` | `kichBan/CCG.test.js › [CCG-C-30]` | DAT |
| CCG-C-31 | hr, hr2 | mở chốt công đồng thời với lập bảng lương | không bao giờ vừa mở chốt vừa có bảng lương | **L10**; `luongService.lapBang` | `kichBan/CCG.test.js › [CCG-C-31]` | DAT |
| CCG-C-32 | quanly, giamdoc, hr, HR + quanLy | cờ duocDuyetOt / duocXuLyThieuCheckOut khớp kết quả API theo vai trò; tháng đã chốt thì tắt hết | như mô tả | **L11**; `SV.coQuyenDuyetOt` | `kichBan/CCG.test.js › [CCG-C-32]` | DAT |
| CCG-C-33 | quanly, nhân viên tạm | OT bị từ chối | nhân viên thấy lý do trong lịch công; được duyệt điều chỉnh lại thì hết | **L12**; `SV.ganLyDoTuChoiOt` | `kichBan/CCG.test.js › [CCG-C-33]` | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| CCG-D-01 | nhanVien → quanLy → HR | quên check-out → gửi điều chỉnh có OT → quản lý duyệt điều chỉnh và OT → HR chốt công | `hanhTrinh/nhanVien.test.js › [CCG-D-01]` | DAT |
| CCG-D-02 | quanLy | bấm chuông "OT chờ duyệt" → Bảng công mở đúng tháng → duyệt → chuông giảm | `hanhTrinh/quanLy.test.js › [CCG-D-02]` | DAT |
| CCG-D-03 | HR | xử lý thiếu check-out → chốt công → mở chốt có lý do → chốt lại | `hanhTrinh/HR.test.js › [CCG-D-03]` | DAT |
| CCG-D-04 | quanLy → HR → giamDoc | duyệt điều chỉnh tháng trước có OT → duyệt OT → chốt công → lập, duyệt lương | `hanhTrinh/giamDoc.test.js › [CCG-D-04]` + `scripts/e2e/luongThangTruoc.mjs` | DAT |

## E. Đối chiếu nghiệp vụ thực tế
| Mã | Quy tắc thực tế (điều khoản BLLĐ 2019) | Giá trị trong code | Kết luận | Test | Trạng thái |
|---|---|---|---|---|---|
| CCG-E-01 | Tối đa 8 giờ/ngày, 48 giờ/tuần (Điều 105) | ca 08:00-17:00 nghỉ trưa 1 giờ, T2-T6 (`THAM_SO_CHAM_CONG`) | KHOP | `chamCong.test.js` | KET_LUAN |
| CCG-E-02 | Làm thêm ngày thường 150%, nghỉ tuần 200%, lễ 300% (Điều 98) | `THAM_SO_LUONG.heSoLamThem*` | KHOP | kiểm ở module LG | KET_LUAN |
| CCG-E-03 | Trần làm thêm: 50% giờ bình thường/ngày, 40 giờ/tháng, 200 giờ/năm (Điều 107; NĐ 145/2020 Điều 60) | `THAM_SO_LAM_THEM`: cảnh báo, không chặn, vì giờ đã làm vẫn phải trả lương | KHOP | C-12, C-13 | KET_LUAN |
| CCG-E-04 | Ngành nghề đặc thù được tới 300 giờ/năm (Điều 107 khoản 3) | dùng chung mức 200 giờ | GIAN_LUOC | | KET_LUAN |
| CCG-E-05 | Làm đêm 22:00-06:00 thêm 30%, làm thêm ban đêm thêm 20% (Điều 98, 106) | không tách giờ đêm: OT sau 22:00 vẫn tính 150% | LECH | | KET_LUAN |
| CCG-E-06 | Làm thêm phải có sự đồng ý của người lao động (Điều 107 khoản 2) | không có bước đăng ký trước, quản lý duyệt sau khi làm | GIAN_LUOC | | KET_LUAN |
| CCG-E-07 | Giờ làm thực tế trước ca và sau nửa đêm cũng là làm thêm | chỉ tính sau 17:00 đến 23:59; dưới 30 phút không tính | GIAN_LUOC | C-03 | KET_LUAN |
| CCG-E-08 | Ngày lễ, nghỉ bù (Điều 111, 112) | toàn bộ giờ làm là OT, không xét đi muộn / về sớm | KHOP | `ngayLe.test.js`, C-13 | KET_LUAN |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| CCG-C-31, C-32, C-33, D-04 | đã đưa vào mục C, D | reviewer | 2026-12-22 |
| CCG-C-30 | 20 người check-in cùng lúc (đã có test, mục C) | phiên chính | 2026-12-22 |

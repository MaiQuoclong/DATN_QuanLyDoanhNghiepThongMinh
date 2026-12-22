# LG: Lương

Route: `/bangLuong, /phieuLuong`. Ánh xạ ma trận 666 cũ: M7 (KB-396..460) (chuyển dần sang mã mới, ghi mã KB cũ ở cột Căn cứ).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `LG-A-xx`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

Viết tắt ở cột Căn cứ: `SV` = luongService, `RP` = luongRepository, `RT` = luongRoutes, `CT` = luongController, `TL` = utils/tinhLuong.

Lỗi phát hiện khi rà soát code (đã sửa trong lượt LG 2026-12-22):

| Lỗi | Mức | Vị trí | Nội dung |
|---|---|---|---|
| L1 | Trung bình | `TrangBangLuong.jsx` | Đã bổ sung nút "Thu hồi" + hộp thoại nhập lý do bắt buộc (≥ 5 ký tự) cho HR khi bảng lương ở trạng thái `CHO_DUYET`, đồng bộ với `POST /bangLuong/:id/thuHoi` (Quyết định 11) |
| L2 | Trung bình | `TrangBangLuong.jsx` | Đã gọi `taiLaiViecCanChuY()` sau `guiDuyet`, `thuHoi`, `duyet`, `traLai` để chuông "Bảng lương chờ duyệt" cập nhật ngay |
| L3 | Trung bình | `TrangBangLuong.jsx`, `luongService.js`, `luongController.js` | Backend `layChiTietBang` trả cờ `duocDuyet` khớp `duocDuyetBang`; web dùng `bang.duocDuyet` để ẩn nút Duyệt/Trả lại khi tài khoản kiêm `HR + giamDoc` đã tham gia lập/sửa bảng |
| L4 | Trung bình | `TrangBangLuong.jsx` | Đã thêm bộ đếm `lanTaiRef` chống race condition khi đổi bộ lọc/năm nhanh ở `ChiTietBang` và `DanhSachBang` |
| L5 | Trung bình | `TrangPhieuLuong.jsx`, `TrangBangLuong.jsx` | Khi mở chi tiết phiếu lương, gọi `GET /phieuLuong/:id` (có `daHuy` cleanup) để hiển thị `chiTietCong` trên web |
| L6 | Nhẹ | `luongService.js` | `PATCH /phieuLuong/:id` khi không có thông tin thay đổi trả 400 kèm `MA_LOI.KHONG_CO_THAY_DOI` |
| L7 | Nghiêm trọng (SoD) | `nguoiDungService.js` | Bổ sung `THU_HOI_BANG_LUONG` vào `HANH_DONG_NHAY_CAM_CHI_TIET` để Admin thuần không đọc được `chiTiet` lý do thu hồi bảng lương (reviewer phát hiện) |

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|
| LG-B-01 | hr, giamdoc | có bảng lương | GET /bangLuong, /:id, /baoCao, /:id/xuatExcel | 200; không lộ `matKhauMaHoa`, `soTaiKhoanNganHang`, `tenNganHang` | `RT`; phan-quyen mục 7 | `LG.test.js › [LG-B-01]` | DAT |
| LG-B-02 | quanly, admin, nhanvien | có bảng lương và phiếu | gọi mọi route `/bangLuong*` và `PATCH /phieuLuong/:id` | 403 `SAI_VAI_TRO`, DB không đổi | `RT`; KB-451..455 | `LG.test.js › [LG-B-02]` | DAT |
| LG-B-03 | nhanvien, quanly, admin | có bảng `BAN_NHAP`, `CHO_DUYET`, `DA_DUYET` | GET /phieuLuong/cuaToi (kèm `?nhanVienId=2`) | 200, chỉ phiếu `DA_DUYET` của chính mình, bỏ qua `nhanVienId` | `SV.layPhieuCuaToi`; KB-456 | `LG.test.js › [LG-B-03]` | DAT |
| LG-B-04 | nhanvien, quanly, admin | có phiếu của mình và người khác | GET /phieuLuong/:id (của mình DA_DUYET / nháp; của người khác, kể cả NV phòng quanly) | 200 kèm `chiTietCong`; 404; 404 giống id không tồn tại | `SV.layPhieu`; phan-quyen quy tắc 6 | `LG.test.js › [LG-B-04]` | DAT |
| LG-B-05 | hr, giamdoc | có phiếu ở mọi trạng thái | GET /phieuLuong/:id của người khác | 200 kèm `chiTietCong` và tách thưởng KPI/KTKL | `SV.layPhieu` | `LG.test.js › [LG-B-05]` | DAT |
| LG-B-06 | hr, hr2 | bảng `BAN_NHAP` có phiếu của mình | PATCH /phieuLuong/:id của chính mình | 403 không có `maLoi`, DB và nhật ký không đổi | phan-quyen quy tắc 1; KB-420 | `LG.test.js › [LG-B-06]` | DAT |
| LG-B-07 | tài khoản tạm kiêm HR + giamDoc | tự lập bảng và gửi duyệt | POST /bangLuong/:id/duyet và /traLai | 403 không có `maLoi`, trạng thái giữ `CHO_DUYET` | phan-quyen quy tắc 2; KB-431 | `LG.test.js › [LG-B-07]` | DAT |
| LG-B-08 | tài khoản tạm kiêm HR + giamDoc | bảng do hr lập; tài khoản này sửa phiếu / tính lại / gửi duyệt | POST /duyet, /traLai; GET /viecCanChuY; GET /bangLuong/:id | 403 không có `maLoi`; chuông không đếm; `duocDuyet = false` | **L3**; `SV.chanNguoiLapDuyet`, `duocDuyetBang` | `LG.test.js › [LG-B-08]` | DAT |
| LG-B-09 | tài khoản tạm HR / giamDoc, `nhanVienId = null` | không có hồ sơ NV | GET /bangLuong; GET /phieuLuong/cuaToi; mọi thao tác ghi | 200; 200 `[]`; 403 "chưa có hồ sơ" | `SV.canHoSo` | `LG.test.js › [LG-B-09]` | DAT |
| LG-B-10 | hr, giamdoc → admin | xuất CSV bảng lương | GET /bangLuong/:id/xuatExcel; admin đọc nhật ký | header `Cache-Control: no-store`, ghi `XUAT_EXCEL_BANG_LUONG`; admin bị ẩn `chiTiet` | `CT.xuatExcel`; `SV.xuatExcel` | `LG.test.js › [LG-B-10]` | DAT |
| LG-B-11 | hr | bảng `BAN_NHAP` | PATCH /phieuLuong/:id kèm `luongCoBan`, `nhanVienId`, `bangTongHopLuongId` | trường lạ bị bỏ qua; chỉ gửi trường lạ → 400 `KHONG_CO_THAY_DOI` | `SV.suaPhieu`; `RP.capNhatPhieu` | `LG.test.js › [LG-B-11]` | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|
| LG-C-01 | hr | tháng hiện tại, tương lai, chưa chốt công, đã có bảng, không có NV đủ điều kiện | POST /bangLuong | đều 409, không tạo bảng | `SV.lapBang`; KB-396..400 | `LG.test.js › [LG-C-01]` | DAT |
| LG-C-02 | hr | tháng quá khứ đã chốt công | POST /bangLuong | 201 `BAN_NHAP`, mã `BLYYYY-MM`, đủ phiếu (gồm NV nghỉ việc có công/KTKL/KPI), ghi `LAP_BANG_LUONG` có IP | `SV.lapBang`, `sinhPhieu` | `LG.test.js › [LG-C-02]` | DAT |
| LG-C-03 | hr | công `<2h`, `4h`, `8h`, nghỉ có/không lương, nửa ngày, OT thường/cuối tuần/lễ và `CHO_DUYET_OT` | lập bảng lương | quy đổi công 0/0.5/1 đúng, hệ số OT 150%/200%/300%, bỏ `CHO_DUYET_OT` | `TL.tinhNgayCong`, `heSoLamThemCuaNgay` | `LG.test.js › [LG-C-03]` | DAT |
| LG-C-04 | hr | NV chuyển thử việc → chính thức giữa tháng có OT ở cả 2 giai đoạn | lập bảng lương | tách lương công, phụ cấp, OT và OT miễn thuế theo từng HĐ; BHXH tính riêng đoạn chính thức | `SV.sinhPhieu`; `TL.tinhOtTheoHopDong` | `LG.test.js › [LG-C-04]` | DAT |
| LG-C-05 | hr | NV thử việc cả tháng; NV chính thức nghỉ ≥ 14 ngày không lương; NV lương > trần BHXH | lập bảng lương | thử việc BH = 0; nghỉ ≥ 14 ngày BH = 0; vượt trần bị chặn ở trần cấu hình | `TL.tinhBaoHiem` | `LG.test.js › [LG-C-05]` | DAT |
| LG-C-06 | hr | thu nhập chịu thuế qua nhiều bậc, có OT 200%/300%, có khấu trừ bồi thường âm | lập bảng lương | miễn phần chênh OT (>100%), khấu trừ âm không làm giảm thu nhập chịu thuế, thuế lũy tiến khớp tay | `TL.tinhThueChoPhieu`, `tinhThueTNCN` | `LG.test.js › [LG-C-06]` | DAT |
| LG-C-07 | hr | quyết định kỷ luật (bồi thường) vượt 30% thực trả; sửa phiếu nhập âm vượt 30% | lập bảng; PATCH /phieuLuong/:id | lập bảng tự cắt về 30% và ghi nhật ký phần bị bỏ; sửa phiếu bị chặn 400 | `TL.apThuongPhat`; `SV.suaPhieu` | `LG.test.js › [LG-C-07]` | DAT |
| LG-C-08 | hr | NV có phiếu KPI nghiệm thu trong tháng + quyết định KT/KL trong tháng | lập bảng; GET chi tiết | `thuongKPI` = thưởng KPI + khen − kỷ luật; tách đúng `thuongKpi`, `thuongPhatKhac`, `cacQuyetDinhKtkl` | `SV.themTachThuong` | `LG.test.js › [LG-C-08]` | DAT |
| LG-C-09 | hr | bảng `BAN_NHAP` | PATCH /phieuLuong/:id đổi công (1 HĐ và 2 HĐ thử việc → chính thức); sửa tay thuế | tự chia lại phụ cấp/BHXH (không gộp công thử việc vào BHXH), giữ OT miễn thuế, tôn trọng thuế sửa tay, cập nhật `tongChiPhiLuong`, ghi `SUA_PHIEU_LUONG` | `SV.suaPhieu`; KB-418..422 | `LG.test.js › [LG-C-09]` | DAT |
| LG-C-10 | hr | bảng `BAN_NHAP` | PATCH /phieuLuong/:id: công 0.3, âm, > công chuẩn; tiền âm (trừ `thuongKPI`), 3 số thập phân, thực lĩnh âm; không đổi gì | 400 từng trường hợp; không đổi gì trả 400 kèm `maLoi: KHONG_CO_THAY_DOI` | **L6**; `SV.suaPhieu` | `LG.test.js › [LG-C-10]` | DAT |
| LG-C-11 | hr | bảng `CHO_DUYET`, `DA_DUYET` | PATCH /phieuLuong/:id | 409, DB không đổi | `SV.suaPhieu`; KB-425 | `LG.test.js › [LG-C-11]` | DAT |
| LG-C-12 | hr | bảng `BAN_NHAP` đã sửa tay; bảng `CHO_DUYET`/`DA_DUYET` | POST /bangLuong/:id/tinhLai | nháp: 200, xóa chỉnh tay tính lại từ gốc, ghi `TINH_LAI_BANG_LUONG`; trạng thái khác: 409 | `SV.tinhLaiBang`; KB-426 | `LG.test.js › [LG-C-12]` | DAT |
| LG-C-13 | hr | bảng `BAN_NHAP`; `CHO_DUYET`; `DA_DUYET` | DELETE /bangLuong/:id | nháp: 200, cascade xóa phiếu, ghi `XOA_BANG_LUONG`, lập lại được; khác: 409 | `SV.xoaBang` | `LG.test.js › [LG-C-13]` | DAT |
| LG-C-14 | hr | bảng `BAN_NHAP`, sau đó sửa HĐ ảnh hưởng tháng đó | POST /bangLuong/:id/guiDuyet | 409 yêu cầu "Tính lại"; tính lại xong gửi duyệt → 200 `CHO_DUYET` + nhật ký `GUI_DUYET_BANG_LUONG`; gửi lại khi `CHO_DUYET`/`DA_DUYET` → 409 | `SV.guiDuyet`, `chanBangCuHonHopDong` | `LG.test.js › [LG-C-14]` | DAT |
| LG-C-15 | hr | bảng `CHO_DUYET`; `BAN_NHAP`; `DA_DUYET` | POST /bangLuong/:id/thuHoi (thiếu/ngắn lý do; hợp lệ) | thiếu/ngắn lý do → 400; `CHO_DUYET` + lý do ≥ 5 ký tự → 200 `BAN_NHAP` + nhật ký `THU_HOI_BANG_LUONG` (ẩn với Admin thuần); khác → 409 | **L1, L7**; Quyết định 11; `SV.thuHoiBang` | `LG.test.js › [LG-C-15]` | DAT |
| LG-C-16 | giamdoc | bảng `CHO_DUYET`; có ca HĐ sửa sau lần tính; bảng `BAN_NHAP`/`DA_DUYET` | POST /bangLuong/:id/duyet | hợp lệ → 200 `DA_DUYET`, `nguoiDuyetId` = mình, ghi `DUYET_BANG_LUONG`, NV xem được phiếu; HĐ cũ → 409; sai trạng thái → 409 | `SV.duyetBang` | `LG.test.js › [LG-C-16]` | DAT |
| LG-C-17 | giamdoc | bảng `CHO_DUYET` | POST /bangLuong/:id/traLai thiếu/ngắn lý do; có lý do; xóa lập lại bảng cùng tháng | 400; 200 `BAN_NHAP`, `nguoiDuyetId = null`, `lyDoTraLaiGanNhat` hiện lý do; bảng lập lại mới có `lyDoTraLaiGanNhat = null` | `SV.traLaiBang`, `layChiTietBang` | `LG.test.js › [LG-C-17]` | DAT |
| LG-C-18 | hr + hr2 | tháng đã chốt chưa có bảng | 2 yêu cầu POST /bangLuong đồng thời | đúng một 201, một 409, đúng 1 bảng | `SV.lapBang` | `LG.test.js › [LG-C-18]` | DAT |
| LG-C-19 | giamdoc + giamdoc2 / hr | bảng `CHO_DUYET` | đồng thời: duyệt và trả lại; duyệt và thu hồi | đúng một 200, một 409, trạng thái DB khớp nhật ký | `SV.duyetBang`, `traLaiBang`, `thuHoiBang` | `LG.test.js › [LG-C-19]` | DAT |
| LG-C-20 | hr + hr2 | bảng `BAN_NHAP` | đồng thời: sửa phiếu và gửi duyệt | tuần tự theo khóa bảng: không lọt sửa phiếu vào bảng đã `CHO_DUYET` | `SV.suaPhieu`, `guiDuyet` | `LG.test.js › [LG-C-20]` | DAT |
| LG-C-21 | hr, giamdoc | giả lập lỗi ghi nhật ký | lapBang, tinhLaiBang, guiDuyet, thuHoiBang, duyetBang, suaPhieu | 500 và rollback hoàn toàn DB | `rules/database.md` | `LG.test.js › [LG-C-21]` | DAT |
| LG-C-22 | hr, giamdoc | năm có bảng `BAN_NHAP`, `CHO_DUYET`, `DA_DUYET` | GET /bangLuong/baoCao?nam=... | chỉ tính bảng `DA_DUYET`; tổng `theoThang` và `theoPhongBan` khớp `tongNam` | `SV.layBaoCaoQuyLuong` | `LG.test.js › [LG-C-22]` | DAT |
| LG-C-23 | hr | bảng có NV tên bắt đầu bằng `=SUM(...)` | GET /bangLuong/:id/xuatExcel | CSV UTF-8 BOM đủ 18 cột, ô công thức được vô hiệu hóa, số liệu khớp chi tiết | `SV.xuatExcel`; `utils/xuatCsv.js` | `LG.test.js › [LG-C-23]` | DAT |
| LG-C-24 | hr, giamdoc | tham số sai / biên | `id=abc,0,2147483648,99999`; `nam=1999,2101,abc`; `thang=0000-01,2020-13`; `trangThai=PENDING`; `tuKhoa` lặp | 400 / 404, không bao giờ 500 | `CT`; `utils/thamSoTruyVan.js` | `LG.test.js › [LG-C-24]` | DAT |
| LG-C-25 | hr, giamdoc | lập → gửi → thu hồi / trả lại / duyệt | GET /viecCanChuY của giamdoc | chuông `BANG_LUONG_CHO_DUYET` tăng khi gửi, về 0 khi thu hồi / trả lại / duyệt | `viecCanChuYService` | `LG.test.js › [LG-C-25]` | DAT |
| LG-C-26 | hr, giamdoc, tài khoản kiêm | bảng `BAN_NHAP`, `CHO_DUYET`, `DA_DUYET` | GET /bangLuong/:id | trả cờ `duocDuyet` khớp tuyệt đối quyền `POST /duyet` | **L3**; `SV.layChiTietBang` | `LG.test.js › [LG-C-26]` | DAT |
| LG-C-27 | giamdoc → hr | bảng `BAN_NHAP` đã sửa tay thuế TNCN; ban hành QĐ thưởng trong tháng | POST /quyetDinhKhenThuongKyLuat | phiếu nháp cập nhật thưởng, giữ chỉnh tay thưởng cũ, trả `canhBao` vì ghi đè thuế tay | `SV.congThuongPhatVaoPhieuNhap` | `LG.test.js › [LG-C-27]` | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| LG-D-01 | HR → giamDoc → nhanVien | lập bảng lương → sửa phiếu → gửi duyệt → giamDoc trả lại có lý do → HR sửa/tính lại → gửi lại → giamDoc duyệt → nhân viên xem phiếu lương của mình (kèm chi tiết công) | `LG.test.js › [LG-D-01]` | DAT |
| LG-D-02 | HR | lập bảng → gửi duyệt → thu hồi có lý do về bản nháp → sửa phiếu → gửi duyệt lại | `LG.test.js › [LG-D-02]` | DAT |
| LG-D-03 | HR → giamDoc | duyệt bảng lương → kiểm tra Báo cáo quỹ lương và Xuất Excel CSV khớp số liệu | `LG.test.js › [LG-D-03]` | DAT |

## E. Đối chiếu nghiệp vụ thực tế
Điều khoản tham chiếu pháp luật Việt Nam (BLLĐ 2019, Luật BHXH 41/2024/QH15, Luật BHYT, Luật Việc làm, Luật Thuế TNCN, Thông tư 111/2013/TT-BTC). Kết luận đã được người dùng xác nhận tại Quyết định 11 (`docs/thiet-ke/kiem-thu-kich-ban-5-vai-tro.md`).

| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|
| LG-E-01 | Tỷ lệ bảo hiểm bắt buộc phía NLĐ: BHXH 8% + BHYT 1,5% + BHTN 1% = 10,5% (Luật BHXH 41/2024, Luật BHYT, Luật Việc làm) | `thamSoNghiepVu.js:71` (`0.08 / 0.015 / 0.01`) | KHOP | `LG.test.js › [LG-C-05]` | DAT |
| LG-E-02 | Trần đóng BHXH & BHYT = 20 lần mức tham chiếu/lương cơ sở (`46.800.000đ`); trần đóng BHTN = 20 lần lương tối thiểu vùng (Luật Việc làm Điều 58) | `thamSoNghiepVu.js:72`, `tinhLuong.js:67`: dùng chung 1 trần `46.800.000đ` cho cả 3 loại BH | GIAN_LUOC (Quyết định 11 — khớp `QC-LUONG.md`, ghi Hạn chế đã biết) | `LG.test.js › [LG-C-05]` | DAT |
| LG-E-03 | Không làm việc và không hưởng lương từ 14 ngày làm việc trở lên trong tháng thì không đóng BHXH tháng đó (Luật BHXH 41/2024 Điều 33); HĐ thử việc không đóng BHXH bắt buộc | `thamSoNghiepVu.js:74`, `tinhLuong.js:63-65`, `luongService.js:152` | KHOP | `LG.test.js › [LG-C-05]` | DAT |
| LG-E-04 | Giảm trừ gia cảnh & biểu thuế TNCN lũy tiến (NQ 954/2020: bản thân 11tr, NPT 4,4tr, 7 bậc; cập nhật theo kỳ thuế mới qua cấu hình) | `thamSoNghiepVu.js:75-85`: bản thân `11.000.000đ`, biểu 7 bậc, không có cột người phụ thuộc (HR sửa tay thuế trên phiếu nháp) | GIAN_LUOC (Quyết định 11 — tham số hóa ở `THAM_SO_LUONG`, ghi Hạn chế đã biết) | `LG.test.js › [LG-C-06]` | DAT |
| LG-E-05 | Phần tiền lương làm thêm giờ trả cao hơn giờ bình thường được miễn thuế TNCN (Thông tư 111/2013/TT-BTC Điều 3 khoản 1 điểm i) | `tinhLuong.js:129, 155, 164-168`: miễn đúng phần vượt 100% (50% ngày thường, 100% cuối tuần, 200% lễ) | KHOP | `LG.test.js › [LG-C-06]` | DAT |
| LG-E-06 | Hợp đồng thử việc (< 3 tháng) thu nhập ≥ 2.000.000đ/lần khấu trừ tại nguồn 10% nếu không có cam kết 08/CK-TNCN (Thông tư 111/2013/TT-BTC Điều 25 khoản 1 điểm i) | `tinhLuong.js:161-169`: áp chung biểu lũy tiến cho cả `THU_VIEC` (HR sửa tay thuế nếu cần khấu trừ 10%) | GIAN_LUOC (Quyết định 11 — schema không lưu cam kết 08/CK-TNCN, ghi Hạn chế đã biết) | `LG.test.js › [LG-C-04]` | DAT |
| LG-E-07 | Phụ cấp ăn trưa / điện thoại / trang phục trong định mức được miễn thuế TNCN (Thông tư 111/2013/TT-BTC Điều 2 khoản 2) | Schema chỉ có 1 cột `mucPhuCap`/`tongPhuCap` → cộng toàn bộ vào thu nhập chịu thuế | GIAN_LUOC | `LG.test.js › [LG-C-04]` | DAT |
| LG-E-08 | Khấu trừ bồi thường thiệt hại không quá 30% tiền lương thực trả hằng tháng sau khi trích nộp BHXH, BHYT, BHTN, thuế TNCN (BLLĐ 2019 Điều 102 khoản 3, Điều 129) | `thamSoNghiepVu.js:69`, `tinhLuong.js:182-191`, `luongService.js:635-650` | KHOP | `LG.test.js › [LG-C-07]` | DAT |
| LG-E-09 | Tiền lương làm thêm giờ tính theo đơn giá tiền lương hoặc tiền lương thực trả theo công việc đang làm: 150% / 200% / 300% (BLLĐ 2019 Điều 98) | `tinhLuong.js:6-10, 107-131` (tách đúng theo từng HĐ khi đổi HĐ giữa tháng; không tách phụ cấp làm đêm — xem CCG-E-05) | KHOP (trừ giờ đêm đã ghi ở CCG-E-05) | `LG.test.js › [LG-C-03]` | DAT |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| LG-C-25, LG-C-26, LG-C-27 | chuông bảng lương chờ duyệt, cờ `duocDuyet` cho tài khoản kiêm, và giữ chỉnh tay + cảnh báo ghi đè thuế khi cộng KTKL vào phiếu nháp | rà soát LG | 2026-12-22 |

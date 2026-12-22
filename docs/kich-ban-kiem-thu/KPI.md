# KPI: Đánh giá KPI

Route: `/kyDanhGiaKPI, /chiTieuKPI, /phieuDanhGiaKPI`. Ánh xạ ma trận 666 cũ: M8 (KB-461..520).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `KPI-A-01..25`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

Viết tắt ở cột Căn cứ: `SV` = kpiService, `RP` = kpiRepository. Lỗi đã sửa ở lượt 2026-12-22:

| Lỗi | Mức | Nội dung |
|---|---|---|
| L1 | Trung bình | `SV.kiemTraNhanVienDuocDanhGia` (`taoPhieu`) đọc `nhanvien` không khóa (`layTheoId`) — đã sửa bằng `RP.khoaChiaSeNhanVien` (`LOCK IN SHARE MODE` current read, tránh cả đọc snapshot cũ `REPEATABLE READ` khi `quanLy` chạy `layPhamViQuanTri` trước) |
| L2 | Trung bình | `SV.moLaiNghiemThu` đọc lặp `layPhieuTheoId(id)` qua `pool` ngoài transaction dù đã dùng `docTruocPhieu(id)` — đã bỏ gọi thừa và dùng trực tiếp `truoc` |
| L3 | Trung bình | Web (`TrangDanhGiaKpi.jsx:26`): `taoDuoc` thiếu kiểm tra `Boolean(nguoiDung?.nhanVienId)` → đã bổ sung |
| L4 | Trung bình | Web (`HopThoaiPhieuKpi.jsx`, `TrangDanhGiaKpi.jsx`, `TrangKyDanhGia.jsx`): thiếu gọi `taiLaiViecCanChuY?.()` sau khi thay đổi trạng thái phiếu/kỳ → đã bổ sung (chờ Playwright kiểm giao diện) |
| L5 | Trung bình | Web (`TrangDanhGiaKpi.jsx`, `TrangChiTieuKpi.jsx`): thiếu `lanTaiRef` chống race condition khi đổi kỳ/bộ lọc nhanh → đã bổ sung (chờ Playwright kiểm giao diện) |

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện + thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| KPI-B-01 | `nhanvien`, `admin` | Xem chi tiết phiếu (`GET /phieuDanhGiaKPI/:id`) của chính mình và của người khác | Của mình 200; của người khác 404 (giống id không tồn tại, không lộ sự tồn tại) | `SV.layPhieuDuocXem`; KB-491 | `kichBan/KPI.test.js › [KPI-B-01]` | DAT |
| KPI-B-02 | `quanly`, `quanly2` | Xem danh sách/chi tiết phiếu và báo cáo (`GET /phieuDanhGiaKPI`, `/baoCao`) | `quanly` thấy PKT + phòng con PKT-PT, không thấy PKD; `quanly2` chỉ thấy PKD, xem phiếu PKT → 404 | phan-quyen quy tắc 4; KB-492, 515 | `kichBan/KPI.test.js › [KPI-B-02]` | DAT |
| KPI-B-03 | `quanly`, `quanly2` | Xem & quản trị chỉ tiêu (`GET/POST/PATCH/DELETE /chiTieuKPI`) | Thấy chỉ tiêu chung + phòng mình; không tạo/sửa/xóa chỉ tiêu chung (403); tạo vị trí phòng khác → 403; sửa/xóa chỉ tiêu phòng khác → 404 | `SV.kiemTraViTriChiTieu`, `kiemTraQuyenChiTieu`; KB-472..476 | `kichBan/KPI.test.js › [KPI-B-03]` | DAT |
| KPI-B-04 | `quanly`, `quanly2` | Tạo / sửa / xóa phiếu ngoài phạm vi phòng ban | `quanly2` tạo phiếu cho NV PKT → 404; tạo hàng loạt với `phongBanId` phòng khác → 403; sửa/xóa phiếu phòng khác → 404 | `SV.kiemTraNhanVienDuocDanhGia`, `taoPhieuHangLoat`; KB-485, 488 | `kichBan/KPI.test.js › [KPI-B-04]` | DAT |
| KPI-B-05 | `hr`, `quanly` | Không tự tạo / tự sửa / tự xóa phiếu của chính mình | `POST /phieuDanhGiaKPI` cho chính mình → 403; `taoHangLoat` bỏ qua chính mình; `PATCH`/`DELETE` phiếu của chính mình → 403 | phan-quyen quy tắc 1; `SV.duocQuanTriPhieu`; KB-484 | `kichBan/KPI.test.js › [KPI-B-05]` | DAT |
| KPI-B-06 | `nhanvien`, `hr` | Tự chấm và gửi duyệt phiếu của người khác (`PATCH /:id/tuCham`, `POST /:id/guiDuyet`) | `nhanvien` gọi phiếu người khác → 404; `hr` gọi phiếu người khác → 403 | `SV.kiemTraChinhChu`; KB-494, 498 | `kichBan/KPI.test.js › [KPI-B-06]` | DAT |
| KPI-B-07 | `quanly`, `quanly2`, `giamdoc` | Nghiệm thu / trả lại theo chuỗi cấp bậc và không tự nghiệm thu | Không tự nghiệm thu (403); `quanly2` nghiệm thu NV PKT → 404; trưởng phòng cha (`quanly` PKT) nghiệm thu trưởng phòng con (PKT-PT) → 200; `giamdoc` nghiệm thu trưởng bộ phận → 200 | `SV.duocNghiemThu`; phan-quyen mục 8; KB-502..506 | `kichBan/KPI.test.js › [KPI-B-07]` | DAT |
| KPI-B-08 | `quanly`, `giamdoc` | Mở lại nghiệm thu (`POST /:id/moLaiNghiemThu`) | Người đã nghiệm thu hoặc `giamdoc` → 200; quản lý khác cùng phạm vi nhưng không phải người đã nghiệm thu → 403; ngoài phạm vi → 404 | `SV.moLaiNghiemThu` | `kichBan/KPI.test.js › [KPI-B-08]` | DAT |
| KPI-B-09 | Tài khoản tạm HR/giamDoc `nhanVienId = null` | Gọi `cuaToi`, `taoPhieu`, `taoPhieuHangLoat`, `tuCham`, `guiDuyet`, `nghiemThu` | Đều trả 403 (yêu cầu có hồ sơ nhân viên) | `SV.canHoSo`, `kiemTraNguoiNghiemThu`; **L3** | `kichBan/KPI.test.js › [KPI-B-09]` | DAT |
| KPI-B-10 | `admin`, `giamdoc` | Kiểm tra nhật ký `TINH_LAI_BANG_LUONG_KPI` trên `GET /nhatKyHeThong` | `admin` thuần bị ẩn `chiTiet` (`Ẩn chi tiết nhạy cảm`), `giamdoc` thấy đầy đủ | `nguoiDungService.HANH_DONG_NHAY_CAM_CHI_TIET` | `kichBan/KPI.test.js › [KPI-B-10]` | DAT |
| KPI-B-11 | `nhanvien`, `quanly`, `giamdoc` | Kiểm tra chuông `GET /viecCanChuY` (`KPI_CAN_TU_CHAM`, `KPI_CAN_NGHIEM_THU`) | Đếm đúng phiếu `BAN_NHAP` kỳ mở của chính mình và phiếu `CHO_DUYET` trong phạm vi được nghiệm thu; xử lý xong giảm ngay | `viecCanChuYService` | `kichBan/KPI.test.js › [KPI-B-11]` | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện + thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| KPI-C-01 | `hr` | Mở kỳ đánh giá: tên trùng (409), ngày kết thúc ≤ ngày bắt đầu (400), ngày sai định dạng (400), hợp lệ (201 + nhật ký `MO_KY_KPI`) | Đúng mã HTTP và nhật ký | `SV.themKy`; KB-461..464 | `kichBan/KPI.test.js › [KPI-C-01]` | DAT |
| KPI-C-02 | `hr` | Sửa kỳ đánh giá: không đổi gì (400 `KHONG_CO_THAY_DOI`), kỳ đã đóng (409), đổi ngày khi kỳ đã có phiếu `DA_DUYET` (409), đổi tên hợp lệ (200 + `SUA_KY_KPI`) | Đúng mã HTTP và giữ nguyên ngày khi đã có phiếu duyệt | `SV.suaKy`; KB-465 | `kichBan/KPI.test.js › [KPI-C-02]` | DAT |
| KPI-C-03 | `hr` | Đóng kỳ / mở lại kỳ / xóa kỳ: đóng khi còn phiếu `CHO_DUYET` (409), đóng sạch (200), đóng lần 2 (409), mở lại kỳ đã kết thúc > 90 ngày trả `canhBao` (200), xóa kỳ đã có phiếu (409), xóa kỳ rỗng (200) | Đúng mã HTTP, trạng thái DB, nhật ký `DONG_KY_KPI`/`MO_LAI_KY_KPI`/`XOA_KY_KPI` | `SV.dongKy`, `moLaiKy`, `xoaKy`; KB-466..470 | `kichBan/KPI.test.js › [KPI-C-03]` | DAT |
| KPI-C-04 | `hr`, `quanly` | Quản lý chỉ tiêu KPI: mã trùng (409), mã có ký tự lạ (400), trọng số 0 / > 100 / 3 chữ số thập phân (400), sửa không đổi gì (400 `KHONG_CO_THAY_DOI`), đổi vị trí hoặc xóa khi đã dùng trong phiếu (409), xóa khi chưa dùng (200) | Đúng mã HTTP và nhật ký | `SV.themChiTieu`, `suaChiTieu`, `xoaChiTieu`; KB-477..482 | `kichBan/KPI.test.js › [KPI-C-04]` | DAT |
| KPI-C-05 | `hr` | Tạo phiếu đánh giá: kỳ đã đóng (409), trùng nhân viên trong cùng kỳ (409), NV `TAM_NGHI` (400), NV vào làm sau `ngayKetThuc` (400), NV là `giamDoc` (400) | Đúng mã HTTP, không tạo bản ghi rác | `SV.taoPhieu`, `kiemTraNhanVienDuocDanhGia`; KB-483..487 | `kichBan/KPI.test.js › [KPI-C-05]` | DAT |
| KPI-C-06 | `hr`, `quanly` | Tạo phiếu hàng loạt (`POST /phieuDanhGiaKPI/taoHangLoat`): bỏ qua chính mình, bỏ qua `giamDoc`, bỏ qua người đã có phiếu, chạy lần 2 tạo 0 phiếu | Đúng số lượng tạo và bỏ qua | `SV.taoPhieuHangLoat`; KB-489 | `kichBan/KPI.test.js › [KPI-C-06]` | DAT |
| KPI-C-07 | `hr`, `quanly` | Sửa mục tiêu / trọng số phiếu nháp (`PATCH /phieuDanhGiaKPI/:id`): không đổi gì (400 `KHONG_CO_THAY_DOI`), chỉ tiêu không thuộc phiếu / lặp id (400), phiếu `CHO_DUYET` (409), hợp lệ (200 + `SUA_PHIEU_KPI`) | Đúng mã HTTP và DB | `SV.suaPhieu`; KB-490 | `kichBan/KPI.test.js › [KPI-C-07]` | DAT |
| KPI-C-08 | `hr` | Xóa phiếu KPI: nháp trong kỳ mở → 200 (CASCADE chi tiết + `XOA_PHIEU_KPI`); phiếu `CHO_DUYET` hoặc kỳ đã đóng → 409 | Đúng mã HTTP và DB | `SV.xoaPhieu`; KB-493 | `kichBan/KPI.test.js › [KPI-C-08]` | DAT |
| KPI-C-09 | `nhanvien` | Tự chấm (`PATCH /:id/tuCham`): điểm < 0 / > 10 (400), gửi lại y nguyên (400 `KHONG_CO_THAY_DOI`), lưu nháp hợp lệ tính đúng `diemTuChamTong` | Đúng mã HTTP và điểm tổng | `SV.tuCham`; KB-495..497 | `kichBan/KPI.test.js › [KPI-C-09]` | DAT |
| KPI-C-10 | `nhanvien` | Gửi duyệt (`POST /:id/guiDuyet`): còn chỉ tiêu chưa tự chấm (400), đã đủ chỉ tiêu → 200 `CHO_DUYET` + `GUI_PHIEU_KPI`; gửi lại lần 2 → 409 | Đúng mã HTTP và DB | `SV.guiDuyet`; KB-499..501 | `kichBan/KPI.test.js › [KPI-C-10]` | DAT |
| KPI-C-11 | `quanly` | Nghiệm thu (`POST /:id/nghiemThu`): thiếu chỉ tiêu (400), hợp lệ tính đúng `diemTong` theo trọng số SQL DECIMAL và `xepLoaiChung` tại các mốc biên (`9.00`, `8.00`, `6.50`, `5.00`, `4.99`) | Đúng điểm, xếp loại và `NGHIEM_THU_KPI` | `SV.nghiemThu`, `xepLoaiTheoDiem`; KB-507..511 | `kichBan/KPI.test.js › [KPI-C-11]` | DAT |
| KPI-C-12 | `quanly` | Trả lại phiếu (`POST /:id/traLai`): thiếu lý do (400), phiếu không ở `CHO_DUYET` (409), hợp lệ → 200 về `BAN_NHAP`, `nhanXetQuanLy = "Trả lại: ..."`, ghi `TRA_LAI_PHIEU_KPI` chứa lý do | Đúng trạng thái, nhận xét và nhật ký | `SV.traLai`; KB-512 | `kichBan/KPI.test.js › [KPI-C-12]` | DAT |
| KPI-C-13 | `quanly`, `giamdoc` | Mở lại nghiệm thu (`POST /:id/moLaiNghiemThu`): lý do < 3 ký tự (400), phiếu chưa `DA_DUYET` (409), hợp lệ → 200 về `CHO_DUYET`, xóa `xepLoaiChung`/`nguoiDanhGiaId`/`ngayNghiemThu`, giữ điểm nghiệm thu từng chỉ tiêu, ghi `MO_LAI_NGHIEM_THU_KPI` | Đúng trạng thái, DB và nhật ký | `SV.moLaiNghiemThu`; **L2** | `kichBan/KPI.test.js › [KPI-C-13]` | DAT |
| KPI-C-14 | `quanly`, `giamdoc` | Đồng thời: hai người nghiệm thu cùng một phiếu `CHO_DUYET` cùng lúc; nghiệm thu đồng thời với HR đóng kỳ | Đúng 1 lệnh thành công, lệnh còn lại 409; không bao giờ kỳ `DA_DONG` còn phiếu `CHO_DUYET` | `SV.khoaPhieuTrongKyMo`, `dongKy` | `kichBan/KPI.test.js › [KPI-C-14]` | DAT |
| KPI-C-15 | `hr`, `hr2`, `quanly` | Đồng thời: tạo phiếu KPI (HR và `quanLy`) song song chuyển nhân viên sang `DA_NGHI_VIEC` | Không deadlock/500, không tạo phiếu cho nhân viên đã nghỉ (chỉ 201 hoặc 400) | **L1**; `SV.kiemTraNhanVienDuocDanhGia` | `kichBan/KPI.test.js › [KPI-C-15]` | DAT |
| KPI-C-16 | `quanly`, `hr` | Liên kết KPI ↔ Bảng lương: bảng `BAN_NHAP` → tự cộng thưởng KPI + ghi `TINH_LAI_BANG_LUONG_KPI`; mở lại nghiệm thu hoàn thưởng KPI; bảng `CHO_DUYET`/`DA_DUYET` → 409 | Đúng mã HTTP, số tiền `thuongKPI` và nhật ký | `SV.nghiemThu`, `moLaiNghiemThu`; KB-513..514 | `kichBan/KPI.test.js › [KPI-C-16]` | DAT |
| KPI-C-17 | `quanly`, `hr` | Nhân viên `THU_VIEC` nghiệm thu không cộng thưởng KPI (`heSoThuongThuViec = 0`); chuyển `THU_VIEC -> CHINH_THUC` sau nghiệm thu rồi mở lại không bị trừ âm thưởng | `thuongKPI` giữ nguyên 0, không bị trừ âm | `SV.nghiemThu`, `moLaiNghiemThu` | `kichBan/KPI.test.js › [KPI-C-17]` | DAT |
| KPI-C-18 | `hr` | Báo cáo xếp loại (`GET /phieuDanhGiaKPI/baoCao`): thiếu `kyDanhGiaId` → 400; kỳ không tồn tại → 404; tính đúng `diemTrungBinh` và phân bố `theoXepLoai` | Đúng số liệu tổng hợp | `SV.layBaoCao`; KB-516..518 | `kichBan/KPI.test.js › [KPI-C-18]` | DAT |
| KPI-C-19 | `hr` | Tham số sai kiểu / vượt biên (`id=abc`, `id=999999999999`, `trangThai=LA`, `xepLoaiChung=Z`) | Trả 400/404, không bao giờ 500 | `kpiController`, `utils/thamSoTruyVan.js` | `kichBan/KPI.test.js › [KPI-C-19]` | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| KPI-D-01 | HR → nhanVien → quanLy | HR mở kỳ, tạo phiếu → nhân viên tự chấm & gửi duyệt → quản lý trả lại → nhân viên chấm lại & gửi → quản lý nghiệm thu → mở lại nghiệm thu & chấm lại → HR đóng kỳ → xem báo cáo | `kichBan/KPI.test.js › [KPI-D-01]` | DAT |
| KPI-D-02 | HR → quanLy | Trưởng phòng con tự chấm gửi duyệt → trưởng phòng cha (`quanly`) nghiệm thu; kiểm tra chuông `KPI_CAN_NGHIEM_THU` giảm đúng | `kichBan/KPI.test.js › [KPI-D-02]` | DAT |

## E. Đối chiếu nghiệp vụ thực tế
| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|
| KPI-E-01 | Đánh giá mức độ hoàn thành công việc theo quy chế đánh giá do người sử dụng lao động ban hành (BLLĐ 2019 Điều 36 khoản 1 điểm a; `QC-LUONG.md` Điều 7) | Ngưỡng 5 mức `9 / 8 / 6.5 / 5 / 0` và hệ số thưởng `1.3 / 1.1 / 1.0 / 0.5 / 0` × `10%` lương HĐ × số tháng kỳ (`thamSoNghiepVu.js:106-121`, `tinhLuong.js:239-253`) | KHOP | C-11, C-16 | KET_LUAN |
| KPI-E-02 | Nhân viên vào làm giữa kỳ hưởng thưởng KPI theo số tháng thực tế trong kỳ (`QC-LUONG.md` Điều 7 khoản 2) | `demSoThangKy` tính từ `MAX(ngayBatDau, ngayVaoLam)` đến `ngayKetThuc` theo tháng dương lịch (`tinhLuong.js:239-247`) | KHOP | `luong.test.js` | KET_LUAN |
| KPI-E-03 | Nhân viên đang thử việc không hưởng thưởng KPI (`QC-LUONG.md` Điều 7 khoản 3) | `THAM_SO_KPI.heSoThuongThuViec = 0` (`thamSoNghiepVu.js:120`, `kpiService.js:666`) | KHOP | C-17 | KET_LUAN |
| KPI-E-04 | Tổng trọng số chỉ tiêu KPI trong phiếu thường chuẩn hóa bằng 100% | Cho phép tổng trọng số ≠ 100, tự quy đổi theo tỷ trọng thực tế `Σ(điểm×trọng số)/Σ trọng số` (`kpiRepository.js:198-203`, web cảnh báo ở `HopThoaiPhieuKpi.jsx:280-285`; Quyết định 12) | GIAN_LUOC | C-11 | KET_LUAN |
| KPI-E-05 | Phân tách trạng thái thử việc / chính thức theo thời điểm kỳ đánh giá vs thời điểm nghiệm thu | Xét `phieu.trangThaiLamViec` tại thời điểm nghiệm thu do schema không lưu lịch sử trạng thái theo ngày (`kpiService.js:666, 760-779`; Quyết định 12) | GIAN_LUOC | C-17 | KET_LUAN |
| KPI-E-06 | Thưởng KPI trả vào bảng lương tháng chứa `ngayNghiemThu`, khóa đồng bộ với bảng lương (`QC-LUONG.md` Điều 7 khoản 4) | `khoaBangLuongThangNghiemThu` + `congThuongPhatVaoPhieuNhap` (`kpiService.js:619-700`) | KHOP | C-16 | KET_LUAN |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| KPI-C-15, L1..L5 | Rà soát code KPI đợt kịch bản 5 vai trò & lỗi đọc snapshot cũ `REPEATABLE READ` (đã sửa và có test) | phiên chính + reviewer | 2026-12-22 |

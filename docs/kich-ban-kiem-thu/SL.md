# SL: Tính toán và số liệu (loại G)

Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

Mục tiêu: số liệu hệ thống tính ra phải khớp **từng đồng / từng 0,5 ngày** với kết quả tính tay.
Đáp án tính tay (số trung gian, đến đồng) ở [tinh-tay/SL-G.md](tinh-tay/SL-G.md), lập từ rà soát ngày 2026-12-23. Công chuẩn: 03/2031 = 21, 05/2031 = 21, 02/2031 = 20, 02/2032 = 15. Không tạo được đơn nghỉ năm 2031 qua API (giới hạn đặt trước), nên G-08..10 gọi thẳng `tinhSoNgayNghi` hoặc INSERT rồi sinh phiếu. Test: `backend/tests/kichBan/SL.test.js` (tháng cô lập từ 2031).
Sửa lỗi trong lượt này (người dùng duyệt 2026-12-23): (1) thuế TNCN tính trên thưởng đủ, phạt kỷ luật chỉ trừ vào thực lĩnh (`tinhLuong.tinhThueChoPhieu` nhận `phatDaApDung`, `luongRepository.layPhatKyLuatTrongThang`); (2) lương bình quân khi tháng có ≥ 2 hợp đồng không làm tròn sớm (`luongService.sinhPhieu`). Mức giảm trừ 11.000.000 và biểu 7 bậc giữ nguyên, ghi CẦN XÁC MINH trong Hạn chế đã biết.
Viết tắt: `TL` = utils/tinhLuong, `TC` = utils/tinhCong, `NN` = utils/tinhNgayNghi, `NL` = utils/ngayLe.

## G. Đối chiếu tính tay
| Mã | Nhân viên mẫu (tự tạo) | Dữ liệu đầu vào | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| SL-G-01 | Chính thức, đủ công | lương 15.000.000, phụ cấp 1.000.000, 21/21 công (03/2031) | BH 10,5% = 1.575.000 (trần 46.800.000, GIAN_LUOC); giảm trừ 15.500.000, biểu 5 bậc (quy định từ kỳ 2026, `thueTNCNTheoKy`); thuế 0; thực lĩnh 14.425.000 | `TL.tinhBaoHiem`, `TL.tinhThueTNCN`; Luật Thuế TNCN | SL.test.js › [SL-G-01] | DAT |
| SL-G-02 | Chính thức, 2 ngày nghỉ không lương + 1 ngày phép năm | như G-01 | công 19; lương 13.571.429; phụ cấp 904.762; BH đủ 1.575.000; thuế 0; thực lĩnh 12.901.191 | `TL.tinhNgayCong`; BLLĐ Điều 113 | SL.test.js › [SL-G-02] | DAT |
| SL-G-03 | Hợp đồng `THU_VIEC` | `hopdonglaodong.luongCoBan` 12.750.000 (mức 85% kiểm khi tạo hợp đồng, bảng lương không tự nhân) | BH 0; thuế theo biểu lũy tiến chung: 0 vì dưới giảm trừ (GIAN_LUOC đã chốt, không khấu trừ 10% TT111); thực lĩnh 12.750.000 | `TL.tinhBaoHiem(loaiHopDong)`; BLLĐ Điều 26 | SL.test.js › [SL-G-03] | DAT |
| SL-G-04 | Có làm thêm ngày thường, cuối tuần, ngày lễ | lương 16.800.000 (05/2031): 2 giờ thứ Ba, 4 giờ thứ Bảy, 3 giờ ngày 01/05; tiền OT 2.000.000, miễn thuế 1.100.000, thuế 21.800, thực lĩnh 17.014.200 | hệ số 150% / 200% / 300%; phần OT vượt lương ngày thường được miễn thuế | `TL.heSoLamThemCuaNgay`, `tinhLuongOtMienThue`; BLLĐ Điều 98 | SL.test.js › [SL-G-04] | DAT |
| SL-G-05 | Khen thưởng 2.000.000 + kỷ luật 500.000 cùng tháng 03/2031 | lương 20.000.000, 21 công | `thuongKPI` ròng 1.500.000; phạt **không** làm giảm thu nhập chịu thuế (quyết định 2026-12-23): thuế 220.000, thực lĩnh 19.180.000. Phần thưởng KPI theo kỳ kiểm ở G-21 | `TL.apThuongPhat`, `tinhThuongKpi`, `demSoThangKy` | | DAT |
| SL-G-06 | Vào làm 15/03/2031 | 11 công | lương 7.857.143; phụ cấp 523.810; BH đủ 1.575.000 (10 < 14 ngày, CẦN XÁC MINH); thuế 0; thực lĩnh 6.805.953 | `TL.tinhPhuCap`, `tinhNgayCong` | SL.test.js › [SL-G-06] | DAT |
| SL-G-07 | Bất kỳ | lương 13.333.333, 20 công | mỗi khoản (lương theo công, phụ cấp, BH, OT, thuế) làm tròn đến đồng rồi mới cộng; lương 12.698.412, BH 1.400.000, thuế 14.921, thực lĩnh 11.283.491; `tongChiPhiLuong` = Σ tổng thu nhập | `TL.lamTronDong` | SL.test.js › [SL-G-07] | DAT |

## G. Ranh giới thời gian
| Mã | Tình huống | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|
| SL-G-08 | Đơn nghỉ phép từ 30/12 đến 02/01 năm sau | 400, yêu cầu tách thành hai đơn | `NN`; `nghiPhepService` | SL.test.js › [SL-G-08] | DAT |
| SL-G-09 | Đơn nghỉ trùm thứ Bảy, Chủ nhật và ngày lễ (30/4–1/5, Tết âm lịch) | chỉ trừ ngày làm việc | `NN`, `NL.laNgayNghiChung`, `lichAm.js` | SL.test.js › [SL-G-09] (đơn vị) | DAT |
| SL-G-10 | Nghỉ nửa ngày (0,5) | quỹ trừ đúng 0,5, hiển thị 0,5 | `DECIMAL(4,1)` | SL.test.js › [SL-G-10] | DAT |
| SL-G-11 | Công chuẩn tháng 2 năm nhuận (2032) so với năm thường | `demNgayCongChuan` đúng số ngày làm việc | `TL.demNgayCongChuan` | SL.test.js › [SL-G-11] | DAT |
| SL-G-12 | Hợp đồng hết hạn ngày 10, hợp đồng mới có lương khác bắt đầu ngày 11 | lương tháng tính theo hai mức, chia theo ngày | `TL.tinhOtTheoHopDong`; `dongBoHopDongLuong` | SL.test.js › [SL-G-12] | DAT |
| SL-G-13 | Chấm công lúc 23:59 và 00:01 (server chạy UTC, người dùng ở giờ Việt Nam) | bản ghi rơi đúng ngày theo giờ Việt Nam | `ngayThang.js` | SL.test.js › [SL-G-13] | DAT |
| SL-G-14 | Điểm KPI với trọng số lẻ (33,33% × 3) | tổng điểm trong thang, làm tròn `DECIMAL(4,2)`, xếp loại đúng ngưỡng | `kpiService` | SL.test.js › [SL-G-14] (đơn vị) | DAT |

## G. Kịch bản mới (rà soát 2026-12-23)
| Mã | Tình huống | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|
| SL-G-15 | Lương 50.000.000 | mức đóng bị chặn ở trần 46.800.000 → BH 4.914.000 | `TL.tinhBaoHiem` | SL.test.js › [SL-G-15] | DAT |
| SL-G-16 | Nghỉ không lương ≥ 14 ngày (công ≤ 7) | BH 0 | Luật BHXH 2024 | SL.test.js › [SL-G-16] | DAT |
| SL-G-17 | Tháng chỉ có quyết định phạt vượt 30% thực trả | bị cắt ở trần 30%, có `phatBiCat` và nhật ký cảnh báo | BLLĐ Điều 102; `TL.apThuongPhat` | SL.test.js › [SL-G-17] | DAT |
| SL-G-18 | Chuyển từ thử việc sang chính thức giữa tháng | quy tắc 14 ngày tính trên đoạn chính thức; mức đóng theo lương chính thức | `luongService.js:153-155` | SL.test.js › [SL-G-18] | DAT |
| SL-G-19 | OT đang `CHO_DUYET_OT` | không được tính tiền | `luongRepository.js:321` | SL.test.js › [SL-G-19] | DAT |
| SL-G-20 | Check-out 00:30 khi bản ghi hôm qua còn mở; check-out lúc 06:01 | 00:30 → chốt 23:59 hôm qua kèm cảnh báo; 06:01 → 409 "chưa check-in" | `chamCongService.js:141-159` | SL.test.js › [SL-G-20] | DAT |
| SL-G-21 | Nhân viên thử việc có KPI xếp loại TOT | thưởng KPI 0 (`heSoThuongThuViec` = 0) | `luongService.js:48` | SL.test.js › [SL-G-21] | DAT |
| SL-G-22 | Hai đơn nửa ngày cùng ngày (một có lương, một không lương); thêm đơn thứ ba | công 0,5; đơn thứ ba → 409 | `nghiPhepService.js:438` | SL.test.js › [SL-G-22] | DAT |

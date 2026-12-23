# Tính tay SL-G (đáp án cho SL.test.js)

Lập từ rà soát code ngày 2026-12-23 (`utils/tinhLuong.js`, `config/thamSoNghiepVu.js`). Đơn vị: đồng.
Quy tắc code: `Math.round` từng khoản (lương theo công, phụ cấp, BH trên tổng 10,5%, OT, thuế). BH 8% + 1,5% + 1%, trần 46.800.000. Thuế theo kỳ tính thuế của tháng lương (`THAM_SO_LUONG.thueTNCNTheoKy`): từ 01/2026 giảm trừ bản thân 15.500.000 (NQ 110/2025/UBTVQH15), biểu 5 bậc 5/10/20/30/35% với ngưỡng 10/30/60/100 triệu (Luật Thuế TNCN 109/2025/QH15); trước 2026 giảm trừ 11.000.000, biểu 7 bậc. Các tháng 2031 dưới đây theo quy định từ 2026 (tính lại 2026-12-23).
Công chuẩn: 03/2031 = 21; 05/2031 = 21 (trừ 01/05); 02/2031 = 20; 02/2032 = 15 (Tết dự kiến 10–13, 16/02).

| Mã | Đầu vào | Số trung gian | Thực lĩnh |
|---|---|---|---|
| G-01 | 03/2031, lương 15.000.000, phụ cấp 1.000.000, 21 công | BH 1.575.000; tổng thu nhập 16.000.000; tính thuế 16.000.000 − 1.575.000 − 15.500.000 < 0; thuế 0 | 14.425.000 |
| G-02 | như G-01, 2 ngày không lương, 1 ngày phép, công 19 | lương 13.571.429; phụ cấp 904.762; BH 1.575.000; tổng thu nhập 14.476.191; tính thuế < 0; thuế 0 | 12.901.191 |
| G-03 | `THU_VIEC`, lương 12.750.000, 21 công | BH 0; tính thuế < 0; thuế 0 | 12.750.000 |
| G-04 | 05/2031, lương 16.800.000 (100.000/giờ); OT 2 giờ thứ Ba 06/05 ×1,5, 4 giờ thứ Bảy 10/05 ×2, 3 giờ 01/05 ×3 | giờ quy đổi 20; tiền OT 2.000.000; miễn thuế 1.100.000; BH 1.764.000; tổng thu nhập 18.800.000; tính thuế 18.800.000 − 1.100.000 − 1.764.000 − 15.500.000 = 436.000; thuế 21.800 | 17.014.200 |
| G-05 | 03/2031, lương 20.000.000, 21 công; khen thưởng +2.000.000, kỷ luật −500.000 | `thuongKPI` 1.500.000; tổng thu nhập 21.500.000; BH 2.100.000; tính thuế = 22.000.000 − 2.100.000 − 15.500.000 = 4.400.000; thuế 220.000 (nếu phạt trừ vào thu nhập chịu thuế sẽ là 195.000) | 19.180.000 |
| G-06 | vào làm 15/03/2031, 11 công, phụ cấp 1.000.000 | lương 7.857.143; phụ cấp 523.810; BH 1.575.000; thuế 0 | 6.805.953 |
| G-07 | lương 13.333.333, 20 công | lương 12.698.412; BH 1.400.000; tính thuế < 0; thuế 0 | 11.298.412 |
| G-12 | 03/2031, hợp đồng 12.000.000 (6 công) → hợp đồng 15.000.000 (15 công) | `luongCoBanAp` 14.142.857,14 (2 số lẻ); BH 1.485.000 | |
| G-14 | trọng số 33,33 × 3, điểm 9/8/7 | điểm 8,00, xếp loại TOT | |

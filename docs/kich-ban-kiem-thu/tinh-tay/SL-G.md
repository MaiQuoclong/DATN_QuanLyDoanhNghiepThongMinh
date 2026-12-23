# Tính tay SL-G (đáp án cho SL.test.js)

Lập từ rà soát code ngày 2026-12-23 (`utils/tinhLuong.js`, `config/thamSoNghiepVu.js`). Đơn vị: đồng.
Quy tắc code: `Math.round` từng khoản (lương theo công, phụ cấp, BH trên tổng 10,5%, OT, thuế). BH 8% + 1,5% + 1%, trần 46.800.000. Giảm trừ bản thân 11.000.000, biểu 7 bậc.
Công chuẩn: 03/2031 = 21; 05/2031 = 21 (trừ 01/05); 02/2031 = 20; 02/2032 = 15 (Tết dự kiến 10–13, 16/02).

| Mã | Đầu vào | Số trung gian | Thực lĩnh |
|---|---|---|---|
| G-01 | 03/2031, lương 15.000.000, phụ cấp 1.000.000, 21 công | BH 1.575.000; tổng thu nhập 16.000.000; tính thuế 3.425.000; thuế 171.250 | 14.253.750 |
| G-02 | như G-01, 2 ngày không lương, 1 ngày phép, công 19 | lương 13.571.429; phụ cấp 904.762; BH 1.575.000; tổng thu nhập 14.476.191; tính thuế 1.901.191; thuế 95.060 | 12.806.131 |
| G-03 | `THU_VIEC`, lương 12.750.000, 21 công | BH 0; tính thuế 1.750.000; thuế 87.500 | 12.662.500 |
| G-04 | 05/2031, lương 16.800.000 (100.000/giờ); OT 2 giờ thứ Ba 06/05 ×1,5, 4 giờ thứ Bảy 10/05 ×2, 3 giờ 01/05 ×3 | giờ quy đổi 20; tiền OT 2.000.000; miễn thuế 1.100.000; BH 1.764.000; tổng thu nhập 18.800.000; tính thuế 4.936.000; thuế 246.800 | 16.789.200 |
| G-05 | 03/2031, lương 15.000.000, 21 công; khen thưởng +2.000.000, kỷ luật −500.000 | `thuongKPI` 1.500.000; tổng thu nhập 16.500.000; BH 1.575.000; tính thuế = 17.000.000 − 1.575.000 − 11.000.000 = 4.425.000; thuế 221.250 | 14.703.750 |
| G-06 | vào làm 15/03/2031, 11 công, phụ cấp 1.000.000 | lương 7.857.143; phụ cấp 523.810; BH 1.575.000; thuế 0 | 6.805.953 |
| G-07 | lương 13.333.333, 20 công | lương 12.698.412; BH 1.400.000; tính thuế 298.412; thuế 14.921 | 11.283.491 |
| G-12 | 03/2031, hợp đồng 12.000.000 (6 công) → hợp đồng 15.000.000 (15 công) | `luongCoBanAp` 14.142.857,14 (2 số lẻ); BH 1.485.000 | |
| G-14 | trọng số 33,33 × 3, điểm 9/8/7 | điểm 8,00, xếp loại TOT | |

# Rà soát bảo vệ đồ án — Lương

- **Ngày rà soát:** 2026-12-15
- **Nhánh kiểm tra:** `feature/sua-loi-logic`
- **Hội đồng giả lập:** (1) Giảng viên phản biện khó tính, (2) Kỹ sư phần mềm Senior, (3) Chuyên viên nhân sự (HR) thực tế.
- **Tệp đã đọc đối chiếu:** `.claude/CLAUDE.md`, `docs/phan-quyen.md`, `docs/progress.md`, `database/schema.sql`, `backend/src/config/thamSoNghiepVu.js`, `backend/src/routes/luongRoutes.js`, `backend/src/services/luongService.js`, `backend/src/repositories/luongRepository.js`, `backend/src/utils/tinhLuong.js`, `frontend/src/pages/luong/TrangBangLuong.jsx`.

## Kết quả chạy lệnh xác minh thực tế
- `npm run khoiTaoCsdl --prefix backend`: **THÀNH CÔNG** (`25` bảng + `aiReadonly`).
- `npm test --prefix backend -- tests/luong.test.js tests/thuongKpiLuong.test.js tests/dongBoHopDongLuong.test.js`: **3/3 suites — 59/59 tests PASS (`29.86s`)**.

---

## 1. Lỗi & Hạn chế tìm được (`Lương`)

| # | Mức độ | File:dòng | Mô tả & Kịch bản tái hiện | Cách sửa đề xuất |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Trung bình** | `backend/src/utils/tinhLuong.js:96,108,124-140`, `backend/src/services/luongService.js:157` | **Khấu trừ kỷ luật bị trừ vào thu nhập chịu thuế TNCN (và gộp chung với thưởng KPI):** Vì schema chỉ có 1 cột `thuongKPI`, code cộng `thuongKPI` (số âm khi bị kỷ luật) thẳng vào `tongThuNhap` (`tinhLuong.js:96`), rồi `tinhThueChoPhieu` (`:108,113`) tính thuế TNCN trên `tongThuNhap` đã trừ phạt. Theo **TT 111/2013/TT-BTC**, tiền bồi thường/khấu trừ kỷ luật là khoản khấu trừ **sau thuế** (chính comment `:122` cũng ghi "tối đa 30% tiền lương thực trả sau BHXH & thuế TNCN"), không được làm giảm thuế TNCN phải nộp. **Kịch bản:** NV lương 25tr, bị kỷ luật 2tr → `tongThuNhap` bị giảm còn 23tr nên thuế TNCN tự giảm ~200k sai luật. | Trong `tinhThueChoPhieu`, khi `thuongKPI < 0` thì dùng `Math.max(0, thuongKPI)` khi cộng vào thu nhập chịu thuế TNCN (chỉ trừ tiền phạt sau thuế vào `thucLinh`), giữ nguyên `thuongKPI` lưu trong DB. |
| **2** | **Trung bình** | `backend/src/utils/tinhLuong.js:107-113`, `backend/src/services/luongService.js:314-316,502-504` | **Sửa phiếu tay hoặc cộng thêm thưởng/phạt vào bảng nháp làm lệch phần miễn thuế TNCN của OT cuối tuần / ngày lễ:** Lúc `lapPhieu` (`tinhLuong.js:150-152`), hệ thống tính đúng phần miễn thuế OT (1/3 cho 150%, 1/2 cho 200%, 2/3 cho 300%). Nhưng khi `congThuongPhatVaoPhieuNhap` (`luongService.js:315`) hoặc `suaPhieu` (`:503`) tính lại thuế, hàm không truyền `luongOtMienThue` nên rơi về ước lượng mặc định `1/3` (`heSoLamThem = 1.5`). **Kịch bản:** NV có 8h OT ngày lễ (300%, miễn thuế 2/3); sau đó có quyết định khen thưởng 500k cộng vào bảng nháp → thuế TNCN bị tính lại chỉ miễn 1/3 tiền OT, làm tăng thuế bất thường. | Trong `congThuongPhatVaoPhieuNhap` và `suaPhieu`, truy vấn lại `layChamCongTrongThang` của riêng nhân viên đó (1 dòng/tháng rất nhẹ) để tính lại `luongOtMienThue` chính xác như `lapPhieu`. |
| **3** | **Trung bình** | `backend/src/services/luongService.js:112-153,485-499`, `backend/src/repositories/luongRepository.js:210-214` | **Chưa nhất quán khi nhân viên đổi loại hợp đồng (VD `THU_VIEC` → `XAC_DINH_THOI_HAN`) giữa tháng:** `sinhPhieu` (`:115-140`) đã tính bình quân gia quyền `luongCoBanAp` & `mucPhuCapAp`, nhưng `loaiHopDong` vẫn lấy từ hợp đồng muộn nhất (`:153`) nên nếu NV mới ký chính thức từ ngày 28/tháng vẫn bị trừ đủ 10.5% BHXH cả tháng. Tương tự, khi HR sửa `soNgayCongThucTe` ở `suaPhieu` (`:485-499`), `tongPhuCap` lại tính theo `hopDong.mucPhuCap` của hợp đồng muộn nhất thay vì mức phụ cấp bình quân đã áp. | Xét quy tắc 14 ngày không đóng BHXH theo số ngày công thuộc đoạn hợp đồng chính thức (≥ 14 ngày làm việc thuộc HĐ chính thức mới đóng BHXH); trong `suaPhieu` giữ tỷ lệ phụ cấp theo bình quân hoặc tính lại theo các đoạn HĐ. |
| **4** | **Nhẹ** | `backend/src/services/luongService.js:453-507` | **HR sửa tay `thuongKPI` âm trong `suaPhieu` không kiểm tra trần khấu trừ 30%:** Dòng `505` chỉ chặn `thucLinh < 0`, không áp `tyLeKhauTruKyLuatToiDa = 0.3` như khi tự động sinh phiếu. | Thêm cảnh báo hoặc kiểm tra trần 30% khi `moi.thuongKPI < 0` trong `suaPhieu`. |
| **5** | **Nhẹ** | `backend/src/services/luongService.js:544-569` | **Báo cáo quỹ lương năm theo phòng ban (`layBaoCaoQuyLuong`) nhóm theo phòng ban hiện tại của nhân viên:** Do `phieuluongnhanvien` không lưu snapshot `phongBanId` tại kỳ lương, khi NV điều chuyển phòng ban giữa năm thì chi phí lương các tháng trước nhảy sang phòng ban mới (đã ghi chú tại `:567`). | Ghi rõ giới hạn schema trong báo cáo; khi mở rộng thực tế, thêm cột `phongBanId` snapshot vào `phieuluongnhanvien`. |

---

## 2. Điểm bất hợp lý về nghiệp vụ so với thực tế doanh nghiệp VN

1. **Thuế TNCN cho hợp đồng thử việc (`THU_VIEC`) và thiếu giảm trừ người phụ thuộc (`backend/src/config/thamSoNghiepVu.js:66-76`, `backend/src/utils/tinhLuong.js:72-82,107-114`):**
   - **Luật VN (Điều 25 khoản 1 điểm i TT 111/2013/TT-BTC):** Người lao động ký hợp đồng thử việc / dưới 3 tháng có tổng mức trả thu nhập từ **2.000.000đ/lần** trở lên phải khấu trừ **10% thuế TNCN** trước khi trả (trừ khi có bản cam kết 08/CK-TNCN), không áp biểu lũy tiến 7 bậc.
   - **Giảm trừ gia cảnh:** Ngoài giảm trừ bản thân (`11.000.000đ`, hoặc `15.500.000đ` nếu cập nhật theo Nghị quyết mới từ 2026), thực tế còn giảm trừ **người phụ thuộc** (`4.400.000đ/người/tháng`). Do `nhanvien` không có cột `soNguoiPhuThuoc`, hệ thống hiện cho HR nhập tay ghi đè `khauTruThueTNCN` ở `suaPhieu` (`luongService.js:465,501-504`) như giải pháp linh hoạt.
2. **Trần đóng BHTN khác trần đóng BHXH/BHYT và chưa tách chi phí BHXH phần doanh nghiệp đóng (`backend/src/config/thamSoNghiepVu.js:62-63`, `backend/src/utils/tinhLuong.js:63-69`):**
   - **Luật VN:** BHXH (`8%`) và BHYT (`1.5%`) có trần **20 × lương cơ sở** (`20 × 2.340.000 = 46.800.000đ`), nhưng **BHTN (`1%`)** có trần **20 × lương tối thiểu vùng** (Vùng I: `20 × 4.960.000 = 99.200.000đ`). Trong code đang áp chung 1 trần `46.800.000đ` cho cả 3 loại (`tinhLuong.js:67-68`).
   - **Chi phí doanh nghiệp (`bangtonghopluong.tongChiPhiLuong`):** Hiện lưu tổng `tongThuNhap` của người lao động (`luongService.js:163`), chưa cộng phần **BHXH/BHYT/BHTN doanh nghiệp đóng (21.5%) + Kinh phí Công đoàn (2%)** theo chuẩn kế toán tiền lương doanh nghiệp.
3. **Phụ cấp tính thuế TNCN và lương đóng BHXH chưa phân loại theo tính chất (`database/schema.sql:313`, `backend/src/utils/tinhLuong.js:67,96`):**
   - **Thực tế VN:** Phụ cấp ăn trưa/ăn giữa ca (miễn thuế TNCN tối đa `730.000đ/tháng`), phụ cấp điện thoại/xăng xe/trang phục có mức miễn thuế riêng và không phải phụ cấp nào cũng cộng vào lương đóng BHXH. Schema hiện chỉ có 1 cột tổng `mucPhuCap`, nên toàn bộ `tongPhuCap` đều chịu thuế TNCN và không cộng vào mức đóng BHXH.
4. **Chưa có nghiệp vụ Lương tháng 13, tạm ứng lương giữa tháng và chi trả qua ngân hàng (bảng kê UNC):**
   - Đã có xuất CSV bảng lương chi tiết (`xuatExcel`, `luongService.js:572-629`) nhưng chưa có file bảng kê chuyển khoản ngân hàng (kèm `soTaiKhoanNganHang`, `tenNganHang` đã có sẵn trong `nhanvien`) hay trạng thái `DA_CHI_TRA` sau `DA_DUYET`.

---

## 3. 10 câu hỏi phản biện của Hội đồng & Gợi ý trả lời từ code thật

1. **Làm sao hệ thống đảm bảo HR không tự lập bảng lương rồi tự duyệt, hoặc tự sửa phiếu lương của chính mình?**
   - *Gợi ý trả lời:* Có 3 lớp chặn: (1) Phân quyền tuyến đường: chỉ `HR` được lập/sửa/tính lại/gửi duyệt, chỉ `giamDoc` được duyệt/trả lại (`luongRoutes.js:18-30,39`); (2) Chống tự sửa phiếu: `suaPhieu` kiểm tra `banDau.nhanVienId === nguoiDung.nhanVienId` → **403** (`luongService.js:470`); (3) Chống tài khoản kiêm `HR + giamDoc` tự duyệt: `chanNguoiLapDuyet` (`luongService.js:199-206`) kiểm tra cả `bang.nguoiLapId` lẫn `daThamGiaLapBang` trong `nhatkyhethong` (đã từng lập, tính lại, sửa phiếu, gửi duyệt bảng này → **403**).
2. **Nếu HR đang lập/gửi duyệt bảng lương thì một HR khác sửa tăng lương hợp đồng của nhân viên ở tab khác — Giám đốc có vô tình duyệt bảng lương cũ không?**
   - *Gợi ý trả lời:* **Không.** Thứ nhất, `lapBang`, `tinhLaiBang` và `duyetBang` đều gọi `khoaHopDongTheoThang` (`LOCK IN SHARE MODE`) **trước mọi câu `SELECT` thường** để tránh snapshot cũ của `REPEATABLE READ` (`luongService.js:84-85,248,276,410-411`). Thứ hai, cả `guiDuyet` (`:391`) lẫn `duyetBang` (`:413`) đều gọi `chanBangCuHonHopDong` (`:334-349`): đối chiếu `lichsuhopdong` + `nhatkyhethong` sau mốc tính bảng gần nhất; nếu có hợp đồng nào thay đổi lương/phụ cấp/thời hạn, hệ thống trả **409** buộc HR bấm **"Tính lại"** trước.
3. **Khi ban hành quyết định khen thưởng/kỷ luật hoặc nghiệm thu KPI vào tháng đang có bảng lương nháp mà HR đã sửa tay vài phiếu khác, hệ thống có xóa mất phần HR đã sửa tay không?**
   - *Gợi ý trả lời:* **Không.** `congThuongPhatVaoPhieuNhap` (`luongService.js:300-320`) chỉ khóa đúng 1 phiếu của nhân viên liên quan (`khoaPhieuCuaNhanVienTrongBang`), tính ngược phần `chinhTay` của HR, cộng khoản thưởng/phạt mới, áp lại trần 30% + tính lại thuế TNCN và cập nhật lại tổng bảng lương — giữ nguyên 100% chỉnh sửa tay của HR trên toàn bộ bảng.
4. **Quy đổi số giờ chấm công trong ngày sang ngày công và hệ số làm thêm giờ (OT) trong hệ thống hoạt động thế nào?**
   - *Gợi ý trả lời:* `quyDoiGioSangCong` (`tinhLuong.js:27-33`): `< 2h` = `0` công, `2h – <6h` = `0.5` công, `>= 6h` = `1.0` công (nghỉ có lương tính `1`/`0.5` công, nghỉ không lương `0` công; tổng không vượt `ngayCongChuan` = T2–T6 trừ ngày lễ). OT tính theo Điều 98 BLLĐ 2019 tại `heSoLamThemCuaNgay` (`tinhLuong.js:6-10`): ngày thường **150%**, T7/CN **200%**, ngày lễ (kể cả rơi vào cuối tuần) **300%** — chỉ tính các bản ghi OT đã được duyệt (bỏ qua `CHO_DUYET_OT` tại `luongRepository.js:288`).
5. **Hệ thống xử lý miễn thuế TNCN cho tiền làm thêm giờ theo Thông tư 111/2013/TT-BTC thế nào?**
   - *Gợi ý trả lời:* Tại `lapPhieu` (`tinhLuong.js:150-152`), phần miễn thuế OT = `luongLamThemOT - lamTronDong(gioThucOt * donGiaGio)` (tức miễn đúng phần chênh lệch vượt 100%: miễn 50% cho OT 150%, miễn 100% cho OT 200%, miễn 200% cho OT 300%). Sau đó `tinhThueChoPhieu` trừ `mienThueOt`, `khauTruBaoHiem` và `giamTruBanThan` (`11.000.000đ`) rồi áp biểu lũy tiến 7 bậc (`5%`–`35%`).
6. **Vì sao trong `phieuluongnhanvien` không có cột `tongThuNhap` và `thucLinh`?**
   - *Gợi ý trả lời:* Tuân thủ thiết kế chuẩn hóa 3NF của `database/schema.sql`: chỉ lưu các khoản thành phần gốc (`soNgayCongThucTe`, `luongCoBan`, `luongLamThemOT`, `thuongKPI`, `tongPhuCap`, `khauTruBaoHiem`, `khauTruThueTNCN`), còn `luongTheoCong`, `tongThuNhap` và `thucLinh` luôn được tính dẫn xuất đồng nhất qua 1 hàm duy nhất `tinhChiTietPhieu` (`tinhLuong.js:87-103`) cho cả API, giao diện, báo cáo và file CSV — tránh tuyệt đối lệch dữ liệu tổng và thành phần.
7. **Nhân viên đang thử việc hoặc nghỉ không lương 15 ngày trong tháng có bị trừ bảo hiểm 10.5% không?**
   - *Gợi ý trả lời:* **Không.** `tinhBaoHiem` (`tinhLuong.js:63-69`) trả về `0` trong 2 trường hợp: (1) `loaiHopDong === 'THU_VIEC'` (thử việc không thuộc diện BHXH bắt buộc); (2) `ngayCongChuan - soNgayCong >= 14` (nghỉ không hưởng lương từ 14 ngày làm việc trở lên trong tháng theo Luật BHXH). Nếu đủ điều kiện đóng, áp `8% BHXH + 1.5% BHYT + 1% BHTN = 10.5%` với mức trần `46.800.000đ` (20 × lương cơ sở 2.340.000đ).
8. **Nhân viên có thể xem phiếu lương khi bảng lương đang ở `BAN_NHAP` hoặc `CHO_DUYET` không? Làm sao chống IDOR ở `GET /api/v1/phieuLuong/:id`?**
   - *Gợi ý trả lời:* **Không.** `layPhieuCuaToi` (`luongRepository.js:148`) lọc cứng `bl.trangThai = 'DA_DUYET'`. Ở `GET /api/v1/phieuLuong/:id` (`luongService.js:522-527`), ngoài `HR`/`giamDoc`, hệ thống chỉ trả phiếu khi `laCuaMinh && phieu.trangThaiBangLuong === 'DA_DUYET'`; mọi trường hợp khác (kể cả ID của đồng nghiệp hoặc phiếu nháp của chính mình) đều trả **404** để không lộ ID tồn tại.
9. **Vì sao nhân viên bị phạt kỷ luật rất lớn (VD 20 triệu) không bị thực lĩnh âm trên phiếu lương?**
   - *Gợi ý trả lời:* `apThuongPhat` (`tinhLuong.js:124-140`) cài đặt giới hạn Điều 102 & 127 BLLĐ 2019: tính `tranKhauTru = 30% × thucTraTruocPhat` (lương thực trả sau BHXH & thuế TNCN), cắt phần phạt vượt trần và ghi rõ `phatBiCat` vào nhật ký lập bảng (`luongService.js:161,167`) để HR theo dõi chuyển sang kỳ sau nếu cần.
10. **Nếu nhân viên đã nghỉ việc từ giữa tháng trước nhưng đến tháng này vẫn có ngày công / quyết định khen thưởng / phiếu KPI nghiệm thu thì có bị bỏ sót khi lập bảng lương không?**
    - *Gợi ý trả lời:* **Không.** `layNhanVienTinhLuong` (`luongRepository.js:216-225`) vẫn đưa nhân viên `DA_NGHI_VIEC` vào bảng lương nếu trong tháng đó họ có ít nhất 1 trong 4 nguồn: bản ghi chấm công, đơn nghỉ có lương đã duyệt, quyết định KTKL ban hành trong tháng, hoặc phiếu KPI nghiệm thu trong tháng.

---

## 4. Điểm mạnh về module Lương nên nhấn mạnh khi bảo vệ

1. **Tính toán lương minh bạch, tự động hóa toàn diện & đồng bộ chéo 5 module:**
   - Tự động tổng hợp dữ liệu từ **Hợp đồng** (chia bình quân gia quyền khi đổi HĐ giữa tháng), **Chấm công** (quy đổi công + OT 150%/200%/300% đã duyệt), **Nghỉ phép** (phân biệt có lương/không lương + quy tắc 14 ngày BHXH), **KPI** (thưởng KPI tự động theo xếp loại & số tháng thực tế trong kỳ), và **Khen thưởng - Kỷ luật** (áp trần khấu trừ 30% BLLĐ 2019).
   - Phiếu lương cá nhân hiển thị minh bạch đầy đủ `chiTietCong` (số ngày đi làm, tổng giờ, giờ OT, nghỉ có lương/không lương), tách riêng `thuongKpi`, `thuongPhatKhac` và liệt kê từng số quyết định KT/KL (`themTachThuong`, `luongService.js:55-75`).
2. **Kiểm soát nội bộ & toàn vẹn dữ liệu chuẩn Enterprise:**
   - Tách biệt 4 mắt (Segregation of Duties): người lập/sửa/gửi duyệt không bao giờ được tự duyệt (`chanNguoiLapDuyet` kiểm tra cả `nhatkyhethong`); HR không được tự sửa phiếu lương của mình.
   - Cơ chế chống duyệt bảng lương cũ hơn hợp đồng (`chanBangCuHonHopDong` + `khoaHopDongTheoThang LOCK IN SHARE MODE`) và ghi `nhatkyhethong` cho cả thao tác **xuất Excel bảng lương** (`XUAT_EXCEL_BANG_LUONG`, `luongService.js:577-584`).
   - Hỗ trợ HR ghi đè thuế TNCN (khi có giảm trừ người phụ thuộc) và tự động giữ nguyên chỉnh sửa tay khi có quyết định KTKL/KPI phát sinh thêm (`congThuongPhatVaoPhieuNhap`).
3. **Kiểm thử tự động chặt chẽ:**
   - **59/59** test PASS trên 3 suite (`luong`, `thuongKpiLuong`, `dongBoHopDongLuong`), kiểm chứng từ công thức thuế/BHXH/OT/trần 30% đến khóa đồng thời hợp đồng–lương và quy trình trả lại/tính lại bảng.

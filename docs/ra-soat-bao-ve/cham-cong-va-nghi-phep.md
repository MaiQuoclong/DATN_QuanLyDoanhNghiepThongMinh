# Rà soát bảo vệ đồ án — Chấm công & Nghỉ phép

- **Ngày rà soát:** 2026-12-15
- **Nhánh kiểm tra:** `feature/sua-loi-logic`
- **Hội đồng giả lập:** (1) Giảng viên phản biện khó tính, (2) Kỹ sư phần mềm Senior, (3) Chuyên viên nhân sự (HR) thực tế.
- **Tệp đã đọc đối chiếu:** `.claude/CLAUDE.md`, `docs/phan-quyen.md`, `docs/progress.md`, `database/schema.sql`, `backend/src/config/thamSoNghiepVu.js`, `backend/src/routes/chamCongRoutes.js`, `backend/src/routes/nghiPhepRoutes.js`, `backend/src/services/chamCongService.js`, `backend/src/services/nghiPhepService.js`, `backend/src/repositories/chamCongRepository.js`, `backend/src/repositories/nghiPhepRepository.js`, `backend/src/utils/tinhCong.js`, `backend/src/utils/tinhNgayNghi.js`, `backend/src/utils/gioiHanNghiPhep.js`, `backend/src/utils/ngayLe.js`, `frontend/src/pages/chamCong/TrangLichCong.jsx`, `TrangBangCong.jsx`, `frontend/src/pages/nghiPhep/TrangDonCuaToi.jsx`, `TrangDuyetDon.jsx`, `frontend/src/components/nghiPhep/HopThoaiTaoDon.jsx`.

## Kết quả chạy lệnh xác minh thực tế
- `npm run khoiTaoCsdl --prefix backend`: **THÀNH CÔNG** (`25` bảng + `aiReadonly`).
- `npm test --prefix backend -- tests/chamCong.test.js tests/ngayLe.test.js tests/nghiPhep.test.js tests/nghiPhepGioiHanNam.test.js tests/qaGioiHanDonNghi.test.js`: **5/5 suites — 197/197 tests PASS (`92.75s`)**.

---

## 1. Lỗi & Hạn chế tìm được (`Chấm công & Nghỉ phép`)

| # | Mức độ | File:dòng | Mô tả & Kịch bản tái hiện | Cách sửa đề xuất |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Trung bình** | `backend/src/services/chamCongService.js:80-85,129-141`, `frontend/src/pages/chamCong/TrangLichCong.jsx:67-76` | **Logic chốt ca qua đêm (00:00–06:00) không kích hoạt được từ giao diện:** `checkOut` hỗ trợ chốt bản ghi chưa có `gioRa` của ngày hôm qua khi giờ máy chủ `<= 06:00:00` (`chamCongService.js:130`), nhưng `layHomNay` (`:83`) chỉ truy vấn `ngayHomNay()` nên sau 00:00 trả về `banGhi: null`. Trên UI (`TrangLichCong.jsx:67-76`), khi `!banGhi` chỉ hiển thị nút **Check-in**, không có nút **Check-out**. **Kịch bản:** NV check-in 08:00 ngày 15, làm tăng ca tới 01:00 sáng ngày 16, mở web bấm chấm công → chỉ thấy nút Check-in của ngày 16, không thể bấm Check-out cho ca ngày 15. | Trong `layHomNay`, nếu `!banGhi && gioHienTai() <= '06:00:00'`, kiểm tra thêm bản ghi mở của ngày hôm qua và trả kèm `caQuaDemChuaChot`; UI hiển thị nút "Chốt ca hôm qua (Check-out)" khi có cờ này. |
| **2** | **Trung bình** | `backend/src/repositories/chamCongRepository.js:214-220`, `backend/src/services/nghiPhepService.js:445-450,636-646` | **Chặn nhầm đơn nghỉ phép khi nhân viên chấm công OT ngày cuối tuần ở giữa khoảng nghỉ:** `coBanGhiChamCongTrongKhoang` quét `ngayChamCong BETWEEN tuNgay AND denNgay` mà không loại trừ T7/CN/ngày lễ. **Kịch bản:** NV có chấm công OT ngày Thứ 7; sau đó tạo/duyệt đơn nghỉ phép từ Thứ 6 đến Thứ 2 (`tinhSoNgayNghi` đã bỏ qua Thứ 7 = 2 ngày làm việc) → bị chặn **409** do trùng bản ghi chấm công ngày Thứ 7. | Trong `coBanGhiChamCongTrongKhoang` (hoặc service), chỉ kiểm tra các ngày thuộc `layNgayLamViec(tuNgay, denNgay)` thay vì mọi ngày trong `BETWEEN`. |
| **3** | **Trung bình** | `frontend/src/components/nghiPhep/HopThoaiTaoDon.jsx:66-98` | **Tự tách đơn vắt năm trên Frontend chưa bao phủ 2 trường hợp biên:** (a) Nếu khoảng nghỉ kéo dài từ `2026-12-30` đến `2027-01-01`, vì `01/01` là Tết Dương lịch nên năm sau có `0` ngày làm việc → đơn 1 (`2026-12-30..2026-12-31`) tạo thành công nhưng đơn 2 (`2027-01-01..2027-01-01`) lỗi **400**; (b) Nếu chọn khoảng vắt qua ≥ 3 năm (dù hiếm) thì đơn 2 vẫn vắt năm và bị backend từ chối. | Trước khi tách, tính `demNgayLamViec` riêng cho từng năm trong khoảng `[namDau..namSau]` và chỉ gửi các đoạn có `soNgay > 0`; chặn ngay trên UI nếu vượt quá 2 năm. |
| **4** | **Trung bình** | `backend/src/services/chamCongService.js:103,147-150`, `database/schema.sql:263-286` | **Nghỉ nửa ngày (`0.5`) không phân biệt buổi Sáng/Chiều:** Do `dondexuatnghiphep` không có cột buổi, `checkIn` miễn luôn cờ `diMuon` và `checkOut` miễn cả `diMuon`/`veSom` miễn là `soGioLamThucTe >= 3.5`. **Kịch bản:** NV xin nghỉ nửa ngày nhưng đi làm `09:30–14:30` (đủ 4h sau trừ trưa `12:00–13:00`) → hệ thống vẫn ghi nhận đúng giờ, không cờ đi muộn hay về sớm. | Trong phạm vi giữ nguyên schema, ghi rõ giới hạn này trong tài liệu báo cáo; khi mở rộng thực tế, thêm cột `buoiNghi ENUM('CA_NGAY','SANG','CHIEU')` để kiểm tra mốc `08:00–12:00` / `13:00–17:00` chính xác. |
| **5** | **Nhẹ** | `backend/src/repositories/nghiPhepRepository.js:103-111`, `backend/src/services/nghiPhepService.js:294-299` | **`capQuyNam` vẫn cấp đủ phép năm cho nhân viên đang `TAM_NGHI`:** Câu SQL `layNhanVienChuaCoQuy` chỉ lọc `trangThaiLamViec <> 'DA_NGHI_VIEC'`, nên NV nghỉ không lương/thai sản dài hạn vẫn nhận đủ 12 ngày phép năm (HR phải tự vào sửa tay). | Cho phép lọc hoặc hiện cảnh báo danh sách NV `TAM_NGHI` khi cấp quỹ hàng loạt để HR rà soát theo Điều 65 Nghị định 145/2020/NĐ-CP. |
| **6** | **Nhẹ** | `backend/src/repositories/chamCongRepository.js:241-243`, `backend/src/services/chamCongService.js:233,273` | **Khóa toàn bảng `nhanvien` khi chốt/mở chốt công:** `SELECT id FROM nhanvien ORDER BY id FOR UPDATE` bảo đảm tuần tự tuyệt đối ở quy mô SME, nhưng ở doanh nghiệp hàng nghìn nhân viên sẽ gây nghẽn toàn bộ luồng check-in/tạo đơn trong thời gian chốt công. | Khi mở rộng quy mô lớn, tách trạng thái chốt công sang bảng `kyChotCong(thang PK, trangThai)` và chỉ khóa đúng 1 dòng kỳ chốt thay vì toàn bảng `nhanvien`. |

---

## 2. Điểm bất hợp lý về nghiệp vụ so với thực tế doanh nghiệp VN

1. **Chưa có trần giờ làm thêm (OT) theo tháng/năm và chưa hỗ trợ ca đêm (`backend/src/config/thamSoNghiepVu.js:4-11`, `backend/src/utils/tinhCong.js:21-45`):**
   - **Luật VN (Điều 107 & Điều 98 khoản 2 BLLĐ 2019):** Làm thêm giờ không quá **50% số giờ làm việc bình thường trong 1 ngày**, **40 giờ/tháng**, **200 giờ/năm** (tối đa 300 giờ với một số ngành đặc thù); làm việc ban đêm (`22:00–06:00`) được trả thêm ít nhất **30%**.
   - **Trong code:** Chỉ cấu hình 1 ca hành chính `08:00–17:00`, chưa kiểm tra cảnh báo/chặn vượt trần OT 40h/tháng hay 200h/năm, chưa có phụ cấp ca đêm.
2. **Nghỉ ốm đau dùng thâm niên công ty thay cho tổng thời gian đóng BHXH, và chưa tách nguồn chi trả BHXH (`backend/src/utils/gioiHanNghiPhep.js:6-13,31-38`, `database/schema.sql:409-420`):**
   - **Luật VN (Điều 43 Luật BHXH 41/2024/QH15):** Bậc 30 / 40 / 60 ngày ốm đau căn cứ vào **tổng thời gian đóng BHXH** (cộng dồn cả các công ty trước), không phải chỉ ngày vào công ty hiện tại; đồng thời tiền nghỉ ốm đau/thai sản do **Quỹ BHXH chi trả** (75% / 100% mức đóng BHXH), không phải doanh nghiệp trả nguyên lương.
   - **Trong code:** Đã ghi chú rõ giới hạn schema tại `thamSoNghiepVu.js:20`; cột `loainghiphep.coLuong` chỉ là boolean nên không phân biệt được "công ty trả lương" vs "BHXH chi trả".
3. **Chưa xử lý phép năm tồn cuối năm (chuyển phép sang Q1 năm sau hoặc thanh toán phép chưa nghỉ khi thôi việc):**
   - **Luật VN (Điều 113 khoản 3 BLLĐ 2019):** Người lao động thôi việc/mất việc mà chưa nghỉ hết ngày nghỉ hằng năm thì được người sử dụng lao động **thanh toán tiền lương cho những ngày chưa nghỉ**.
   - **Trong code:** Quỹ phép từng năm độc lập theo `(nhanVienId, namHieuLuc)` (`database/schema.sql:733-743`), chưa có luồng chuyển phép tồn hoặc tính tiền phép tồn vào kỳ lương cuối khi offboarding.
4. **Chấm công web chưa có ràng buộc IP nội bộ / GPS / tích hợp máy chấm công:**
   - **Thực tế doanh nghiệp VN:** Chấm công qua trình duyệt chỉ cần đăng nhập rồi bấm nút (`POST /api/v1/chamCong/checkIn`) dễ bị chấm công hộ hoặc chấm từ nhà khi chưa bật cơ chế whitelist IP văn phòng hoặc GPS geofencing (dù hệ thống đã lấy giờ máy chủ chống chỉnh đồng hồ máy khách).
5. **Danh mục ngày lễ âm lịch cấu hình tĩnh trong code (`backend/src/config/thamSoNghiepVu.js:37-47`):**
   - Mỗi năm Chính phủ/Bộ Nội vụ ban hành lịch nghỉ Tết và hoán đổi ngày làm việc khác nhau; hiện HR cần sửa file cấu hình thay vì có giao diện CRUD quản trị ngày lễ trong DB (bù lại hệ thống đã có thuật toán tính lịch âm dự kiến tự động ở `utils/ngayLe.js:27-46`).

---

## 3. 10 câu hỏi phản biện của Hội đồng & Gợi ý trả lời từ code thật

1. **Nếu nhân viên chỉnh đồng hồ máy tính về `07:55` rồi bấm Check-in thì có lừa được hệ thống không?**
   - *Gợi ý trả lời:* **Không.** Cả `checkIn` (`chamCongService.js:101`) lẫn `checkOut` (`:123`) đều hoàn toàn bỏ qua thời gian từ client, chỉ dùng `ngayHomNay()` và `gioHienTai()` của máy chủ ExpressJS (`chamCongService.js:19-22`).
2. **Tại sao phải chốt công tháng rồi mới lập được bảng lương? Hệ thống chống race condition khi nhân viên bấm check-in/tạo đơn đúng giây HR bấm chốt công thế nào?**
   - *Gợi ý trả lời:* Chốt công (`chamCongService.js:232-264`) khóa tuần tự toàn bộ `nhanvien` theo `id` tăng dần (`khoaTatCaNhanVien`, `chamCongRepository.js:241-243`), còn mọi luồng ghi (`checkIn`, `checkOut`, `taoYeuCau`, `duyetYeuCau`, `taoDon`, `duyetDon`) đều khóa dòng `nhanvien` của người đó trước (`khoaNhanVienTonTai`). Nhờ thứ tự khóa nhất quán, hai luồng luôn chạy tuần tự — không bao giờ có bản ghi lọt vào tháng vừa chốt và không bị deadlock.
3. **Tại sao trạng thái chốt công lại suy ra từ bảng `nhatkyhethong` thay vì tạo bảng riêng?**
   - *Gợi ý trả lời:* Do tuân thủ ràng buộc giữ nguyên `database/schema.sql` 25 bảng gốc. Hệ thống dùng hành động mới nhất (`MAX(id)`) giữa `CHOT_CONG_THANG` và `MO_CHOT_CONG_THANG` theo tiền tố `YYYY-MM` (`chamCongRepository.js:154-186`) kết hợp hằng số chung `mauNhatKy.js`. Khi mở chốt công (`moChotCong:269-285`), hệ thống khóa `bangtonghopluong FOR UPDATE` và chặn nếu tháng đó đã có bảng lương (bắt buộc xóa bảng lương nháp trước).
4. **Chuỗi duyệt đơn nghỉ phép hoạt động thế nào khi trưởng phòng đang tạm nghỉ, bị miễn nhiệm, hoặc đơn của chính trưởng phòng / Giám đốc?**
   - *Gợi ý trả lời:* Hàm `xacDinhNguoiDuyet` (`nghiPhepService.js:76-101`) kiểm tra 3 tầng: (1) đơn dài hơn `5` ngày (`soNgayChuyenGiamDoc`) đi thẳng `GIAM_DOC`; (2) ngược lại tìm trưởng bộ phận hiện tại, nếu không có trưởng / chính là người gửi / trưởng không có vai trò `quanLy` / trưởng đang `TAM_NGHI` hoặc `DA_NGHI_VIEC` / phòng ngừng hoạt động thì tự leo lên `phongBanChaId` (có `Set daDi` chống vòng lặp); (3) hết cây chuyển `GIAM_DOC`. Riêng trường hợp đơn của Giám đốc khi công ty **không còn Giám đốc hoạt động nào khác**, `kemQuyenTuDuyet` (`:145-149`) cho phép tự duyệt và ghi rõ `(tự duyệt: không còn giám đốc khác)` vào `nhatkyhethong` (`:663`) để không bị dead-end chốt công.
5. **Nếu nhân viên còn 3 ngày phép nhưng gửi liên tiếp 2 đơn nghỉ 2 ngày cùng lúc (trước khi đơn nào được duyệt) thì có vượt quỹ không?**
   - *Gợi ý trả lời:* **Không.** Trong transaction của `taoDon`, hệ thống khóa dòng `nhanvien` + `quyngayphep FOR UPDATE` (`nghiPhepService.js:416,456`), sau đó tính `conLai = tongSoNgayPhep - soNgayDaNghi - demNgayChoDuyetTrongNam` (`:458-460`). Đơn thứ nhất đã "giữ chỗ" 2 ngày `CHO_DUYET`, nên đơn thứ hai chỉ thấy còn 1 ngày và bị chặn **409**.
6. **Xử lý xung đột giữa Chấm công và Nghỉ phép trong cùng 1 ngày thế nào?**
   - *Gợi ý trả lời:* Chặn 2 chiều: (1) Đã có đơn nghỉ cả ngày (hoặc 2 đơn 0.5 ngày) `DA_DUYET` thì chặn `checkIn` (`chamCongService.js:93-98`) và chặn `taoYeuCau`/`duyetYeuCau` điều chỉnh công (`:408-412,514-521`); (2) Đã có bản ghi chấm công thì chặn tạo/duyệt đơn nghỉ cả ngày hoặc đơn 0.5 ngày thứ hai (`nghiPhepService.js:445-450,628-646`); (3) Nghỉ nửa ngày (`0.5`) vẫn cho phép đi làm nửa ngày còn lại.
7. **Làm thêm giờ (OT) có tự động cộng vào lương ngay khi check-out không?**
   - *Gợi ý trả lời:* **Không** (chống nhân viên ngồi lại văn phòng không làm việc để ăn lương OT). Khi `soGioLamThemOT > 0` (sau 17:00 từ 30 phút trở lên hoặc làm T7/CN/Lễ), `checkOut` (`chamCongService.js:151`), `xuLyThieuCheckOut` (`:320`) và `duyetYeuCau` (`:533`) đều đặt trạng thái `CHO_DUYET_OT`. Quản lý phòng hoặc Giám đốc phải duyệt tại `POST /api/v1/chamCong/:id/duyetOt` (`:339-374`, cấm tự duyệt); nếu từ chối thì `soGioLamThemOT` bị đặt về `0`. Chốt công tháng cũng chặn nếu còn bản ghi `CHO_DUYET_OT` (`:259-262`).
8. **Nếu nhân viên nghỉ việc giữa tháng mà trước đó có 1 ngày quên check-out thì có làm kẹt chốt công cả công ty không?**
   - *Gợi ý trả lời:* **Không bị dead-end.** HR có chức năng riêng `POST /api/v1/chamCong/:id/xuLyThieuCheckOut` (`chamCongService.js:288-336`, cấm HR tự xử lý cho chính mình) để chốt giờ ra hộ nhân viên hoặc đánh dấu không hợp lệ (`0` giờ công), kèm lý do ghi vào `nhatkyhethong` (`XU_LY_THIEU_CHECK_OUT`).
9. **Đơn nghỉ đã được duyệt rồi nhưng nhân viên đổi kế hoạch đi làm lại thì xử lý sao?**
   - *Gợi ý trả lời:* Dùng `POST /api/v1/donNghiPhep/:id/huyDaDuyet` (`nghiPhepService.js:701-765`): chỉ cho phép khi tháng chưa chốt công, bắt buộc lý do 5–500 ký tự, không tự hủy đơn của mình; `HR`/`giamDoc` hủy được mọi đơn, `quanLy` chỉ hủy được đơn do chính mình duyệt (`duocHuyDonDaDuyet:113-118`). Nếu loại nghỉ trừ quỹ phép năm, hệ thống tự động hoàn lại `soNgayDaNghi` trong cùng transaction (`:743`).
10. **Hệ thống tính ngày lễ và nghỉ bù (khi lễ rơi T7/CN) như thế nào cho các năm tương lai?**
    - *Gợi ý trả lời:* `utils/ngayLe.js:57-69` tự động tính nghỉ bù cho 4 lễ dương lịch cố định (`01-01`, `30-04`, `01-05`, `02-09`) theo 2 lượt (thêm lễ ngày thường trước rồi mới tìm ngày bù để 30/4 trùng CN không bù đè lên 01/5). Với lễ âm lịch (Tết 5 ngày, Giỗ Tổ 10/3 ÂL), nếu năm đã khai báo trong `THAM_SO_NGAY_LE.theoNam` thì dùng lịch chính thức, chưa khai báo thì tự tính dự kiến từ `utils/lichAm.js` (`ngayLe.js:27-46`). Ngoài ra `laNgayLeBaoGomCuoiTuan` (`:77-83`) nhận diện cả ngày lễ gốc rơi cuối tuần để tính đúng hệ số OT **300%** theo Điều 98 BLLĐ 2019.

---

## 4. Điểm mạnh về Chấm công & Nghỉ phép nên nhấn mạnh khi bảo vệ

1. **Thiết kế đồng bộ & chống lỗi thực tế ở mức production:**
   - Giờ chấm công lấy 100% từ máy chủ; khóa `FOR UPDATE` theo thứ tự chặt chẽ (`nhanvien -> loainghiphep -> dondexuatnghiphep -> quyngayphep / banghichamcong`) chống race condition chốt công, chống vượt quỹ phép khi gửi đồng thời nhiều đơn, và tự retry tối đa 3 lần khi gặp `ER_DUP_ENTRY` / `ER_LOCK_DEADLOCK` (`nghiPhepService.js:356-365`).
   - Chặn 4 điều kiện tồn đọng trước khi chốt công tháng (điều chỉnh công chờ duyệt, đơn nghỉ chờ duyệt, thiếu check-out, OT chờ duyệt) kèm cơ chế mở chốt công an toàn (chặn nếu đã có bảng lương) và xử lý thiếu check-out chống dead-end.
2. **Nghiệp vụ bám sát Bộ luật Lao động 2019 & Luật BHXH 41/2024/QH15:**
   - Tự tính quỹ phép năm prorate theo ngày vào làm + cộng thâm niên 5 năm/ngày (`tinhNgayNghi.js:50-67`).
   - Tự tính hạn mức nghỉ ốm đau theo bậc thâm niên 30/40/60 ngày/năm (`gioiHanNghiPhep.js:31-38`), tách biệt loại nghỉ theo sự kiện (`KET_HON`, `VIEC_TANG`, `THAI_SAN`) và hiển thị hạn mức còn lại ngay cho người duyệt (`GET /donNghiPhep/:id/hanMuc`).
   - Chuỗi duyệt động leo cây phòng ban + cơ chế hủy đơn đã duyệt hoàn quỹ phép + tự động tính ngày lễ âm lịch & nghỉ bù 2 lượt.
3. **Chất lượng kiểm thử tự động xuất sắc:**
   - **197/197** test PASS trên 5 suite chuyên sâu (`chamCong`, `ngayLe`, `nghiPhep`, `nghiPhepGioiHanNam`, `qaGioiHanDonNghi`), bao phủ cả concurrency, deadlock retry, chuỗi duyệt leo cây, hủy đơn hoàn quỹ và lịch âm nhiều năm.

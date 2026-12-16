# Rà soát bảo vệ đồ án — KPI & Khen thưởng / Kỷ luật

- **Ngày rà soát:** 2026-12-15
- **Nhánh kiểm tra:** `feature/sua-loi-logic`
- **Hội đồng giả lập:** (1) Giảng viên phản biện khó tính, (2) Kỹ sư phần mềm Senior, (3) Chuyên viên nhân sự (HR) thực tế.
- **Tệp đã đọc đối chiếu:** `.claude/CLAUDE.md`, `docs/phan-quyen.md`, `docs/progress.md`, `database/schema.sql`, `backend/src/config/thamSoNghiepVu.js`, `backend/src/routes/kpiRoutes.js`, `backend/src/routes/khenThuongKyLuatRoutes.js`, `backend/src/services/kpiService.js`, `backend/src/services/khenThuongKyLuatService.js`, `backend/src/repositories/kpiRepository.js`.

## Kết quả chạy lệnh xác minh thực tế
- `npm run khoiTaoCsdl --prefix backend`: **THÀNH CÔNG** (`25` bảng + `aiReadonly`).
- `npm test --prefix backend -- tests/kpi.test.js tests/khenThuongKyLuat.test.js`: **2/2 suites — 108/108 tests PASS (`31.41s`)**.

---

## 1. Lỗi & Hạn chế tìm được (`KPI & Khen thưởng / Kỷ luật`)

| # | Mức độ | File:dòng | Mô tả & Kịch bản tái hiện | Cách sửa đề xuất |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Trung bình** | `backend/src/services/khenThuongKyLuatService.js:280-290` | **Optimistic locking `ngayCapNhat` dùng kiểu `DATETIME` độ phân giải 1 giây (`database/schema.sql:234`):** `kyDeXuat` so sánh `String(banDaXem) !== String(dx.ngayCapNhat)` để chặn Giám đốc ký nhầm nội dung HR vừa sửa. **Kịch bản:** Nếu HR gọi `trinhKy` sửa số tiền thưởng và Giám đốc bấm `kyDeXuat` trong **cùng 1 giây**, `ngayCapNhat` không đổi và kiểm tra phiên bản bị vượt qua. | So sánh thêm hash (SHA-256) của `{ loaiDeXuat, tieuDe, lyDo, soTienDeXuat }` hoặc dùng `DATETIME(3)` nếu được phép đổi schema; không cần đổi schema thì truyền thêm `soTienDaXem` / `banHash` khi ký. |
| **2** | **Trung bình** | `backend/src/services/kpiService.js:615-684` | **Thiếu cơ chế hoàn tác/mở lại phiếu KPI khi Quản lý nghiệm thu nhầm:** Khác với KTKL có `huyQuyetDinh` khi bảng lương tháng chưa khóa (`khenThuongKyLuatService.js:536`), KPI không có thao tác mở lại phiếu `DA_DUYET` ngay cả khi kỳ đang mở và bảng lương tháng nghiệm thu chưa lập/còn nháp. **Kịch bản:** Quản lý gõ nhầm điểm `1.0` thay vì `10.0` rồi bấm Nghiệm thu → không thể sửa lại trên giao diện, thưởng KPI sai vĩnh viễn. | Bổ sung API `POST /api/v1/phieuDanhGiaKPI/:id/moLaiNghiemThu` (cho cấp trên/GĐ khi kỳ `DANG_MO` và bảng lương tháng `ngayNghiemThu` chưa khóa), đồng bộ trừ lại thưởng KPI nếu có bảng nháp. |
| **3** | **Trung bình** | `backend/src/services/khenThuongKyLuatService.js:563-564` | **`huyQuyetDinh` xóa cứng bản ghi `quyetdinhkhenthuongkyluat`:** Do schema không có cột `trangThai`, hủy quyết định chạy `DELETE` (`:564`). **Kịch bản:** Giám đốc hủy `QD2026-0005` (số mới nhất của năm) rồi ký quyết định mới → `laySoQuyetDinhTiepTheo` sinh lại đúng mã `QD2026-0005` cho nhân viên khác, gây trùng số văn bản trong hồ sơ đối chiếu. | Nếu giữ nguyên schema, lấy `MAX` số quyết định từ cả bảng `quyetdinhkhenthuongkyluat` lẫn nhật ký `HUY_QUYET_DINH_KTKL` để không bao giờ cấp trùng số đã hủy. |
| **4** | **Trung bình** | `backend/src/services/kpiService.js:480-513` | **Không thể thêm/bớt chỉ tiêu riêng trên từng phiếu KPI nháp và không bắt buộc tổng trọng số = 100%:** `suaPhieu` chỉ cho sửa `mucTieu` và `trongSo` trên các dòng đã chép từ lúc tạo phiếu. Nếu HR bổ sung chỉ tiêu mới cho vị trí sau khi đã tạo phiếu hàng loạt thì buộc phải xóa phiếu nháp tạo lại (mất công nhân viên đã tự chấm nháp). | Bổ sung endpoint thêm/xóa dòng `chitietdanhgiakpi` trên phiếu `BAN_NHAP` và hiển thị cảnh báo tổng trọng số trên UI (dù công thức bình quân gia quyền vẫn đúng). |
| **5** | **Nhẹ** | `backend/src/services/khenThuongKyLuatService.js:318,527,584` | **Ghi thẳng số tiền thưởng/phạt (`soTien`) vào `nhatkyhethong`:** `Admin` (người được xem `nhatkyhethong`) có thể đọc được số tiền thưởng/phạt cụ thể của từng nhân viên — không nhất quán với `hopDongService.js:306-307` vốn cố ý ẩn số tiền lương khỏi nhật ký hệ thống. | Chỉ ghi mã quyết định, loại quyết định và mã nhân viên vào `nhatkyhethong` (giữ số tiền trong bảng nghiệp vụ). |
| **6** | **Nhẹ** | `backend/src/services/kpiService.js:141-150` | **`moLaiKy` không cảnh báo/giới hạn với kỳ quá khứ đã hoàn tất:** HR có thể mở lại kỳ đánh giá của năm trước rồi tạo/nghiệm thu thêm phiếu mới, khiến thưởng KPI của kỳ năm cũ được cộng vào bảng lương tháng hiện tại. | Thêm kiểm tra hoặc cảnh báo xác nhận khi mở lại kỳ đã kết thúc quá N tháng. |

---

## 2. Điểm bất hợp lý về nghiệp vụ so với thực tế doanh nghiệp VN

1. **Phạt tiền trong quyết định Kỷ luật lao động (`backend/src/services/khenThuongKyLuatService.js:122,444,470`):**
   - **Luật VN (Điều 124 & Điều 127 khoản 2 BLLĐ 2019):** **Nghiêm cấm dùng hình thức phạt tiền, cắt lương thay việc xử lý kỷ luật lao động.** 4 hình thức kỷ luật hợp pháp duy nhất là: Khiển trách, Kéo dài thời hạn nâng lương (≤ 6 tháng), Cách chức, Sa thải. Việc khấu trừ tối đa 30% tiền lương thực trả (Điều 102 BLLĐ 2019) chỉ áp dụng cho **bồi thường thiệt hại tài sản** (Điều 129), không áp dụng cho phạt vi phạm nội quy.
   - **Trong code:** Hệ thống đã cài đúng trần 30% (`tinhLuong.js:134`) + cảnh báo sớm (`khenThuongKyLuatService.js:496-504`) và cấm kỷ luật người `TAM_NGHI` (Điều 122 BLLĐ 2019, `:20-28`). Khi bảo vệ, cần giải thích rõ cột `soTien` của `KY_LUAT` đại diện cho khoản **bồi thường thiệt hại theo Điều 102 & 129 BLLĐ 2019**, còn kỷ luật hành chính thuần thì nhập `soTien = 0`.
2. **Thiếu thời hiệu và biên bản họp xử lý kỷ luật (Điều 122 & 123 BLLĐ 2019):**
   - Luật VN quy định thời hiệu xử lý kỷ luật tối đa 6 tháng (12 tháng với hành vi tài chính/bí mật kinh doanh), bắt buộc có phiên họp xử lý kỷ luật với sự tham gia của tổ chức đại diện người lao động và cấm kỷ luật lao động nữ mang thai/nuôi con dưới 12 tháng. Hệ thống chưa có trường đính kèm biên bản họp hoặc kiểm tra thời hiệu vi phạm.
3. **Cách tính số tháng hưởng thưởng KPI làm tròn lên nguyên tháng dương lịch (`backend/src/utils/tinhLuong.js:166-172`):**
   - `demSoThangKy` tính `(n2 - n1) * 12 + (t2 - t1) + 1` từ `MAX(ngayBatDau, ngayVaoLam)` → nhân viên vào làm ngày `28/10` trong kỳ Quý 4 (`01/10–31/12`) vẫn được tính đủ **3 tháng** thưởng KPI như người làm từ `01/10` (thay vì prorate theo ngày làm việc hoặc quy tắc ≥ 50% tháng như quỹ phép năm).
4. **Chưa có quy trình hiệu chuẩn điểm KPI (Calibration) và khiếu nại đánh giá:**
   - Doanh nghiệp thực tế thường có bước rà soát phân bổ xếp loại (Bell curve / Calibration) giữa các phòng ban trước khi chốt thưởng KPI, và cho phép nhân viên gửi ý kiến phản hồi nếu không đồng ý với điểm nghiệm thu.

---

## 3. 10 câu hỏi phản biện của Hội đồng & Gợi ý trả lời từ code thật

1. **Làm sao hệ thống đảm bảo không ai tự đánh giá KPI hoặc tự thưởng cho chính mình?**
   - *Gợi ý trả lời:* Chặn ở mọi điểm vào: (1) `taoPhieu` / `taoPhieuHangLoat` bỏ qua `nhanVienId === nguoiDung.nhanVienId` (`kpiService.js:388,441`), `suaPhieu`/`xoaPhieu` chặn chính chủ (`:299`); (2) `nghiemThu` / `traLai` kiểm tra `phieu.nhanVienId === nguoiDung.nhanVienId` → **403** (`:281,587`); (3) KTKL: cấm đề xuất cho chính mình (`khenThuongKyLuatService.js:112`), cấm HR tự xử lý đề xuất về mình (`:202,347`), cấm Giám đốc tự ký/tự lập/tự hủy quyết định về mình (`:212,422,518,550`) và cấm trình chính mình ký (`:428`).
2. **Với phòng ban phân cấp cha–con (VD Phòng Kỹ thuật → Nhóm Phát triển), ai là người nghiệm thu phiếu KPI của Trưởng Nhóm Phát triển?**
   - *Gợi ý trả lời:* Hàm `duocNghiemThu` (`kpiService.js:280-287`) xử lý chính xác trường hợp này: Quản lý phòng ban cha (`Phòng Kỹ thuật`) có `phamViQuanLy` bao gồm cả `Nhóm Phát triển`, trong khi `phongTrucTiepIds` chỉ chứa `Phòng Kỹ thuật` → `laTruongBoPhan === true` và `!phongTrucTiepIds.includes(phieu.phongBanId)` → Trưởng phòng cha nghiệm thu được Trưởng phòng con (và Ban Giám đốc nghiệm thu được mọi trưởng phòng cấp cao nhất).
3. **Tại sao Ban Giám đốc không có phiếu đánh giá KPI trong hệ thống?**
   - *Gợi ý trả lời:* `kiemTraNhanVienDuocDanhGia` (`kpiService.js:396-398`) chủ động chặn tạo phiếu cho `giamDoc` vì Giám đốc là cấp nghiệm thu cao nhất trong hệ thống nội bộ (không có Hội đồng quản trị trên hệ thống để nghiệm thu, tránh phiếu kẹt `CHO_DUYET` mãi không đóng được kỳ).
4. **Nếu Quản lý nghiệm thu KPI đúng vào lúc HR đang bấm Đóng kỳ đánh giá thì có bị treo phiếu hoặc sai trạng thái không?**
   - *Gợi ý trả lời:* **Không.** `dongKy` khóa kỳ bằng `FOR UPDATE` (`kpiService.js:130`, `kpiRepository.js:42-48`) và chặn đóng kỳ nếu còn phiếu `CHO_DUYET` (`:133-134`); còn mọi thao tác trên phiếu (`taoPhieu`, `tuCham`, `guiDuyet`, `nghiemThu`, `traLai`) đều khóa kỳ bằng `LOCK IN SHARE MODE` (`:360,408,434`) trước khi khóa phiếu. Hai luồng chạy tuần tự hoàn toàn.
5. **Điểm tổng KPI được tính ở JavaScript hay SQL? Làm sao tránh lệch xếp loại do sai số số thực?**
   - *Gợi ý trả lời:* `nghiemThu` (`kpiService.js:627-630`) cập nhật `diemNghiemThu` vào `chitietdanhgiakpi` trước rồi đọc lại `diemTong` do **SQL `DECIMAL` tính trực tiếp** (`SUM(diemNghiemThu * trongSo) / SUM(trongSo)`) để tra `xepLoaiTheoDiem` (`:63-65`: `≥9 XUAT_SAC`, `≥8 TOT`, `≥6.5 KHA`, `≥5 TRUNG_BINH`, `<5 YEU`) — đảm bảo điểm hiển thị và xếp loại khớp tuyệt đối 100%, không bao giờ lệch vì IEEE-754.
6. **Quy trình Khen thưởng / Kỷ luật có luồng phê duyệt bao nhiêu bước? Nếu HR chỉnh sửa số tiền trong lúc Giám đốc đang mở màn hình chuẩn bị ký thì sao?**
   - *Gợi ý trả lời:* Luồng chuẩn 3 bước: (1) Quản lý/GĐ tạo đề xuất `CHO_DUYET`; (2) HR thẩm định, có thể chỉnh nội dung (nội dung gốc được lưu vào `nhatkyhethong:261-268`) rồi trình Giám đốc ký → `CHO_KY` (HR lập trực tiếp cũng bắt buộc trình Giám đốc ký, không tự ký được); (3) Giám đốc ký ban hành quyết định → `DA_DUYET` (hoặc trả lại/từ chối). Khi ký, `kyDeXuat` (`khenThuongKyLuatService.js:285-290`) bắt buộc gửi kèm `ngayCapNhat` của phiên bản Giám đốc đã đọc — nếu HR vừa sửa thì trả **409** buộc tải lại trước khi ký.
7. **Quyết định Khen thưởng / Kỷ luật và Nghiệm thu KPI đồng bộ sang Bảng lương thế nào để tránh deadlock?**
   - *Gợi ý trả lời:* Cả `nghiemThu` (`kpiService.js:618`), `ghiQuyetDinh` (`khenThuongKyLuatService.js:455`) và `huyQuyetDinh` (`:543`) đều tuân thủ đúng thứ tự khóa của `luongService`: **khóa `bangtonghopluong` (`FOR UPDATE`) TRƯỚC** rồi mới khóa bảng nghiệp vụ (`phieudanhgiakpi` / `quyetdinhkhenthuongkyluat`). Nếu bảng lương tháng đó đã `CHO_DUYET`/`DA_DUYET` → chặn **409**; nếu đang `BAN_NHAP` → gọi `luongService.congThuongPhatVaoPhieuNhap` cộng/trừ đúng 1 phiếu liên quan, giữ nguyên chỉnh sửa tay của HR.
8. **Nếu Giám đốc A đã ký 1 quyết định khen thưởng nhưng sau đó Giám đốc A nghỉ việc hoặc bị khóa tài khoản, rồi phát hiện quyết định bị ký nhầm thì có hủy được không?**
   - *Gợi ý trả lời:* **Có.** `huyQuyetDinh` (`khenThuongKyLuatService.js:554-561`) ưu tiên chỉ cho chính Giám đốc đã ký hủy; nhưng nếu người ký ban đầu không còn vai trò `giamDoc` / đã nghỉ việc / bị khóa tài khoản, hệ thống tự cho phép Giám đốc đang hoạt động khác hủy thay (trừ quyết định về chính mình), đồng thời hoàn lại tiền trên bảng lương nháp nếu có và gỡ liên kết đề xuất về `CHO_DUYET`.
9. **Hệ thống xử lý quy định Điều 122 BLLĐ 2019 với nhân viên đang tạm nghỉ (`TAM_NGHI`) trong module KTKL thế nào?**
   - *Gợi ý trả lời:* `kiemTraTrangThaiNhanVienKtkl` (`khenThuongKyLuatService.js:21-28`) phân biệt rõ 2 loại: **Khen thưởng (`KHEN_THUONG`)** vẫn cho phép với nhân viên đang `TAM_NGHI` (VD thưởng sáng kiến/thành tích khi đang nghỉ thai sản), nhưng **Kỷ luật (`KY_LUAT`)** bị chặn cứng **409** với nhân viên `TAM_NGHI`, và cả 2 đều bị chặn với nhân viên `DA_NGHI_VIEC`.
10. **Thưởng KPI của nhân viên đang thử việc (`THU_VIEC`) và nhân viên vào làm giữa kỳ được tính thế nào?**
    - *Gợi ý trả lời:* `thamSoNghiepVu.js:95` cấu hình `heSoThuongThuViec = 0` (thử việc vẫn được đánh giá KPI để xét lên chính thức nhưng không hưởng thưởng KPI, đổi sang `1` nếu công ty thay đổi chính sách). Nhân viên chính thức vào làm giữa kỳ được tính theo `demSoThangKy(ngayBatDau, ngayKetThuc, ngayVaoLam)` (`tinhLuong.js:166-172`), nhân với `heSoThuong[xepLoai]` (`1.3 / 1.1 / 1.0 / 0.5 / 0`) × `10%` lương cơ bản hợp đồng.

---

## 4. Điểm mạnh về KPI & Khen thưởng / Kỷ luật nên nhấn mạnh khi bảo vệ

1. **Vòng đời nghiệp vụ chặt chẽ, kiểm soát phân quyền và chống xung đột lợi ích toàn diện:**
   - **KPI:** Quy trình khép kín Mở kỳ → Định nghĩa chỉ tiêu (chung + theo vị trí) → Tạo phiếu hàng loạt → Nhân viên tự chấm → Quản lý/Trưởng phòng cha/Giám đốc nghiệm thu (có trả lại kèm lý do) → Tự động cộng thưởng KPI vào bảng lương.
   - **KTKL:** Tách bạch 3 vai trò Đề xuất (`quanLy`/`giamDoc`) → Thẩm định & trình ký (`HR`, lưu nội dung gốc khi chỉnh sửa) → Ký ban hành (`giamDoc`, có optimistic locking chống ký nội dung chưa xem, có trả lại/thu hồi/hủy quyết định khi bảng lương chưa khóa).
2. **Đồng bộ thời gian thực sang Bảng lương an toàn concurrency:**
   - Tuân thủ thứ tự khóa thống nhất `bangtonghopluong -> phieudanhgiakpi / quyetdinhkhenthuongkyluat` chống deadlock; tự động cộng/trừ vào đúng phiếu lương nháp mà vẫn bảo toàn chỉnh sửa tay của HR; cảnh báo sớm khi NV chưa có hợp đồng hiệu lực trong tháng hoặc phạt vượt trần 30% BLLĐ 2019.
   - Tách riêng nhật ký `TINH_LAI_BANG_LUONG_KPI` / `TINH_LAI_BANG_LUONG_KTKL` (`khenThuongKyLuatService.js:473-476`) để việc Giám đốc ký quyết định KTKL hay nghiệm thu KPI không bị tính nhầm là "tham gia lập bảng lương" (vẫn giữ nguyên quyền duyệt bảng lương tháng đó).
3. **Chất lượng kiểm thử cao:**
   - **108/108** test PASS trên 2 suite (`kpi.test.js`, `khenThuongKyLuat.test.js`), bao phủ cả phân cấp cha–con nghiệm thu trưởng phòng con, khóa đóng kỳ đồng thời, optimistic locking trình ký, hủy quyết định hoàn lương và quy tắc Điều 122 BLLĐ 2019.

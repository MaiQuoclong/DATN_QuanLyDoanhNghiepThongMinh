# Rà soát bảo vệ đồ án — Hồ sơ & Hợp đồng

- **Ngày rà soát:** 2026-12-15
- **Nhánh kiểm tra:** `feature/sua-loi-logic`
- **Hội đồng giả lập:** (1) Giảng viên phản biện khó tính, (2) Kỹ sư phần mềm Senior, (3) Chuyên viên nhân sự (HR) thực tế.
- **Tệp đã đọc đối chiếu:** `.claude/CLAUDE.md`, `docs/phan-quyen.md`, `docs/progress.md`, `database/schema.sql`, `backend/src/services/nhanVienService.js`, `backend/src/services/hopDongService.js`, `backend/src/repositories/hopDongRepository.js`, `backend/src/repositories/nhanVienRepository.js`, `frontend/src/pages/nhanSu/TrangHoSoCuaToi.jsx`, `TrangDanhSachNhanVien.jsx`, `TrangChiTietNhanVien.jsx`, `TrangHopDong.jsx`, `frontend/src/components/hopDong/HopThoaiHopDong.jsx`.

## Kết quả chạy lệnh xác minh thực tế
- `npm run khoiTaoCsdl --prefix backend`: **THÀNH CÔNG** (`25` bảng + `aiReadonly`).
- `npm test --prefix backend -- tests/nhanVien.test.js tests/nhanVienXuatExcel.test.js tests/hopDong.test.js tests/dongBoHopDongLuong.test.js`: **4/4 suites — 306/306 tests PASS (`86.37s`)**.

---

## 1. Lỗi & Hạn chế tìm được (`Hồ sơ & Hợp đồng`)

| # | Mức độ | File:dòng | Mô tả & Kịch bản tái hiện | Cách sửa đề xuất |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Trung bình** | `backend/src/services/hopDongService.js:339-351` | **`chamDutHopDong` không chặn hợp đồng đã `HET_HAN`:** Trong khi `giaHanHopDong` (`:264`) và `dieuChinhHopDong` (`:296`) đều chặn hợp đồng đã quá `ngayKetThuc` (`HET_HAN`), thì `chamDutHopDong` chỉ chặn `DA_CHAM_DUT` (`:342`). **Kịch bản:** HR gọi `POST /api/v1/hopDong/:id/chamDut` trên 1 hợp đồng đã hết hạn từ tháng trước với `ngayChamDut` lùi về quá khứ → hệ thống vẫn cho chuyển `DA_CHAM_DUT` và ghi đè `ngayKetThuc`. | Thêm kiểm tra `if (hopDong.trangThai === 'HET_HAN') throw new LoiUngDung(409, 'Hợp đồng đã hết hạn, không thể chấm dứt');` ngay sau dòng `342`. |
| **2** | **Trung bình** | `backend/src/services/hopDongService.js:197,229-238` | **`chuyenChinhThuc: true` đổi trạng thái nhân viên ngay lập tức dù hợp đồng chính thức có `ngayBatDau` ở tương lai:** `taoHopDong` cho phép `ngayBatDau` sau hôm nay tối đa 180 ngày (`:197`), nhưng dòng `229-230` lập tức cập nhật `nhanvien.trangThaiLamViec = 'CHINH_THUC'`. **Kịch bản:** HR ký trước hợp đồng chính thức cho nhân viên thử việc `NV0006` bắt đầu từ tháng sau và tích `chuyenChinhThuc: true` → ngay tháng hiện tại `NV0006` đã mang trạng thái `CHINH_THUC` (ảnh hưởng kiểm tra thưởng KPI theo `trangThaiLamViec`). | Chỉ cho phép `chuyenChinhThuc: true` khi `ngayBatDau <= ngayHomNay()` (hoặc chỉ đổi trạng thái từ ngày hợp đồng có hiệu lực). |
| **3** | **Trung bình** | `backend/src/services/nhanVienService.js:412-434` | **Tự chấm dứt hợp đồng khi cho nghỉ việc thiếu cảnh báo bảng lương bị ảnh hưởng:** `doiTrangThai` (`DA_NGHI_VIEC`) tự chấm dứt mọi HĐ hiệu lực và ghi `lichsuhopdong` + `CHAM_DUT_HOP_DONG`, nhưng không gọi `luongService.canhBaoBangLuongAnhHuong` như `hopDongService.chamDutHopDong:365`. **Kịch bản:** Tháng hiện tại đã có bảng lương nháp; HR cho nhân viên nghỉ việc giữa tháng → hợp đồng bị chấm dứt nhưng HR không nhận cảnh báo cần tính lại bảng lương nháp. | Gọi thêm `luongService.canhBaoBangLuongAnhHuong` trong khối `if (nghiViec)` và ghép vào mảng `cacCanhBao`. |
| **4** | **Nhẹ** | `backend/src/services/nhanVienService.js:358-367` | **Kiểm tra `TAM_NGHI -> THU_VIEC` phụ thuộc vào format chuỗi log:** Dòng `360` kiểm tra `lanDoiGanNhat?.chiTiet?.startsWith(...)` trên bảng `nhatkyhethong` — dễ gãy nếu sau này đổi mẫu chuỗi log ở dòng `451`. | Đưa mẫu chuỗi `DOI_TRANG_THAI_LAM_VIEC` vào `backend/src/utils/mauNhatKy.js` dùng chung giữa nơi ghi và nơi đọc. |
| **5** | **Nhẹ** | `backend/src/services/nhanVienService.js:235`, `backend/src/services/hopDongService.js:327,359` | **Phòng thủ đầu vào ở tầng service phụ thuộc tầng route:** `themNhanVien` lấy `body.trangThaiLamViec \|\| 'THU_VIEC'` không chặn `TAM_NGHI`/`DA_NGHI_VIEC` tại service; `dieuChinhHopDong:327` và `chamDutHopDong:359` gọi `lyDo.trim()` không guard `typeof === 'string'`. | Bổ sung validate ngắn tại đầu hàm service để an toàn kể cả khi gọi trực tiếp từ script/service khác. |
| **6** | **Nhẹ** | `frontend/src/pages/nhanSu/TrangHopDong.jsx:26` | **Hardcode `SO_NGAY_CANH_BAO = 30` ở màn Hợp đồng** trong khi `TrangTongQuan.jsx:553` đọc động từ `viec?.soNgayCanhBaoHopDong` của backend. | Lấy đồng nhất từ `/viecCanChuY` hoặc `GET /api/v1/thamSo`. |

---

## 2. Điểm bất hợp lý về nghiệp vụ so với thực tế doanh nghiệp VN

1. **Giới hạn thời gian thử việc chưa phân theo trình độ/chức danh (`backend/src/services/hopDongService.js:13,58-60`):**
   - **Luật VN (Điều 25 BLLĐ 2019):** Thử việc tối đa **180 ngày** CHỈ áp dụng cho **người quản lý doanh nghiệp**; trình độ cao đẳng trở lên tối đa **60 ngày**; trung cấp/công nhân kỹ thuật tối đa **30 ngày**; công việc khác tối đa **6 ngày làm việc**.
   - **Trong code:** Áp chung 1 trần `SO_NGAY_THU_VIEC_TOI_DA = 180` ngày cho mọi vị trí (`LTV`, `NVKD` cũng tạo được hợp đồng thử việc 180 ngày).
2. **Chưa chặn ký quá 2 lần hợp đồng xác định thời hạn liên tiếp (`backend/src/services/hopDongService.js:192-256`):**
   - **Luật VN (Điều 20 khoản 2 BLLĐ 2019):** Khi hết hạn hợp đồng xác định thời hạn, hai bên chỉ được ký thêm **tối đa 1 lần** hợp đồng xác định thời hạn nữa (tổng 2 lần); nếu tiếp tục làm việc phải ký `KHONG_XAC_DINH_THOI_HAN`.
   - **Trong code:** Chỉ kiểm tra thời hạn từng hợp đồng ≤ 36 tháng (`:61`), chưa đếm số hợp đồng `XAC_DINH_THOI_HAN` trước đó của cùng nhân viên.
3. **Điều chỉnh lương (phụ lục) không có ngày hiệu lực riêng (`database/schema.sql:305-321`, `backend/src/services/hopDongService.js:121,319`):**
   - **Thực tế doanh nghiệp VN:** Khi ký phụ lục tăng lương giữa năm (VD tăng lương từ 01/07 trên hợp đồng 3 năm 2024–2027), mức lương cũ vẫn áp dụng cho 01/01–30/06 và mức mới áp từ 01/07.
   - **Trong code:** Bảng `hopdonglaodong` chỉ có 1 cột `luongCoBan`, không có bảng phụ lục có `ngayHieuLuc`, nên `dieuChinhHopDong` ghi đè `luongCoBan` trên hợp đồng gốc (hệ thống đã giảm nhẹ bằng cách chỉ cảnh báo bảng lương tương lai/nháp ở `H3`, nhưng nếu lập lại bảng lương quá khứ sẽ ăn theo mức mới).
4. **Hồ sơ nhân viên thiếu 4 thông tin pháp lý bắt buộc tại VN (`database/schema.sql:496-518`):**
   - Thiếu **Số CCCD/CMND** (kèm ngày cấp, nơi cấp), **Mã số thuế cá nhân (MST)**, **Mã số sổ BHXH**, và **Số người phụ thuộc** — các trường tối thiểu để khai báo tăng/giảm BHXH điện tử (VssID/eBH) và quyết toán thuế TNCN cuối năm.
5. **Chưa có upload tệp PDF bản scan hợp đồng có chữ ký (`database/schema.sql:315`, `frontend/src/components/hopDong/HopThoaiHopDong.jsx:116-120`):**
   - `duongDanFileHopDong` hiện là trường nhập link URL/đường dẫn văn bản (đã có regex `/^(https?:\/\/|\/)/` chống XSS), chưa có luồng tải tệp trực tiếp kèm kiểm tra magic-bytes như `tailieuquyche`.

---

## 3. 10 câu hỏi phản biện của Hội đồng & Gợi ý trả lời từ code thật

1. **Làm sao đảm bảo HR không tự sửa hồ sơ hay tự nâng lương trên hợp đồng của chính mình?**
   - *Gợi ý trả lời:* Cả `nhanVienService.js:326,349,460` (`chanTuSua`) lẫn `hopDongService.js:43-48` (`kiemTraNguoiThucHien`) đều kiểm tra `nguoiDung.nhanVienId === nhanVienId` và trả **403** ngay lập tức; bắt buộc nhờ HR khác (trong `seed.sql` có `hr` và `hr2`) thực hiện. Phía giao diện cũng ẩn nút sửa/lập HĐ khi `laMinh === true` (`TrangChiTietNhanVien.jsx:143`, `HopThoaiHopDong.jsx:66`).
2. **Nếu 2 HR cùng lúc lập hợp đồng mới hoặc 1 HR gia hạn đúng lúc HR kia tạo hợp đồng mới cho cùng 1 nhân viên thì có bị chồng thời gian không?**
   - *Gợi ý trả lời:* **Không.** Cả `taoHopDong` (`hopDongService.js:203`) và `khoaVaLayHopDong` (`:85-94`) đều khóa theo đúng thứ tự `nhanvien` (`FOR UPDATE`) → `hopdonglaodong`, tuần tự hóa mọi thao tác hợp đồng của cùng 1 nhân viên trước khi chạy `chanChongLan` (`:70-75`). Ngoài ra `taoVoiThuLaiKhiTrungMa` (`:181-190`) tự retry tối đa 3 lần nếu 2 HR tạo cho 2 nhân viên khác nhau gặp trùng mã `HDyyyy-xxxx` đầu năm mới.
3. **Khi HR cho một nhân viên nghỉ việc (`DA_NGHI_VIEC`), hệ thống xử lý các dữ liệu liên quan (tài khoản, hợp đồng, đơn nghỉ, KPI, trưởng bộ phận) thế nào để không bị mồ côi dữ liệu?**
   - *Gợi ý trả lời:* Toàn bộ nằm trong 1 transaction nguyên tử tại `nhanVienService.doiTrangThai` (`:350-455`): (1) chặn nếu đang là trưởng bộ phận (`:372`, phải miễn nhiệm trước); (2) chặn nếu là vai trò cấp cao (`Admin`/`giamDoc`/`HR`) chưa thu hồi vai trò (`:374-379`) hoặc là Admin cuối cùng (`:390`); (3) tự khóa tài khoản `KHOA_TAI_KHOAN_NGHI_VIEC` (`:393-394`); (4) tự chấm dứt mọi HĐ hiệu lực + ghi `lichsuhopdong` + `CHAM_DUT_HOP_DONG` (`:407-434`); (5) tự hủy đơn nghỉ phép `CHO_DUYET` (`:436`); (6) đưa phiếu KPI `CHO_DUYET` kỳ mở về `BAN_NHAP` để không kẹt đóng kỳ công ty (`:439`); (7) trả cảnh báo số yêu cầu điều chỉnh công / đề xuất KTKL còn tồn (`:446-449`).
4. **Nếu nhân viên đã nghỉ việc quay lại làm việc (tái tuyển), tài khoản cũ có tự mở khóa không? Lỡ trước đó tài khoản bị Admin khóa vì vi phạm bảo mật thì sao?**
   - *Gợi ý trả lời:* Rất chặt chẽ! `nhanVienService.js:395-403` kiểm tra `layHanhDongGanNhat` trong `nhatkyhethong`: **chỉ tự mở khóa** nếu hành động khóa gần nhất là `KHOA_TAI_KHOAN_NGHI_VIEC` (và không thuộc vai trò cấp cao); nếu trước đó Admin chủ động khóa tay (`KHOA_TAI_KHOAN`), hệ thống giữ nguyên trạng thái `KHOA` để Admin tự xem xét mở lại (đã có test trực tiếp ở `nguoiDung.test.js:367`). Đồng thời vẫn kiểm tra định biên vị trí (`:381`) trước khi cho quay lại.
5. **Làm sao hệ thống chống nhân viên `CHINH_THUC` bị chuyển ngược về `THU_VIEC` (kể cả đi vòng qua `TAM_NGHI`)?**
   - *Gợi ý trả lời:* `nhanVienService.js:20-25` cài đặt máy trạng thái `CHUYEN_TRANG_THAI_HOP_LE` cấm `CHINH_THUC -> THU_VIEC`. Riêng đường vòng `TAM_NGHI -> THU_VIEC`, dòng `358-367` tra lại bản ghi `DOI_TRANG_THAI_LAM_VIEC` gần nhất: chỉ cho phép quay về `THU_VIEC` nếu trước khi tạm nghỉ nhân viên thực sự là `THU_VIEC`.
6. **Tại sao `hopdonglaodong.trangThai` chỉ lưu `HIEU_LUC` và `DA_CHAM_DUT` mà không có cronjob chuyển sang `HET_HAN`?**
   - *Gợi ý trả lời:* Trạng thái `HET_HAN` được **suy ra động lúc truy vấn** (`trangThai = 'HIEU_LUC' AND ngayKetThuc < CURDATE()` trong `hopDongRepository.js`) nên luôn chính xác tới từng ngày mà không sợ cronjob chết hoặc lệch múi giờ. Lịch sử hợp đồng `lichsuhopdong` vẫn lưu trạng thái gốc trong DB (`hopDongService.js:103`).
7. **Khi nhân viên đổi hợp đồng giữa tháng (VD hết thử việc 15/06, ký chính thức 16/06 với lương mới) thì bảng lương tháng đó tính thế nào?**
   - *Gợi ý trả lời:* `luongService.js:116-144` phát hiện nhân viên có ≥ 2 hợp đồng hiệu lực nối tiếp trong cùng tháng và tính `luongCoBanAp`, `mucPhuCapAp` theo **bình quân gia quyền ngày công thực tế** của từng đoạn hợp đồng, sau đó tính thưởng KPI đồng nhất theo `luongCoBanAp`.
8. **Nếu `nhanVien` cố gọi `GET /api/v1/hopDong/lichSuLuong?nhanVienId=2` để xem lịch sử tăng lương của Giám đốc thì sao?**
   - *Gợi ý trả lời:* Bị chặn IDOR ngay tại `hopDongService.js:379-384`: chỉ vai trò `HR` hoặc `giamDoc` mới được dùng tham số `nhanVienIdTruyen`; mọi vai trò khác (kể cả `quanLy`, `Admin`) bị ép về `nguoiDung.nhanVienId` của chính mình. Tương tự, `GET /api/v1/nhanVien/:id` (`nhanVienService.js:213`) và `GET /api/v1/hopDong/:id` (`hopDongService.js:170`) trả **404** ngoài phạm vi để không lộ ID tồn tại.
9. **Khi HR thêm mới nhân viên (`POST /api/v1/nhanVien`), những bảng nào bị tác động? Nếu lỗi giữa chừng có bị tạo tài khoản rác không?**
   - *Gợi ý trả lời:* Toàn bộ chạy trong **1 transaction** (`nhanVienService.js:246-283`): khóa vị trí kiểm tra định biên (`chucdanhphongban`) → kiểm tra trùng email/username → tạo `nguoidung` → gán vai trò `nhanVien` (`nguoidungvaitro`) → sinh mã `NVxxxx` và tạo `nhanvien` → tự động khởi tạo quỹ phép năm prorate BLLĐ 2019 (`quyngayphep`) → ghi 2 dòng `nhatkyhethong` (`RESET_MAT_KHAU_TAM` hạn 72h + `THEM_NHAN_VIEN`). Lỗi ở bất kỳ bước nào đều rollback toàn bộ, không bao giờ có tài khoản rác.
10. **Tại sao bảng `nhanvien` chưa có CCCD, mã số thuế, sổ BHXH? Em định mở rộng thế nào nếu triển khai thật?**
    - *Gợi ý trả lời:* Do tuân thủ ràng buộc giữ nguyên `database/schema.sql` 25 bảng thiết kế ban đầu (tập trung vào nghiệp vụ cốt lõi & tích hợp AI Agent). Nếu đưa vào vận hành thực tế tại doanh nghiệp VN, chỉ cần bổ sung migration thêm 4 cột pháp lý (`soCCCD`, `maSoThue`, `soSoBHXH`, `soNguoiPhuThuoc`) vào `nhanvien` và bảng `phuluchopdong (id, hopDongId, ngayHieuLuc, luongCoBanMoi, mucPhuCapMoi)` mà không phải thay đổi kiến trúc phân tầng hiện có.

---

## 4. Điểm mạnh về Hồ sơ & Hợp đồng nên nhấn mạnh khi bảo vệ

1. **Vòng đời nhân sự khép kín hoàn chỉnh (Onboarding → Điều chuyển → Hợp đồng → Offboarding → Tái tuyển):**
   - Onboarding 1 bước tự tạo tài khoản (hạn MK tạm 72h từ ngày vào làm) + sinh mã `NVxxxx` + tự cấp quỹ phép năm prorate theo BLLĐ 2019 (`nhanVienService.js:246-283`).
   - Offboarding nguyên tử tự khóa tài khoản, chấm dứt HĐ, hủy đơn nghỉ chờ duyệt, trả phiếu KPI về nháp và cảnh báo tồn đọng (`nhanVienService.js:405-454`).
2. **Truy vết đầy đủ (Audit Trail) & bảo vệ dữ liệu nhạy cảm chuẩn mực:**
   - Mọi thay đổi hợp đồng đều lưu ảnh chụp trước/sau vào `lichsuhopdong` (`hopDongService.js:97-117`) và hiển thị thành dòng thời gian **Lịch sử biến động lương & phụ cấp** chống IDOR (`layLichSuLuong`).
   - Khi ghi nhật ký `DIEU_CHINH_HOP_DONG`, cố ý **không ghi số tiền** vào `nhatkyhethong` (`hopDongService.js:306-307`) để `Admin` không đọc trộm được lương; kiểm tra cặp `soTaiKhoanNganHang` + `tenNganHang` đủ đôi (`nhanVienService.js:239,302-308`).
   - Đồng bộ chặt chẽ Hợp đồng ↔ Bảng lương (`timCanhBaoLuong`, cảnh báo hợp đồng mồ côi `D3`, chia lương theo tỷ lệ ngày công khi đổi HĐ giữa tháng `D5`).
3. **Chất lượng kiểm thử cực cao:**
   - **306/306** test tự động PASS cho riêng cụm Hồ sơ & Hợp đồng (gồm cả test concurrency, rollback transaction khi lỗi ghi `lichsuhopdong`, chồng lấn ngày, tái tuyển và chống IDOR).

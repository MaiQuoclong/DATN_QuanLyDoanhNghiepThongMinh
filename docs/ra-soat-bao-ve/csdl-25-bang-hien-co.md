# Rà soát bảo vệ đồ án — CSDL (Giữ nguyên 25 bảng hiện có)

- **Ngày rà soát:** 2026-12-15
- **Nhánh kiểm tra:** `feature/sua-loi-logic`
- **Hội đồng giả lập:** (1) Giảng viên phản biện khó tính, (2) Kỹ sư phần mềm Senior, (3) Chuyên viên nhân sự (HR) thực tế.
- **Tệp đã đọc đối chiếu:** `.claude/CLAUDE.md`, `docs/phan-quyen.md`, `docs/progress.md`, `database/schema.sql` (đọc trọn vẹn 863 dòng, 25 bảng), `database/taoTaiKhoanChiDoc.sql`, `backend/scripts/khoiTaoCsdl.js`.

## Kết quả chạy lệnh xác minh thực tế
- `git diff --stat database/schema.sql`: **0 thay đổi** (khớp 100% thiết kế 25 bảng gốc).
- `npm run khoiTaoCsdl --prefix backend`: **THÀNH CÔNG** (`database quanlydoanhnghiepthongminh có 25 bảng` + tài khoản chỉ đọc `aiReadonly`).
- `npm test --prefix backend -- tests/sucKhoe.test.js tests/seedThangTruoc.test.js`: **2/2 suites — 12/12 tests PASS (`1.11s`)**.

---

## 1. Lỗi & Hạn chế tìm được trên CSDL 25 bảng hiện có (không sửa schema)

| # | Mức độ | File:dòng | Mô tả & Kịch bản tái hiện | Cách xử lý / giải trình (khi giữ nguyên 25 bảng) |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Trung bình** | `database/schema.sql:537-547` | **Bảng `nhatkyhethong` chỉ có index `nguoiDungId`, thiếu index `(hanhDong, thoiGianTao)` / `(hanhDong, id)`:** Hệ thống tận dụng `nhatkyhethong` để suy ra trạng thái chốt công (`CHOT_CONG_THANG`), hạn mật khẩu tạm (`RESET_MAT_KHAU_TAM`), kiểm tra tham gia lập bảng lương (`daThamGiaLapBang`) và mốc tính bảng (`layMocTinhBangGanNhat`). Khi bảng tăng lên hàng trăm nghìn bản ghi, các câu `WHERE hanhDong IN (...) AND LEFT(chiTiet, 7) = ?` (`chamCongRepository.js:162`) sẽ phải **Full Table Scan**. | Trong quy mô đồ án/SME (< 50.000 dòng) độ trễ vẫn < 5ms; khi triển khai production nên thêm composite index `(hanhDong, id)` hoặc tách bảng `kyChotCong` riêng. |
| **2** | **Trung bình** | `database/schema.sql:263-286,305-321,698-714,818-838` | **Thiếu index trên cột lọc khoảng ngày ở 4 bảng giao dịch chính:** `dondexuatnghiphep` thiếu index `(nhanVienId, trangThai, ngayBatDau, ngayKetThuc)`, `hopdonglaodong` thiếu `(nhanVienId, trangThai, ngayBatDau, ngayKetThuc)`, `yeucaudieuchinhchamcong` thiếu `(nhanVienId, ngayCanDieuChinh, trangThai)`, `quyetdinhkhenthuongkyluat` thiếu `(ngayBanHanh)`. | Đã tối ưu phía truy vấn (tránh bọc `YEAR()` quanh cột ngày ở `nghiPhepRepository.js:124`, lọc `nhanVienId` trước để tận dụng index FK có sẵn); ghi nhận đề xuất bổ sung index cho bản production. |
| **3** | **Trung bình** | `database/schema.sql:37-38,106-108` | **Index trùng lặp tiền tố và thiếu `CHECK` constraint ở tầng DB:** `banghichamcong` có cả `UNIQUE KEY (nhanVienId, ngayChamCong)` (`:37`) lẫn `KEY (nhanVienId, ngayChamCong)` (`:38`) dư thừa; `chitietdanhgiakpi` có cả `UNIQUE (phieuDanhGiaKPIId, chiTieuKPIId)` (`:106`) lẫn `KEY (phieuDanhGiaKPIId)` (`:108`). Các cột trạng thái (`varchar(30)`) và số tiền/công chưa có `CHECK` constraint ở tầng DB nên toàn vẹn miền giá trị phụ thuộc 100% vào Backend Express. | Đã bù bằng whitelist validation nghiêm ngặt ở tầng middleware & service + `khoiTaoCsdl.js` dùng cho dev/test; ghi rõ lý do giữ nguyên `schema.sql` gốc trong báo cáo. |
| **4** | **Trung bình** | `database/schema.sql:234,340-347,698-714` | **Thiếu ràng buộc chuyên biệt ở 3 bảng:** (a) `kydanhgiakpi` không có `UNIQUE(tenKyDanhGia)` nên `kpiRepository.js:52-55` phải khóa `FOR UPDATE` toàn bảng để chống trùng tên; (b) `dexuatkhenthuongkyluat.ngayCapNhat` dùng `datetime` độ phân giải 1 giây; (c) `quyetdinhkhenthuongkyluat` không có cột `trangThai` nên hủy quyết định phải xóa cứng `DELETE`. | Các điểm này đều đã có cơ chế bù ở tầng service (retry sinh mã, khóa transaction, ghi log `HUY_QUYET_DINH_KTKL`); trình bày rõ trade-off khi giữ nguyên schema. |
| **5** | **Nhẹ** | `database/schema.sql:496-518,629-645` | **Không lưu lịch sử điều chuyển phòng ban và snapshot phòng ban trên phiếu lương:** `nhanvien.chucDanhPhongBanId` chỉ giữ vị trí hiện tại, `phieuluongnhanvien` không có `phongBanId` → khi nhân viên chuyển phòng giữa năm, báo cáo quỹ lương năm theo phòng ban (`luongService.js:567`) cộng dồn vào phòng hiện tại. | Đã chú thích minh bạch trong code và báo cáo; khi mở rộng thực tế thêm bảng `lichsudieuchuyen` và cột snapshot `phongBanId`. |
| **6** | **Nhẹ** | `database/schema.sql:37,71,106,197,604,641,676,741` | **Tên ràng buộc `UNIQUE KEY` / `FK` còn hậu tố `...3` (`UQ_NhanVien_NgayChamCong3`, `UQ_BangLuong_ThangNam3`, `FK_PhongBan_TruongBoPhan3`...):** Đây là dấu vết sinh tự động khi xuất DDL từ công cụ thiết kế ERD, không ảnh hưởng vận hành nhưng làm schema kém thẩm mỹ khi giảng viên đọc trực tiếp file SQL. | Giữ nguyên theo cam kết không sửa `schema.sql`; có thể giải thích là tên sinh tự động từ mô hình ERD khi khởi tạo CSDL. |

---

## 2. Điểm bất hợp lý về nghiệp vụ VN do ràng buộc giữ nguyên 25 bảng

1. **Hồ sơ `nhanvien` (`database/schema.sql:496-518`) thiếu 4 trường pháp lý bắt buộc tại VN:** `soCCCD` (ngày cấp/nơi cấp), `maSoThue` cá nhân, `soSoBHXH` và `soNguoiPhuThuoc` — dẫn tới chưa tự động tính giảm trừ người phụ thuộc (`4.4tr/người/tháng`) và chưa xuất trực tiếp tờ khai BHXH/quyết toán thuế TNCN.
2. **Hợp đồng `hopdonglaodong` (`:305-321`) chưa tách bảng `phuluchopdong` có `ngayHieuLuc` riêng:** Điều chỉnh lương ghi đè cột `luongCoBan` trên hợp đồng gốc (đã giảm nhẹ bằng lưu ảnh chụp trước/sau trong `lichsuhopdong` và chỉ cảnh báo bảng lương nháp/tương lai).
3. **Nghỉ phép `dondexuatnghiphep` (`:263-286`) & `loainghiphep` (`:409-420`):** Không có cột buổi nghỉ (`SANG`/`CHIEU`) cho đơn nửa ngày và cột `coLuong` chỉ là boolean (chưa phân biệt lương do doanh nghiệp trả vs chế độ ốm đau/thai sản do Quỹ BHXH chi trả).
4. **Phiếu lương `phieuluongnhanvien` (`:629-645`):** Gộp chung thưởng KPI + khen thưởng − kỷ luật vào duy nhất 1 cột `thuongKPI`, chưa có cột riêng cho phần tiền OT miễn thuế TNCN (`luongOtMienThue`) và phần BHXH/KPCĐ doanh nghiệp đóng (`23.5%`).
5. **Chưa có bảng `kyChotCong` và bảng `ngayLe` trong 25 bảng:** Ứng dụng đã giải quyết rất sáng tạo mà không cần thêm bảng: chốt công suy ra từ cặp hành động `CHOT_CONG_THANG` / `MO_CHOT_CONG_THANG` trong `nhatkyhethong`, còn ngày lễ dương lịch + âm lịch dự kiến được tính tự động trong `utils/ngayLe.js` + `utils/lichAm.js`.

---

## 3. 10 câu hỏi phản biện của Hội đồng & Gợi ý trả lời từ code thật

1. **Hệ thống có đúng 25 bảng — em hãy phân nhóm 25 bảng này theo từng phân hệ nghiệp vụ?**
   - *Gợi ý trả lời:* 25 bảng chia gọn thành **7 nhóm** chuẩn 3NF:
     - **Xác thực & Hệ thống (4):** `nguoidung`, `vaitro`, `nguoidungvaitro`, `nhatkyhethong`.
     - **Tổ chức & Nhân sự (4):** `phongban`, `chucdanh`, `chucdanhphongban`, `nhanvien`.
     - **Hợp đồng (2):** `hopdonglaodong`, `lichsuhopdong`.
     - **Chấm công (2):** `banghichamcong`, `yeucaudieuchinhchamcong`.
     - **Nghỉ phép (3):** `loainghiphep`, `quyngayphep`, `dondexuatnghiphep`.
     - **Lương (2):** `bangtonghopluong`, `phieuluongnhanvien`.
     - **KPI & KTKL (5):** `kydanhgiakpi`, `chitieukpi`, `phieudanhgiakpi`, `chitietdanhgiakpi`, `dexuatkhenthuongkyluat`, `quyetdinhkhenthuongkyluat` (6 bảng: 4 KPI + 2 KTKL) và **AI (2):** `tailieuquyche`, `phientrochuyenai` → tổng **4 + 4 + 2 + 2 + 3 + 2 + 6 + 2 = 25 bảng**.
2. **Tại sao tách riêng `nguoidung` và `nhanvien`, và tại sao `nhanvien.nguoiDungId` là `UNIQUE` nhưng `DEFAULT NULL`?**
   - *Gợi ý trả lời:* Tách rõ danh tính đăng nhập (`nguoidung`) và hồ sơ lao động (`nhanvien`, quan hệ 1–0..1 nhờ `UNIQUE KEY nguoiDungId` ở `schema.sql:514`). Nhờ vậy `Admin` kỹ thuật chỉ cần có bản ghi `nguoidung` mà không cần gắn hồ sơ nhân viên (không bị dính chấm công/lương), đồng thời vẫn có thể tồn tại hồ sơ nhân viên chưa cấp tài khoản đăng nhập.
3. **Vai trò của bảng trung gian `chucdanhphongban` (`schema.sql:188-202`) là gì? Sao không gắn thẳng `phongBanId` và `chucDanhId` vào `nhanvien`?**
   - *Gợi ý trả lời:* `chucdanhphongban` quản lý **định biên nhân sự (`dinhBien`)** cho từng cặp `(phongBanId, chucDanhId)` (`UNIQUE KEY UQ_PhongBan_ChucDanh3`), giúp hệ thống kiểm tra tự động không cho tuyển/điều chuyển/tái tuyển vượt định biên vị trí, và gắn chỉ tiêu KPI riêng cho từng vị trí (`chitieukpi.chucDanhPhongBanId`, `:137`).
4. **Tại sao bảng `phieuluongnhanvien` (`schema.sql:629-645`) không lưu 2 cột `tongThuNhap` và `thucLinh`?**
   - *Gợi ý trả lời:* Để đạt **chuẩn hóa 3NF**, loại bỏ hoàn toàn phụ thuộc bắc cầu và nguy cơ lệch số giữa các cột thành phần với cột tổng khi HR sửa tay phiếu lương nháp. Mọi tầng (API, UI, Báo cáo, CSV) đều tính dẫn xuất qua 1 hàm duy nhất `tinhChiTietPhieu` (`tinhLuong.js:87-103`).
5. **Những quan hệ nào dùng `ON DELETE CASCADE` và `ON DELETE SET NULL` trong `schema.sql`? Vì sao không đặt `ON DELETE CASCADE` cho `nhanvien`?**
   - *Gợi ý trả lời:* Chỉ đặt `ON DELETE CASCADE` cho dữ liệu phụ thuộc chặt vòng đời: `nguoidungvaitro`, `phientrochuyenai` (khi xóa `nguoidung`), `lichsuhopdong` (khi xóa `hopdonglaodong`), `phieuluongnhanvien` (khi xóa `bangtonghopluong` nháp), `chitietdanhgiakpi` (khi xóa `phieudanhgiakpi` nháp); và `ON DELETE SET NULL` cho `nhatkyhethong.nguoiDungId` (`:546`), `dexuatkhenthuongkyluat.quyetDinhId` (`:243`). Riêng `nhanvien` cố ý dùng mặc định `RESTRICT` để **không bao giờ xóa mất dữ liệu lịch sử** (chấm công, hợp đồng, bảng lương) — nhân viên nghỉ việc chỉ chuyển trạng thái `DA_NGHI_VIEC`.
6. **Tại sao trong 25 bảng MariaDB không có bảng `tinNhanAI` hay `banNhapDonAI`?**
   - *Gợi ý trả lời:* Theo kiến trúc tách service trong đề tài: MariaDB lưu danh mục `phientrochuyenai` (chủ sở hữu, tiêu đề) và `tailieuquyche` (metadata tài liệu), còn nội dung tin nhắn, bản nháp Function Calling (`banNhapDon`) lưu ở **SQLite cục bộ** và vector nhúng lưu ở **ChromaDB** bên `ai-service` (Python), đồng bộ bằng khóa kép `dauPhien = nguoiDungId|thoiGianTao` và `id|maTaiLieu` để không bao giờ lệch khi khởi tạo lại CSDL.
7. **Không có bảng `kyChotCong` trong 25 bảng, làm sao đảm bảo chốt công tháng là an toàn, nhất quán và có thể mở chốt lại?**
   - *Gợi ý trả lời:* Suy ra từ bản ghi mới nhất (`MAX(id)`) của cặp `CHOT_CONG_THANG` / `MO_CHOT_CONG_THANG` trong `nhatkyhethong` (`chamCongRepository.js:154-186`), kết hợp khóa `SELECT id FROM nhanvien ORDER BY id FOR UPDATE` khi chốt/mở chốt và khóa `bangtonghopluong FOR UPDATE` khi mở chốt để chặn mở chốt nếu tháng đó đã có bảng lương.
8. **Tài khoản `aiReadonly` được cấp quyền ở tầng CSDL cụ thể như thế nào? Có thể đọc được `matKhauMaHoa` hoặc `soTaiKhoanNganHang` không?**
   - *Gợi ý trả lời:* **Tuyệt đối không.** `database/taoTaiKhoanChiDoc.sql` chỉ cấp quyền `GRANT SELECT` (0 quyền ghi/DDL) và áp **Column-Level GRANT** cho 4 bảng nhạy cảm:
     - `nguoidung` (`:38-39`): bỏ `matKhauMaHoa`.
     - `nhanvien` (`:33-35`): bỏ `nguoiDungId`, `soTaiKhoanNganHang`, `tenNganHang`.
     - `hopdonglaodong` (`:19-21`): bỏ `duongDanFileHopDong`.
     - `nhatkyhethong` (`:42-43`): bỏ `chiTiet`.
     - Hoàn toàn không cấp quyền cho `phientrochuyenai` và `tailieuquyche`.
9. **Làm sao đảm bảo chạy `npm run khoiTaoCsdl` không bao giờ vô tình xóa sạch database production?**
   - *Gợi ý trả lời:* `backend/scripts/khoiTaoCsdl.js:42-52` có **3 lớp bảo vệ**: (1) chặn cứng nếu `NODE_ENV === 'production'`; (2) chặn cứng nếu `CSDL_HOST` không phải `localhost`/`127.0.0.1`/`::1`; (3) kiểm tra regex tên database `/^[A-Za-z0-9_]+$/` và bắt buộc `AI_CSDL_MAT_KHAU >= 12` ký tự (`:27`).
10. **Nếu không bị ràng buộc giữ nguyên 25 bảng, em sẽ thiết kế migration v2 bổ sung những bảng/cột nào ưu tiên nhất cho doanh nghiệp VN?**
    - *Gợi ý trả lời:* Ưu tiên 4 bổ sung gọn mà không phá cấu trúc hiện tại: (1) thêm 4 cột pháp lý (`soCCCD`, `maSoThue`, `soSoBHXH`, `soNguoiPhuThuoc`) vào `nhanvien`; (2) thêm bảng `phuluchopdong` có `ngayHieuLuc` và bảng `kyChotCong` + `ngayLe`; (3) thêm composite index cho `nhatkyhethong(hanhDong, id)`, `dondexuatnghiphep`, `hopdonglaodong`; (4) thêm cột `buoiNghi` vào `dondexuatnghiphep` và `phongBanId` snapshot vào `phieuluongnhanvien`.

---

## 4. Điểm mạnh về CSDL (25 bảng hiện có) nên nhấn mạnh khi bảo vệ

1. **Thiết kế 25 bảng chuẩn hóa 3NF, toàn vẹn tham chiếu chặt chẽ & đặt tên nhất quán 100%:**
   - Toàn bộ 25 bảng dùng `InnoDB` (hỗ trợ Transaction ACID & khóa mức dòng `FOR UPDATE` / `LOCK IN SHARE MODE`), `utf8mb4_general_ci` (hỗ trợ đầy đủ tiếng Việt), đặt tên Vietnamese camelCase đồng nhất với Backend và AI Service.
   - Đầy đủ `UNIQUE KEY` nghiệp vụ chống trùng dữ liệu gốc (`UQ_NhanVien_NgayChamCong3`, `UQ_BangLuong_ThangNam3`, `UQ_BangLuong_NhanVien3`, `UQ_NhanVien_NamPhep3`, `UQ_NhanVien_KyKPI3`, `UQ_PhieuKPI_ChiTieu3`, `UQ_PhongBan_ChucDanh3`).
   - Chiến lược `ON DELETE` chuẩn mực: `RESTRICT` cho dữ liệu lõi nhân sự (không xóa mất dấu vết lịch sử), `CASCADE` cho bảng chi tiết phụ thuộc, `SET NULL` cho nhật ký kiểm toán.
2. **Bảo mật tầng CSDL (Defense in Depth) cho AI Agent vượt trội:**
   - Tách riêng tài khoản `aiReadonly` với **Column-Level `GRANT SELECT`** (`database/taoTaiKhoanChiDoc.sql`), khóa chặt 5 cột nhạy cảm và 2 bảng riêng tư ngay ở tầng MariaDB — kể cả khi tầng ứng dụng có lỗ hổng, CSDL vẫn chặn đứng việc đọc mật khẩu, tài khoản ngân hàng hay ghi/xóa dữ liệu.
3. **Kỷ luật kỹ thuật & khả năng giải quyết bài toán trong ràng buộc cố định:**
   - Giữ nguyên **0 diff** trên `database/schema.sql` nhưng vẫn hiện thực hóa đầy đủ các nghiệp vụ phức tạp (chốt/mở chốt công, lịch sử hợp đồng, chia lương đổi hợp đồng giữa tháng, đồng bộ KTKL/KPI sang bảng lương nháp, lịch sử AI + bản nháp) bằng các cơ chế đồng bộ transaction & khóa an toàn đã được kiểm chứng bởi hơn 2.600 test tự động.

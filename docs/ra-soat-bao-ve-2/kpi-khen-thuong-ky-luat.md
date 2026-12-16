# Rà soát nghiệp vụ — Module KPI, Khen thưởng & Kỷ luật (Lần 2)

> **Phạm vi kiểm tra:** `backend/src/routes/kpiRoutes.js`, `backend/src/routes/khenThuongKyLuatRoutes.js`, `backend/src/services/kpiService.js`, `backend/src/services/khenThuongKyLuatService.js`, `backend/src/repositories/kpiRepository.js`, `backend/src/repositories/khenThuongKyLuatRepository.js`, `backend/src/services/luongService.js` (phần đồng bộ KPI/KTKL), `backend/src/utils/tinhLuong.js`.
> **Nguyên tắc:** Chỉ đọc, không sửa code. Bỏ qua các lỗi đã ghi trong `docs/ra-soat-bao-ve/kpi-va-khen-thuong-ky-luat.md` (C6.1–C6.6) và `docs/progress.md`. Mọi lỗi dưới đây đều đã tự kiểm chứng tái hiện được trực tiếp trên code hiện tại.

---

## 1. Bảng chuyển trạng thái (rút trực tiếp từ code)

### 1.1. Kỳ đánh giá KPI (`kydanhgiakpi.trangThai`)

| Từ | Đến | Ai được làm | Điều kiện (theo code) | Bảng bị ảnh hưởng |
|---|---|---|---|---|
| *(chưa có)* | `DANG_MO` | `HR` (`POST /kyDanhGiaKPI`) | `tenKyDanhGia` 3–100 ký tự, không trùng; `ngayKetThuc > ngayBatDau` | `kydanhgiakpi`, `nhatkyhethong` (`MO_KY_KPI`) |
| `DANG_MO` | `DA_DONG` | `HR` (`POST /kyDanhGiaKPI/:id/dong`) | Khóa `kydanhgiakpi FOR UPDATE`; không còn phiếu nào ở trạng thái `CHO_DUYET` (`kpiService.js:134-135`) | `kydanhgiakpi`, `nhatkyhethong` (`DONG_KY_KPI`) |
| `DA_DONG` | `DANG_MO` | `HR` (`POST /kyDanhGiaKPI/:id/moLai`) | Kỳ đang `DA_DONG`; nếu `ngayKetThuc < hôm nay − 90 ngày` trả thêm `canhBao` (`kpiService.js:151-153`) | `kydanhgiakpi`, `nhatkyhethong` (`MO_LAI_KY_KPI`) |
| `DANG_MO` / `DA_DONG` | *(xóa hẳn)* | `HR` (`DELETE /kyDanhGiaKPI/:id`) | Kỳ chưa có phiếu đánh giá nào (`demPhieuCuaKy === 0`, `kpiService.js:163`) | `kydanhgiakpi`, `nhatkyhethong` (`XOA_KY_KPI`) |

### 1.2. Phiếu đánh giá KPI (`phieudanhgiakpi.trangThai`)

| Từ | Đến | Ai được làm | Điều kiện (theo code) | Bảng bị ảnh hưởng |
|---|---|---|---|---|
| *(chưa có)* | `BAN_NHAP` | `HR` (toàn công ty), `quanLy` (phòng mình) (`POST /phieuDanhGiaKPI` hoặc `/taoHangLoat`) | Kỳ `DANG_MO` (`LOCK IN SHARE MODE`); không tạo cho chính mình; NV `THU_VIEC`/`CHINH_THUC`, có vị trí, không phải `giamDoc`, vị trí có `>= 1` chỉ tiêu, chưa có phiếu trong kỳ | `phieudanhgiakpi`, `chitietdanhgiakpi`, `nhatkyhethong` (`TAO_PHIEU_KPI`) |
| `BAN_NHAP` | `BAN_NHAP` (sửa mục tiêu/trọng số hoặc tự chấm) | `HR`/`quanLy` (`PATCH /:id`) hoặc Chính chủ (`PATCH /:id/tuCham`) | Kỳ `DANG_MO`; `suaPhieu` chặn chính chủ; `tuCham` chỉ chính chủ; phải có ít nhất 1 trường thay đổi | `phieudanhgiakpi`, `chitietdanhgiakpi`, `nhatkyhethong` (`SUA_PHIEU_KPI`) |
| `BAN_NHAP` | *(xóa hẳn)* | `HR` / `quanLy` (`DELETE /phieuDanhGiaKPI/:id`) | Kỳ `DANG_MO`; không xóa phiếu chính mình | `phieudanhgiakpi`, `chitietdanhgiakpi` (CASCADE), `nhatkyhethong` (`XOA_PHIEU_KPI`) |
| `BAN_NHAP` | `CHO_DUYET` | Chính chủ (`POST /phieuDanhGiaKPI/:id/guiDuyet`) | Kỳ `DANG_MO`; tất cả chỉ tiêu đều đã có `diemTuCham !== null` (`kpiService.js:588-589`) | `phieudanhgiakpi`, `nhatkyhethong` (`GUI_PHIEU_KPI`) |
| `CHO_DUYET` | `BAN_NHAP` | `giamDoc`, `quanLy` cấp trên (`POST /:id/traLai`) hoặc hệ thống khi NV nghỉ việc | Kỳ `DANG_MO`; không tự trả lại phiếu mình; có `lyDo` bắt buộc (1–1000 ký tự) | `phieudanhgiakpi`, `nhatkyhethong` (`TRA_LAI_PHIEU_KPI`) |
| `CHO_DUYET` | `DA_DUYET` | `giamDoc`, `quanLy` cấp trên (Trưởng phòng cha duyệt Trưởng phòng con) (`POST /:id/nghiemThu`) | Khóa `bangtonghopluong` tháng hiện tại `FOR UPDATE` (nếu đã `CHO_DUYET`/`DA_DUYET` → `409`); kỳ `DANG_MO`; chấm đủ mọi chỉ tiêu; không tự nghiệm thu | `phieudanhgiakpi`, `chitietdanhgiakpi`, `chitietphieuluong` + `bangtonghopluong` (nếu có bảng nháp), `nhatkyhethong` (`NGHIEM_THU_KPI`, `TINH_LAI_BANG_LUONG_KPI`) |
| `DA_DUYET` | `CHO_DUYET` | Chính người đã nghiệm thu hoặc `giamDoc` (`POST /:id/moLaiNghiemThu`) | Kỳ `DANG_MO`; bảng lương tháng `ngayNghiemThu` chưa gửi/chưa duyệt; có `lyDo` (3–500 ký tự); hoàn lại thưởng KPI trên bảng lương nháp nếu có | `phieudanhgiakpi`, `chitietphieuluong` + `bangtonghopluong` (nếu có bảng nháp), `nhatkyhethong` (`MO_LAI_NGHIEM_THU_KPI`, `TINH_LAI_BANG_LUONG_KPI`) |

### 1.3. Đề xuất & Quyết định Khen thưởng / Kỷ luật (`dexuatkhenthuongkyluat.trangThai` & `quyetdinhkhenthuongkyluat`)

| Từ | Đến | Ai được làm | Điều kiện (theo code) | Bảng bị ảnh hưởng |
|---|---|---|---|---|
| *(chưa có)* | `CHO_DUYET` | `quanLy` (phòng mình), `giamDoc` (`POST /deXuatKhenThuongKyLuat`) | Không tự đề xuất cho mình; NV khác `DA_NGHI_VIEC` (và khác `TAM_NGHI` nếu `KY_LUAT`) | `dexuatkhenthuongkyluat`, `nhatkyhethong` (`TAO_DE_XUAT_KTKL`) |
| *(chưa có)* | `CHO_KY` | `HR` lập trực tiếp (`POST /deXuatKhenThuongKyLuat`) | Phải chọn `nguoiKyDuyetId` là `giamDoc` đang làm việc, khác người trình và khác người nhận | `dexuatkhenthuongkyluat`, `nhatkyhethong` (`TRINH_KY_KTKL`) |
| `CHO_DUYET` | *(sửa / xóa hẳn)* | Chính `nguoiDeXuatId` (`PATCH` / `DELETE /deXuatKhenThuongKyLuat/:id`) | Còn ở `CHO_DUYET`; khi sửa kiểm tra lại phạm vi phòng ban & trạng thái NV | `dexuatkhenthuongkyluat`, `nhatkyhethong` (`SUA_DE_XUAT_KTKL` / `XOA_DE_XUAT_KTKL`) |
| `CHO_DUYET` / `CHO_KY` | `CHO_KY` | `HR` (`POST /deXuatKhenThuongKyLuat/:id/trinhKy`) | Không xử lý đề xuất về chính mình; NV còn hợp lệ; chọn `nguoiKyDuyetId` hợp lệ; có thể chỉnh tiêu đề/lý do/số tiền (ghi nội dung gốc vào log) | `dexuatkhenthuongkyluat`, `nhatkyhethong` (`TRINH_KY_KTKL`) |
| `CHO_KY` | `CHO_DUYET` | `HR` (`POST /:id/thuHoi`) hoặc `giamDoc` được trình (`POST /:id/traLai`) | `HR` không thao tác đề xuất về chính mình; `giamDoc` phải đúng `nguoiXuLyId` và nhập lý do trả lại | `dexuatkhenthuongkyluat`, `nhatkyhethong` (`THU_HOI_DE_XUAT_KTKL` / `TRA_LAI_DE_XUAT_KTKL`) |
| `CHO_DUYET` / `CHO_KY` | `TU_CHOI` | `HR` (khi `CHO_DUYET`), `giamDoc` được trình (khi `CHO_KY`) (`POST /:id/tuChoi`) | Không tự xử lý đề xuất về mình; bắt buộc `ghiChuXuLy` (3–500 ký tự) | `dexuatkhenthuongkyluat`, `nhatkyhethong` (`TU_CHOI_DE_XUAT_KTKL`) |
| `CHO_KY` | `DA_DUYET` + tạo Quyết định | `giamDoc` được trình (`POST /:id/ky`) | Đúng `nguoiXuLyId`; gửi đúng `ngayCapNhat` (và đối chiếu C6.1); `ngayVaoLam <= ngayBanHanh <= cuối tháng hiện tại`; bảng lương tháng `ngayBanHanh` chưa khóa (`!= CHO_DUYET/DA_DUYET`) | `quyetdinhkhenthuongkyluat`, `dexuatkhenthuongkyluat`, `chitietphieuluong` + `bangtonghopluong` (nếu có bảng nháp), `nhatkyhethong` (`KY_QUYET_DINH_KTKL`, `TINH_LAI_BANG_LUONG_KTKL`) |
| *(chưa có)* | Quyết định trực tiếp | `giamDoc` (`POST /quyetDinhKhenThuongKyLuat`) | Không lập cho chính mình; NV hợp lệ; `ngayBanHanh` hợp lệ; bảng lương tháng đó chưa khóa | `quyetdinhkhenthuongkyluat`, `chitietphieuluong` + `bangtonghopluong` (nếu có bảng nháp), `nhatkyhethong` (`LAP_QUYET_DINH_KTKL`, `TINH_LAI_BANG_LUONG_KTKL`) |
| Quyết định đã ký | *(xóa cứng QĐ)* & đề xuất (nếu có) về `CHO_DUYET` | `giamDoc` đã ký (hoặc `giamDoc` khác nếu người ký cũ nghỉ/khóa/mất quyền) (`DELETE /quyetDinhKhenThuongKyLuat/:id`) | Không tự hủy QĐ của mình; bảng lương tháng `ngayBanHanh` chưa khóa; bắt buộc `lyDo`; hoàn tiền trên bảng lương nháp nếu có | `dexuatkhenthuongkyluat`, `quyetdinhkhenthuongkyluat`, `chitietphieuluong` + `bangtonghopluong` (nếu có bảng nháp), `nhatkyhethong` (`HUY_QUYET_DINH_KTKL`, `TINH_LAI_BANG_LUONG_KTKL`) |

### 1.4. Các thao tác không hoàn tác được
- **`tuChoiDeXuat` (`TU_CHOI`):** Trạng thái kết thúc vĩnh viễn; muốn đề xuất lại phải tạo đề xuất mới.
- **`xoaPhieu` / `xoaDeXuat` / `xoaKy` / `xoaChiTieu`:** Xóa cứng (`DELETE`), không thể khôi phục.
- **`nghiemThu` (KPI) & `kyDeXuat` / `taoQuyetDinh` (KTKL) sau khi bảng lương tháng đó chuyển sang `CHO_DUYET`/`DA_DUYET`:** Không thể `moLaiNghiemThu` hoặc `huyQuyetDinh` nữa trừ khi Giám đốc trả lại bảng lương (và nếu bảng lương đã `DA_DUYET` thì khóa vĩnh viễn).

---

## 2. Lỗi mới phát hiện (đã tự kiểm chứng trên code, chưa có trong đợt 1)

### Lỗi 1 — `Cao` | `backend/src/services/kpiService.js:752-760` & `backend/src/services/luongService.js:343-346`
- **Kịch bản với số liệu cụ thể:**
  Nhân viên `NV0010` đang ở trạng thái **`THU_VIEC`** (`heSoThuongThuViec = 0`), `luongCoBan = 15.000.000 đ`.
  1. Ngày `02/04/2026`, bảng lương tháng 4 (`BL-2026-04`) đang ở trạng thái `BAN_NHAP` (`thuongKPI = 0`). Quản lý nghiệm thu phiếu KPI Quý 1 (`01/01–31/03`, `3` tháng) của `NV0010` xếp loại `XUAT_SAC` (`heSo = 1.3`). Vì `phieu.trangThaiLamViec === 'THU_VIEC'`, `kpiService.js:661` tính `heSoTrangThai = 0` nên **không cộng thưởng KPI nào** (`thuongKPI` vẫn là `0`).
  2. Ngày `05/04/2026`, HR chuyển `NV0010` lên **`CHINH_THUC`**.
  3. Ngày `06/04/2026`, Quản lý phát hiện chấm nhầm điểm nên gọi `POST /phieuDanhGiaKPI/:id/moLaiNghiemThu`.
  4. `kpiService.js:752` đọc `phieu.trangThaiLamViec` **hiện tại** (`'CHINH_THUC'`) → `heSoTrangThai = 1` → tính `them = -Math.round(1.3 × 15.000.000 × 10% × 3) = -5.850.000 đ` và gọi `luongService.congThuongPhatVaoPhieuNhap(bangLuong, nv10, -5.850.000)`.
  5. Trong `luongService.js:343-346`: `nguonSau = 0`, `nguonSau - them = +5.850.000`, nên `chinhTay = 0 - 5.850.000 = -5.850.000` → hệ thống tưởng HR đã trừ tay `-5.850.000` và **ghi đè phiếu lương của `NV0010` thành khoản phạt âm lên tới trần 30% thực trả (khoảng `-4.000.000 đ`)** dù `NV0010` chưa từng nhận đồng thưởng KPI nào!
- **Đúng ra phải thế nào:** Khi `moLaiNghiemThu`, nếu trước đó phiếu lương chưa hề được cộng thưởng KPI (vì lúc nghiệm thu là `THU_VIEC` hoặc phiếu KPI chưa nằm trong đợt tính lương) thì tuyệt đối không được trừ âm thành khoản phạt.
- **Cách sửa không đổi schema:** Trong `kpiService.js:754-760` (`moLaiNghiemThu`), trước khi truyền `them` âm, đối chiếu bảng `nhatkyhethong` (bản ghi `TINH_LAI_BANG_LUONG_KPI` gần nhất của `bangLuong.maBangLuong` + `phieu.maNhanVien` sau mốc `ngayNghiemThu`) hoặc kiểm tra nếu `chinhTay` suy ra sẽ làm `thuongKPI` âm vô lý; an toàn hơn là khi `bangLuong` tồn tại và `nghiemThu` ghi delta thực tế vào log `TINH_LAI_BANG_LUONG_KPI`, `moLaiNghiemThu` chỉ trừ tối đa đúng khoản đã cộng (nếu không có log cộng thưởng cho phiếu này thì không gọi trừ).

### Lỗi 2 — `Cao` | `backend/src/utils/tinhLuong.js:194-200`, `backend/src/services/kpiService.js:398-411` & `backend/src/repositories/kpiRepository.js:341-361`
- **Kịch bản với số liệu cụ thể:**
  Kỳ đánh giá **Quý 1/2026** (`ngayBatDau = '2026-01-01'`, `ngayKetThuc = '2026-03-31'`) được HR mở và tạo phiếu hàng loạt vào đầu tháng 4 (`2026-04-05` — hoàn toàn bình thường trong thực tế). Nhân viên `NV0025` mới vào làm ngày **`2026-04-02`** ở trạng thái `CHINH_THUC` (tuyển cấp Senior miễn thử việc, `luongCoBan = 20.000.000 đ`).
  1. `layNhanVienChuaCoPhieu` (`kpiRepository.js:341-361`) và `kiemTraNhanVienDuocDanhGia` (`kpiService.js:398-411`) **không kiểm tra `nv.ngayVaoLam <= ky.ngayKetThuc`** → vẫn tạo phiếu KPI Quý 1/2026 cho `NV0025` dù `NV0025` không làm việc ngày nào trong Quý 1.
  2. Nếu phiếu này được nghiệm thu xếp loại `TOT` (`heSo = 1.1`), hàm `demSoThangKy('2026-01-01', '2026-03-31', '2026-04-02')` tại `tinhLuong.js:196` kiểm tra `vao > String(ngayBatDau) && vao <= String(ngayKetThuc)` (`'2026-04-02' <= '2026-03-31'` → `false`) nên **rơi về nhánh `else`: `batDau = '2026-01-01'`** → trả về **`3` tháng** thay vì **`0` tháng**!
  3. Kết quả: `NV0025` được nhận **`1.1 × 20.000.000 × 10% × 3 = 6.600.000 đ`** thưởng KPI Quý 1 dù chưa từng làm việc ngày nào trong kỳ!
- **Đúng ra phải thế nào:**
  - `demSoThangKy` phải trả về `0` khi `ngayVaoLam > ngayKetThuc`.
  - `taoPhieu` báo `400` và `taoPhieuHangLoat` tự động bỏ qua nhân viên có `ngayVaoLam > ky.ngayKetThuc`.
- **Cách sửa không đổi schema:**
  - Tại `backend/src/utils/tinhLuong.js:195`: thêm `if (vao && vao > String(ngayKetThuc)) return 0;`.
  - Tại `backend/src/services/kpiService.js:405` (`kiemTraNhanVienDuocDanhGia`): truyền thêm `ky` và kiểm tra `if (nv.ngayVaoLam && String(nv.ngayVaoLam) > String(ky.ngayKetThuc)) throw new LoiUngDung(400, 'Nhân viên vào làm sau ngày kết thúc kỳ đánh giá');`.
  - Tại `backend/src/repositories/kpiRepository.js:343` (`layNhanVienChuaCoPhieu`): thêm điều kiện `nv.ngayVaoLam <= ?` với tham số `ky.ngayKetThuc`.

### Lỗi 3 — `Nhẹ` | `backend/src/repositories/kpiRepository.js:200-201` & `backend/src/services/kpiService.js:703, 733-743`
- **Kịch bản với số liệu cụ thể:**
  Phiếu KPI #5 của `NV0005` đã được nghiệm thu `DA_DUYET` với `diemTong = 9.20` (`XUAT_SAC`). Quản lý bấm `moLaiNghiemThu` (`DA_DUYET` → `CHO_DUYET`) rồi bấm `traLai` (`CHO_DUYET` → `BAN_NHAP`) để nhân viên chấm lại.
  Vì `moLaiNghiemThu` giữ nguyên `chitietdanhgiakpi.diemNghiemThu` và `traLai` không xóa, câu SQL `COT_PHIEU` (`kpiRepository.js:200-201`) vẫn tính và trả về **`diemTong: 9.2`** cho phiếu đang ở trạng thái `BAN_NHAP` (hoặc `CHO_DUYET`) có `xepLoaiChung: null`. Nếu kỳ đánh giá bị đóng lúc phiếu vẫn ở `BAN_NHAP`, báo cáo/danh sách phiếu hiển thị điểm nghiệm thu cũ `9.2` trên một phiếu chưa được duyệt.
- **Đúng ra phải thế nào:** Phiếu ở trạng thái `BAN_NHAP` hoặc `CHO_DUYET` chưa có kết quả nghiệm thu chính thức nên `diemTong` phải là `null` (vẫn có thể giữ `diemNghiemThu` từng dòng trên `CHO_DUYET` để quản lý sửa nhanh, nhưng khi `traLai` về `BAN_NHAP` nên xóa `diemNghiemThu` hoặc ẩn `diemTong`).
- **Cách sửa không đổi schema:** Tại `backend/src/repositories/kpiRepository.js:200-201`, đổi thành `CASE WHEN p.trangThai = 'DA_DUYET' THEN (SELECT ROUND(...) ...) ELSE NULL END AS diemTong`.

### Lỗi 4 — `Nhẹ` | `backend/src/services/khenThuongKyLuatService.js:507-515`
- **Kịch bản với số liệu cụ thể:**
  Nhân viên `NV0005` có `luongCoBan = 15.000.000 đ` (ngưỡng 30% ≈ `4.500.000 đ`). Trong tháng `12/2026` (chưa lập bảng lương nháp), Giám đốc ký 2 quyết định `KY_LUAT` riêng biệt, mỗi quyết định `3.000.000 đ` (tổng `6.000.000 đ > 4.500.000 đ`).
  Tại dòng 507, kiểm tra `noiDung.soTien > 0.3 * dsHd[0].luongCoBan` (`3.000.000 > 4.500.000` → `false`) chỉ xét quyết định đơn lẻ nên **không hiển thị cảnh báo sớm vượt trần 30% BLLĐ 2019** ở cả 2 lần ký (tới cuối tháng khi HR lập bảng lương mới phát sinh `phatBiCat`).
- **Đúng ra phải thế nào:** Cảnh báo sớm phải tính trên **tổng các khoản `KY_LUAT` của nhân viên trong cùng tháng ban hành** (cộng dồn quyết định cũ + quyết định mới).
- **Cách sửa không đổi schema:** Tại `khenThuongKyLuatService.js:507`, truy vấn tổng `soTien` của các quyết định `KY_LUAT` của `nhanVienId` trong `[tuNgay, denNgay]` (đã bao gồm quyết định vừa insert trong cùng transaction) rồi so sánh với `0.3 * dsHd[0].luongCoBan`.

### Lỗi 5 — `Nhẹ` | `backend/src/services/khenThuongKyLuatService.js:244-274`
- **Kịch bản với số liệu cụ thể:**
  Đề xuất #12 đang ở trạng thái `CHO_KY`, `nguoiXuLyId = 2`. HR gọi lại `POST /deXuatKhenThuongKyLuat/12/trinhKy` với `{ nguoiKyDuyetId: 2 }` và không sửa bất kỳ trường nào (`tieuDe`, `lyDo`, `soTienDeXuat`, `ghiChuXuLy` đều giữ nguyên). Hệ thống vẫn trả `200` và ghi thêm dòng nhật ký `TRINH_KY_KTKL` trùng lặp trong `nhatkyhethong`.
- **Đúng ra phải thế nào:** Khi đề xuất đã `CHO_KY` với cùng `nguoiKyDuyetId` và không có trường nào thay đổi, trả `400 KHONG_CO_THAY_DOI` (đồng nhất với `suaDeXuat`, `suaPhieu`, `suaKy`).
- **Cách sửa không đổi schema:** Tại `khenThuongKyLuatService.js:254`, sau khi tính `daDoi`, thêm điều kiện: nếu `dx.trangThai === 'CHO_KY' && dx.nguoiXuLyId === nguoiKyDuyetId && !daDoi.length && !ghiChuXuLy` thì ném `new LoiUngDung(400, 'Không có thông tin nào thay đổi', MA_LOI.KHONG_CO_THAY_DOI)`.

> **Các mục đã tự kiểm tra và xác nhận AN TOÀN (không phải lỗi):**
> - Thứ tự khóa giữa `kyDeXuat`, `huyQuyetDinh`, `nghiemThu`, `moLaiNghiemThu` và `luongService`: không tạo vòng deadlock (`dexuatkhenthuongkyluat.quyetDinhId` có FK index nên `huyQuyetDinh` không quét khóa dòng `CHO_KY`, còn `nghiemThu`/`moLaiNghiemThu`/`huyQuyetDinh` đều khóa `bangtonghopluong` trước bảng nghiệp vụ).
> - Hủy quyết định `KY_LUAT` từng bị cắt trần 30% trên bảng lương nháp: công thức `chinhTay = phieu.thuongKPI - apThuongPhat(phieu, nguonSau - them).thuongKPI` (`luongService.js:345`) hoàn đúng về `0` khi hủy, không bị sai số.
> - Đề xuất `CHO_KY` bị treo khi Giám đốc được trình nghỉ việc/bị khóa: HR vẫn gọi được `trinhKy` để đổi sang Giám đốc khác hoặc `thuHoiDeXuat` về `CHO_DUYET`.

---

## 3. Điểm bất hợp lý so với Bộ luật Lao động & thực tế doanh nghiệp Việt Nam

*(Đã loại bỏ các điểm đã nêu ở đợt 1: cấm phạt tiền kỷ luật Điều 124/127/102/129, thời hiệu & biên bản họp kỷ luật Điều 122/123, làm tròn tháng thưởng KPI, và thiếu Calibration/khiếu nại KPI.)*

1. **Chưa có cơ chế xóa kỷ luật tự động theo thời hạn (`Điều 126 Bộ luật Lao động 2019`):**
   - Điều 126 BLLĐ 2019 quy định: người lao động bị khiển trách sau **3 tháng**, bị kéo dài thời hạn nâng lương sau **6 tháng**, hoặc bị cách chức sau **3 năm** kể từ ngày bị xử lý nếu không tái phạm thì **đương nhiên được xóa kỷ luật**. Hiện hệ thống lưu các quyết định `KY_LUAT` đồng nhất, không phân biệt 4 hình thức kỷ luật hợp pháp và không đánh dấu trạng thái đã hết thời hạn/đã xóa kỷ luật khi tra cứu hồ sơ hoặc xét khen thưởng.
2. **Không cho phép lập quyết định Khen thưởng / Bồi thường cuối kỳ cho nhân viên vừa nghỉ việc trong tháng (`Điều 48 Bộ luật Lao động 2019`):**
   - `kiemTraTrangThaiNhanVienKtkl` (`khenThuongKyLuatService.js:22-24`) chặn cứng mọi quyết định `KHEN_THUONG` và `KY_LUAT` khi `trangThaiLamViec === 'DA_NGHI_VIEC'`. Thực tế doanh nghiệp Việt Nam, trong thời hạn **14 ngày làm việc** (tối đa 30 ngày) thanh toán đầy đủ quyền lợi khi chấm dứt HĐLĐ theo Điều 48 BLLĐ 2019, doanh nghiệp vẫn phát sinh thưởng hoàn thành bàn giao/dự án hoặc khấu trừ bồi thường thiết bị làm hỏng vào kỳ lương cuối cùng của người vừa nghỉ việc.
3. **Gộp chung mọi khoản Khen thưởng vào thu nhập chịu thuế TNCN (`Điều 2 khoản 2 điểm e Thông tư 111/2013/TT-BTC`):**
   - Hệ thống cộng toàn bộ `KHEN_THUONG` vào `thuongKPI` chịu thuế TNCN mà không tách các khoản thưởng được miễn thuế TNCN (như tiền thưởng kèm danh hiệu thi đua/Nhà nước, tiền thưởng sáng kiến cải tiến kỹ thuật được cơ quan có thẩm quyền công nhận).
   - *Chưa chắc chắn:* Ở phần lớn doanh nghiệp SME tư nhân Việt Nam, thưởng nội bộ chủ yếu là thưởng năng suất/dự án (vẫn chịu thuế TNCN bình thường), nên mức độ ảnh hưởng thực tế tùy loại hình doanh nghiệp.

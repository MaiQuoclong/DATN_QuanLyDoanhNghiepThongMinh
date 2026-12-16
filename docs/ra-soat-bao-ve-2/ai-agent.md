# Rà soát nghiệp vụ — Module AI Agent (Lần 2)

> **Phạm vi kiểm tra:** `backend/src/routes/troLyAiRoutes.js`, `backend/src/routes/baoCaoAiRoutes.js`, `backend/src/services/troLyAiService.js`, `backend/src/services/baoCaoAiService.js`, `ai-service/functionCalling/api.py`, `ai-service/functionCalling/trichXuat.py`, `ai-service/lichSu/khoLichSu.py`, `ai-service/rag/hoiDap.py`, `ai-service/textToSql/api.py`, `ai-service/textToSql/sinhSql.py`, `ai-service/textToSql/kiemTraSql.py`, `ai-service/textToSql/ketNoiCsdl.py`.
> **Nguyên tắc:** Chỉ đọc, không sửa code. Bỏ qua các lỗi đã ghi trong `docs/ra-soat-bao-ve/ai-agent.md` (C7.1–C7.6) và `docs/progress.md`. Mọi lỗi dưới đây đều đã tự kiểm chứng tái hiện được trực tiếp trên code hiện tại.

---

## 1. Bảng chuyển trạng thái (rút trực tiếp từ code)

### 1.1. Vòng đời bản nháp đơn AI (`SQLite: banNhapDon.trangThai`)

| Từ | Đến | Ai được làm | Điều kiện (theo code) | Bảng bị ảnh hưởng |
|---|---|---|---|---|
| *(chưa có)* | `CHO_XAC_NHAN` (TTL 30 phút) | Mọi vai trò qua `POST /troLyAi/hoiDap` | LLM chọn tool `taoDonNghiPhep` / `taoYeuCauDieuChinhCong` và đủ trường hợp lệ (`trichXuat.py:365-386`); mọi bản nháp `CHO_XAC_NHAN` cũ cùng phiên tự chuyển sang `HUY` (`khoLichSu.py:120-123`) | SQLite `banNhapDon`, `tinNhan`; MySQL `phientrochuyenai` (nếu tạo phiên mới) |
| `CHO_XAC_NHAN` | `HUY` | Chính chủ (`POST /troLyAi/banNhap/:id/huy`), hoặc chat "hủy/thôi", hoặc tạo bản nháp mới cùng phiên | `nguoiDungId` + `dauPhien` khớp, bản nháp còn hạn (`hetHan > bayGio`) | SQLite `banNhapDon` (và `tinNhan` nếu hủy qua chat) |
| `CHO_XAC_NHAN` | `HET_HAN` *(suy ra khi đọc)* | Hệ thống tự suy ra (`khoLichSu.py:211-212`) | `bayGio >= hetHan` (quá 30 phút kể từ lúc tạo) | *(không ghi DB; `chuyenTrangThaiBanNhap` chặn `hetHan > bayGio`)* |
| `CHO_XAC_NHAN` | `DANG_TAO` | Chính chủ có `nhanVienId` (`POST /troLyAi/banNhap/:id/xacNhan`) | Cập nhật nguyên tử `WHERE trangThai = 'CHO_XAC_NHAN' AND hetHan > bayGio` chống double-click (`troLyAiService.js:364`, `khoLichSu.py:253-270`) | SQLite `banNhapDon` |
| `DANG_TAO` | `DA_TAO` | Hệ thống sau khi ghi MySQL thành công (`troLyAiService.js:386-393`) | `nghiPhepService.taoDon` hoặc `chamCongService.taoYeuCau` thành công (retry tối đa 3 lần cập nhật SQLite) | MySQL `dondexuatnghiphep` / `yeucaudieuchinhchamcong`, `nhatkyhethong` (`AI_TAO_DON`); SQLite `banNhapDon` |
| `DANG_TAO` | `LOI` | Hệ thống khi `taoDonTuBanNhap` ném lỗi (`troLyAiService.js:371-378`) | Bất kỳ lỗi nào (kể cả 400/409 validation) khi gọi service tạo đơn | SQLite `banNhapDon` |
| `DANG_TAO` | `KHONG_RO` *(suy ra khi đọc)* | Hệ thống tự suy ra (`khoLichSu.py:213-214`) | Ở `DANG_TAO` quá `2 phút` (`KET_DANG_TAO_MS`) do Express sập/mất kết nối sau bước giữ chỗ | *(không ghi DB)* |

### 1.2. Luồng phân loại & phản hồi của Trợ lý AI (`POST /troLyAi/hoiDap`)

| Trạng thái đầu vào | Chế độ / Phản hồi đầu ra | Điều kiện (theo code) | Bảng bị ảnh hưởng |
|---|---|---|---|
| Bất kỳ câu hỏi nào vi phạm chính sách | `cheDo = 'TU_CHOI'`, `loaiPhanHoi = 'TRA_LOI'` | `laYeuCauKhongDuocPhep` khớp (tạo hộ/duyệt/xóa/đổi lương) — chặn trước khi gọi LLM (`trichXuat.py:266`) | SQLite `tinNhan` |
| Đang dở `HOI_LAI` / `BAN_NHAP` + câu hủy | `cheDo = 'LLM'`, `loaiPhanHoi = 'TRA_LOI'` | `laYeuCauHuyDangDo` khớp; hủy bản nháp nếu đang ở `BAN_NHAP` (`trichXuat.py:271-277`) | SQLite `tinNhan`, `banNhapDon` |
| Không đang dở & không có ý định tạo đơn (hoặc LLM không chọn tool) | RAG: `LLM` / `KHONG_TIM_THAY` / `DU_PHONG`, `loaiPhanHoi = 'TRA_LOI'` | Truy hồi ChromaDB lọc `taiLieuHienCo` + ngưỡng `NGUONG_DIEM_RAG` + hậu kiểm `[n]` (`rag/hoiDap.py:244-279`) | SQLite `tinNhan` |
| LLM chọn `xemQuyPhep` | `cheDo = 'LLM'`, `loaiPhanHoi = 'QUY_PHEP'` | Đọc số liệu `quyPhep` (và `quyNamSau`) do Express gửi kèm (`trichXuat.py:343-346`) | SQLite `tinNhan` |
| LLM chọn tool tạo đơn nhưng thiếu/sai trường | `cheDo = 'LLM'`, `loaiPhanHoi = 'HOI_LAI'` | Lưu tham số đã trích vào `tinNhan.duLieuJson` để gộp lượt sau (`trichXuat.py:366-372`) | SQLite `tinNhan` |
| LLM chọn tool tạo đơn và đủ trường | `cheDo = 'LLM'`, `loaiPhanHoi = 'XEM_TRUOC_DON'` | Tạo `banNhapDon` (`CHO_XAC_NHAN`) cùng transaction với cặp tin nhắn (`trichXuat.py:375-389`) | SQLite `tinNhan`, `banNhapDon` |

### 1.3. Luồng Báo cáo AI Text-to-SQL (`POST /baoCaoAi/truyVan`)

| Chế độ phạm vi (Express tính từ JWT) | Đầu ra | Điều kiện (theo code) | Bảng bị ảnh hưởng |
|---|---|---|---|
| `TOAN_CONG_TY` (`giamDoc`, `HR`), `PHONG_BAN` (`quanLy` có phòng), `HE_THONG` (`Admin`), `CA_NHAN` (`nhanVien`) | `KET_QUA` / `TU_CHOI` / `DU_PHONG` | Lọc nhanh regex → LLM sinh JSON → AST `sqlglot` kiểm tra & viết lại subquery ép phạm vi + `LIMIT <= 200` → chạy bằng `aiReadonly` (retry 1 lần nếu lỗi SQL) → xóa `sql` khỏi response | MySQL `nhatkyhethong` (`AI_TEXT_TO_SQL`, lưu cả câu bị từ chối/lỗi) |

### 1.4. Các thao tác không hoàn tác được
- **`xoaPhien` (`DELETE /troLyAi/phien/:id`):** Xóa cứng phiên ở MySQL và toàn bộ `tinNhan` + `banNhapDon` cùng `phienId` trong SQLite, không thể khôi phục.
- **`xacNhanBanNhap` khi tạo đơn thành công (`DA_TAO`):** Đã ghi bản ghi thật vào `dondexuatnghiphep` / `yeucaudieuchinhchamcong`; muốn hủy phải sang module Nghỉ phép / Chấm công để hủy đơn.

---

## 2. Lỗi mới phát hiện (đã tự kiểm chứng trên code, chưa có trong đợt 1)

### Lỗi 1 — `Trung bình` | `backend/src/services/troLyAiService.js:362-379` & `ai-service/functionCalling/api.py:24-29`
- **Kịch bản với số liệu cụ thể:**
  Nhân viên nhận thẻ bản nháp `NGHI_PHEP` (`id = "abc"`, `trangThai = "CHO_XAC_NHAN"`, `ngayBatDau = "2026-12-21"`, `ngayKetThuc = "2026-12-22"`, `lyDo = "Nghỉ việc gia đình"`).
  1. Trên thẻ xem trước, nhân viên chỉnh nhanh `ngayBatDau = "2026-12-20"` (trùng với đơn nghỉ đã có) hoặc gõ nhầm `lyDo = "Đi"` (2 ký tự, `< 5`) rồi bấm **Xác nhận** (`POST /troLyAi/banNhap/abc/xacNhan`).
  2. `troLyAiService.js:364` chuyển nguyên tử bản nháp từ `CHO_XAC_NHAN` → **`DANG_TAO`**.
  3. `nghiPhepService.taoDon` từ chối với **`400` / `409`** (không ghi gì vào MySQL).
  4. Khối `catch` tại dòng `374` chuyển bản nháp từ `DANG_TAO` → **`LOI`**. Vì `CHUYEN_HOP_LE` (`api.py:24-29`) không cho chuyển ra khỏi `LOI`, bản nháp bị **khóa chết vĩnh viễn** (`409: "Bản nháp không còn dùng được, vui lòng yêu cầu Trợ lý soạn lại"`). Người dùng mất toàn bộ dữ liệu vừa chỉnh sửa và phải nhờ AI gọi LLM soạn lại từ đầu chỉ vì một lỗi nhập liệu nhỏ.
- **Đúng ra phải thế nào:** Khi lỗi là lỗi validation/nghiệp vụ 4xx xác định (`loi instanceof LoiUngDung`, MySQL chưa tạo đơn), bản nháp phải quay lại `CHO_XAC_NHAN` để người dùng sửa ngay trên thẻ và bấm Xác nhận lại; chỉ chuyển sang `LOI` khi gặp lỗi hệ thống 5xx không xác định.
- **Cách sửa không đổi schema:**
  - Tại `ai-service/functionCalling/api.py:24-29`: bổ sung `(khoLichSu.DANG_TAO, khoLichSu.CHO_XAC_NHAN)` vào `CHUYEN_HOP_LE`.
  - Tại `backend/src/services/troLyAiService.js:371-378`: nếu `loi instanceof LoiUngDung` thì gọi `chuyenTrangThai(nguoiDung, banNhapId, 'DANG_TAO', 'CHO_XAC_NHAN')`; ngược lại mới chuyển sang `'LOI'`.

### Lỗi 2 — `Trung bình` | `ai-service/functionCalling/trichXuat.py:352-365`
- **Kịch bản với số liệu cụ thể:**
  1. **Lượt 1:** Nhân viên nhắn *"Xin nghỉ phép năm nửa ngày thứ 2 21/12/2026"* (chưa nói lý do). AI trả `HOI_LAI` kèm `thamSo = { maLoaiNghiPhep: "PHEP_NAM", ngayBatDau: "2026-12-21", ngayKetThuc: "2026-12-21", nuaNgay: True }`.
  2. **Lượt 2:** Nhân viên đổi ý sang ngày sớm hơn và bổ sung lý do: *"À đổi sang 20/12 nhé, lý do đi khám bệnh"*. LLM trích `thamSoMoi = { ngayBatDau: "2026-12-20", lyDo: "đi khám bệnh" }` (không gửi `ngayKetThuc` vì chỉ xin 1 ngày).
  3. Tại dòng `354`, `thamSo` gộp thành `{ ngayBatDau: "2026-12-20", ngayKetThuc: "2026-12-21", nuaNgay: True, ... }`.
  4. Dòng `360` chỉ kéo `ngayKetThuc = ngayBatDau` khi `ngayKetThuc < ngayBatDau` (`"2026-12-21" < "2026-12-20"` là **`False`**) nên giữ nguyên `ngayKetThuc = "2026-12-21"`.
  5. Dòng `363-364` thấy `ngayBatDau != ngayKetThuc` nên **âm thầm đặt `nuaNgay = False`**. Kết quả: yêu cầu đổi đơn **0,5 ngày (`21/12`) → (`20/12`)** bị AI biến thành đơn nghỉ **2 ngày nguyên (`20/12–21/12`)**! (Tương tự nếu đơn 1 ngày `25/12` đổi sang `22/12` sẽ biến thành đơn 4 ngày `22/12–25/12`.)
- **Đúng ra phải thế nào:** Nếu lượt trước là đơn 1 ngày (`ngayBatDau == ngayKetThuc`) hoặc `nuaNgay == True`, mà lượt mới chỉ thay đổi `ngayBatDau` (không nêu `ngayKetThuc` mới), phải cập nhật `ngayKetThuc = ngayBatDau` để giữ đúng đơn 1 ngày / nửa ngày.
- **Cách sửa không đổi schema:** Tại `ai-service/functionCalling/trichXuat.py:356-362`, bổ sung điều kiện `donCuMotNgay = dangDo["thamSo"].get("ngayBatDau") == dangDo["thamSo"].get("ngayKetThuc")`; khi `"ngayBatDau" in thamSoMoi and "ngayKetThuc" not in thamSoMoi`, nếu `donCuMotNgay` hoặc `thamSo.get("nuaNgay")` là `True` hoặc `ngayKetThuc < ngayBatDau` thì gán `thamSo["ngayKetThuc"] = thamSo["ngayBatDau"]`.

### Lỗi 3 — `Trung bình` | `ai-service/textToSql/ketNoiCsdl.py:68-78` & `ai-service/textToSql/sinhSql.py:93-95, 134`
- **Kịch bản với số liệu cụ thể:**
  Triển khai MariaDB trên Docker / Linux server / CI có múi giờ mặc định `UTC`. Vào lúc **`06:30` sáng ngày `01/04/2026` giờ Việt Nam** (`23:30 UTC` ngày `31/03/2026`):
  1. Express truyền `ngayHienTai = "2026-04-01"` (`baoCaoAiService.js:93`), nhưng prompt mẫu tại `sinhSql.py:93, 95, 134` lại hướng dẫn LLM dùng hàm SQL `CURDATE()` / `CURRENT_DATE` (`DATE_FORMAT(CURDATE(), '%Y-%m-01')`, `YEAR(CURDATE())`, `ngayChamCong < CURRENT_DATE`).
  2. `ketNoiCsdl.py:68-78` mở kết nối PyMySQL **không thiết lập `SET time_zone = '+07:00'`**.
  3. Khi Giám đốc hỏi *"Ai đi muộn nhiều nhất tháng này?"*, MariaDB tính `CURDATE() = '2026-03-31'` → trả về số liệu **tháng 3/2026** thay vì tháng 4/2026. Tương tự, lúc `06:00` sáng `01/01/2027` giờ VN, câu hỏi *"năm nay"* chạy `YEAR(CURDATE())` trả về dữ liệu **năm 2026**!
- **Đúng ra phải thế nào:** Kết nối `aiReadonly` phải đồng bộ múi giờ `+07:00` (`Asia/Ho_Chi_Minh`) khớp với `ngayHienTai` của Express.
- **Cách sửa không đổi schema:** Thêm `init_command="SET time_zone = '+07:00'"` vào `pymysql.connect(...)` tại `ai-service/textToSql/ketNoiCsdl.py:68-78`.

### Lỗi 4 — `Nhẹ` | `ai-service/functionCalling/trichXuat.py:166-183`
- **Kịch bản với số liệu cụ thể:**
  Nhân viên nhắn: *"Điều chỉnh công hôm qua giờ vào 17:30, giờ ra 08:30, lý do quên chấm công"*.
  `_kiemTraDieuChinhCong` (`trichXuat.py:174-178`) chỉ kiểm từng giờ khớp regex `HH:MM`, **không kiểm `gioVaoDeXuat < gioRaDeXuat`**, nên vẫn sinh thẻ bản nháp `CHO_XAC_NHAN` sai logic. Khi nhân viên bấm Xác nhận mới bị `chamCongService.taoYeuCau` trả `400` (và dính Lỗi 1 khiến bản nháp chết ở `LOI`).
- **Đúng ra phải thế nào:** Phát hiện ngay `gioRaDeXuat <= gioVaoDeXuat` ở bước `_kiemTraDieuChinhCong` và trả `HOI_LAI` yêu cầu người dùng xác nhận lại giờ vào/ra.
- **Cách sửa không đổi schema:** Tại `ai-service/functionCalling/trichXuat.py:177`, thêm kiểm tra `if "gioVaoDeXuat" in thamSo and "gioRaDeXuat" in thamSo and thamSo["gioRaDeXuat"] <= thamSo["gioVaoDeXuat"]:` → xóa 2 trường giờ và thêm `"khoangGio"` vào `thieu` (kèm nhãn trong `NHAN_TRUONG`).

> **Các mục đã tự kiểm tra và xác nhận AN TOÀN (không phải lỗi):**
> - Tính `soNgayNghi` trên thẻ bản nháp (`troLyAiService.js:221`): `tinhSoNgayNghi` đã tự gọi `laNgayNghiChung(ngay)` nên loại trừ đúng cuối tuần và ngày lễ giống `nghiPhepService.taoDon`.
> - Bấm Xác nhận song song với gửi tin nhắn tạo bản nháp mới trong cùng phiên: `themLuotHoiDap` chỉ hủy bản nháp còn `CHO_XAC_NHAN`, không chạm vào bản nháp đã chuyển sang `DANG_TAO`.
> - Phạm vi `bangtonghopluong` cho `CA_NHAN` / `PHONG_BAN` trong Text-to-SQL (`kiemTraSql.py:296, 343-348`): `tongChiPhiLuong` nằm trong `cotCam` và chỉ lộ các bảng `DA_DUYET` để join lấy `thang`/`nam`.

---

## 3. Điểm bất hợp lý so với pháp luật & thực tế doanh nghiệp Việt Nam

*(Đã loại bỏ các điểm đã nêu ở đợt 1: gửi trích đoạn RAG lên LLM ngoài theo NĐ 13/2023, thiếu OCR PDF scan, chưa phân quyền tài liệu RAG theo vai trò, chưa có AI Evaluation Benchmark.)*

1. **Lưu trữ vô thời hạn lịch sử chat chứa dữ liệu cá nhân nhạy cảm không mã hóa (`Nghị định 13/2023/NĐ-CP` Điều 2 khoản 4 & Điều 16):**
   - Trong thực tế, nhân viên nhắn với Trợ lý AI tạo đơn thường nêu lý do nhạy cảm (bệnh lý, thai sản, việc tang gia đình). Toàn bộ nội dung này đang lưu văn bản thuần (plaintext) vô thời hạn trong tệp SQLite cục bộ `ai-service/duLieu/lichSu.db`, chưa có cơ chế tự động xóa theo thời hạn lưu trữ (retention TTL) và khi nhân viên nghỉ việc cũng không tự dọn lịch sử chat cũ.
   - *Chưa chắc chắn:* Mức độ yêu cầu mã hóa tệp lưu trữ cục bộ (encryption at rest) theo NĐ 13/2023 đối với hệ thống nội bộ doanh nghiệp nhỏ tùy vào đánh giá tác động xử lý dữ liệu cá nhân (DPIA) của từng doanh nghiệp.
2. **Phạm vi hành động (Function Calling) mới chỉ hỗ trợ 2 thao tác tự phục vụ của nhân viên (`NGHI_PHEP`, `DIEU_CHINH_CONG`):**
   - Các vai trò quản lý (`quanLy`, `HR`, `giamDoc`) hiện chỉ dùng AI ở chiều đọc (RAG + Text-to-SQL), chưa thể ra lệnh qua chat để soạn nhanh bản nháp đề xuất khen thưởng/kỷ luật hay xem/xử lý danh sách đơn đang chờ mình duyệt (có bước xác nhận Human-in-the-loop).
3. **Bản nháp tạo đơn vắt qua mốc `00:00` (giao ngày / giao tháng):**
   - Bản nháp có `TTL = 30 phút`. Nếu nhân viên tạo bản nháp lúc `23:50` ngày `31/12` (ví dụ *"nghỉ ngày mai"*) rồi bấm Xác nhận lúc `00:05` ngày `01/01`, dữ liệu ngày tuyệt đối (`2027-01-01`) và validation ở `nghiPhepService` vẫn đúng, nhưng nếu tạo bản nháp điều chỉnh công *"hôm nay"* lúc `23:50` thì sau `00:00` đã thành *"hôm qua"* và nếu tháng cũ vừa chốt công thì sẽ gặp lỗi xác nhận.

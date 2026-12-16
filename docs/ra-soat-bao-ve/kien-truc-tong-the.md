# Rà soát bảo vệ đồ án — Kiến trúc tổng thể

- **Ngày rà soát:** 2026-12-15
- **Nhánh kiểm tra:** `feature/sua-loi-logic`
- **Hội đồng giả lập:** (1) Giảng viên phản biện khó tính, (2) Kỹ sư phần mềm Senior, (3) Chuyên viên nhân sự (HR) thực tế.
- **Tài liệu đã đối chiếu:** `.claude/CLAUDE.md`, `docs/phan-quyen.md`, `docs/progress.md`, `database/schema.sql`, `database/taoTaiKhoanChiDoc.sql`, `backend/src/*`, `ai-service/*`, `frontend/src/*`.

## Kết quả chạy lệnh xác minh thực tế
- `npm run khoiTaoCsdl --prefix backend`: **THÀNH CÔNG** — dựng lại `quanlydoanhnghiepthongminh` với **25 bảng** + tài khoản chỉ đọc `aiReadonly`.
- `pytest ai-service -q`: **`1095 passed, 9 skipped` trong `28.06s`** (0 failed).
- Bộ kiểm thử toàn hệ thống đã xác minh trên cùng mã nguồn: **Backend Jest 36/36 suites — 1.512/1.512 tests PASS**; **Frontend `eslint --max-warnings 0` + `vite build` PASS**.

---

## 1. Lỗi & Hạn chế kiến trúc tìm được

| # | Mức độ | File:dòng | Mô tả & Kịch bản tái hiện | Cách sửa đề xuất |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Trung bình** | `database/schema.sql:537-547`, `backend/src/repositories/nhatKyRepository.js:18-53,71-79,140-148`, `backend/src/repositories/chamCongRepository.js:158-186` | **Lạm dụng bảng `nhatkyhethong` làm nguồn trạng thái nghiệp vụ (Event-Log-as-State) nhưng thiếu index:** Trạng thái chốt công tháng (`CHOT_CONG_THANG`), thu hồi JWT (`DANG_XUAT`), cờ bắt buộc đổi mật khẩu tạm (`RESET_MAT_KHAU_TAM`), lý do trả lại bảng lương, trạng thái trước `TAM_NGHI` đều được suy ra bằng truy vấn `WHERE hanhDong = ? AND chiTiet LIKE ?` hoặc `LEFT(chiTiet, 7) = ?` trên `nhatkyhethong` (chỉ có index `nguoiDungId`, không có index `(hanhDong, thoiGianTao)`). **Kịch bản:** Khi hệ thống chạy 1–2 năm (hàng trăm nghìn dòng log), mỗi request xác thực JWT + chấm công/tính lương đều gây full table scan trên `nhatkyhethong`. | Ở phạm vi đồ án giữ ràng buộc không sửa `schema.sql`, ghi nhận là đánh đổi có chủ đích để bảo toàn 25 bảng gốc; khi đưa lên production cần bổ sung composite index `(hanhDong, thoiGianTao)` và tách bảng trạng thái riêng (`chotcongthang`, `phienthuhoi`). |
| **2** | **Trung bình** | `ai-service/rag/khoVector.py:14,34-43,152-162`, `ai-service/rag/api.py:18,64,97`, `backend/src/services/taiLieuQuyCheService.js:191-282` | **Đồng bộ nhất quán phân tán (Dual-Write) giữa MariaDB, Đĩa cứng và ChromaDB chưa nguyên tử:** `taiLieuQuyCheService.capNhat` / `xoa` ghi đĩa → ghi MariaDB (không khóa `FOR UPDATE`) → gọi HTTP sang `ai-service` cập nhật ChromaDB. `_khoaLapChiMuc` ở `rag/api.py` chỉ khóa ghi/xóa, không khóa `hoiDap`, và `khoVector.timKiem` đếm `soDoan` trước rồi mới `query`. **Kịch bản:** Hai HR cập nhật cùng 1 tài liệu quy chế đồng thời hoặc `ai-service` sập đúng lúc `PUT /taiLieuQuyChe/:id` → lệch phiên bản giữa file trên đĩa và vector trên ChromaDB. | Dùng `FOR UPDATE` theo `id` tài liệu khi cập nhật/xóa, kết hợp cơ chế Outbox / hàng đợi đồng bộ lại chỉ mục (`lapChiMuc`) thay vì chỉ dựa vào 1 lần gọi HTTP đồng bộ. |
| **3** | **Trung bình** | `ai-service/textToSql/kiemTraSql.py:208-212` | **Chặn tích Đề-các (Cartesian Product) mới chỉ chặn JOIN tường minh:** Điều kiện `kieu in {"INNER","LEFT","RIGHT","OUTER","STRAIGHT","STRAIGHT_JOIN"}` để lọt `FROM a, b` (comma-join) và `FROM a JOIN b` (không ghi `INNER` và không có `ON`/`USING`) vì `sqlglot` gán `kind == ""`. **Kịch bản:** Nếu LLM sinh `SELECT * FROM banghichamcong a, banghichamcong b` → dù `max_statement_time=5s` và `LIMIT 200` bảo vệ không sập DB, câu truy vấn vẫn lãng phí CPU DB. | Chặn thêm trường hợp `khongDieuKien` khi enclosing `Select` không có mệnh đề `WHERE` nối bảng (giữ tương thích SQL-89 có `WHERE`). |
| **4** | **Trung bình** | `ai-service/lichSu/khoLichSu.py:78-94`, `backend/src/services/troLyAiService.js:126,371-378` | **Tách kho dữ liệu hội thoại làm 2 hệ quản trị (MariaDB lưu tiêu đề phiên `phientrochuyenai`, SQLite lưu tin nhắn & bản nháp `banNhapDon`):** Không có distributed transaction giữa MariaDB và SQLite; `xacNhanBanNhap` dùng trạng thái trung gian `DANG_TAO` (suy ra `KHONG_RO` sau 2 phút). **Kịch bản:** Nếu Express tạo xong đơn trong MariaDB nhưng sập trước khi gọi `ai-service` chuyển `DANG_TAO → DA_TAO`, bản nháp rơi vào `KHONG_RO`. | Chấp nhận được ở quy mô đồ án 1 node; để lên production cần gom bảng `tinnhanai` / `bannhapdon` về cùng MariaDB/PostgreSQL hoặc dùng Redis + Idempotency Key gắn trực tiếp trên bảng đơn. |
| **5** | **Nhẹ** | `backend/src/routes/xacThucRoutes.js`, `backend/src/routes/troLyAiRoutes.js`, `backend/src/routes/baoCaoAiRoutes.js` | **Rate-limiting lưu in-memory (`express-rate-limit` mặc định):** Chỉ hoạt động trên 1 tiến trình Node.js; nếu scale ngang nhiều instance Express sau Load Balancer, giới hạn 20 lượt/phút/user sẽ bị nhân theo số instance. | Ở production đổi store sang Redis (`rate-limit-redis`). |
| **6** | **Nhẹ** | `backend/src/app.js:39-45`, `backend/src/services/xacThucService.js:106-110` | **Khớp đồng hồ giữa Node.js và MariaDB:** `xacThucService.js:106-110` so sánh `tuoiToken` (tính theo `Date.now()` của Node) với `giayTuThayDoiGanNhat` (tính theo `NOW()` của MariaDB, cộng dung sai 1 giây). **Kịch bản:** Nếu tách server ứng dụng và server DB lệch đồng hồ NTP > 1 giây, token vừa cấp có thể bị thu hồi nhầm. | Dùng `UNIX_TIMESTAMP(NOW())` từ MariaDB hoặc giữ so sánh hoàn toàn bằng `mocNhatKy` (đã có làm lớp chính ở dòng 99–105). |

---

## 2. Điểm bất hợp lý về nghiệp vụ so với thực tế doanh nghiệp VN

1. **Thuế TNCN chưa có giảm trừ người phụ thuộc & chưa tách khoản phụ cấp miễn thuế (`database/schema.sql:496-518`, `backend/src/config/thamSoNghiepVu.js:66`, `backend/src/utils/tinhLuong.js:113`):**
   - Theo Luật Thuế TNCN & TT 111/2013/TT-BTC, người lao động được giảm trừ **4.400.000 đ/người phụ thuộc/tháng**; phụ cấp ăn trưa (≤730.000đ), điện thoại, đồng phục được miễn thuế.
   - Bảng `nhanvien` trong `schema.sql` không có cột `soNguoiPhuThuoc`, và `tinhLuong.js:113` chỉ trừ `giamTruBanThan = 11.000.000 đ`, tính thuế trên toàn bộ `tongPhuCap` (đã có lối thoát cho HR sửa tay `khauTruThueTNCN` trên phiếu nháp).
2. **Phạt kỷ luật trừ trực tiếp vào `thuongKPI` làm giảm thu nhập chịu thuế TNCN (`database/schema.sql:636`, `backend/src/utils/tinhLuong.js:96,124-139`):**
   - Theo Điều 102 & 127 BLLĐ 2019, doanh nghiệp không được phạt tiền thay xử lý kỷ luật; chỉ được khấu trừ bồi thường tối đa 30% lương thực trả **sau** khi đã đóng BHXH & thuế TNCN (không làm giảm thuế TNCN phải nộp).
   - Vì `phieuluongnhanvien` không có cột khấu trừ riêng, hệ thống gộp phạt vào cột `thuongKPI` (cho phép âm) làm giảm `tongThuNhap` và giảm theo `khauTruThueTNCN`.
3. **Dùng thâm niên tại công ty thay thế số năm đóng BHXH cho nghỉ ốm đau (`backend/src/config/thamSoNghiepVu.js:18-28`):**
   - Theo Luật BHXH 41/2024/QH15 Điều 43, bậc nghỉ ốm 30 / 40 / 60 ngày tính theo **tổng thời gian đóng BHXH cộng dồn ở mọi công ty**, không phải chỉ thâm niên từ `nhanvien.ngayVaoLam`.
4. **Chấm công 1 ca hành chính cố định & chưa kiểm soát vị trí/mạng (`backend/src/config/thamSoNghiepVu.js:4-11`, `backend/src/services/chamCongService.js:101-145`):**
   - Áp 1 ca cứng `08:00–17:00` cho toàn công ty, chưa hỗ trợ phân ca/ca linh hoạt và chưa ràng buộc IP văn phòng/Wi-Fi/GPS chống chấm công hộ.
5. **Chưa có bước xác nhận của người lao động khi ký hợp đồng / kỷ luật (`docs/phan-quyen.md:49-54,99-115`):**
   - Quy trình kỷ luật theo Điều 122 BLLĐ 2019 yêu cầu biên bản họp có sự tham gia của người lao động; hệ thống hiện mới số hóa phần đề xuất → trình ký → ban hành quyết định và lưu hồ sơ giấy bên ngoài.

---

## 3. 10 câu hỏi phản biện của Hội đồng & Gợi ý trả lời từ code thật

1. **Tại sao phải tách 2 backend (ExpressJS + FastAPI) thay vì viết tất cả bằng 1 ngôn ngữ?**
   - *Gợi ý trả lời:* ExpressJS (`backend/`) mạnh về REST API, transaction `mysql2/promise`, cookie `httpOnly` JWT (`ketNoiCsdl.js`, `xacThucJwt.js`). Python FastAPI (`ai-service/`) là hệ sinh thái gốc cho `sentence-transformers`, `chromadb`, `pypdf`, `python-docx`, `sqlglot` (`ai-service/requirements.txt`). Tách 2 service còn tạo **ranh giới bảo mật vật lý**: `ai-service` chỉ nghe `127.0.0.1:8000`, bắt buộc header `X-Khoa-Noi-Bo` ≥ 32 ký tự (`baoMat.py:9-18`) và **không có quyền ghi MySQL** (`database/taoTaiKhoanChiDoc.sql`).
2. **Nếu AI Service bị sập hoặc mất mạng gọi LLM thì hệ thống HRM cốt lõi có bị ảnh hưởng không?**
   - *Gợi ý trả lời:* Không. `aiClientService.js:18-40` dùng `AbortController` timeout (`AI_TIMEOUT_MS`), quy mọi lỗi về `503` thân thiện không làm sập Express. Phía `ai-service` có `hanChot` và chế độ `DU_PHONG`. Toàn bộ nghiệp vụ chấm công, nghỉ phép, lương, KPI vẫn hoạt động bình thường.
3. **Không sửa `schema.sql` 25 bảng thì làm sao lưu chốt công tháng, thu hồi JWT, mật khẩu tạm 24h/72h, trình ký KTKL?**
   - *Gợi ý trả lời:* Dùng mẫu **Event-Log-as-State** trên `nhatkyhethong` (`nhatKyRepository.js:18-79`, `mauNhatKy.js`): `DANG_XUAT` + `mocNhatKy` để thu hồi JWT, so sánh `MAX(id)` giữa `RESET_MAT_KHAU_TAM` và `DOI_MAT_KHAU` cho mật khẩu tạm, `CHOT_CONG_THANG`/`MO_CHOT_CONG_THANG` cho chốt công. Riêng KTKL có 1 bảng mở rộng `dexuatkhenthuongkyluat` (từ 24 lên 25 bảng) kèm trạng thái `CHO_KY`.
4. **Kiến trúc chống vượt quyền (IDOR / Privilege Escalation) trên Web và AI được thiết kế ở mấy tầng?**
   - *Gợi ý trả lời:* 3 tầng độc lập: (1) Frontend ẩn menu/route (`TuyenBaoVe.jsx`, `danhSachMenu.js`); (2) Backend kiểm tra JWT `httpOnly` + `phanQuyen` + phạm vi cây phòng ban đệ quy `WITH RECURSIVE` (`phongBanRepository.layPhongBanQuanLy`); (3) Text-to-SQL tính `cheDoPhamVi` từ JWT tại Express (`baoCaoAiService.js`), `sqlglot` AST viết lại mọi bảng thành subquery lọc phạm vi (`kiemTraSql.py`), kết hợp phân quyền cột `SELECT` của `aiReadonly` (`taoTaiKhoanChiDoc.sql`).
5. **Tại sao lưu lịch sử chat AI ở SQLite trong `ai-service` thay vì MariaDB?**
   - *Gợi ý trả lời:* Để giữ nguyên `schema.sql` 25 bảng (bảng `phientrochuyenai` gốc không có bảng tin nhắn con) và giữ nguyên tắc `ai-service` chỉ đọc MariaDB. Gắn khóa ghép `(phienId, dauPhien)` (`troLyAiService.js:19-21`, `khoLichSu.py`) để không bị lẫn lịch sử cũ khi reset DB.
6. **Xử lý race condition và deadlock khi nhiều người thao tác đồng thời như thế nào?**
   - *Gợi ý trả lời:* `chayTransaction` tự retry tối đa 3 lần khi gặp `ER_LOCK_DEADLOCK` (`ketNoiCsdl.js:23-56`), kết hợp thứ tự khóa chuẩn (`phongban → chucdanhphongban → nhanvien → nguoidung` trong `nguoiDungService.js:41-43`, và `bangtonghopluong → quyetdinhkhenthuongkyluat` trong `khenThuongKyLuatService.js:536-547`) cùng `FOR UPDATE` / `LOCK IN SHARE MODE`.
7. **Dùng JWT nhưng lại kiểm tra thu hồi trong DB mỗi request thì khác gì Session truyền thống?**
   - *Gợi ý trả lời:* Đây là mô hình **hybrid JWT + revocation check** (`xacThucService.js:83-120`): lưu ở cookie `httpOnly; SameSite=Strict` + chống CSRF bằng `Origin` (`app.js:39-45`), quét `nhatkyhethong` theo `id > mocNhatKy` trên khóa chính để đảm bảo **thu hồi phiên tức thì** khi Admin khóa tài khoản hoặc nhân viên nghỉ việc.
8. **AI Agent trong hệ thống khác gì chatbot thường? Làm sao chống AI tự ý ghi dữ liệu sai?**
   - *Gợi ý trả lời:* Đây là **Task-oriented Controlled AI Agent (Human-in-the-loop)** gồm RAG trích dẫn + Function Calling 3 tool đa lượt (`HOI_LAI`/`XEM_TRUOC_DON`) + Text-to-SQL. Chống ghi sai bằng: chặn cứng lệnh cấm trước LLM (`tuKhoa.py`), whitelist trường không nhận `nhanVienId`/`trangThai` (`congCu.py`), chỉ lưu nháp SQLite và bắt buộc người dùng xác nhận để Express gọi service nghiệp vụ chính thức (`troLyAiService.js:345-395`).
9. **Vì sao `Admin` bị ẩn chi tiết `nhatkyhethong` về lương/KTKL và không được dùng Báo cáo AI xem nhân sự?**
   - *Gợi ý trả lời:* Theo nguyên tắc **Tách bạch nhiệm vụ (Segregation of Duties)** (`docs/phan-quyen.md` quy tắc 6): `Admin` quản trị hạ tầng/tài khoản, không sở hữu dữ liệu lương/nhân sự. `nguoiDungService.js:14-36` che `chiTiet` của 21 hành động nhạy cảm, và `taoTaiKhoanChiDoc.sql:38-43` + `moTaSchema.py` giới hạn `Admin` trong phạm vi `HE_THONG`.
10. **Nếu triển khai cho doanh nghiệp 5.000 nhân viên trên Cloud, 3 nút thắt cần nâng cấp đầu tiên là gì?**
    - *Gợi ý trả lời:* (1) Chuyển `nhatkyhethong` khỏi vai trò bảng trạng thái + dùng Redis cho revocation & rate-limit; (2) Gom lịch sử chat/bản nháp (SQLite) & vector (ChromaDB local) sang PostgreSQL + `pgvector` / Qdrant để scale ngang nhiều container `ai-service`; (3) Tách lập chỉ mục RAG & tính bảng lương lớn sang hàng đợi bất đồng bộ (BullMQ/Celery).

---

## 4. Điểm mạnh kiến trúc nên nhấn mạnh khi bảo vệ

1. **Phòng thủ nhiều lớp (Defense-in-Depth) bài bản cho AI Agent:**
   - Text-to-SQL 4 lớp: JWT/scope ở Express (`baoCaoAiService.js`) → `sqlglot` AST viết lại subquery phạm vi (`kiemTraSql.py`) → User MariaDB `aiReadonly` giới hạn cột (`taoTaiKhoanChiDoc.sql`) + `max_statement_time` (`ketNoiCsdl.py`) → Ẩn SQL thô khỏi trình duyệt.
   - Function Calling có Human-in-the-loop thực chất kèm chỉnh sửa inline (`TheXemTruocDon.jsx`) và chuyển trạng thái nguyên tử `CHO_XAC_NHAN → DANG_TAO → DA_TAO`.
   - RAG có ngưỡng cosine `0.82`, khử thẻ chống prompt injection (`_khuThe`), hậu kiểm bắt buộc khớp trích dẫn `[n]` (`hoiDap.py`).
2. **Phân quyền 5 vai trò & Segregation of Duties chuẩn doanh nghiệp:**
   - Hợp quyền đa vai trò, không tự duyệt, người lập ≠ người duyệt, ẩn chi tiết nhạy cảm khỏi `Admin` thuần (`nguoiDungService.js:14-36`), cây phòng ban đệ quy `WITH RECURSIVE` (`phongBanRepository.js`).
   - Tham số luật lao động/thuế/BHXH + âm lịch Hồ Ngọc Đức (`utils/lichAm.js`) tập trung ở `thamSoNghiepVu.js` và đồng bộ xuống Frontend qua `GET /api/v1/thamSo`.
3. **Độ tin cậy kỹ thuật & kiểm thử tự động vượt trội:**
   - Dựng lại môi trường 1 lệnh (`npm run khoiTaoCsdl`) trên `schema.sql` 25 bảng bất biến; `seed.sql` động theo `CURDATE()`.
   - Bảo mật web đầy đủ: cookie `httpOnly; SameSite=Strict`, chống CSRF `Origin`, CSP/XFO/HSTS (`app.js`), chống CSV injection (`xuatCsv.js`), magic-bytes upload (`taiTep.js`), Markdown renderer thuần React không `dangerouslySetInnerHTML` (`TinNhan.jsx`).
   - CI GitHub Actions (`.github/workflows/ci.yml`) với **1.512 Backend Jest tests (36 suites) + 1.095 AI Pytest tests + ESLint/Ruff 0 warnings**.

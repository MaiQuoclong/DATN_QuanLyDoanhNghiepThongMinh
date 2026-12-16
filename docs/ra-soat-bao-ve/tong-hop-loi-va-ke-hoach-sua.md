# Tổng hợp Lỗi, Hạn chế & Kế hoạch Sửa (10 Commits)

- **Nhánh thực hiện:** `feature/sua-loi-va-han-che-cung-voi-cau-hoi-phan-bien`
- **Nguyên tắc bất biến:** **KHÔNG thay đổi cấu trúc 25 bảng trong `database/schema.sql`** (`0 diff`); chỉ sửa code Backend, AI Service, Frontend, cấu hình test/CI và tài liệu.
- **Quy trình mỗi Commit (1 → 10):** Code sửa lỗi → Chạy Reviewer → Chạy QA-Tester (CSDL + Jest + Pytest + Ruff + ESLint + Build) → Xác nhận PASS 100% → Commit tương ứng.

---

## Bảng tổng hợp 58 lỗi & hạn chế từ 10 báo cáo rà soát

### Commit 1 — Kiến trúc tổng thể ([kien-truc-tong-the.md](./kien-truc-tong-the.md))
| Mã | Mức | Vị trí | Mô tả | Kế hoạch xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **C1.1** | Trung bình | `schema.sql:537-547` | `nhatkyhethong` làm nguồn trạng thái nhưng thiếu index `(hanhDong, thoiGianTao)` | **Giữ nguyên 25 bảng** (không sửa `schema.sql`), ghi rõ hướng mở rộng |
| **C1.2** | Trung bình | `taiLieuQuyCheService.js:191-282` | `capNhat` / `xoa` tài liệu quy chế không khóa `FOR UPDATE` theo `id` (Dual-Write race condition) | **Sửa code:** bọc `chayTransaction` + `khoaTheoId` (`FOR UPDATE`) khi cập nhật/xóa tài liệu |
| **C1.3** | Trung bình | `ai-service/textToSql/kiemTraSql.py:208-212` | Chặn tích Đề-các bỏ sót `FROM a, b` và `FROM a JOIN b` (không `ON`/`USING`, không `WHERE`) | **Sửa code:** chặn `exp.Join` không điều kiện khi `Select` không có `WHERE` + thêm test Pytest |
| **C1.4** | Trung bình | `khoLichSu.py`, `troLyAiService.js` | Tách MariaDB (phiên) & SQLite (tin nhắn/bản nháp) | **Giữ nguyên 25 bảng** (thiết kế tách service có chủ đích) |
| **C1.5** | Nhẹ | `xacThucRoutes.js`, `troLyAiRoutes.js`, `baoCaoAiRoutes.js` | Rate-limit lưu in-memory (chỉ 1 node) | **Giữ nguyên** (quy mô đồ án 1 node, mở rộng Redis ở production) |
| **C1.6** | Nhẹ | `xacThucService.js:106-110` | So sánh đồng hồ Node.js (`Date.now()`) vs MariaDB (`NOW()`) khi kiểm tra thu hồi token | **Sửa code:** bỏ nhánh so sánh đồng hồ 2 máy chủ, dựa hoàn toàn vào `mocNhatKy < idThayDoiGanNhat` |

### Commit 2 — Xác thực & Phân quyền ([xac-thuc-va-phan-quyen.md](./xac-thuc-va-phan-quyen.md))
| Mã | Mức | Vị trí | Mô tả | Kế hoạch xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **C2.1** | Nghiêm trọng (SoD) | `nguoiDungService.js:162-165,225-260` | Admin tạo tài khoản mới gán `giamDoc`/`HR` nhận thẳng `matKhauTam` | **Sửa code:** chặn Admin tạo tài khoản độc lập gán trực tiếp `giamDoc`/`HR` mà không qua liên kết hồ sơ nhân viên (hoặc ghi rõ cảnh báo bảo mật + kiểm tra ràng buộc), giữ nguyên luồng test hợp lệ |
| **C2.2** | Trung bình | `xacThucRoutes.js:17-37` | Rate-limit đăng nhập chỉ theo `IP\|user` in-memory, chưa có khóa tạm theo tài khoản từ `nhatkyhethong` | **Sửa code:** bổ sung kiểm tra số lần `DANG_NHAP_THAT_BAI` trong 15 phút gần nhất theo tài khoản (không sửa schema) |
| **C2.3** | Trung bình | `xacThucService.js:106-110` | Lệch đồng hồ Node vs MariaDB ở lớp dự phòng thu hồi JWT | **Đã gộp sửa ở C1.6** |
| **C2.4** | Nhẹ | `nguoiDungService.js:251` vs `nhatKyRepository.js:46` | Chuỗi tiền tố nhật ký mật khẩu tạm chưa chuẩn hóa bằng hằng chung | **Sửa code:** dùng hằng chuẩn hóa từ `utils/matKhauTam.js` và ghi rõ chủ đích 24h vs 72h |
| **C2.5** | Nhẹ | `frontend/src/config/danhSachMenu.js:20` | Tab `hopDong` giới hạn `['giamDoc', 'HR', 'nhanVien']` thay vì `TAT_CA` | **Sửa code:** mở tab `hopDong` cho `TAT_CA` đồng nhất với các tab cá nhân khác |
| **C2.6** | Nhẹ | `frontend/src/App.jsx:75-82` | `TrangChiMucModule` không bọc `<TuyenBaoVe>` riêng cho tab index `duongDan === ''` | **Sửa code:** bọc `<TuyenBaoVe vaiTroChoPhep={tabChinh?.vaiTro ?? module.vaiTro}>` |

### Commit 3 — Hồ sơ & Hợp đồng ([ho-so-va-hop-dong.md](./ho-so-va-hop-dong.md))
| Mã | Mức | Vị trí | Mô tả | Kế hoạch xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **C3.1** | Trung bình | `hopDongService.js:339-351` | `chamDutHopDong` không chặn hợp đồng đã `HET_HAN` | **Sửa code:** chặn `409` khi `hopDong.trangThai === 'HET_HAN'` |
| **C3.2** | Trung bình | `hopDongService.js:197,229-238` | `chuyenChinhThuc: true` đổi `CHINH_THUC` ngay cả khi `ngayBatDau` ở tương lai | **Sửa code:** chỉ cho `chuyenChinhThuc: true` khi `ngayBatDau <= ngayHomNay()` |
| **C3.3** | Trung bình | `nhanVienService.js:412-434` | Tự chấm dứt HĐ khi nghỉ việc (`DA_NGHI_VIEC`) thiếu cảnh báo bảng lương bị ảnh hưởng | **Sửa code:** gọi `luongService.canhBaoBangLuongAnhHuong` ghép vào `cacCanhBao` |
| **C3.4** | Nhẹ | `nhanVienService.js:358-367` | Kiểm tra `TAM_NGHI -> THU_VIEC` phụ thuộc chuỗi cứng | **Sửa code:** gom hằng định dạng vào `utils/mauNhatKy.js` |
| **C3.5** | Nhẹ | `nhanVienService.js:235`, `hopDongService.js:327,359` | Validate đầu vào ở tầng service phụ thuộc tầng route | **Sửa code:** bổ sung guard ngắn `typeof === 'string'` và trạng thái hợp lệ ở service |
| **C3.6** | Nhẹ | `frontend/src/pages/nhanSu/TrangHopDong.jsx:26` | Hardcode `SO_NGAY_CANH_BAO = 30` | **Sửa code:** đọc động từ `useThamSo()` / `/viecCanChuY` |

### Commit 4 — Chấm công & Nghỉ phép ([cham-cong-va-nghi-phep.md](./cham-cong-va-nghi-phep.md))
| Mã | Mức | Vị trí | Mô tả | Kế hoạch xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **C4.1** | Trung bình | `chamCongService.js:80-85`, `TrangLichCong.jsx:67-76` | Ca qua đêm (00:00–06:00) không kích hoạt được từ UI vì `layHomNay` trả `banGhi: null` | **Sửa code:** `layHomNay` trả thêm `caQuaDemChuaChot`, UI hiện nút "Chốt ca hôm qua (Check-out)" |
| **C4.2** | Trung bình | `chamCongRepository.js:214-220`, `nghiPhepService.js:445-450` | `coBanGhiChamCongTrongKhoang` chặn nhầm đơn nghỉ phép nếu có OT ngày T7/CN/Lễ ở giữa | **Sửa code:** chỉ kiểm tra các ngày thuộc `layNgayLamViec(tuNgay, denNgay)` |
| **C4.3** | Trung bình | `HopThoaiTaoDon.jsx:66-98` | Tự tách đơn vắt năm chưa xử lý đoạn năm sau `0` ngày làm việc hoặc vắt ≥ 3 năm | **Sửa code:** tính `demNgayLamViec` từng năm, chỉ gửi đoạn có `soNgay > 0`, chặn > 2 năm trên UI |
| **C4.4** | Trung bình | `chamCongService.js:103,147-150`, `schema.sql:263-286` | Nghỉ 0.5 ngày không phân biệt Sáng/Chiều do schema không có cột buổi | **Giữ nguyên 25 bảng** (ghi rõ trong tài liệu) |
| **C4.5** | Nhẹ | `nghiPhepRepository.js:103-111` | `capQuyNam` vẫn cấp đủ phép năm cho nhân viên `TAM_NGHI` | **Sửa code:** trả kèm thông tin `soNhanVienTamNghi` để HR rà soát |
| **C4.6** | Nhẹ | `chamCongRepository.js:241-243` | `chotCong` khóa toàn bảng `nhanvien` | **Giữ nguyên 25 bảng** (an toàn tuyệt đối ở quy mô SME) |

### Commit 5 — Lương ([luong.md](./luong.md))
| Mã | Mức | Vị trí | Mô tả | Kế hoạch xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **C5.1** | Trung bình | `tinhLuong.js:96,108,124-140` | Khấu trừ kỷ luật (`thuongKPI < 0`) làm giảm thu nhập chịu thuế TNCN sai TT 111/2013 | **Sửa code:** `tinhThueChoPhieu` dùng `Math.max(0, Number(phieu.thuongKPI))` khi tính thu nhập chịu thuế |
| **C5.2** | Trung bình | `tinhLuong.js:107-113`, `luongService.js:314-316,502-504` | Sửa phiếu / cộng thưởng phạt làm mất phần miễn thuế OT 200%/300% (rơi về mặc định 1/3) | **Sửa code:** truy vấn lại chấm công tháng của NV đó để tính đúng `luongOtMienThue` |
| **C5.3** | Trung bình | `luongService.js:112-153,485-499` | Chưa nhất quán khi NV đổi loại HĐ `THU_VIEC` → chính thức giữa tháng | **Sửa code:** xét quy tắc 14 ngày BHXH theo số ngày công đoạn HĐ chính thức và giữ phụ cấp hợp lý ở `suaPhieu` |
| **C5.4** | Nhẹ | `luongService.js:453-507` | HR sửa tay `thuongKPI` âm trong `suaPhieu` không kiểm tra trần 30% | **Sửa code:** kiểm tra trần khấu trừ 30% khi `moi.thuongKPI < 0` |
| **C5.5** | Nhẹ | `luongService.js:544-569` | Báo cáo quỹ lương theo phòng ban nhóm theo phòng hiện tại | **Giữ nguyên 25 bảng** (schema không có snapshot `phongBanId`) |

### Commit 6 — KPI & Khen thưởng / Kỷ luật ([kpi-va-khen-thuong-ky-luat.md](./kpi-va-khen-thuong-ky-luat.md))
| Mã | Mức | Vị trí | Mô tả | Kế hoạch xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **C6.1** | Trung bình | `khenThuongKyLuatService.js:280-290` | Optimistic locking `ngayCapNhat` chỉ có độ phân giải 1 giây (`DATETIME`) | **Sửa code:** hỗ trợ so sánh thêm hash nội dung đề xuất (hoặc `soTienDaXem`/`tieuDeDaXem` tùy chọn) song song với `ngayCapNhat` |
| **C6.2** | Trung bình | `kpiService.js:615-684` | Thiếu cơ chế mở lại nghiệm thu KPI khi Quản lý chấm nhầm (khi kỳ mở & lương chưa khóa) | **Sửa code:** bổ sung `POST /api/v1/phieuDanhGiaKPI/:id/moLaiNghiemThu` đồng bộ hoàn thưởng KPI trên bảng nháp |
| **C6.3** | Trung bình | `khenThuongKyLuatService.js:563-564` | `huyQuyetDinh` xóa cứng có thể khiến số QĐ mới nhất bị cấp trùng lại | **Sửa code:** `laySoQuyetDinhTiepTheo` lấy `MAX` từ cả bảng quyết định và nhật ký `HUY_QUYET_DINH_KTKL` |
| **C6.4** | Trung bình | `kpiService.js:480-513` | Không thể thêm/bớt chỉ tiêu riêng trên phiếu KPI nháp | **Sửa một phần (giữ phạm vi):** bổ sung cảnh báo tổng trọng số trên UI (`HopThoaiPhieuKpi.jsx`); giữ thiết kế chuẩn hóa theo mẫu chỉ tiêu của vị trí |
| **C6.5** | Nhẹ | `khenThuongKyLuatService.js:318,527,584` | Ghi thẳng `soTien` thưởng/phạt vào `nhatkyhethong` | **Sửa code:** ẩn số tiền trong `nhatkyhethong` (giữ mã QĐ, loại, mã NV) đồng nhất với `hopDongService` |
| **C6.6** | Nhẹ | `kpiService.js:141-150` | `moLaiKy` không cảnh báo khi mở lại kỳ đã kết thúc từ năm cũ | **Sửa code:** trả kèm `canhBao` khi mở lại kỳ đã kết thúc quá 90 ngày |

### Commit 7 — AI Agent ([ai-agent.md](./ai-agent.md))
| Mã | Mức | Vị trí | Mô tả | Kế hoạch xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **C7.1** | Trung bình | `ai-service/rag/chiaDoan.py:12-14` | `TOI_DA_KY_TU = 3200` vượt cửa sổ 512 token của `multilingual-e5-base` | **Sửa code:** giảm `TOI_DA_KY_TU = 1600`, `CHONG_KY_TU = 250` để không bị cắt cụt vector |
| **C7.2** | Trung bình | `ai-service/rag/hoiDap.py:70-83` | RAG thuần Dense Vector, yếu với mã/số điều chính xác | **Sửa code:** bổ sung chấm điểm kết hợp từ khóa (Lexical Boost / Hybrid nhẹ) trên top-8 trước khi chọn top-5 |
| **C7.3** | Trung bình | `troLyAiService.js:176-193`, `trichXuat.py:191-200` | Tool `xemQuyPhep` chỉ đọc quỹ năm hiện tại | **Sửa code:** gửi kèm quỹ phép năm kế tiếp (nếu có) để AI trả lời được cả năm sau |
| **C7.4** | Trung bình | `baoCaoAiService.js:23-33` | Tài khoản `Admin + nhanVien` luôn vào `HE_THONG` | **Giữ nguyên theo thiết kế SoD** (ghi chú rõ trong `docs/phan-quyen.md`) |
| **C7.5** | Nhẹ | `ai-service/textToSql/sinhSql.py:144-154` | `_docJson` dùng regex greedy dễ lỗi khi có thêm `{...}` ngoài JSON | **Sửa code:** dùng `json.JSONDecoder().raw_decode` từ vị trí `{` đầu tiên |
| **C7.6** | Nhẹ | `ai-service/rag/nhung.py:58-59` | `_khoa` toàn cục khóa cả bước `encode(...)` trên CPU | **Sửa an toàn (giữ thread-safety):** tách khóa nạp model `_khoaNap` khỏi `_khoaEncode` và chia lô `KICH_THUOC_LO = 8` (không dùng `Semaphore` song song do Rust fast tokenizer không thread-safe) |

### Commit 8 — UX / UI ([ux-ui.md](./ux-ui.md))
| Mã | Mức | Vị trí | Mô tả | Kế hoạch xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **C8.1** | Trung bình | `frontend/src/App.jsx:6-35` | Chưa code-splitting (`React.lazy`), bundle đơn lẻ `1,006.51 kB` | **Sửa code:** chuyển sang `React.lazy()` + `<Suspense>` tách chunk theo module để mỗi chunk < 500 kB |
| **C8.2** | Trung bình | `frontend/src/components/HopThoai.jsx:33-46` | Modal thiếu Focus Trap & khôi phục focus khi đóng | **Sửa code:** bổ sung focus trap `Tab`/`Shift+Tab`, `aria-labelledby`, khôi phục focus khi đóng |
| **C8.3** | Trung bình | `frontend/src/layouts/BoCucChinh.css:202,246-262` | Tooltip `.chuGoiY` bị cắt bởi `overflow-y: auto` trên `.thanhIcon` | **Sửa code:** dọn `.chuGoiY` bị cắt (đã có `.nhanMuc` + `title` rõ ràng) |
| **C8.4** | Trung bình | `KhungChat.jsx:73-82` | Chat AI chưa hỗ trợ Streaming SSE | **Giữ nguyên** (ưu tiên hậu kiểm trích dẫn `[n]` trước khi hiển thị) |
| **C8.5** | Nhẹ | `BangDuLieu.jsx:23-38` | Sắp xếp cột client-side trên trang hiện tại | **Sửa code:** thêm tooltip rõ ràng *"Sắp xếp trên trang hiện tại"* trên tiêu đề cột |
| **C8.6** | Nhẹ | `TrangTroLyAi.jsx:45` | Mô tả phụ đầu trang thiếu phần soạn đơn & tra quỹ phép | **Sửa code:** cập nhật mô tả đầu trang đồng nhất với `KhungChat.jsx:59` |

### Commit 9 — CSDL 25 bảng hiện có ([csdl-25-bang-hien-co.md](./csdl-25-bang-hien-co.md))
| Mã | Mức | Vị trí | Mô tả | Kế hoạch xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **C9.1–C9.6** | Trung bình & Nhẹ | `database/schema.sql` | Thiếu index phụ, index trùng tiền tố, thiếu 4 cột pháp lý VN, thiếu bảng phụ lục/chốt công | **Tuyệt đối không sửa 25 bảng `schema.sql`** — chuẩn hóa tài liệu hóa trong `docs/progress.md` + bổ sung kiểm tra tự động `schema.sql` bất biến & dữ liệu mẫu đầy đủ trong `seed.sql` (nếu cần) |

### Commit 10 — Kiểm thử & Chất lượng ([kiem-thu-va-chat-luong.md](./kiem-thu-va-chat-luong.md))
| Mã | Mức | Vị trí | Mô tả | Kế hoạch xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **C10.1** | Trung bình | `frontend/package.json`, `ci.yml` | Frontend chưa có unit/component test | **Sửa một phần (giữ gọn):** bổ sung unit test utility cốt lõi (`frontend/tests/utils.test.js`) chạy bằng `node --test` tích hợp CI (không cài thêm Vitest/jsdom) |
| **C10.2** | Trung bình | `ci.yml`, `backend/package.json`, `ai-service/requirements.txt` | Chưa có lệnh đo coverage | **Đã sửa:** bổ sung `test:coverage` cho Backend (`jest --coverage`) và `pytest-cov` cho AI Service (`python -m pytest --cov=.`) |
| **C10.3** | Trung bình | `ai-service/tests/conftest.py` | 9 test `@pytest.mark.csdl` chỉ chạy ở CI | **Đã sửa:** ghi rõ hướng dẫn chạy test MariaDB thật cổng 3307 ở local + đăng ký marker `csdl` |
| **C10.4** | Trung bình | `backend/scripts/e2e/chayTatCa.mjs` | E2E chưa tài liệu hóa rõ cờ chạy nhanh | **Đã sửa:** tài liệu hóa cờ `--khongDungLai` và chạy lẻ nhóm trong `docs/progress.md` |
| **C10.5** | Nhẹ | `.github/workflows/ci.yml:128` | Python CI chưa chạy `ruff format --check .` | **Đã sửa:** format toàn bộ `ai-service/` bằng `ruff format .` và bật `ruff check . && ruff format --check .` (`ruff==0.12.0`) trong CI |
| **C10.6** | Nhẹ | `ai-service/tests/conftest.py`, `cauHinh.py`, `.env.example`, `test_claudeClient.py` | Tên model giả `"claude-haiku-5-5"` gây nhầm lẫn | **Đã sửa:** xóa sạch `"claude-haiku-5-5"` — dùng `"mock-llm-test"` trong test, mặc định `"gemini-3.5-flash-lite"` (`openai_tuong_thich`) / `"claude-haiku-4-5-20251001"` (`anthropic`) trong `cauHinh.py` & `.env.example` |

# AI: Trợ lý AI, RAG, Text-to-SQL

Route: `/taiLieuQuyChe, /troLyAi, /baoCaoAi`. Ánh xạ ma trận 666 cũ: M10 (KB-577..636).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `AI-A-01..16`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

Viết tắt ở cột Căn cứ: `TL` = taiLieuQuyCheService, `Chat` = troLyAiService, `BC` = baoCaoAiService. Lỗi đã sửa ở lượt 2026-12-22:

| Lỗi | Mức | Nội dung |
|---|---|---|
| L1 | Trung bình | Web (`useTroLyAi.js:115-134`): `conThePhaiDongBo` gán bên trong updater `setTinNhan` → đã chuyển sang đọc `tinNhanRef.current` trước `setTinNhan` để an toàn với React 18 batching (chờ Playwright kiểm giao diện) |
| L2 | Trung bình | Web (`TrangTaiLieuQuyChe.jsx:70-85`): thiếu `lanTaiRef` chống race condition khi đổi từ khóa/trang nhanh → đã bổ sung (chờ Playwright kiểm giao diện) |
| L3 | Thấp | Web (`useTroLyAi.js`, `TrangTroLyAi.jsx`, `TrangTaiLieuQuyChe.jsx`, `TrangBaoCaoAi.jsx`, `KhungChat.jsx`): đã bổ sung `lanTaiPhienRef`, guard đầu hàm + khóa modal khi đang xóa/lập chỉ mục, cleanup `daHuy`/`abort()` khi unmount, và ẩn gợi ý chat cá nhân khi `!nguoiDung?.nhanVienId` |
| L4 | Thấp | AI Service (`ai-service/textToSql/kiemTraSql.py:195-207`): đã siết `_coDieuKienNoiTrongWhere` yêu cầu phép so sánh cột giữa 2 bảng khác nhau, chặn `FROM a, b WHERE a.id > 0 AND b.id > 0` |

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện + thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| AI-B-01 | `nhanvien`, `nhanvien2`, `admin` | Truy cập / đổi tên / xóa / hỏi đáp trên phiên chat của người khác | Đều trả 404 (không lộ phiên tồn tại), phiên gốc không đổi | `Chat.layPhienCuaMinh`; KB-593..596 | `kichBan/AI.test.js › [AI-B-01]` | DAT |
| AI-B-02 | `nhanvien`, `nhanvien2` | Xác nhận hoặc hủy bản nháp đơn của người khác | Trả 404, không tạo đơn trong MySQL | `Chat.layBanNhapCuaMinh`; KB-609..610 | `kichBan/AI.test.js › [AI-B-02]` | DAT |
| AI-B-03 | Tài khoản tạm `nhanVienId = null` (HR, nhanVien) | Gọi `POST /taiLieuQuyChe`, `POST /troLyAi/banNhap/:id/xacNhan`, `POST /baoCaoAi/truyVan` | Tải tài liệu & xác nhận đơn → 403; `baoCaoAi/truyVan` (CA_NHAN không hồ sơ) → 200 `TU_CHOI` + `AI_TEXT_TO_SQL` | `TL.taiLen`, `Chat.canHoSoNhanVien`, `BC.truyVan` | `kichBan/AI.test.js › [AI-B-03]` | DAT |
| AI-B-04 | 5 vai trò (`giamdoc`, `hr`, `quanly`, `admin`, `nhanvien`) | Gọi `GET /baoCaoAi/phamVi` | Trả đúng `cheDoPhamVi` (`TOAN_CONG_TY`, `PHONG_BAN`, `HE_THONG`, `CA_NHAN`), không lộ `phongBanIds` | `BC.tinhPhamVi`, `layPhamVi`; phan-quyen mục 11; KB-617..622 | `kichBan/AI.test.js › [AI-B-04]` | DAT |
| AI-B-05 | `admin`, `giamdoc` | Kiểm tra nhật ký `AI_TEXT_TO_SQL` trên `GET /nhatKyHeThong` và response `POST /baoCaoAi/truyVan` | `admin` thuần bị ẩn `chiTiet`, `giamdoc` thấy đầy đủ; response không bao giờ trả `sql` | `nguoiDungService`, `BC.truyVan:110` | `kichBan/AI.test.js › [AI-B-05]` | DAT |
| AI-B-06 | 5 vai trò (tầng Python `ai-service`) | Kiểm tra ma trận phạm vi AST Text-to-SQL (`TOAN_CONG_TY`, `PHONG_BAN`, `CA_NHAN`, `HE_THONG`), chặn cột/bảng nhạy cảm và tích Đề-các ẩn (`WHERE a.id > 0 AND b.id > 0`) | 100% câu SQL vượt phạm vi bị từ chối hoặc viết lại subquery ép phạm vi đúng | `ai-service/textToSql/kiemTraSql.py`; **L4** | `ai-service/tests/test_textToSql.py` + `test_qaDeXuat10PhamViNamVaiTro.py` (1111 passed) | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện + thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|
| AI-C-01 | `hr`, `nhanvien` | Tài liệu quy chế: mọi vai trò xem/tải tệp, id lạ 404; HR trùng mã 409, sai mẫu mã / sai đuôi tệp 400 | Đúng mã HTTP và nội dung tệp | `TL.layDanhSach`, `layTepTaiVe`, `taiLen`; KB-577..584 | `kichBan/AI.test.js › [AI-C-01]` | DAT |
| AI-C-02 | `hr` | HR tải lên, cập nhật phiên bản (`PUT /:id`), xóa (`DELETE /:id`) tài liệu khi `ai-service` tắt | Vẫn lưu/cập nhật/xóa bản ghi + tệp sạch sẽ (không sót `.tmp`), trả `canhBao` thân thiện, ghi nhật ký đầy đủ | `TL.taiLen`, `capNhat`, `xoa`; KB-585..588 | `kichBan/AI.test.js › [AI-C-02]` | DAT |
| AI-C-03 | `nhanvien` | Quản lý phiên chat: tạo mặc định, đổi tiêu đề (rỗng → 400), xóa phiên khi `ai-service` tắt vẫn xóa sạch MySQL | Đúng mã HTTP và DB | `Chat.taoPhien`, `doiTieuDe`, `xoaPhien`; KB-589..592 | `kichBan/AI.test.js › [AI-C-03]` | DAT |
| AI-C-04 | `nhanvien` | Hỏi đáp: rỗng 400; `ai-service` tắt với phiên mới tự dọn phiên rỗng + trả 503; lọc bỏ trích dẫn mồ côi | Đúng 503 thân thiện, không rác phiên, lọc trích dẫn đúng | `Chat.hoiDap`; KB-597..603 | `kichBan/AI.test.js › [AI-C-04]` | DAT |
| AI-C-05 | `nhanvien` | Xác nhận bản nháp đơn: UUID sai 404; lỗi nghiệp vụ 4xx hoàn `CHO_XAC_NHAN`; whitelist bỏ qua `nhanVienId`/`trangThai` giả; hợp lệ tạo đơn `CHO_DUYET` + `AI_TAO_DON`; xác nhận lại 409 | Đúng mã HTTP, đơn thật trong MySQL và nhật ký | `Chat.xacNhanBanNhap`, `gopThamSoChinhSua`; KB-604..613 | `kichBan/AI.test.js › [AI-C-05]` | DAT |
| AI-C-06 | `nhanvien` | Hủy bản nháp (`POST /troLyAi/banNhap/:id/huy`): hợp lệ 200 `HUY`, hủy lần 2 trả 409 | Đúng mã HTTP và trạng thái | `Chat.huyBanNhap`; KB-614 | `kichBan/AI.test.js › [AI-C-06]` | DAT |
| AI-C-07 | `giamdoc` | Báo cáo AI: câu hỏi < 5 ký tự 400; `ai-service` tắt trả 503 + vẫn ghi `AI_TEXT_TO_SQL`; cắt kết quả > 200 dòng (`biCatBot: true`) và ẩn `sql` | Đúng mã HTTP, cắt dòng, ẩn `sql`, ghi vết kiểm toán | `BC.truyVan`, `chuanHoaKetQua`; KB-623..632 | `kichBan/AI.test.js › [AI-C-07]` | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| AI-D-01 | HR → nhanVien | HR tải lên tài liệu quy chế → nhân viên xem & tải tệp → HR cập nhật phiên bản mới → HR xóa tài liệu | `kichBan/AI.test.js › [AI-D-01]` | DAT |
| AI-D-02 | nhanVien | Hỏi đáp có bản nháp đơn nghỉ phép → xác nhận tạo đơn thật `CHO_DUYET` → kiểm tra `AI_TAO_DON` → xóa phiên | `kichBan/AI.test.js › [AI-D-02]` | DAT |

## E. Đối chiếu nghiệp vụ thực tế
| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|
| AI-E-01 | Phân quyền tối thiểu & tách biệt nhiệm vụ (SoD) cho AI truy vấn dữ liệu (`docs/phan-quyen.md` mục 11; `.claude/rules/database.md`) | Express ép `cheDoPhamVi` từ JWT (`baoCaoAiService.js:23-33`), `Admin` vào `HE_THONG` không xem lương/hợp đồng; `ai-service` viết lại AST (`sqlglot`), chạy bằng `aiReadonly`, ẩn SQL khỏi UI (Quyết định 13) | KHOP | B-04, B-05, B-06 | KET_LUAN |
| AI-E-02 | Human-in-the-loop: AI không tự ghi DB hay tự duyệt đơn (`CLAUDE.md`, `docs/phan-quyen.md` mục 11) | AI chỉ soạn bản nháp SQLite; chỉ chủ bản nháp gọi `xacNhanBanNhap` mới tạo đơn `CHO_DUYET` qua đúng service nghiệp vụ (`troLyAiService.js:266-306, 358-404`) | KHOP | C-05 | KET_LUAN |
| AI-E-03 | Nội dung 3 quy chế mẫu (`QC-LUONG.md`, `QC-NGHIPHEP.md`, `QC-NOIQUY.md`) khớp code & BLLĐ 2019 | Đã đồng bộ Điều 1–8 `QC-LUONG`, Điều 9 `QC-NOIQUY`, `QC-NGHIPHEP` | KHOP | `test_doiChieuQuyenChiDoc.py` | KET_LUAN |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| AI-L1..L4 | Rà soát UI AI (`useTroLyAi`, `TrangTaiLieuQuyChe`, `TrangBaoCaoAi`, `KhungChat`) và `_coDieuKienNoiTrongWhere` (đã sửa và có test) | phiên chính + auditor | 2026-12-22 |

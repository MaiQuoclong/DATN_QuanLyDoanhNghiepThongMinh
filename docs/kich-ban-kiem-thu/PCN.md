# PCN: Phi chức năng (loại K)

Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

Đo trên máy dev, dùng DB dựng lại kèm dữ liệu phình (script `backend/scripts/doHieuNang.js` (`npm run doHieuNang`) tạo 1.000 nhân viên, công tháng cô lập 2020-06, đo xong tự dọn; `node scripts/doHieuNang.js don` chỉ dọn, không ghi vào `seed.sql`).
Công cụ: `autocannon` (devDependency, người dùng đồng ý cài 2026-12-23). Kết quả ghi vào `docs/kich-ban-kiem-thu/ket-qua-pcn.md`. Ngưỡng là đề xuất, người dùng chốt lại.

## K. Hiệu năng
| Mã | Nội dung | Kỳ vọng | Căn cứ | Test / bằng chứng | Trạng thái |
|---|---|---|---|---|---|
| PCN-K-01 | GET danh sách nhân viên/đơn/chấm công (phân trang 20) với 1.000 nhân viên | p95 < 300 ms ở 20 kết nối đồng thời | rules/api-style.md (phân trang) | `npm run doHieuNang`, [ket-qua-pcn.md](ket-qua-pcn.md): nhanVien p97.5 37 ms, donNghiPhep 88 ms, bangCong 281 ms (trước sửa 631 ms, đã tối ưu `layBangCongThang`) | DAT |
| PCN-K-02 | Tính/chốt lương 1.000 nhân viên | < 10 s, chạy trong 1 transaction; không truy vấn N+1 | rules/database.md | ket-qua-pcn.md: 1.004 phiếu trong ~0,7 s, 1 transaction, 7 câu đọc theo lô + 1 INSERT/phiếu | DAT |
| PCN-K-03 | `EXPLAIN` các truy vấn nặng nhất (báo cáo, chấm công theo tháng) | không full scan trên bảng lớn; nếu thiếu index thì ghi đề xuất, **không sửa schema** khi người dùng chưa đồng ý | CLAUDE.md | ket-qua-pcn.md: `layChamCongTrongThang` quét toàn bảng; đề xuất `KEY (ngayChamCong)` CHỜ người dùng duyệt (không sửa schema) | DAT |

## K. Bảo mật
| Mã | Nội dung | Kỳ vọng | Căn cứ | Test / bằng chứng | Trạng thái |
|---|---|---|---|---|---|
| PCN-K-04 | JWT hết hạn, sai chữ ký, `alg: none`, đổi `vaiTro` trong payload | 401 | `xacThucJwt` | `backend/tests/kichBan/PCN.test.js` K-04 (4 loại token giả đều 401; token thật sai vai trò 403) | DAT |
| PCN-K-05 | Đăng nhập sai liên tục | bị giới hạn (`express-rate-limit`), trả 429 tiếng Việt | `app.js` | `backend/tests/kichBan/PCN.test.js` K-05 (10 lần 401, lần 11 trả 429 tiếng Việt) | DAT |
| PCN-K-06 | Stored XSS: `<img src=x onerror=alert(1)>` trong tên nhân viên, lý do đơn, tin nhắn AI | hiển thị dạng text ở mọi trang, kể cả CSV xuất ra (chống CSV injection `=cmd`) | `xuatCsv.js` | `backend/tests/kichBan/PCN.test.js` K-06 (API trả nguyên văn JSON, frontend không dùng dangerouslySetInnerHTML; `oCsv` thêm dấu nháy trước = + - @) | DAT |
| PCN-K-07 | Upload tài liệu quy chế: file sai đuôi, file quá lớn, tên file `../../x` | bị từ chối, không ghi ra ngoài thư mục lưu | `taiLieuQuyCheService` | `backend/tests/kichBan/PCN.test.js` K-07 (.exe, PDF giả, >10MB, ../../x.sh đều 400; tên lưu là uuid) | DAT |
| PCN-K-08 | SQL injection ở tham số tìm kiếm, sắp xếp, phân trang | 400 hoặc kết quả rỗng; không lỗi SQL lộ ra | `thamSoTruyVan.js` | `backend/tests/kichBan/PCN.test.js` K-08 (5 kiểu chèn SQL: 400 hoặc rỗng, không lộ lỗi SQL) | DAT |
| PCN-K-09 | Header bảo mật và CORS | CORS chỉ cho origin frontend; cookie `HttpOnly`, `SameSite`; response lỗi không lộ stack trace | `cookieXacThuc.js` | `backend/tests/kichBan/PCN.test.js` K-09 (nosniff, DENY, CSP, CORS chỉ localhost:5173, origin lạ ghi bị 403, cookie HttpOnly + SameSite=Strict, lỗi không lộ stack) | DAT |
| PCN-K-10 | OWASP ZAP baseline quét frontend và API local | không có cảnh báo mức High | OWASP | 2026-12-23 `zaproxy/zap-stable` `zap-baseline.py`. API (:5000): 0 FAIL, chỉ 2 Informational. Frontend (bản build, `vite preview --host` :4173, quét qua IP host vì Vite chặn hostname lạ): 0 High; 3 Medium (thiếu CSP, X-Frame-Options, SRI) và 5 Low thiếu header bảo mật, do server tĩnh của Vite không gửi header (backend đã có, xem K-09). Báo cáo: `docs/kich-ban-kiem-thu/zap/` | DAT |
| PCN-K-11 | `npm audit` (backend, frontend) và `pip-audit` (ai-service) | không có lỗ hổng high/critical chưa xử lý |  | 2026-12-23: `npm audit fix` vá mysql2 (high), cross-spawn (critical), es-toolkit (high), semver; pypdf 7.0.1 → 7.2.0. Còn: glob (moderate, chỉ dev qua jest); chromadb 1.5.9, orjson chưa có bản vá (Hạn chế đã biết) | DAT |

## K. Khả năng phục hồi
| Mã | Nội dung | Kỳ vọng | Căn cứ | Test / bằng chứng | Trạng thái |
|---|---|---|---|---|---|
| PCN-K-12 | Tắt AI service hoặc làm LLM treo (timeout) | backend trả thông báo thân thiện trong thời gian timeout, không sập | CLAUDE.md mục Xử lý lỗi | `backend/tests/kichBan/PCN.test.js` K-12 (máy AI treo, timeout 800 ms: 503 thân thiện < 5 s, backend vẫn phục vụ) | DAT |
| PCN-K-13 | Mất kết nối MariaDB giữa chừng rồi có lại | API trả 500/503 tiếng Việt; pool tự kết nối lại, không cần khởi động lại backend | `sucKhoe` | `backend/tests/kichBan/PCN.test.js` K-13 (KILL mọi kết nối pool: request sau tự kết nối lại 200; mã mất kết nối → 503 tiếng Việt) | DAT |
| PCN-K-14 | Lỗi xảy ra giữa transaction chốt lương (giả lập lỗi ở phiếu thứ N) | rollback toàn bộ, không còn bảng hoặc phiếu dở dang | rules/database.md | `backend/tests/kichBan/PCN.test.js` K-14 (lỗi giả lập ở phiếu thứ 2: 500, không còn bảng/phiếu; lập lại được 201) | DAT |

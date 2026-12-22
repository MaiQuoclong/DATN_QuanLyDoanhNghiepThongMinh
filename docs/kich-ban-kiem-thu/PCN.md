# PCN: Phi chức năng (loại K)

Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

Đo trên máy dev, dùng DB dựng lại kèm dữ liệu phình (script `backend/scripts/sinhDuLieuTai.js` tạo khoảng 1.000 nhân viên trong năm cô lập; có lệnh dọn đi kèm, không ghi vào `seed.sql`).
Công cụ: `autocannon` (devDependency mới, cần người dùng đồng ý trước khi cài). Kết quả ghi vào `docs/kich-ban-kiem-thu/ket-qua-pcn.md`. Ngưỡng là đề xuất, người dùng chốt lại.

## K. Hiệu năng
| Mã | Nội dung | Kỳ vọng | Căn cứ | Test / bằng chứng | Trạng thái |
|---|---|---|---|---|---|
| PCN-K-01 | GET danh sách nhân viên/đơn/chấm công (phân trang 20) với 1.000 nhân viên | p95 < 300 ms ở 20 kết nối đồng thời | rules/api-style.md (phân trang) | | CHUA_TEST |
| PCN-K-02 | Tính/chốt lương 1.000 nhân viên | < 10 s, chạy trong 1 transaction; không truy vấn N+1 | rules/database.md | | CHUA_TEST |
| PCN-K-03 | `EXPLAIN` các truy vấn nặng nhất (báo cáo, chấm công theo tháng) | không full scan trên bảng lớn; nếu thiếu index thì ghi đề xuất, **không sửa schema** khi người dùng chưa đồng ý | CLAUDE.md | | CHUA_TEST |

## K. Bảo mật
| Mã | Nội dung | Kỳ vọng | Căn cứ | Test / bằng chứng | Trạng thái |
|---|---|---|---|---|---|
| PCN-K-04 | JWT hết hạn, sai chữ ký, `alg: none`, đổi `vaiTro` trong payload | 401 | `xacThucJwt` | | CHUA_TEST |
| PCN-K-05 | Đăng nhập sai liên tục | bị giới hạn (`express-rate-limit`), trả 429 tiếng Việt | `app.js` | | CHUA_TEST |
| PCN-K-06 | Stored XSS: `<img src=x onerror=alert(1)>` trong tên nhân viên, lý do đơn, tin nhắn AI | hiển thị dạng text ở mọi trang, kể cả CSV xuất ra (chống CSV injection `=cmd`) | `xuatCsv.js` | | CHUA_TEST |
| PCN-K-07 | Upload tài liệu quy chế: file sai đuôi, file quá lớn, tên file `../../x` | bị từ chối, không ghi ra ngoài thư mục lưu | `taiLieuQuyCheService` | | CHUA_TEST |
| PCN-K-08 | SQL injection ở tham số tìm kiếm, sắp xếp, phân trang | 400 hoặc kết quả rỗng; không lỗi SQL lộ ra | `thamSoTruyVan.js` | | CHUA_TEST |
| PCN-K-09 | Header bảo mật và CORS | CORS chỉ cho origin frontend; cookie `HttpOnly`, `SameSite`; response lỗi không lộ stack trace | `cookieXacThuc.js` | | CHUA_TEST |
| PCN-K-10 | OWASP ZAP baseline quét frontend và API local | không có cảnh báo mức High | OWASP | | CHUA_TEST |
| PCN-K-11 | `npm audit` (backend, frontend) và `pip-audit` (ai-service) | không có lỗ hổng high/critical chưa xử lý | | | CHUA_TEST |

## K. Khả năng phục hồi
| Mã | Nội dung | Kỳ vọng | Căn cứ | Test / bằng chứng | Trạng thái |
|---|---|---|---|---|---|
| PCN-K-12 | Tắt AI service hoặc làm LLM treo (timeout) | backend trả thông báo thân thiện trong thời gian timeout, không sập | CLAUDE.md mục Xử lý lỗi | | CHUA_TEST |
| PCN-K-13 | Mất kết nối MariaDB giữa chừng rồi có lại | API trả 500/503 tiếng Việt; pool tự kết nối lại, không cần khởi động lại backend | `sucKhoe` | | CHUA_TEST |
| PCN-K-14 | Lỗi xảy ra giữa transaction chốt lương (giả lập lỗi ở phiếu thứ N) | rollback toàn bộ, không còn bảng hoặc phiếu dở dang | rules/database.md | | CHUA_TEST |

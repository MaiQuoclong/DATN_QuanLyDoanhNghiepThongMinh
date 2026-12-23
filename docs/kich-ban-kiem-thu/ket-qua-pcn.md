# Kết quả đo phi chức năng (loại K)

Đo ngày 2026-12-23 trên máy dev (Windows, MariaDB 10.4 cục bộ), bằng `npm run doHieuNang` (`backend/scripts/doHieuNang.js`).
Dữ liệu: seed + 1000 nhân viên tạm, 22000 bản ghi công tháng 2020-06, 1000 đơn nghỉ chờ duyệt; script dọn sạch sau khi đo.
autocannon chạy cùng tiến trình với backend nên số đo là cận trên (bi quan).

## K-01. Danh sách phân trang 20, 20 kết nối đồng thời, 10 giây (ngưỡng p95 < 300 ms)
| API | p50 (ms) | p97.5 (ms) | p99 (ms) | TB (ms) | req/s | lỗi | Đạt |
|---|---|---|---|---|---|---|---|
| `/nhanVien?trang=1&kichThuoc=20` | 27 | 37 | 42 | 27.6 | 711 | 0 | Có |
| `/donNghiPhep?trang=1&kichThuoc=20` | 68 | 88 | 96 | 68.7 | 288 | 0 | Có |
| `/chamCong/bangCong?thang=2020-06&trang=1&kichThuoc=20` | 211 | 281 | 371 | 212.7 | 93 | 0 | Có |

autocannon không báo p95; p97.5 < 300 ms thì p95 chắc chắn < 300 ms.

## K-02. Lập bảng lương tháng 2020-06 (ngưỡng < 10 s, 1 transaction, không N+1)
- HTTP 201, 1004 phiếu, **705 ms**, 1067 câu SQL (cả lệnh đếm của script).
- Đọc dữ liệu theo lô: 7 câu đọc cả tháng (nhân viên, hợp đồng, công, đơn nghỉ, thưởng phạt, KPI, phạt kỷ luật), không đọc theo từng nhân viên; mỗi phiếu 1 câu INSERT (≈ 1004 câu), không phải truy vấn N+1 kiểu đọc.
- Đạt: Có.

## K-03. EXPLAIN truy vấn nặng
| Truy vấn | Kế hoạch |
|---|---|
| Chấm công theo tháng khi lập lương (`luongRepository.layChamCongTrongThang`) | banghichamcong: type=ALL, key=-, rows=44642, Using where |
| Công của một nhân viên trong tháng | banghichamcong: type=range, key=UQ_NhanVien_NgayChamCong3, rows=1, Using index condition |
| Danh sách nhân viên tìm theo tên (LIKE %x%) | c: type=index, key=IX_ChucDanhPhongBan_PB, rows=10, Using index; Using temporary; Using filesort<br>nv: type=ref, key=IX_NhanVien_ChucDanhPhongBan, rows=108, Using where |
| Đơn nghỉ chờ duyệt | dondexuatnghiphep: type=index, key=PRIMARY, rows=20, Using where |
| Báo cáo quỹ lương theo năm | b: type=index, key=UQ_BangLuong_ThangNam3, rows=3, Using where; Using index<br>p: type=ref, key=UQ_BangLuong_NhanVien3, rows=278 |

## Nhận xét
- `/chamCong/bangCong` trước khi tối ưu: p97.5 = 631 ms (KHÔNG ĐẠT) vì gộp công toàn bộ nhân viên rồi mới cắt trang. Đã sửa ở tầng code (`chamCongRepository.layBangCongThang`): lấy id nhân viên của trang trước, chỉ gộp công các id đó, chạy đếm/tổng song song. Phần "tổng toàn bộ" vẫn quét cả tháng nên p99 còn sát ngưỡng.
- `luongRepository.layChamCongTrongThang` quét toàn bảng (type=ALL) vì index hiện có bắt đầu bằng `nhanVienId`. Với 1.000 nhân viên vẫn < 1 s; khi dữ liệu nhiều năm sẽ chậm dần. **Đề xuất (chưa làm, cần người dùng đồng ý vì đổi schema):** thêm `KEY (ngayChamCong)` cho `banghichamcong`. Phương án không đổi schema: lọc thêm theo danh sách `nhanVienId` đang có hợp đồng trong tháng để dùng index sẵn có.
- Tìm theo tên `LIKE '%x%'` không dùng được index (bản chất của LIKE có % đầu); với cỡ dữ liệu doanh nghiệp vừa và nhỏ vẫn nhanh (K-01 đạt).
- Đơn chờ duyệt và báo cáo quỹ lương dùng index sẵn có.

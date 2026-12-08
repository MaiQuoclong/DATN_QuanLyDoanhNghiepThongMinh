# Giới hạn độ dài đơn nghỉ

Nhánh: `feature/gioi-han-don-nghi` (từ `develop`). Planner lập 2026-12-08, người dùng duyệt 2026-12-08. Không đổi schema.

## Căn cứ pháp lý (đã tra 2026-12-08, nguồn thứ cấp — đối chiếu văn bản gốc trước khi trích trong báo cáo)
- BLLĐ 2019 Điều 113 khoản 4: phép năm được thỏa thuận nghỉ nhiều lần hoặc gộp tối đa 3 năm/lần.
- BLLĐ 2019 Điều 115 khoản 1: kết hôn 03 ngày; cha mẹ đẻ/nuôi, cha mẹ vợ/chồng, vợ/chồng, con chết 03 ngày (có lương). Khoản 3: nghỉ không lương theo thỏa thuận, luật không giới hạn số ngày.
- Luật BHXH 41/2024/QH15 Điều 43 (hiệu lực 01/7/2025): ốm đau tối đa 30 ngày/năm nếu đóng BHXH < 15 năm, 40 ngày nếu 15 – < 30 năm, 60 ngày nếu ≥ 30 năm; tính theo ngày làm việc, không kể lễ/tết/nghỉ hằng tuần.

## Quyết định của người dùng
1. Loại không trừ quỹ phép năm (ốm, kết hôn, tang) có `soNgayToiDa`: chặn mỗi đơn **và** tổng trong năm.
2. Ốm đau: mức năm 30/40/60 theo thâm niên tính từ `nhanvien.ngayVaoLam` tới **01/01 năm nghỉ** (proxy số năm đóng BHXH).
3. Nghỉ không lương: không giới hạn (`soNgayToiDa = NULL`).
4. Phép năm: bỏ chặn 12 ngày/đơn (seed `NULL`), chỉ chặn theo quỹ phép còn lại.
5. Duyệt đơn **không** kiểm lại mức năm (đơn `CHO_DUYET` đã được tính khi tạo).
6. Kết hôn / tang: áp mức năm (luật tính theo sự kiện — ghi hạn chế; ngoại lệ HR tạm nâng `soNgayToiDa`).
7. Người duyệt xem hạn mức của nhân viên: để sau.

## Quy tắc
| Loại | Chặn mỗi đơn | Chặn theo năm |
|---|---|---|
| `truVaoQuyPhepNam = 1` | `soNgayToiDa` nếu khác NULL (PHEP_NAM = NULL) | Quỹ phép còn lại (logic cũ) |
| `truVaoQuyPhepNam = 0`, `soNgayToiDa` khác NULL | `mucNam` | đã duyệt + chờ duyệt cùng loại, cùng nhân viên, `ngayBatDau` trong năm N, + đơn mới ≤ `mucNam` |
| `soNgayToiDa` NULL | không | không |

- `mucNam = soNgayToiDa`; loại ốm đau (`maLoai` trong `THAM_SO_NGHI_PHEP.cacMaLoaiOmDau`) lấy `max(soNgayToiDa, mức theo bậc thâm niên)`.
- Đơn không vắt năm (đã chặn sẵn), năm của đơn = năm `ngayBatDau`.
- Vượt mỗi đơn → 400; vượt năm → 409 "Loại "X" chỉ được nghỉ tối đa N ngày mỗi năm; năm Y bạn còn Z ngày (đã duyệt A, đang chờ duyệt B)".
- Cộng/so theo đơn vị nửa ngày để tránh sai số số thực.
- Chống race: đếm trong transaction `taoDon`, sau `khoaNhanVienTonTai` (đơn cùng người chạy nối tiếp).

## API
- `GET /api/v1/quyPhep/cuaToi?nam`: thêm `data.hanMucTheoLoai: [{ loaiNghiPhepId, maLoai, tenLoai, mucNam, soNgayDaDuyet, soNgayChoDuyet, soNgayConLai, thamNienNam|null }]` (loại `DANG_AP_DUNG`, không trừ quỹ, có `soNgayToiDa`). Chỉ dữ liệu của mình.
- `POST /api/v1/donNghiPhep` và xác nhận bản nháp AI: thêm 409 vượt mức năm.

## Thay đổi theo tầng
- Backend: `config/thamSoNghiepVu.js` (`cacMaLoaiOmDau`, `mucOmDauTheoThamNien`), `utils/gioiHanNghiPhep.js` (hàm thuần), `nghiPhepRepository` (`tongNgayTheoLoaiTrongNam`, `layTongTheoLoaiTrongNam`), `nghiPhepService.taoDon`, `layQuyCuaToi`.
- Frontend: `HopThoaiTaoDon` ("tối đa X ngày/năm · còn Y"), `TrangDonCuaToi` (thẻ "Hạn mức theo loại"), `TrangQuyPhep` (nhãn "Số ngày tối đa" + ghi chú).
- Seed: PHEP_NAM `soNgayToiDa = NULL`. Quy chế mẫu `backend/uploads/quyChe/mau/QC-NGHIPHEP.md` Điều 2 cập nhật, lập lại chỉ mục RAG.
- ai-service: không đổi code.

## Test
- Unit `gioiHanNghiPhep.test.js`: ranh giới 15/30 năm, loại thường, NULL, nửa ngày.
- Tích hợp: kết hôn đủ mức → 409; đơn TU_CHOI/DA_HUY không tính; khác năm không tính; ốm 30/40/60 (nhân viên tạm), một đơn 35 ngày ở mức 40; nửa ngày; phép năm 13 ngày khi đủ quỹ; không lương 40 ngày; HR hạ mức; race; AI_CHAT 409; `quyPhep/cuaToi`; 5 vai trò.

## Hạn chế đã biết
- Thâm niên từ `ngayVaoLam` thay cho số năm đóng BHXH (schema không lưu quá trình đóng BHXH).
- Chưa hỗ trợ nghề nặng nhọc/độc hại (40/50/70), chế độ con ốm, bệnh dài ngày.
- Kết hôn/tang tính theo năm, không theo sự kiện.
- Người duyệt chưa xem được hạn mức còn lại của nhân viên.

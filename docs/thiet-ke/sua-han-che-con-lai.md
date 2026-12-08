# Đề xuất 10: Sửa hạn chế còn lại & luồng demo tháng trước

Nhánh: `feature/sua-han-che-con-lai` (từ `develop`). Planner lập 2026-12-08, người dùng duyệt 2026-12-08. Không đổi schema.

## Mục tiêu
Demo một luồng xuyên module trong **tháng trước** (hôm nay tháng 12 → demo tháng 11): chấm công/phép → quanLy duyệt → HR chốt công → lập lương nháp → giamDoc tạo quyết định KT/KL ngày trong tháng trước → phiếu tự cộng → gửi duyệt → giamDoc duyệt → nhanVien xem phiếu. Đề xuất `CHO_KY` (#5 trong seed) demo luồng ký, khoản tiền vào lương tháng hiện tại.

Bỏ phương án cũ "chốt công sớm / mở lại chốt" (kế hoạch 2026-11-30).

## Quyết định của người dùng
1. QC-LUONG: thêm khoản vào **Điều 1** (không đổi số Điều 2-8): trả lương **trước ngày 10 tháng sau**; khoản KT/KL tính vào lương tháng có ngày ban hành; bảng lương đã gửi duyệt thì quyết định phát sinh sau ban hành ở tháng kế tiếp.
2. Danh sách quyết định KT/KL hiện ở **chi tiết phiếu lương và trong file Excel xuất bảng lương**.
3. KPI: dời `ngayNghiemThu` của 1-2 phiếu kỳ 2 đã nghiệm thu vào tháng trước (không thêm kỳ mới).
4. `E2E_BASE_URL` trong `backend/.env.example`: người dùng tự thêm theo hướng dẫn; script mặc định `http://localhost:${CONG ?? 5000}/api/v1`.
5. Giữ tháng (hiện tại − 2) đã chốt công, chưa có bảng lương (kịch bản F6 cũ).

## Thay đổi
### Seed (`database/seed.sql`)
- Thêm 1-2 `yeucaudieuchinhchamcong` `CHO_DUYET` ngày cố định trong tháng trước (NV0005 → quanly, NV0010 → quanly2); kẹp `@ngay1..3` không rơi vào tháng trước.
- Kiểm tra/thêm 1 đơn phép `CHO_DUYET` tháng trước (nhanvien → quanly).
- Không seed `CHOT_CONG_THANG` hay bảng lương tháng trước. Không seed QĐ tháng trước.
- Dời `ngayNghiemThu` 1-2 phiếu KPI kỳ 2 vào tháng trước.

### Backend
- `luongRepository.layQuyetDinhTheoNhanVienTrongThang(nhanVienIds, tuNgay, denNgay)` (cùng điều kiện `layThuongPhatTrongThang`, không khóa, lấy theo lô).
- `luongService`: ghép `cacQuyetDinhKtkl: [{soQuyetDinh, loaiQuyetDinh, tieuDe, soTien, ngayBanHanh}]` vào `GET /phieuLuong/:id`, `GET /phieuLuong/cuaToi`; thêm cột danh sách QĐ vào file Excel xuất bảng lương. Quyền giữ nguyên.

### Frontend
- Chi tiết phiếu lương (nhanVien + HR): bảng "Khen thưởng/Kỷ luật trong tháng", ghi chú chênh lệch = chỉnh tay của HR.
- Trang KT/KL: form tạo quyết định + hộp thoại ký đề xuất hiện "Khoản này sẽ tính vào lương tháng MM/YYYY"; tái dùng `GET /bangLuong?nam=` để cảnh báo: `CHO_DUYET/DA_DUYET` → đỏ + khóa nút; `BAN_NHAP` → tự cộng vào phiếu nháp; chưa có → tính khi lập bảng. Backend 409 vẫn là chốt chặn.
- Trang Báo cáo AI: bỏ nút xem câu SQL với mọi vai trò (đã làm).

### Script E2E
- `backend/scripts/e2e/` (lib + f1, f2, f34, f567, f8910, m4 + `chayTatCa.mjs` + README), lệnh `npm run e2e`, không vào CI. `BASE` đọc `E2E_BASE_URL` hoặc `CONG`; mật khẩu ghi đè bằng `E2E_MAT_KHAU`; kiểm tra `/sucKhoe` trước khi chạy. Chạy xong phải `npm run khoiTaoCsdl` lại.

### Tài liệu
- `backend/uploads/quyChe/mau/QC-LUONG.md` Điều 1; nạp lại chỉ mục RAG.
- `docs/thiet-ke/kich-ban-test-web.md`: F8.2 "Công ty trả lương ngày nào?"; mục "Demo luồng tháng trước".
- `docs/progress.md`: Hạn chế đã biết — đăng xuất chưa thu hồi JWT.

## Test
- `luong.test.js`: `cacQuyetDinhKtkl` đúng ở phiếu HR/nhanVien, không lẫn người khác, nhanVien không thấy bảng nháp; Excel có cột QĐ.
- `khenThuongKyLuat.test.js`: QĐ ngày quá khứ khi bảng tháng đó `CHO_DUYET` → 409; sau cuối tháng hiện tại → 400.
- Seed: tháng trước có ≥ 1 yêu cầu `CHO_DUYET`, chưa có `CHOT_CONG_THANG`. Test dùng tháng cố định cũ, tự dọn.

## Thứ tự
Backend + test → frontend phiếu lương → nhãn/cảnh báo KT/KL → seed → QC-LUONG → E2E → tài liệu → reviewer → qa-tester.

## Rủi ro
Tổng QĐ ≠ `thuongPhatKhac` khi HR chỉnh tay (UI ghi chú); seed chạy ngày 1-3 hoặc tháng 1 (kiểm thử mốc ngày); cảnh báo khóa phía client có thể cũ (409 backend chặn); sửa Điều 1 có thể đổi kết quả RAG (test lại F8); E2E làm bẩn DB.

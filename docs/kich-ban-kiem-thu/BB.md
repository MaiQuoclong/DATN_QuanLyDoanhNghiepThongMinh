# BB: Bất biến nghiệp vụ (loại F)

Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

Bất biến là điều kiện **luôn đúng** trên CSDL sau bất kỳ chuỗi thao tác hợp lệ nào. Mỗi dòng kiểm bằng một câu SQL trả 0 dòng khi bất biến đúng. Dòng ghi "SQL + JS" thì phải kèm phần kiểm bằng JS.
Cách test: `backend/tests/kichBan/BB.test.js`.
1. Chạy mọi bất biến trên seed vừa dựng.
2. Chạy một hành trình hỗn hợp bằng API: duyệt/hủy đơn nghỉ (năm cô lập 2031), duyệt điều chỉnh chấm công (2021-06), lập/tính lại/gửi/duyệt bảng lương và ký quyết định KTKL (2021-07, vì API ký chặn ngày ban hành sau tháng hiện tại), lập/gia hạn/điều chỉnh hợp đồng (theo hôm nay, API giới hạn ngày bắt đầu) rồi cho nghỉ việc.
3. Chạy lại mọi bất biến, rồi dọn dữ liệu trong `afterAll` (MAX(id) + AUTO_INCREMENT).

SQL chuẩn của từng dòng nằm trong test, lấy theo kết quả rà soát của reviewer ngày 2026-12-23. Tên cột đúng theo schema:
- `banghichamcong.ngayChamCong`
- `quyngayphep.tongSoNgayPhep`, `namHieuLuc`
- `bangtonghopluong.tongChiPhiLuong` (tổng thu nhập trước khấu trừ)
- `chitietdanhgiakpi.phieuDanhGiaKPIId`

Phiếu lương không có cột thực lĩnh; thực lĩnh được tính trong `utils/tinhLuong.js`.
`HUY(x)` là điều kiện "hợp đồng hủy trước hiệu lực", theo `hopDongRepository.js:10-14`.

Sửa lỗi trong lượt này: **N1** `nghiPhepRepository.congNgayDaNghi` không còn kẹp `GREATEST(0, …)` trong im lặng. Nếu hoàn quỹ làm số ngày âm thì trả 409 và rollback.

Ký hiệu cột Test: "seed" = `BB.test.js › [BB-F-xx] trên seed: …`; "HT" = `BB.test.js › [BB-F-xx] sau hành trình: …`.

## F. Bất biến
| Mã | Bất biến | Cách kiểm | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|
| BB-F-01 | `soNgayDaNghi` bằng tổng `soNgayNghi` của các đơn `DA_DUYET` thuộc loại `truVaoQuyPhepNam = 1` cùng năm; không có đơn đã duyệt mà thiếu quỹ | SQL (so hai chiều) | `nghiPhepService.js:672-680, 763-768` | BB.test.js › [BB-F-01] seed + HT | DAT |
| BB-F-02 | `0 <= soNgayDaNghi <= tongSoNgayPhep`; hoàn quỹ làm số ngày âm thì trả 409 | SQL + JS (giả lập quỹ lệch rồi hủy đơn đã duyệt → 409, DB không đổi) | **N1** `nghiPhepRepository.js` | BB.test.js › [BB-F-02] seed + HT; [BB-F-02] quỹ lệch (soNgayDaNghi = 0) rồi HR hủy đơn đã duyệt → 409, đơn và quỹ không đổi | DAT |
| BB-F-03 | Tại ngày hôm nay, mỗi nhân viên có tối đa 1 hợp đồng đang có hiệu lực theo ngày (không đếm theo trạng thái lưu, vì hợp đồng hết hạn tự nhiên vẫn lưu `HIEU_LUC`); không tính `HUY(x)`. Đây là quy tắc của hệ thống | SQL | `hopDongRepository.js:91-102` | BB.test.js › [BB-F-03] seed + HT | DAT |
| BB-F-04 | Các hợp đồng của cùng một nhân viên không chồng khoảng ngày; không tính `HUY(x)` | SQL | `hopDongService.js:75-80` | BB.test.js › [BB-F-04] seed + HT | DAT |
| BB-F-05 | Mỗi nhật ký hợp đồng (`THEM/GIA_HAN/DIEU_CHINH/CHAM_DUT_HOP_DONG`) đều có dòng `lichsuhopdong` tương ứng. Chỉ kiểm chiều nhật ký → lịch sử, vì seed có lịch sử nhưng không có nhật ký | SQL | `hopDongService.js:191-211` | BB.test.js › [BB-F-05] seed + HT | DAT |
| BB-F-06 | Mỗi nhân viên tối đa 1 phiếu trong một bảng; mỗi tháng tối đa 1 bảng (schema đã có UNIQUE, giữ làm kiểm nhanh) | SQL | schema UNIQUE | BB.test.js › [BB-F-06] seed + HT | DAT |
| BB-F-07 | `tongChiPhiLuong` bằng tổng thu nhập của các phiếu, sai số làm tròn ≤ 0,5 đồng mỗi phiếu | SQL + JS (truyền `demNgayCongChuan` của tháng) | `luongService.js:207-219`; `tinhLuong.js:96` | BB.test.js › [BB-F-07] seed + HT (JS: tổng `tinhChiTietPhieu().tongThuNhap`) | DAT |
| BB-F-08 | Sau `DUYET_BANG_LUONG` không có nhật ký sửa phiếu hoặc tính lại của cùng bảng (so theo `id`) | SQL | `luongService.js:561` | BB.test.js › [BB-F-08] seed + HT | DAT |
| BB-F-09 | Đề xuất `DA_DUYET` có `quyetDinhId` và `nguoiXuLyId`; trạng thái khác thì `quyetDinhId` NULL | SQL | `khenThuongKyLuatService.js:288, 324-328` | BB.test.js › [BB-F-09] seed + HT | DAT |
| BB-F-10 | Thưởng/phạt từ quyết định không bị cộng trùng: với bảng `BAN_NHAP` chưa sửa tay, `tinhLaiBang` giữ nguyên `thuongKPI` của từng phiếu; ký lại cùng đề xuất → 409; không có quyết định ký sau lần gửi duyệt cuối mà bảng của tháng đó đã rời `BAN_NHAP` | SQL + JS | `luongService.js:356-383`; `khenThuongKyLuatService.js:470` | BB.test.js › "BB loại F: sau hành trình hỗn hợp" beforeAll (tính lại giữ thuongKPI, ký lại 409, ký mới sau gửi duyệt 409) | DAT |
| BB-F-11 | Mỗi thao tác nhạy cảm trong hành trình có ≥ 1 nhật ký đúng `hanhDong`, đủ IP và thời gian. Lưu ý `KHOA_TAI_KHOAN_NGHI_VIEC` ghi `nguoiDungId` của người bị khóa (có chủ đích); người thao tác nằm ở `DOI_TRANG_THAI_LAM_VIEC` | SQL + JS | CLAUDE.md mục Bảo mật; `nhanVienService.js:455` | BB.test.js › [BB-F-11] mỗi thao tác nhạy cảm của hành trình có nhật ký đúng hanhDong, đủ IP và thời gian | DAT |
| BB-F-12 | Không có chấm công trùng nhân viên + `ngayChamCong` (schema đã có UNIQUE, giữ làm kiểm nhanh) | SQL | schema UNIQUE | BB.test.js › [BB-F-12] seed + HT | DAT |
| BB-F-13 | Với yêu cầu điều chỉnh `DA_DUYET` mới nhất của mỗi ngày, bản ghi chấm công mang giờ đã đề xuất (giờ đề xuất NULL nghĩa là giữ giờ cũ) | SQL | `chamCongService.js:646-672` | BB.test.js › [BB-F-13] seed + HT | DAT |
| BB-F-14 | Trưởng bộ phận (nếu có) không phải người `DA_NGHI_VIEC`/`TAM_NGHI`; cây phòng ban không có vòng. Phòng được phép không có trưởng (seed cố ý có PNS, PKT-PT) | SQL (CTE đệ quy) | `coCauToChucService.js:143-155` | BB.test.js › [BB-F-14] seed + HT | DAT |
| BB-F-15 | Trọng số chỉ tiêu trong (0, 100]; điểm trong [0, 10]; phiếu `DA_DUYET` có đủ điểm nghiệm thu và `xepLoaiChung`; phiếu nào cũng có chi tiết. Trọng số là tương đối, tổng không bắt buộc bằng 100 (Quyết định 12) | SQL | `kpiService.js:62-63, 643` | BB.test.js › [BB-F-15] seed + HT | DAT |
| BB-F-16 | Tài khoản nào cũng có ít nhất 1 vai trò; `nhanvien.nguoiDungId` không trùng | SQL | `nguoiDungService.js:174` | BB.test.js › [BB-F-16] seed + HT | DAT |
| BB-F-17 | Nhân viên `DA_NGHI_VIEC` không còn hợp đồng `HIEU_LUC` còn hạn | SQL | `nhanVienService.js:468-482` | BB.test.js › [BB-F-17] seed + HT | DAT |
| BB-F-18 | Quyết định lập từ đề xuất khớp đề xuất: nhân viên, loại, số tiền, người ký | SQL | `khenThuongKyLuatService.js:312-327` | BB.test.js › [BB-F-18] seed + HT | DAT |
| BB-F-19 | Đơn nghỉ `DA_DUYET`/`TU_CHOI` có `nguoiDuyetId`; đơn `CHO_DUYET` thì không | SQL | `nghiPhepService.js:680, 703-707` | BB.test.js › [BB-F-19] seed + HT | DAT |
| BB-F-20 | Các đơn `CHO_DUYET`/`DA_DUYET` của cùng nhân viên không chồng ngày, trừ 2 đơn nửa ngày cùng một ngày (tổng ≤ 1) | SQL | `nghiPhepService.js:436-447` | BB.test.js › [BB-F-20] seed + HT | DAT |
| BB-F-21 | Thực lĩnh của mọi phiếu ≥ 0; không có phiếu ở bảng của tháng trước ngày vào làm | SQL + JS | `luongService.js:643-645`; `tinhLuong.js:179-192` | BB.test.js › [BB-F-21] seed + HT (SQL ngày vào làm + JS thực lĩnh) | DAT |
| BB-F-22 | Ngày làm việc (không phải cuối tuần, không phải ngày lễ) nằm trong đơn nghỉ cả ngày đã duyệt thì không có bản ghi chấm công | SQL + JS (loại ngày lễ bằng `ngayLe.js`) | `nghiPhepService.js:656-668` | BB.test.js › [BB-F-22] seed + HT | DAT |
| BB-F-23 | Tài khoản có hồ sơ nhân viên luôn có vai trò `nhanVien` | SQL; nếu code cho gỡ vai trò này thì ghi `LOI` | `nguoiDungService.js:179` | BB.test.js › [BB-F-23] seed + HT; [BB-F-23] Admin gửi danh sách vai trò bỏ nhanVien cho tài khoản có hồ sơ → vai trò nhanVien vẫn còn | DAT |

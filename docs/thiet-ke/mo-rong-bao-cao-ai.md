# Mở rộng Báo cáo AI (Text-to-SQL) cho 5 vai trò

Nhánh `feature/hieu-chinh-ai-demo`, người dùng duyệt 2026-12-07 (5 đề xuất làm cùng nhánh). Không đổi `database/schema.sql`.

## Mục tiêu
1. `nhanVien` hỏi số liệu của chính mình (công, phép, đơn, KPI, phiếu lương đã duyệt, hợp đồng).
2. `quanLy` hỏi lương/hợp đồng của chính mình (trước đây bị chặn toàn bộ bảng lương/hợp đồng).
3. `Admin` hỏi thống kê hệ thống (tài khoản, vai trò, nhật ký), không thấy dữ liệu nhân sự.
4. Tab chat: câu hỏi số liệu → nút "Xem số liệu ngay" (gọi `/baoCaoAi/truyVan`, hiện bảng nhỏ trong khung chat, không lưu lịch sử) + link sang tab Báo cáo (điền sẵn và hỏi luôn).
5. Câu gợi ý ở tab Báo cáo theo vai trò.

## Phạm vi (Express quyết định, ai-service ép)
| Vai trò | `cheDoPhamVi` | Cách ép (truy vấn con thay bảng, `kiemTraSql.py`) |
|---|---|---|
| giamDoc, HR | `TOAN_CONG_TY` | Như cũ |
| quanLy có phòng | `PHONG_BAN` | Như cũ + `phieuluongnhanvien`/`hopdonglaodong` `WHERE nhanVienId = <mình>` (phiếu chỉ bảng `DA_DUYET`), `bangtonghopluong` chỉ `id, maBangLuong, thang, nam, trangThai` và `DA_DUYET`; `lichsuhopdong` vẫn chặn |
| nhanVien (hoặc quanLy chưa phụ trách phòng, có hồ sơ) | `CA_NHAN` | `nhanvien WHERE id = <mình>`; mọi bảng có `nhanVienId` lọc `= <mình>`; `chitietdanhgiakpi` qua phiếu của mình; cột tham chiếu người (`nguoiDuyetId`...) khác mình → NULL; chặn `dexuatkhenthuongkyluat`, `lichsuhopdong`; không hồ sơ → từ chối |
| Admin | `HE_THONG` | Chỉ `nguoidung` (bỏ `matKhauMaHoa`), `vaitro`, `nguoidungvaitro`, `nhatkyhethong` (bỏ `chiTiet`) |

`nhanVienIdNguoiHoi` lấy từ JWT ở Express (`baoCaoAiService`), ai-service chỉ nhận qua route nội bộ có khóa. Lớp cuối là quyền theo cột của `aiReadonly` (`database/taoTaiKhoanChiDoc.sql`, chạy lại bằng `npm run khoiTaoCsdl`).

## Hạn chế đã biết
- Admin xem được `email`, `diaChiIP` trong thống kê (không xem được nội dung nhật ký, mật khẩu).
- Phân loại "câu hỏi số liệu" ở tab chat dựa trên từ khóa (`utils/cauHoiSoLieu.js`), có thể bỏ sót/nhầm; chỉ là gợi ý, người dùng tự bấm.
- Kết quả "Xem số liệu ngay" không lưu vào lịch sử phiên chat.

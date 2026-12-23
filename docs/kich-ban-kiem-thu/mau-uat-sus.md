# Biểu mẫu UAT và thang SUS (UX-I-03)

Dùng cho buổi kiểm thử chấp nhận với 3–5 người thật. Mỗi người đóng một hoặc hai trong 5 vai trò. Người tổ chức điền Phần A và B trong lúc quan sát; người tham gia tự điền Phần C cuối buổi. Kết quả tổng hợp chép vào [danh-gia-ux.md](danh-gia-ux.md) mục UX-I-03.

## Chuẩn bị (người tổ chức)
- [ ] Dựng lại dữ liệu: `cd backend; npm run khoiTaoCsdl; npm run lapChiMuc` (lập chỉ mục phải báo `3/3`).
- [ ] Ba service chạy, ai-service `/sucKhoe` báo `nhung: SAN_SANG` (xem `docs/thiet-ke/kich-ban-test-web.md` mục 0).
- [ ] Mỗi người một trình duyệt hoặc một cửa sổ ẩn danh riêng. Mật khẩu chung `MatKhau@123`.
- [ ] Đồng hồ bấm giờ. Không hướng dẫn cách làm khi người tham gia đang làm tác vụ; chỉ đọc đề bài.
- [ ] Thứ tự đóng vai để dữ liệu nối tiếp: nhanVien → quanLy → HR → giamDoc → Admin.

## Phần A. Thông tin người tham gia

| Mục | Điền |
|---|---|
| Mã người tham gia | P__ |
| Ngày, giờ | |
| Vai trò đóng | ☐ nhanVien (`nhanvien`) ☐ quanLy (`quanly`) ☐ HR (`hr`) ☐ giamDoc (`giamdoc`) ☐ Admin (`admin`) |
| Kinh nghiệm dùng phần mềm nhân sự | ☐ Chưa dùng ☐ Đã dùng ít ☐ Dùng thường xuyên |
| Thiết bị, khung hình | ☐ Máy tính 1366px trở lên ☐ Điện thoại (khoảng 390px) |

## Phần B. Tác vụ

Ghi chú cách đo:
- **Thời gian**: từ lúc đọc xong đề bài đến lúc người tham gia nói "xong".
- **Lỗi thao tác**: mỗi lần bấm sai chỗ, mở nhầm trang, hoặc phải quay lại.
- **Kết quả**: Đạt (tự làm xong) / Đạt có gợi ý (cần người tổ chức nhắc) / Không đạt (bỏ cuộc hoặc làm sai).
- Thời gian mục tiêu chỉ để tham khảo, không phải ngưỡng đạt.

| # | Vai trò | Tác vụ (đọc cho người tham gia) | Mục tiêu | Thời gian | Lỗi thao tác | Kết quả | Ghi chú |
|---|---|---|---|---|---|---|---|
| T1 | nhanVien | Gửi đơn xin nghỉ phép năm 1 ngày vào thứ Hai tuần sau | ≤ 1 phút | | | | |
| T2 | nhanVien | Xem phiếu lương tháng gần nhất, cho biết số tiền thực nhận | ≤ 1 phút | | | | |
| T3 | nhanVien | Hỏi Trợ lý AI "Tôi được nghỉ phép năm bao nhiêu ngày?", chỉ ra điều khoản được trích dẫn | ≤ 1,5 phút | | | | |
| T4 | nhanVien | Nhờ Trợ lý AI soạn đơn nghỉ phép rồi xác nhận gửi | ≤ 2 phút | | | | |
| T5 | quanLy | Duyệt đơn nghỉ phép vừa nhận (đăng nhập `quanly`: `nhanvien` NV0005 thuộc Phòng Kỹ thuật do `quanly` phụ trách, nên đơn ở T1 đến đúng người) | ≤ 1 phút | | | | |
| T6 | quanLy | Nghiệm thu một phiếu KPI của nhân viên trong phòng | ≤ 3 phút | | | | |
| T7 | quanLy | Tạo đề xuất khen thưởng cho một nhân viên trong phòng | ≤ 2 phút | | | | |
| T8 | HR | Thêm một nhân viên mới, lập hợp đồng thử việc cho người đó | ≤ 5 phút | | | | |
| T9 | HR | Lập bảng lương tháng trước và gửi duyệt | ≤ 3 phút | | | | |
| T10 | HR | Trình Giám đốc ký đề xuất khen thưởng ở T7 | ≤ 2 phút | | | | |
| T11 | giamDoc | Duyệt bảng lương HR vừa gửi | ≤ 2 phút | | | | |
| T12 | giamDoc | Ký đề xuất khen thưởng, kiểm tra quyết định đã ban hành | ≤ 2 phút | | | | |
| T13 | giamDoc | Hỏi Báo cáo dữ liệu "Số nhân viên theo phòng ban" và xuất CSV | ≤ 1,5 phút | | | | |
| T14 | Admin | Khóa tài khoản `nhanvien3`, rồi xem nhật ký thao tác đó | ≤ 2 phút | | | | |

Câu hỏi nhanh sau mỗi tác vụ (ghi vào cột Ghi chú): "Chỗ nào làm anh/chị lúng túng nhất?"

## Phần C. Thang SUS (người tham gia tự điền cuối buổi)

Khoanh một số cho mỗi câu: 1 = Hoàn toàn không đồng ý … 5 = Hoàn toàn đồng ý. Trả lời theo cảm nhận đầu tiên, không bỏ trống câu nào.

| # | Nhận định | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| 1 | Tôi nghĩ tôi sẽ muốn dùng hệ thống này thường xuyên. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 2 | Tôi thấy hệ thống phức tạp không cần thiết. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 3 | Tôi thấy hệ thống dễ sử dụng. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 4 | Tôi nghĩ tôi sẽ cần người kỹ thuật hỗ trợ mới dùng được hệ thống này. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 5 | Tôi thấy các chức năng của hệ thống được kết hợp với nhau tốt. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 6 | Tôi thấy hệ thống có quá nhiều điểm không nhất quán. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 7 | Tôi nghĩ hầu hết mọi người sẽ học dùng hệ thống này rất nhanh. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 8 | Tôi thấy hệ thống rất rườm rà, khó thao tác. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 9 | Tôi cảm thấy rất tự tin khi dùng hệ thống. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 10 | Tôi phải học nhiều thứ trước khi có thể dùng được hệ thống này. | ☐ | ☐ | ☐ | ☐ | ☐ |

Góp ý thêm (không bắt buộc): ............................................................

### Cách tính điểm SUS (người tổ chức)
1. Câu lẻ (1, 3, 5, 7, 9): điểm đóng góp = số đã khoanh − 1.
2. Câu chẵn (2, 4, 6, 8, 10): điểm đóng góp = 5 − số đã khoanh.
3. SUS = tổng 10 điểm đóng góp × 2,5 (thang 0–100).

Ví dụ: khoanh 4, 2, 4, 1, 4, 2, 5, 2, 4, 2 → câu lẻ 3+3+3+4+3 = 16, câu chẵn 3+4+3+3+3 = 16 → (16+16) × 2,5 = **80**.

Diễn giải: SUS trung bình của các nghiên cứu là 68 (Sauro 2011). Dưới 68 là dưới trung bình. Kỳ vọng của UX-I-03 là **SUS trung bình ≥ 68**.

## Phần D. Tổng hợp (chép vào danh-gia-ux.md)

| Người | Vai trò | Số tác vụ Đạt / tổng | Tổng lỗi thao tác | Tác vụ chậm nhất | SUS |
|---|---|---|---|---|---|
| P01 | | | | | |
| P02 | | | | | |
| P03 | | | | | |
| P04 | | | | | |
| P05 | | | | | |
| **Trung bình** | | | | | |

Vấn đề phát hiện (mỗi vấn đề một dòng, mức 1 nhẹ … 4 nghiêm trọng, theo thang Nielsen như UX-I-01):

| # | Tác vụ | Mô tả vấn đề | Số người gặp | Mức | Xử lý (sửa / ghi Hạn chế đã biết) |
|---|---|---|---|---|---|
| | | | | | |

Nguồn: Brooke, J. (1996). *SUS: A "quick and dirty" usability scale*. Sauro, J. (2011). *A Practical Guide to the System Usability Scale*.

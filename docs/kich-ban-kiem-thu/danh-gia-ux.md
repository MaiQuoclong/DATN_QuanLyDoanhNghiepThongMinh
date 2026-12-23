# Đánh giá trải nghiệm (loại I, phần thủ công)

Ngày 2026-12-23. Người đánh giá: phiên phát triển (Claude), không phải người dùng thật.
Kết quả dưới đây là **đánh giá chuyên gia** (expert review), dựa trên mã giao diện, ảnh chụp Playwright và kết quả `frontend/e2e/ux/UX.spec.js`.
Nó không thay thế UAT với người dùng thật (UX-I-03).

## UX-I-01. 10 heuristic Nielsen

Thang mức độ nghiêm trọng của Nielsen (1994):
- 0: không phải vấn đề.
- 1: thẩm mỹ.
- 2: nhỏ.
- 3: lớn, cần sửa.
- 4: thảm họa.

8 màn hình được đánh giá: đăng nhập, tổng quan, nhân viên, chấm công, nghỉ phép, bảng lương, KPI, trợ lý AI.

| # | Heuristic | Mức cao nhất tìm thấy | Vấn đề / bằng chứng | Xử lý |
|---|---|---|---|---|
| 1 | Hiển thị trạng thái hệ thống | 1 | Bảng có "Đang tải...", nút gửi đổi thành "Đang xử lý..." và bị khóa, chuông "Việc cần chú ý" cập nhật sau thao tác. Trạng thái tải chỉ là dòng chữ, không có skeleton. | Giữ nguyên |
| 2 | Khớp với thế giới thực | 1 | Thuật ngữ nhân sự tiếng Việt, ngày dd/mm/yyyy, tiền có dấu chấm phân cách. Ký hiệu tiền là "đ", không phải "₫" như kịch bản ghi. "đ" được dùng thống nhất trên mọi trang nên không đổi. | Ghi nhận |
| 3 | Quyền kiểm soát và tự do | **3 (đã sửa)** | Phiên hết hạn, đăng nhập lại thì bị đưa về trang chủ, mất trang đang mở (UX-I-09). Hộp thoại đóng được bằng Esc, nút Hủy hoặc bấm ra nền. | Đã sửa `TrangDangNhap.jsx` |
| 4 | Nhất quán và chuẩn mực | 0 | Hộp thoại, nút, chip trạng thái và thanh lọc dùng chung component. | — |
| 5 | Phòng tránh lỗi | 0 | Thao tác không hoàn tác được (cho nghỉ việc, duyệt hoặc thu hồi lương, ký quyết định) có hộp xác nhận nêu hậu quả. Form dùng `required`, `min` cho ngày. Backend chặn trùng hoặc sai trạng thái. | — |
| 6 | Nhận biết hơn là nhớ | 0 | Menu có nhãn chữ dưới icon. Có thanh tìm nhanh (phím `/`, Ctrl+K). Bộ lọc giữ giá trị đang chọn. | — |
| 7 | Linh hoạt và hiệu quả | 1 | Nút "+" thao tác nhanh, chuông dẫn thẳng tới việc cần xử lý, tìm không dấu. Chưa có phím tắt riêng cho từng tác vụ. | Giữ nguyên |
| 8 | Thẩm mỹ, tối giản | **2 (đã sửa)** | 4 màu chữ không đủ tương phản 4,5:1: chữ phụ, xanh "Đã duyệt", cam "Chờ duyệt", xám "Nháp". axe báo 70+ vị trí. | Đã chỉnh `bienMau.css` |
| 9 | Giúp nhận biết và khắc phục lỗi | 2 | Thông báo lỗi tiếng Việt từ backend, mất mạng có câu riêng. Nhưng trang danh sách lỗi tải **không có nút "Thử lại"**, người dùng phải F5 hoặc đổi bộ lọc. | Hạn chế đã biết |
| 10 | Trợ giúp và tài liệu | 1 | Có Trợ lý AI tra cứu quy chế, gợi ý trong ô nhập. Chưa có trang hướng dẫn sử dụng. | Giữ nguyên |

Truy cập (bổ sung cho heuristic 8): ô `select` lọc và ô tìm kiếm thiếu nhãn cho trình đọc màn hình. Nhãn của nút tài khoản không chứa chữ viết tắt đang hiển thị. Cả hai đã sửa (`ThanhLoc.jsx`, `BoCucChinh.jsx`, `DanhSachDon.jsx`). Kết quả: axe không còn vi phạm serious/critical (UX-I-11).

Kết luận: không còn vấn đề mức 3–4 chưa xử lý. Mức 2 còn lại (thiếu nút "Thử lại") ghi vào Hạn chế đã biết.

## UX-I-02. Số bước của tác vụ chính

Quy ước đếm: một thao tác là một lần bấm hoặc chọn. Không tính gõ chữ vào ô nhập.

| Tác vụ | Vai trò | Đường đi | Số thao tác | Đường tắt từ chuông |
|---|---|---|---|---|
| Xin nghỉ | nhanVien | "+" → "Tạo đơn nghỉ phép" → chọn loại nghỉ → chọn 2 ngày → "Gửi" | 4 bấm + 2 chọn ngày (ngưỡng ≤ 4 thao tác bấm: **đạt**) | Không cần, vì người dùng chủ động tạo. Có đường tắt ở nút "+" và Trợ lý AI ("xin nghỉ ngày mai") |
| Duyệt đơn | quanLy / giamDoc | Chuông → "Đơn nghỉ phép chờ duyệt" → bấm đơn → "Duyệt" | 4 | Có (`/nghiPhep/duyetDon`) |
| Chốt lương | HR, rồi giamDoc | HR: Lương → "Lập bảng" → chọn tháng → "Lập" → "Gửi duyệt" → xác nhận. GĐ: Chuông → "Bảng lương chờ duyệt" → bấm bảng → "Duyệt" → xác nhận | HR 6, GĐ 5 | Có, cho bước duyệt (`/luong/bangLuong`) |
| Xem phiếu lương | nhanVien | Menu Lương → bấm dòng kỳ lương | 2 | Có. Chuông `PHIEU_LUONG_MOI` khi bảng lương vừa được duyệt (thêm 2026-12-23) |

## UX-I-03. UAT và SUS

Chưa thực hiện. Cần 3–5 người thật đóng 5 vai trò, ghi thời gian và lỗi thao tác, cuối buổi điền thang SUS (Brooke 1996). Việc này người dùng phải tự tổ chức, phiên phát triển không thay được.

Biểu mẫu đầy đủ (chuẩn bị, 14 tác vụ theo 5 vai trò, phiếu SUS 10 câu, cách tính điểm): [mau-uat-sus.md](mau-uat-sus.md). Tổng hợp kết quả vào bảng dưới:

| Người | Vai trò | Tác vụ | Thời gian | Số lỗi thao tác | SUS |
|---|---|---|---|---|---|
| | | | | | |

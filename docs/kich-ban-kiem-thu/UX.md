# UX: Trải nghiệm và giao diện (loại I)

Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

Bổ sung cho [UI.md](UI.md), vốn chỉ kiểm quyền giao diện.
Test: `frontend/e2e/ux/*.spec.js` (Playwright). Kiểm accessibility bằng `@axe-core/playwright` (devDependency mới, cần người dùng đồng ý trước khi cài). Chạy viewport mobile bằng project `mobile` trong `playwright.config`.
Dòng I-01..I-03 là đánh giá thủ công. Kết quả ghi vào `docs/kich-ban-kiem-thu/danh-gia-ux.md`.

## I. Đánh giá thủ công
| Mã | Nội dung | Kỳ vọng | Căn cứ | Bằng chứng | Trạng thái |
|---|---|---|---|---|---|
| UX-I-01 | Chấm 10 heuristic Nielsen cho 8 màn hình chính (đăng nhập, tổng quan, nhân viên, chấm công, nghỉ phép, bảng lương, KPI, trợ lý AI) | bảng điểm 0–4; mọi vấn đề mức 3–4 được sửa hoặc ghi "Hạn chế đã biết" | Nielsen 1994 | | CHUA_TEST |
| UX-I-02 | Đếm số bước của tác vụ chính: xin nghỉ, duyệt đơn, chốt lương, xem phiếu lương | xin nghỉ ≤ 4 thao tác; mỗi tác vụ đều có đường tắt từ chuông "Việc cần chú ý" | design-system.md | | CHUA_TEST |
| UX-I-03 | UAT với 3–5 người đóng vai 5 vai trò, cuối buổi điền thang SUS | SUS ≥ 68; ghi lại thời gian và số lỗi thao tác của từng tác vụ | Brooke 1996 | | CHUA_TEST |

## I. Tự động (Playwright)
| Mã | Nội dung | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|
| UX-I-04 | Trạng thái đang tải và trạng thái rỗng (bộ lọc không có kết quả) trên mọi trang danh sách | có skeleton/spinner; trạng thái rỗng có lời nhắn và hành động gợi ý, không phải bảng trắng | design-system.md | | CHUA_TEST |
| UX-I-05 | Backend trả 500 hoặc mất mạng (`page.route` chặn API) | thông báo tiếng Việt thân thiện, trang không trắng, có nút thử lại | CLAUDE.md mục Xử lý lỗi | | CHUA_TEST |
| UX-I-06 | AI service tắt, người dùng mở trợ lý AI | thông báo "trợ lý tạm thời không khả dụng", phần còn lại của web vẫn dùng được | CLAUDE.md | | CHUA_TEST |
| UX-I-07 | Form lỗi validate (đơn nghỉ, hợp đồng, nhân viên) | lỗi hiện ngay tại trường; dữ liệu đã nhập được giữ lại; focus nhảy tới trường lỗi đầu tiên | | | CHUA_TEST |
| UX-I-08 | Thao tác không hoàn tác được (chốt/duyệt lương, xóa, cho nghỉ việc, ký quyết định) | có hộp xác nhận nêu rõ hậu quả; nút bị vô hiệu khi đang gửi | | | CHUA_TEST |
| UX-I-09 | Phiên hết hạn khi đang điền form | chuyển về đăng nhập có thông báo, đăng nhập xong quay lại đúng trang | `cookieXacThuc` | | CHUA_TEST |
| UX-I-10 | Viewport 375px, 768px, 1366px cho 8 màn hình chính | không cuộn ngang toàn trang (bảng được cuộn trong khung riêng); menu thu gọn; nút ≥ 40px | design-system.md | | CHUA_TEST |
| UX-I-11 | axe-core trên 8 màn hình chính | 0 vi phạm mức `serious`/`critical` (độ tương phản, label, tên nút) | WCAG 2.1 AA | | CHUA_TEST |
| UX-I-12 | Dùng hoàn toàn bằng bàn phím: đăng nhập, xin nghỉ, đóng hộp thoại bằng Esc | thứ tự Tab hợp lý, focus nhìn thấy được | WCAG 2.1.1, 2.4.7 | | CHUA_TEST |
| UX-I-13 | Định dạng Việt Nam | tiền `15.000.000 ₫`, ngày `dd/mm/yyyy`, số ngày `0,5` | design-system.md | | CHUA_TEST |
| UX-I-14 | Tên rất dài, nhiều dấu ("Nguyễn Thị Phương Hoàng Ngọc Diễm") | không vỡ bảng hoặc thẻ; có tooltip khi bị cắt | | | CHUA_TEST |
| UX-I-15 | Tìm kiếm không dấu ("nguyen van") | tìm ra tên có dấu | | | CHUA_TEST |
| UX-I-16 | Visual regression (`toHaveScreenshot`) cho 8 màn hình với seed cố định | ảnh khớp mốc; mốc được cập nhật có chủ đích | | | CHUA_TEST |

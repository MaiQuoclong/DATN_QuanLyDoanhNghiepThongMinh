# UX: Trải nghiệm và giao diện (loại I)

Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

Bổ sung cho [UI.md](UI.md), vốn chỉ kiểm quyền giao diện.
Test: `frontend/e2e/ux/*.spec.js` (Playwright). Kiểm accessibility bằng `@axe-core/playwright` (devDependency, người dùng đồng ý 2026-12-23). Viewport đổi trong từng test bằng `setViewportSize`.
Dòng I-01..I-03 là đánh giá thủ công. Kết quả ghi vào `docs/kich-ban-kiem-thu/danh-gia-ux.md`.

## I. Đánh giá thủ công
| Mã | Nội dung | Kỳ vọng | Căn cứ | Bằng chứng | Trạng thái |
|---|---|---|---|---|---|
| UX-I-01 | Chấm 10 heuristic Nielsen cho 8 màn hình chính (đăng nhập, tổng quan, nhân viên, chấm công, nghỉ phép, bảng lương, KPI, trợ lý AI) | bảng điểm 0–4; mọi vấn đề mức 3–4 được sửa hoặc ghi "Hạn chế đã biết" | Nielsen 1994 | [danh-gia-ux.md](danh-gia-ux.md): đánh giá chuyên gia; 2 vấn đề mức 3 và 2 đã sửa (quay về trang cũ sau đăng nhập, độ tương phản); còn mức 2: thiếu nút "Thử lại" | DAT |
| UX-I-02 | Đếm số bước của tác vụ chính: xin nghỉ, duyệt đơn, chốt lương, xem phiếu lương | xin nghỉ ≤ 4 thao tác; mỗi tác vụ đều có đường tắt từ chuông "Việc cần chú ý" | design-system.md | danh-gia-ux.md: xin nghỉ 4 thao tác; duyệt đơn và duyệt lương có đường tắt từ chuông; xem phiếu lương chưa có mục chuông (mức 1) | DAT |
| UX-I-03 | UAT với 3–5 người đóng vai 5 vai trò, cuối buổi điền thang SUS | SUS ≥ 68; ghi lại thời gian và số lỗi thao tác của từng tác vụ | Brooke 1996 | Cần người dùng tổ chức UAT 3–5 người thật; biểu mẫu [mau-uat-sus.md](mau-uat-sus.md) | CHUA_TEST |

## I. Tự động (Playwright)
| Mã | Nội dung | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|
| UX-I-04 | Trạng thái đang tải và trạng thái rỗng (bộ lọc không có kết quả) trên mọi trang danh sách | có skeleton/spinner; trạng thái rỗng có lời nhắn và hành động gợi ý, không phải bảng trắng | design-system.md | `frontend/e2e/ux/UX.spec.js` › [UX-I-04] (trễ API 1,5 s thấy "Đang tải...", lọc rỗng có lời nhắn). Không có skeleton, chỉ dòng chữ | DAT |
| UX-I-05 | Backend trả 500 hoặc mất mạng (`page.route` chặn API) | thông báo tiếng Việt thân thiện, trang không trắng, có nút thử lại | CLAUDE.md mục Xử lý lỗi | `frontend/e2e/ux/UX.spec.js` › [UX-I-05] (500 và mất mạng: thông báo tiếng Việt, khung trang vẫn hiện, có nút "Thử lại"; bỏ chặn API rồi bấm thì tải lại được và thông báo lỗi biến mất). 2026-12-23: component `ThongBaoLoi` (`onThuLai`) dùng ở các trang danh sách khi lỗi tải | DAT |
| UX-I-06 | AI service tắt, người dùng mở trợ lý AI | thông báo "trợ lý tạm thời không khả dụng", phần còn lại của web vẫn dùng được | CLAUDE.md | `frontend/e2e/ux/UX.spec.js` › [UX-I-06] | DAT |
| UX-I-07 | Form lỗi validate (đơn nghỉ, hợp đồng, nhân viên) | lỗi hiện ngay tại trường; dữ liệu đã nhập được giữ lại; focus nhảy tới trường lỗi đầu tiên |  | `frontend/e2e/ux/UX.spec.js` › [UX-I-07] (focus vào trường `required` đầu tiên, báo tại trường, giữ dữ liệu đã nhập) | DAT |
| UX-I-08 | Thao tác không hoàn tác được (chốt/duyệt lương, xóa, cho nghỉ việc, ký quyết định) | có hộp xác nhận nêu rõ hậu quả; nút bị vô hiệu khi đang gửi |  | `frontend/e2e/ux/UX.spec.js` › [UX-I-08] (hộp xác nhận cho nghỉ việc nêu hậu quả; `HopThoaiXacNhan` khóa nút khi đang gửi) | DAT |
| UX-I-09 | Phiên hết hạn khi đang điền form | chuyển về đăng nhập có thông báo, đăng nhập xong quay lại đúng trang | `cookieXacThuc` | `frontend/e2e/ux/UX.spec.js` › [UX-I-09]. Đã sửa: đăng nhập lại bị đưa về trang chủ thay vì trang đang mở (`TrangDangNhap.jsx`) | DAT |
| UX-I-10 | Viewport 375px, 768px, 1366px cho 8 màn hình chính | không cuộn ngang toàn trang (bảng được cuộn trong khung riêng); menu thu gọn; nút ≥ 40px | design-system.md | `frontend/e2e/ux/UX.spec.js` › [UX-I-10] (không tràn ngang ở 375/768/1366; vùng bấm ≥ 24px theo WCAG 2.5.8, trừ liên kết trong câu; chưa đạt mốc 40px của kịch bản cho nút icon) | DAT |
| UX-I-11 | axe-core trên 8 màn hình chính | 0 vi phạm mức `serious`/`critical` (độ tương phản, label, tên nút) | WCAG 2.1 AA | `frontend/e2e/ux/UX.spec.js` › [UX-I-11]. Đã sửa: 4 màu chữ thiếu tương phản (`bienMau.css`), nhãn cho select/ô tìm/nút tài khoản | DAT |
| UX-I-12 | Dùng hoàn toàn bằng bàn phím: đăng nhập, xin nghỉ, đóng hộp thoại bằng Esc | thứ tự Tab hợp lý, focus nhìn thấy được | WCAG 2.1.1, 2.4.7 | `frontend/e2e/ux/UX.spec.js` › [UX-I-12] (đăng nhập bằng bàn phím, giữ focus trong hộp thoại, Esc đóng, focus nhìn thấy) | DAT |
| UX-I-13 | Định dạng Việt Nam | tiền `15.000.000 ₫`, ngày `dd/mm/yyyy`, số ngày `0,5` | design-system.md | `frontend/e2e/ux/UX.spec.js` › [UX-I-13] (tiền `13.800.000 đ`: dùng "đ" thống nhất thay "₫"; ngày dd/mm/yyyy) | DAT |
| UX-I-14 | Tên rất dài, nhiều dấu ("Nguyễn Thị Phương Hoàng Ngọc Diễm") | không vỡ bảng hoặc thẻ; có tooltip khi bị cắt |  | `frontend/e2e/ux/UX.spec.js` › [UX-I-14] (tên 50+ ký tự xuống dòng trong ô, không tràn; không cắt nên không cần tooltip) | DAT |
| UX-I-15 | Tìm kiếm không dấu ("nguyen van") | tìm ra tên có dấu |  | `frontend/e2e/ux/UX.spec.js` › [UX-I-15] ("nguyen van" ra "Nguyễn Văn" nhờ collation `utf8mb4_general_ci`) | DAT |
| UX-I-16 | Visual regression (`toHaveScreenshot`) cho 8 màn hình với seed cố định | ảnh khớp mốc; mốc được cập nhật có chủ đích |  | `frontend/e2e/ux/UX.spec.js` › [UX-I-16]: mốc ảnh cho trang tĩnh (đăng nhập, 404). Các trang có dữ liệu đổi theo ngày hệ thống nên không chụp mốc (dễ lệch giả) | DAT |

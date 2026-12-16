# Rà soát bảo vệ đồ án — UX / UI (Modern Enterprise Dashboard & AI Interaction)

- **Ngày rà soát:** 2026-12-15
- **Nhánh kiểm tra:** `feature/sua-loi-logic`
- **Hội đồng giả lập:** (1) Giảng viên phản biện khó tính, (2) Kỹ sư phần mềm Senior, (3) Chuyên viên nhân sự (HR) thực tế.
- **Tệp đã đọc đối chiếu:** `.claude/CLAUDE.md`, `docs/phan-quyen.md`, `docs/progress.md`, `frontend/src/App.jsx`, `frontend/src/layouts/BoCucChinh.jsx`, `frontend/src/layouts/BoCucChinh.css`, `frontend/src/components/HopThoai.jsx`, `frontend/src/components/BangDuLieu.jsx`, `frontend/src/pages/TrangTongQuan.jsx`, `frontend/src/pages/chamCong/TrangLichCong.jsx`, `TrangBangCong.jsx`, `frontend/src/pages/nghiPhep/TrangDonCuaToi.jsx`, `frontend/src/pages/luong/TrangBangLuong.jsx`, `frontend/src/pages/troLyAi/TrangTroLyAi.jsx`, `TrangBaoCaoAi.jsx`, `frontend/src/components/troLyAi/KhungChat.jsx`, `frontend/src/components/nghiPhep/HopThoaiTaoDon.jsx`.

## Kết quả chạy lệnh xác minh thực tế
- `npm run lint --prefix frontend` (`eslint . --max-warnings 0`): **THÀNH CÔNG** (`0 errors, 0 warnings`).
- `npm run build --prefix frontend` (`vite build`): **THÀNH CÔNG** (`2,299 modules`, built in `436ms`, CSS `28.64 kB` / gzip `6.04 kB`, JS `1,006.51 kB` / gzip `291.84 kB` — có cảnh báo chunk > 500 kB).

---

## 1. Lỗi & Hạn chế tìm được (`UX/UI`)

| # | Mức độ | File:dòng | Mô tả & Kịch bản tái hiện | Cách sửa đề xuất |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Trung bình** | `frontend/src/App.jsx:6-35` | **Chưa tách mã (Code Splitting), bundle JS đơn lẻ vượt 1 MB (`1,006.51 kB`, gzip `291.84 kB`):** `App.jsx` import tĩnh toàn bộ 28 trang + thư viện `recharts` + `lucide-react` ngay lúc khởi động, nên ngay cả trang Đăng nhập cũng phải tải toàn bộ mã của tất cả module. | Dùng `React.lazy()` + `<Suspense>` cho các nhóm trang theo module (đặc biệt tách riêng các trang dùng `recharts` như `TrangTongQuan`, `TrangBangLuong`, `TrangBaoCaoAi`) và cấu hình `manualChunks` trong `vite.config.js`. |
| **2** | **Trung bình** | `frontend/src/components/HopThoai.jsx:33-46` | **Modal chưa có Focus Trap & khôi phục Focus (WCAG 2.1 AA):** `HopThoai` đã có `role="dialog"`, `aria-modal="true"` và ngăn xếp `Esc` (`:6,20-24`), nhưng khi nhấn `Tab` liên tục, focus vẫn chạy ra các nút phía sau nền tối; khi đóng modal không trả focus về phần tử đã mở nó. | Bổ sung focus trap trong `HopThoai` (giữ `Tab`/`Shift+Tab` trong danh sách focusable elements của modal) và lưu `document.activeElement` trước khi mở để `focus()` lại khi đóng. |
| **3** | **Trung bình** | `frontend/src/layouts/BoCucChinh.css:202,246-262` | **Tooltip `.chuGoiY` ở thanh icon trái bị cắt bởi `overflow-y: auto`:** `.thanhIcon` đặt `overflow-y: auto` (`:202`) khiến CSS tự ép `overflow-x` thành `auto`, làm `.chuGoiY` (`position: absolute; left: 72px`) bị cắt bên trong thanh 76px thay vì nổi ra ngoài nội dung (đã được giảm nhẹ vì mỗi icon có sẵn `.nhanMuc` và thuộc tính `title`). | Bỏ `.chuGoiY` thừa (đã có `.nhanMuc` + `title` native) hoặc render tooltip qua Portal / `position: fixed` theo tọa độ phần tử. |
| **4** | **Trung bình** | `frontend/src/components/troLyAi/KhungChat.jsx:73-82` | **Trợ lý AI chưa hỗ trợ Streaming (SSE):** Trong suốt 5–15 giây chờ LLM trả lời, người dùng chỉ nhìn thấy dòng chữ nghiêng kèm bộ đếm giây (`giayCho`), tạo cảm giác độ trễ lâu hơn so với chat hiện đại hiển thị từng từ theo thời gian thực. | Nâng cấp endpoint hỏi đáp sang Server-Sent Events (SSE) hoặc ghi rõ đây là phạm vi nâng cấp tiếp theo để ưu tiên hậu kiểm trích dẫn `[n]` trước khi hiển thị. |
| **5** | **Nhẹ** | `frontend/src/components/BangDuLieu.jsx:23-38` | **Sắp xếp cột chỉ hoạt động trên trang hiện tại (client-side):** Khi danh sách có nhiều trang (server-side pagination 20 dòng/trang), bấm tiêu đề cột chỉ đảo thứ tự 20 dòng đang hiển thị chứ không sắp xếp toàn bộ tập dữ liệu. | Ghi chú tooltip hoặc bổ sung prop `onSapXep` truyền `sortBy`/`sortDir` lên API cho các bảng có phân trang. |
| **6** | **Nhẹ** | `frontend/src/pages/troLyAi/TrangTroLyAi.jsx:45` | **Mô tả phụ đầu trang Trợ lý AI chưa đầy đủ:** Dòng `45` chỉ ghi *"Tra cứu nội quy, quy chế công ty; câu trả lời kèm trích dẫn Điều/khoản"*, chưa nêu tính năng **soạn đơn nghỉ phép / điều chỉnh công và tra cứu quỹ phép** (trong khi khung chào mừng `KhungChat.jsx:59` có nêu). | Cập nhật mô tả đầu trang cho đồng nhất với `KhungChat.jsx:59`. |

---

## 2. Điểm bất hợp lý về UX/UI so với thực tế doanh nghiệp VN

1. **Thiếu hệ thống Toast notification nổi toàn cục:**
   - Hiện hầu hết trang dùng banner `.thongBao` tĩnh ở đầu trang (`TrangLichCong.jsx:142-143`, `TrangDonCuaToi.jsx:62-63`). Khi HR hoặc Quản lý cuộn xuống cuối danh sách 20 dòng rồi bấm duyệt/xử lý, banner thành công ở tít đầu trang dễ bị khuất khỏi tầm nhìn.
2. **Chưa có tính năng In / Xuất PDF định dạng mẫu Việt Nam cho Phiếu lương & Quyết định:**
   - Doanh nghiệp VN thường cần in hoặc gửi PDF **Phiếu lương cá nhân**, **Hợp đồng lao động**, và **Quyết định Khen thưởng/Kỷ luật** (có quốc hiệu, chữ ký). Hiện hệ thống đã có xuất CSV chống CSV Injection (`TrangBaoCaoAi.jsx:57-73`, `luongService.js:572-629`) nhưng chưa có bản in/PDF trình bày đẹp.
3. **Chưa có thao tác hàng loạt (Bulk Actions) trên danh sách phê duyệt:**
   - Với phòng ban đông người cuối tháng, Quản lý/HR thường muốn tích chọn nhiều đơn nghỉ phép hoặc nhiều yêu cầu điều chỉnh công để duyệt cùng lúc thay vì bấm duyệt từng dòng một.
4. **Chưa có trang hồ sơ cấu hình cá nhân hóa (Dark Mode / kích thước bảng mặc định) và chưa hỗ trợ quét QR/PWA cho chấm công di động:**
   - Giao diện đã responsive tốt ở màn hình nhỏ `@media (max-width: 640px)` (chuyển thanh icon trái thành thanh điều hướng đáy màn hình ở `BoCucChinh.css:282-319`), nhưng nhân viên đi công tác/hiện trường tại doanh nghiệp VN thường quen chấm công qua app mobile/PWA kèm định vị.

---

## 3. 10 câu hỏi phản biện của Hội đồng & Gợi ý trả lời từ code thật

1. **Dashboard cho 5 vai trò rất khác nhau — làm sao đảm bảo giao diện không bị quá tải thông tin đối với Nhân viên thường, nhưng vẫn đủ tổng quan cho Giám đốc?**
   - *Gợi ý trả lời:* `TrangTongQuan.jsx` tách bố cục theo lớp vai trò rõ ràng: (1) Mọi vai trò có hồ sơ đều thấy thẻ **Chấm công hôm nay** + 4 KPI cá nhân gọn gàng; (2) `quanLy`/`HR`/`giamDoc` mới thấy khối **Việc cần xử lý** (đồng bộ 1 nguồn `/viecCanChuY` với chuông thông báo) + biểu đồ Recharts (Cơ cấu nhân sự Donut + Quỹ lương đã duyệt BarChart, đã tối ưu nhãn & khoảng cách không chồng chéo); (3) `Admin`/`giamDoc` thấy thêm thống kê tài khoản & nhật ký gần nhất; (4) `Admin` không có hồ sơ nhân viên thì ẩn hoàn toàn các khối cá nhân/chấm công.
2. **Trải nghiệm tương tác với AI Agent có thực sự tiết kiệm thao tác hơn form truyền thống không?**
   - *Gợi ý trả lời:* **Có.** Thay vì mở menu Nghỉ phép → chọn loại nghỉ → mở lịch chọn từ ngày/đến ngày → đếm ngày lễ/T7/CN → điền lý do (5–7 bước), nhân viên chỉ gõ 1 câu tự nhiên (*"Xin nghỉ phép năm thứ 4 tuần sau vì việc gia đình"*) trên `KhungChat.jsx` → AI tự tính ngày tuyệt đối, tự soạn thẻ xem trước kèm số ngày nghỉ dự kiến, cho chỉnh sửa trực tiếp ngay trên thẻ nếu cần, và bấm **Xác nhận** 1 click. Tương tự ở `TrangBaoCaoAi.jsx`, người dùng gõ câu hỏi số liệu là nhận ngay bảng + biểu đồ tự động + nút xuất CSV chống CSV Injection.
3. **Khi người dùng mở 2 hộp thoại lồng nhau (VD mở Chi tiết công nhân viên → bấm vào 1 dòng mở hộp thoại Duyệt OT) rồi bấm phím `Esc` thì có bị đóng cả 2 hộp thoại cùng lúc không?**
   - *Gợi ý trả lời:* **Không.** `HopThoai.jsx:6,16-31` duy trì ngăn xếp `nganXepHopThoai` bằng `Symbol` duy nhất cho mỗi modal; listener `Escape` kiểm tra đúng phần tử đỉnh ngăn xếp (`nganXepHopThoai[nganXepHopThoai.length - 1] === ma`) nên bấm `Esc` chỉ đóng hộp thoại trên cùng.
4. **Nếu một trang con bị lỗi runtime JavaScript bất ngờ thì có làm trắng xóa toàn bộ ứng dụng không?**
   - *Gợi ý trả lời:* **Không.** `BoCucChinh.jsx:163-165` bọc `<Outlet />` bằng Error Boundary `<RanhGioiLoi key={pathname}>` — khi có lỗi ở 1 trang, người dùng vẫn giữ nguyên thanh điều hướng để chuyển sang module khác, và `key={pathname}` tự reset trạng thái lỗi ngay khi đổi route.
5. **Hệ thống hỗ trợ người dùng điều hướng nhanh giữa hơn 20 màn hình như thế nào?**
   - *Gợi ý trả lời:* Có 4 tiện ích trên thanh trên cùng (`BoCucChinh.jsx:92-140`): (1) **Tìm nhanh (`Ctrl+K` / `Cmd+K` hoặc phím `/`)** mở `HopTimNhanh` (`:47-58`, có hàm `dangNhapLieu` tránh kích hoạt khi đang gõ trong input/textarea); (2) **Menu Tạo nhanh (`+`)** lọc theo vai trò; (3) **Chuông Việc cần chú ý** dùng chung `NguCanhViecCanChuY` với Dashboard; (4) **Thanh icon trái + thanh tab pill phía trên** chỉ hiển thị đúng module/tab mà vai trò có quyền.
6. **Làm sao tránh lỗi race condition trên Frontend khi người dùng đổi bộ lọc tháng/tìm kiếm liên tục hoặc bấm đúp nút gửi?**
   - *Gợi ý trả lời:* (1) Chống response về lệch thứ tự bằng cờ `conHieuLuc` / `daHuy` trong `useEffect` (`TrangLichCong.jsx:96-119`, `TrangBaoCaoAi.jsx:84-96`) và debounce `300ms` ở trang bảng lớn (`TrangBangLuong.jsx:58`); (2) Chống double-submit bằng state `dangGui` khóa nút ở mọi form/hành động (`TrangLichCong.jsx:20`, `TrangBangLuong.jsx:66-79`, `HopThoaiTaoDon.jsx:62`); (3) Hỗ trợ nút **Dừng (`AbortController`)** ngay trên khung chat AI và Báo cáo AI (`KhungChat.jsx:100-103`, `TrangBaoCaoAi.jsx:112,119-126`).
7. **Giao diện có chạy được trên điện thoại hoặc màn hình laptop 13 inch không?**
   - *Gợi ý trả lời:* **Có.** `BoCucChinh.css:269-319` có 2 breakpoint rõ ràng: `<= 1360px` ẩn tên hệ thống dài và cho thanh tab cuộn ngang mượt; `<= 640px` (mobile) tự động chuyển thanh icon bên trái thành **bottom navigation bar** cao `60px` cuộn ngang, điều chỉnh padding nội dung để không bị che.
8. **Nếu `ai-service` đang tắt hoặc LLM phản hồi chậm, giao diện AI thể hiện thế nào để người dùng không tưởng web bị đơ?**
   - *Gợi ý trả lời:* Cả `TrangTroLyAi.jsx:21-26,51-55` và `TrangBaoCaoAi.jsx:89-92` đều gọi `/sucKhoe` để hiển thị banner cảnh báo sớm nếu `ai-service` chưa bật (vẫn cho xem lịch sử trò chuyện cũ). Khi đang chờ phản hồi, `KhungChat.jsx:73-82` hiển thị bộ đếm thời gian thực (`giayCho`) + nút **Dừng**; nếu câu mới lỗi ở `TrangBaoCaoAi.jsx:142-143`, hệ thống cố ý **giữ nguyên kết quả báo cáo cũ** thay vì xóa trắng màn hình.
9. **Vì sao khi xuất CSV từ Báo cáo AI ở Frontend (`TrangBaoCaoAi.jsx:57-73`) lại có dòng `const chongCongThuc = /^[=+\-@\t\r\n]/.test(s) ? \`'${s}\` : s;`?**
   - *Gợi ý trả lời:* Đó là cơ chế chống **CSV Formula Injection** (chèn công thức `=CMD|...`, `+`, `-`, `@` vào ô Excel khiến máy người mở file bị thực thi lệnh độc hại), kèm BOM UTF-8 (`\uFEFF`) để Excel trên Windows mở tiếng Việt không bị lỗi font.
10. **Phân quyền ở Frontend hoạt động ra sao? Nếu người dùng cố gõ trực tiếp URL `/heThong/taiKhoan` bằng tài khoản `nhanVien` thì chuyện gì xảy ra?**
    - *Gợi ý trả lời:* `App.jsx:100-127` sinh route tự động từ `danhSachMenu` và bọc từng module lẫn từng tab con trong `<TuyenBaoVe vaiTroChoPhep={...}>` (chặn ngay ở router và chuyển hướng / hiển thị từ chối). Khi một đường dẫn không tồn tại, fallback về `<TrangKhongTimThay />` (`:71,128`). Quan trọng hơn, Frontend chỉ là lớp UX — mọi API ở Backend đều kiểm tra lại JWT + `phanQuyen` độc lập.

---

## 4. Điểm mạnh về UX/UI nên nhấn mạnh khi bảo vệ

1. **Thiết kế Modern Enterprise nhất quán, thông thoáng và chuyên nghiệp:**
   - Bố cục 2 tầng (Top bar tối + Icon rail trái + Tab pill động theo module), hệ thống component tái sử dụng sạch (`BangDuLieu`, `HopThoai`, `HopThoaiBieuMau`, `HopThoaiXacNhan`, `ChipTrangThai`, `TheThongKe`, `ThanhLoc`, `PhanTrang`).
   - Hỗ trợ đầy đủ phím tắt doanh nghiệp (`Ctrl+K` / `/` Tìm nhanh, `Esc` theo ngăn xếp modal, `Enter` gửi / `Shift+Enter` xuống dòng trong chat AI, xử lý `isComposing` cho bộ gõ tiếng Việt Telex/VNI ở `KhungChat.jsx:45`).
2. **Trải nghiệm AI Agent thân thiện, minh bạch và an toàn:**
   - Gợi ý câu hỏi theo đúng vai trò/phạm vi (`layGoiYBaoCao`), bộ đếm thời gian + nút **Dừng** (`AbortController`), lưu 10 câu báo cáo gần nhất trong `sessionStorage`, giữ kết quả cũ khi câu mới lỗi, và thẻ xem trước bản nháp đơn cho phép chỉnh sửa trực tiếp trước khi bấm Xác nhận.
3. **Chất lượng kỹ thuật Frontend rất sạch:**
   - `eslint . --max-warnings 0` đạt **0 lỗi, 0 cảnh báo**; `vite build` thành công **2,299 modules** trong **436ms**; có `RanhGioiLoi` theo từng route, chống race condition khi đổi bộ lọc, chống double-submit và responsive xuống tận màn hình mobile `640px`.

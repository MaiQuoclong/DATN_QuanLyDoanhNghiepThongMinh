# Thiết kế: kiểm thử theo kịch bản 5 vai trò

- **Ngày:** 2026-12-22, nhánh `feature/kiem-thu-kich-ban`
- **Nguồn:** kế hoạch của `planner` (chế độ A), người dùng duyệt.
- **Schema:** không đổi.

## Mục tiêu
reviewer và qa-tester kiểm được toàn bộ kịch bản, luồng, module, logic và nghiệp vụ dưới góc nhìn người dùng của cả 5 vai trò, đối chiếu với thực tế, và **đo được độ phủ** thay vì kiểm ngẫu nhiên.

## Hiện trạng trước khi làm
- Đã có `ma-tran-666-kich-ban-qa.md` + `qa666KichBan5VaiTro.test.js`, nhưng ma trận chỉ trỏ tên file test nên không đo được độ phủ.
- 154 route; ma trận quyền tự động chỉ kiểm 15 route GET.
- Thêm route mới mà quên khai báo quyền thì không có gì báo.
- E2E (`backend/scripts/e2e/`) chỉ qua API và không chạy trong CI; chưa có test giao diện theo vai trò.

## Quyết định của người dùng
| # | Nội dung | Quyết định |
|---|---|---|
| 1 | Ma trận 666 | Gộp vào bộ kịch bản mới; file cũ chuyển lưu trữ |
| 2 | Tài liệu kịch bản | Chia mỗi module một file: `docs/kich-ban-kiem-thu/<MODULE>.md` + `README.md` |
| 3 | Phân biệt 403 vai trò và 403 phạm vi | `phanQuyen` trả `maLoi: SAI_VAI_TRO` và gắn metadata `vaiTroChoPhep` |
| 4 | Playwright | 5 spec luồng chính (mỗi vai trò một spec), chạy CI chỉ khi PR |
| 5 | Hook qa-tester | Cho ghi thêm `docs/kich-ban-kiem-thu/*.md`, `frontend/e2e/*.spec.js`; cho chạy `npx playwright test` |
| 6 | Khoản trừ lương của quyết định kỷ luật | Không đổi logic/schema; đổi nhãn thành "bồi thường thiệt hại vật chất" (BLLĐ 2019 Điều 129, trần 30% Điều 102), hình thức kỷ luật theo Điều 124; ghi Hạn chế đã biết |
| 7 | Làm tròn phép năm theo tỷ lệ | Lấy tròn hàng đơn vị theo NĐ 145/2020 Điều 66 (đã làm) |
| 8 | Bổ nhiệm người THU_VIEC làm trưởng bộ phận (CC-E-05) | Cho phép nhưng cảnh báo: backend trả `canhBao` + nhật ký "(đang thử việc)"; frontend ghi "(thử việc)" trong ô chọn và hiện cảnh báo; test CC-C-41 (đã làm) |
| 9 | Module Hợp đồng (HD-C-43..52) | Chặn 409 từ lần ký XĐTH thứ 3 (gia hạn tính là một lần ký, đếm lại khi tái tuyển); giữ gia hạn nhưng tối đa 1 lần mỗi HĐ; chỉ cảnh báo: thử việc lần 2, lương thử việc < 85%, chưa đủ hạn báo trước, quên chuyển chính thức (thêm mục chuông HR), lương tối thiểu Vùng II; cho sửa ngày chấm dứt khi ngày cũ chưa tới (đã làm) |
| 10 | Module Chấm công (người dùng duyệt 2026-12-22) | OT vượt trần Điều 107 (4 giờ ngày thường, 12 giờ ngày nghỉ, 40 giờ/tháng, 200 giờ/năm) chỉ cảnh báo, không chặn, vì duyệt sau khi đã làm nên giờ làm thật vẫn phải trả lương (Điều 98); từ chối OT, xử lý thiếu check-out, mở chốt công bắt buộc lý do ở backend; thêm mục chuông "OT chờ duyệt" cho giamDoc/quanLy |
| 11 | Module Lương (người dùng duyệt 2026-12-22) | Giữ `GIAN_LUOC` cho trần BHTN dùng chung `46.800.000đ` (`LG-E-02`), giảm trừ bản thân `11.000.000đ` + biểu 7 bậc (`LG-E-04`), và thuế TNCN hợp đồng thử việc theo biểu lũy tiến chung (`LG-E-06`); bắt buộc nhập lý do tối thiểu 5 ký tự khi HR thu hồi bảng lương `CHO_DUYET` ở backend và web, ẩn `chiTiet` của `THU_HOI_BANG_LUONG` với Admin thuần |
| 12 | Module KPI và KT (người dùng duyệt 2026-12-22) | KPI: giữ `GIAN_LUOC` cho tổng trọng số ≠ 100 (tự quy đổi theo tỷ trọng %, UI cảnh báo, `KPI-E-04`) và xét trạng thái `THU_VIEC` tại thời điểm nghiệm thu (`KPI-E-05`). KT: giữ nguyên `POST /deXuatKhenThuongKyLuat/:id/thuHoi` không bắt buộc lý do (vì đề xuất chưa ký, vẫn ghi `THU_HOI_DE_XUAT_KTKL`) và giữ `GIAN_LUOC` cho biên bản họp công đoàn / thời hiệu kỷ luật 6 tháng (`KT-E-04`, tiếp nối Quyết định 6) |
| 13 | Module DM, AI và UI (người dùng duyệt 2026-12-22) | DM: giữ `GIAN_LUOC` cho ngày lễ âm lịch dự kiến các năm chưa có thông báo chính thức (`>= 2028`, `DM-E-01`). AI: giữ quy tắc SoD cho Báo cáo AI (`Admin + nhanVien` → `HE_THONG`, `AI-E-01`). UI: mở đồng bộ lối tắt `baoCaoAi` trong `thaoTacNhanh.js` cho cả 5 vai trò khớp `danhSachMenu.js` (dữ liệu vẫn bị khóa theo phạm vi từng vai trò); phủ `UI.test.js` đối chiếu menu/route/API Tổng quan 5 vai trò và giữ `UI-C-03` (trình duyệt 390/1366px) chờ bước Playwright |

## Thiết kế
1. **Ma trận quyền dữ liệu hóa:** `backend/tests/maTran/maTranQuyen.js` (154 dòng, mã `<MODULE>-A-xx`).
2. **Quét router:** `backend/tests/maTran/quetRoute.js` bọc `Router.prototype.use` để ghi tiền tố mount, duyệt stack và đọc `vaiTroChoPhep` từ `phanQuyen`. Không sửa code nguồn ngoài `phanQuyen.js`.
3. **`backend/tests/maTranQuyen.test.js`:**
   - Quét: route thiếu/thừa so với ma trận → fail; vai trò `phanQuyen` lệch ma trận → fail. Không cần DB.
   - HTTP: chưa đăng nhập → 401; tài khoản không có vai trò được phép → 403 `SAI_VAI_TRO`; GET với tài khoản được phép → không bị chặn ở tầng vai trò. Route ghi với vai trò được phép không gọi ở đây để tránh tác dụng phụ (thuộc loại B/C).
4. **Kế tiếp (theo lượt module):** `phamViDuLieu.test.js` (B), `mayTrangThai.test.js` (C, gồm đồng thời và rollback), `hanhTrinh/<vaiTro>.test.js` (D), `ai-service/tests/test_maTranPhamViAi.py`, `frontend/e2e/<vaiTro>.spec.js` + job CI `e2e-ui`.
5. **Agent:** reviewer và qa-tester đọc `docs/kich-ban-kiem-thu/`, mỗi lượt một module × 5 vai trò hoặc một vai trò × mọi module, báo cáo theo mã kịch bản kèm độ phủ.

## Bước triển khai
| # | Bước | Trạng thái |
|---|---|---|
| 1 | Nhánh, `phanQuyen` metadata + `SAI_VAI_TRO`, quét router, ma trận 154 route, test | Xong (phần quét pass; phần HTTP cần DB) |
| 2 | Bộ tài liệu `docs/kich-ban-kiem-thu/` (mẫu đầy đủ NP, khung 12 module), lưu trữ ma trận 666 | Xong |
| 3 | Sửa `reviewer.md`, `qa-tester.md`, hook | Xong |
| 4 | Đổi nhãn khoản trừ kỷ luật (quyết định 6) | Xong |
| 5 | Lượt module: B/C/E từng module (13/13 module) | Xong |
| 6 | pytest phạm vi AI (`test_textToSql.py` + `AI.test.js`) | Xong |
| 7 | Hành trình D theo 5 vai trò (`backend/tests/hanhTrinh/`) | Xong |
| 8 | Playwright 5 spec + job CI (`frontend/e2e/*.spec.js`, `e2e-ui` chỉ PR) | Xong |
| 9 | Lượt chốt toàn project (Jest + Pytest + Playwright + lint/format/build) | Xong |

## Rủi ro
- Context agent: chỉ đọc file module được giao.
- Thời gian test tăng khoảng 30-60 giây; đăng nhập mỗi tài khoản một lần (rate-limit 10 lần/15 phút).
- Bọc `Router.prototype.use` phụ thuộc gói `router` 2.x; nâng cấp Express phải kiểm lại.
- Mục E về thuế/BH dễ đổi theo năm: ghi `CẦN XÁC MINH`, người dùng xác nhận.

# Kịch bản kiểm thử 5 vai trò (nguồn chuẩn cho reviewer và qa-tester)

Thiết kế và lý do: [docs/thiet-ke/kiem-thu-kich-ban-5-vai-tro.md](../thiet-ke/kiem-thu-kich-ban-5-vai-tro.md).
Thay thế dần [ma-tran-666-kich-ban-qa.md](../thiet-ke/ma-tran-666-kich-ban-qa.md) (đã chuyển sang lưu trữ).

## 0. Quy ước

**Mã kịch bản:** `<MODULE>-<LOAI>-<STT>`, ví dụ `NP-B-03`.
- Mã không bao giờ đánh lại. Kịch bản bỏ thì giữ dòng và đổi trạng thái thành `BO`.
- Mọi test Jest/pytest kiểm một kịch bản phải có mã trong tên: `test('[NP-B-03] quanLy duyệt đơn phòng khác → 404', ...)`, pytest dùng `ids=`. Nhờ đó tính được độ phủ bằng grep.

**Loại kịch bản:**

| Loại | Nội dung |
|---|---|
| A | Ma trận quyền: route × 5 vai trò + chưa đăng nhập. Nguồn máy đọc `backend/tests/maTran/maTranQuyen.js`, tự kiểm bởi `backend/tests/maTranQuyen.test.js` |
| B | Phạm vi dữ liệu / IDOR: cùng vai trò khác người, quanLy khác phòng, phòng ban con, cột nhạy cảm |
| C | Máy trạng thái và ca biên: chuyển sai trạng thái, đồng thời, rollback, dữ liệu sai, tháng đã chốt, token/khóa/mật khẩu tạm |
| D | Hành trình người dùng liên module theo từng vai trò |
| E | Đối chiếu nghiệp vụ thực tế: trích điều khoản luật, kết luận `KHOP` / `LECH` / `GIAN_LUOC` |
| F | Bất biến nghiệp vụ trên CSDL (SQL trả 0 dòng): [BB.md](BB.md) |
| G | Tính toán và số liệu, đối chiếu với bảng tính tay, ranh giới thời gian: [SL.md](SL.md) |
| H | Tình huống thực tế liên module (đổi tổ chức, xung đột lợi ích, nghỉ việc, thao tác ngược, đồng thời): [TH.md](TH.md) |
| I | Trải nghiệm và giao diện (heuristic, UAT/SUS, trạng thái lỗi/rỗng, responsive, accessibility): [UX.md](UX.md) |
| J | Chất lượng câu trả lời AI trên bộ câu hỏi vàng: [AIQ.md](AIQ.md) |
| K | Phi chức năng (hiệu năng, bảo mật, khả năng phục hồi): [PCN.md](PCN.md) |

**Trạng thái:** `CHUA_TEST` (chưa có test), `DAT` (có test pass trên DB dựng lại), `LOI` (code sai kỳ vọng; ghi file:dòng), `BO` (bỏ, ghi lý do).
Không bao giờ sửa kỳ vọng cho khớp code. Code lệch kỳ vọng thì là `LOI`; nếu kỳ vọng sai thì người dùng quyết định.

**Tác nhân:** tài khoản seed (`database/seed.sql`, mật khẩu `MatKhau@123`). Mọi tài khoản seed đều kèm vai trò `nhanVien`, nên quyền thực tế là hợp quyền các vai trò của tài khoản.
Trường hợp seed không có (tài khoản `nhanVienId = null`, mật khẩu tạm, trưởng phòng con) thì test tự tạo và tự dọn, không thêm vào seed.

**Quy tắc dữ liệu test:** tự tạo và tự dọn (MAX(id) + đặt lại AUTO_INCREMENT), dùng năm/tháng cô lập (từ 2031), mọi thay đổi tạm trên seed trả lại trong `finally`, pass trên DB vừa dựng bằng `npm run khoiTaoCsdl`, không đổi schema.

**403 do vai trò và 403 do phạm vi:** `phanQuyen` trả `maLoi: "SAI_VAI_TRO"`; 403 từ service (vượt phạm vi dữ liệu) không có mã này.

## 1. Mục lục và độ phủ

qa-tester cập nhật bảng này sau mỗi lượt (đếm theo trạng thái trong từng file module).

| Module | File | A (route) | B | C | D | E | Lượt gần nhất |
|---|---|---|---|---|---|---|---|
| Xác thực | [XT.md](XT.md) | 5/5 | 8/8 | 28/30 (2 BO) | 3/3 | 8/8 KET_LUAN | 2026-12-22 (`tests/kichBan/XT.test.js` + `hanhTrinh/`) |
| Tài khoản, nhật ký | [TK.md](TK.md) | 10/10 | 11/11 | 22/22 | 2/2 | 5/5 KET_LUAN | 2026-12-22 (`tests/kichBan/TK.test.js` + `hanhTrinh/`) |
| Cơ cấu tổ chức | [CC.md](CC.md) | 15/15 | 13/13 | 39/39 | 3/3 | 5/5 KET_LUAN | 2026-12-22 (`tests/kichBan/CC.test.js` + `hanhTrinh/`) |
| Nhân sự | [NS.md](NS.md) | 9/9 | 19/19 | 58/59 (C-44 và phần giao diện của 6 dòng chờ Playwright) | 4/4 | 9/9 KET_LUAN | 2026-12-22 (`tests/kichBan/NS.test.js` + `hanhTrinh/`) |
| Hợp đồng | [HD.md](HD.md) | 9/9 | 13/13 | 57/58 (C-39 và phần giao diện của C-28, C-40 chờ Playwright) | 2/2 | 13/13 KET_LUAN | 2026-12-22 (`tests/kichBan/HD.test.js` + `hanhTrinh/`) |
| Chấm công | [CCG.md](CCG.md) | 17/17 | 12/12 | 33/33 (L9, L13 thuần giao diện chờ Playwright) | 4/4 | 8/8 KET_LUAN | 2026-12-22 (`tests/kichBan/CCG.test.js` + `hanhTrinh/`) |
| Nghỉ phép | [NP.md](NP.md) | 16/16 | 16/16 | 22/22 | 4/4 | 4/8 | 2026-12-22 (`tests/kichBan/NP.test.js` + `hanhTrinh/`) |
| Lương | [LG.md](LG.md) | 14/14 | 11/11 | 27/27 (L1, L2, L4, L5 thuần giao diện chờ Playwright) | 3/3 | 9/9 KET_LUAN | 2026-12-22 (`tests/kichBan/LG.test.js`) |
| KPI | [KPI.md](KPI.md) | 25/25 | 11/11 | 19/19 (L4, L5 thuần giao diện chờ Playwright) | 2/2 | 6/6 KET_LUAN | 2026-12-22 (`tests/kichBan/KPI.test.js`) |
| Khen thưởng, kỷ luật | [KT.md](KT.md) | 15/15 | 9/9 | 12/12 (L3, L4 thuần giao diện chờ Playwright) | 2/2 | 5/5 KET_LUAN | 2026-12-22 (`tests/kichBan/KT.test.js`) |
| Danh mục | [DM.md](DM.md) | 3/3 | 3/3 | 4/4 | 1/1 | 1/1 KET_LUAN | 2026-12-22 (`tests/kichBan/DM.test.js`) |
| AI | [AI.md](AI.md) | 16/16 | 6/6 | 7/7 (L1, L2, L3 thuần giao diện chờ Playwright) | 2/2 | 3/3 KET_LUAN | 2026-12-22 (`tests/kichBan/AI.test.js` + `pytest`) |
| Giao diện | [UI.md](UI.md) | — | 3/3 | 3/3 | 1/1 | Không áp dụng | 2026-12-22 (`tests/kichBan/UI.test.js` + `frontend/e2e/*.spec.js`) |

**Loại mở rộng F–K** (nhánh `feature/kiem-thu-mo-rong`, mở 2026-12-23):

| Loại | File | Số kịch bản | DAT | Lượt gần nhất |
|---|---|---|---|---|
| F | [BB.md](BB.md) | 23 | 23 | 2026-12-23 (`tests/kichBan/BB.test.js`) |
| G | [SL.md](SL.md) | 22 | 22 | 2026-12-23 (`tests/kichBan/SL.test.js`) |
| H | [TH.md](TH.md) | 18 | 0 | chưa chạy |
| I | [UX.md](UX.md) | 16 | 0 | chưa chạy |
| J | [AIQ.md](AIQ.md) | 11 | 0 | chưa chạy |
| K | [PCN.md](PCN.md) | 14 | 0 | chưa chạy |

Số route loại A lấy từ `maTranQuyen.js` (tổng 154). Cột A = route đã có trong ma trận; test HTTP cho vai trò được phép trên route ghi nằm ở loại B/C.

## 2. Thứ tự chạy

1. **Lượt theo module** (mỗi lượt một module × 5 vai trò): XT/TK → CC → NS → HD → CCG → NP → LG → KPI → KT → DM → AI → UI.
   Mỗi lượt: reviewer rà B/C/E → Claude chính sửa lỗi nghiêm trọng/trung bình → qa-tester viết test B/C và cập nhật trạng thái.
2. **Lượt theo vai trò** (loại D, sau khi xong các module): nhanVien → quanLy → HR → giamDoc → Admin. Jest hành trình `backend/tests/hanhTrinh/<vaiTro>.test.js` + spec Playwright `frontend/e2e/<vaiTro>.spec.js`.
3. **Lượt mở rộng** (F → G → H → J → K → I): mỗi lượt một loại. Reviewer rà soát và rà soát → sửa lỗi → qa-tester viết test và cập nhật trạng thái.
4. **Lượt chốt**: reviewer + qa-tester toàn project.

## 3. Tiêu chí "đủ"

- `maTranQuyen.test.js` pass: 100% route có trong ma trận, quyền khớp, 401/403 đúng.
- 100% dòng A/B/C ở trạng thái `DAT`, test pass trên DB dựng lại (kể cả chạy `--randomize`).
- Mỗi vai trò có ít nhất 1 hành trình D bằng Jest và 1 spec Playwright pass.
- Mọi dòng F–K ở trạng thái `DAT` hoặc `BO` (có lý do); dòng I, J, K đánh giá thủ công phải có bằng chứng trong file kết quả.
- Mọi dòng E đã có kết luận; dòng `LECH` hoặc `GIAN_LUOC` được ghi vào "Hạn chế đã biết" trong `docs/progress.md`.

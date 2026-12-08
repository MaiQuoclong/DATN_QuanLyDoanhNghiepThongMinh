# Kiểm thử E2E qua API thật

Các script gọi API của backend **đang chạy** theo kịch bản `docs/thiet-ke/kich-ban-test-web.md` (F1–F10, mục 4 và "Demo luồng tháng trước"). Không chạy trong CI.

## Điều kiện
- MariaDB chạy, `backend/.env` đúng; backend chạy (`npm run dev`).
- Nhóm `troLyAi` (F8-F10) cần ai-service chạy với khóa LLM thật và đã lập chỉ mục (`npm run lapChiMuc`).
- Địa chỉ API: biến `E2E_BASE_URL` trong `backend/.env` (vd `http://localhost:5000`, tự thêm `/api/v1`); để trống thì dùng `http://localhost:${CONG}`.
- Mật khẩu tài khoản seed mặc định `MatKhau@123`, ghi đè bằng `E2E_MAT_KHAU`.

## Chạy
```bash
cd backend
npm run e2e                     # mọi nhóm, dựng lại CSDL trước mỗi nhóm và sau nhóm cuối
npm run e2e -- troLyAi luongThangTruoc # chỉ vài nhóm
npm run e2e -- --khongDungLai   # không dựng lại CSDL (kết quả phụ thuộc dữ liệu hiện có)
node scripts/e2e/loiAi.mjs tat   # mục 4: tat | khongKhoa | lechKhoa | bat — tắt/bật ai-service bằng tay trước mỗi chế độ
```
Mỗi dòng in `PASS`/`FAIL`; mã thoát 1 khi có FAIL, 2 khi không gọi được backend.

## Lưu ý
- Script **ghi dữ liệu thật** (tạo đơn, chốt công, lập lương, ký quyết định...). Chạy với `--khongDungLai` hoặc chạy lẻ từng file thì xong phải `npm run khoiTaoCsdl` lại.
- Dựng lại CSDL làm mất chỉ mục RAG trên giao diện cho tới khi lập lại; `chayTatCa` tự chạy `lapChiMucTatCa` trước nhóm `troLyAi` (cần ai-service đang chạy).

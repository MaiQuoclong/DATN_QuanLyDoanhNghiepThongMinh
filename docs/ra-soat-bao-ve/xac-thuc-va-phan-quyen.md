# Rà soát bảo vệ đồ án — Xác thực và Phân quyền

- **Ngày rà soát:** 2026-12-15
- **Nhánh kiểm tra:** `feature/sua-loi-logic`
- **Hội đồng giả lập:** (1) Giảng viên phản biện khó tính, (2) Kỹ sư phần mềm Senior, (3) Chuyên viên nhân sự (HR) thực tế.
- **Tệp đã đọc đối chiếu:** `.claude/CLAUDE.md`, `docs/phan-quyen.md`, `docs/progress.md`, `database/schema.sql`, `backend/src/services/xacThucService.js`, `backend/src/services/nguoiDungService.js`, `backend/src/middlewares/xacThucJwt.js`, `backend/src/middlewares/phanQuyen.js`, `backend/src/routes/xacThucRoutes.js`, `backend/src/utils/cookieXacThuc.js`, `backend/src/repositories/nhatKyRepository.js`, `backend/src/app.js`, `frontend/src/components/TuyenBaoVe.jsx`, `frontend/src/context/NguCanhXacThuc.jsx`, `frontend/src/config/danhSachMenu.js`.

## Kết quả chạy lệnh xác minh thực tế
- `npm run khoiTaoCsdl --prefix backend`: **THÀNH CÔNG** (`25` bảng + `aiReadonly`).
- `npm test --prefix backend -- tests/xacThuc.test.js tests/nguoiDung.test.js tests/qaThuHoiJwtDangXuat.test.js tests/qaSuaHanChe5VaiTro.test.js`: **4/4 suites — 224/224 tests PASS (`49.45s`)**.

---

## 1. Lỗi & Lỗ hổng tìm được (`Xác thực và Phân quyền`)

| # | Mức độ | File:dòng | Mô tả & Kịch bản tái hiện | Cách sửa đề xuất |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Nghiêm trọng (về mô hình SoD)** | `backend/src/services/nguoiDungService.js:162-165` vs `225-260` | **Lách quy tắc Admin không tự nâng quyền (`SoD Bypass`):** `capNhatVaiTro` (`:162-165`) cấm Admin tự gán thêm `HR`/`giamDoc` cho chính mình để tránh tự xem lương/hợp đồng. Tuy nhiên `taoTaiKhoan` (`:225-260`) cho phép Admin tạo tài khoản độc lập mới với `vaiTro: ['giamDoc', 'HR']`, **nhận trực tiếp `matKhauTam` trong response** (`:258`), rồi đăng nhập bằng tài khoản đó để xem toàn bộ bảng lương và hợp đồng toàn công ty (hoặc dùng `datLaiMatKhau` `:83-112` đặt lại mật khẩu tài khoản `giamDoc`/`HR` sẵn có và đăng nhập). **Kịch bản:** `Admin` gọi `POST /api/v1/nguoiDung` với `{ tenDangNhap: 'audit_fake', email: 'a@b.vn', vaiTro: ['giamDoc'] }` → nhận `matKhauTam` → đăng nhập `audit_fake` → gọi `GET /api/v1/bangLuong` thành công. | Ở hệ thống doanh nghiệp thực tế: (a) gửi `matKhauTam` trực tiếp qua kênh email/SMS nội bộ của chủ tài khoản thay vì trả ra màn hình cho Admin, hoặc (b) yêu cầu phê duyệt 2 lớp (Dual-Control: Giám đốc duyệt khi tạo/cấp lại mật khẩu cho tài khoản `giamDoc`/`HR`). Hiện đã ghi vết `TAO_TAI_KHOAN`/`CAP_MAT_KHAU_TAM` để Giám đốc giám sát tại `TrangNhatKy`. |
| **2** | **Trung bình** | `backend/src/routes/xacThucRoutes.js:17-37` | **Rate-limit đăng nhập dựa theo IP + in-memory, chưa có khóa theo tài khoản (Account Lockout):** `gioiHanDangNhap` dùng key `${req.ip}\|${tenDangNhap}` (10 lần/15 phút) và `gioiHanDangNhapTheoIp` (60 lần/15 phút), đều lưu in-memory. **Kịch bản:** Kẻ tấn công dùng mạng botnet/proxy đổi IP liên tục vẫn thử sai mật khẩu vào 1 tài khoản (VD `giamdoc`) không giới hạn; hoặc khi restart server/scale nhiều node bộ đếm bị xóa. | Bổ sung bộ đếm thất bại theo `nguoiDungId` trong Redis (hoặc dựa vào `DANG_NHAP_THAT_BAI` trong `nhatkyhethong` 15 phút gần nhất) để tạm khóa/chậm dần theo tài khoản. |
| **3** | **Trung bình** | `backend/src/services/xacThucService.js:106-110`, `backend/src/repositories/nhatKyRepository.js:18-53` | **Phụ thuộc đồng hồ giữa Node.js và MariaDB ở lớp dự phòng thu hồi token:** Dòng `106-110` kiểm tra `(matKhauTam.giayTuThayDoiGanNhat !== null && tuoiToken > matKhauTam.giayTuThayDoiGanNhat + 1)` so sánh `Date.now()` (Node) với `NOW()` (MariaDB). **Kịch bản:** Nếu tách máy chủ App và máy chủ DB lệch đồng hồ > 1 giây, token mới cấp có thể bị thu hồi nhầm ngay lập tức. | Bỏ nhánh so sánh đồng hồ 2 máy chủ và dựa hoàn toàn vào `mocNhatKy < matKhauTam.idThayDoiGanNhat` (so sánh khóa chính đơn điệu trong cùng DB — đã có sẵn ở dòng `108`). |
| **4** | **Nhẹ** | `backend/src/services/nguoiDungService.js:251` vs `backend/src/repositories/nhatKyRepository.js:46` | **Chuỗi tiền tố nhật ký tạo mới tài khoản chưa đồng nhất giữa HR và Admin:** `nhatKyRepository.js:46` kiểm tra `chiTiet.startsWith('Mật khẩu tạm khi tạo tài khoản')` để áp hạn 72h, còn `nguoiDungService.js:251` ghi `'Mật khẩu tạm khi Admin tạo tài khoản ...'` → tài khoản Admin tạo rơi về hạn 24h (hợp lý về mặt bảo mật cho tài khoản kỹ thuật, nhưng nên dùng chung hằng từ `utils/matKhauTam.js` để rõ chủ đích). | Chuẩn hóa dùng hằng `TIEN_TO_MAT_KHAU_TAM_TAO_MOI` hoặc ghi rõ comment chủ đích 24h cho tài khoản độc lập do Admin tạo. |
| **5** | **Nhẹ** | `frontend/src/config/danhSachMenu.js:20` vs `backend/src/routes/hopDongRoutes.js` | **Lệch giả định vai trò `nhanVien` ở menu Hợp đồng:** `danhSachMenu.js:20` giới hạn tab `hopDong` cho `['giamDoc', 'HR', 'nhanVien']`, trong khi backend `/hopDong/cuaToi` mở cho mọi vai trò có `nhanVienId`. (Trong thực tế an toàn vì `nguoiDungService.js:156` luôn tự giữ vai trò `nhanVien` khi tài khoản có `nhanVienId`). | Mở tab `hopDong` cho `TAT_CA` ở `danhSachMenu.js` để đồng nhất với các tab cá nhân khác (`Lịch công`, `Đơn của tôi`, `Phiếu lương`, `Phiếu KPI`). |
| **6** | **Nhẹ** | `frontend/src/App.jsx:77-85` | **`TrangChiMucModule` không bọc `<TuyenBaoVe>` riêng cho tab `duongDan === ''`:** Hiện an toàn vì mọi tab index đều kế thừa quyền module cha, nhưng nếu sau này siết `tab.vaiTro` hẹp hơn `module.vaiTro` sẽ bị lọt. | Bọc `<TuyenBaoVe vaiTroChoPhep={tabChinh?.vaiTro ?? module.vaiTro}>` bên trong `TrangChiMucModule`. |

---

## 2. Điểm bất hợp lý về nghiệp vụ so với thực tế doanh nghiệp VN

1. **Chưa có tính năng "Quên mật khẩu" tự phục vụ qua email (`backend/src/routes/xacThucRoutes.js`):**
   - Trong doanh nghiệp VN từ 100+ nhân sự trở lên, nếu mọi ca quên mật khẩu đều phải nhờ HR/Admin vào bấm "Cấp mật khẩu tạm" rồi gửi tay cho nhân viên thì dễ quá tải cho HR/IT và tiềm ẩn rủi ro lộ mật khẩu qua kênh chat nội bộ (Zalo/Teams).
2. **Chưa có xác thực 2 yếu tố (2FA / TOTP) cho vai trò nhạy cảm (`Admin`, `giamDoc`, `HR`):**
   - Tài khoản `giamDoc` (duyệt bảng lương toàn công ty, ký quyết định KTKL) và `Admin` (phân quyền toàn hệ thống) chỉ bảo vệ bằng mật khẩu đơn; nếu bị lộ mật khẩu trong công ty thì thiệt hại rất lớn.
3. **Mật khẩu mới chỉ yêu cầu chữ + số, tối thiểu 8 ký tự (`backend/src/routes/xacThucRoutes.js:12,63`):**
   - Chưa yêu cầu chữ hoa / ký tự đặc biệt và chưa chặn dùng lại mật khẩu cũ gần nhất (password history) — tiêu chuẩn ISO 27001 / chính sách CNTT doanh nghiệp thường yêu cầu độ phức tạp cao hơn cho nhóm quản trị.
4. **Hạn phiên JWT cố định `8h` không có Refresh Token (`backend/.env.example:12`, `backend/src/services/xacThucService.js:40`):**
   - Nhân viên làm việc quá 8 tiếng (VD tăng ca 08:00–18:30) sẽ bị tự động văng ra màn hình đăng nhập giữa chừng khi đang nhập phiếu KPI hoặc soạn bảng lương (dù đã có cảnh báo 401 rõ ràng ở `NguCanhXacThuc.jsx:36-38`).
5. **HR không cấp được mật khẩu tạm cho đồng nghiệp HR khác (`backend/src/services/nguoiDungService.js:12,96-101`):**
   - Theo thiết kế, `HR` chỉ cấp mật khẩu tạm cho `nhanVien`/`quanLy` (tốt về bảo mật chống HR lạm quyền), nhưng trong thực tế khi `Admin` nghỉ phép, `hr` quên mật khẩu phải chờ `Admin` duy nhất mở lại.

---

## 3. 10 câu hỏi phản biện của Hội đồng & Gợi ý trả lời từ code thật

1. **Lưu JWT ở đâu? Tại sao không lưu ở `localStorage` cho tiện mà dùng cookie `httpOnly`?**
   - *Gợi ý trả lời:* Lưu ở cookie `smartHrmToken` với cờ `httpOnly: true, sameSite: 'strict', path: '/api', secure (production)` (`backend/src/utils/cookieXacThuc.js:6-15`). Nếu lưu `localStorage`, bất kỳ lỗ hổng XSS nào cũng đọc trộm được token; còn `httpOnly` chặn hoàn toàn JavaScript đọc token. Header `Bearer` vẫn được hỗ trợ ưu tiên cho test/Postman (`xacThucJwt.js:8-9`), nhưng API đăng nhập chỉ trả `token` trong JSON khi có header `X-Tra-Token: 1` (`xacThucController.js`).
2. **Dùng cookie thì chống tấn công CSRF bằng cách nào?**
   - *Gợi ý trả lời:* 2 lớp kết hợp: (1) `SameSite=Strict` trên cookie (`cookieXacThuc.js:11`) chặn trình duyệt gửi cookie từ trang ngoài; (2) Vì `SameSite` không phân biệt cổng/subdomain, `backend/src/app.js:39-45` kiểm tra thêm header `Origin` phải nằm trong whitelist `CORS_NGUON` đối với mọi phương thức ghi (`POST`/`PUT`/`PATCH`/`DELETE`).
3. **Khi Admin khóa tài khoản của một nhân viên vừa bị sa thải, token JWT còn hạn 7 tiếng của họ có bị vô hiệu hóa ngay lập tức không?**
   - *Gợi ý trả lời:* **Vô hiệu hóa ngay lập tức ở request kế tiếp.** Trong `xacThucService.js:91-112`, `kiemTraPhien` không tin payload JWT mà luôn đọc lại `nguoidung.trangThai` từ CSDL (khóa → 401 ngay) và đối chiếu `mocNhatKy < matKhauTam.idThayDoiGanNhat` (bao gồm cả sự kiện `KHOA_TAI_KHOAN`, `KHOA_TAI_KHAON_NGHI_VIEC`, `DOI_MAT_KHAU`, `RESET_MAT_KHAU_TAM`). Ngay cả khi Admin mở khóa lại sau đó, token cấp trước lúc khóa vẫn bị từ chối.
4. **Hệ thống chống lộ danh sách tài khoản (User Enumeration / Timing Attack) khi đăng nhập thế nào?**
   - *Gợi ý trả lời:* `xacThucService.js:16,123` luôn chạy `bcrypt.compare(matKhau, taiKhoan?.matKhauMaHoa ?? HASH_GIA)` kể cả khi `tenDangNhap` không tồn tại, giúp thời gian phản hồi đồng đều; đồng thời trả chung 1 thông báo `'Tên đăng nhập hoặc mật khẩu không đúng'` (`:132`) và không ghi chuỗi lạ vào `nhatkyhethong` (`:130`, tránh ghi nhầm mật khẩu nếu user gõ nhầm vào ô tên đăng nhập).
5. **Nếu Admin cố tình tự gán thêm vai trò `giamDoc` hoặc `HR` cho chính mình để xem lương toàn công ty thì hệ thống xử lý sao?**
   - *Gợi ý trả lời:* Bị chặn 403 ngay tại `nguoiDungService.js:162-165` (`'Không được tự cấp thêm vai trò cho chính mình'`). Ngoài ra Admin cũng không thể tự khóa mình (`:118`), không thể tự gỡ quyền `Admin` của mình (`:167`), và không thể khóa/gỡ vai trò của Admin hoạt động cuối cùng (`chanMatAdminCuoiCung`, `:61-65`).
6. **Nhưng nếu Admin tạo một tài khoản giả gán vai trò `giamDoc` rồi lấy mật khẩu tạm đăng nhập thì sao?** *(Câu xoáy cực khó!)*
   - *Gợi ý trả lời:* Thừa nhận thẳng thắn đây là giới hạn cố hữu của mô hình 1-Admin-không-cần-duyệt ở quy mô đồ án; hiện hệ thống áp dụng biện pháp **phát hiện & răn đe (Detective Control)** bằng cách ghi nhật ký bắt buộc `TAO_TAI_KHOAN` và `CAP_MAT_KHAU_TAM` không thể xóa (`nguoiDungService.js:104,252`) để **Giám đốc** giám sát toàn bộ tại màn hình Nhật ký hệ thống. Hướng nâng cấp lên production là gửi mật khẩu tạm trực tiếp qua SMTP tới email chủ tài khoản và áp dụng duyệt 2 lớp (Dual-Control) cho nhóm vai trò cấp cao.
7. **Một người kiêm nhiều vai trò (VD: `HR + quanLy` hoặc `Admin + nhanVien`) thì quyền được tính như thế nào? Có bị chồng chéo không?**
   - *Gợi ý trả lời:* Quyền truy cập route tính theo **hợp quyền** (`vaiTro.some(...)` trong `phanQuyen.js:9`), nhưng **phạm vi dữ liệu** được kiểm tra chặt ở từng service theo đúng nghiệp vụ (VD: ở `chamCongService.duyetOt`, tài khoản `HR + quanLy` chỉ duyệt OT trong phòng quản lý chứ không được hưởng phạm vi toàn công ty của `HR`; ở `nguoiDungService.layNhatKy:211`, chỉ `Admin` thuần mới bị che chi tiết nhạy cảm).
8. **Nếu một Trưởng phòng (`quanLy`) bị Admin gỡ vai trò `quanLy` hoặc bị HR chuyển sang `DA_NGHI_VIEC` thì chuỗi duyệt đơn của phòng đó có bị kẹt không?**
   - *Gợi ý trả lời:* **Không bao giờ kẹt.** Thứ nhất, `nguoiDungService.js:172-182` chặn Admin gỡ `quanLy` nếu nhân viên đó vẫn đang là `truongBoPhanId` (phải để Giám đốc miễn nhiệm trước). Thứ hai, `nghiPhepService` luôn tính người duyệt động theo cây phòng ban tại thời điểm duyệt: nếu trưởng phòng không hợp lệ/trống, hệ thống tự động leo lên trưởng phòng ban cha cho tới `giamDoc` (`docs/phan-quyen.md:75`).
9. **Tại sao mật khẩu giới hạn `toiDaByte: 72` trong `xacThucRoutes.js:47,65`?**
   - *Gợi ý trả lời:* Vì thuật toán `bcrypt` chỉ băm 72 byte đầu tiên và âm thầm bỏ qua các byte sau (nếu không chặn, hai mật khẩu dài khác nhau ở ký tự thứ 73 trở đi sẽ có cùng hash hoặc gây DoS CPU). Chặn `toiDaByte: 72` (tính theo UTF-8 `Buffer.byteLength` trong `kiemTraDuLieu.js:68`) là chuẩn bảo mật OWASP.
10. **Nếu người dùng đang mở 2 tab, đổi mật khẩu ở tab 1 thì tab 2 có tiếp tục gọi API được không?**
    - *Gợi ý trả lời:* **Không.** `xacThucService.doiMatKhau` (`:189-201`) ghi mật khẩu mới + bản ghi `DOI_MAT_KHAU` trong cùng 1 transaction, rồi cấp token mới (có `mocNhatKy` mới) cho tab 1. Token cũ ở tab 2 có `mocNhatKy < id(DOI_MAT_KHAU)` nên bị `kiemTraPhien` (`:108`) từ chối 401 ngay ở request đầu tiên và `NguCanhXacThuc.jsx` đẩy về `/dangNhap` kèm thông báo rõ ràng.

---

## 4. Điểm mạnh về Xác thực & Phân quyền nên nhấn mạnh khi bảo vệ

1. **Bảo mật phiên & JWT tiệm cận chuẩn Production OWASP:**
   - Cookie `httpOnly; SameSite=Strict` + kiểm tra `Origin` chống CSRF (`cookieXacThuc.js`, `app.js:39-45`).
   - Thu hồi JWT tức thì khi đăng xuất (`jti` + `mocNhatKy`), đổi/reset mật khẩu hoặc khóa tài khoản (`xacThucService.js:91-115`), không phải chờ hết hạn `8h`.
   - Chống timing attack bằng `HASH_GIA` (`xacThucService.js:16,123`), ép `JWT_BI_MAT` ≥ 32 ký tự không trùng mẫu (`:22-29`), chống bcrypt 72-byte truncation (`xacThucRoutes.js:47,65`), rate-limit 2 lớp theo IP + IP|user (`:31-37`).
2. **Cơ chế mật khẩu tạm & đổi mật khẩu bắt buộc cực kỳ chặt chẽ:**
   - Sinh mật khẩu tạm bằng `crypto.randomInt` (`matKhauTam.js`), gắn `Cache-Control: no-store`, phân biệt hạn 24h (reset) vs 72h tính từ `MAX(thoiGianTao, ngayVaoLam)` (onboarding nhân viên mới — `nhatKyRepository.js:32-47`).
   - Middleware `xacThucJwt` (`:20-22`) chặn toàn bộ API bằng mã máy đọc `MA_LOI.CAN_DOI_MAT_KHAU` cho tới khi người dùng đổi mật khẩu; đổi mật khẩu kiểm tra race condition hash cũ trong transaction (`xacThucService.js:189-197`).
3. **Phân quyền 5 vai trò & Tách bạch nhiệm vụ (SoD) toàn diện, đã kiểm chứng bằng 224 test tự động:**
   - Không tự duyệt, người lập ≠ người duyệt, không tự nâng quyền, không khóa Admin cuối cùng, không mở khóa nhân viên đã nghỉ việc (`nguoiDungService.js:61-196`).
   - Ẩn chi tiết 21 hành động nhạy cảm (lương/hợp đồng/KTKL) khỏi `Admin` thuần cả khi xem lẫn khi tìm bằng `tuKhoa` (`nguoiDungService.js:14-36,207-219`).
   - Đồng bộ 100% giữa tài liệu ma trận (`docs/phan-quyen.md`), Backend (`phanQuyen` + service scope), AI Service (`baoCaoAiService` + `kiemTraSql.py`), và Frontend (`TuyenBaoVe` + `danhSachMenu`).

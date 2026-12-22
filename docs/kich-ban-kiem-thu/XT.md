# XT: Xác thực, phiên, mật khẩu tạm

Route: `/sucKhoe, /xacThuc`. Ánh xạ ma trận 666 cũ: M1 (KB-001..070, phần xác thực).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`; dòng E dùng `KET_LUAN` (đã có kết luận, không cần test tự động).
Kịch bản do reviewer soạn 2026-12-22, kỳ vọng theo `docs/phan-quyen.md` và OWASP ASVS, không theo code. Tài khoản seed: `admin` (Admin duy nhất), `giamdoc`/`giamdoc2`, `quanly`/`quanly2`, `hr`/`hr2`, `nhanvien`..`nhanvien4`, `nhanvien5` (KHOA, DA_NGHI_VIEC). Mật khẩu `MatKhau@123`.
Test: `backend/tests/kichBan/XT.test.js` (tiện ích chung `kichBan/troGiupTaiKhoan.js`), lượt qa-tester 2026-12-22.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (dòng `XT-A-01..05`), test `backend/tests/maTranQuyen.test.js`.

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân | Tiền điều kiện | Thao tác | Kỳ vọng | Căn cứ (code) | Test | Trạng thái |
|---|---|---|---|---|---|---|---|
| XT-B-01 | cả 5 vai trò | đã đăng nhập | GET /xacThuc/toi | 200, chỉ thông tin của chính mình (id từ token), không có `matKhauMaHoa` | `nguoiDungRepository.js:24-34` | XT.test.js › [XT-B-01] (5 vai trò) | DAT |
| XT-B-02 | cả 5 | đăng nhập / đổi mật khẩu thành công | POST /dangNhap, /doiMatKhau không kèm `X-Tra-Token` | body không có `token`, `matKhauMaHoa`; cookie httpOnly | `xacThucController.js:7-11` | XT.test.js › [XT-B-02] | DAT |
| XT-B-03 | nhanvien | body `{nguoiDungId: 1}` | POST /doiMatKhau | chỉ đổi mật khẩu của chính mình; Admin không bị đổi | `xacThucController.js:27` | XT.test.js › [XT-B-03] | DAT |
| XT-B-04 | nhanvien | nhanvien2 cũng đang đăng nhập | POST /dangXuat bằng token nhanvien | chỉ thu hồi jti của token đã xác thực; token nhanvien2 vẫn dùng được | `xacThucJwt.js:8-9` | XT.test.js › [XT-B-04] | DAT |
| XT-B-05 | nhanvien | admin khóa nhanvien sau khi đăng nhập | gọi API bất kỳ bằng token cũ | 401 "Tài khoản đã bị khóa" | `xacThucService.js:105-107` | XT.test.js › [XT-B-05] | DAT |
| XT-B-06 | nhanvien | bị khóa rồi được mở khóa | dùng token cấp trước khi khóa | 401 (thu hồi vĩnh viễn) | `nhatKyRepository.js:24,28` | XT.test.js › [XT-B-06] | DAT |
| XT-B-07 | quanly | hr cấp mật khẩu tạm cho quanly | quanly dùng token cũ | 401 "Mật khẩu đã thay đổi" | phan-quyen QT9; `xacThucService.js:114-116` | XT.test.js › [XT-B-07] | DAT |
| XT-B-08 | nhanvien (tài khoản tạm) | gỡ hết hoặc đổi vai trò giữa phiên | gọi API của vai trò cũ | quyền đổi ngay ở request kế tiếp | phan-quyen QT3; `xacThucService.js:99-101` | XT.test.js › [XT-B-08] | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân | Tiền điều kiện | Thao tác | Kỳ vọng | Căn cứ (code) | Test | Trạng thái |
|---|---|---|---|---|---|---|---|
| XT-C-01 | ẩn danh | tên tồn tại, sai mật khẩu | POST /dangNhap | 401 "Tên đăng nhập hoặc mật khẩu không đúng"; ghi `DANG_NHAP_THAT_BAI` kèm IP | `xacThucService.js:143-153` | XT.test.js › [XT-C-01] | DAT |
| XT-C-02 | ẩn danh | tên không tồn tại | POST /dangNhap | 401 cùng câu với XT-C-01; không ghi chuỗi nhập vào chiTiet | ASVS V3/V7.1.1 | XT.test.js › [XT-C-02] | DAT |
| XT-C-03 | nhanvien5 | tài khoản KHOA | đăng nhập đúng mật khẩu | 403 "đã bị khóa"; ghi `DANG_NHAP_BI_KHOA` | `xacThucService.js:154-157` | XT.test.js › [XT-C-03] | DAT |
| XT-C-04 | ẩn danh |  | đăng nhập bằng email thay tên | 200 | `nguoiDungRepository.js:8` | XT.test.js › [XT-C-04] | DAT |
| XT-C-05 | ẩn danh |  | `matKhau` > 72 byte / thiếu trường | 400 qua middleware lỗi | `xacThucRoutes.js:45-48` | XT.test.js › [XT-C-05] | DAT |
| XT-C-06 | ẩn danh | sai 10 lần/15 phút (`BAT_KHOA_TAM_DANG_NHAP=1`) | lần 11 kể cả đúng mật khẩu | 429; ghi `DANG_NHAP_TAM_KHOA` đúng 1 lần mỗi đợt | ASVS V2.2.1 | XT.test.js › [XT-C-06] | DAT |
| XT-C-07 | ẩn danh | tên tồn tại bị khóa tạm vs tên không tồn tại | POST /dangNhap nhiều lần | câu 429 giống hệt câu của bộ giới hạn theo IP, không lộ tài khoản tồn tại (đã sửa 2026-12-22) | `xacThucService.js` dangNhap | XT.test.js › [XT-C-07] | DAT |
| XT-C-08 | ẩn danh | 61 request sai từ 1 IP | POST /dangNhap | 429 bộ giới hạn theo IP (bị tắt khi NODE_ENV=test, xem Hạn chế đã biết) | `xacThucRoutes.js:31` | (không có) | BO (express-rate-limit `skip` khi NODE_ENV=test, `xacThucRoutes.js:25`; kiểm bằng tay/Playwright) |
| XT-C-09 | quanly | hr cấp mật khẩu tạm, chưa đổi | đăng nhập rồi GET /nhanVien | đăng nhập 200 `batBuocDoiMatKhau: true`; API khác 403 `CAN_DOI_MAT_KHAU`; /toi, /doiMatKhau, /dangXuat vẫn dùng được | phan-quyen QT9 | XT.test.js › [XT-C-09] (2 test) | DAT |
| XT-C-10 | quanly | mật khẩu tạm cấp lại đã quá 24h | đăng nhập / dùng token | 401 "quá 24 giờ"; ghi `DANG_NHAP_MAT_KHAU_TAM_HET_HAN` | phan-quyen QT9 | XT.test.js › [XT-C-10] | DAT |
| XT-C-11 | NV mới do hr tạo | `ngayVaoLam` = hôm nay, quá 72h | đăng nhập | 401 "quá 72 giờ" | `nhatKyRepository.js:33-47` | XT.test.js › [XT-C-11] (hết hạn + đối chứng tính từ ngày vào làm) | DAT |
| XT-C-12 | NV mới do hr tạo | `ngayVaoLam` = hôm nay + 120 ngày, mật khẩu tạm cấp 8 ngày trước | đăng nhập | 401 hết hạn: mật khẩu tạm sống tối đa 7 ngày kể từ lúc cấp (đã sửa 2026-12-22) | ASVS V2.3.1; `nhatKyRepository.js` | XT.test.js › [XT-C-12] (8 ngày 401 + đối chứng 6 ngày 200) | DAT |
| XT-C-13 | tài khoản Admin tạo độc lập | quá 24h | đăng nhập | 401 hạn 24h (không áp 72h) | `matKhauTam.js:26-27` | XT.test.js › [XT-C-13] | DAT |
| XT-C-14 | nhanvien |  | /doiMatKhau mật khẩu cũ sai | 400; không ghi `DOI_MAT_KHAU` | `xacThucService.js:200-202` | XT.test.js › [XT-C-14] | DAT |
| XT-C-15 | nhanvien |  | mật khẩu mới 7 ký tự / chỉ chữ / chỉ số | 400 | phan-quyen (≥8, chữ+số) | XT.test.js › [XT-C-15] (3 ca) | DAT |
| XT-C-16 | nhanvien |  | mật khẩu mới trùng hiện tại | 400 | `xacThucService.js:203-205` | XT.test.js › [XT-C-16] | DAT |
| XT-C-17 | nhanvien | đổi thành công | dùng token cũ; token mới | cũ 401; mới 200; `DOI_MAT_KHAU` cùng transaction | ASVS V3.3.3 | XT.test.js › [XT-C-17] | DAT |
| XT-C-18 | nhanvien | 2 phiên | 2 POST /doiMatKhau đồng thời | một 200, một 409 | `xacThucService.js:212-218` | XT.test.js › [XT-C-18] (gọi service đồng thời) | DAT |
| XT-C-19 | nhanvien | admin khóa trong lúc đổi | /doiMatKhau | 401, mật khẩu không đổi | `xacThucService.js:212-215` | XT.test.js › [XT-C-19] | DAT |
| XT-C-20 | nhanvien | sai mật khẩu cũ 10 lần | lần 11 /doiMatKhau | 429 (bị tắt khi NODE_ENV=test) | `xacThucRoutes.js:39,57` | (không có) | BO (express-rate-limit `skip` khi NODE_ENV=test, `xacThucRoutes.js:25`) |
| XT-C-21 | nhanvien | đã đăng xuất | dùng lại token | 401 "Phiên đã đăng xuất"; ghi `DANG_XUAT maPhien=<jti>`; phiên khác vẫn sống | ASVS V3.3.1 | XT.test.js › [XT-C-21] | DAT |
| XT-C-22 | ẩn danh | token hỏng / đã thu hồi | POST /dangXuat | 200, xóa cookie, không ghi nhật ký | `xacThucController.js:32-35` | XT.test.js › [XT-C-22] | DAT |
| XT-C-23 |  | token hết hạn | GET /toi | 401 "Phiên đăng nhập đã hết hạn" | `xacThucService.js:82-84` | XT.test.js › [XT-C-23] | DAT |
| XT-C-24 |  | token ký sai bí mật / `alg: none` / HS512 | GET /toi | 401 "Token không hợp lệ" | ASVS V3.5.3 | XT.test.js › [XT-C-24] (3 ca) | DAT |
| XT-C-25 |  | chữ ký đúng nhưng thiếu `jti`/`mocNhatKy`, `nguoiDungId` không phải số | GET /toi | 401 | `xacThucService.js:92-98` | XT.test.js › [XT-C-25] (4 ca + đối chứng) | DAT |
| XT-C-26 |  | không token / cookie sai định dạng | GET /toi | 401 "Bạn chưa đăng nhập" | `cookieXacThuc.js:28-39` | XT.test.js › [XT-C-26] (+ đối chứng cookie hợp lệ) | DAT |
| XT-C-27 | trình duyệt | `Origin: http://evil.local` | POST /xacThuc/dangXuat, POST /nguoiDung/5/khoa | 403 "Nguồn gửi yêu cầu không được phép" | `app.js:39-45` | XT.test.js › [XT-C-27] | DAT |
| XT-C-28 |  | đăng nhập thành công | xem `Set-Cookie` | HttpOnly; SameSite=Strict; Path=/api; Secure khi production; Max-Age = hạn token; `Cache-Control: no-store` | ASVS V3.4.1-3 | XT.test.js › [XT-C-28] (Secure chỉ kiểm vắng mặt ở NODE_ENV=test) | DAT |
| XT-C-29 | tài khoản không vai trò (tự tạo) |  | đăng nhập | 403 "chưa được gán vai trò"; không cấp token | `xacThucService.js:169-172` | XT.test.js › [XT-C-29] | DAT |
| XT-C-30 | ẩn danh |  | GET /sucKhoe | 200, không lộ cấu hình hay chi tiết CSDL | `routes/index.js` | XT.test.js › [XT-C-30] | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| XT-D-01 | HR → nhanVien mới | hr tạo NV (nhận `matKhauTam`) → người mới đăng nhập → bị ép sang /doiMatKhau → API khác 403 `CAN_DOI_MAT_KHAU` → đổi → chấm công, nghỉ phép | `hanhTrinh/nhanVien.test.js › [XT-D-01]` | DAT |
| XT-D-02 | Admin → nhanVien | nhanvien đang dùng → admin khóa → request kế 401 → đăng nhập lại 403 → admin mở khóa → đăng nhập 200, token cũ vẫn 401 | `hanhTrinh/Admin.test.js › [XT-D-02]` | DAT |
| XT-D-03 | HR → quanLy | hr cấp mật khẩu tạm → phiên cũ của quanly bị đá → đăng nhập mật khẩu tạm → đổi → đăng xuất → token vừa dùng 401 | `hanhTrinh/quanLy.test.js › [XT-D-03]` | DAT |

## E. Đối chiếu nghiệp vụ thực tế
| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code | Kết luận | Test | Trạng thái |
|---|---|---|---|---|---|
| XT-E-01 | OWASP ASVS 4.0.3 V2.4.1/V2.4.4: bcrypt, work factor ≥ 10 | `SO_VONG_BAM = 10` | KHOP (mức tối thiểu) | | KET_LUAN |
| XT-E-02 | ASVS V2.1.1 (≥ 12 ký tự), V2.1.9 (không ép thành phần), V2.1.7 (chặn mật khẩu đã lộ); NIST 800-63B chấp nhận ≥ 8 | ≥ 8 ký tự, bắt buộc chữ + số, không kiểm mật khẩu đã lộ | GIAN_LUOC (so với ASVS L2) | | KET_LUAN |
| XT-E-03 | ASVS V2.3.1: mật khẩu khởi tạo ngẫu nhiên an toàn, hết hạn sau thời gian ngắn | 10 ký tự `crypto.randomInt`; 24h; NV mới 72h, tối đa 7 ngày từ lúc cấp | KHOP (sau sửa 2026-12-22) | | KET_LUAN |
| XT-E-04 | ASVS V3.3.1, V3.3.3, V3.4: thu hồi phiên, cờ cookie | thu hồi theo jti + `mocNhatKy`; HttpOnly/Strict/Secure | KHOP | | KET_LUAN |
| XT-E-05 | ASVS V3.3.2: hết phiên khi không hoạt động | chỉ hạn tuyệt đối 8h | GIAN_LUOC | | KET_LUAN |
| XT-E-06 | ASVS V2.2.3: thông báo khi đổi/đặt lại thông tin xác thực | không gửi thông báo | GIAN_LUOC | | KET_LUAN |
| XT-E-07 | Luật An toàn thông tin mạng 86/2015/QH13, NĐ 85/2016, TT 12/2022/TT-BTTTT: xác thực, giới hạn đăng nhập sai, nhật ký truy cập (CẦN XÁC MINH điều khoản, cấp độ) | khóa tạm 10 lần/15 phút; nhật ký `DANG_NHAP*` kèm IP | KHOP (CẦN XÁC MINH) | | KET_LUAN |
| XT-E-08 | Luật An ninh mạng 24/2018/QH14: nghĩa vụ bảo vệ hệ thống thông tin (CẦN XÁC MINH điều cụ thể) | các biện pháp ở E-04, E-07 | KHOP (CẦN XÁC MINH) | | KET_LUAN |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| XT-C-31 | Kẽ hở mốc thu hồi: khóa tài khoản đúng lúc giữa kiểm tra trạng thái và `kyToken` thì token còn hiệu lực sau khi mở khóa (`xacThucService.js:43,154-178`), xác suất thấp | reviewer | 2026-12-22 |
| XT-G-01 | Gợi ý UX: thông báo bị đá ra chung chung (`NguCanhXacThuc.jsx:36`); trang đổi mật khẩu luôn nói 72h (`TrangDoiMatKhau.jsx:51`); comment `goiApi.js:39` lệch hành vi | reviewer | 2026-12-22 |
| XT-C-32 | Ở NODE_ENV=test tên không tồn tại luôn trả 401 dù đã sai 10 lần, còn tên tồn tại trả 429: chỉ production (bộ giới hạn IP + tên) mới đồng nhất 429. Cần kiểm bằng Playwright/thủ công trên môi trường production-like (nối với XT-C-08) | qa-tester | 2026-12-22 |
| XT-C-33 | Đăng xuất 2 lần bằng cùng token (bấm hai lần): lần 2 vẫn 200, xóa cookie, không ghi thêm `DANG_XUAT` (đã kiểm trong XT-C-22) | qa-tester | 2026-12-22 |

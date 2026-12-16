# Rà soát nghiệp vụ — Module Xác thực & Phân quyền (Lần 2)

> **Phạm vi kiểm tra:** `backend/src/routes/xacThucRoutes.js`, `backend/src/routes/nguoiDungRoutes.js`, `backend/src/middlewares/xacThucJwt.js`, `backend/src/middlewares/phanQuyen.js`, `backend/src/services/xacThucService.js`, `backend/src/services/nguoiDungService.js`, `backend/src/repositories/nguoiDungRepository.js`, `backend/src/repositories/nhatKyRepository.js`, `backend/src/repositories/phongBanRepository.js`, `backend/src/app.js`.
> **Nguyên tắc:** Chỉ đọc, không sửa code. Bỏ qua các lỗi đã ghi trong `docs/ra-soat-bao-ve/xac-thuc-va-phan-quyen.md` (C2.1–C2.5) và `docs/progress.md`. Mọi lỗi dưới đây đều đã tự kiểm chứng tái hiện được trực tiếp trên code hiện tại.

---

## 1. Bảng chuyển trạng thái (rút trực tiếp từ code)

### 1.1. Trạng thái tài khoản (`nguoidung.trangThai`)

| Từ | Đến | Ai được làm | Điều kiện (theo code) | Bảng bị ảnh hưởng |
|---|---|---|---|---|
| *(chưa có)* | `DANG_HOAT_DONG` (độc lập, `nhanVienId = NULL`) | `Admin` (`POST /nguoiDung`) | `tenDangNhap` khớp `/^[a-zA-Z0-9._-]{3,50}$/`, `email` hợp lệ & không trùng; `vaiTro` khác rỗng và **không chứa** `giamDoc`/`HR` (C2.1 SoD); sinh mật khẩu tạm | `nguoidung`, `nguoidungvaitro`, `nhatkyhethong` (`RESET_MAT_KHAU_TAM`, `TAO_TAI_KHOAN`) |
| *(chưa có)* | `DANG_HOAT_DONG` (gắn hồ sơ NV) | `HR` (`POST /nhanVien`) | Tạo cùng hồ sơ nhân viên; mặc định gán vai trò `nhanVien`; mật khẩu tạm hạn 72h kể từ `MAX(thoiGianTao, ngayVaoLam)` | `nguoidung`, `nguoidungvaitro`, `nhanvien`, `nhatkyhethong` |
| `DANG_HOAT_DONG` | `KHOA` | `Admin` (`PATCH /nguoiDung/:id/khoa`) | Không tự khóa mình (`nguoiDungService.js:120`); nếu đích có `Admin` thì phải còn `>= 2` Admin đang hoạt động (`:125`) | `nguoidung`, `nhatkyhethong` (`KHOA_TAI_KHOAN` — đồng thời là mốc thu hồi mọi JWT cũ) |
| `DANG_HOAT_DONG` | `KHOA` (gián tiếp) | `HR` (`PATCH /nhanVien/:id/trangThai` → `DA_NGHI_VIEC`) | Khi chuyển nhân viên sang `DA_NGHI_VIEC`, tài khoản gắn liền bị khóa cùng transaction (nếu không phải Admin cuối cùng) | `nhanvien`, `nguoidung`, `nhatkyhethong` |
| `KHOA` | `DANG_HOAT_DONG` | `Admin` (`PATCH /nguoiDung/:id/moKhoa`) | Không tự mở khóa mình (`:134`); tài khoản phải đang `KHOA` (`:137`); nếu gắn hồ sơ thì `trangThaiLamViec !== 'DA_NGHI_VIEC'` (`:139`) | `nguoidung`, `nhatkyhethong` (`MO_KHOA_TAI_KHOAN`) |
| `KHOA` | `DANG_HOAT_DONG` (gián tiếp) | `HR` (`PATCH /nhanVien/:id/trangThai` → `DANG_LAM_VIEC` / `THU_VIEC`) | Khi tái tuyển nhân viên `DA_NGHI_VIEC`, chỉ tự mở khóa nếu lần khóa gần nhất **không phải** do Admin khóa tay (`KHOA_TAI_KHOAN`) | `nhanvien`, `nguoidung`, `nhatkyhethong` |

### 1.2. Vòng đời mật khẩu tạm & phiên JWT (suy ra từ `nhatkyhethong`)

| Từ | Đến | Ai được làm | Điều kiện (theo code) | Bảng bị ảnh hưởng |
|---|---|---|---|---|
| Mật khẩu bình thường | `batBuocDoiMatKhau = true` (mật khẩu tạm, hạn 24h) | `Admin` (mọi TK), `HR` (chỉ TK không có `Admin`/`giamDoc`/`HR`) (`POST /nguoiDung/:id/datLaiMatKhau`) | Không tự cấp cho mình (`:86`); `trangThai !== 'KHOA'` (`:92`); `trangThaiLamViec !== 'DA_NGHI_VIEC'` (`:95`) | `nguoidung.matKhauMaHoa`, `nhatkyhethong` (`RESET_MAT_KHAU_TAM`, `CAP_MAT_KHAU_TAM`) — thu hồi toàn bộ JWT cũ theo `mocNhatKy` |
| `batBuocDoiMatKhau = true` (còn hạn) | Mật khẩu bình thường | Chính chủ (`POST /xacThuc/doiMatKhau`) | `matKhauCu` đúng, `matKhauMoi !== matKhauCu`, đạt chuẩn mạnh; `matKhauMaHoa` không đổi trong lúc bcrypt (`xacThucService.js:212`). Trong lúc `batBuocDoiMatKhau = true`, `xacThucJwt.js` chỉ cho phép gọi `/xacThuc/*` | `nguoidung.matKhauMaHoa`, `nhatkyhethong` (`DOI_MAT_KHAU`) — thu hồi JWT cũ, cấp JWT mới |
| `batBuocDoiMatKhau = true` (quá 24h hoặc 72h tạo mới) | Hết hạn (bị chặn `401`) | Hệ thống tự tính theo thời gian (`xacThucService.js:61-73`) | `giayTroiQua > hanGiay` → từ chối đăng nhập và thu hồi phiên; phải chờ HR/Admin cấp lại mật khẩu tạm | `nhatkyhethong` (`DANG_NHAP_MAT_KHAU_TAM_HET_HAN` khi thử đăng nhập) |
| Phiên JWT hợp lệ | Phiên bị thu hồi (`401`) | Chính chủ (`POST /xacThuc/dangXuat`) hoặc gián tiếp khi đổi/reset mật khẩu, khóa TK | `dangXuat` ghi `DANG_XUAT` kèm `jti` (`xacThucService.js:226`); đổi/reset/khóa nâng `idThayDoiGanNhat > token.mocNhatKy` (`:114`) | `nhatkyhethong` (`DANG_XUAT` / `DOI_MAT_KHAU` / `RESET_MAT_KHAU_TAM` / `KHOA_TAI_KHOAN`) |
| Đăng nhập bình thường | Khóa tạm 15 phút (`429`) | Hệ thống tự động (`xacThucService.js:128-142`) | `demDangNhapThatBaiGanDay >= 10` trong 15 phút (khi `NODE_ENV !== 'test'` hoặc `BAT_KHOA_TAM_DANG_NHAP=1`) | `nhatkyhethong` (`DANG_NHAP_THAT_BAI`, `DANG_NHAP_TAM_KHOA`) |

### 1.3. Phân quyền vai trò (`nguoidungvaitro`)

| Từ | Đến | Ai được làm | Điều kiện (theo code) | Bảng bị ảnh hưởng |
|---|---|---|---|---|
| Tập `vaiTroCu` | Tập `vaiTroMoi` | `Admin` (`PUT /nguoiDung/:id/vaiTro`) | Hợp lệ trong 5 mã vai trò; nếu có `nhanVienId` tự động giữ `nhanVien`; không tự cấp thêm vai trò cho mình (`:165`); không tự gỡ `Admin` của mình (`:177`); không làm mất Admin cuối cùng (`:178`); không gán `giamDoc`/`HR` cho TK độc lập (`:170`); không gỡ cả `quanLy` lẫn `giamDoc` khi đang làm trưởng bộ phận (`:182-192`) | `nguoidungvaitro`, `nhatkyhethong` (`PHAN_QUYEN`, và `DUOC_PHAN_QUYEN` nếu có thêm/gỡ `quanLy`) |

### 1.4. Các thao tác không hoàn tác được (hoặc khó đảo ngược)
- **`taoTaiKhoan` (`POST /nguoiDung`):** Không có API xóa tài khoản; tạo nhầm chỉ có thể `khoaTaiKhoan` (giữ `tenDangNhap` và `email` chiếm chỗ vĩnh viễn trừ khi Admin sửa `email` sang giá trị khác).
- **`datLaiMatKhau` (`POST /nguoiDung/:id/datLaiMatKhau`):** Ghi đè ngay `matKhauMaHoa` và thu hồi mọi phiên đang đăng nhập của người nhận; mật khẩu tạm chỉ trả về 1 lần trong response, nếu Admin/HR đóng hộp thoại mà chưa kịp gửi thì phải cấp lại lần nữa.

---

## 2. Lỗi mới phát hiện (đã tự kiểm chứng trên code, chưa có trong đợt 1)

### Lỗi 1 — `Trung bình` | `backend/src/services/nguoiDungService.js:236, 259-262`
- **Kịch bản với số liệu cụ thể:**
  Trong CSDL đã có tài khoản `{ id: 1, tenDangNhap: 'admin', email: 'admin@congty.vn' }`. Admin gọi `POST /api/v1/nguoiDung` với payload `{ tenDangNhap: 'Admin', email: 'kythuat.moi@congty.vn', vaiTro: ['Admin'] }`.
  1. Dòng 236 chỉ gọi `body.tenDangNhap.trim()` (không `.toLowerCase()` như luồng tạo nhân viên ở `nhanVienService.js:250`), nên `tenDangNhap = 'Admin'`.
  2. Dòng 259 gọi `timTheoTenHoacEmail('Admin', 'kythuat.moi@congty.vn')` → MariaDB collation `utf8mb4_general_ci` so sánh không phân biệt hoa thường nên trả về bản ghi `{ tenDangNhap: 'admin', email: 'admin@congty.vn' }`.
  3. Dòng 261 kiểm tra `trung.tenDangNhap === tenDangNhap` (`'admin' === 'Admin'` → `false`) → ném **`409: "Email đã được sử dụng"`** dù email `kythuat.moi@congty.vn` hoàn toàn chưa tồn tại!
  4. Ngoài ra, dòng 232 cho phép dấu gạch ngang `-` (`TEN_DANG_NHAP_HOP_LE = /^[a-zA-Z0-9._-]{3,50}$/`), lệch với quy tắc tạo tài khoản kèm hồ sơ ở `nhanVienRoutes.js` (chỉ cho `a-z0-9._`).
- **Đúng ra phải thế nào:** Chuẩn hóa `tenDangNhap` về chữ thường khi tạo tài khoản (đồng bộ với `nhanVienService.js`) và so sánh không phân biệt hoa thường để trả đúng thông báo `409: "Tên đăng nhập đã tồn tại"`.
- **Cách sửa không đổi schema:**
  - Tại `nguoiDungService.js:236`: đổi thành `body.tenDangNhap.trim().toLowerCase()`.
  - Tại `nguoiDungService.js:261`: đổi thành `trung.tenDangNhap.toLowerCase() === tenDangNhap ? 'Tên đăng nhập đã tồn tại' : 'Email đã được sử dụng'`.

### Lỗi 2 — `Trung bình` | `backend/src/repositories/phongBanRepository.js:25-30` (lệch với `nguoiDungService.js:182-183` & `coCauToChucService.js:206`)
- **Kịch bản với số liệu cụ thể:**
  Giám đốc `giamdoc2` (`nhanVienId = 20`, `vaiTro = ['giamDoc', 'nhanVien']`, không có `quanLy`) được bổ nhiệm làm `truongBoPhanId` của `Phòng Kinh doanh (id = 5)` — `coCauToChucService.js:206` cố ý không gán thêm `quanLy` vì đã có `giamDoc`, và `nguoiDungService.js:182-183` cũng cho phép Admin gỡ `quanLy` của một trưởng bộ phận nếu người đó vẫn giữ vai trò `giamDoc`.
  Tuy nhiên, `phongBanRepository.js:25-30` (`layCayPhongBan`) tính cờ `truongCoQuanLy` chỉ kiểm tra `AND vt.maVaiTro = 'quanLy'` (bỏ qua `'giamDoc'`).
  Khi nhân viên `NV0010` thuộc `Phòng Kinh doanh` tạo đơn nghỉ phép 2 ngày, `xacDinhNguoiDuyet` (`nghiPhepService.js`) thấy `truongCoQuanLy = false` nên **bỏ qua `giamdoc2` ở bước trưởng bộ phận** và đẩy thẳng lên cấp `GIAM_DOC` chung (`Ban Giám đốc`), làm sai vai trò người duyệt (`capDuyet = 'GIAM_DOC'` thay vì `'TRUONG_BO_PHAN'`) và sai hiển thị người duyệt cụ thể trên đơn.
- **Đúng ra phải thế nào:** Khi trưởng bộ phận mang vai trò `quanLy` **hoặc** `giamDoc` và tài khoản đang `DANG_HOAT_DONG`, `truongCoQuanLy` phải là `true` (khớp với quy tắc ở `nguoiDungService.js:182-183` và `coCauToChucService.js:206`).
- **Cách sửa không đổi schema:** Tại `backend/src/repositories/phongBanRepository.js:29`, đổi `AND vt.maVaiTro = 'quanLy'` thành `AND vt.maVaiTro IN ('quanLy', 'giamDoc')`.

### Lỗi 3 — `Trung bình` | `backend/src/services/xacThucService.js:127-142` & `backend/src/services/nguoiDungService.js:133-147`
- **Kịch bản với số liệu cụ thể:**
  1. **Kẹt khóa tạm 15 phút không có cách mở khóa không phá mật khẩu:** Kẻ tấn công (hoặc script thử sai) gửi 10 lần sai mật khẩu vào tài khoản `giamdoc` (`id = 2`) trong 15 phút. Lần thứ 11, chính chủ `giamdoc` đăng nhập đúng mật khẩu nhưng nhận `429`: *"Tài khoản tạm thời bị khóa do đăng nhập sai 10 lần liên tiếp, vui lòng thử lại sau 15 phút hoặc liên hệ quản trị viên"*.
  2. `giamdoc` liên hệ Admin nhờ mở khóa sớm. Admin gọi `PATCH /api/v1/nguoiDung/2/moKhoa` → nhận **`400: "Tài khoản đang hoạt động"`** (`nguoiDungService.js:137`) vì `nguoidung.trangThai` vẫn là `'DANG_HOAT_DONG'`. Cách duy nhất để Admin gỡ khóa tạm sớm là bấm `datLaiMatKhau` (ép hủy mật khẩu hiện tại và đá văng toàn bộ phiên đang đăng nhập của Giám đốc!).
  3. **Kèm 2 điểm phụ ở cùng khối code (`xacThucService.js:129-142`):**
     - Tài khoản đã bị `KHOA` vĩnh viễn mà bị gửi sai 10 lần cũng trả `429` và ghi `DANG_NHAP_TAM_KHOA` trước khi kiểm tra `taiKhoan.trangThai !== 'DANG_HOAT_DONG'` (`:154`).
     - Gửi 11 lần sai vào `giamdoc` trả `429`, trong khi gửi 11 lần sai vào `khongtontai` trả `401` mãi mãi → lộ danh sách `tenDangNhap` tồn tại sau ngưỡng 10 lần.
- **Đúng ra phải thế nào:**
  - `moKhoaTaiKhoan` cho phép Admin giải tỏa trạng thái khóa tạm (khi `trangThai === 'DANG_HOAT_DONG'` nhưng `demDangNhapThatBaiGanDay >= 10`) bằng cách ghi bản ghi `MO_KHOA_TAI_KHOAN` (và `demDangNhapThatBaiGanDay` chỉ đếm các lần `DANG_NHAP_THAT_BAI` sau mốc `MO_KHOA_TAI_KHOAN` / `DANG_NHAP` / `RESET_MAT_KHAU_TAM` gần nhất).
  - Không ghi `DANG_NHAP_TAM_KHOA` nếu tài khoản đã ở trạng thái `KHOA`.
- **Cách sửa không đổi schema:**
  - Trong `nhatKyRepository.js` (`demDangNhapThatBaiGanDay`): bổ sung `'MO_KHOA_TAI_KHOAN'` vào danh sách mốc cắt reset bộ đếm lỗi.
  - Trong `nguoiDungService.js:137` (`moKhoaTaiKhoan`): nếu `tk.trangThai !== 'KHOA'`, kiểm tra thêm `demDangNhapThatBaiGanDay(nguoiDungId, 15).soLanSai >= 10`; nếu đúng thì vẫn ghi `MO_KHOA_TAI_KHOAN` để giải tỏa khóa tạm mà không đổi mật khẩu.
  - Trong `xacThucService.js:129`: chỉ kiểm tra khóa tạm khi `taiKhoan.trangThai === 'DANG_HOAT_DONG'` (hoặc giữ nguyên phản hồi 403/401 cho tài khoản đã `KHOA`).

### Lỗi 4 — `Nhẹ` | `backend/src/services/xacThucService.js:193-217`
- **Kịch bản với số liệu cụ thể:**
  Tài khoản `nv10` đang đăng nhập và gọi `POST /api/v1/xacThuc/doiMatKhau`. Middleware `kiemTraPhien` đi qua ở `t = 0ms` (khi `trangThai = 'DANG_HOAT_DONG'`). Trong khoảng `150–200ms` chạy `bcrypt.compare` và `bcrypt.hash` ngoài transaction (`:200-207`), Admin kịp gọi `PATCH /api/v1/nguoiDung/10/khoa` chuyển `nv10` sang `KHOA` ở `t = 50ms`.
  Đến `t = 180ms`, `doiMatKhau` vào transaction (`:209-217`) và chỉ kiểm tra `layMatKhauMaHoa` chưa đổi (`:212`), **không kiểm tra lại `trangThai === 'DANG_HOAT_DONG'`**. Kết quả: tài khoản đã bị khóa vẫn đổi mật khẩu thành công, ghi `DOI_MAT_KHAU` sau `KHOA_TAI_KHOAN` và trả về `200` kèm token mới (dù token mới sẽ bị `kiemTraPhien` chặn ở request tiếp theo, nhưng mật khẩu đã bị thay đổi trái trạng thái).
- **Đúng ra phải thế nào:** Trong transaction `doiMatKhau`, khóa dòng `nguoidung` và kiểm tra cả `trangThai === 'DANG_HOAT_DONG'` lẫn `matKhauMaHoa` chưa đổi; nếu tài khoản vừa bị khóa thì ném `401`.
- **Cách sửa không đổi schema:** Đổi truy vấn khóa trong `xacThucService.js:212` sang đọc cả `matKhauMaHoa, trangThai` với `FOR UPDATE`; nếu `trangThai !== 'DANG_HOAT_DONG'` thì `throw new LoiUngDung(401, 'Tài khoản đã bị khóa hoặc không còn tồn tại')`.

### Lỗi 5 — `Nhẹ` | `backend/src/services/nguoiDungService.js:279-292`
- **Kịch bản với số liệu cụ thể:**
  Tài khoản `id = 5` đang có `email = 'hr@congty.vn'`. Admin gọi `PUT /api/v1/nguoiDung/5` với `{ email: 'hr@congty.vn' }` (giữ nguyên email cũ). Hệ thống không kiểm tra thay đổi, vẫn chạy `UPDATE nguoidung` và ghi thêm 1 dòng nhật ký rác `SUA_TAI_KHOAN: hr: cập nhật email -> hr@congty.vn` (khác với `nhanVienService`, `hopDongService`, `luongService` đều bỏ qua hoặc từ chối cập nhật rỗng).
- **Đúng ra phải thế nào:** Nếu `tk.email.toLowerCase() === email`, trả về tài khoản hiện tại luôn (hoặc báo `400` không có thay đổi), tránh ghi nhật ký kiểm toán giả.
- **Cách sửa không đổi schema:** Tại `nguoiDungService.js:285`, thêm kiểm tra `if ((tk.email || '').toLowerCase() === email) return;` trước khi gọi `capNhatEmail` và `themNhatKy`.

> **Các mục đã tự kiểm tra và xác nhận AN TOÀN (không phải lỗi):**
> - Thu hồi vai trò khi Admin gỡ quyền: `kiemTraPhien` (`xacThucService.js:99-104`) đọc lại `vaiTro` và `trangThai` từ CSDL trên mọi request → có hiệu lực ngay lập tức, không bị trễ tới khi JWT hết hạn.
> - Race condition giữa `dangNhap` và `datLaiMatKhau` ở `kyToken` (`xacThucService.js:43, 178`): kể cả nếu `datLaiMatKhau` chen vào giữa `dangNhap` và `kyToken` làm `mocNhatKy == id(RESET_MAT_KHAU_TAM)`, phiên mới vẫn bị gắn `batBuocDoiMatKhau = true` ở request kế tiếp nên không thể gọi API nghiệp vụ nào nếu không biết mật khẩu tạm mới.
> - Chống leo thang đặc quyền của Admin (`capNhatVaiTro:164-175`, `taoTaiKhoan:248-253`): chặn cả tự cấp thêm vai trò cho mình lẫn tạo tài khoản độc lập mang `giamDoc`/`HR`.

---

## 3. Điểm bất hợp lý so với pháp luật & thực tế doanh nghiệp Việt Nam

*(Đã loại bỏ các điểm đã nêu ở đợt 1 như 2FA/OTP, quên mật khẩu qua email, đăng nhập tài khoản khóa khi nghỉ việc.)*

1. **Chưa có chính sách lưu giữ/ẩn danh dữ liệu cá nhân trong nhật ký (`Nghị định 13/2023/NĐ-CP` về Bảo vệ dữ liệu cá nhân — Điều 9, Điều 16; `Luật An toàn thông tin mạng 2015`):**
   - Bảng `nhatkyhethong` lưu vĩnh viễn `diaChiIP`, hành vi đăng nhập/thao tác của nhân viên mà chưa có cơ chế dọn dẹp theo thời hạn lưu trữ (retention policy) hay xuất/xóa dữ liệu cá nhân theo yêu cầu chủ thể dữ liệu sau khi nghỉ việc.
   - *Chưa chắc chắn:* Mức độ bắt buộc chi tiết về thời hạn lưu log nội bộ đối với doanh nghiệp SME Việt Nam theo NĐ 13/2023 và Luật Bảo vệ dữ liệu cá nhân (hiệu lực từ 2026) phụ thuộc phân loại dữ liệu cơ bản/nhạy cảm và mục đích lưu chứng từ kế toán–lao động.
2. **Thiếu tính năng "Đăng xuất tất cả thiết bị khác" cho chính người dùng:**
   - `POST /xacThuc/dangXuat` chỉ thu hồi đúng `jti` của thiết bị hiện tại (`xacThucService.js:225-227`). Thực tế doanh nghiệp khi nhân viên quên đăng xuất trên máy dùng chung (quầy lễ tân, phòng họp) phải đổi mật khẩu hoặc nhờ Admin/HR khóa–reset mới đá được phiên cũ.
3. **Chính sách mật khẩu chưa chặn mật khẩu yếu phổ biến hoặc trùng tên đăng nhập (theo khuyến nghị `NIST SP 800-63B` / `ISO 27001`):**
   - Quy tắc hiện tại chỉ kiểm độ dài + chữ + số, nên chấp nhận các chuỗi rất dễ đoán như `password1`, `1234567a`, hoặc trùng `tenDangNhap + '1'`, và chưa có tùy chọn chu kỳ cảnh báo đổi mật khẩu định kỳ cho tài khoản đặc quyền (`Admin`, `giamDoc`, `HR`).
4. **Chưa có cơ chế ủy quyền tạm thời có thời hạn (Temporary Delegation) khi `giamDoc` hoặc `quanLy` đi công tác/nghỉ phép dài ngày:**
   - Trong doanh nghiệp thực tế, khi Giám đốc nghỉ phép 1 tuần hoặc Trưởng phòng đi công tác, cần ủy quyền duyệt đơn/ký quyết định trong khoảng `[tuNgay, denNgay]` và tự động thu hồi khi hết hạn. Hiện hệ thống buộc Admin vào gán tay vai trò `giamDoc`/`quanLy` rồi nhớ tự gỡ lại — dễ quên gây tồn đọng đặc quyền (privilege creep).

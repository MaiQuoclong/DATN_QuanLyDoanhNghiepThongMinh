# Ma trận 666 kịch bản kiểm thử toàn diện 5 vai trò (Smart HRM & AI Agent)

> **Đã chuyển sang lưu trữ (2026-12-22).** Nguồn chuẩn hiện tại là [docs/kich-ban-kiem-thu/](../kich-ban-kiem-thu/README.md). Khi chuyển một kịch bản KB-xxx sang mã mới, ghi mã KB cũ ở cột Căn cứ của file module.

- **Ngày lập:** 2026-12-09 (nhánh `feature/qa-666-kich-ban-5-vai-tro`)
- **Phạm vi:** 5 vai trò (`Admin`, `giamDoc`, `quanLy`, `HR`, `nhanVien`) + `Chưa đăng nhập` + tài khoản kiêm nhiệm (`Admin+HR`, `Admin+quanLy`, `giamDoc+HR`) + tài khoản chưa gắn hồ sơ (`nhanVienId = null`) trên **11 phân hệ** (`M1`..`M11`).
- **Tổng số kịch bản:** **666** (`KB-001` → `KB-666`).

## Tổng hợp phân bổ theo phân hệ

| Mã | Phân hệ | Số kịch bản | Khoảng mã |
|---|---|---:|---|
| `M1` | Xác thực, JWT, Cookie, CSRF/Origin, Rate-limit & Tài khoản (70 kịch bản) | 70 | `KB-001` – `KB-070` |
| `M2` | Hồ sơ nhân sự, Trạng thái lao động, Điều chuyển & Xuất CSV (65 kịch bản) | 65 | `KB-071` – `KB-135` |
| `M3` | Cơ cấu tổ chức — Phòng ban, Chức danh, Vị trí & Bổ nhiệm (60 kịch bản) | 60 | `KB-136` – `KB-195` |
| `M4` | Hợp đồng lao động & Đồng bộ bảng lương (65 kịch bản) | 65 | `KB-196` – `KB-260` |
| `M5` | Chấm công, Check-in/out, Chốt công & Điều chỉnh công (65 kịch bản) | 65 | `KB-261` – `KB-325` |
| `M6` | Nghỉ phép, Quỹ phép, Giới hạn năm/ốm đau, Chuỗi duyệt & Ngày lễ (70 kịch bản) | 70 | `KB-326` – `KB-395` |
| `M7` | Lương, OT, Bảo hiểm, Thuế TNCN, Sửa tay, Duyệt/Trả lại & Báo cáo (65 kịch bản) | 65 | `KB-396` – `KB-460` |
| `M8` | KPI — Kỳ đánh giá, Chỉ tiêu, Phiếu đánh giá & Thưởng KPI (60 kịch bản) | 60 | `KB-461` – `KB-520` |
| `M9` | Khen thưởng & Kỷ luật — Đề xuất, Trình ký, Ký & Tích hợp lương (56 kịch bản) | 56 | `KB-521` – `KB-576` |
| `M10` | Trợ lý AI — RAG, Function Calling, Text-to-SQL & Bảo mật (60 kịch bản) | 60 | `KB-577` – `KB-636` |
| `M11` | Giao diện Frontend, Trang tổng quan 5 vai trò, Điều hướng & UX/RBAC (30 kịch bản) | 30 | `KB-637` – `KB-666` |

## M1 — Xác thực, JWT, Cookie, CSRF/Origin, Rate-limit & Tài khoản (70 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-001` | `Chưa đăng nhập` | Đăng nhập hợp lệ / thất bại với vai trò Chưa đăng nhập | 200 trả cookie httpOnly / 401 không lộ tồn tại tài khoản | `xacThuc.test.js` |
| `KB-002` | `Admin` | Đăng nhập hợp lệ / thất bại với vai trò Admin | 200 trả cookie httpOnly / 401 không lộ tồn tại tài khoản | `xacThuc.test.js` |
| `KB-003` | `giamDoc` | Đăng nhập hợp lệ / thất bại với vai trò giamDoc | 200 trả cookie httpOnly / 401 không lộ tồn tại tài khoản | `xacThuc.test.js` |
| `KB-004` | `quanLy` | Đăng nhập hợp lệ / thất bại với vai trò quanLy | 200 trả cookie httpOnly / 401 không lộ tồn tại tài khoản | `xacThuc.test.js` |
| `KB-005` | `HR` | Đăng nhập hợp lệ / thất bại với vai trò HR | 200 trả cookie httpOnly / 401 không lộ tồn tại tài khoản | `xacThuc.test.js` |
| `KB-006` | `nhanVien` | Đăng nhập hợp lệ / thất bại với vai trò nhanVien | 200 trả cookie httpOnly / 401 không lộ tồn tại tài khoản | `xacThuc.test.js` |
| `KB-007` | `Chưa đăng nhập` | Kiểm tra phân quyền GET /nguoiDung | Trả đúng HTTP 401 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-008` | `Admin` | Kiểm tra phân quyền GET /nguoiDung | Trả đúng HTTP 200 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-009` | `giamDoc` | Kiểm tra phân quyền GET /nguoiDung | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-010` | `quanLy` | Kiểm tra phân quyền GET /nguoiDung | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-011` | `HR` | Kiểm tra phân quyền GET /nguoiDung | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-012` | `nhanVien` | Kiểm tra phân quyền GET /nguoiDung | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-013` | `Chưa đăng nhập` | Kiểm tra phân quyền GET /nguoiDung/1 | Trả đúng HTTP 401 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-014` | `Admin` | Kiểm tra phân quyền GET /nguoiDung/1 | Trả đúng HTTP 200 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-015` | `giamDoc` | Kiểm tra phân quyền GET /nguoiDung/1 | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-016` | `quanLy` | Kiểm tra phân quyền GET /nguoiDung/1 | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-017` | `HR` | Kiểm tra phân quyền GET /nguoiDung/1 | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-018` | `nhanVien` | Kiểm tra phân quyền GET /nguoiDung/1 | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-019` | `Chưa đăng nhập` | Kiểm tra phân quyền GET /nhatKyHeThong | Trả đúng HTTP 401 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-020` | `Admin` | Kiểm tra phân quyền GET /nhatKyHeThong | Trả đúng HTTP 200 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-021` | `giamDoc` | Kiểm tra phân quyền GET /nhatKyHeThong | Trả đúng HTTP 200 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-022` | `quanLy` | Kiểm tra phân quyền GET /nhatKyHeThong | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-023` | `HR` | Kiểm tra phân quyền GET /nhatKyHeThong | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-024` | `nhanVien` | Kiểm tra phân quyền GET /nhatKyHeThong | Trả đúng HTTP 403 | `nguoiDung.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-025` | `Admin` | Xem nhật ký hành động nhạy cảm SUA_PHIEU_LUONG | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-026` | `Admin` | Xem nhật ký hành động nhạy cảm LAP_BANG_LUONG | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-027` | `Admin` | Xem nhật ký hành động nhạy cảm TINH_LAI_BANG_LUONG | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-028` | `Admin` | Xem nhật ký hành động nhạy cảm TRA_LAI_BANG_LUONG | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-029` | `Admin` | Xem nhật ký hành động nhạy cảm TINH_LAI_BANG_LUONG_KTKL | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-030` | `Admin` | Xem nhật ký hành động nhạy cảm TINH_LAI_BANG_LUONG_KPI | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-031` | `Admin` | Xem nhật ký hành động nhạy cảm TAO_DE_XUAT_KTKL | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-032` | `Admin` | Xem nhật ký hành động nhạy cảm XOA_DE_XUAT_KTKL | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-033` | `Admin` | Xem nhật ký hành động nhạy cảm TRA_LAI_DE_XUAT_KTKL | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-034` | `Admin` | Xem nhật ký hành động nhạy cảm KY_QUYET_DINH_KTKL | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-035` | `Admin` | Xem nhật ký hành động nhạy cảm LAP_QUYET_DINH_KTKL | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-036` | `Admin` | Xem nhật ký hành động nhạy cảm TRINH_KY_KTKL | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-037` | `Admin` | Xem nhật ký hành động nhạy cảm THEM_HOP_DONG | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-038` | `Admin` | Xem nhật ký hành động nhạy cảm GIA_HAN_HOP_DONG | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-039` | `Admin` | Xem nhật ký hành động nhạy cảm DIEU_CHINH_HOP_DONG | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-040` | `Admin` | Xem nhật ký hành động nhạy cảm CHAM_DUT_HOP_DONG | Ẩn chiTiet thành '(Ẩn chi tiết nhạy cảm)' | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-041` | `Admin` | Thu hồi JWT tức thì theo mocNhatKy ngay sau reset mật khẩu (<1s) | Token cũ trả 401 ngay lập tức | `qaSuaHanChe5VaiTro.test.js` |
| `KB-042` | `nhanVien` | Đăng xuất phiên A không ảnh hưởng phiên B đang hoạt động | Phiên A 401, phiên B 200 | `qaThuHoiJwtDangXuat.test.js` |
| `KB-043` | `nhanVien` | Đăng xuất đồng thời 5 request cùng mã phiên | Tất cả trả 200, phiên bị thu hồi | `qaThuHoiJwtDangXuat.test.js` |
| `KB-044` | `Chưa đăng nhập` | Token sửa payload không ký lại / thuật toán none / hết hạn | Từ chối 401 | `xacThuc.test.js` |
| `KB-045` | `Chưa đăng nhập` | Token thiếu jti hoặc mocNhatKy âm / sai kiểu | Từ chối 401 | `xacThuc.test.js` |
| `KB-046` | `Chưa đăng nhập` | Chặn Origin lạ khi gửi request ghi bằng cookie (CSRF) | Từ chối 403 | `nguoiDung.test.js` |
| `KB-047` | `Chưa đăng nhập` | Rate-limit theo IP+tài khoản (10 lần/15p) và theo IP (60 lần/15p) | Vượt ngưỡng trả 429 | `xacThucRoutes.js` |
| `KB-048` | `Admin` | Tự khóa hoặc tự gỡ vai trò Admin của chính mình | Từ chối 403 | `nguoiDung.test.js` |
| `KB-049` | `Admin` | Khóa hoặc gỡ quyền Admin hoạt động cuối cùng | Từ chối 409 | `nguoiDung.test.js` |
| `KB-050` | `Admin` | Tự cấp thêm vai trò HR/giamDoc cho chính mình | Từ chối 403 | `nguoiDung.test.js` |
| `KB-051` | `Admin` | Cấp mật khẩu tạm cho tài khoản đang KHOA hoặc DA_NGHI_VIEC | Từ chối 409 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-052` | `HR` | HR cấp mật khẩu tạm cho nhanVien/quanLy | 200 + Cache-Control: no-store | `nguoiDung.test.js` |
| `KB-053` | `HR` | HR cấp mật khẩu tạm cho Admin/giamDoc/HR khác | Từ chối 403 | `nguoiDung.test.js` |
| `KB-054` | `Admin` | Mở khóa tài khoản nhân viên đang DA_NGHI_VIEC | Từ chối 409 (HR phải tái tuyển trước) | `nguoiDung.test.js` |
| `KB-055` | `Admin` | Gỡ vai trò quanLy của trưởng bộ phận chưa miễn nhiệm | Từ chối 409 | `nguoiDung.test.js` |
| `KB-056` | `Admin` | Gỡ vai trò giamDoc của trưởng bộ phận không có quanLy | Từ chối 409 | `qa666KichBan5VaiTro.test.js` |
| `KB-057` | `nhanVien` | Đăng nhập bằng mật khẩu tạm bắt buộc đổi mật khẩu | API nghiệp vụ trả 403 cho tới khi đổi | `nguoiDung.test.js` |
| `KB-058` | `nhanVien` | Mật khẩu tạm quá 24 giờ hết hạn | Từ chối 401 | `xacThuc.test.js` |
| `KB-059` | `nhanVien` | Đổi mật khẩu mới trùng mật khẩu cũ hoặc thiếu chữ/số | Từ chối 400 | `xacThuc.test.js` |
| `KB-060` | `nhanVien` | Đổi mật khẩu đồng thời ở 2 phiên | Phiên sau trả 409 | `xacThuc.test.js` |
| `KB-061` | `giamDoc` | Xem nhật ký hành động lương/hợp đồng/KTKL | Thấy đầy đủ chiTiet không bị ẩn | `qaSuaHanChe5VaiTro.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-062` | `Admin` | Lọc danh sách tài khoản theo tuKhoa chứa ký tự %/_ (escape LIKE) | Không match nhầm toàn bộ bảng | `nguoiDung.test.js` |
| `KB-063` | `Admin` | Phân trang kichThuoc=500 tự kẹp về tối đa 100 | kichThuoc=100 | `nguoiDung.test.js` |
| `KB-064` | `Admin` | Tham số query sai định dạng (trang=0, vaiTro=Boss, trangThai=XYZ) | Từ chối 400 | `nguoiDung.test.js` |
| `KB-065` | `giamDoc` | Gọi các endpoint quản trị tài khoản (/nguoiDung, khóa, mở, phân quyền) | Từ chối 403 | `nguoiDung.test.js` |
| `KB-066` | `quanLy` | Gọi /nhatKyHeThong và /nguoiDung | Từ chối 403 | `qa666KichBan5VaiTro.test.js` |
| `KB-067` | `HR` | Gọi /nhatKyHeThong và /nguoiDung | Từ chối 403 | `qa666KichBan5VaiTro.test.js` |
| `KB-068` | `nhanVien` | Đoán ID tài khoản khác qua /nguoiDung/:id | Từ chối 403 | `nguoiDung.test.js` |
| `KB-069` | `Chưa đăng nhập` | Gọi /xacThuc/toi với tài khoản đã bị khóa | Từ chối 401 | `xacThuc.test.js` |
| `KB-070` | `Chưa đăng nhập` | Đăng nhập tài khoản không có vai trò nào | Từ chối 403 + ghi DANG_NHAP_KHONG_VAI_TRO | `xacThuc.test.js` |

## M2 — Hồ sơ nhân sự, Trạng thái lao động, Điều chuyển & Xuất CSV (65 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-071` | `Chưa đăng nhập` | GET /nhanVien — danh sách nhân sự theo phạm vi vai trò | HTTP 401 | `nhanVien.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-072` | `Admin` | GET /nhanVien — danh sách nhân sự theo phạm vi vai trò | HTTP 403 | `nhanVien.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-073` | `giamDoc` | GET /nhanVien — danh sách nhân sự theo phạm vi vai trò | HTTP 200 | `nhanVien.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-074` | `quanLy` | GET /nhanVien — danh sách nhân sự theo phạm vi vai trò | HTTP 200 | `nhanVien.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-075` | `HR` | GET /nhanVien — danh sách nhân sự theo phạm vi vai trò | HTTP 200 | `nhanVien.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-076` | `nhanVien` | GET /nhanVien — danh sách nhân sự theo phạm vi vai trò | HTTP 403 | `nhanVien.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-077` | `Admin` | GET /nhanVien/toi — Admin xem hồ sơ cá nhân của chính mình | 200 (có hồ sơ) / 404 (chưa liên kết hồ sơ) | `nhanVien.test.js` |
| `KB-078` | `Admin` | PATCH /nhanVien/toi — Admin tự cập nhật SĐT, địa chỉ, ngân hàng | 200 chỉ ghi các trường thực sự thay đổi | `nhanVien.test.js` |
| `KB-079` | `Admin` | POST /nhanVien — kiểm tra quyền thêm mới nhân viên của Admin | 201 nếu HR, 403 với các vai trò khác | `nhanVien.test.js` |
| `KB-080` | `giamDoc` | GET /nhanVien/toi — giamDoc xem hồ sơ cá nhân của chính mình | 200 (có hồ sơ) / 404 (chưa liên kết hồ sơ) | `nhanVien.test.js` |
| `KB-081` | `giamDoc` | PATCH /nhanVien/toi — giamDoc tự cập nhật SĐT, địa chỉ, ngân hàng | 200 chỉ ghi các trường thực sự thay đổi | `nhanVien.test.js` |
| `KB-082` | `giamDoc` | POST /nhanVien — kiểm tra quyền thêm mới nhân viên của giamDoc | 201 nếu HR, 403 với các vai trò khác | `nhanVien.test.js` |
| `KB-083` | `quanLy` | GET /nhanVien/toi — quanLy xem hồ sơ cá nhân của chính mình | 200 (có hồ sơ) / 404 (chưa liên kết hồ sơ) | `nhanVien.test.js` |
| `KB-084` | `quanLy` | PATCH /nhanVien/toi — quanLy tự cập nhật SĐT, địa chỉ, ngân hàng | 200 chỉ ghi các trường thực sự thay đổi | `nhanVien.test.js` |
| `KB-085` | `quanLy` | POST /nhanVien — kiểm tra quyền thêm mới nhân viên của quanLy | 201 nếu HR, 403 với các vai trò khác | `nhanVien.test.js` |
| `KB-086` | `HR` | GET /nhanVien/toi — HR xem hồ sơ cá nhân của chính mình | 200 (có hồ sơ) / 404 (chưa liên kết hồ sơ) | `nhanVien.test.js` |
| `KB-087` | `HR` | PATCH /nhanVien/toi — HR tự cập nhật SĐT, địa chỉ, ngân hàng | 200 chỉ ghi các trường thực sự thay đổi | `nhanVien.test.js` |
| `KB-088` | `HR` | POST /nhanVien — kiểm tra quyền thêm mới nhân viên của HR | 201 nếu HR, 403 với các vai trò khác | `nhanVien.test.js` |
| `KB-089` | `nhanVien` | GET /nhanVien/toi — nhanVien xem hồ sơ cá nhân của chính mình | 200 (có hồ sơ) / 404 (chưa liên kết hồ sơ) | `nhanVien.test.js` |
| `KB-090` | `nhanVien` | PATCH /nhanVien/toi — nhanVien tự cập nhật SĐT, địa chỉ, ngân hàng | 200 chỉ ghi các trường thực sự thay đổi | `nhanVien.test.js` |
| `KB-091` | `nhanVien` | POST /nhanVien — kiểm tra quyền thêm mới nhân viên của nhanVien | 201 nếu HR, 403 với các vai trò khác | `nhanVien.test.js` |
| `KB-092` | `nhanVien` | Type-confusion truyền [] vào soDienThoai trên PATCH /nhanVien/toi | Chặn 400 (không 500) | `qa666KichBan5VaiTro.test.js` |
| `KB-093` | `nhanVien` | Type-confusion truyền [''] vào soDienThoai trên PATCH /nhanVien/toi | Chặn 400 (không 500) | `qa666KichBan5VaiTro.test.js` |
| `KB-094` | `nhanVien` | Type-confusion truyền [null] vào soDienThoai trên PATCH /nhanVien/toi | Chặn 400 (không 500) | `qa666KichBan5VaiTro.test.js` |
| `KB-095` | `nhanVien` | Type-confusion truyền ['   '] vào soDienThoai trên PATCH /nhanVien/toi | Chặn 400 (không 500) | `qa666KichBan5VaiTro.test.js` |
| `KB-096` | `quanLy` | Xem danh sách /nhanVien chỉ trả nhân viên trong phòng ban mình phụ trách (kể cả phòng con) | Không lộ nhân viên phòng ngoài phạm vi | `nhanVien.test.js` |
| `KB-097` | `quanLy` | Xem chi tiết /nhanVien/:id của nhân viên phòng mình | 200 nhưng ẩn cột ngân hàng và thông tin tài khoản | `nhanVien.test.js` |
| `KB-098` | `quanLy` | Đoán ID nhân viên ngoài phạm vi qua GET /nhanVien/:id | Trả 404 (không lộ tồn tại) | `nhanVien.test.js` |
| `KB-099` | `quanLy` | Xuất Excel/CSV danh sách nhân viên trong phạm vi | 200, không có cột ngân hàng/tài khoản | `nhanVienXuatExcel.test.js` |
| `KB-100` | `HR` | Xuất Excel/CSV toàn công ty có BOM UTF-8 | 200, đầy đủ cột, chống CSV injection (= + - @ | % \t \r \n) | `nhanVienXuatExcel.test.js, qaSuaHanChe5VaiTro.test.js` |
| `KB-101` | `giamDoc` | Xuất Excel/CSV toàn công ty | 200 đầy đủ cột | `nhanVienXuatExcel.test.js` |
| `KB-102` | `Admin` | Gọi xuất Excel nhân viên | Từ chối 403 | `nhanVienXuatExcel.test.js` |
| `KB-103` | `nhanVien` | Gọi xuất Excel nhân viên | Từ chối 403 | `nhanVienXuatExcel.test.js` |
| `KB-104` | `HR` | Thêm nhân viên mới: tự sinh mã NVxxxx, tạo tài khoản + vai trò nhanVien + mật khẩu tạm | 201 trả mật khẩu tạm 1 lần | `nhanVien.test.js` |
| `KB-105` | `HR` | Thêm nhân viên vào vị trí đã đủ định biên | Từ chối 409 | `nhanVien.test.js` |
| `KB-106` | `HR` | Thêm nhân viên vào vị trí / phòng ban / chức danh đã ngừng hoạt động | Từ chối 409 | `nhanVien.test.js` |
| `KB-107` | `HR` | Thêm nhân viên trùng tenDangNhap hoặc email | Từ chối 409 | `nhanVien.test.js` |
| `KB-108` | `HR` | Ngày sinh dưới 15 tuổi tại ngày vào làm | Từ chối 400 | `nhanVien.test.js` |
| `KB-109` | `HR` | Ngày sinh trên 80 tuổi hoặc năm 3 chữ số (0150-01-01) | Từ chối 400 nhờ padStart(4) | `qa666KichBan5VaiTro.test.js` |
| `KB-110` | `HR` | Ngày vào làm sau hôm nay quá 180 ngày | Từ chối 400 | `nhanVien.test.js` |
| `KB-111` | `HR` | Sửa ngày vào làm muộn hơn ngày bắt đầu hợp đồng sớm nhất | Từ chối 409 | `nhanVien.test.js` |
| `KB-112` | `HR` | Tự sửa hồ sơ / đổi trạng thái / điều chuyển chính mình | Từ chối 403 | `nhanVien.test.js` |
| `KB-113` | `HR` | Lưu hồ sơ khi không có trường nào thay đổi | 200 không UPDATE, không ghi nhật ký rỗng | `nhanVien.test.js` |
| `KB-114` | `HR` | Nhật ký sửa hồ sơ che 4 số cuối SĐT/tài khoản ngân hàng, ẩn địa chỉ/tên ngân hàng | Nhật ký đúng định dạng che giấu | `nhanVien.test.js` |
| `KB-115` | `HR` | Chuyển trạng thái THU_VIEC -> CHINH_THUC -> TAM_NGHI -> CHINH_THUC | 200 đúng máy trạng thái | `nhanVien.test.js` |
| `KB-116` | `HR` | Chuyển trạng thái CHINH_THUC -> THU_VIEC (kể cả qua TAM_NGHI) | Từ chối 400 | `nhanVien.test.js` |
| `KB-117` | `HR` | Cho nhân viên thường nghỉ việc (DA_NGHI_VIEC) | 200 + tự khóa tài khoản KHOA_TAI_KHOAN_NGHI_VIEC | `nhanVien.test.js` |
| `KB-118` | `HR` | HR thường cho nhân viên có vai trò Admin/giamDoc/HR nghỉ việc | Từ chối 403 | `nhanVien.test.js` |
| `KB-119` | `Admin+HR` | Cho nghỉ việc Admin hoạt động cuối cùng | Từ chối 409 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-120` | `HR` | Cho trưởng bộ phận TAM_NGHI hoặc DA_NGHI_VIEC trước khi miễn nhiệm | Từ chối 409 | `nhanVien.test.js` |
| `KB-121` | `HR` | Tái tuyển nhân viên thường từng bị khóa do nghỉ việc | 200 + tự mở khóa tài khoản nếu vị trí còn định biên | `nhanVien.test.js` |
| `KB-122` | `HR` | Tái tuyển nhân viên bị Admin khóa chủ động (KHOA_TAI_KHOAN) | 200 nhưng giữ nguyên tài khoản KHOA | `nhanVien.test.js` |
| `KB-123` | `HR` | HR thường tái tuyển tài khoản có vai trò cấp cao (HR/giamDoc/Admin) | 200 nhưng KHÔNG tự mở khóa tài khoản | `qa666KichBan5VaiTro.test.js` |
| `KB-124` | `HR` | Tái tuyển khi vị trí cũ đã đủ định biên | Từ chối 409 (cần điều chuyển sang vị trí còn chỗ trước) | `nhanVien.test.js` |
| `KB-125` | `HR` | Điều chuyển nhân viên đang DA_NGHI_VIEC sang vị trí trống để tái tuyển | 200 | `nhanVien.test.js` |
| `KB-126` | `HR` | Điều chuyển trưởng bộ phận ra khỏi phòng ban mình phụ trách | Từ chối 409 | `nhanVien.test.js` |
| `KB-127` | `HR` | Điều chuyển sang đúng vị trí hiện tại | Từ chối 400 | `nhanVien.test.js` |
| `KB-128` | `HR` | Điều chuyển sang vị trí đủ định biên hoặc đã ngừng áp dụng | Từ chối 409 | `nhanVien.test.js` |
| `KB-129` | `nhanVien` | Cố tình gửi luongCoBan / chucDanhPhongBanId trong PATCH /nhanVien/toi | Bị bỏ qua hoặc 400 không cập nhật | `nhanVien.test.js` |
| `KB-130` | `giamDoc` | Thử gọi PATCH /nhanVien/:id hoặc điều chuyển (chỉ xem, không sửa) | Từ chối 403 | `nhanVien.test.js` |
| `KB-131` | `Admin` | Thử gọi GET /nhanVien/:id của người khác | Từ chối 403 | `nhanVien.test.js` |
| `KB-132` | `HR` | Đổi trạng thái sang đúng trạng thái hiện tại | Từ chối 400 | `nhanVien.test.js` |
| `KB-133` | `HR` | Xóa trắng trường bắt buộc (hoVaTen='') trong PATCH /nhanVien/:id | Từ chối 400 | `nhanVien.test.js` |
| `KB-134` | `HR` | Xóa trắng trường tùy chọn (soDienThoai='') trong PATCH /nhanVien/:id | 200 lưu NULL | `nhanVien.test.js` |
| `KB-135` | `HR` | Đọc số âm DECIMAL (-500000.00) qua oCsv không bị thêm dấu nháy đơn | Giữ nguyên -500000.00 | `qaSuaHanChe5VaiTro.test.js` |

## M3 — Cơ cấu tổ chức — Phòng ban, Chức danh, Vị trí & Bổ nhiệm (60 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-136` | `Chưa đăng nhập` | GET /phongBan — xem cây phòng ban kèm tongQuanSo cộng dồn | HTTP 401 | `coCauToChuc.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-137` | `Admin` | GET /phongBan — xem cây phòng ban kèm tongQuanSo cộng dồn | HTTP 200 | `coCauToChuc.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-138` | `giamDoc` | GET /phongBan — xem cây phòng ban kèm tongQuanSo cộng dồn | HTTP 200 | `coCauToChuc.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-139` | `quanLy` | GET /phongBan — xem cây phòng ban kèm tongQuanSo cộng dồn | HTTP 200 | `coCauToChuc.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-140` | `HR` | GET /phongBan — xem cây phòng ban kèm tongQuanSo cộng dồn | HTTP 200 | `coCauToChuc.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-141` | `nhanVien` | GET /phongBan — xem cây phòng ban kèm tongQuanSo cộng dồn | HTTP 200 | `coCauToChuc.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-142` | `Admin` | GET /phongBan/:id — Admin xem chi tiết phòng ban & vị trí | HR/giamDoc thấy định biên; vai trò khác ẩn dinhBien/conTrong/soDangGiu | `coCauToChuc.test.js` |
| `KB-143` | `Admin` | POST /phongBan — kiểm tra quyền thêm phòng ban của Admin | 201 nếu HR, 403 với các vai trò khác | `coCauToChuc.test.js` |
| `KB-144` | `Admin` | POST /phongBan/:id/boNhiem — kiểm tra quyền bổ nhiệm trưởng bộ phận của Admin | Chỉ giamDoc có quyền, vai trò khác 403 | `coCauToChuc.test.js` |
| `KB-145` | `giamDoc` | GET /phongBan/:id — giamDoc xem chi tiết phòng ban & vị trí | HR/giamDoc thấy định biên; vai trò khác ẩn dinhBien/conTrong/soDangGiu | `coCauToChuc.test.js` |
| `KB-146` | `giamDoc` | POST /phongBan — kiểm tra quyền thêm phòng ban của giamDoc | 201 nếu HR, 403 với các vai trò khác | `coCauToChuc.test.js` |
| `KB-147` | `giamDoc` | POST /phongBan/:id/boNhiem — kiểm tra quyền bổ nhiệm trưởng bộ phận của giamDoc | Chỉ giamDoc có quyền, vai trò khác 403 | `coCauToChuc.test.js` |
| `KB-148` | `quanLy` | GET /phongBan/:id — quanLy xem chi tiết phòng ban & vị trí | HR/giamDoc thấy định biên; vai trò khác ẩn dinhBien/conTrong/soDangGiu | `coCauToChuc.test.js` |
| `KB-149` | `quanLy` | POST /phongBan — kiểm tra quyền thêm phòng ban của quanLy | 201 nếu HR, 403 với các vai trò khác | `coCauToChuc.test.js` |
| `KB-150` | `quanLy` | POST /phongBan/:id/boNhiem — kiểm tra quyền bổ nhiệm trưởng bộ phận của quanLy | Chỉ giamDoc có quyền, vai trò khác 403 | `coCauToChuc.test.js` |
| `KB-151` | `HR` | GET /phongBan/:id — HR xem chi tiết phòng ban & vị trí | HR/giamDoc thấy định biên; vai trò khác ẩn dinhBien/conTrong/soDangGiu | `coCauToChuc.test.js` |
| `KB-152` | `HR` | POST /phongBan — kiểm tra quyền thêm phòng ban của HR | 201 nếu HR, 403 với các vai trò khác | `coCauToChuc.test.js` |
| `KB-153` | `HR` | POST /phongBan/:id/boNhiem — kiểm tra quyền bổ nhiệm trưởng bộ phận của HR | Chỉ giamDoc có quyền, vai trò khác 403 | `coCauToChuc.test.js` |
| `KB-154` | `nhanVien` | GET /phongBan/:id — nhanVien xem chi tiết phòng ban & vị trí | HR/giamDoc thấy định biên; vai trò khác ẩn dinhBien/conTrong/soDangGiu | `coCauToChuc.test.js` |
| `KB-155` | `nhanVien` | POST /phongBan — kiểm tra quyền thêm phòng ban của nhanVien | 201 nếu HR, 403 với các vai trò khác | `coCauToChuc.test.js` |
| `KB-156` | `nhanVien` | POST /phongBan/:id/boNhiem — kiểm tra quyền bổ nhiệm trưởng bộ phận của nhanVien | Chỉ giamDoc có quyền, vai trò khác 403 | `coCauToChuc.test.js` |
| `KB-157` | `HR` | Thêm phòng ban gốc và phòng ban con hợp lệ | 201, mã phòng tự viết hoa | `coCauToChuc.test.js` |
| `KB-158` | `HR` | Thêm phòng ban trùng mã | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-159` | `HR` | Thêm phòng ban dưới phòng cha đã NGUNG_HOAT_DONG | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-160` | `HR` | Đổi phòng ban cha thành chính nó hoặc phòng ban con cháu (chống vòng) | Từ chối 409 (khóa toàn bảng phongban) | `coCauToChuc.test.js` |
| `KB-161` | `HR` | PATCH /phongBan/:id truyền tenPhongBan: null | Từ chối 400 (không lưu chuỗi 'null') | `qa666KichBan5VaiTro.test.js` |
| `KB-162` | `HR` | PATCH /phongBan/:id truyền phongBanChaId: [] (type-confusion) | Từ chối 400 | `qa666KichBan5VaiTro.test.js` |
| `KB-163` | `HR` | Ngừng phòng ban khi còn phòng ban con đang hoạt động | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-164` | `HR` | Ngừng phòng ban khi còn nhân viên đang làm việc | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-165` | `HR` | Ngừng phòng ban trống có trưởng bộ phận: tự miễn nhiệm & thu hồi quanLy tự gán | 200 + ghi MIEN_NHIEM_TRUONG_BO_PHAN | `coCauToChuc.test.js` |
| `KB-166` | `HR` | Kích hoạt lại phòng ban con khi phòng cha đang NGUNG_HOAT_DONG | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-167` | `HR` | Thêm / sửa / ngừng / kích hoạt chức danh | 201/200 đúng trạng thái | `coCauToChuc.test.js` |
| `KB-168` | `HR` | PATCH /chucDanh/:id truyền tenChucDanh: null hoặc capBac: null | Từ chối 400 (không lưu chuỗi 'null') | `qa666KichBan5VaiTro.test.js` |
| `KB-169` | `HR` | Ngừng chức danh đang được dùng ở vị trí DANG_AP_DUNG | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-170` | `HR` | Thêm vị trí (chucDanhPhongBan) trùng cặp (phongBanId, chucDanhId) | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-171` | `HR` | Thêm vị trí với dinhBien <= 0 hoặc > 1000 | Từ chối 400 | `coCauToChuc.test.js` |
| `KB-172` | `HR` | Thêm vị trí truyền ghiChu: [] (type-confusion) | Từ chối 400 (không 500) | `qa666KichBan5VaiTro.test.js` |
| `KB-173` | `HR` | Giảm định biên vị trí xuống nhỏ hơn số người đang giữ | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-174` | `HR` | Ngừng vị trí còn nhân viên đang giữ | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-175` | `HR` | Áp dụng lại vị trí khi phòng ban hoặc chức danh đã ngừng | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-176` | `giamDoc` | Bổ nhiệm nhân viên thuộc đúng phòng ban làm trưởng bộ phận | 200 + tự gán quanLy + ghi TU_DONG_GAN_QUAN_LY | `coCauToChuc.test.js` |
| `KB-177` | `giamDoc` | Tự bổ nhiệm hoặc tự miễn nhiệm chính mình | Từ chối 403 | `coCauToChuc.test.js` |
| `KB-178` | `giamDoc` | Bổ nhiệm nhân viên thuộc phòng ban khác | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-179` | `giamDoc` | Bổ nhiệm nhân viên đang TAM_NGHI hoặc DA_NGHI_VIEC | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-180` | `giamDoc` | Bổ nhiệm nhân viên có tài khoản đang bị KHOA | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-181` | `giamDoc` | Bổ nhiệm nhân viên chưa có tài khoản đăng nhập (nguoiDungId=null) | Từ chối 409 | `coCauToChucService.js` |
| `KB-182` | `giamDoc` | Bổ nhiệm nhân viên đã là trưởng bộ phận đó | Từ chối 400 | `coCauToChuc.test.js` |
| `KB-183` | `giamDoc` | Bổ nhiệm vào phòng ban đã NGUNG_HOAT_DONG | Từ chối 409 | `coCauToChuc.test.js` |
| `KB-184` | `giamDoc` | Miễn nhiệm trưởng bộ phận khi không còn làm trưởng phòng nào (được tự gán quanLy) | 200 + tự gỡ quanLy | `coCauToChuc.test.js` |
| `KB-185` | `giamDoc` | Miễn nhiệm trưởng bộ phận nhưng vẫn còn làm trưởng phòng khác | 200 + giữ nguyên quanLy | `coCauToChuc.test.js` |
| `KB-186` | `giamDoc` | Miễn nhiệm trưởng bộ phận có quanLy do Admin gán tay (DUOC_PHAN_QUYEN) | 200 + giữ nguyên quanLy | `coCauToChuc.test.js` |
| `KB-187` | `giamDoc` | Miễn nhiệm phòng ban chưa có trưởng bộ phận | Từ chối 400 | `coCauToChuc.test.js` |
| `KB-188` | `HR` | Đổi trạng thái phòng ban/chức danh/vị trí sang đúng trạng thái hiện tại | Từ chối 400 | `coCauToChuc.test.js` |
| `KB-189` | `HR` | Gửi PATCH rỗng {} cho phòng ban / chức danh / vị trí | Từ chối 400 | `coCauToChuc.test.js` |
| `KB-190` | `quanLy` | Thử tạo/sửa/ngừng phòng ban, chức danh, vị trí | Từ chối 403 | `coCauToChuc.test.js` |
| `KB-191` | `nhanVien` | Thử tạo/sửa/ngừng phòng ban, chức danh, vị trí | Từ chối 403 | `coCauToChuc.test.js` |
| `KB-192` | `Admin` | Thử bổ nhiệm/miễn nhiệm hoặc sửa cơ cấu tổ chức | Từ chối 403 | `coCauToChuc.test.js` |
| `KB-193` | `HR` | Kiểm tra tổng quân số (tongQuanSo) phòng cha cộng đúng phòng con và phòng cháu | Khớp tổng đếm thực tế | `coCauToChuc.test.js` |
| `KB-194` | `HR` | Lọc GET /phongBan?trangThai=DANG_HOAT_DONG vẫn tính đúng tongQuanSo | Khớp tổng quân số | `coCauToChuc.test.js` |
| `KB-195` | `giamDoc` | Bổ nhiệm người đã có vai trò giamDoc không gán thừa quanLy | Giữ vai trò giamDoc, không ghi TU_DONG_GAN_QUAN_LY | `coCauToChuc.test.js` |

## M4 — Hợp đồng lao động & Đồng bộ bảng lương (65 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-196` | `Chưa đăng nhập` | GET /hopDong — kiểm tra quyền truy cập | HTTP 401 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-197` | `Admin` | GET /hopDong — kiểm tra quyền truy cập | HTTP 403 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-198` | `giamDoc` | GET /hopDong — kiểm tra quyền truy cập | HTTP 200 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-199` | `quanLy` | GET /hopDong — kiểm tra quyền truy cập | HTTP 403 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-200` | `HR` | GET /hopDong — kiểm tra quyền truy cập | HTTP 200 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-201` | `nhanVien` | GET /hopDong — kiểm tra quyền truy cập | HTTP 403 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-202` | `Chưa đăng nhập` | GET /hopDong/sapHetHan — kiểm tra quyền truy cập | HTTP 401 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-203` | `Admin` | GET /hopDong/sapHetHan — kiểm tra quyền truy cập | HTTP 403 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-204` | `giamDoc` | GET /hopDong/sapHetHan — kiểm tra quyền truy cập | HTTP 200 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-205` | `quanLy` | GET /hopDong/sapHetHan — kiểm tra quyền truy cập | HTTP 403 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-206` | `HR` | GET /hopDong/sapHetHan — kiểm tra quyền truy cập | HTTP 200 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-207` | `nhanVien` | GET /hopDong/sapHetHan — kiểm tra quyền truy cập | HTTP 403 | `hopDong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-208` | `Admin` | GET /hopDong/cuaToi — Admin xem hợp đồng của chính mình | 200 (có hồ sơ) / 404 (không có hồ sơ) | `hopDong.test.js` |
| `KB-209` | `Admin` | POST /hopDong — kiểm tra quyền lập hợp đồng của Admin | 201 nếu HR, 403 với các vai trò khác | `hopDong.test.js` |
| `KB-210` | `giamDoc` | GET /hopDong/cuaToi — giamDoc xem hợp đồng của chính mình | 200 (có hồ sơ) / 404 (không có hồ sơ) | `hopDong.test.js` |
| `KB-211` | `giamDoc` | POST /hopDong — kiểm tra quyền lập hợp đồng của giamDoc | 201 nếu HR, 403 với các vai trò khác | `hopDong.test.js` |
| `KB-212` | `quanLy` | GET /hopDong/cuaToi — quanLy xem hợp đồng của chính mình | 200 (có hồ sơ) / 404 (không có hồ sơ) | `hopDong.test.js` |
| `KB-213` | `quanLy` | POST /hopDong — kiểm tra quyền lập hợp đồng của quanLy | 201 nếu HR, 403 với các vai trò khác | `hopDong.test.js` |
| `KB-214` | `HR` | GET /hopDong/cuaToi — HR xem hợp đồng của chính mình | 200 (có hồ sơ) / 404 (không có hồ sơ) | `hopDong.test.js` |
| `KB-215` | `HR` | POST /hopDong — kiểm tra quyền lập hợp đồng của HR | 201 nếu HR, 403 với các vai trò khác | `hopDong.test.js` |
| `KB-216` | `nhanVien` | GET /hopDong/cuaToi — nhanVien xem hợp đồng của chính mình | 200 (có hồ sơ) / 404 (không có hồ sơ) | `hopDong.test.js` |
| `KB-217` | `nhanVien` | POST /hopDong — kiểm tra quyền lập hợp đồng của nhanVien | 201 nếu HR, 403 với các vai trò khác | `hopDong.test.js` |
| `KB-218` | `HR` | POST /hopDong với duongDanFileHopDong độc hại 'javascript:alert(1)' | Từ chối 400 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-219` | `HR` | POST /hopDong với duongDanFileHopDong độc hại 'data:text/html,<h1>x</h1>' | Từ chối 400 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-220` | `HR` | POST /hopDong với duongDanFileHopDong độc hại 'vbscript:msgbox(1)' | Từ chối 400 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-221` | `HR` | POST /hopDong với duongDanFileHopDong độc hại '/files/../etc/passwd' | Từ chối 400 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-222` | `HR` | Lập hợp đồng THU_VIEC hợp lệ (<= 180 ngày) | 201 + ghi lichsuhopdong TAO_MOI | `hopDong.test.js` |
| `KB-223` | `HR` | Lập hợp đồng THU_VIEC vượt 180 ngày | Từ chối 400 | `hopDong.test.js` |
| `KB-224` | `HR` | Lập hợp đồng XAC_DINH_THOI_HAN hợp lệ (<= 36 tháng) | 201 | `hopDong.test.js` |
| `KB-225` | `HR` | Lập hợp đồng XAC_DINH_THOI_HAN vượt 36 tháng | Từ chối 400 | `hopDong.test.js` |
| `KB-226` | `HR` | Lập hợp đồng KHONG_XAC_DINH_THOI_HAN có ngayKetThuc | Từ chối 400 | `hopDong.test.js` |
| `KB-227` | `HR` | Lập hợp đồng xác định/thử việc thiếu ngayKetThuc hoặc ngayKetThuc <= ngayBatDau | Từ chối 400 | `hopDong.test.js` |
| `KB-228` | `HR` | Lập hợp đồng ngayBatDau trước ngayVaoLam hoặc sau hôm nay > 180 ngày | Từ chối 400 | `hopDong.test.js` |
| `KB-229` | `HR` | Lập hợp đồng trùng khoảng thời gian với hợp đồng HIEU_LUC hoặc DA_CHAM_DUT | Từ chối 409 | `hopDong.test.js` |
| `KB-230` | `HR` | Lập hợp đồng cho nhân viên DA_NGHI_VIEC | Từ chối 409 | `hopDong.test.js` |
| `KB-231` | `HR` | Lập hợp đồng cho chính mình (tự lập) | Từ chối 403 | `hopDong.test.js` |
| `KB-232` | `HR` | Tài khoản HR không có nhanVienId gọi lập/gia hạn/điều chỉnh/chấm dứt (kể cả ID lạ) | Từ chối 403 trước 404 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-233` | `HR` | Lập hợp đồng với luongCoBan <= 0 hoặc mucPhuCap âm hoặc >2 chữ số thập phân | Từ chối 400 | `hopDong.test.js` |
| `KB-234` | `HR` | Lập hợp đồng với duongDanFileHopDong: [] hoặc lyDo: [] (type-confusion) | Từ chối 400 (không 500) | `qa666KichBan5VaiTro.test.js` |
| `KB-235` | `HR` | Gia hạn hợp đồng XAC_DINH_THOI_HAN hợp lệ | 200 + ghi lichsuhopdong GIA_HAN | `hopDong.test.js` |
| `KB-236` | `HR` | Gia hạn hợp đồng THU_VIEC hoặc KHONG_XAC_DINH_THOI_HAN | Từ chối 409 | `hopDong.test.js` |
| `KB-237` | `HR` | Gia hạn hợp đồng đã HET_HAN hoặc DA_CHAM_DUT | Từ chối 409 | `hopDong.test.js` |
| `KB-238` | `HR` | Gia hạn hợp đồng vượt tổng 36 tháng hoặc ngày mới <= ngày cũ | Từ chối 400 | `hopDong.test.js` |
| `KB-239` | `HR` | Gia hạn hợp đồng trùng thời gian với hợp đồng khác | Từ chối 409 | `hopDong.test.js` |
| `KB-240` | `HR` | Gia hạn hợp đồng của nhân viên DA_NGHI_VIEC | Từ chối 409 | `hopDong.test.js` |
| `KB-241` | `HR` | Điều chỉnh lương cơ bản / phụ cấp / đường dẫn file hợp đồng HIEU_LUC | 200, nhật ký không ghi số tiền | `hopDong.test.js` |
| `KB-242` | `HR` | Điều chỉnh hợp đồng khi không có trường nào thay đổi | Từ chối 400 | `hopDong.test.js` |
| `KB-243` | `HR` | Điều chỉnh hợp đồng không HIEU_LUC (HET_HAN / DA_CHAM_DUT) | Từ chối 409 | `hopDong.test.js` |
| `KB-244` | `HR` | Điều chỉnh hợp đồng của nhân viên DA_NGHI_VIEC | Từ chối 409 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-245` | `HR` | Điều chỉnh hợp đồng thiếu lý do bắt buộc | Từ chối 400 | `hopDong.test.js` |
| `KB-246` | `HR` | Chấm dứt hợp đồng HIEU_LUC với ngayChamDut hợp lệ | 200 + ngayKetThuc = ngayChamDut | `hopDong.test.js` |
| `KB-247` | `HR` | Chấm dứt hợp đồng đã DA_CHAM_DUT trước đó | Từ chối 409 | `hopDong.test.js` |
| `KB-248` | `HR` | Chấm dứt hợp đồng HET_HAN ghi trangThaiCu = HIEU_LUC trong lịch sử | 200 đúng chuẩn audit | `hopDong.test.js` |
| `KB-249` | `HR` | Chấm dứt hợp đồng với ngayChamDut < ngayBatDau hoặc > ngayKetThuc | Từ chối 400 | `hopDong.test.js` |
| `KB-250` | `HR` | Chấm dứt hợp đồng không thời hạn với ngayChamDut = '9999-12-31' | Từ chối 400 (chặn vượt trần 180 ngày) | `qa666KichBan5VaiTro.test.js` |
| `KB-251` | `nhanVien` | Đoán ID hợp đồng của nhân viên khác qua GET /hopDong/:id | Trả 404 (không lộ tồn tại) | `hopDong.test.js` |
| `KB-252` | `quanLy` | Đoán ID hợp đồng của nhân viên trong phòng qua GET /hopDong/:id | Trả 404 (quanLy không xem hợp đồng người khác) | `hopDong.test.js` |
| `KB-253` | `HR` | Đổi lương/phụ cấp hợp đồng khi tháng đó có bảng lương BAN_NHAP | 200 kèm canhBao nhắc bấm Tính lại | `dongBoHopDongLuong.test.js` |
| `KB-254` | `HR` | Gửi duyệt bảng lương BAN_NHAP cũ hơn thay đổi hợp đồng | Từ chối 409 bắt buộc Tính lại | `dongBoHopDongLuong.test.js` |
| `KB-255` | `giamDoc` | Duyệt bảng lương CHO_DUYET sau khi hợp đồng tháng đó vừa bị thay đổi | Từ chối 409 (kể cả khi chạy đồng thời) | `luongService.js, dongBoHopDongLuong.test.js` |
| `KB-256` | `HR` | Đổi chỉ đường dẫn file hợp đồng không làm bảng lương bị coi là cũ | Gửi duyệt vẫn 200 | `dongBoHopDongLuong.test.js` |
| `KB-257` | `HR` | Chấm dứt hợp đồng ở tháng sau không chặn bảng lương tháng trước | Gửi duyệt tháng trước 200 | `dongBoHopDongLuong.test.js` |
| `KB-258` | `HR` | Thay đổi hợp đồng ảnh hưởng bảng lương DA_DUYET trả cảnh báo điều chỉnh kỳ sau | 200 kèm canhBao | `dongBoHopDongLuong.test.js` |
| `KB-259` | `HR` | GET /hopDong/sapHetHan?soNgay=30 trả đúng danh sách sắp hết hạn và quá hạn | 200 đúng phạm vi ngày | `hopDong.test.js` |
| `KB-260` | `giamDoc` | Thử gọi gia hạn / điều chỉnh / chấm dứt hợp đồng | Từ chối 403 | `hopDong.test.js` |

## M5 — Chấm công, Check-in/out, Chốt công & Điều chỉnh công (65 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-261` | `Chưa đăng nhập` | GET /chamCong/bangCong — kiểm tra phân quyền | HTTP 401 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-262` | `Admin` | GET /chamCong/bangCong — kiểm tra phân quyền | HTTP 403 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-263` | `giamDoc` | GET /chamCong/bangCong — kiểm tra phân quyền | HTTP 200 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-264` | `quanLy` | GET /chamCong/bangCong — kiểm tra phân quyền | HTTP 200 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-265` | `HR` | GET /chamCong/bangCong — kiểm tra phân quyền | HTTP 200 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-266` | `nhanVien` | GET /chamCong/bangCong — kiểm tra phân quyền | HTTP 403 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-267` | `Chưa đăng nhập` | GET /dieuChinhCong — kiểm tra phân quyền | HTTP 401 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-268` | `Admin` | GET /dieuChinhCong — kiểm tra phân quyền | HTTP 403 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-269` | `giamDoc` | GET /dieuChinhCong — kiểm tra phân quyền | HTTP 200 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-270` | `quanLy` | GET /dieuChinhCong — kiểm tra phân quyền | HTTP 200 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-271` | `HR` | GET /dieuChinhCong — kiểm tra phân quyền | HTTP 200 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-272` | `nhanVien` | GET /dieuChinhCong — kiểm tra phân quyền | HTTP 403 | `chamCong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-273` | `Admin` | POST /chamCong/checkIn & /checkOut — Admin chấm công hàng ngày | 200/201 tính đúng đi muộn, về sớm, giờ công, OT | `chamCong.test.js` |
| `KB-274` | `Admin` | GET /chamCong/cuaToi — Admin xem lịch công cá nhân | 200 đúng tháng và tổng hợp | `chamCong.test.js` |
| `KB-275` | `Admin` | POST /dieuChinhCong — Admin gửi yêu cầu điều chỉnh công của chính mình | 201 trạng thái CHO_DUYET | `chamCong.test.js` |
| `KB-276` | `giamDoc` | POST /chamCong/checkIn & /checkOut — giamDoc chấm công hàng ngày | 200/201 tính đúng đi muộn, về sớm, giờ công, OT | `chamCong.test.js` |
| `KB-277` | `giamDoc` | GET /chamCong/cuaToi — giamDoc xem lịch công cá nhân | 200 đúng tháng và tổng hợp | `chamCong.test.js` |
| `KB-278` | `giamDoc` | POST /dieuChinhCong — giamDoc gửi yêu cầu điều chỉnh công của chính mình | 201 trạng thái CHO_DUYET | `chamCong.test.js` |
| `KB-279` | `quanLy` | POST /chamCong/checkIn & /checkOut — quanLy chấm công hàng ngày | 200/201 tính đúng đi muộn, về sớm, giờ công, OT | `chamCong.test.js` |
| `KB-280` | `quanLy` | GET /chamCong/cuaToi — quanLy xem lịch công cá nhân | 200 đúng tháng và tổng hợp | `chamCong.test.js` |
| `KB-281` | `quanLy` | POST /dieuChinhCong — quanLy gửi yêu cầu điều chỉnh công của chính mình | 201 trạng thái CHO_DUYET | `chamCong.test.js` |
| `KB-282` | `HR` | POST /chamCong/checkIn & /checkOut — HR chấm công hàng ngày | 200/201 tính đúng đi muộn, về sớm, giờ công, OT | `chamCong.test.js` |
| `KB-283` | `HR` | GET /chamCong/cuaToi — HR xem lịch công cá nhân | 200 đúng tháng và tổng hợp | `chamCong.test.js` |
| `KB-284` | `HR` | POST /dieuChinhCong — HR gửi yêu cầu điều chỉnh công của chính mình | 201 trạng thái CHO_DUYET | `chamCong.test.js` |
| `KB-285` | `nhanVien` | POST /chamCong/checkIn & /checkOut — nhanVien chấm công hàng ngày | 200/201 tính đúng đi muộn, về sớm, giờ công, OT | `chamCong.test.js` |
| `KB-286` | `nhanVien` | GET /chamCong/cuaToi — nhanVien xem lịch công cá nhân | 200 đúng tháng và tổng hợp | `chamCong.test.js` |
| `KB-287` | `nhanVien` | POST /dieuChinhCong — nhanVien gửi yêu cầu điều chỉnh công của chính mình | 201 trạng thái CHO_DUYET | `chamCong.test.js` |
| `KB-288` | `nhanVien` | Check-in 2 lần cùng ngày | Từ chối 409 | `chamCong.test.js` |
| `KB-289` | `nhanVien` | Check-out khi chưa check-in | Từ chối 409 | `chamCong.test.js` |
| `KB-290` | `nhanVien` | Check-out 2 lần cùng ngày | Từ chối 409 | `chamCong.test.js` |
| `KB-291` | `nhanVien` | Check-in khi nhân viên TAM_NGHI hoặc DA_NGHI_VIEC | Từ chối 403/409 | `chamCong.test.js` |
| `KB-292` | `nhanVien` | Check-in/out vào ngày thuộc tháng đã chốt công | Từ chối 409 | `chamCong.test.js` |
| `KB-293` | `nhanVien` | Tài khoản không có nhanVienId gọi check-in/out/cuaToi | Từ chối 403 | `chamCong.test.js` |
| `KB-294` | `nhanVien` | Tính chỉ số công: vào đúng 08:00 ra 17:00 (trừ 1h nghỉ trưa = 8h, không muộn/sớm) | soGioLamThucTe=8, diMuon=0, veSom=0 | `chamCong.test.js` |
| `KB-295` | `nhanVien` | Tính chỉ số công: vào 08:16 (>15p ân hạn) bị tính đi muộn | diMuon=1 | `chamCong.test.js` |
| `KB-296` | `nhanVien` | Tính chỉ số công: ra 16:59 bị tính về sớm | veSom=1 | `chamCong.test.js` |
| `KB-297` | `nhanVien` | Tính chỉ số công: làm thêm sau 17:00 tối thiểu 0.5h tính OT | soGioLamThemOT > 0 | `chamCong.test.js` |
| `KB-298` | `nhanVien` | Tính chỉ số công: làm Thứ 7 / Chủ nhật / Ngày lễ tính toàn bộ giờ là OT | soGioLamThemOT = soGioLamThucTe | `chamCong.test.js` |
| `KB-299` | `nhanVien` | Gửi điều chỉnh công không có cả giờ vào và giờ ra | Từ chối 400 | `chamCong.test.js` |
| `KB-300` | `nhanVien` | Gửi điều chỉnh công cho ngày tương lai hoặc giờ tương lai hôm nay | Từ chối 400 | `chamCong.test.js` |
| `KB-301` | `nhanVien` | Gửi điều chỉnh công cho ngày trước ngayVaoLam | Từ chối 400 | `chamCong.test.js` |
| `KB-302` | `nhanVien` | Gửi điều chỉnh công cho ngày đã có yêu cầu CHO_DUYET | Từ chối 409 | `chamCong.test.js` |
| `KB-303` | `nhanVien` | Gửi điều chỉnh công chỉ sửa giờ ra khi ngày đó chưa có bản ghi chấm công | Từ chối 400 | `chamCong.test.js` |
| `KB-304` | `nhanVien` | Gửi điều chỉnh công với gioRaDeXuat <= gioVaoDeXuat | Từ chối 400 | `chamCong.test.js` |
| `KB-305` | `nhanVien` | Gửi điều chỉnh công trùng y hệt giờ hiện tại | Từ chối 400 | `chamCong.test.js` |
| `KB-306` | `nhanVien` | Gửi điều chỉnh công thuộc tháng đã chốt công | Từ chối 409 | `chamCong.test.js` |
| `KB-307` | `nhanVien` | Nhân viên TAM_NGHI vẫn gửi được điều chỉnh công cho ngày đã làm trước đó | 201 | `chamCong.test.js` |
| `KB-308` | `quanLy` | Duyệt điều chỉnh công của nhân viên phòng mình | 200 + cập nhật banghichamcong DA_DIEU_CHINH | `chamCong.test.js` |
| `KB-309` | `quanLy` | Tự duyệt yêu cầu điều chỉnh công của chính mình | Từ chối 403 | `chamCong.test.js` |
| `KB-310` | `quanLy` | Duyệt yêu cầu điều chỉnh công của nhân viên phòng ngoài phạm vi | Từ chối 403 | `chamCong.test.js` |
| `KB-311` | `HR` | Duyệt điều chỉnh công toàn công ty (trừ của chính mình) | 200 | `chamCong.test.js` |
| `KB-312` | `giamDoc` | Duyệt điều chỉnh công toàn công ty (trừ của chính mình) | 200 | `chamCong.test.js` |
| `KB-313` | `HR` | Từ chối yêu cầu điều chỉnh công kèm lý do | 200 trạng thái TU_CHOI | `chamCong.test.js` |
| `KB-314` | `HR` | Từ chối yêu cầu điều chỉnh công thuộc tháng đã chốt công | Từ chối 409 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-315` | `HR` | Duyệt / từ chối lại yêu cầu đã xử lý trước đó | Từ chối 409 | `chamCong.test.js` |
| `KB-316` | `HR` | Chốt công tháng hiện tại hoặc tháng tương lai | Từ chối 400 | `chamCong.test.js` |
| `KB-317` | `HR` | Chốt công tháng đã chốt rồi | Từ chối 409 | `chamCong.test.js` |
| `KB-318` | `HR` | Chốt công khi còn yêu cầu điều chỉnh công CHO_DUYET trong tháng | Từ chối 409 | `chamCong.test.js` |
| `KB-319` | `HR` | Chốt công khi còn đơn nghỉ phép CHO_DUYET trong tháng | Từ chối 409 | `chamCong.test.js` |
| `KB-320` | `HR` | Chốt công khi còn ngày công thiếu check-out trong tháng | Từ chối 409 | `chamCong.test.js` |
| `KB-321` | `HR` | Chốt công tháng quá khứ sạch dữ liệu | 200 + ghi CHOT_CONG_THANG | `chamCong.test.js` |
| `KB-322` | `giamDoc` | Thử gọi chốt công tháng (chỉ HR được chốt) | Từ chối 403 | `chamCong.test.js` |
| `KB-323` | `quanLy` | Xem bảng công /chamCong/bangCong chỉ thấy nhân viên phòng mình | Đúng phạm vi phòng ban | `chamCong.test.js` |
| `KB-324` | `quanLy` | Xem chi tiết công /chamCong/bangCong/:nvId ngoài phạm vi | Trả 404 | `chamCong.test.js` |
| `KB-325` | `nhanVien` | Đoán ID yêu cầu điều chỉnh của người khác qua duyệt/từ chối | Từ chối 403 | `chamCong.test.js` |

## M6 — Nghỉ phép, Quỹ phép, Giới hạn năm/ốm đau, Chuỗi duyệt & Ngày lễ (70 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-326` | `Chưa đăng nhập` | GET /donNghiPhep — kiểm tra phân quyền | HTTP 401 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-327` | `Admin` | GET /donNghiPhep — kiểm tra phân quyền | HTTP 403 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-328` | `giamDoc` | GET /donNghiPhep — kiểm tra phân quyền | HTTP 200 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-329` | `quanLy` | GET /donNghiPhep — kiểm tra phân quyền | HTTP 200 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-330` | `HR` | GET /donNghiPhep — kiểm tra phân quyền | HTTP 200 (HR xem toàn công ty, không duyệt) | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-331` | `nhanVien` | GET /donNghiPhep — kiểm tra phân quyền | HTTP 403 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-332` | `Chưa đăng nhập` | GET /quyPhep — kiểm tra phân quyền | HTTP 401 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-333` | `Admin` | GET /quyPhep — kiểm tra phân quyền | HTTP 403 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-334` | `giamDoc` | GET /quyPhep — kiểm tra phân quyền | HTTP 200 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-335` | `quanLy` | GET /quyPhep — kiểm tra phân quyền | HTTP 200 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-336` | `HR` | GET /quyPhep — kiểm tra phân quyền | HTTP 200 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-337` | `nhanVien` | GET /quyPhep — kiểm tra phân quyền | HTTP 403 | `nghiPhep.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-338` | `Admin` | GET /quyPhep/cuaToi — Admin xem quỹ phép & hanMucTheoLoai của chính mình | 200 đúng số dư, bỏ qua query nhanVienId lạ | `qaGioiHanDonNghi.test.js` |
| `KB-339` | `Admin` | POST /donNghiPhep — Admin tạo đơn nghỉ phép năm hợp lệ | 201 trạng thái CHO_DUYET, giữ chỗ quỹ | `nghiPhep.test.js` |
| `KB-340` | `giamDoc` | GET /quyPhep/cuaToi — giamDoc xem quỹ phép & hanMucTheoLoai của chính mình | 200 đúng số dư, bỏ qua query nhanVienId lạ | `qaGioiHanDonNghi.test.js` |
| `KB-341` | `giamDoc` | POST /donNghiPhep — giamDoc tạo đơn nghỉ phép năm hợp lệ | 201 trạng thái CHO_DUYET, giữ chỗ quỹ | `nghiPhep.test.js` |
| `KB-342` | `quanLy` | GET /quyPhep/cuaToi — quanLy xem quỹ phép & hanMucTheoLoai của chính mình | 200 đúng số dư, bỏ qua query nhanVienId lạ | `qaGioiHanDonNghi.test.js` |
| `KB-343` | `quanLy` | POST /donNghiPhep — quanLy tạo đơn nghỉ phép năm hợp lệ | 201 trạng thái CHO_DUYET, giữ chỗ quỹ | `nghiPhep.test.js` |
| `KB-344` | `HR` | GET /quyPhep/cuaToi — HR xem quỹ phép & hanMucTheoLoai của chính mình | 200 đúng số dư, bỏ qua query nhanVienId lạ | `qaGioiHanDonNghi.test.js` |
| `KB-345` | `HR` | POST /donNghiPhep — HR tạo đơn nghỉ phép năm hợp lệ | 201 trạng thái CHO_DUYET, giữ chỗ quỹ | `nghiPhep.test.js` |
| `KB-346` | `nhanVien` | GET /quyPhep/cuaToi — nhanVien xem quỹ phép & hanMucTheoLoai của chính mình | 200 đúng số dư, bỏ qua query nhanVienId lạ | `qaGioiHanDonNghi.test.js` |
| `KB-347` | `nhanVien` | POST /donNghiPhep — nhanVien tạo đơn nghỉ phép năm hợp lệ | 201 trạng thái CHO_DUYET, giữ chỗ quỹ | `nghiPhep.test.js` |
| `KB-348` | `nhanVien` | Tạo đơn nghỉ rơi hoàn toàn vào T7/CN hoặc ngày lễ/nghỉ bù (0 ngày làm việc) | Từ chối 400 | `qaGioiHanDonNghi.test.js` |
| `KB-349` | `nhanVien` | Tạo đơn nghỉ nửa ngày (0.5 ngày) hợp lệ và 2 đơn nửa ngày cùng 1 ngày (sáng+chiều) | 201, đơn thứ 3 cùng ngày bị 409 | `qaGioiHanDonNghi.test.js` |
| `KB-350` | `nhanVien` | Tạo đơn nửa ngày nhưng ngayBatDau != ngayKetThuc | Từ chối 400 | `nghiPhep.test.js` |
| `KB-351` | `nhanVien` | Tạo đơn vắt ngang 2 năm (VD 30/12 -> 02/01) | Từ chối 400 | `nghiPhep.test.js` |
| `KB-352` | `nhanVien` | Tạo đơn trùng ngày với đơn CHO_DUYET hoặc DA_DUYET | Từ chối 409 | `nghiPhep.test.js` |
| `KB-353` | `nhanVien` | Tạo đơn trừ quỹ phép vượt quá số ngày còn lại | Từ chối 409 | `nghiPhep.test.js` |
| `KB-354` | `nhanVien` | Tạo đơn khi chưa được cấp quỹ phép năm đó | Từ chối 409 | `nghiPhep.test.js` |
| `KB-355` | `nhanVien` | Tạo đơn thuộc tháng đã chốt công | Từ chối 409 | `nghiPhep.test.js` |
| `KB-356` | `nhanVien` | Nghỉ ốm đau (OM_DAU): thâm niên < 15 năm giới hạn 30 ngày/năm | Vượt 30 ngày bị 409 | `nghiPhepGioiHanNam.test.js` |
| `KB-357` | `nhanVien` | Nghỉ ốm đau (OM_DAU): thâm niên 15..29 năm giới hạn 40 ngày/năm (ranh giới 01/01) | Đạt 40 ngày 201, vượt 40 bị 409 | `nghiPhepGioiHanNam.test.js` |
| `KB-358` | `nhanVien` | Nghỉ ốm đau (OM_DAU): thâm niên >= 30 năm giới hạn 60 ngày/năm | Đạt 60 ngày 201, vượt 60 bị 409 | `nghiPhepGioiHanNam.test.js` |
| `KB-359` | `nhanVien` | Nghỉ kết hôn (KET_HON): giới hạn 3 ngày/năm (gồm tổng đã duyệt + chờ duyệt) | Vượt 3 ngày bị 409 | `nghiPhepGioiHanNam.test.js` |
| `KB-360` | `nhanVien` | Nghỉ việc hiếu/tang (TANG): giới hạn 3 ngày/năm | Vượt 3 ngày bị 409 | `nghiPhepGioiHanNam.test.js` |
| `KB-361` | `nhanVien` | Nghỉ không lương (KHONG_LUONG): không giới hạn năm (soNgayToiDa=NULL) | Tạo 40 ngày vẫn 201 | `qaGioiHanDonNghi.test.js` |
| `KB-362` | `nhanVien` | Phép năm (PHEP_NAM): không giới hạn số ngày/đơn (chỉ theo quỹ năm) | Xin 13 ngày khi đủ quỹ -> 201 | `qaGioiHanDonNghi.test.js` |
| `KB-363` | `nhanVien` | Gửi 5 đơn đồng thời vượt hạn mức năm (concurrency race) | Đúng số đơn trong hạn mức thành công, còn lại 409 | `qaGioiHanDonNghi.test.js` |
| `KB-364` | `nhanVien` | Tự hủy đơn CHO_DUYET của chính mình | 200 DA_HUY, nhả lại quỹ/hạn mức | `nghiPhep.test.js` |
| `KB-365` | `nhanVien` | Hủy đơn của người khác hoặc đơn đã DA_DUYET / TU_CHOI | 404 / 409 | `nghiPhep.test.js` |
| `KB-366` | `nhanVien` | Hủy đơn CHO_DUYET thuộc tháng đã chốt công | Từ chối 409 | `qa666KichBan5VaiTro.test.js` |
| `KB-367` | `quanLy` | Duyệt đơn <= 5 ngày của nhân viên phòng mình | 200 DA_DUYET + trừ quỹ phép năm | `nghiPhep.test.js` |
| `KB-368` | `quanLy` | Duyệt đơn > 5 ngày của nhân viên phòng mình (thuộc thẩm quyền giamDoc) | Từ chối 403 | `nghiPhep.test.js` |
| `KB-369` | `quanLy` | Tự duyệt đơn của chính mình | Từ chối 403 | `nghiPhep.test.js` |
| `KB-370` | `quanLy` | Duyệt đơn của nhân viên phòng ngoài phạm vi | Trả 404 | `nghiPhep.test.js` |
| `KB-371` | `quanLy` | Từ chối đơn CHO_DUYET kèm lý do -> nhân viên tạo lại được | 200 TU_CHOI, hoàn hạn mức | `qaGioiHanDonNghi.test.js` |
| `KB-372` | `quanLy` | Từ chối đơn thuộc tháng đã chốt công | Từ chối 409 | `qa666KichBan5VaiTro.test.js` |
| `KB-373` | `quanLy` | Trưởng bộ phận con bị khóa tài khoản (KHOA) -> đơn tự chuyển lên trưởng phòng cha | layCayPhongBan trả truongCoQuanLy=false | `qa666KichBan5VaiTro.test.js` |
| `KB-374` | `giamDoc` | Duyệt đơn > 5 ngày và đơn của trưởng bộ phận | 200 DA_DUYET | `nghiPhep.test.js` |
| `KB-375` | `giamDoc` | Duyệt đơn khi HR vừa hạ soNgayToiDa sau lúc tạo đơn (không chặn ngược) | 200 DA_DUYET | `qaGioiHanDonNghi.test.js` |
| `KB-376` | `giamDoc` | Tự duyệt đơn của chính mình khi còn giamDoc khác hoạt động | Từ chối 403 | `nghiPhep.test.js` |
| `KB-377` | `giamDoc` | Tự duyệt đơn của chính mình khi là giamDoc hoạt động duy nhất | 200 theo quy tắc duyệt cấp cao nhất | `nghiPhep.test.js` |
| `KB-378` | `HR` | Thử duyệt hoặc từ chối đơn nghỉ phép | Từ chối 403 (HR không duyệt đơn nghỉ phép) | `qaGioiHanDonNghi.test.js` |
| `KB-379` | `HR` | Cấp quỹ phép năm hàng loạt theo thâm niên BLLĐ (12 + 1 mỗi 5 năm, tỷ lệ vào giữa năm) | 200, không ghi đè người đã có quỹ | `nghiPhep.test.js` |
| `KB-380` | `HR` | Sửa quỹ phép năm của nhân viên khác (bước 0.5 ngày) | 200 | `nghiPhep.test.js` |
| `KB-381` | `HR` | Sửa quỹ phép xuống thấp hơn số ngày đã nghỉ + chờ duyệt | Từ chối 409 | `nghiPhep.test.js` |
| `KB-382` | `HR` | Tự sửa quỹ phép của chính mình | Từ chối 403 | `nghiPhep.test.js` |
| `KB-383` | `HR` | Thêm loại nghỉ phép mới (trừ quỹ & không trừ quỹ) | 201 | `qaGioiHanDonNghi.test.js` |
| `KB-384` | `HR` | Đổi cờ truVaoQuyPhepNam / coLuong khi loại chưa có đơn vs đã có đơn | Chưa có đơn 200, đã có đơn 409 | `qaGioiHanDonNghi.test.js` |
| `KB-385` | `HR` | Ngừng áp dụng loại nghỉ phép -> nhân viên không tạo đơn mới loại đó được | Tạo đơn mới 409 | `nghiPhep.test.js` |
| `KB-386` | `nhanVien` | GET /ngayLe?nam=2026,2027,2028 trả đúng ngày lễ và nghỉ bù (Điều 111-112) | 2027-05-03 bù 01/5; 2028-05-02 bù 30/4 | `ngayLe.test.js` |
| `KB-387` | `nhanVien` | Năm 2022 có 30/4 T7 & 01/5 CN -> bù 2 ngày liên tiếp 02/5 và 03/5 | Không trùng ngày bù | `ngayLe.test.js` |
| `KB-388` | `quanLy` | Xem lịch nghỉ phòng ban /donNghiPhep/lichNghi chỉ thấy phòng mình | 200 đúng phạm vi | `nghiPhep.test.js` |
| `KB-389` | `HR` | Xem lịch nghỉ toàn công ty /donNghiPhep/lichNghi | 200 toàn công ty | `nghiPhep.test.js` |
| `KB-390` | `Admin` | Gọi các endpoint quản lý quỹ phép / loại nghỉ phép | Từ chối 403 | `nghiPhep.test.js` |
| `KB-391` | `nhanVien` | Tạo đơn nghỉ khi tài khoản chưa gắn hồ sơ (nhanVienId=null) | Từ chối 403 | `nghiPhep.test.js` |
| `KB-392` | `HR` | Tạo đơn nghỉ phép cho chính mình -> trưởng phòng/giamDoc duyệt | 201 CHO_DUYET | `nghiPhep.test.js` |
| `KB-393` | `quanLy` | Tạo đơn nghỉ phép cho chính mình -> chuyển lên trưởng phòng cha hoặc giamDoc | 201 đúng nguoiDuyetDuKien | `nghiPhep.test.js` |
| `KB-394` | `Admin` | Tạo đơn nghỉ phép cho chính mình (khi có hồ sơ NV0001) | 201 CHO_DUYET | `nghiPhep.test.js` |
| `KB-395` | `nhanVien` | Đơn nghỉ không trừ quỹ có soNgayToiDa=NULL không hiện trong hanMucTheoLoai | Khớp thiết kế | `qaGioiHanDonNghi.test.js` |

## M7 — Lương, OT, Bảo hiểm, Thuế TNCN, Sửa tay, Duyệt/Trả lại & Báo cáo (65 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-396` | `Chưa đăng nhập` | GET /bangLuong — kiểm tra phân quyền | HTTP 401 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-397` | `Admin` | GET /bangLuong — kiểm tra phân quyền | HTTP 403 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-398` | `giamDoc` | GET /bangLuong — kiểm tra phân quyền | HTTP 200 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-399` | `quanLy` | GET /bangLuong — kiểm tra phân quyền | HTTP 403 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-400` | `HR` | GET /bangLuong — kiểm tra phân quyền | HTTP 200 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-401` | `nhanVien` | GET /bangLuong — kiểm tra phân quyền | HTTP 403 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-402` | `Chưa đăng nhập` | GET /bangLuong/baoCao — kiểm tra phân quyền | HTTP 401 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-403` | `Admin` | GET /bangLuong/baoCao — kiểm tra phân quyền | HTTP 403 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-404` | `giamDoc` | GET /bangLuong/baoCao — kiểm tra phân quyền | HTTP 200 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-405` | `quanLy` | GET /bangLuong/baoCao — kiểm tra phân quyền | HTTP 403 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-406` | `HR` | GET /bangLuong/baoCao — kiểm tra phân quyền | HTTP 200 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-407` | `nhanVien` | GET /bangLuong/baoCao — kiểm tra phân quyền | HTTP 403 | `luong.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-408` | `Admin` | GET /phieuLuong/cuaToi — Admin xem phiếu lương đã duyệt của chính mình | 200, ẩn hoàn toàn bảng BAN_NHAP/CHO_DUYET | `luong.test.js, qaDeXuat10.test.js` |
| `KB-409` | `Admin` | POST /bangLuong — kiểm tra quyền lập bảng lương của Admin | 201 nếu HR, 403 với các vai trò khác | `luong.test.js` |
| `KB-410` | `giamDoc` | GET /phieuLuong/cuaToi — giamDoc xem phiếu lương đã duyệt của chính mình | 200, ẩn hoàn toàn bảng BAN_NHAP/CHO_DUYET | `luong.test.js, qaDeXuat10.test.js` |
| `KB-411` | `giamDoc` | POST /bangLuong — kiểm tra quyền lập bảng lương của giamDoc | 201 nếu HR, 403 với các vai trò khác | `luong.test.js` |
| `KB-412` | `quanLy` | GET /phieuLuong/cuaToi — quanLy xem phiếu lương đã duyệt của chính mình | 200, ẩn hoàn toàn bảng BAN_NHAP/CHO_DUYET | `luong.test.js, qaDeXuat10.test.js` |
| `KB-413` | `quanLy` | POST /bangLuong — kiểm tra quyền lập bảng lương của quanLy | 201 nếu HR, 403 với các vai trò khác | `luong.test.js` |
| `KB-414` | `HR` | GET /phieuLuong/cuaToi — HR xem phiếu lương đã duyệt của chính mình | 200, ẩn hoàn toàn bảng BAN_NHAP/CHO_DUYET | `luong.test.js, qaDeXuat10.test.js` |
| `KB-415` | `HR` | POST /bangLuong — kiểm tra quyền lập bảng lương của HR | 201 nếu HR, 403 với các vai trò khác | `luong.test.js` |
| `KB-416` | `nhanVien` | GET /phieuLuong/cuaToi — nhanVien xem phiếu lương đã duyệt của chính mình | 200, ẩn hoàn toàn bảng BAN_NHAP/CHO_DUYET | `luong.test.js, qaDeXuat10.test.js` |
| `KB-417` | `nhanVien` | POST /bangLuong — kiểm tra quyền lập bảng lương của nhanVien | 201 nếu HR, 403 với các vai trò khác | `luong.test.js` |
| `KB-418` | `HR` | Lập bảng lương khi tháng chưa chốt công | Từ chối 409 | `luong.test.js` |
| `KB-419` | `HR` | Lập bảng lương cho tháng đã có bảng lương rồi | Từ chối 409 | `luong.test.js` |
| `KB-420` | `HR` | Lập bảng lương tháng đã chốt công thành công -> BAN_NHAP | 201 sinh đầy đủ phiếu hợp lệ | `luong.test.js` |
| `KB-421` | `HR` | Nhân viên DA_NGHI_VIEC vẫn có phiếu nếu có ngày chấm công hoặc đơn nghỉ có lương trong tháng | Có phiếu trong bảng lương | `luongRepository.js` |
| `KB-422` | `HR` | Tính ngày công: đơn nghỉ cả ngày có lương = 1, không lương = 0, nửa ngày có lương + chấm công = 1 | Đúng công thức tinhNgayCong | `luong.test.js` |
| `KB-423` | `HR` | Tính OT ngày thường 150%, T7/CN 200%, ngày lễ 300% | Đúng heSoLamThemCuaNgay | `ngayLe.test.js` |
| `KB-424` | `HR` | Tính OT ngày lễ rơi cuối tuần (30/04/2028 CN, 01/01/2028 T7) hưởng 300% | heSoLamThemCuaNgay trả 3 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-425` | `HR` | Tính bảo hiểm 10.5% (BHXH 8% + BHYT 1.5% + BHTN 1%) có trần đóng bảo hiểm | Khớp tinhBaoHiem | `luong.test.js` |
| `KB-426` | `HR` | Nghỉ không công >= 14 ngày trong tháng không đóng bảo hiểm (0đ) | khauTruBaoHiem = 0 | `luong.test.js` |
| `KB-427` | `HR` | Thuế TNCN lũy tiến 7 bậc sau giảm trừ bản thân 11 triệu và bảo hiểm | Khớp tinhThueTncn | `luong.test.js` |
| `KB-428` | `HR` | Phạt kỷ luật vượt tổng thu nhập -> cắt phạt để thực lĩnh >= 0 và trả cảnh báo | thucLinh >= 0 + canhBao | `khenThuongKyLuat.test.js` |
| `KB-429` | `HR` | Tính thưởng KPI đã nghiệm thu trong tháng tự động cộng vào thuongKPI | Khớp thuongKpiLuong.test.js | `thuongKpiLuong.test.js` |
| `KB-430` | `HR` | Sửa tay phiếu lương khi bảng BAN_NHAP (ngày công, OT, thưởng/phạt, phụ cấp) | 200 + tự tính lại bảo hiểm & thuế TNCN | `luong.test.js` |
| `KB-431` | `HR` | Tự sửa phiếu lương của chính mình | Từ chối 403 | `luong.test.js` |
| `KB-432` | `HR` | Sửa phiếu lương khi bảng đã CHO_DUYET hoặc DA_DUYET | Từ chối 409 | `luong.test.js` |
| `KB-433` | `HR` | Sửa ngày công vượt ngayCongChuan hoặc không theo bước 0.5 | Từ chối 400 | `luong.test.js` |
| `KB-434` | `HR` | Sửa phiếu lương không đổi giá trị nào | Từ chối 400 | `luong.test.js` |
| `KB-435` | `HR` | Đổi ngày công mà không nhập phụ cấp -> tự chia lại phụ cấp hợp đồng | tongPhuCap cập nhật theo tỷ lệ | `luong.test.js` |
| `KB-436` | `HR` | Bấm Tính lại bảng lương BAN_NHAP cập nhật theo dữ liệu mới nhất | 200, giữ LOCK IN SHARE MODE | `luong.test.js` |
| `KB-437` | `HR` | Tính lại bảng lương khi đã CHO_DUYET hoặc DA_DUYET | Từ chối 409 | `luong.test.js` |
| `KB-438` | `HR` | Xóa bảng lương BAN_NHAP | 200 xóa toàn bộ phiếu nháp | `luong.test.js` |
| `KB-439` | `HR` | Xóa bảng lương CHO_DUYET hoặc DA_DUYET | Từ chối 409 | `luong.test.js` |
| `KB-440` | `HR` | Gửi duyệt bảng lương BAN_NHAP -> CHO_DUYET | 200 | `luong.test.js` |
| `KB-441` | `HR` | Gửi duyệt bảng lương khi chưa ở BAN_NHAP | Từ chối 409 | `luong.test.js` |
| `KB-442` | `giamDoc` | Duyệt bảng lương CHO_DUYET -> DA_DUYET (công bố phiếu cho nhân viên) | 200 | `luong.test.js` |
| `KB-443` | `giamDoc+HR` | Người từng lập hoặc tính lại bảng lương cố gắng tự duyệt / trả lại | Từ chối 403 (tách người lập / người duyệt) | `luong.test.js` |
| `KB-444` | `giamDoc` | Duyệt bảng lương khi hợp đồng vừa đổi đồng thời (REPEATABLE READ race) | khoaHopDongTheoThang trước SELECT -> chặn 409 | `luongService.js` |
| `KB-445` | `giamDoc` | Trả lại bảng lương CHO_DUYET về BAN_NHAP kèm lý do | 200 + ghi TRA_LAI_BANG_LUONG | `luong.test.js` |
| `KB-446` | `giamDoc` | Trả lại bảng lương thiếu lý do | Từ chối 400 | `luong.test.js` |
| `KB-447` | `HR` | Thử tự duyệt hoặc trả lại bảng lương | Từ chối 403 | `luong.test.js` |
| `KB-448` | `HR` | Xuất Excel bảng lương kèm cột 'Quyết định KT/KL trong tháng' và chống CSV injection | 200 text/csv UTF-8 BOM | `luong.test.js` |
| `KB-449` | `giamDoc` | Xuất Excel bảng lương và xem báo cáo quỹ lương theo tháng & phòng ban | 200 chỉ tính bảng DA_DUYET | `luong.test.js` |
| `KB-450` | `quanLy` | Thử xuất Excel bảng lương hoặc xem phiếu lương nhân viên trong phòng | 403 / 404 (quanLy không xem lương người khác) | `qaDeXuat10.test.js` |
| `KB-451` | `nhanVien` | Đoán ID phiếu lương của người khác qua GET /phieuLuong/:id | Trả 404 | `qaDeXuat10.test.js` |
| `KB-452` | `nhanVien` | Xem chi tiết phiếu lương của mình thấy đúng cacQuyetDinhKtkl trong tháng | Không lẫn quyết định người khác | `qaDeXuat10.test.js` |
| `KB-453` | `Admin` | Đoán ID bảng lương hoặc phiếu lương của người khác | 403 / 404 | `luong.test.js` |
| `KB-454` | `HR` | Lập bảng lương khi tài khoản không có nhanVienId | Từ chối 403 | `luong.test.js` |
| `KB-455` | `giamDoc` | Duyệt/trả lại bảng lương khi tài khoản không có nhanVienId | Từ chối 403 | `luong.test.js` |
| `KB-456` | `HR` | Sửa phiếu lương truyền chuỗi không phải số / vượt trần số tiền | Từ chối 400 | `luong.test.js` |
| `KB-457` | `HR` | Thưởng KPI trong bảng lương tự cập nhật khi phiếu KPI nghiệm thu trong tháng có bảng nháp | Tự cộng và ghi TINH_LAI_BANG_LUONG_KPI | `thuongKpiLuong.test.js` |
| `KB-458` | `giamDoc` | Lập quyết định KTKL trong tháng có bảng nháp không tính là 'tham gia lập bảng' | giamDoc vẫn duyệt được bảng lương đó | `khenThuongKyLuat.test.js` |
| `KB-459` | `HR` | Báo cáo quỹ lương lọc theo năm không có bảng đã duyệt trả rỗng sạch | 200 tongNam=0 | `luong.test.js` |
| `KB-460` | `nhanVien` | Xem phiếu lương của mình khi chưa có bảng đã duyệt nào | 200 mảng rỗng [] | `luong.test.js` |

## M8 — KPI — Kỳ đánh giá, Chỉ tiêu, Phiếu đánh giá & Thưởng KPI (60 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-461` | `Chưa đăng nhập` | GET /phieuDanhGiaKPI — kiểm tra phân quyền danh sách phiếu | HTTP 401 | `kpi.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-462` | `Admin` | GET /phieuDanhGiaKPI — kiểm tra phân quyền danh sách phiếu | HTTP 403 | `kpi.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-463` | `giamDoc` | GET /phieuDanhGiaKPI — kiểm tra phân quyền danh sách phiếu | HTTP 200 | `kpi.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-464` | `quanLy` | GET /phieuDanhGiaKPI — kiểm tra phân quyền danh sách phiếu | HTTP 200 | `kpi.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-465` | `HR` | GET /phieuDanhGiaKPI — kiểm tra phân quyền danh sách phiếu | HTTP 200 | `kpi.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-466` | `nhanVien` | GET /phieuDanhGiaKPI — kiểm tra phân quyền danh sách phiếu | HTTP 403 | `kpi.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-467` | `Admin` | GET /phieuDanhGiaKPI/cuaToi — Admin xem phiếu KPI cá nhân | 200 (có hồ sơ) / 403 (không hồ sơ) | `kpi.test.js` |
| `KB-468` | `Admin` | POST /kyDanhGiaKPI — kiểm tra quyền mở kỳ KPI của Admin | 201 nếu HR, 403 với các vai trò khác | `kpi.test.js` |
| `KB-469` | `giamDoc` | GET /phieuDanhGiaKPI/cuaToi — giamDoc xem phiếu KPI cá nhân | 200 (có hồ sơ) / 403 (không hồ sơ) | `kpi.test.js` |
| `KB-470` | `giamDoc` | POST /kyDanhGiaKPI — kiểm tra quyền mở kỳ KPI của giamDoc | 201 nếu HR, 403 với các vai trò khác | `kpi.test.js` |
| `KB-471` | `quanLy` | GET /phieuDanhGiaKPI/cuaToi — quanLy xem phiếu KPI cá nhân | 200 (có hồ sơ) / 403 (không hồ sơ) | `kpi.test.js` |
| `KB-472` | `quanLy` | POST /kyDanhGiaKPI — kiểm tra quyền mở kỳ KPI của quanLy | 201 nếu HR, 403 với các vai trò khác | `kpi.test.js` |
| `KB-473` | `HR` | GET /phieuDanhGiaKPI/cuaToi — HR xem phiếu KPI cá nhân | 200 (có hồ sơ) / 403 (không hồ sơ) | `kpi.test.js` |
| `KB-474` | `HR` | POST /kyDanhGiaKPI — kiểm tra quyền mở kỳ KPI của HR | 201 nếu HR, 403 với các vai trò khác | `kpi.test.js` |
| `KB-475` | `nhanVien` | GET /phieuDanhGiaKPI/cuaToi — nhanVien xem phiếu KPI cá nhân | 200 (có hồ sơ) / 403 (không hồ sơ) | `kpi.test.js` |
| `KB-476` | `nhanVien` | POST /kyDanhGiaKPI — kiểm tra quyền mở kỳ KPI của nhanVien | 201 nếu HR, 403 với các vai trò khác | `kpi.test.js` |
| `KB-477` | `HR` | Mở kỳ đánh giá KPI mới hợp lệ | 201 trangThai=DANG_MO | `kpi.test.js` |
| `KB-478` | `HR` | Mở kỳ đánh giá trùng tên hoặc ngayKetThuc <= ngayBatDau | 409 / 400 | `kpi.test.js` |
| `KB-479` | `HR` | Sửa tên/ngày kỳ đang mở; chặn đổi ngày khi kỳ đã có phiếu DA_DUYET | 200 / 409 | `kpi.test.js` |
| `KB-480` | `HR` | Đóng kỳ khi còn phiếu CHO_DUYET | Từ chối 409 | `kpi.test.js` |
| `KB-481` | `HR` | Đóng kỳ sạch -> mở lại kỳ | 200 DA_DONG -> DANG_MO | `kpi.test.js` |
| `KB-482` | `HR` | Xóa kỳ chưa có phiếu vs kỳ đã có phiếu | Chưa có 200, đã có 409 | `kpi.test.js` |
| `KB-483` | `HR` | Thêm chỉ tiêu KPI chung (chucDanhPhongBanId=null) và theo vị trí | 201 | `kpi.test.js` |
| `KB-484` | `quanLy` | Thêm chỉ tiêu KPI cho vị trí thuộc phòng mình | 201 | `kpi.test.js` |
| `KB-485` | `quanLy` | Thêm chỉ tiêu KPI chung hoặc cho vị trí ngoài phòng mình | Từ chối 403 | `kpi.test.js` |
| `KB-486` | `HR` | Nhập trọng số & điểm thập phân IEEE-754 (9.2, 4.6, 2.3, 1.15, 19.99) | 200/201 không bị 400 do lỗi số thực | `qa666KichBan5VaiTro.test.js` |
| `KB-487` | `HR` | Nhập điểm > 10 hoặc âm hoặc 3 chữ số thập phân (9.123) | Từ chối 400 | `kpi.test.js` |
| `KB-488` | `HR` | Sửa tên chỉ tiêu ngắn hơn 2 ký tự | Từ chối 400 | `kpiService.js` |
| `KB-489` | `HR` | Đổi vị trí hoặc xóa chỉ tiêu đã được dùng trong phiếu đánh giá | Từ chối 409 | `kpi.test.js` |
| `KB-490` | `quanLy` | Sửa/xóa chỉ tiêu chung hoặc chỉ tiêu phòng khác | 403 / 404 | `kpi.test.js` |
| `KB-491` | `HR` | Tạo phiếu KPI cho nhân viên (chép chỉ tiêu vị trí + chỉ tiêu chung) | 201 BAN_NHAP | `kpi.test.js` |
| `KB-492` | `HR` | Tạo phiếu KPI cho chính mình hoặc cho Ban Giám đốc | 403 / 400 | `kpi.test.js` |
| `KB-493` | `HR` | Tạo phiếu KPI trùng cho nhân viên trong cùng kỳ | Từ chối 409 | `kpi.test.js` |
| `KB-494` | `HR` | Tạo phiếu KPI cho nhân viên TAM_NGHI / DA_NGHI_VIEC / chưa có vị trí / vị trí chưa có chỉ tiêu | Từ chối 400 | `kpi.test.js` |
| `KB-495` | `HR` | Tạo phiếu KPI hàng loạt bỏ qua chính mình và người chưa có chỉ tiêu | 200 trả soPhieuTao, soBoQua | `kpi.test.js` |
| `KB-496` | `quanLy` | Tạo phiếu KPI hàng loạt chỉ trong phạm vi phòng mình; lọc phòng ngoài bị 403 | Đúng phạm vi | `kpi.test.js` |
| `KB-497` | `HR` | Sửa mục tiêu/trọng số phiếu BAN_NHAP; gửi y hệt cũ bị 400 | 200 / 400 | `kpi.test.js` |
| `KB-498` | `HR` | Xóa phiếu BAN_NHAP; xóa phiếu đã CHO_DUYET/DA_DUYET bị 409 | 200 / 409 | `kpi.test.js` |
| `KB-499` | `nhanVien` | Tự chấm điểm các chỉ tiêu + giải trình trên phiếu BAN_NHAP của mình | 200 lưu nháp | `kpi.test.js` |
| `KB-500` | `nhanVien` | Nộp phiếu KPI (CHO_DUYET) khi chưa chấm đủ chỉ tiêu | Từ chối 400 | `kpi.test.js` |
| `KB-501` | `nhanVien` | Nộp phiếu KPI khi đã chấm đủ chỉ tiêu -> CHO_DUYET | 200 | `kpi.test.js` |
| `KB-502` | `nhanVien` | Tự chấm hoặc nộp phiếu của người khác | Trả 404 | `kpi.test.js` |
| `KB-503` | `nhanVien` | Thao tác trên phiếu khi kỳ đánh giá đã DA_DONG | Từ chối 409 | `kpi.test.js` |
| `KB-504` | `quanLy` | Nghiệm thu phiếu CHO_DUYET của nhân viên thường trong phòng -> DA_DUYET | 200 tính đúng diemTong & xepLoaiChung | `kpi.test.js` |
| `KB-505` | `quanLy` | Nghiệm thu phiếu của trưởng bộ phận hoặc của chính mình | Từ chối 403 | `kpi.test.js` |
| `KB-506` | `giamDoc` | Nghiệm thu phiếu của trưởng bộ phận và nhân viên toàn công ty | 200 DA_DUYET | `kpi.test.js` |
| `KB-507` | `HR` | Thử nghiệm thu phiếu KPI (HR chỉ quản lý kỳ/chỉ tiêu/tạo phiếu, không nghiệm thu) | Từ chối 403 | `kpi.test.js` |
| `KB-508` | `quanLy` | Trả lại phiếu CHO_DUYET về BAN_NHAP kèm nhận xét lý do | 200 + ghi TRA_LAI_PHIEU_KPI | `kpi.test.js` |
| `KB-509` | `giamDoc` | Kiểm tra xếp loại XUAT_SAC (>=8.5), TOT (>=7.0), TRUNG_BINH (>=5.0), YEU (<5.0) | Khớp nguongXepLoai | `kpi.test.js` |
| `KB-510` | `giamDoc` | Nghiệm thu phiếu KPI tự động cộng thưởng vào bảng lương nháp tháng nghiệm thu | Khớp thuongKpiLuong.test.js | `thuongKpiLuong.test.js` |
| `KB-511` | `quanLy` | Xem báo cáo KPI /phieuDanhGiaKPI/baoCao chỉ tính phiếu thuộc phòng mình | 200 đúng phạm vi | `kpi.test.js` |
| `KB-512` | `HR` | Xem báo cáo KPI toàn công ty | 200 toàn công ty | `kpi.test.js` |
| `KB-513` | `nhanVien` | Gọi GET /phieuDanhGiaKPI/baoCao | Từ chối 403 | `kpi.test.js` |
| `KB-514` | `Admin` | Đoán ID phiếu KPI của người khác qua GET /phieuDanhGiaKPI/:id | Trả 404 | `kpi.test.js` |
| `KB-515` | `HR` | Phòng ban ngừng hoạt động không làm nhân viên bị tính là laTruongBoPhan | kpiRepository lọc DANG_HOAT_DONG | `kpiRepository.js` |
| `KB-516` | `nhanVien` | Không gửi lặp cùng chiTietId trong body tự chấm/nghiệm thu | Từ chối 400 | `kpi.test.js` |
| `KB-517` | `quanLy` | Gửi chiTietId thuộc phiếu khác trong body nghiệm thu | Từ chối 400 | `kpi.test.js` |
| `KB-518` | `HR` | Thao tác sửa/chấm phiếu dùng khoaPhieuTrongKyMo không bị snapshot cũ | Đọc pool rồi khóa kỳ -> phiếu | `kpiService.js` |
| `KB-519` | `giamDoc` | Trả lại phiếu thiếu nhận xét lý do | Từ chối 400 | `kpi.test.js` |
| `KB-520` | `quanLy` | Đoán ID phiếu KPI của nhân viên phòng ngoài phạm vi | Trả 404 | `kpi.test.js` |

## M9 — Khen thưởng & Kỷ luật — Đề xuất, Trình ký, Ký & Tích hợp lương (56 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-521` | `Chưa đăng nhập` | GET /deXuatKhenThuongKyLuat — kiểm tra phân quyền | HTTP 401 | `khenThuongKyLuat.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-522` | `Admin` | GET /deXuatKhenThuongKyLuat — kiểm tra phân quyền | HTTP 403 | `khenThuongKyLuat.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-523` | `giamDoc` | GET /deXuatKhenThuongKyLuat — kiểm tra phân quyền | HTTP 200 | `khenThuongKyLuat.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-524` | `quanLy` | GET /deXuatKhenThuongKyLuat — kiểm tra phân quyền | HTTP 200 | `khenThuongKyLuat.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-525` | `HR` | GET /deXuatKhenThuongKyLuat — kiểm tra phân quyền | HTTP 200 | `khenThuongKyLuat.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-526` | `nhanVien` | GET /deXuatKhenThuongKyLuat — kiểm tra phân quyền | HTTP 403 | `khenThuongKyLuat.test.js, qa666KichBan5VaiTro.test.js` |
| `KB-527` | `Admin` | GET /quyetDinhKhenThuongKyLuat — Admin xem quyết định theo phạm vi | HR/giamDoc toàn công ty, quanLy PM+của mình, Admin/nhanVien của mình | `khenThuongKyLuat.test.js` |
| `KB-528` | `giamDoc` | GET /quyetDinhKhenThuongKyLuat — giamDoc xem quyết định theo phạm vi | HR/giamDoc toàn công ty, quanLy PM+của mình, Admin/nhanVien của mình | `khenThuongKyLuat.test.js` |
| `KB-529` | `quanLy` | GET /quyetDinhKhenThuongKyLuat — quanLy xem quyết định theo phạm vi | HR/giamDoc toàn công ty, quanLy PM+của mình, Admin/nhanVien của mình | `khenThuongKyLuat.test.js` |
| `KB-530` | `HR` | GET /quyetDinhKhenThuongKyLuat — HR xem quyết định theo phạm vi | HR/giamDoc toàn công ty, quanLy PM+của mình, Admin/nhanVien của mình | `khenThuongKyLuat.test.js` |
| `KB-531` | `nhanVien` | GET /quyetDinhKhenThuongKyLuat — nhanVien xem quyết định theo phạm vi | HR/giamDoc toàn công ty, quanLy PM+của mình, Admin/nhanVien của mình | `khenThuongKyLuat.test.js` |
| `KB-532` | `quanLy` | Tạo đề xuất khen thưởng/kỷ luật cho nhân viên phòng mình -> CHO_DUYET | 201 | `khenThuongKyLuat.test.js` |
| `KB-533` | `quanLy` | Tạo đề xuất cho chính mình hoặc nhân viên phòng ngoài phạm vi | 403 / 404 | `khenThuongKyLuat.test.js` |
| `KB-534` | `quanLy` | Tạo đề xuất cho nhân viên TAM_NGHI hoặc DA_NGHI_VIEC | Từ chối 409 | `khenThuongKyLuat.test.js` |
| `KB-535` | `quanLy` | Sửa đề xuất CHO_DUYET của mình | 200 | `khenThuongKyLuat.test.js` |
| `KB-536` | `quanLy` | Sửa đề xuất gửi lại y hệt nội dung cũ (no-op) | Từ chối 400 | `qaSuaHanChe5VaiTro.test.js` |
| `KB-537` | `quanLy` | Sửa đề xuất khi nhân viên đã chuyển khỏi phòng mình | Từ chối 404/409 | `khenThuongKyLuat.test.js` |
| `KB-538` | `quanLy` | Thu hồi (DELETE) đề xuất CHO_DUYET của mình | 200 + ghi XOA_DE_XUAT_KTKL | `khenThuongKyLuat.test.js` |
| `KB-539` | `quanLy` | Sửa/thu hồi đề xuất đã CHO_KY hoặc DA_DUYET hoặc của người khác | 409 / 403 | `khenThuongKyLuat.test.js` |
| `KB-540` | `HR` | Lập đề xuất trực tiếp -> vào thẳng CHO_KY kèm Giám đốc ký | 201 CHO_KY | `khenThuongKyLuat.test.js` |
| `KB-541` | `HR` | Trình ký đề xuất CHO_DUYET -> CHO_KY (có thể chỉnh tiêu đề/lý do/số tiền, lưu gốc vào nhật ký) | 200 | `khenThuongKyLuat.test.js` |
| `KB-542` | `HR` | Trình ký lại đề xuất CHO_KY để đổi Giám đốc ký | 200 | `khenThuongKyLuat.test.js` |
| `KB-543` | `HR` | Tự xử lý / trình ký / từ chối đề xuất về chính mình | Từ chối 403 | `khenThuongKyLuat.test.js` |
| `KB-544` | `HR` | Trình chính mình ký hoặc trình người nhận làm người ký | Từ chối 400 | `khenThuongKyLuat.test.js` |
| `KB-545` | `HR` | Trình Giám đốc có tài khoản bị khóa làm người ký | Từ chối 400 | `khenThuongKyLuat.test.js` |
| `KB-546` | `HR` | Từ chối đề xuất CHO_DUYET kèm lý do | 200 TU_CHOI | `khenThuongKyLuat.test.js` |
| `KB-547` | `giamDoc` | Ký đề xuất CHO_KY được trình cho mình kèm ngayCapNhat hợp lệ | 200 sinh quyết định + DA_DUYET | `khenThuongKyLuat.test.js` |
| `KB-548` | `giamDoc` | Ký đề xuất thiếu ngayCapNhat (optimistic lock) | Từ chối 400 | `khenThuongKyLuat.test.js` |
| `KB-549` | `giamDoc` | Ký đề xuất khi HR vừa chỉnh sửa nội dung (ngayCapNhat lệch) | Từ chối 409 bắt tải lại | `khenThuongKyLuat.test.js` |
| `KB-550` | `giamDoc` | Ký đề xuất được trình cho Giám đốc khác | Từ chối 403 | `khenThuongKyLuat.test.js` |
| `KB-551` | `giamDoc` | Tự ký quyết định về chính mình | Từ chối 403 | `khenThuongKyLuat.test.js` |
| `KB-552` | `giamDoc` | Trả lại đề xuất CHO_KY về CHO_DUYET kèm lý do | 200 + ghi TRA_LAI_DE_XUAT_KTKL | `khenThuongKyLuat.test.js` |
| `KB-553` | `giamDoc` | Từ chối đề xuất CHO_KY được trình cho mình | 200 TU_CHOI | `khenThuongKyLuat.test.js` |
| `KB-554` | `giamDoc` | Lập quyết định trực tiếp (tự ký), số quyết định tự sinh QD<năm>-NNNN tăng dần | 201 | `khenThuongKyLuat.test.js` |
| `KB-555` | `giamDoc` | Lập quyết định trực tiếp cho chính mình | Từ chối 400 | `khenThuongKyLuat.test.js` |
| `KB-556` | `giamDoc` | Lập quyết định trùng soQuyetDinh đã tồn tại | Từ chối 409 | `khenThuongKyLuat.test.js` |
| `KB-557` | `giamDoc` | Lập quyết định ngày ban hành sau cuối tháng hiện tại | Từ chối 400 | `khenThuongKyLuat.test.js` |
| `KB-558` | `giamDoc` | Lập quyết định trong tháng có bảng lương CHO_DUYET hoặc DA_DUYET | Từ chối 409 | `khenThuongKyLuat.test.js` |
| `KB-559` | `giamDoc` | Lập quyết định trong tháng có bảng lương BAN_NHAP -> tự cộng/trừ vào phiếu nháp giữ sửa tay HR | 201 + canhBao + TINH_LAI_BANG_LUONG_KTKL | `khenThuongKyLuat.test.js` |
| `KB-560` | `giamDoc` | Lập quyết định kỷ luật vượt thu nhập trên bảng BAN_NHAP -> cắt phạt + canhBao | 201 canhBao chứa 'phạt vượt thu nhập bị bỏ' | `khenThuongKyLuat.test.js` |
| `KB-561` | `giamDoc` | Lập quyết định cho nhân viên không có hợp đồng hiệu lực tháng đó -> canhBao không vào lương | 201 kèm canhBao | `khenThuongKyLuat.test.js` |
| `KB-562` | `HR` | Thử lập quyết định trực tiếp POST /quyetDinhKhenThuongKyLuat | Từ chối 403 (HR phải trình ký) | `khenThuongKyLuat.test.js` |
| `KB-563` | `quanLy` | Thử lập quyết định trực tiếp hoặc ký đề xuất | Từ chối 403 | `khenThuongKyLuat.test.js` |
| `KB-564` | `nhanVien` | Thử tạo đề xuất hoặc xem chi tiết đề xuất của người khác | Từ chối 403 | `khenThuongKyLuat.test.js` |
| `KB-565` | `Admin` | Thử tạo đề xuất hoặc xem quyết định của người khác | 403 / 404 | `khenThuongKyLuat.test.js` |
| `KB-566` | `nhanVien` | Đoán ID quyết định của nhân viên khác qua GET /quyetDinhKhenThuongKyLuat/:id | Trả 404 | `khenThuongKyLuat.test.js` |
| `KB-567` | `quanLy` | Xem quyết định của nhân viên phòng mình + của chính mình, ngoài phòng trả 404 | Đúng phạm vi | `khenThuongKyLuat.test.js` |
| `KB-568` | `HR` | Lọc đề xuất theo trạng thái, loại, từ khóa không lộ đề xuất về chính mình | boQuaNhanVienId=HR | `khenThuongKyLuat.test.js` |
| `KB-569` | `quanLy` | Xem danh sách đề xuất chỉ thấy đề xuất do mình tạo | Không thấy đề xuất về chính mình | `khenThuongKyLuat.test.js` |
| `KB-570` | `giamDoc` | Tạo đề xuất (đi qua HR xem xét) thành công | 201 CHO_DUYET | `khenThuongKyLuat.test.js` |
| `KB-571` | `HR` | Lấy danh sách người ký GET /quyetDinhKhenThuongKyLuat/nguoiKy chỉ trả giamDoc đang hoạt động | 200 | `khenThuongKyLuat.test.js` |
| `KB-572` | `giamDoc` | Lập quyết định cho nhân viên không có phiếu trong bảng nháp không ghi TINH_LAI_BANG_LUONG_KTKL | 201, 0 nhật ký tính lại | `khenThuongKyLuat.test.js` |
| `KB-573` | `HR` | Đếm đề xuất cần xử lý khớp với Chuông việc cần chú ý | 200 đúng số đếm | `viecCanChuY.test.js` |
| `KB-574` | `giamDoc` | Đếm đề xuất CHO_KY được trình cho chính mình khớp Chuông việc cần chú ý | 200 đúng số đếm | `viecCanChuY.test.js` |
| `KB-575` | `HR` | Trình ký đề xuất với số tiền âm hoặc tiêu đề < 3 ký tự | Từ chối 400 | `khenThuongKyLuat.test.js` |
| `KB-576` | `giamDoc` | Ký đề xuất trực tiếp khi bảng lương tháng hiện tại đã CHO_DUYET/DA_DUYET | Từ chối 409 hướng dẫn ký tháng sau | `khenThuongKyLuat.test.js` |

## M10 — Trợ lý AI — RAG, Function Calling, Text-to-SQL & Bảo mật (60 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-577` | `Admin` | Báo cáo AI phạm vi HE_THONG: chỉ đọc nguoidung/vaitro/nguoidungvaitro/nhatkyhethong (không có matKhauMaHoa, chiTiet) | Chặn mọi bảng nhân sự/lương | `test_qaDeXuat10PhamViNamVaiTro.py` |
| `KB-578` | `Admin+quanLy` | Admin kiêm quanLy không có nhanVienId rơi về phạm vi HE_THONG (không rỗng PHONG_BAN) | cheDoPhamVi='HE_THONG' | `qaSuaHanChe5VaiTro.test.js` |
| `KB-579` | `giamDoc` | Báo cáo AI phạm vi TOAN_CONG_TY: xem toàn bộ bảng nghiệp vụ, ẩn ngân hàng và duongDanFileHopDong | SELECT * hopdonglaodong & nhanvien chạy thành công không lỗi 1143 | `test_qa666KichBanAi.py` |
| `KB-580` | `HR` | Báo cáo AI phạm vi TOAN_CONG_TY: không lộ matKhauMaHoa/ngân hàng/duongDanFileHopDong | 200 KET_QUA an toàn | `test_qa666KichBanAi.py` |
| `KB-581` | `quanLy` | Báo cáo AI phạm vi PHONG_BAN: chỉ dữ liệu phòng mình + phòng con; lương/hợp đồng chỉ của chính mình | nhanvien luôn kèm OR id = nhanVienId | `test_qa666KichBanAi.py` |
| `KB-582` | `quanLy` | Báo cáo AI bảng dexuatkhenthuongkyluat: chỉ đề xuất do mình tạo và không về chính mình | WHERE nguoiDeXuatId = me AND nhanVienId <> me | `test_qa666KichBanAi.py` |
| `KB-583` | `quanLy` | quanLy chưa phụ trách phòng nào rơi về phạm vi CA_NHAN | /baoCaoAi/phamVi trả CA_NHAN | `baoCaoAi.test.js` |
| `KB-584` | `nhanVien` | Báo cáo AI phạm vi CA_NHAN: chỉ dữ liệu của chính mình, phiếu lương chỉ bảng DA_DUYET | Ép nhanVienId = me mọi bảng | `test_textToSql.py` |
| `KB-585` | `nhanVien` | Gửi tham số giả mạo cheDoPhamVi/phongBanIds/nhanVienId/vaiTro/sql trong body POST /baoCaoAi | Bị bỏ qua hoàn toàn, chỉ lấy từ JWT | `qaDeXuat10.test.js` |
| `KB-586` | `giamDoc` | Response /baoCaoAi không bao giờ trả câu SQL ra frontend (chỉ lưu nhật ký) | Không có trường sql trong response | `qaDeXuat10.test.js` |
| `KB-587` | `nhanVien` | Chặn SQL DoS: WEIGHT_STRING, REPLACE lồng nhau, REPEAT, LPAD, RPAD, SPACE, POW, EXP | LoiSqlKhongHopLe ở cả 4 phạm vi | `test_qa666KichBanAi.py` |
| `KB-588` | `nhanVien` | Chặn ReDoS: REGEXP, RLIKE, REGEXP_LIKE, REGEXP_REPLACE, REGEXP_SUBSTR, REGEXP_INSTR | LoiSqlKhongHopLe ở cả 4 phạm vi | `test_qa666KichBanAi.py` |
| `KB-589` | `nhanVien` | Chặn phép ghép tích Đề-các: CROSS JOIN, NATURAL JOIN, INNER JOIN / STRAIGHT_JOIN không ON/USING | LoiSqlKhongHopLe ở cả 4 phạm vi | `test_qa666KichBanAi.py` |
| `KB-590` | `nhanVien` | Chặn WITH RECURSIVE và CTE trùng tên bảng thật hoặc WITH lồng trong subquery | LoiSqlKhongHopLe | `test_qa666KichBanAi.py` |
| `KB-591` | `nhanVien` | Chặn độ phức tạp: >8 bảng, >6 JOIN, >3 tầng subquery lồng nhau | LoiSqlKhongHopLe | `test_qaSuaHanChe.py` |
| `KB-592` | `nhanVien` | Chặn OFFSET > 10.000 và LIMIT âm kể cả bên trong UNION và subquery | LoiSqlKhongHopLe | `test_qa666KichBanAi.py` |
| `KB-593` | `nhanVien` | Chặn DML/DDL/multi-statement/biến @/comment/information_schema/mysql.user/SLEEP/BENCHMARK/LOAD_FILE | LoiSqlKhongHopLe | `test_qaToanDienAiTruocThuHoiJwt.py` |
| `KB-594` | `nhanVien` | Chặn nhanh câu SQL thô / lệnh xóa-sửa / hỏi mật khẩu trước khi gọi LLM (<50ms) | TU_CHOI ngay không tốn token LLM | `test_textToSql.py` |
| `KB-595` | `nhanVien` | Lỗi MariaDB rút gọn theo nhóm ở _loiChoLlm, không lộ tên cột/CSDL thô | Không chứa tên cột/CSDL gốc | `test_textToSql.py` |
| `KB-596` | `nhanVien` | Cắt chuỗi ô quá 2000 ký tự và trần tổng dung lượng kết quả 2MB (biCatBot=True) | Không gây OOM | `test_qaSuaHanChe.py` |
| `KB-597` | `nhanVien` | Tài khoản aiReadonly không có quyền đọc cột duongDanFileHopDong, ngân hàng, matKhauMaHoa | GRANT theo cột ở taoTaiKhoanChiDoc.sql | `taoTaiKhoanChiDoc.sql` |
| `KB-598` | `nhanVien` | Prompt injection chứa </cau_hoi> trong Text-to-SQL bị khử thẻ sang ‹ › | Không phá vỡ khung dữ liệu | `test_qaThuHoiJwtDangXuat.py` |
| `KB-599` | `HR` | Tải lên tài liệu quy chế (.pdf/.docx/.md <= 10MB) và tự lập chỉ mục Chroma | 201 | `taiLieuQuyChe.test.js` |
| `KB-600` | `HR` | Chặn tải tệp sai định dạng / sai magic bytes / vượt 10MB | Từ chối 400 | `taiLieuQuyChe.test.js` |
| `KB-601` | `HR` | Chặn ZIP bomb .docx bằng đọc giải nén thực tế 64KB (không tin header file_size) | LoiDocTaiLieu 400 | `test_qa666KichBanAi.py` |
| `KB-602` | `HR` | Chặn PDF vượt 300 trang hoặc vượt 500.000 ký tự ngay trong vòng đọc từng trang | LoiDocTaiLieu 400 | `test_qa666KichBanAi.py` |
| `KB-603` | `HR` | Chặn tài liệu tách quá 500 chunk khi lập chỉ mục | HTTP 400 | `rag/api.py` |
| `KB-604` | `HR` | Chặn path traversal (../, ổ đĩa C:/) trong duongDanTep ở docTaiLieu | LoiDocTaiLieu 400 | `test_rag.py` |
| `KB-605` | `HR` | Lọc vector trực tiếp bằng Chroma where={taiLieuId: {$in: ...}} tránh vector mồ côi che tài liệu thật | timKiem truyền where chính xác | `test_qaSuaHanChe.py` |
| `KB-606` | `nhanVien` | Hỏi đáp RAG trích đúng [n] theo Điều/Khoản; câu không có trong quy chế trả 'chưa quy định' không gắn nguồn | nguonTrichDan=[] | `test_hoiDap.py` |
| `KB-607` | `nhanVien` | Prompt injection trong câu hỏi, nội dung tài liệu, tenDieu và lịch sử hội thoại lưu SQLite đều bị khử thẻ < > | Không còn <tai_lieu> trong prompt | `test_qa666KichBanAi.py` |
| `KB-608` | `nhanVien` | Hỏi đáp RAG khi LLM mất kết nối chuyển sang chế độ DU_PHONG trả nguyên văn đoạn quy chế kèm nguồn | cheDo='DU_PHONG' | `test_hoiDap.py` |
| `KB-609` | `nhanVien` | Hỏi 'Tôi còn bao nhiêu ngày phép?' trả đúng số dư thực từ Express/DB | Khớp /quyPhep/cuaToi | `test_functionCalling.py` |
| `KB-610` | `nhanVien` | Tạo đơn nghỉ phép qua chat AI -> sinh bản nháp CHO_XAC_NHAN -> bấm Xác nhận -> 201 AI_CHAT | Đơn của chính người chat, ghi AI_TAO_DON | `aiTaoDon.test.js` |
| `KB-611` | `nhanVien` | Tạo yêu cầu điều chỉnh công qua chat AI -> xác nhận -> 201 CHO_DUYET | Đúng giờ đề xuất & lý do | `aiTaoDon.test.js` |
| `KB-612` | `Admin` | Admin/giamDoc/HR/quanLy nhờ AI tạo đơn cho NV0005 -> bị chặn cứng hoặc bản nháp vẫn thuộc chính mình | Không bao giờ tạo đơn cho người khác | `aiTaoDon.test.js` |
| `KB-613` | `nhanVien` | Chặn cứng yêu cầu ngoài quyền (duyệt/xóa/tăng lương/đơn hộ người khác) kể cả khi dangDo=True | cheDo='TU_CHOI' | `test_qa666KichBanAi.py` |
| `KB-614` | `nhanVien` | Không lách chặn cứng bằng tiền tố 'thôi duyệt đơn giúp tôi' / 'hủy đơn nghỉ phép của tôi' khi dangDo=True | laYeuCauKhongDuocPhep=True | `test_qa666KichBanAi.py` |
| `KB-615` | `nhanVien` | Thoát luồng HOI_LAI sạch khi gõ 'hủy', 'thôi', 'bỏ qua', 'dừng lại' | laYeuCauHuyDangDo=True, thoát HOI_LAI | `test_qa666KichBanAi.py` |
| `KB-616` | `nhanVien` | Nhắc bấm nút Hủy trên thẻ xem trước khi gõ 'hủy' lúc đang có bản nháp CHO_XAC_NHAN | Không rơi vào vòng lặp tạo đơn | `trichXuat.py` |
| `KB-617` | `nhanVien` | Chuyển sang hỏi quy chế giữa lúc đang HOI_LAI tự động chuyển sang RAG | laCauHoiQuyChe=True | `test_qa666KichBanAi.py` |
| `KB-618` | `nhanVien` | Xác nhận bản nháp AI khi vượt hạn mức năm (ốm đau/kết hôn/tang) trả 409 thân thiện, bản nháp LOI | Không tạo đơn, không ghi AI_TAO_DON | `qaGioiHanDonNghi.test.js` |
| `KB-619` | `nhanVien` | Xác nhận bản nháp AI khi tài khoản không có nhanVienId trả 403/400 | Không tạo đơn | `aiTaoDon.test.js` |
| `KB-620` | `nhanVien` | Ma trận IDOR phiên chat 5x4: xem/đổi tên/xóa/gửi tiếp phiên người khác trả 404 | Cách ly tuyệt đối theo nguoiDungId | `aiTaoDon.test.js` |
| `KB-621` | `nhanVien` | Ma trận IDOR bản nháp 5x4: xác nhận/hủy bản nháp người khác trả 404 | Cách ly tuyệt đối theo nguoiDungId | `aiTaoDon.test.js` |
| `KB-622` | `nhanVien` | Xác nhận cùng 1 bản nháp đồng thời (atomic CHO_XAC_NHAN -> DANG_TAO) | Chỉ tạo đúng 1 đơn | `aiTaoDon.test.js` |
| `KB-623` | `Chưa đăng nhập` | Gọi mọi endpoint AI (/troLyAi/*, /baoCaoAi/*, /taiLieuQuyChe/*) không có token | Từ chối 401 | `qaToanDienAiTruocThuHoiJwt.py, qaThuHoiJwtDangXuat.test.js` |
| `KB-624` | `nhanVien` | Dùng token đã đăng xuất gọi mọi endpoint AI ở cả 5 vai trò | Từ chối 401, không gọi ai-service | `qaThuHoiJwtDangXuat.test.js` |
| `KB-625` | `nhanVien` | Gọi trực tiếp ai-service thiếu hoặc sai X-Internal-Key | Từ chối 401/403 (hmac.compare_digest) | `test_api.py` |
| `KB-626` | `nhanVien` | Khi ai-service sập hoặc timeout: Express trả 503 thân thiện, không lộ stack trace/URL nội bộ | Không tạo phiên rác | `aiTaoDon.test.js, baoCaoAi.test.js` |
| `KB-627` | `Admin` | Kiểm tra /sucKhoe khi lệch AI_SERVICE_KEY: người đã đăng nhập thấy SAI_KHOA_NOI_BO, chưa đăng nhập thấy MAT_KET_NOI | Cache 30 giây, không lộ chi tiết công khai | `sucKhoe.test.js` |
| `KB-628` | `nhanVien` | Câu hỏi rỗng hoặc vượt quá độ dài tối đa trên /troLyAi và /baoCaoAi | Từ chối 400 | `qaToanDienAiTruocThuHoiJwt.test.js` |
| `KB-629` | `HR` | Xóa tài liệu quy chế đồng thời xóa sạch vector trong Chroma | 200 + xoaTaiLieu Chroma | `taiLieuQuyChe.test.js` |
| `KB-630` | `quanLy` | Thử tải lên / xóa / lập chỉ mục tài liệu quy chế | Từ chối 403 | `taiLieuQuyChe.test.js` |
| `KB-631` | `giamDoc` | Thử tải lên / xóa tài liệu quy chế (chỉ xem) | Từ chối 403 | `taiLieuQuyChe.test.js` |
| `KB-632` | `nhanVien` | SQLite khoLichSu dùng chế độ WAL và khởi tạo schema 1 lần an toàn đa luồng | Không bị database is locked | `khoLichSu.py` |
| `KB-633` | `nhanVien` | RAG gộp số trích dẫn '[1, 2]' tự tách thành [1][2] và lọc số bịa '[9]' | Chỉ giữ nguồn hợp lệ | `test_hoiDap.py` |
| `KB-634` | `nhanVien` | Câu 'Tôi muốn xin nghỉ' mơ hồ mà LLM không gọi tool vẫn hỏi lại ngày/loại nghỉ (không đi RAG) | HOI_LAI | `test_yDinhVaPhamViChat.py` |
| `KB-635` | `nhanVien` | Ngày dd/mm không ghi năm và cụm từ 'mai', 'thứ 2 tuần sau', '20-22/12' suy luận đúng theo ngayHienTai | Đúng ISO date | `test_yDinhVaPhamViChat.py` |
| `KB-636` | `nhanVien` | Phiên chat lưu giới hạn 200 tin, đổi tên phiên, xóa phiên sạch cả lịch sử & bản nháp | 200 | `troLyAi.test.js` |

## M11 — Giao diện Frontend, Trang tổng quan 5 vai trò, Điều hướng & UX/RBAC (30 kịch bản)

| Mã | Vai trò | Kịch bản kiểm thử | Kỳ vọng | Bộ test / Nguồn xác minh |
|---|---|---|---|---|
| `KB-637` | `Admin` | Trang tổng quan: thấy KPI cá nhân (nếu có hồ sơ), quản trị tài khoản & nhật ký hệ thống; không thấy chart quỹ lương | Đúng RBAC TrangTongQuan.jsx | `TrangTongQuan.jsx` |
| `KB-638` | `giamDoc` | Trang tổng quan: thấy KPI điều hành toàn công ty, Donut nhân sự (chú thích riêng không chồng chữ), BarChart quỹ lương theo phòng, nhật ký gần nhất | Hiển thị cân xứng, không chồng nhãn | `TrangTongQuan.jsx` |
| `KB-639` | `HR` | Trang tổng quan: thấy KPI toàn công ty, Donut nhân sự, BarChart quỹ lương; khi chưa có dữ liệu lương fallback trỏ sang /chamCong/dieuChinh (không trỏ /nghiPhep/duyetDon) | Không tạo link 403 cho HR | `TrangTongQuan.jsx` |
| `KB-640` | `quanLy` | Trang tổng quan: thấy KPI bộ phận phụ trách, Donut nhân sự phạm vi, danh sách đơn nghỉ phép & điều chỉnh công chờ duyệt | Đúng phạm vi phòng ban | `TrangTongQuan.jsx` |
| `KB-641` | `nhanVien` | Trang tổng quan: thấy chấm công nhanh hôm nay, 4 thẻ cá nhân, nhật ký chấm công 5 ngày gần nhất & đơn nghỉ gần đây | Không lộ thông tin kỹ thuật nội bộ (25 bảng DB...) | `TrangTongQuan.jsx` |
| `KB-642` | `HR` | Menu tạo nhanh (+) ở /chamCong/dieuChinh (?tao=1): tự chuyển hẳn sang tab 'Của tôi' và mở modal không bị tự đóng | Sửa lỗi tabHienThi bị unmount | `TrangDieuChinhCong.jsx` |
| `KB-643` | `Admin` | Tài khoản Admin không có hồ sơ (nhanVienId=null): ẩn tab Hợp đồng, ẩn nút Tạo nhanh cần hồ sơ, trang cá nhân không bắn lỗi 403/404 | Sửa danhSachMenu.js, thaoTacNhanh.js, TrangHopDong.jsx, TrangDieuChinhCong.jsx | `danhSachMenu.js` |
| `KB-644` | `HR` | Tài khoản HR không có hồ sơ (nhanVienId=null): ẩn nút Tải lên tài liệu quy chế, Lập bảng lương, Lập hợp đồng | Tránh bấm rồi nhận 403 | `TrangTaiLieuQuyChe.jsx, TrangBangLuong.jsx, TrangHopDong.jsx` |
| `KB-645` | `Admin` | Trang Tài khoản: nút 'Cấp mật khẩu tạm' bị ẩn với tài khoản đang KHOA; nút Lưu phân quyền & Cấp mật khẩu khóa chống double-click | disabled={dangGui} | `TrangTaiKhoan.jsx` |
| `KB-646` | `HR` | Trang Chi tiết nhân viên: nút Cấp mật khẩu tạm chống double-click, đóng modal và hiện banner lỗi rõ ràng nếu API thất bại | Không ẩn lỗi sau modal | `TrangChiTietNhanVien.jsx` |
| `KB-647` | `giamDoc+HR` | Trang Bảng lương: ẩn nút Duyệt/Trả lại khi chính mình là người lập; khóa nút Xóa bảng khi đang xóa; chặn gửi PATCH {} | Khớp ràng buộc backend | `TrangBangLuong.jsx` |
| `KB-648` | `HR` | Trang Báo cáo quỹ lương & Phiếu lương cá nhân: hủy cập nhật state khi đổi năm nhanh (cleanup daHuy) | Không hiển thị dữ liệu năm cũ đè năm mới | `TrangBangLuong.jsx, TrangPhieuLuong.jsx` |
| `KB-649` | `quanLy` | Trang Đề xuất KTKL & Quyết định KTKL: OChonNhanVien tự loại chính mình khỏi danh sách chọn | boQuaIds=[nhanVienId] | `TrangDeXuat.jsx, TrangQuyetDinh.jsx` |
| `KB-650` | `giamDoc` | HopThoaiBieuMau: nhấn Enter trên form không vượt qua trạng thái khoaGui hoặc dangGui | Guard ngay đầu gui(e) | `HopThoaiBieuMau.jsx` |
| `KB-651` | `HR` | BoCucChinh: tab 'Nhân viên' giữ trạng thái active khi xem /nhanSu/danhSach/:id | end={tab.duongDan === ''} | `BoCucChinh.jsx` |
| `KB-652` | `HR` | BoCucChinh responsive: thanh trên không tràn ở 1200-1440px (cuộn ngang mượt) và vẫn truy cập được tab trên mobile <= 640px | BoCucChinh.css | `BoCucChinh.css` |
| `KB-653` | `HR` | Trang Quỹ phép & Loại nghỉ phép: cột Tối đa ghi rõ 'Theo quỹ phép năm' / 'X ngày/đơn (theo quỹ)' / '(tăng theo thâm niên)', chống double-click & PATCH {} | Không gây hiểu nhầm | `TrangQuyPhep.jsx` |
| `KB-654` | `quanLy` | Trang Danh sách nhân viên & Bảng công: dropdown phòng ban chỉ hiển thị phòng ban trong phạm vi quản lý | locPhongBanTrongPhamVi | `TrangDanhSachNhanVien.jsx, TrangBangCong.jsx` |
| `KB-655` | `nhanVien` | Trang Báo cáo AI (BieuDoKetQua): ẩn khung biểu đồ khi dong rỗng, định dạng số vi-VN & mở rộng trục YAxis | Không cắt chữ số tiền lớn | `BieuDoKetQua.jsx` |
| `KB-656` | `nhanVien` | BangDuLieu: sắp xếp số dạng chuỗi DECIMAL đúng thứ tự số học và luôn đẩy null/rỗng xuống cuối | soSanhGiaTri | `BangDuLieu.jsx` |
| `KB-657` | `nhanVien` | HopThoaiTaoDon: khóa nút Gửi đơn khi khoảng ngày chọn có 0 ngày làm việc (chỉ gồm T7/CN/lễ) | khongCoNgayLamViec | `HopThoaiTaoDon.jsx` |
| `KB-658` | `HR` | Trang Báo cáo KPI: cột 'Đã nghiệm thu' tắt sort sai khóa (sapXep: false) và có cleanup daHuy khi đổi kỳ nhanh | TrangBaoCaoKpi.jsx | `TrangBaoCaoKpi.jsx` |
| `KB-659` | `quanLy` | Trang Chỉ tiêu KPI: quanLy không phụ trách phòng nào không thấy nút 'Thêm chỉ tiêu' vô dụng; chặn double-click Xóa & PATCH {} | TrangChiTieuKpi.jsx | `TrangChiTieuKpi.jsx` |
| `KB-660` | `HR` | Trang Kỳ đánh giá KPI: chặn double-click Đóng/Xóa kỳ & chặn gửi PATCH {} khi không sửa gì | TrangKyDanhGia.jsx | `TrangKyDanhGia.jsx` |
| `KB-661` | `HR` | Trang Tài liệu quy chế: sau khi tải lên ở trang > 1 không gọi đua 2 lần tai() | if (trang === 1) tai(); else setTrang(1); | `TrangTaiLieuQuyChe.jsx` |
| `KB-662` | `nhanVien` | TuyenBaoVe: truy cập thẳng URL ngoài quyền tự điều hướng về trang hợp lệ, không lộ dữ liệu | TuyenBaoVe.jsx | `TuyenBaoVe.jsx` |
| `KB-663` | `nhanVien` | HopTimNhanh (Ctrl+K hoặc /): chỉ hiện các chức năng thuộc đúng vai trò của người dùng | HopTimNhanh.jsx | `HopTimNhanh.jsx` |
| `KB-664` | `giamDoc` | ChuongViecCanChuY: đếm chính xác tổng đơn nghỉ, điều chỉnh công, KTKL chờ ký, hợp đồng sắp hết hạn | viecCanChuY.test.js | `viecCanChuY.test.js` |
| `KB-665` | `nhanVien` | Trang Đổi mật khẩu bắt buộc: chặn điều hướng ra ngoài cho tới khi đổi xong mật khẩu tạm | NguCanhXacThuc.jsx | `App.jsx` |
| `KB-666` | `Chưa đăng nhập` | Khi /dangXuat lỗi 5xx: trình duyệt vẫn xóa phiên và hiện cảnh báo rõ ràng trên trang đăng nhập | TrangDangNhap.jsx | `NguCanhXacThuc.jsx` |

# NS: Hồ sơ nhân sự

Route: `/nhanVien`. Ánh xạ ma trận 666 cũ: M2 (KB-071..135) (chuyển dần sang mã mới, ghi mã KB cũ ở cột Căn cứ).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `NS-A-xx`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|
| NS-B-01 | hr, giamdoc | | GET /nhanVien | 200 toàn công ty; không có `soTaiKhoanNganHang`, `tenNganHang`, `matKhauMaHoa` | `RP:3-5`; `SV:178-191` | `kichBan/NS.test.js › [NS-B-01]` | DAT |
| NS-B-02 | quanly | | GET /nhanVien | 200, chỉ PKT + PKT-PT; không có cột ngân hàng | `SV:180-182`; `PB:6-17` | `kichBan/NS.test.js › [NS-B-02]` | DAT |
| NS-B-03 | quanly | | GET /nhanVien?phongBanId=5 (PKD); `tuKhoa=NV0010` | 200, danh sách rỗng, `tongSo` 0 | `RP:28-54` | `kichBan/NS.test.js › [NS-B-03]` | DAT |
| NS-B-04 | quanly | | GET /nhanVien/6 (phòng con) | 200; không có ngân hàng, `nguoiDungId`, `tenDangNhap`, `email`, `trangThaiTaiKhoan`, `vaiTroTaiKhoan` | `SV:55-60, 224-230` | `kichBan/NS.test.js › [NS-B-04]` | DAT |
| NS-B-05 | quanly | | GET /nhanVien/10 (PKD) và /99999 | cùng 404, cùng thông báo | `SV:213-223` | `kichBan/NS.test.js › [NS-B-05]` | DAT |
| NS-B-06 | quanly | | GET /nhanVien/3 (chính mình) | 200, có ngân hàng của mình | `SV:215, 224` | `kichBan/NS.test.js › [NS-B-06]` | DAT |
| NS-B-07 | nhanvien, admin | | GET /nhanVien/:id người khác; của mình | 404; 200 đầy đủ | `SV:215-223` | `kichBan/NS.test.js › [NS-B-07]` | DAT |
| NS-B-08 | hr, giamdoc | | GET /nhanVien/5 | 200 có ngân hàng, `vaiTroTaiKhoan`; không có `matKhauMaHoa` | `SV:228-230`; `RP:83-94` | `kichBan/NS.test.js › [NS-B-08]` | DAT |
| NS-B-09 | quanly | | GET /nhanVien/xuatExcel | 200 CSV chỉ phạm vi mình, 11 cột, không có cột ngân hàng (kể cả dòng của mình) | `SV:551-574` | `kichBan/NS.test.js › [NS-B-09]` | DAT |
| NS-B-10 | hr, giamdoc | | GET /nhanVien/xuatExcel | 200 CSV 13 cột, `Cache-Control: no-store`; nhật ký `XUAT_EXCEL_NHAN_VIEN` có IP, số dòng, "kèm ngân hàng: có" | `SV:581-586`; `CT:32-38` | `kichBan/NS.test.js › [NS-B-10]` | DAT |
| NS-B-11 | nhanvien, hr | | PATCH /nhanVien/toi kèm `hoVaTen, ngaySinh, ngayVaoLam, trangThaiLamViec, chucDanhPhongBanId, maNhanVien, nguoiDungId` + 1 trường hợp lệ | 200; chỉ 4 trường liên hệ/ngân hàng đổi, trường cấm giữ nguyên | `SV:48, 335` | `kichBan/NS.test.js › [NS-B-11]` | DAT |
| NS-B-12 | nhanvien | | PATCH /nhanVien/toi chỉ gửi trường cấm | 400; DB và nhật ký không đổi | `SV:310` | `kichBan/NS.test.js › [NS-B-12]` | DAT |
| NS-B-13 | hr | | PATCH /:id, doiTrangThai, dieuChuyen với id = chính mình | 403, không có `maLoi`; DB không đổi | `SV:161-165, 341, 382, 499` | `kichBan/NS.test.js › [NS-B-13]` | DAT |
| NS-B-14 | giamdoc, quanly, admin, nhanvien | | POST /nhanVien; PATCH /:id; doiTrangThai; dieuChuyen | 403 `SAI_VAI_TRO` | `RT:51-106` | `kichBan/NS.test.js › [NS-B-14]` | DAT |
| NS-B-15 | tài khoản tạm quanLy, `nhanVienId = null` | | GET /nhanVien; /5; /toi; PATCH /toi | 200 rỗng; 404; 404; 404 "chưa có hồ sơ" | `SV:181, 218, 235, 334` | `kichBan/NS.test.js › [NS-B-15]` | DAT |
| NS-B-16 | tài khoản tạm kiêm quanLy + HR | trưởng một phòng | GET /nhanVien, /10, xuatExcel | quyền hợp: toàn công ty, có ngân hàng | `SV:50-52` | `kichBan/NS.test.js › [NS-B-16]` | DAT |
| NS-B-17 | tài khoản tạm kiêm Admin + nhanVien | | GET /nhanVien; /5 | 403; 404 (Admin không mở rộng quyền xem hồ sơ) | `RT:47`; `SV:213-223` | `kichBan/NS.test.js › [NS-B-17]` | DAT |
| NS-B-18 | hr, nhanvien | | đổi số tài khoản, SĐT, địa chỉ | nhật ký `SUA_NHAN_VIEN` / `CAP_NHAT_HO_SO_CA_NHAN` có IP; STK, SĐT chỉ 4 số cuối; địa chỉ, ngân hàng chỉ ghi "đã thay đổi" | `SV:95-110, 326` | `kichBan/NS.test.js › [NS-B-18]` | DAT |
| NS-B-19 | hr → admin | | hr sửa ngày sinh NV, admin đọc nhật ký `SUA_NHAN_VIEN` | chiTiet chỉ ghi "ngaySinh: đã thay đổi", không có ngày cũ/mới | Q7; phan-quyen §3 | `kichBan/NS.test.js › [NS-B-19]` | DAT |

## C. Trạng thái & ca biên
Gợi ý cần phủ: trùng maNhanVien (409), HR không sửa hồ sơ của chính mình, quanLy không thấy soTaiKhoanNganHang/tenNganHang, điều chuyển giữa phòng, đổi trạng thái lao động.

| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|
| NS-C-01 | hr | | POST /nhanVien có kèm `maNhanVien: "NV0001"` | 201; bỏ qua mã gửi lên, sinh mã kế tiếp; có tài khoản, vai trò nhanVien, quỹ phép, nhật ký | `SV:242-298` | `kichBan/NS.test.js › [NS-C-01]` | DAT |
| NS-C-02 | hr + hr2 | hai vị trí thuộc hai phòng khác nhau | 2 POST /nhanVien song song | mã khác nhau, không trùng, không 500 | `RP:97-105`; `ketNoiCsdl.js:48-56` | `kichBan/NS.test.js › [NS-C-02]` | DAT |
| NS-C-03 | hr | | POST trùng `tenDangNhap` (khác hoa thường) / trùng email | 409 nêu đúng trường trùng; không tạo bản ghi nào | `SV:263-266` | `kichBan/NS.test.js › [NS-C-03]` | DAT |
| NS-C-04 | hr + hr2 | hai phòng khác nhau, cùng `tenDangNhap` | 2 POST song song | một 201, một 409 "Tên đăng nhập đã tồn tại" | `SV:263-268`; `xuLyLoi.js:33` (409 nhưng thông báo chung chung) | `kichBan/NS.test.js › [NS-C-04]` | DAT |
| NS-C-05 | hr | | POST `ngaySinh=1900-01-01`, `ngayVaoLam=1950-01-01` | 400 ngày không hợp lệ | `SV:82-92` (chấp nhận 201) | `kichBan/NS.test.js › [NS-C-05]` | DAT |
| NS-C-06 | hr | | POST: đủ 15 tuổi đúng ngày vào làm / thiếu 1 ngày; vào làm hôm nay +180 / +181; sinh 29/02; ngày không có thật; ngày sinh tương lai | 201 / 400; 201 / 400; tính đúng; 400; 400 | `SV:78-92`; `KTDL:7-11` | `kichBan/NS.test.js › [NS-C-06]` | DAT |
| NS-C-07 | hr | | POST `hoVaTen` dạng Unicode NFD ("Nguyễn" tổ hợp) | 201, lưu dạng NFC | `RT:29` (400) | `kichBan/NS.test.js › [NS-C-07]` | DAT |
| NS-C-08 | nhanvien, hr | | PATCH /toi và PATCH /:id không có body hoặc sai Content-Type | 400 "Không có thông tin nào để cập nhật" | `KTDL:85`; `SV:66` (500) | `kichBan/NS.test.js › [NS-C-08]` | DAT |
| NS-C-09 | hr | | GET ?trang=0, abc, 1.5, 2147483648; kichThuoc=-1; phongBanId=x; trangThaiLamViec=PENDING; kichThuoc=1000 | 400 cho tham số sai; 1000 giới hạn về 100 | `thamSoTruyVan.js:8-14, 44-48`; `CT:11-21` | `kichBan/NS.test.js › [NS-C-09]` | DAT |
| NS-C-10 | hr | | GET ?tuKhoa=`%`, `_`, `\`, `' OR 1=1` | coi là ký tự thường, không khớp tất cả, không 500 | `RP:35-39` | `kichBan/NS.test.js › [NS-C-10]` | DAT |
| NS-C-11 | hr | | GET /nhanVien và /xuatExcel ?tuKhoa=a&tuKhoa=b | 400, không trả/xuất toàn bộ | `thamSoTruyVan.js:39-41` (bỏ qua bộ lọc) | `kichBan/NS.test.js › [NS-C-11]` | DAT |
| NS-C-12 | hr | NV có `diaChi` bắt đầu `=`, `+`, `-`, `@`; chứa dấu phẩy, nháy kép, xuống dòng | xuatExcel | ô bị vô hiệu công thức bằng `'`, cột không lệch | `xuatCsv.js:6-10` | `kichBan/NS.test.js › [NS-C-12]` | DAT |
| NS-C-13 | hr | SĐT `0905000001`, STK `0011000000001` | xuatExcel, mở bằng Excel | giữ số 0 đầu và đủ chữ số | `xuatCsv.js:6-10` (ghi số trần) | `kichBan/NS.test.js › [NS-C-13]` | DAT |
| NS-C-14 | hr | | xuatExcel vượt 5000 dòng; bộ lọc không khớp ai | 400, không ghi nhật ký; 200 chỉ có dòng tiêu đề | `SV:554-557` | `kichBan/NS.test.js › [NS-C-14]` | DAT |
| NS-C-15 | hr | | GET /nhanVien/abc, /0, /2147483648, /99999 | 400, 400, 400, 404 | `CT:6-8` | `kichBan/NS.test.js › [NS-C-15]` | DAT |
| NS-C-16 | nhanvien | | PATCH /toi chỉ STK mà xóa tên ngân hàng; STK có chữ; STK kiểu số; SĐT 9 số; địa chỉ 256 ký tự | 400, DB không đổi | `SV:317-323`; `RT:17-22` | `kichBan/NS.test.js › [NS-C-16]` | DAT |
| NS-C-17 | hr, nhanvien | | PATCH giá trị y nguyên | 200 "Không có thông tin nào thay đổi", không ghi nhật ký | `SV:314-315` | `kichBan/NS.test.js › [NS-C-17]` | DAT |
| NS-C-18 | hr | | PATCH `hoVaTen`, `ngaySinh`, `ngayVaoLam`, `gioiTinh` = null hoặc "" | 400 | `SV:68-69` | `kichBan/NS.test.js › [NS-C-18]` | DAT |
| NS-C-19 | hr | NV có HĐ / chấm công / đơn nghỉ | PATCH `ngayVaoLam` sau ngày phát sinh sớm nhất; bằng đúng ngày đó | 409 nêu ngày; 200 kèm `canhBao` quỹ phép | `SV:352-375` | `kichBan/NS.test.js › [NS-C-19]` | DAT |
| NS-C-20 | hr + hr2 | | PATCH cùng NV song song: khác trường; cùng trường | cả hai 200, không mất thay đổi khác trường; cùng trường thì người sau thắng, nhật ký nối đúng cũ → mới | `SV:311-326` | `kichBan/NS.test.js › [NS-C-20]` | DAT |
| NS-C-21 | hr | | dieuChuyen sang vị trí còn chỗ ở phòng khác | 200; nhật ký `DIEU_CHUYEN_NHAN_VIEN` có IP, cũ → mới, lý do; quanLy cũ mất, quanLy mới thấy NV ngay | `SV:498-523` | `kichBan/NS.test.js › [NS-C-21]` | DAT |
| NS-C-22 | hr | | dieuChuyen: đúng vị trí hiện tại; vị trí không tồn tại; vị trí/phòng/chức danh đã ngừng (đủ định biên: xem CC-C-16) | 400; 404; 409 | `SV:114-126, 508-511` | `kichBan/NS.test.js › [NS-C-22]` | DAT |
| NS-C-23 | hr | NV là trưởng phòng P | dieuChuyen sang chức danh khác trong chính P (rời phòng: xem CC-C-34) | 200, vẫn là trưởng P | `SV:512-516` | `kichBan/NS.test.js › [NS-C-23]` | DAT |
| NS-C-24 | hr + hr2 | | dieuChuyen cùng NV sang hai vị trí khác nhau song song | một 200; bên kia 409 hoặc chạy sau trên dữ liệu mới; số nhật ký = số lần thành công | `SV:145-158` | `kichBan/NS.test.js › [NS-C-24]` | DAT |
| NS-C-25 | hr | | doiTrangThai mọi cặp hợp lệ: TV→CT, TV→TN, TV→NV, CT→TN, CT→NV, TN→CT, TN→NV, NV→TV, NV→CT | 200; nhật ký `DOI_TRANG_THAI_LAM_VIEC` có IP, cũ → mới, lý do | `SV:34-39, 381-495` | `kichBan/NS.test.js › [NS-C-25]` | DAT |
| NS-C-26 | hr | | cặp cấm: CT→TV, NV→TN, 4 cặp giữ nguyên; giá trị lạ; thiếu trường | 400, DB không đổi | `SV:386-389`; `RT:92` | `kichBan/NS.test.js › [NS-C-26]` | DAT |
| NS-C-27 | hr | TN từ TV; TN từ CT (NV0011) | doiTrangThai THU_VIEC | 200; 400 | `SV:391-400` | `kichBan/NS.test.js › [NS-C-27]` | DAT |
| NS-C-28 | hr | NV có HĐ hiệu lực, đơn CHO_DUYET, phiếu KPI CHO_DUYET (kỳ mở) | cho nghỉ việc | 200, một transaction: HĐ `DA_CHAM_DUT` + `lichsuhopdong`, đơn `DA_HUY`, phiếu `BAN_NHAP`, tài khoản `KHOA`, đủ nhật ký | `SV:421-491` | `kichBan/NS.test.js › [NS-C-28]` | DAT |
| NS-C-29 | hr | như C-28, có thêm bảng lương nháp, yêu cầu công và đề xuất KTKL chờ | cho nghỉ việc trên API và web | API trả `canhBao` đủ các mục và web hiển thị cho HR | API đúng `SV:471-488`; web không hiện `CTNV.jsx:149-156` | `kichBan/NS.test.js › [NS-C-29]` (phần API; giao diện chờ Playwright) | DAT |
| NS-C-30 | hr | HĐ đã quá ngày kết thúc / HĐ bắt đầu trong tương lai | cho nghỉ việc | HĐ quá hạn giữ nguyên; HĐ tương lai kết thúc = ngày bắt đầu | `SV:442-451` | `kichBan/NS.test.js › [NS-C-30]` | DAT |
| NS-C-31 | tài khoản tạm HR không có hồ sơ | NV có HĐ hiệu lực | cho nghỉ việc | 403 và rollback toàn bộ: trạng thái, tài khoản, nhật ký không đổi | `SV:445-447`; `ketNoiCsdl.js:26-44` | `kichBan/NS.test.js › [NS-C-31]` | DAT |
| NS-C-32 | hr | NV bị khóa do nghỉ việc | cho quay lại | tài khoản mở, nhật ký `MO_KHOA_TAI_KHOAN_NGHI_VIEC`; token cũ vẫn 401 | `SV:428-435`; `xacThucService.js:114` | `kichBan/NS.test.js › [NS-C-32]` | DAT |
| NS-C-33 | hr | tài khoản do Admin khóa trước khi nghỉ việc | cho nghỉ việc rồi quay lại | tài khoản vẫn `KHOA` và phản hồi báo HR cần Admin mở khóa | `SV:428-436` (giữ khóa đúng, không báo) | `kichBan/NS.test.js › [NS-C-33]` | DAT |
| NS-C-34 | hr | vị trí cũ đã đủ định biên hoặc đã ngừng | quay lại làm việc; điều chuyển trước rồi quay lại | 409, tài khoản vẫn khóa; 200 | `SV:414, 506-511` | `kichBan/NS.test.js › [NS-C-34]` | DAT |
| NS-C-35 | hr | đích có vai trò Admin / giamDoc / HR | cho nghỉ việc; cho tạm nghỉ | 403 yêu cầu Admin thu hồi vai trò; 200 (nếu không là trưởng) | `SV:406-413` | `kichBan/NS.test.js › [NS-C-35]` | DAT |
| NS-C-36 | hr + hr2 | NV THU_VIEC | song song: ký HĐ chính thức `chuyenChinhThuc=true` và doiTrangThai TAM_NGHI | kết quả tuần tự; nhật ký ghi đúng trạng thái trước đó (CHINH_THUC nếu HĐ xong trước) | `PB:69-78`; `SV:152-153` (đọc ảnh chụp cũ) | `kichBan/NS.test.js › [NS-C-36]` | DAT |
| NS-C-37 | hr + hr2 | | cùng cho một NV nghỉ việc song song | một 200, một 400 "đã ở trạng thái này"; một `lichsuhopdong`, một nhật ký khóa | `SV:384-386` | `kichBan/NS.test.js › [NS-C-37]` | DAT |
| NS-C-38 | hr + nhanvien | | NV gửi đơn nghỉ đúng lúc bị cho nghỉ việc | không còn đơn `CHO_DUYET` của người `DA_NGHI_VIEC` | `SV:475`; `nghiPhepService.js:421-424` | `kichBan/NS.test.js › [NS-C-38]` | DAT |
| NS-C-39 | hr | định biên còn 1 chỗ | thêm mới và điều chuyển vào cùng vị trí song song | đúng một thành công, không vượt định biên | `SV:114-126`; `RP:110-118` | `kichBan/NS.test.js › [NS-C-39]` | DAT |
| NS-C-40 | hr | | lyDo 201 ký tự; lyDo không phải chuỗi | 400 | `RT:93, 103` | `kichBan/NS.test.js › [NS-C-40]` | DAT |
| NS-C-41 | hr | NV không có HĐ/chấm công/đơn trước ngày mới | sửa ngày vào làm trên web | web hiện cảnh báo kiểm tra lại quỹ phép | `SV:369-374`; `CTNV.jsx:149-156` (không hiện) | `kichBan/NS.test.js › [NS-C-41]` (phần API; giao diện chờ Playwright) | DAT |
| NS-C-42 | nhanvien | trưởng phòng cha là NV0003 | Hồ sơ của tôi: sửa SĐT, Lưu | "Quản lý trực tiếp" vẫn là NV0003 | `SV:329`; `HSCT.jsx:51` (thành "Ban Giám đốc") | `kichBan/NS.test.js › [NS-C-42]` (phần API; giao diện chờ Playwright) | DAT |
| NS-C-43 | hr | | web: điều chuyển NV0005 sang PKD | "Quản lý trực tiếp" đổi sang trưởng PKD ngay | `SV:521`; `CTNV.jsx:154` (giữ người cũ) | `kichBan/NS.test.js › [NS-C-43]` (phần API; giao diện chờ Playwright) | DAT |
| NS-C-44 | hr | đang mở tab Hợp đồng | cho nghỉ việc | danh sách HĐ tải lại, hiện "Đã chấm dứt" | `CTNV.jsx:34-44` (không tải lại) | (thuần giao diện, chưa có test; chờ Playwright) | CHUA_TEST |
| NS-C-45 | hr | NV0011 TAM_NGHI (trước là chính thức) | web: mở Đổi trạng thái, chọn Thử việc | nếu bị từ chối thì báo bằng nhãn tiếng Việt, trạng thái không đổi | `CTNV.jsx:19`; `SV:396-397` (400 đúng, câu chứa mã; gợi ý 10) | `kichBan/NS.test.js › [NS-C-45]` (phần API; giao diện chờ Playwright) | DAT |
| NS-C-46 | hr | | thêm NV vào làm hôm nay / ngày 31/12 / năm sau (trong 180 ngày) | quỹ phép tạo đúng năm và đúng số ngày theo tháng làm việc | `SV:286-293`; `tinhNgayNghi.js:50-67` | `kichBan/NS.test.js › [NS-C-46]` | DAT |
| NS-C-47 | hr | | 15 request doiTrangThai/dieuChuyen song song trên các NV khác nhau | mọi request có phản hồi, backend không treo | `SV:115, 146, 149, 504` (nguy cơ cạn pool; suy từ code) | `kichBan/NS.test.js › [NS-C-47]` | DAT |
| NS-C-48 | hr | lỗi giữa transaction (tạm đổi tên vai trò nhanVien) | POST /nhanVien | 500; không còn `nguoidung`, `nhanvien`, `quyngayphep`, nhật ký mồ côi | `SV:261-298` | `kichBan/NS.test.js › [NS-C-48]` | DAT |
| NS-C-49 | hr | | bấm "Thêm nhân viên" / "Điều chuyển" hai lần liên tiếp | chỉ một bản ghi, một nhật ký; lần 2 nhận 409 hoặc 400 | `HopThoaiBieuMau.jsx:35-47`; `SV:154, 263, 508` | `kichBan/NS.test.js › [NS-C-49]` (phần API; giao diện chờ Playwright) | DAT |
| NS-C-50 | hr | NV TAM_NGHI / DA_NGHI_VIEC | PATCH hồ sơ (sửa STK để quyết toán) | 200, có nhật ký | `SV:340-376` | `kichBan/NS.test.js › [NS-C-50]` | DAT |
| NS-C-51 | hr | | doiTrangThai DA_NGHI_VIEC không có lyDo / lyDo toàn khoảng trắng; trạng thái khác không có lyDo | 400 "Lý do nghỉ việc không được để trống", DB không đổi; 200 | Q1; `doiTrangThai` | `kichBan/NS.test.js › [NS-C-51]` | DAT |
| NS-C-52 | hr | THU_VIEC chỉ có HĐ thử việc / không có HĐ; THU_VIEC đã có HĐ chính thức còn hạn | doiTrangThai CHINH_THUC | 200 kèm `canhBao` chưa có HĐ chính thức; 200 không có `canhBao` | Q2; BLLĐ 2019 Điều 27 | `kichBan/NS.test.js › [NS-C-52]` | DAT |
| NS-C-53 | hr | còn đơn nghỉ CHO_DUYET | doiTrangThai TAM_NGHI | 200, `canhBao` nêu số đơn; đơn giữ nguyên CHO_DUYET | Q3 | `kichBan/NS.test.js › [NS-C-53]` | DAT |
| NS-C-54 | hr | có đơn DA_DUYET kết thúc sau hôm nay | cho nghỉ việc | 200, `canhBao` nêu số đơn; đơn và quỹ phép giữ nguyên | Q4 | `kichBan/NS.test.js › [NS-C-54]` | DAT |
| NS-C-55 | hr | NV thuộc phòng A, trưởng kiêm nhiệm phòng B | dieuChuyen A → C; NV vừa thuộc vừa làm trưởng A → C | 200, vẫn là trưởng B, vẫn có vai trò quanLy; 409 | Q6; `chanNeuLaTruongBoPhan` | `kichBan/NS.test.js › [NS-C-55]` | DAT |
| NS-C-56 | hr | THU_VIEC → TAM_NGHI, không có HĐ chính thức; DA_NGHI_VIEC không có HĐ | doiTrangThai CHINH_THUC | 200 kèm `canhBao` chưa có HĐ chính thức | reviewer lượt 2 (L1) | `kichBan/NS.test.js › [NS-C-56]` | DAT |
| NS-C-57 | hr + hr2 | NV có HĐ xác định thời hạn đang hiệu lực | cho nghỉ việc song song với gia hạn cùng HĐ | HĐ không bao giờ vừa `DA_CHAM_DUT` vừa mang ngày kết thúc mới; bên chạy sau thấy dữ liệu mới nhất | `hopDongService.khoaVaLayHopDong` (T1) | `kichBan/NS.test.js › [NS-C-57]` | DAT |
| NS-C-58 | nhanvien | có phiếu KPI | 30 request `POST /phieuDanhGiaKpi/:id/guiDuyet` song song | mọi request có phản hồi, backend không treo (cùng loại NS-C-47) | `kpiService.khoaPhieuTrongKyMo` (N1) | `kichBan/NS.test.js › [NS-C-58]` | DAT |
| NS-C-59 | hr, admin | | 2 request song song tạo trùng email: thêm nhân viên và tạo tài khoản độc lập | một 201, một 409 "Email đã được sử dụng" | `utils/loiTrungTaiKhoan.js` (L5) | `kichBan/NS.test.js › [NS-C-59]` | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| NS-D-01 | hr → nhân viên mới | HR thêm NV thử việc → nhận mật khẩu tạm → lập HĐ thử việc → NV đăng nhập, buộc đổi mật khẩu → xem Hồ sơ của tôi, bổ sung SĐT và ngân hàng → HR thấy thông tin mới, nhật ký che số | `hanhTrinh/nhanVien.test.js › [NS-D-01]` | DAT |
| NS-D-02 | hr → quanly, quanly2 | HR điều chuyển NV từ PKT-PT sang PKD → quanly không còn thấy, quanly2 thấy (không có ngân hàng) → đơn nghỉ CHO_DUYET chuyển người duyệt theo phòng mới | `hanhTrinh/quanLy.test.js › [NS-D-02]` | DAT |
| NS-D-03 | hr → nhanvien → hr | NV còn đơn chờ duyệt và HĐ → HR cho nghỉ việc, đọc cảnh báo → phiên của NV bị đá (401) → HR tái tuyển vào vị trí mới → NV đăng nhập lại, HR lập HĐ mới | `hanhTrinh/HR.test.js › [NS-D-03]` | DAT |
| NS-D-04 | giamdoc, quanly, admin, nhanvien | theo menu Nhân sự: giamdoc xem và xuất đủ cột, không có nút sửa; quanly chỉ phạm vi mình, không có ngân hàng; admin và nhanvien mở thẳng `/nhanSu/danhSach`, `/nhanSu/danhSach/5` bị đưa về trang chủ | `hanhTrinh/giamDoc.test.js › [NS-D-04]` (phần redirect UI chờ Playwright) | DAT |

## E. Đối chiếu nghiệp vụ thực tế
Gợi ý: tuổi lao động tối thiểu 15 (BLLĐ 2019 Điều 143); thời gian thử việc tối đa 180/60/30/6 ngày (Điều 25); lương thử việc ≥ 85% (Điều 26). Phải trích điều khoản; không chắc mức hiện hành thì ghi `CẦN XÁC MINH`.

| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code (file:dòng) | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|
| NS-E-01 | Tuổi lao động tối thiểu đủ 15 (BLLĐ 2019 Điều 3 khoản 1) | `SV:29, 83` tính tại ngày vào làm | KHOP | | KET_LUAN |
| NS-E-02 | Lao động dưới 18 tuổi có giới hạn công việc, giờ làm và theo dõi riêng (BLLĐ 2019 Điều 143-147) | không phân biệt nhóm 15-17 tuổi, không cảnh báo | GIAN_LUOC | | KET_LUAN |
| NS-E-03 | Tuổi nghỉ hưu tăng theo lộ trình (BLLĐ 2019 Điều 169; mức theo năm CẦN XÁC MINH); vẫn được dùng người lao động cao tuổi (Điều 148, 149) | `SV:30` chỉ chặn trên 80 tuổi để tránh nhập nhầm, không cảnh báo tuổi hưu | GIAN_LUOC | | KET_LUAN |
| NS-E-04 | Thử việc tối đa 180 ngày (quản lý doanh nghiệp), 60 ngày (từ cao đẳng), 30 ngày (trung cấp, công nhân kỹ thuật, nhân viên nghiệp vụ), 6 ngày làm việc (việc khác) (BLLĐ 2019 Điều 25) | `hopDongService.js:20, 51` áp chung 180 ngày; schema không lưu trình độ. Chi tiết ở module HD | GIAN_LUOC | | KET_LUAN |
| NS-E-05 | Lương thử việc ít nhất 85% mức lương công việc (BLLĐ 2019 Điều 26) | `taoHopDong` không kiểm tra, không cảnh báo (`hopDongService.js:186-269`). Chi tiết ở module HD | GIAN_LUOC | | KET_LUAN |
| NS-E-06 | Thử việc đạt thì phải giao kết HĐLĐ (BLLĐ 2019 Điều 27) | đổi THU_VIEC → CHINH_THUC không chặn, trả `canhBao` khi thiếu HĐ chính thức | GIAN_LUOC (cảnh báo, không chặn) | | KET_LUAN |
| NS-E-07 | Tạm hoãn HĐLĐ có căn cứ và nhận lại người lao động trong 15 ngày sau khi hết hạn tạm hoãn (BLLĐ 2019 Điều 30, 31) | TAM_NGHI chỉ là trạng thái + nhật ký, không có thời hạn hay nhắc hạn | GIAN_LUOC | | KET_LUAN |
| NS-E-08 | Chấm dứt HĐLĐ: báo trước (Điều 35, 36), thông báo văn bản (Điều 45), thanh toán trong 14 ngày làm việc (Điều 48), trả tiền phép chưa nghỉ (Điều 113 khoản 3) | nghỉ việc có hiệu lực ngay hôm nay, tự chấm dứt HĐ; không theo dõi báo trước, không tính tiền phép còn lại | GIAN_LUOC | | KET_LUAN |
| NS-E-09 | Sổ quản lý lao động gồm số định danh, quốc tịch, trình độ, BHXH... (Nghị định 145/2020 Điều 3); bảo vệ dữ liệu cá nhân (Nghị định 13/2023, Luật Bảo vệ dữ liệu cá nhân; hiệu lực hiện hành CẦN XÁC MINH) | schema `nhanvien` không có các cột trên; ngân hàng ẩn với quanLy/Admin, nhật ký che số, ghi nhật ký khi xuất | GIAN_LUOC | | KET_LUAN |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|
| NS-G-01 | (Đã sửa 2026-12-22) hủy request cũ khi gõ tìm kiếm nhanh ở danh sách nhân viên (`DSNV.jsx:78-91`) | reviewer | 2026-12-22 |
| NS-G-02 | (Đã sửa 2026-12-22) ghi đúng hạn mật khẩu tạm "tối đa 7 ngày từ lúc cấp" ở form Thêm nhân viên và thông báo hết hạn | reviewer | 2026-12-22 |

## Vấn đề reviewer phát hiện (2026-12-22, ĐÃ SỬA CẢ 15 MỤC)
Số dòng bên dưới là của code trước khi sửa. Mục 4 đã tái hiện được: 30 request đồng thời làm backend treo hẳn, nên thực tế là lỗi nghiêm trọng; `chayTransaction` nay có bước `docTruoc` trên cùng kết nối, áp dụng cho cả `nguoiDungService` và `coCauToChucService`. Mục 10 chỉ đổi thông báo sang nhãn tiếng Việt, hộp thoại vẫn liệt kê "Thử việc" cho người tạm nghỉ.

Viết tắt: `SV` = `backend/src/services/nhanVienService.js`, `RP` = `backend/src/repositories/nhanVienRepository.js`, `CT` = `backend/src/controllers/nhanVienController.js`, `RT` = `backend/src/routes/nhanVienRoutes.js`, `KTDL` = `backend/src/middlewares/kiemTraDuLieu.js`, `PB` = `backend/src/repositories/phongBanRepository.js`; `CTNV.jsx`, `HSCT.jsx`, `DSNV.jsx` = `TrangChiTietNhanVien`, `TrangHoSoCuaToi`, `TrangDanhSachNhanVien` trong `frontend/src/pages/nhanSu/`.

### Nên sửa

**1. Cảnh báo khi cho nghỉ việc hoặc đổi ngày vào làm không bao giờ hiện trên web** (NS-C-29, NS-C-41)
- Vị trí: `CTNV.jsx:149-156`. Backend trả `data.canhBao` ở `SV:370-373` và `SV:493`, nhưng `capNhat` chỉ trộn vào `hoSo` rồi đóng hộp thoại; không chỗ nào hiển thị.
- Tái hiện: hr cho NV có hợp đồng, bảng lương nháp và yêu cầu điều chỉnh công chờ duyệt nghỉ việc. Hộp thoại đóng im lặng. HR không biết phải "Tính lại" bảng lương hay xử lý yêu cầu công còn tồn.
- Sửa: thêm state `canhBao` và `thongBao`. Sau mỗi thao tác hiện `kq.message` và `kq.data.canhBao`, tách `canhBao` khỏi `hoSo`, xóa `loi` cũ (`setLoi('')`). Cách này cũng xử lý việc Sửa, Điều chuyển không có thông báo thành công.

**2. "Quản lý trực tiếp" hiển thị sai sau khi lưu** (NS-C-42, NS-C-43)
- Hồ sơ của tôi: PATCH `/toi` trả hồ sơ không có `quanLyTrucTiep` (`SV:329`), `HSCT.jsx:51` thay toàn bộ state, nên `TheHoSo.jsx:55` hiện "Ban Giám đốc". Tái hiện: nhanvien sửa SĐT rồi Lưu, dòng quản lý đổi từ Nguyễn Văn Hùng thành Ban Giám đốc đến khi F5.
- Điều chuyển: `SV:521` không trả `quanLyTrucTiep`, `CTNV.jsx:154` giữ giá trị cũ, nên vẫn hiện trưởng phòng cũ.
- Sửa: backend gắn `quanLyTrucTiep` vào kết quả PATCH `/toi`, PATCH `/:id`, `doiTrangThai`, `dieuChuyen`, tính sau khi commit. Hoặc frontend tải lại GET sau thao tác.

**3. PATCH không có body trả 500** (NS-C-08)
- Express 5 để `req.body = undefined` khi không có body hoặc sai Content-Type (`body-parser/lib/read.js:52-60`). `KTDL:85` chỉ dùng `{}` tạm, không gán lại. `chonTruong(undefined)` ném TypeError ở `SV:66`.
- Tái hiện: nhanvien gọi `PATCH /api/v1/nhanVien/toi` không body; hr gọi `PATCH /nhanVien/5` không body. Kỳ vọng 400.
- Sửa ở `KTDL:85`: `req.body = req.body ?? {};`. Có lợi cho mọi route dùng middleware này.

**4. Lấy kết nối pool khi đang giữ kết nối transaction, có thể treo toàn backend** (NS-C-47)
- Trong `chayTransaction`, code gọi thêm truy vấn qua `pool`: `SV:115`, `SV:146`, `SV:149`, `SV:504`. Pool có 10 kết nối, hàng đợi không có thời gian chờ (`ketNoiCsdl.js:3-15`).
- Khi 10 transaction cùng giữ 10 kết nối và cùng chờ kết nối thứ 11 thì không bên nào nhả. Mọi API treo tới khi khởi động lại.
- Tái hiện: khoảng 15 request `doiTrangThai` hoặc `dieuChuyen` song song. Tôi suy từ code, chưa chạy.
- Cùng kiểu: `nguoiDungService.js:49-51` (Admin/HR).
- Sửa: đọc trước ngoài `chayTransaction` rồi truyền vào. Khi thử lại do deadlock, kiểm tra ở `SV:154` vẫn phát hiện dữ liệu cũ và trả 409. Tăng `connectionLimit` chỉ giảm xác suất.

**5. Đọc ảnh chụp cũ khi đổi trạng thái chạy song song với ký hợp đồng chính thức** (NS-C-36)
- `khoaViTri` có SELECT thường (`PB:69-78`), chạy trước khi khóa `nhanvien` (`SV:152-153`), nên ảnh chụp REPEATABLE READ chốt quá sớm. Chú thích `SV:143` nói ngược lại.
- Ký hợp đồng có `chuyenChinhThuc` chỉ khóa `nhanvien`, không khóa phòng/vị trí (`hopDongService.js:197, 243`), nên lọt vào khoảng này.
- Tái hiện: hr2 ký HĐ chính thức cho NV0006 đúng lúc hr đổi sang TAM_NGHI. Bên đổi trạng thái chờ khóa, sau đó vẫn đọc `THU_VIEC` và ghi nhật ký "THU_VIEC -> TAM_NGHI". Vì `SV:391-400` suy từ nhật ký này, người đã chính thức quay về được THU_VIEC.
- Sửa: cho `khoaNhanVien` trả luôn `trangThaiLamViec, chucDanhPhongBanId` từ câu `FOR UPDATE` và dùng các giá trị đó.

**6. Tệp "Xuất Excel" làm hỏng SĐT và số tài khoản khi mở bằng Excel** (NS-C-13)
- `utils/xuatCsv.js:6-10` ghi `0905000001`, `0011000000001` dạng trần. Excel tự đổi thành số nên mất số 0 đầu; số tài khoản trên 15 chữ số mất chính xác. `docs/thiet-ke/xuat-excel-nhan-vien.md` dòng 9 yêu cầu giữ dạng chuỗi.
- Sửa: với cột SĐT và STK, xuất `="0905000001"` (bọc nháy kép theo chuẩn CSV) qua một hàm riêng, chỉ áp khi giá trị toàn chữ số.

### Gợi ý
7. **Tab Hợp đồng không tải lại sau khi cho nghỉ việc** (`CTNV.jsx:34-44`): `tai` chỉ phụ thuộc `nhanVien.id`. Đứng ở tab Hợp đồng rồi cho nghỉ việc thì HĐ vẫn hiện "Hiệu lực". Thêm `trangThaiLamViec` vào phụ thuộc. (NS-C-44)
8. **Tái tuyển nhưng tài khoản vẫn khóa mà không báo** (`SV:428-436`): xảy ra khi Admin khóa trước đó hoặc đích có vai trò cấp cao. HR nhận "thành công", trang cũng không hiện trạng thái tài khoản. Thêm `canhBao` "Tài khoản vẫn bị khóa, cần Admin mở". (NS-C-33)
9. **Ngày sinh và ngày vào làm cùng quá xa được chấp nhận** (`SV:82-92`): tuổi tối đa chỉ so với ngày vào làm. `ngaySinh=1900-01-01`, `ngayVaoLam=1950-01-01` trả 201. So thêm với hôm nay. (NS-C-05)
10. **Lựa chọn chắc chắn lỗi**: `CTNV.jsx:19` luôn cho TAM_NGHI sang "Thử việc". NV0011 (trước là chính thức) chọn vào nhận 400. Thông báo ở `SV:388, 397` còn lộ mã `TAM_NGHI`, `THU_VIEC` thay vì nhãn tiếng Việt. (NS-C-45)
11. **Hạn mật khẩu tạm ghi sai** ở `DSNV.jsx:181` và `xacThucService.js:55`: ghi "72 giờ kể từ ngày vào làm", nhưng thực tế tối đa 7 ngày từ lúc cấp (`nhatKyRepository.js:39-42`, XT-C-12). NV vào làm sau 10 ngày sẽ không đăng nhập được ngày đầu. Nên ghi rõ giới hạn 7 ngày.
12. **Trùng tên đăng nhập khi hai HR thêm đồng thời vào hai phòng khác nhau**: DB đúng (409) nhưng câu chung chung "Dữ liệu bị trùng với bản ghi đã có" (`xuLyLoi.js:33`). Bắt `ER_DUP_ENTRY` ở `SV:268`. (NS-C-04)
13. **Họ tên Unicode tổ hợp (NFD) bị từ chối**: `RT:29` chỉ nhận `\p{L}`, không nhận dấu tổ hợp `\p{M}`. Dán "Nguyễn" dạng NFD thì báo "chỉ gồm chữ cái". Chuẩn hóa `.normalize('NFC')` trước khi kiểm tra. (NS-C-07)
14. **`tuKhoa` lặp bị bỏ qua âm thầm** (`thamSoTruyVan.js:39-41`): `?tuKhoa=a&tuKhoa=b` trả hoặc xuất toàn bộ, trong khi `trangThaiLamViec` lặp thì 400. (NS-C-11)
15. **Danh sách có thể hiện kết quả cũ** (`DSNV.jsx:78-91`): chỉ hủy hẹn giờ, không hủy request đang bay. Phản hồi chậm của từ khóa trước có thể ghi đè. Nghi ngờ về tần suất, đường code thì có.

### Người dùng đã quyết định (2026-12-22)
Q1-Q4, Q6, Q7: theo đề xuất, đã sửa code. Q5, Q8: không sửa code, ghi "Hạn chế đã biết" (Q8 có nhắc trong hộp thoại).
- **Q1. Lý do nghỉ việc có bắt buộc không?** Chấm dứt HĐ riêng bắt buộc lý do (`hopDongService.js:355`), còn cho nghỉ việc cũng chấm dứt HĐ nhưng lý do tùy chọn (`RT:93`). Đề xuất: bắt buộc khi chuyển DA_NGHI_VIEC.
- **Q2. Chuyển THU_VIEC sang CHINH_THUC khi chưa có HĐ chính thức:** hiện cho phép, không cảnh báo. Đề xuất: vẫn cho, trả `canhBao` "chưa có hợp đồng lao động chính thức".
- **Q3. Chuyển TAM_NGHI khi còn đơn nghỉ CHO_DUYET:** đơn giữ nguyên và vẫn duyệt được (`nghiPhepService.js:637` chỉ chặn DA_NGHI_VIEC). Đề xuất: cảnh báo số đơn còn tồn.
- **Q4. Đơn nghỉ đã DUYỆT ở tương lai khi nghỉ việc:** không hủy, không hoàn quỹ. Lương không sai vì đã cắt theo ngày kết thúc HĐ (`luongService.js:129-139`). Đề xuất: đưa số đơn vào `canhBao`.
- **Q5. Tái tuyển vẫn giữ ngày vào làm cũ:** không sửa được sang ngày mới vì HĐ cũ (`SV:357`), nên thâm niên và phép tính liền mạch. Đề xuất: chấp nhận, ghi "Hạn chế đã biết".
- **Q6. Trưởng phòng kiêm nhiệm:** NV thuộc phòng A, trưởng kiêm nhiệm phòng B, chuyển A sang C bị 409 (`SV:167-176, 515`) dù vẫn có thể tiếp tục kiêm nhiệm. Đề xuất: chỉ chặn khi rời phòng mà mình vừa thuộc vừa làm trưởng.
- **Q7. Admin thuần xem nhật ký `SUA_NHAN_VIEN`** thấy họ tên và ngày sinh cũ/mới (`SV:107`), trong khi phan-quyen §3 chỉ cho Admin xem hồ sơ của mình. Đề xuất: ngày sinh chỉ ghi "đã thay đổi".
- **Q8. Ngày nghỉ việc luôn là hôm nay** (`SV:449`), không nhập được ngày hiệu lực. Muốn đúng ngày, HR phải chấm dứt HĐ trước. Đề xuất: ghi hạn chế và nhắc trong hộp thoại.

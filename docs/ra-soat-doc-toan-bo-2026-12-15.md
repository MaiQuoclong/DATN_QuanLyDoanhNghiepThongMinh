# Rà soát đọc toàn bộ mã nguồn (2026-12-15)

Phạm vi: toàn bộ cấu hình gốc, `database/`, `backend/src`, `ai-service/`, `frontend/src`. Không gồm file `.env`, thư mục `tests/` và `docs/thiet-ke/*`.
Chỉ đọc mã, chưa sửa gì. Mỗi mục ghi theo dạng: vị trí → kịch bản lỗi → cách sửa. Đánh dấu `[ ]` khi chưa sửa và `[x]` khi đã sửa.

Đã xử lý trên nhánh `feature/sua-loi-sau-khi-ra-soat`. Xem mục "Kết quả xử lý" ở cuối file. Các mục còn `[ ]` được chuyển vào "Hạn chế đã biết" trong `docs/progress.md`.
Ràng buộc chung: không đổi `database/schema.sql`, nghiệp vụ thiếu cột thì xử lý ở tầng code.

## A. Trung bình (nên sửa trước)

- [x] **A1. Hủy bản nháp AI bằng chat không hủy thật**
  - **Vị trí:** [trichXuat.py:102-110, 266-267](../ai-service/functionCalling/trichXuat.py#L266).
  - **Kịch bản:** `_ngocCanhDangDo` trả về dict không có khóa `banNhapId`, nên điều kiện `dangDo.get("banNhapId")` ở dòng 266 luôn là `None`. Người dùng nói "hủy" thì AI đáp "Đã hủy soạn đơn", nhưng bản nháp vẫn `CHO_XAC_NHAN`. Thẻ trên UI vẫn bấm Xác nhận được trong 30 phút.
  - **Cách sửa:** thêm `"banNhapId": banNhap["id"]` vào dict trả về ở nhánh `BAN_NHAP` của `_ngocCanhDangDo`. Thêm test pytest cho kịch bản hủy rồi kiểm tra trạng thái bản nháp là `HUY`. Frontend (`useTroLyAi`) cần đánh dấu thẻ cũ là HUY khi nhận phản hồi hủy.
  - **Lưu ý:** progress.md mục A-M2 (2026-12-14) ghi đã sửa, nhưng code hiện tại vẫn lỗi.

- [x] **A2. giamDoc bất kỳ hủy được quyết định do giamDoc khác ký**
  - **Vị trí:** [khenThuongKyLuatService.js:529](../backend/src/services/khenThuongKyLuatService.js#L529) `huyQuyetDinh`. UI: [TrangQuyetDinh.jsx:145-150](../frontend/src/pages/khenThuongKyLuat/TrangQuyetDinh.jsx#L145).
  - **Cách sửa:** chỉ cho người ký (`nguoiKyDuyetId`) hủy. Nếu người ký đã nghỉ thì cho giamDoc khác hủy. UI chỉ hiện nút khi đủ điều kiện. Thêm test 403.

- [x] **A3. quanLy hủy được đơn nghỉ đã duyệt kể cả đơn do giamDoc duyệt**
  - **Vị trí:** [nghiPhepService.js:645](../backend/src/services/nghiPhepService.js#L645) `huyDonDaDuyet`. UI: nút "Hủy đã duyệt" ở [HopThoaiChiTietDon.jsx:65](../frontend/src/components/nghiPhep/HopThoaiChiTietDon.jsx#L65) hiện cho mọi quanLy.
  - **Kịch bản:** quanLy hủy được đơn dài ngày mà Ban Giám đốc đã duyệt.
  - **Cách sửa:** quanLy chỉ được hủy đơn do chính mình duyệt (`nguoiDuyetId`) hoặc đơn thuộc chuỗi duyệt của mình. HR và giamDoc giữ nguyên quyền. Backend trả cờ `duocHuyDaDuyet` để UI ẩn hoặc hiện nút.

- [x] **A4. Chuông đếm cả bảng lương mà giamDoc không được duyệt**
  - **Vị trí:** [viecCanChuYService.js:92](../backend/src/services/viecCanChuYService.js#L92) (`BANG_LUONG_CHO_DUYET`).
  - **Kịch bản:** chuông chỉ loại bảng do chính người đó lập, chưa loại bảng người đó đã tham gia chỉnh sửa (`daThamGiaLapBang`). Chuông báo việc, nhưng vào trang thì không duyệt được.
  - **Cách sửa:** áp cùng điều kiện với `luongService.duyet`.

- [x] **A5. Đơn nghỉ vắt qua 2 năm tách thành 2 POST không nguyên tử**
  - **Vị trí:** [HopThoaiTaoDon.jsx:70-77](../frontend/src/components/nghiPhep/HopThoaiTaoDon.jsx#L70).
  - **Kịch bản:** POST đơn 1 thành công, POST đơn 2 lỗi. Form chỉ báo lỗi, đơn 1 vẫn tồn tại. Người dùng gửi lại sẽ gặp 409 chồng lấn.
  - **Cách sửa (chọn 1):**
    - (a) Backend tự tách đơn trong cùng một transaction, bằng endpoint hiện có nhận đơn vắt năm.
    - (b) Khi đơn 2 lỗi thì báo rõ "Đã tạo đơn X cho năm N, đơn năm N+1 lỗi: …" và đóng form.

- [x] **A6. Admin tự sửa vai trò của chính mình**
  - **Vị trí:** [TrangTaiKhoan.jsx:278](../frontend/src/pages/heThong/TrangTaiKhoan.jsx#L278): nút "Phân quyền" không kiểm tra `laMinh`.
  - **Hiện trạng:** backend đã giữ ≥1 Admin và chặn tự cấp thêm vai trò (Bước 3), nhưng chưa kiểm tra việc tự gỡ Admin khi vẫn còn Admin khác.
  - **Cách sửa:** chốt nghiệp vụ trước, sau đó ẩn nút khi `laMinh` hoặc chặn tự gỡ ở `nguoiDungService.capNhatVaiTro`.

- [x] **A7. Cần chạy thử `output_config.effort` với model Haiku thật**
  - **Vị trí:** [claudeClient.py:60](../ai-service/llm/claudeClient.py#L60).
  - **Rủi ro:** nếu model hoặc SDK không nhận tham số này, mọi lần gọi RAG và Text-to-SQL sẽ lỗi 400 rồi rơi về `DU_PHONG`. Test đều mock nên không phát hiện được.
  - **Cách sửa:** chạy thử với khóa thật. Nếu lỗi thì chỉ gửi `effort` cho model hỗ trợ.

## B. Nhẹ: lỗi giao diện và UX

- [x] **B1.** [HopThoai.jsx:8,14](../frontend/src/components/HopThoai.jsx#L8) gọi `onDong()` trong khi [HopThoaiXacNhan.jsx:30](../frontend/src/components/HopThoaiXacNhan.jsx#L30) truyền `undefined` lúc đang xử lý. Bấm Esc hoặc bấm nền gây TypeError. **Sửa:** dùng `onDong?.()`.
- [x] **B2.** [TrangPhongBan.jsx:384](../frontend/src/pages/nhanSu/TrangPhongBan.jsx#L384): miễn nhiệm lỗi thì `setLoi` ở trang, nhưng hộp xác nhận vẫn mở và che mất lỗi. **Sửa:** đóng hộp, hoặc hiện lỗi ngay trong hộp.
- [x] **B3.** [TrangDanhSachNhanVien.jsx:227](../frontend/src/pages/nhanSu/TrangDanhSachNhanVien.jsx#L227): nút "Lập hợp đồng ngay" không chọn sẵn nhân viên vừa tạo. **Sửa:** truyền `state: { nhanVienId }` và để form hợp đồng nhận giá trị này.
- [x] **B4.** [TrangBangCong.jsx](../frontend/src/pages/chamCong/TrangBangCong.jsx): HR bấm "Xử lý thiếu check-out" được cả với dòng hôm nay đang trong ca, vì điều kiện chỉ là `!gioRa`. **Sửa:** thêm điều kiện `ngay < homNay`.
- [x] **B5.** [TrangTongQuan.jsx:249-256](../frontend/src/pages/TrangTongQuan.jsx#L249): lấy 20 đơn rồi mới lọc `duocDuyet` ở client, nên khung có thể ghi "Không có đơn" trong khi thẻ báo > 0. **Sửa:** thêm tham số lọc `chiDuocDuyet` ở backend.
- [x] **B6.** [TrangTongQuan.jsx:278](../frontend/src/pages/TrangTongQuan.jsx#L278): thẻ "Đề xuất đã gửi chờ xử lý" của quanLy chỉ đếm `CHO_DUYET`, bỏ sót `CHO_KY`.
- [x] **B7.** [TrangTaiLieuQuyChe.jsx:151-171](../frontend/src/pages/troLyAi/TrangTaiLieuQuyChe.jsx#L151): nút "Lập chỉ mục" và "Xóa" hiện cho HR không có hồ sơ, trong khi "Tải lên" và "Cập nhật" lại yêu cầu `nhanVienId`. Điều kiện không nhất quán.
- [x] **B8.** [TrangNhatKy.jsx:34](../frontend/src/pages/heThong/TrangNhatKy.jsx#L34): danh sách tài khoản để lọc chỉ lấy 200 bản ghi đầu.
- [x] **B9.** [TrangBaoCaoAi.jsx:103-138](../frontend/src/pages/troLyAi/TrangBaoCaoAi.jsx#L103): lịch sử kết quả báo cáo (có thể chứa số liệu lương) nằm trong `sessionStorage` và không bị xóa khi đăng xuất. **Sửa:** xóa các khóa `smartHrm_baoCaoAi_*` trong `dangXuat`.
- [x] **B10.** [useTroLyAi.js](../frontend/src/hooks/useTroLyAi.js): `xacNhanBanNhap` dùng timeout mặc định 10s; backend chậm thì client báo lỗi dù đơn đã được tạo. **Sửa:** tăng timeout lên khoảng 30s.
- [x] **B11.** [TrangBangLuong.jsx:258](../frontend/src/pages/luong/TrangBangLuong.jsx#L258): trường "Thưởng / phạt" thiếu `kieu: 'number'` (đã có kiểm tra NaN chặn lại).
- [x] **B12.** `TrangDangPhatTrien.jsx`: có thể là code chết, cần đối chiếu với `TRANG_DA_LAM` trong App.jsx.
- [x] **B13.** `layChuCaiDau` bị viết lặp ở `BoCucChinh.jsx` và `TheHoSo.jsx`.

## C. Nhẹ: logic dựa vào chuỗi văn bản

Hệ quả của việc không được sửa schema. Code đang chạy đúng, nhưng đổi câu chữ là hỏng. Cách xử lý chung: đưa chuỗi ra hằng số dùng chung, hoặc trả mã lỗi (`maLoi`) thay vì so khớp câu thông báo.

- [x] **C1.** [goiApi.js:15](../frontend/src/services/goiApi.js#L15) nhận diện 403 "đổi mật khẩu tạm" bằng cách so khớp câu thông báo. **Sửa:** backend trả `maLoi: 'CAN_DOI_MAT_KHAU'`.
- [x] **C2.** [HopThoaiPhieuKpi.jsx:113](../frontend/src/components/kpi/HopThoaiPhieuKpi.jsx#L113) bỏ qua lỗi 400 bằng cách so chuỗi "Không có thông tin nào thay đổi".
- [x] **C3.** [nhatKyRepository.js:46](../backend/src/repositories/nhatKyRepository.js#L46) xác định hạn 72h bằng tiền tố "Mật khẩu tạm khi tạo tài khoản", phụ thuộc câu chữ ở [nhanVienService.js:282](../backend/src/services/nhanVienService.js#L282).
- [ ] **C4.** `luongRepository.layThayDoiHopDongSauMoc` ghép nhật ký theo mẫu `maHopDong + ' ('` với độ lệch 1 giây. `daThamGiaLapBang` dùng `LIKE maBangLuong%`.
- [ ] **C5.** `chamCongRepository` xác định chốt công bằng `LEFT(chiTiet, 7)` trên `nhatkyhethong`.
- [ ] **C6.** `NHAN_HANH_DONG` ([utils/nhanHanhDong.js](../frontend/src/utils/nhanHanhDong.js)) phải khớp tay với các mã hành động ở backend.

## D. Nhẹ: hằng số nghiệp vụ lặp ở frontend

Khi backend đổi `thamSoNghiepVu.js`, các nhãn dưới đây hiện sai. **Cách sửa:** đọc tham số qua API (ví dụ mở rộng `/chamCong/homNay`, hoặc thêm `GET /thamSo`).

- [ ] **D1.** [ChiTietPhieuLuong.jsx:26](../frontend/src/components/luong/ChiTietPhieuLuong.jsx#L26) viết cứng tỷ lệ BH 8/1,5/1%, trần 46,8tr, giảm trừ 11tr.
- [ ] **D2.** `HopThoaiPhieuKpi.jsx` viết cứng ngưỡng xếp loại 9/8/6.5/5 (hiện vẫn khớp `thamSoNghiepVu.js:84-92`).
- [ ] **D3.** [TrangQuyPhep.jsx:273](../frontend/src/pages/nghiPhep/TrangQuyPhep.jsx#L273) viết cứng mã `KET_HON`/`VIEC_TANG`/`THAI_SAN` cho nhãn "theo sự kiện".
- [ ] **D4.** `ThanhThoiGianCong.jsx` viết cứng thang giờ 06–21h, ca 08–17h, nghỉ trưa 12–13h.
- [ ] **D5.** [thamSoNghiepVu.js](../backend/src/config/thamSoNghiepVu.js): ngày lễ âm lịch chỉ có đến 2027, phải bổ sung tay mỗi năm.

## E. Nhẹ: "hôm nay" lấy theo giờ trình duyệt

Các vị trí:
- `BangCongNgay` (`GhiChuNgayCong`, `en-CA`).
- `TrangLichNghi.jsx:66` (`sv-SE`).
- `TrangQuyetDinh.jsx:19` và `TrangDeXuat.jsx:341` (ngày ban hành mặc định).
- `namHienTai` ở nhiều trang.

Máy người dùng lệch múi giờ hoặc lệch đồng hồ thì kết quả sai. **Sửa:** lấy `ngay` từ `/chamCong/homNay` (giờ máy chủ), hoặc dùng `Intl` với `timeZone: 'Asia/Ho_Chi_Minh'`.

## F. Nhẹ: backend, kiến trúc và hiệu năng

- [ ] **F1.** SQL thô nằm trong service, vi phạm phân tầng:
  - `nhanVienService.doiTrangThai` (khoảng dòng 438-463).
  - `coCauToChucService` dòng 135 (`SELECT id FROM phongban … FOR UPDATE` khóa toàn bảng).
  - `kpiService.thoiGianHienTai`.
  - **Sửa:** chuyển sang repository.
- [ ] **F2.** `ngayHomNayCong` bị lặp ở `nhanVienService` và `hopDongService`. Việc đổi DECIMAL sang Number bị tách ra hai nơi (repository và `utils/tinhLuong.js`).
- [ ] **F3.** Dùng `YEAR(cot) = ?` trong WHERE (nghỉ phép), không tận dụng được index. **Sửa:** đổi thành khoảng `BETWEEN`.
- [ ] **F4.** `chamCongRepository.coBangLuongThang` dùng `FOR UPDATE` khi gọi qua pool (autocommit), nên vô tác dụng.
- [x] **F5.** `hopDongService.layLichSuLuong`: `nhanVienIdTruyen` chưa được validate.
- [ ] **F6.** `khenThuongKyLuatService`: ngày ban hành quyết định không có cận dưới (ngoài ràng buộc ngày vào làm).
- [ ] **F7.** Khi hủy quyết định, đề xuất quay về `CHO_DUYET` chứ không phải `CHO_KY` (`khenThuongKyLuatRepository`). Cần đối chiếu với `phan-quyen.md`; nếu đúng ý thiết kế thì ghi chú lại.
- [ ] **F8.** `nghiPhepRepository`: khi duyệt đơn chưa khóa `phongban` (đã có trong "Hạn chế đã biết").
- [x] **F9.** `app.js` không có header bảo mật (helmet).
- [x] **F10.** `xacThucJwt.docCookieToken`: nếu cookie đầu tiên trùng tên mà sai định dạng thì trả null luôn, không xét cookie sau.
- [ ] **F11.** `ketNoiCsdl.js` không đặt `timezone` mà dựa vào TZ của máy.
- [ ] **F12.** `nguoiDungService.layNhatKy` có nhánh kiểm tra HR thừa, vì route chỉ cho Admin và giamDoc.
- [x] **F13.** `ngayLeController` dùng `new Date().getFullYear()` thay vì `ngayHomNay()`.

## G. Nhẹ: AI service

- [ ] **G1.** `troLyAiService.gopThamSoChinhSua`: sửa bản nháp không đổi được loại nghỉ. Gọi API trực tiếp, sửa `ngayBatDau` khi `nuaNgay = true` mà không gửi `nuaNgay` thì nhận 400. UI hiện tại không gặp vì luôn gửi đủ.
- [ ] **G2.** `rag/hoiDap.py`: lịch sử gửi LLM chứa các `[n]` của lượt trước, có thể làm LLM nhầm số trích dẫn.
- [x] **G3.** `llm/openaiTuongThichClient.goiLlmVoiCongCu` không kiểm tra `finish_reason == length`.
- [ ] **G4.** `functionCalling/tuKhoa.py`: nhận ý định bằng regex tiếng Việt nên có thể nhận nhầm hoặc bỏ sót (đã có test).
- [ ] **G5.** Whitelist trong `textToSql/moTaSchema.py` phải giữ khớp tay với `database/taoTaiKhoanChiDoc.sql`. `lichsuhopdong` được GRANT toàn bảng, việc chặn chỉ nằm ở sqlglot.

## H. Hạ tầng và tài liệu

- [x] **H1.** Repo thiếu `README.md`.
- [x] **H2.** `seed.sql` đánh số mục nhảy từ 11 sang 13. Seed phụ thuộc bảng tạm `tamNgayLe`, nên chỉ chạy được qua `khoiTaoCsdl`.
- [x] **H3.** progress.md nói cần `-- --taiKhoanChiDoc`, nhưng `khoiTaoCsdl.js` tự tạo `aiReadonly` khi có `AI_CSDL_MAT_KHAU`, nên tài liệu đã cũ.
- [ ] **H4.** Hook `chanGhiNgoaiTest.js` chặn qa-tester chạy `khoiTaoCsdl`, nên phải dựng DB thủ công.
- [ ] **H5.** Schema có index `IX_ChamCong_NhanVien_Ngay` trùng với UNIQUE `UQ_NhanVien_NgayChamCong3`. Thừa nhưng vô hại; không sửa vì schema là nguồn chuẩn.

## Thứ tự sửa đề xuất
1. **Nhánh `feature/sua-loi-ra-soat-toan-bo`:**
   - A1, A2, A3, A4, B1 (kèm test).
   - Sau đó A5, A6.
   - Chạy thử A7 khi có khóa API.
2. **B và C1/C2** (frontend, ít rủi ro).
3. **Các mục D, E, F, G, H:** sửa dần, hoặc chuyển vào "Hạn chế đã biết".

## Kết quả xử lý (2026-12-15, nhánh `feature/sua-loi-sau-khi-ra-soat`)
- **A1:** `_ngocCanhDangDo` trả kèm `banNhapId`, nên nhắn "hủy" sẽ chuyển bản nháp sang `HUY`. Nếu phản hồi không kèm bản nháp mới mà khung chat còn thẻ chờ xác nhận, `useTroLyAi` tải lại tin nhắn. Test: `test_noiHuyKhiCoBanNhapChuyenBanNhapSangHuy`.
- **A2:** chỉ người ký được hủy quyết định. Người ký không còn hiệu lực (nghỉ việc, khóa tài khoản, mất vai trò giamDoc) thì giamDoc khác hủy thay. Truy vấn trả cờ `nguoiKyConHieuLuc` để UI ẩn nút.
- **A3:** thêm cờ `duocHuyDaDuyet` do backend tính. quanLy chỉ hủy được đơn do chính mình duyệt (403 nếu không); HR và giamDoc giữ nguyên quyền.
- **A4:** chuông dùng `luongService.duocDuyetBang`, cùng điều kiện với `chanNguoiLapDuyet`.
- **A5:** chọn phương án (b). Nếu đơn năm sau lỗi thì đóng form và báo rõ mã đơn năm đầu đã tạo.
- **A6:** ẩn nút "Phân quyền" với tài khoản của chính mình. Backend đã chặn sẵn việc tự cấp thêm vai trò và tự gỡ Admin.
- **A7:** nếu API trả 400 liên quan `effort`/`output_config` thì gọi lại một lần không kèm `effort`. Có test mock; vẫn nên chạy thử với khóa thật.
- **B1–B13:**
  - B1: `onDong?.()`.
  - B2: đóng hộp xác nhận khi lỗi.
  - B3: truyền `state.nhanVien` sang form hợp đồng.
  - B4: chỉ xử lý thiếu check-out với ngày trước hôm nay.
  - B5: thêm `chiDuocDuyet=1` cho `/donNghiPhep` và `/dieuChinhCong`.
  - B6: đếm cả `CHO_DUYET` và `CHO_KY`.
  - B7: khác biệt có chủ đích (tải lên cần `nguoiTaiLenId`); đã ghi chú trong code.
  - B8: tải đủ các trang tài khoản (API giới hạn 100 dòng/trang).
  - B9: xóa `smartHrm_baoCaoAi_*` khi đăng xuất hoặc hết phiên.
  - B10: timeout xác nhận bản nháp 30s.
  - B11: `kieu: 'number'` với `giaTriNhoNhat: null` (cho phép số âm).
  - B12: không phải code chết (App.jsx dùng làm fallback).
  - B13: chuyển `layChuCaiDau` sang `utils/dinhDang.js`.
- **C1, C2:** `LoiUngDung` nhận thêm `maLoi` tùy chọn (`utils/maLoi.js`). Phản hồi lỗi có thêm trường `maLoi`, ví dụ `CAN_DOI_MAT_KHAU`, `KHONG_CO_THAY_DOI`.
- **C3:** dùng chung hằng `TIEN_TO_MAT_KHAU_TAM_TAO_MOI` (`utils/matKhauTam.js`).
- **E:** thêm `ngayHomNay()`, `namHienTai()` và `thangHienTai()` theo `Asia/Ho_Chi_Minh` (`utils/dinhDang.js`). Đã thay ở `BangCongNgay`, `TrangLichNghi`, `TrangQuyetDinh`, `TrangDeXuat`, `TrangBangLuong`, `TrangPhieuLuong`, `TrangQuyPhep`, `TrangTongQuan` và `useBangLuongTheoThang`.
- **F5:** không cần sửa: controller đã validate bằng `laySoNguyenDuong`.
- **F9:** thêm middleware header bảo mật (nosniff, X-Frame-Options, Referrer-Policy, CORP, CSP; HSTS khi chạy production), tắt `x-powered-by`.
- **F10:** cookie trùng tên mà sai định dạng thì xét tiếp cookie sau.
- **F13:** dùng `ngayHomNay()`.
- **G3:** `goiLlmVoiCongCu` báo `LoiLlm` khi `finish_reason == length`.
- **H1:** thêm `README.md`.
- **H2:** đánh lại số mục seed 12, 13.
- **H3:** cập nhật lệnh dựng CSDL trong progress.md.
- **Test mới:**
  - Backend: `tests/raSoat20261215.test.js` (A2, A3, A4, B5, C1, F9, F10).
  - AI service: `test_aiTaoDon.py` (A1), `test_claudeClient.py` (A7), `test_openaiTuongThichClient.py` (G3).
- **Chưa sửa, chuyển vào "Hạn chế đã biết":**
  - C4, C5, C6: logic dựa vào chuỗi nhật ký, phụ thuộc giới hạn của schema.
  - D1–D5: hằng số nghiệp vụ lặp ở frontend. D5 cần bổ sung ngày lễ âm lịch từ 2028.
  - F1–F4, F6–F8, F11, F12: kiến trúc và hiệu năng, không gây lỗi chức năng.
  - G1, G2, G4, G5.
  - H4, H5.


# Ma trận phân quyền Smart HRM

Căn cứ để code middleware `phanQuyen`, kiểm tra phạm vi dữ liệu và viết test. Vai trò: `Admin`, `giamDoc`, `quanLy`, `HR`, `nhanVien`.

## Quy tắc chung
1. **Không tự duyệt:** không ai duyệt đơn, điều chỉnh công, KPI, đề xuất của chính mình. HR không sửa hồ sơ, hợp đồng, phiếu lương của chính mình.
2. **Người lập ≠ người duyệt:** ví dụ `bangtonghopluong.nguoiLapId <> nguoiDuyetId`.
3. **Đa vai trò:** quyền = hợp quyền các vai trò trong `nguoidungvaitro`. Ai có hồ sơ `nhanvien` đều có quyền `nhanVien` trên dữ liệu của chính mình.
4. **Phạm vi quanLy:** phòng ban có `truongBoPhanId` = mình và đệ quy các phòng ban con (`phongBanChaId`).
5. **Chuỗi duyệt theo tổ chức (một cấp):** trưởng bộ phận của người gửi → nếu người gửi là trưởng bộ phận thì trưởng phòng ban cha → cấp cao nhất là `giamDoc`. Đơn nghỉ dài hơn N ngày (cấu hình) chuyển thẳng `giamDoc`.
6. **Dữ liệu nhạy cảm** (lương, hợp đồng, `soTaiKhoanNganHang`, `tenNganHang`) của người khác: chỉ `HR` và `giamDoc` được xem. `quanLy` và `Admin` không xem.
7. **Ghi nhật ký** `nhatkyhethong` cho mọi thao tác thêm/sửa/xóa nhân sự, hợp đồng, lương, phân quyền, bổ nhiệm, quyết định khen thưởng/kỷ luật, reset mật khẩu.
8. **Admin cũng là nhân viên:** tài khoản Admin có hồ sơ `nhanvien` và vai trò `nhanVien`, nên có đủ quyền cá nhân (chấm công, điều chỉnh công, đơn nghỉ, tự chấm KPI, dashboard/phiếu lương/hợp đồng của mình). Đơn của Admin đi theo chuỗi duyệt tổ chức như mọi người.
9. **Phân cấp reset mật khẩu:** Admin là quyền cao nhất, reset được mọi tài khoản. HR chỉ đặt **mật khẩu tạm** cho tài khoản không có vai trò `Admin`, `giamDoc`, `HR`. Mật khẩu tạm hết hạn sau 24 giờ và người dùng bắt buộc đổi ở lần đăng nhập kế tiếp. Schema không có cột cờ, nên suy ra từ `nhatkyhethong`: nếu bản ghi `RESET_MAT_KHAU_TAM` mới hơn `DOI_MAT_KHAU` của cùng người dùng thì bắt buộc đổi.

Ký hiệu: ✓ toàn bộ · **PM** phòng mình (theo quy tắc 4) · **Mình** chỉ dữ liệu của chính mình · trống = không có quyền.

## 1. Tài khoản & Hệ thống
| Chức năng | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Đăng nhập, đăng xuất, đổi mật khẩu | ✓ | ✓ | ✓ | ✓ | ✓ |
| Bắt buộc đổi mật khẩu tạm khi đăng nhập | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tạo, khóa, mở khóa tài khoản | ✓ | | | Tạo kèm hồ sơ NV | |
| Reset mật khẩu người khác | ✓ (mọi tài khoản) | | | Mật khẩu tạm, chỉ tài khoản nhanVien/quanLy | |
| Gán / thu hồi vai trò, quản lý `vaitro` | ✓ | | | | |
| Xem nhật ký hệ thống | ✓ | ✓ | | | |

## 2. Cơ cấu tổ chức
| Chức năng | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Xem sơ đồ phòng ban | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thêm, sửa, ngừng phòng ban | | | | ✓ | |
| Bổ nhiệm trưởng bộ phận (cập nhật `truongBoPhanId`) | | ✓ | | Xem, hỗ trợ hồ sơ | |
| Quản lý chức danh, gán chức danh vào phòng ban | | | | ✓ | |

Quy trình bổ nhiệm: HR tiếp nhận tờ trình đề xuất, kiểm tra tiêu chuẩn và điều kiện của nhân sự, soạn quyết định bổ nhiệm, trình Ban Giám đốc ký và lưu hồ sơ (ngoài hệ thống). Trên hệ thống, chỉ giamDoc thực hiện bổ nhiệm, có ghi nhật ký.

## 3. Hồ sơ nhân sự & Trạng thái lao động
| Chức năng | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Danh sách nhân viên (tìm, lọc, phân trang) | | ✓ | PM | ✓ | |
| Xem hồ sơ cơ bản | Mình | ✓ | PM | ✓ | Mình |
| Xem thông tin ngân hàng | Mình | ✓ | | ✓ | Mình |
| Thêm nhân viên (sinh `maNhanVien`, tạo tài khoản – transaction) | | | | ✓ | |
| Sửa hồ sơ | SĐT, địa chỉ, ngân hàng của mình | | | ✓ (trừ mình) | SĐT, địa chỉ, ngân hàng của mình |
| Đổi trạng thái lao động (nghỉ việc bắt buộc lý do), điều chuyển (trưởng kiêm nhiệm phòng khác vẫn giữ kiêm nhiệm) | | | | ✓ (ghi nhật ký) | |
| Xuất Excel | | ✓ | PM | ✓ | |

## 4. Hợp đồng lao động
| Chức năng | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Xem hợp đồng & lịch sử | Mình | ✓ | | ✓ | Mình |
| Tạo, gia hạn (tối đa 1 lần), điều chỉnh, chấm dứt, sửa ngày chấm dứt chưa tới (ghi `lichsuhopdong` – transaction) | | | | ✓ (trừ mình) | |
| Cảnh báo hợp đồng sắp hết hạn | | ✓ | | ✓ | |
| Chuông: nhân viên thử việc đã có hợp đồng chính thức, chờ chuyển trạng thái | | | | ✓ (trừ mình) | |

## 5. Chấm công
| Chức năng | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Check-in / check-out, xem lịch công | Mình | Mình | Mình | Mình | Mình |
| Gửi yêu cầu điều chỉnh công | Mình | Mình | Mình | Mình | Mình |
| Duyệt / từ chối điều chỉnh công | | ✓ | PM | ✓ (trừ mình) | |
| Duyệt / từ chối làm thêm giờ OT (từ chối bắt buộc lý do; vượt trần Điều 107 chỉ cảnh báo) | | ✓ (trừ mình, trừ khi là giamDoc duy nhất đang hoạt động) | PM (trừ mình) | | |
| Xử lý ngày thiếu check-out (bắt buộc lý do) | | | | ✓ (trừ mình) | |
| Chuông: ngày OT chờ duyệt | | ✓ | PM | | |
| Bảng công tháng | | ✓ | PM | ✓ | |
| Chốt công tháng (khóa điều chỉnh), mở chốt khi chưa có bảng lương (bắt buộc lý do) | | | | ✓ | |

## 6. Nghỉ phép
| Chức năng | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Quản lý loại nghỉ phép, cấp quỹ phép năm | | | | ✓ | |
| Xem quỹ phép | Mình | ✓ | PM | ✓ | Mình |
| Tạo đơn (`CHO_DUYET`, kiểm tra quỹ phép), hủy khi chưa duyệt | Mình | Mình | Mình | Mình | Mình |
| Duyệt / từ chối (trừ quỹ phép – transaction, theo chuỗi duyệt) | | ✓ | PM | | |
| Hủy đơn đã duyệt (hoàn quỹ phép – transaction, tháng chưa chốt công; trừ đơn của mình) | | ✓ | PM, chỉ đơn do mình duyệt | ✓ | |
| Lịch nghỉ | | ✓ | PM | ✓ | |

Quy ước cài đặt (không đổi schema): người duyệt tính theo quy tắc 5 lúc đọc/duyệt (không lưu); trưởng bộ phận chỉ duyệt được khi có vai trò `quanLy`, đang làm việc và phòng đang hoạt động, nếu không thì đi lên phòng cha; đơn > 5 ngày làm việc (`THAM_SO_NGHI_PHEP.soNgayChuyenGiamDoc`) chuyển giamDoc. giamDoc duyệt mọi đơn trừ đơn của mình; khi không còn giamDoc nào khác đang hoạt động thì giamDoc được tự duyệt (ghi nhật ký). quanLy gọi duyệt đơn ngoài phạm vi nhận 404. Người gửi tự hủy đơn chờ duyệt → `trangThai = DA_HUY` (giữ lịch sử). Hủy đơn đã duyệt: HR/giamDoc mọi đơn trong phạm vi, quanLy chỉ đơn có `nguoiDuyetId` là mình (cờ `duocHuyDaDuyet` do backend tính). Tháng đã chốt công không tạo/duyệt đơn; chốt công bị chặn khi tháng còn đơn `CHO_DUYET`.

## 7. Lương
| Chức năng | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Lập bảng lương `BAN_NHAP` (yêu cầu đã chốt công), sinh phiếu | | | | ✓ | |
| Rà soát, sửa phiếu khi còn nháp (trừ phiếu của mình) | | | | ✓ | |
| Duyệt / trả lại, chốt bảng lương (`nguoiDuyetId` ≠ `nguoiLapId`) | | ✓ | | | |
| Xem phiếu lương | Mình | ✓ | Mình | ✓ | Mình |
| Báo cáo quỹ lương, xuất Excel | | ✓ | | ✓ | |

Tham số cấu hình (không viết cứng): tỷ lệ BHXH/BHYT/BHTN người lao động, mức giảm trừ gia cảnh, biểu thuế TNCN lũy tiến. Khoản khen thưởng (+) / kỷ luật (−) có `ngayBanHanh` trong tháng tự đưa vào phiếu lương.

## 8. Đánh giá KPI
| Chức năng | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Mở / đóng kỳ đánh giá | | | | ✓ | |
| Định nghĩa chỉ tiêu, trọng số | | | PM | ✓ | |
| Tạo phiếu đánh giá | | | PM | ✓ | |
| Tự chấm | Mình | Mình | Mình | Mình | Mình |
| Nghiệm thu, chấm điểm | | Chấm trưởng bộ phận | PM (trừ mình) | | |
| Xem kết quả | Mình | ✓ | PM | ✓ | Mình |
| Báo cáo xếp loại | | ✓ | PM | ✓ | |

## 9. Khen thưởng & Kỷ luật
Luồng (schema không đổi; `CHO_KY` là giá trị mới của `dexuatkhenthuongkyluat.trangThai`):
**quanLy / giamDoc đề xuất** (`CHO_DUYET`) → **HR xem xét**: từ chối (`TU_CHOI`) hoặc **trình ký** – chọn đích danh một giamDoc, có thể chỉnh tiêu đề/lý do/số tiền (`CHO_KY`, `nguoiXuLyId` = giamDoc được trình; nội dung gốc ghi ở nhật ký `TRINH_KY_KTKL`) → **giamDoc được trình**: **ký** (INSERT `quyetdinhkhenthuongkyluat` với `nguoiKyDuyetId` = chính mình, `ngayBanHanh` = ngày ký, đề xuất `DA_DUYET` + `quyetDinhId`, cộng/trừ vào bảng lương nháp – một transaction), **trả lại** (`CHO_DUYET`, `ghiChuXuLy` = "Trả lại: ...") hoặc **từ chối** (`TU_CHOI`).
Hủy quyết định: xóa bản ghi quyết định, đề xuất liên kết về `CHO_DUYET` (không về `CHO_KY`) để HR xem xét lại và trình ký lại; ngày ban hành không trước ngày vào làm của nhân viên. Bản ghi `quyetdinhkhenthuongkyluat` luôn là quyết định đã ký. HR lập trực tiếp = tạo đề xuất do HR đứng tên ở thẳng `CHO_KY`. giamDoc lập trực tiếp thì tự ký, ban hành ngay.

| Chức năng | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Tạo đề xuất cho nhân viên | | ✓ | PM (trừ mình) | ✓ (vào thẳng chờ ký, chọn giamDoc) | |
| Sửa / thu hồi đề xuất của mình khi `CHO_DUYET` | | ✓ | ✓ | ✓ | |
| Xem đề xuất | | ✓ | Do mình tạo | ✓ | |
| Từ chối đề xuất `CHO_DUYET` | | | | ✓ (trừ đề xuất về mình) | |
| Trình ký / đổi giamDoc ký (`CHO_DUYET`, `CHO_KY`) | | | | ✓ (trừ đề xuất về mình) | |
| Ký / trả lại / từ chối đề xuất `CHO_KY` | | Chỉ khi được trình, không phải người nhận | | | |
| Lập quyết định trực tiếp (tự ký) | | ✓ (trừ cho mình) | | | |
| Hủy quyết định (bảng lương tháng ban hành chưa gửi duyệt; trừ quyết định về mình) | | Người ký; giamDoc khác khi người ký không còn hiệu lực | | | |
| Xem quyết định | Mình | ✓ | PM | ✓ | Mình |

## 10. Dashboard
| Nội dung | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Thống kê hệ thống (tài khoản, đăng nhập, log) | ✓ | | | | |
| Toàn công ty: nhân sự, biến động, quỹ lương, KPI | | ✓ | | ✓ | |
| Phòng ban: quân số, đi muộn, đơn chờ duyệt, KPI | | | PM | | |
| Cá nhân: công, phép còn lại, lương gần nhất, KPI | ✓ | ✓ | ✓ | ✓ | ✓ |

Thẻ "việc cần xử lý" (đơn nghỉ phép, điều chỉnh công, OT chờ duyệt, KPI nghiệm thu, hợp đồng sắp hết hạn, đề xuất KTKL chờ xử lý/chờ ký) lấy số từ `GET /api/v1/viecCanChuY` (`theoLoai`), cùng nguồn với chuông nên luôn khớp; thẻ chỉ hiện với vai trò có nguồn đó. Thẻ quanLy "Đề xuất KTKL đã gửi" là thẻ thông tin, không tính vào chuông.

## 11. AI Agent
| Chức năng | Admin | giamDoc | quanLy | HR | nhanVien |
|---|---|---|---|---|---|
| Tải lên / quản lý tài liệu quy chế | | | | ✓ | |
| Hỏi đáp quy chế (RAG, trích dẫn điều khoản) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tạo đơn qua chat (Function Calling, `CHO_DUYET`) | Mình | Mình | Mình | Mình | Mình |
| Text-to-SQL (chỉ đọc, user `aiReadonly`) | Dữ liệu hệ thống | ✓ | PM; lương/hợp đồng chỉ của mình | ✓ | Mình |
| Lịch sử hội thoại | Mình | Mình | Mình | Mình | Mình |

Function Calling không bao giờ tạo đơn hộ người khác và không duyệt đơn. AI chỉ soạn bản nháp (SQLite ai-service, không ghi MySQL); đơn chỉ được tạo khi chủ bản nháp gọi `POST /api/v1/troLyAi/banNhap/:id/xacNhan` (cần hồ sơ nhân viên; bản nháp của người khác → 404; 10 lần/phút), Express tạo qua đúng service nghiệp vụ của form và ghi `nhatkyhethong` `AI_TAO_DON`. Chi tiết lọc Text-to-SQL cho quanLy: xem `.claude/rules/database.md`.

**Báo cáo AI (Text-to-SQL, 5.6; mở rộng 2026-12-07)** — `POST /api/v1/baoCaoAi/truyVan`, tab "Trợ lý AI → Báo cáo dữ liệu", **cả 5 vai trò**; Express tính phạm vi (`baoCaoAiService.tinhPhamVi`, lấy phạm vi rộng nhất khi kiêm nhiệm) và gửi kèm `nhanVienIdNguoiHoi` từ JWT; ai-service ép phạm vi bằng truy vấn con thay bảng (sqlglot), không dựa vào LLM tự lọc: `giamDoc`, `HR` → `TOAN_CONG_TY`; `quanLy` → `PHONG_BAN` (nhân viên phòng mình làm trưởng + phòng con; `phieuluongnhanvien`/`hopdonglaodong` chỉ của chính mình, phiếu lương chỉ bảng `DA_DUYET`, `bangtonghopluong` ẩn tổng quỹ/người lập/duyệt; không `lichsuhopdong`); quanLy chưa phụ trách phòng nào nhưng có hồ sơ → `CA_NHAN`; `Admin` → `HE_THONG` (chỉ `nguoidung` không có `matKhauMaHoa`, `vaitro`, `nguoidungvaitro`, `nhatkyhethong` không có `chiTiet`; không dữ liệu nhân sự); `nhanVien` → `CA_NHAN` (mọi bảng ép `nhanVienId = chính mình`, `nhanvien` chỉ 1 dòng của mình, cột người khác như `nguoiDuyetId` che NULL, phiếu lương chỉ bảng `DA_DUYET`; không `dexuatkhenthuongkyluat`, `lichsuhopdong`; không có hồ sơ → từ chối). Câu hỏi "tôi/của tôi" lọc theo người hỏi ở mọi vai trò có hồ sơ. SQL chạy bằng tài khoản chỉ đọc `aiReadonly` (quyền theo cột trong `database/taoTaiKhoanChiDoc.sql`, không có cột mật khẩu, ngân hàng, chi tiết nhật ký). Thứ tự khi kiêm nhiệm: giamDoc/HR > quanLy có phòng > Admin > CA_NHAN (vd Admin kiêm quanLy có phòng → `PHONG_BAN`, không dùng báo cáo hệ thống; quanLy không phòng kiêm Admin hoặc `Admin + nhanVien` luôn vào `HE_THONG` theo nguyên tắc tách biệt nhiệm vụ SoD). Mọi phạm vi khác `TOAN_CONG_TY` bị từ chối cột `tongChiPhiLuong`; `HE_THONG` bị từ chối cột `chiTiet`. `GET /api/v1/baoCaoAi/phamVi` trả `cheDoPhamVi` (không trả `phongBanIds`) để giao diện chọn câu gợi ý theo phạm vi thật. 10 lượt/phút/người; mọi lượt (kể cả bị từ chối/lỗi) ghi `nhatkyhethong` `AI_TEXT_TO_SQL`. Tab chat: câu hỏi số liệu không có trích dẫn hiện "Xem số liệu ngay" (gọi cùng API, không lưu vào lịch sử chat) và link sang tab Báo cáo.

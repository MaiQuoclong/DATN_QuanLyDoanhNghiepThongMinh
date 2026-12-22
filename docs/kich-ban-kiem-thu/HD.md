# HD: Hợp đồng lao động

Route: `/hopDong`. Ánh xạ ma trận 666 cũ: M4 (KB-196..260) (chuyển dần sang mã mới, ghi mã KB cũ ở cột Căn cứ).
Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

## A. Ma trận quyền
Nguồn máy đọc: `backend/tests/maTran/maTranQuyen.js` (các dòng `HD-A-xx`), test: `backend/tests/maTranQuyen.test.js`. Không chép bảng vào đây để tránh hai nguồn lệch nhau.

Viết tắt ở cột Căn cứ: `SV` = hopDongService, `RP` = hopDongRepository, `RT` = hopDongRoutes, `CT` = hopDongController, `KTDL` = kiemTraDuLieu. "Lx" = lỗi đã sửa ở lượt 2026-12-22. "Quyết định 9" ở [thiết kế](../thiet-ke/kiem-thu-kich-ban-5-vai-tro.md).

## B. Phạm vi dữ liệu / IDOR
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|
| HD-B-01 | hr, giamdoc |  | GET /hopDong | 200 toàn công ty; không có `matKhauMaHoa`, cột ngân hàng | `RT`; `RP` | `kichBan/HD.test.js › [HD-B-01]` | DAT |
| HD-B-02 | quanly, admin, nhanvien |  | GET /hopDong, /sapHetHan | 403 `SAI_VAI_TRO` | `RT` | `kichBan/HD.test.js › [HD-B-02]` | DAT |
| HD-B-03 | quanly | NV phòng mình và phòng con | GET /hopDong/:id của họ | 404, cùng thông báo với id không tồn tại | phan-quyen quy tắc 6 | `kichBan/HD.test.js › [HD-B-03]` | DAT |
| HD-B-04 | nhanvien, admin |  | GET /hopDong/:id của mình; của người khác | 200 kèm `lichSu`; 404 | `SV.layChiTiet` | `kichBan/HD.test.js › [HD-B-04]` | DAT |
| HD-B-05 | cả 5 vai trò |  | GET /hopDong/cuaToi | 200, chỉ HĐ của mình, mới nhất trước | `SV.layCuaToi` | `kichBan/HD.test.js › [HD-B-05]` | DAT |
| HD-B-06 | nhanvien, quanly, admin |  | GET /hopDong/lichSuLuong?nhanVienId=2 | không trả dữ liệu người khác, chỉ của mình | `SV.layLichSuLuong` | `kichBan/HD.test.js › [HD-B-06]` | DAT |
| HD-B-07 | hr, giamdoc |  | GET /hopDong/lichSuLuong?nhanVienId=5; không tham số | lịch sử của NV 5; của chính mình | `SV.layLichSuLuong` | `kichBan/HD.test.js › [HD-B-07]` | DAT |
| HD-B-08 | giamdoc, quanly, admin, nhanvien |  | POST lập, giaHan, dieuChinh, chamDut | 403 `SAI_VAI_TRO`, DB không đổi | `RT` | `kichBan/HD.test.js › [HD-B-08]` | DAT |
| HD-B-09 | hr, hr2 |  | 4 thao tác ghi trên HĐ của chính mình | 403 không có `maLoi`; DB, lịch sử, nhật ký không đổi | phan-quyen quy tắc 1 | `kichBan/HD.test.js › [HD-B-09]` | DAT |
| HD-B-10 | tài khoản tạm HR, `nhanVienId = null` |  | GET /hopDong; /cuaToi; 4 thao tác ghi | 200; 404; 403 "chưa có hồ sơ" | `SV.kiemTraNguoiThucHien` | `kichBan/HD.test.js › [HD-B-10]` | DAT |
| HD-B-11 | tài khoản tạm kiêm quanLy + HR |  | GET HĐ phòng khác; điều chỉnh HĐ của mình | 200; 403 | `SV.xemToanCongTy` | `kichBan/HD.test.js › [HD-B-11]` | DAT |
| HD-B-12 | hr → admin, giamdoc |  | hr điều chỉnh lương; admin và giamdoc đọc nhật ký | admin không thấy `chiTiet`; giamdoc thấy, không có số tiền | `nguoiDungService` | `kichBan/HD.test.js › [HD-B-12]` | DAT |
| HD-B-13 | hr |  | lập HĐ kèm `maHopDong`, `trangThai`, `id`; điều chỉnh kèm `loaiHopDong`, `ngayBatDau`, `nhanVienId` | trường lạ bị bỏ qua, mã do hệ thống sinh | `SV.taoHopDong` | `kichBan/HD.test.js › [HD-B-13]` | DAT |

## C. Trạng thái & ca biên
| Mã | Tác nhân (tài khoản seed) | Tiền điều kiện | Thao tác | Kỳ vọng (HTTP + DB/nhật ký) | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|---|---|
| HD-C-01 | hr |  | lập đủ 3 loại HĐ | 201; mã `HDyyyy-xxxx` theo năm bắt đầu; lịch sử TAO_MOI; nhật ký có IP | `SV.taoHopDong` | `kichBan/HD.test.js › [HD-C-01]` | DAT |
| HD-C-02 | hr |  | thử việc 180/181 ngày; XĐTH đúng 36 tháng / thêm 1 ngày; bắt đầu hôm nay+180/+181 | 201/400 từng cặp | `SV.kiemTraThoiHan` | `kichBan/HD.test.js › [HD-C-02]` | DAT |
| HD-C-03 | hr |  | XĐTH 29/02/2024 → 28/02/2027; → 01/03/2027 | 201; 400 | BLDS 2015 Điều 148 (trước đây 28/02 bị 400) | `kichBan/HD.test.js › [HD-C-03]` | DAT |
| HD-C-04 | hr |  | thiếu ngày kết thúc; KXĐ có ngày kết thúc; kết thúc ≤ bắt đầu; ngày không có thật | 400, không ghi DB | `KTDL` | `kichBan/HD.test.js › [HD-C-04]` | DAT |
| HD-C-05 | hr |  | lương 0, âm, 3 số thập phân, boolean, mảng, 14 chữ số, khoảng trắng; phụ cấp null | 400; phụ cấp null → 0 | `KTDL` | `kichBan/HD.test.js › [HD-C-05]` | DAT |
| HD-C-06 | hr | HĐ hiệu lực | điều chỉnh `luongCoBan` hoặc `mucPhuCap` = " " | coi như không gửi, không về 0 | L4 (trước đây lưu 0) | `kichBan/HD.test.js › [HD-C-06]` | DAT |
| HD-C-07 | hr |  | 4 thao tác ghi không body; body là mảng; id = abc, 0, 2147483648, 99999 | 400; 400; 400, 400, 400, 404 | `KTDL`; `CT` | `kichBan/HD.test.js › [HD-C-07]` | DAT |
| HD-C-08 | hr |  | lý do NFD; 500/501 ký tự; toàn khoảng trắng; kiểu số | lưu NFC; 200/400; 400; 400 | `KTDL` | `kichBan/HD.test.js › [HD-C-08]` | DAT |
| HD-C-09 | hr |  | file `javascript:`, `data:`, `//host`, `/a/../b`, quá 255 ký tự; `https://…`, `/files/a.pdf` | 400; chấp nhận | `RT.MAU_DUONG_DAN_FILE` | `kichBan/HD.test.js › [HD-C-09]` | DAT |
| HD-C-10 | hr |  | bắt đầu trước ngày vào làm; NV không tồn tại; NV đã nghỉ việc | 400; 404; 409 | `SV.taoHopDong` | `kichBan/HD.test.js › [HD-C-10]` | DAT |
| HD-C-11 | hr | có HĐ đến ngày D | lập HĐ bắt đầu D; D+1 | 409 nêu mã HĐ trùng; 201 | `SV.chanChongLan` | `kichBan/HD.test.js › [HD-C-11]` | DAT |
| HD-C-12 | hr | HĐ chấm dứt với ngày +60 | lập HĐ mới từ +60; từ +61 | 409; 201 | `RP.timHopDongChongLan` | `kichBan/HD.test.js › [HD-C-12]` | DAT |
| HD-C-13 | hr | HĐ A 10tr hủy trước ngày bắt đầu; HĐ B 20tr cùng ngày | lập bảng lương tháng đó | phiếu theo 20tr, HĐ hủy không tính công, OT; HĐ hủy là HĐ duy nhất thì không có phiếu | L1 (trước đây chia bình quân 2 HĐ) | `kichBan/HD.test.js › [HD-C-13]` | DAT |
| HD-C-14 | hr | HĐ chấm dứt với ngày +60 | cho nghỉ việc hôm nay, tái tuyển, lập HĐ từ ngày mai | HĐ cũ rút về hôm nay, có lịch sử; HĐ mới 201 | L2 (trước đây 409 chồng lấn) | `kichBan/HD.test.js › [HD-C-14]` | DAT |
| HD-C-15 | hr | NV chỉ có 1 HĐ | chấm dứt với ngày +60; GET /sapHetHan | cảnh báo ghi "Từ ngày …"; NV chưa bị đếm là không có HĐ | L3 | `kichBan/HD.test.js › [HD-C-15]` | DAT |
| HD-C-16 | hr | NV đang làm, chỉ có HĐ bắt đầu sau 60 ngày; NV chưa vào làm | GET /sapHetHan | được đếm; không được đếm | L3 | `kichBan/HD.test.js › [HD-C-16]` | DAT |
| HD-C-17 | hr | HĐ A hết hạn, HĐ B nối tiếp bị chấm dứt / bị hủy trước khi bắt đầu | GET /sapHetHan | A không hiện lại / A vẫn được cảnh báo | L3 | `kichBan/HD.test.js › [HD-C-17]` | DAT |
| HD-C-18 | hr | NV CHINH_THUC; TAM_NGHI từ chính thức; TAM_NGHI từ thử việc | lập HĐ thử việc | 409; 409; 201 | `SV.taoHopDong` | `kichBan/HD.test.js › [HD-C-18]` | DAT |
| HD-C-19 | hr | NV THU_VIEC | lập HĐ chính thức từ hôm nay kèm `chuyenChinhThuc: true` | 201; NV CHINH_THUC, nhật ký đổi trạng thái | `SV.taoHopDong` | `kichBan/HD.test.js › [HD-C-19]` | DAT |
| HD-C-20 | hr | NV THU_VIEC | như C-19: HĐ bắt đầu ngày mai; HĐ đã hết hạn | 400 cả hai, NV giữ THU_VIEC, không tạo HĐ | L9 | `kichBan/HD.test.js › [HD-C-20]` | DAT |
| HD-C-21 | hr | NV THU_VIEC | `chuyenChinhThuc: "true"` / 1 | 400 | L10 | `kichBan/HD.test.js › [HD-C-21]` | DAT |
| HD-C-22 | hr | NV TAM_NGHI | lập HĐ chính thức kèm `chuyenChinhThuc: true` | 201, giữ TAM_NGHI | `SV.taoHopDong` | `kichBan/HD.test.js › [HD-C-22]` | DAT |
| HD-C-23 | hr | XĐTH hiệu lực | gia hạn hợp lệ; ngày ≤ ngày cũ; vượt 36 tháng | 200 + lịch sử GIA_HAN; 400; 400 | `SV.giaHanHopDong` | `kichBan/HD.test.js › [HD-C-23]` | DAT |
| HD-C-24 | hr | thử việc, KXĐ, hết hạn, đã chấm dứt, có HĐ kế tiếp chồng lấn | gia hạn | 409, DB không đổi | `SV.giaHanHopDong` | `kichBan/HD.test.js › [HD-C-24]` | DAT |
| HD-C-25 | hr |  | điều chỉnh lương, phụ cấp | 200; lịch sử ghi giá trị cũ/mới | `SV.dieuChinhHopDong` | `kichBan/HD.test.js › [HD-C-25]` | DAT |
| HD-C-26 | hr |  | điều chỉnh y nguyên; chỉ gửi lý do; HĐ hết hạn hoặc đã chấm dứt | 400 `KHONG_CO_THAY_DOI`; 400; 409 | `SV.dieuChinhHopDong` | `kichBan/HD.test.js › [HD-C-26]` | DAT |
| HD-C-27 | hr | HĐ có file gốc | điều chỉnh thay bằng file phụ lục | nhật ký ghi đường dẫn cũ → mới | L7 | `kichBan/HD.test.js › [HD-C-27]` | DAT |
| HD-C-28 | hr, hr2 | hr2 mở form lúc lương 15tr; hr tăng 17tr | hr2 chỉ sửa phụ cấp rồi Lưu | lương vẫn 17tr | L5 | `kichBan/HD.test.js › [HD-C-28]` (phần API; form web chờ Playwright) | DAT |
| HD-C-29 | hr | XĐTH hiệu lực | chấm dứt: trước bắt đầu; đúng bắt đầu; hôm nay; đúng ngày kết thúc; sau kết thúc | 400; 200; 200; 200; 400 | `SV.chamDutHopDong` | `kichBan/HD.test.js › [HD-C-29]` | DAT |
| HD-C-30 | hr | KXĐ | chấm dứt hôm nay+180/+181 | 200/400 | `SV.chamDutHopDong` | `kichBan/HD.test.js › [HD-C-30]` | DAT |
| HD-C-31 | hr | HĐ hết hạn; đã chấm dứt và đã tới ngày | chấm dứt | 409 | `SV.chamDutHopDong` | `kichBan/HD.test.js › [HD-C-31]` | DAT |
| HD-C-32 | hr | HĐ kết thúc hôm qua / hôm nay | GET chi tiết; lọc HET_HAN, HIEU_LUC | HET_HAN (DB vẫn HIEU_LUC); HIEU_LUC | `RP.TRANG_THAI_THUC_TE` | `kichBan/HD.test.js › [HD-C-32]` | DAT |
| HD-C-33 | hr + hr2 |  | song song: lập 2 HĐ chồng lấn cho một NV; gia hạn và lập HĐ kế tiếp chồng lấn | đúng một thành công, bên kia 409 | `SV.khoaVaLayHopDong` | `kichBan/HD.test.js › [HD-C-33]` | DAT |
| HD-C-34 | hr + hr2 | năm chưa có mã HĐ nào | lập song song cho hai NV | mã khác nhau, không 500 | `SV.taoVoiThuLaiKhiTrungMa` | `kichBan/HD.test.js › [HD-C-34]` | DAT |
| HD-C-35 | hr + hr2 |  | chấm dứt song song với điều chỉnh; hai lần chấm dứt | kết quả tuần tự, lịch sử nối đúng; một 200, một 409 | `SV.khoaVaLayHopDong` | `kichBan/HD.test.js › [HD-C-35]` | DAT |
| HD-C-36 | hr |  | 15 thao tác HĐ song song trên các NV khác nhau | đều có phản hồi, backend không treo | `ketNoiCsdl.js` | `kichBan/HD.test.js › [HD-C-36]` | DAT |
| HD-C-37 | hr | lỗi giả lập khi ghi lịch sử | lập, gia hạn, điều chỉnh, chấm dứt | 500; HĐ, trạng thái NV, nhật ký không đổi | `ketNoiCsdl.js` | `kichBan/HD.test.js › [HD-C-37]` | DAT |
| HD-C-38 | hr | tháng có bảng lương nháp / chờ duyệt / đã duyệt | chấm dứt giữa tháng; chỉ đổi file | `canhBao` đúng trạng thái bảng; bảng gửi duyệt 409; đổi file không cảnh báo | `SV.khoangAnhHuong` | `kichBan/HD.test.js › [HD-C-38]` | DAT |
| HD-C-39 | hr | có bảng lương nháp tháng trước | web: "Ký tiếp" từ HĐ hết hạn, bắt đầu trong tháng đó | hiện `canhBao`, mở HĐ mới; chi tiết NV cập nhật trạng thái | L6 | Chờ Playwright (đã sửa code) | CHUA_TEST |
| HD-C-40 | hr | NV đã nghỉ việc; NV có HĐ mới hơn | web: mở HĐ cũ | không có nút "Ký tiếp" | L11 | `kichBan/HD.test.js › [HD-C-40]` (cờ `laHopDongMoiNhat`; giao diện chờ Playwright) | DAT |
| HD-C-41 | hr |  | GET /hopDong: trang=0, trangThai=PENDING, tuKhoa lặp, tuKhoa=`%`, kichThuoc=1000; sapHetHan?soNgay=0, 1000 | 400; 400; 400; ký tự thường; tối đa 100; 400; tối đa 365 | `thamSoTruyVan.js` | `kichBan/HD.test.js › [HD-C-41]` | DAT |
| HD-C-42 | hr | HĐ còn 30/31 ngày; NV nghỉ việc | GET /sapHetHan và chuông | chỉ HĐ 30 ngày; chuông của hr không đếm HĐ của chính mình | `viecCanChuYService` | `kichBan/HD.test.js › [HD-C-42]` | DAT |
| HD-C-43 | hr | NV THU_VIEC | lập HĐ chính thức bắt đầu sau 5 ngày; từ hôm nay mà không chuyển trạng thái | `canhBao` nhắc chuyển; chuông `CHO_CHUYEN_CHINH_THUC` tăng 1, chuyển xong thì hết | Quyết định 9 | `kichBan/HD.test.js › [HD-C-43]` | DAT |
| HD-C-44 | hr | NV đã có 1 HĐ XĐTH | ký XĐTH lần 2; lần 3; KXĐ | 201; 409 nêu Điều 20; 201 | Quyết định 9 | `kichBan/HD.test.js › [HD-C-44]` | DAT |
| HD-C-45 | hr | XĐTH hiệu lực | gia hạn; gia hạn lần nữa; ký XĐTH tiếp | 200; 409; 409 (gia hạn tính là một lần ký) | Quyết định 9 | `kichBan/HD.test.js › [HD-C-45]` | DAT |
| HD-C-46 | hr | HĐ XĐTH thứ 2 | gia hạn | 409, DB không đổi | Quyết định 9 | `kichBan/HD.test.js › [HD-C-46]` | DAT |
| HD-C-47 | hr | HĐ XĐTH hủy trước ngày bắt đầu; tái tuyển | ký XĐTH | HĐ hủy không tính; tái tuyển đếm lại từ đầu | Quyết định 9 | `kichBan/HD.test.js › [HD-C-47]` | DAT |
| HD-C-48 | hr | NV đã thử việc | lập HĐ thử việc nữa | 201 kèm `canhBao` nêu HĐ thử việc trước (Điều 25) | Quyết định 9 | `kichBan/HD.test.js › [HD-C-48]` | DAT |
| HD-C-49 | hr | HĐ thử việc 8,5tr / 8.499.999đ | ký HĐ chính thức 10tr | không cảnh báo / `canhBao` Điều 26 | Quyết định 9 | `kichBan/HD.test.js › [HD-C-49]` | DAT |
| HD-C-50 | hr |  | lập, điều chỉnh lương dưới tối thiểu Vùng II; HĐ bắt đầu năm sau; thử việc 85% | thành công kèm `canhBao` theo mức tại ngày áp dụng | Quyết định 9; `THAM_SO_HOP_DONG` | `kichBan/HD.test.js › [HD-C-50]` | DAT |
| HD-C-51 | hr | KXĐ, XĐTH 24 tháng, XĐTH 6 tháng, thử việc | chấm dứt đủ / thiếu 1 ngày so với 45 ngày, 30 ngày, 3 ngày làm việc | thiếu thì `canhBao`; thử việc và đúng ngày hết hạn không nhắc | Quyết định 9; Điều 35, 36 | `kichBan/HD.test.js › [HD-C-51]` | DAT |
| HD-C-52 | hr | HĐ chấm dứt ngày +40 (kết thúc ban đầu +100) | chấm dứt lại: y nguyên; +101; +60; chồng HĐ kế tiếp; về hôm nay rồi +10 | 400 `KHONG_CO_THAY_DOI`; 400; 200 + lịch sử; 409; 200 rồi 409 | Quyết định 9 | `kichBan/HD.test.js › [HD-C-52]` | DAT |
| HD-C-53 | hr | HĐ chấm dứt +35, có bảng lương nháp tháng thứ 3 | sửa ngày chấm dứt thành +150 | `canhBao` nêu bảng lương tháng được kéo thêm | `SV.khoangAnhHuong` | `kichBan/HD.test.js › [HD-C-53]` | DAT |
| HD-C-54 | hr + hr2 | NV đã có 1 HĐ XĐTH | ký song song hai HĐ XĐTH không chồng ngày | một 201, một 409 | `SV.chanVuotLanKyXacDinh` | `kichBan/HD.test.js › [HD-C-54]` | DAT |
| HD-C-55 | hr | HĐ đã hủy trước ngày bắt đầu; HĐ tự hủy khi nghỉ việc rồi tái tuyển | sửa ngày chấm dứt | 409, phải lập HĐ mới (tránh lách giới hạn số lần ký) | reviewer lượt 2 | `kichBan/HD.test.js › [HD-C-55]` | DAT |
| HD-C-56 | hr | nghỉ việc và tái tuyển cùng ngày | ký XĐTH từ hôm nay, lần 2, lần 3 | 201; 201; 409 | reviewer lượt 2 | `kichBan/HD.test.js › [HD-C-56]` | DAT |
| HD-C-57 | hr | HĐ bắt đầu hôm nay, đã hẹn chấm dứt +60 từ trước | nghỉ việc hôm nay, tái tuyển, lập HĐ hôm nay | `canhBao` nêu ngày chấm dứt bị đổi; 409 vì HĐ cũ đã có hiệu lực | reviewer lượt 2 | `kichBan/HD.test.js › [HD-C-57]` | DAT |
| HD-C-58 | hr | NV THU_VIEC, HĐ chính thức đang chạy đã hẹn ngày chấm dứt | chuyển CHINH_THUC | 200, không báo thiếu HĐ | reviewer lượt 2 | `kichBan/HD.test.js › [HD-C-58]` | DAT |

## D. Hành trình người dùng
| Mã | Vai trò | Luồng | Test | Trạng thái |
|---|---|---|---|---|
| HD-D-01 | hr → nhanvien | HĐ thử việc → hết hạn → ký chính thức → điều chỉnh lương → chấm dứt; nhân viên xem được từng bước | `hanhTrinh/nhanVien.test.js › [HD-D-01]` | DAT |
| HD-D-02 | giamdoc, quanly, admin, nhanvien | đi theo menu Hợp đồng: giamdoc xem toàn công ty nhưng không có nút thao tác; ba vai trò còn lại chỉ thấy hợp đồng của mình | `hanhTrinh/giamDoc.test.js › [HD-D-02]` (phần nút UI chờ Playwright) | DAT |

## E. Đối chiếu nghiệp vụ thực tế
Điều khoản thuộc Bộ luật Lao động 2019. Mức lương tối thiểu đã tra trên mạng ngày 2026-12-22; các điều khoản khác cần đối chiếu văn bản gốc trước khi đưa vào báo cáo đồ án.

| Mã | Quy tắc thực tế (điều khoản) | Giá trị trong code | Kết luận (KHOP/LECH/GIAN_LUOC) | Test | Trạng thái |
|---|---|---|---|---|---|
| HD-E-01 | Hai loại HĐ; xác định thời hạn không quá 36 tháng (Điều 20 khoản 1) | `SV.kiemTraThoiHan` | KHOP | | KET_LUAN |
| HD-E-02 | XĐTH chỉ được ký thêm 1 lần, sau đó phải là KXĐ (Điều 20 khoản 2) | `THAM_SO_HOP_DONG.soLanKyXacDinhToiDa = 2`, chặn 409; không có ngoại lệ cho người cao tuổi, lao động nước ngoài... vì schema không lưu | GIAN_LUOC | | KET_LUAN |
| HD-E-03 | Hết hạn mà vẫn làm việc: ký mới trong 30 ngày, quá hạn thì thành KXĐ (Điều 20 khoản 2) | chỉ cảnh báo quá hạn, không tự chuyển loại HĐ | GIAN_LUOC | | KET_LUAN |
| HD-E-04 | Phụ lục không được sửa đổi thời hạn HĐ (Điều 22 khoản 2) | vẫn cho gia hạn, tối đa 1 lần và tính là một lần ký thêm (người dùng quyết định) | LECH | | KET_LUAN |
| HD-E-05 | Sửa đổi HĐ báo trước ít nhất 3 ngày làm việc (Điều 33); phụ lục ghi thời điểm hiệu lực (Điều 22) | không có ngày hiệu lực, điều chỉnh áp cả kỳ HĐ | GIAN_LUOC | | KET_LUAN |
| HD-E-06 | Thử việc 180/60/30/6 ngày theo công việc (Điều 25) | áp chung 180 ngày; xem NS-E-04 | GIAN_LUOC | | KET_LUAN |
| HD-E-07 | Chỉ thử việc một lần với một công việc (Điều 25) | chặn NV đã chính thức; NV thử việc ký tiếp thì cảnh báo | GIAN_LUOC (cảnh báo, không chặn) | | KET_LUAN |
| HD-E-08 | Lương thử việc ít nhất 85% (Điều 26) | cảnh báo khi ký HĐ chính thức ngay sau thử việc | GIAN_LUOC (cảnh báo, không chặn) | | KET_LUAN |
| HD-E-09 | Thử việc đạt thì giao kết HĐLĐ; hủy thử việc không cần báo trước (Điều 27) | ký chính thức kèm chuyển trạng thái, chuông nhắc khi quên; thử việc không nhắc báo trước | KHOP | | KET_LUAN |
| HD-E-10 | Lương không thấp hơn lương tối thiểu vùng (Điều 90, 91; NĐ 293/2025, NĐ 399/2026) | `THAM_SO_HOP_DONG.luongToiThieuThang`: Vùng II 4.730.000đ (2026), 5.080.000đ (từ 01/01/2027); cảnh báo | GIAN_LUOC (cảnh báo, không chặn; vùng của công ty `CẦN XÁC MINH`) | | KET_LUAN |
| HD-E-11 | Đơn phương chấm dứt báo trước 45 ngày (KXĐ), 30 ngày (12-36 tháng), 3 ngày làm việc (dưới 12 tháng) (Điều 35, 36) | cảnh báo khi chưa đủ hạn, tính từ hôm nay | GIAN_LUOC (cảnh báo, không chặn) | | KET_LUAN |
| HD-E-12 | Căn cứ chấm dứt (Điều 34); cấm đơn phương khi thai sản, ốm đau, nghỉ phép... (Điều 37) | chỉ có lý do tự do, không phân loại | GIAN_LUOC | | KET_LUAN |
| HD-E-13 | HĐ bằng văn bản hoặc điện tử (Điều 14), đủ nội dung chủ yếu (Điều 21) | chỉ lưu lương, phụ cấp, thời hạn, link file | GIAN_LUOC | | KET_LUAN |

## Kịch bản mới phát hiện
| Mã | Mô tả | Người phát hiện | Ngày |
|---|---|---|---|

# TH: Tình huống thực tế liên module (loại H)

Quy ước: xem [README.md](README.md). Trạng thái: `CHUA_TEST`, `DAT`, `LOI`, `BO`.

Đây là những tình huống đời thật mà luồng "lý tưởng" ở loại D chưa chạm tới. Các dòng H-03, H-04, H-07, H-09 đã được người dùng chốt kỳ vọng ngày 2026-12-23. Code lệch kỳ vọng thì ghi `LOI`, không sửa kỳ vọng cho khớp code.
Test: `backend/tests/kichBan/TH.test.js`, tự tạo nhân viên/phòng ban tạm.

## H. Thay đổi tổ chức giữa chừng
| Mã | Tình huống | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|
| TH-H-01 | Nhân viên gửi đơn nghỉ (`CHO_DUYET`), sau đó trưởng phòng bị điều chuyển sang phòng khác | trưởng phòng cũ không duyệt được nữa; trưởng phòng mới thấy và duyệt được | `nghiPhepService` (kiểm lại chuỗi duyệt trong transaction, dòng ~612) | | CHUA_TEST |
| TH-H-02 | Nhân viên chuyển phòng khi đơn của họ đang `CHO_DUYET` | đơn chuyển sang trưởng phòng mới duyệt | như trên | | CHUA_TEST |
| TH-H-03 | Nhân viên chuyển phòng giữa kỳ KPI | trưởng phòng **mới** đánh giá, chỉ tiêu theo **chức danh mới**; phiếu nháp chưa gửi ở phòng cũ giữ lại nhưng chuyển quyền đánh giá sang trưởng phòng mới; trưởng phòng cũ nhận 403/404 (đã chốt 2026-12-23) | `kpiService` | | CHUA_TEST |
| TH-H-04 | Phòng ban không có trưởng bộ phận | đơn chuyển lên trưởng bộ phận của phòng cha gần nhất có trưởng; đến gốc cây vẫn không có thì chuyển cho **giamDoc**; HR thấy cảnh báo "Phòng X chưa có trưởng bộ phận" trong Việc cần chú ý (đã chốt 2026-12-23) | `nghiPhepService` | | CHUA_TEST |

## H. Xung đột lợi ích
| Mã | Tình huống | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|
| TH-H-05 | quanLy gửi đơn nghỉ của chính mình | không tự duyệt được; đơn chuyển lên cấp trên | phan-quyen.md | | CHUA_TEST |
| TH-H-06 | HR sửa hợp đồng hoặc lương của chính mình | 403 | phan-quyen.md quy tắc 1 | | CHUA_TEST |
| TH-H-07 | giamDoc là người bị đề xuất kỷ luật | 403 khi ký đề xuất (khen thưởng hoặc kỷ luật) có `nhanVienId` là chính mình; web ẩn nút Ký kèm thông báo; một tài khoản `giamDoc` khác vẫn ký được (đã chốt 2026-12-23) | `khenThuongKyLuatService` | | CHUA_TEST |

## H. Nghỉ việc
| Mã | Tình huống | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|
| TH-H-08 | Chuyển nhân viên sang trạng thái nghỉ việc | tài khoản bị khóa, token đang dùng bị thu hồi, không đăng nhập được | `qaThuHoiJwtDangXuat` | | CHUA_TEST |
| TH-H-09 | Nhân viên nghỉ việc còn đơn `CHO_DUYET` | đơn nghỉ có ngày sau ngày nghỉ việc → tự `DA_HUY`, có nhật ký lý do "Nhân viên nghỉ việc"; đơn nghỉ và yêu cầu điều chỉnh chấm công trước hoặc đúng ngày nghỉ việc → giữ `CHO_DUYET`, vẫn duyệt được; hộp xác nhận báo số đơn bị hủy và số đơn còn treo (đã chốt 2026-12-23) | `nhanVienService` | | CHUA_TEST |
| TH-H-10 | Lương tháng cuối của nhân viên nghỉ ngày 15 | phiếu chỉ tính đến ngày nghỉ; nhân viên không còn xuất hiện ở bảng tháng sau | `luongService` | | CHUA_TEST |
| TH-H-11 | Nhân viên nghỉ việc vẫn là trưởng bộ phận | chặn hoặc cảnh báo trước khi cho nghỉ | `coCauToChucService` | | CHUA_TEST |

## H. Thao tác ngược và sửa sai
| Mã | Tình huống | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|
| TH-H-12 | Hủy đơn nghỉ đã duyệt (ngày nghỉ chưa tới) | quỹ phép được hoàn, có nhật ký `HUY_DON_NGHI_PHEP_DA_DUYET` | `nghiPhepService.huyDonDaDuyet` | | CHUA_TEST |
| TH-H-13 | Hủy đơn đã duyệt khi bảng lương tháng đó đã `DA_DUYET` | chặn với thông báo rõ ràng | như trên | | CHUA_TEST |
| TH-H-14 | Gửi yêu cầu điều chỉnh chấm công cho tháng đã chốt lương | chặn với thông báo rõ ràng | `chamCongService` | | CHUA_TEST |
| TH-H-15 | Bảng lương bị trả lại, sau đó có thêm chấm công rồi tính lại | phiếu cập nhật đúng; các khoản thưởng/phạt không bị cộng 2 lần (kiểm cùng BB-F-10) | `luongService` | | CHUA_TEST |

## H. Đồng thời (từ giao diện và API)
| Mã | Tình huống | Kỳ vọng | Căn cứ | Test (file › tên) | Trạng thái |
|---|---|---|---|---|---|
| TH-H-16 | Bấm đúp nút "Gửi đơn" | chỉ tạo 1 đơn | form frontend + backend | | CHUA_TEST |
| TH-H-17 | Hai đơn nghỉ gửi song song, tổng vượt quỹ còn lại | chỉ 1 đơn được nhận hoặc được duyệt; quỹ không âm (BB-F-02) | `gioiHanNghiPhep` | | CHUA_TEST |
| TH-H-18 | HR và giamDoc thao tác cùng một bảng lương ở hai tab (tính lại / duyệt) | một thao tác thắng, thao tác kia nhận 409/400; dữ liệu nhất quán | `luongService` | | CHUA_TEST |

// Tham số nghiệp vụ dùng chung (không viết cứng trong service). Đổi quy chế công ty thì sửa tại đây.

// Chấm công: ca hành chính 08:00-17:00, nghỉ trưa 12:00-13:00 (8 giờ công/ngày)
const THAM_SO_CHAM_CONG = {
  gioVaoCa: '08:00:00',
  gioRaCa: '17:00:00',
  batDauNghiTrua: '12:00:00',
  ketThucNghiTrua: '13:00:00',
  nguongDiMuonPhut: 5, // vào sau 08:05 tính đi muộn
  nguongLamThemPhut: 30, // ở lại sau giờ ra ca từ 30 phút trở lên mới tính OT
};

// Trần làm thêm giờ (Bộ luật Lao động 2019 Điều 107; Nghị định 145/2020 Điều 60). Chỉ cảnh báo người duyệt OT, không chặn:
// giờ đã làm thật thì vẫn phải trả lương, và schema không lưu văn bản đồng ý làm thêm / ngành nghề được tới 300 giờ/năm.
const THAM_SO_LAM_THEM = {
  toiDaNgayThuong: 4, // 50% của 8 giờ làm việc bình thường
  toiDaNgayNghi: 12, // ngày nghỉ hằng tuần, ngày lễ
  toiDaThang: 40,
  toiDaNam: 200,
};

// Nghỉ phép: chuỗi duyệt theo docs/phan-quyen.md quy tắc 5
const THAM_SO_NGHI_PHEP = {
  soNgayChuyenGiamDoc: 5, // đơn nghỉ dài hơn 5 ngày làm việc chuyển thẳng giamDoc duyệt
  soNgayPhepNamMacDinh: 12, // quỹ phép năm mặc định khi HR cấp hàng loạt
  soNgayDatTruocToiDa: 365, // chỉ được tạo đơn bắt đầu trong vòng 365 ngày tới
  // Loại nghỉ ốm đau: mức năm theo thâm niên (Luật BHXH 41/2024/QH15 Điều 43, điều kiện làm việc bình thường):
  // đóng BHXH < 15 năm: soNgayToiDa của loại (30); 15 – < 30 năm: 40; từ 30 năm: 60 ngày làm việc/năm.
  // Schema không lưu số năm đóng BHXH -> dùng thâm niên từ ngayVaoLam tới 01/01 năm nghỉ. Xét bậc từ cao xuống thấp.
  // Loại việc riêng theo từng sự kiện (Điều 115 BLLĐ 2019): giới hạn soNgayToiDa trên từng đơn, không cộng dồn cả năm.
  // Các loại không trừ quỹ còn lại có soNgayToiDa (vd: OM_DAU, loại HR tự tạo) vẫn giới hạn cộng dồn theo năm.
  cacMaLoaiTheoSuKien: ['KET_HON', 'VIEC_TANG', 'THAI_SAN'],
  cacMaLoaiOmDau: ['OM_DAU'],
  mucOmDauTheoThamNien: [
    [30, 60],
    [15, 40],
  ],
};

// Ngày lễ, Tết (Bộ luật Lao động 2019 Điều 112): người lao động nghỉ hưởng nguyên lương, không tính vào công chuẩn,
// không trừ quỹ phép; chấm công ngày lễ tính toàn bộ là làm thêm như cuối tuần.
// - coDinh: lễ dương lịch 'MM-DD'; trùng T7/CN thì tự nghỉ bù ngày làm việc kế tiếp (Điều 111 khoản 3).
// - theoNam: Tết Âm lịch (5 ngày), Giỗ Tổ 10/3 âm lịch, ngày liền kề Quốc khánh 2/9 — ngày làm việc cụ thể theo
//   thông báo hằng năm của Bộ LĐ-TB&XH. Năm chưa khai báo: utils/ngayLe.js tự tính dự kiến theo lịch âm (utils/lichAm.js);
//   HR khai báo tại đây khi có thông báo chính thức để ghi đè.
const THAM_SO_NGAY_LE = {
  coDinh: ['01-01', '04-30', '05-01', '09-02'],
  theoNam: {
    2025: ['2025-01-27', '2025-01-28', '2025-01-29', '2025-01-30', '2025-01-31', '2025-04-07', '2025-09-01'],
    // Giỗ Tổ 26/4/2026 rơi vào Chủ nhật -> nghỉ bù thứ 2 27/4
    2026: ['2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20', '2026-04-27', '2026-09-01'],
    // Tết Đinh Mùi: nghỉ 4/2–10/2/2027 (TB 11483/TB-BNV ngày 09/10/2026, phương án 1; 6–7/2 là T7/CN, bù 9–10/2).
    // Giỗ Tổ 10/3 âm lịch = thứ Sáu 16/4/2027 (cần đối chiếu thông báo chính thức). Liền kề Quốc khánh: 3/9 (thứ Sáu).
    2027: ['2027-02-04', '2027-02-05', '2027-02-08', '2027-02-09', '2027-02-10', '2027-04-16', '2027-09-03'],
  },
};

// Lương (docs/phan-quyen.md mục 7). Mức theo quy định hiện hành, đổi chính sách thì sửa tại đây.
const THAM_SO_LUONG = {
  soGioCongMotNgay: 8,
  // Quy đổi số giờ làm thực tế sang ngày công: < 2h = 0 công, 2h - <6h = 0.5 công, >= 6h = 1.0 công
  nguongGioNuaCong: 2,
  nguongGioMotCong: 6,
  // Bộ luật Lao động 2019 Điều 98: làm thêm ngày thường 150%, ngày nghỉ hằng tuần (T7, CN) 200%, ngày lễ 300%
  heSoLamThem: 1.5,
  heSoLamThemCuoiTuan: 2,
  heSoLamThemNgayLe: 3,
  // Điều 102 & 127 BLLĐ 2019: khấu trừ bồi thường/kỷ luật tối đa 30% tiền lương thực trả sau BHXH & thuế TNCN
  tyLeKhauTruKyLuatToiDa: 0.3,
  // Bảo hiểm bắt buộc phần người lao động đóng, tính trên lương cơ bản hợp đồng
  tyLeBaoHiem: { bhxh: 0.08, bhyt: 0.015, bhtn: 0.01 },
  mucTranDongBaoHiem: 46800000, // 20 lần lương cơ sở 2.340.000
  // Luật BHXH: không làm việc, không hưởng lương từ 14 ngày làm việc trở lên trong tháng thì không đóng tháng đó
  soNgayNghiKhongDongBaoHiem: 14,
  // Thuế TNCN theo kỳ tính thuế: [tháng bắt đầu áp dụng 'YYYY-MM', tham số], mới nhất trước.
  // Tháng lương chọn dòng đầu tiên có tháng bắt đầu <= tháng lương. Schema không lưu người phụ thuộc
  // nên chỉ trừ giảm trừ bản thân (HR sửa tay thuế trên phiếu nháp nếu có người phụ thuộc).
  // bieuThue: [mức trần thu nhập tính thuế của bậc trong tháng, thuế suất], lũy tiến từng phần.
  thueTNCNTheoKy: [
    [
      // Nghị quyết 110/2025/UBTVQH15 (giảm trừ 15,5 triệu) và Luật Thuế TNCN 109/2025/QH15 (biểu 5 bậc),
      // áp dụng cho thu nhập tiền lương, tiền công từ kỳ tính thuế năm 2026.
      '2026-01',
      {
        giamTruBanThan: 15500000,
        bieuThue: [
          [10000000, 0.05],
          [30000000, 0.1],
          [60000000, 0.2],
          [100000000, 0.3],
          [Infinity, 0.35],
        ],
      },
    ],
    [
      // Nghị quyết 954/2020/UBTVQH14 (giảm trừ 11 triệu) và biểu 7 bậc Luật Thuế TNCN 2007 (sửa đổi 2012)
      '2020-07',
      {
        giamTruBanThan: 11000000,
        bieuThue: [
          [5000000, 0.05],
          [10000000, 0.1],
          [18000000, 0.15],
          [32000000, 0.2],
          [52000000, 0.25],
          [80000000, 0.3],
          [Infinity, 0.35],
        ],
      },
    ],
    [
      // Nghị quyết 1146/2013/UBTVQH13 (giảm trừ 9 triệu), cùng biểu 7 bậc
      '2013-07',
      {
        giamTruBanThan: 9000000,
        bieuThue: [
          [5000000, 0.05],
          [10000000, 0.1],
          [18000000, 0.15],
          [32000000, 0.2],
          [52000000, 0.25],
          [80000000, 0.3],
          [Infinity, 0.35],
        ],
      },
    ],
  ],
};

// Hợp đồng lao động (Bộ luật Lao động 2019)
const THAM_SO_HOP_DONG = {
  soLanKyXacDinhToiDa: 2, // Điều 20 khoản 2: ký xác định thời hạn lần đầu + 1 lần ký thêm, sau đó phải không xác định thời hạn
  soLanGiaHanToiDa: 1, // mỗi hợp đồng gia hạn tối đa 1 lần, tính là một lần ký thêm
  tyLeLuongThuViecToiThieu: 0.85, // Điều 26
  // Điều 35, 36: thời hạn báo trước khi đơn phương chấm dứt
  baoTruoc: { khongXacDinh: 45, tu12Thang: 30, duoi12ThangNgayLamViec: 3 },
  // Lương tối thiểu tháng Vùng II (Nghị định 293/2025/NĐ-CP, 399/2026/NĐ-CP), [ngày hiệu lực, mức], mới nhất trước.
  // Công ty đặt ở vùng khác hoặc có nghị định mới thì sửa tại đây.
  vungLuongToiThieu: 'II',
  luongToiThieuThang: [
    ['2027-01-01', 5080000],
    ['2026-01-01', 4730000],
  ],
};

// KPI (docs/phan-quyen.md mục 8): điểm mỗi chỉ tiêu thang 0-10 (cột DECIMAL(4,2)).
// Điểm tổng = trung bình có trọng số điểm nghiệm thu; xếp loại theo ngưỡng (xét từ cao xuống thấp).
const THAM_SO_KPI = {
  diemToiDa: 10,
  trongSoToiDa: 100, // trọng số mỗi chỉ tiêu 0.01-100 (cột DECIMAL(5,2))
  nguongXepLoai: [
    [9, 'XUAT_SAC'],
    [8, 'TOT'],
    [6.5, 'KHA'],
    [5, 'TRUNG_BINH'],
    [0, 'YEU'],
  ],
  // Thưởng KPI = K(xếp loại) × M; M = lương hợp đồng × tyLeThuongMucTieu × số tháng của kỳ.
  // K tối đa 1.3 (xếp loại là 5 mức cố định nên không cần trần). Trả một lần vào lương tháng nghiệm thu.
  heSoThuong: { XUAT_SAC: 1.3, TOT: 1.1, KHA: 1.0, TRUNG_BINH: 0.5, YEU: 0 },
  tyLeThuongMucTieu: 0.1, // 10% lương hợp đồng cho mỗi tháng của kỳ
  heSoThuongThuViec: 0, // nhân viên đang thử việc không hưởng thưởng KPI (đổi sang 1 nếu muốn áp dụng)
};

module.exports = { THAM_SO_CHAM_CONG, THAM_SO_LAM_THEM, THAM_SO_NGHI_PHEP, THAM_SO_NGAY_LE, THAM_SO_LUONG, THAM_SO_HOP_DONG, THAM_SO_KPI };

// Giới hạn số ngày nghỉ theo năm cho loại KHÔNG trừ quỹ phép năm (docs/thiet-ke/gioi-han-don-nghi.md).
// Hàm thuần, không truy cập CSDL.
const { THAM_SO_NGHI_PHEP } = require('../config/thamSoNghiepVu');

// Số năm tròn từ ngày vào làm tới 01/01 của năm nghỉ (mức năm cố định cả năm, giống cách tính phép năm)
function tinhThamNienNam(ngayVaoLam, nam) {
  // Driver trả DATE dạng chuỗi YYYY-MM-DD (dateStrings); nhận thêm Date phòng khi đổi cấu hình
  const chuoi = ngayVaoLam instanceof Date ? ngayVaoLam.toISOString() : String(ngayVaoLam ?? '');
  if (!/^\d{4}-\d{2}-\d{2}/.test(chuoi)) return 0;
  const [n, t, d] = chuoi.slice(0, 10).split('-').map(Number);
  const soNam = nam - n - (t > 1 || d > 1 ? 1 : 0);
  return Math.max(soNam, 0);
}

function laLoaiOmDau(loai) {
  return THAM_SO_NGHI_PHEP.cacMaLoaiOmDau.includes(loai.maLoai);
}

// Loại có giới hạn cộng dồn theo năm: không trừ quỹ phép năm, có soNgayToiDa và không thuộc nhóm nghỉ theo từng sự kiện (KET_HON, VIEC_TANG, THAI_SAN).
function coGioiHanNam(loai) {
  return (
    !loai.truVaoQuyPhepNam &&
    loai.soNgayToiDa !== null &&
    loai.soNgayToiDa !== undefined &&
    !THAM_SO_NGHI_PHEP.cacMaLoaiTheoSuKien.includes(loai.maLoai)
  );
}

// { mucNam, thamNienNam } hoặc null nếu loại không giới hạn theo năm.
// Ốm đau: lấy max(soNgayToiDa, mức theo bậc thâm niên) để HR nâng mức nền thì người ít thâm niên cũng được hưởng.
function tinhMucNgayNam(loai, ngayVaoLam, nam) {
  if (!coGioiHanNam(loai)) return null;
  const mucNen = Number(loai.soNgayToiDa);
  if (!laLoaiOmDau(loai)) return { mucNam: mucNen, thamNienNam: null };
  const thamNienNam = tinhThamNienNam(ngayVaoLam, nam);
  const bac = THAM_SO_NGHI_PHEP.mucOmDauTheoThamNien.find(([nguong]) => thamNienNam >= nguong);
  return { mucNam: Math.max(mucNen, bac ? bac[1] : 0), thamNienNam };
}

// So theo đơn vị nửa ngày (số nguyên) để tránh sai số số thực khi cộng các đơn 0.5 ngày
const nuaNgay = (so) => Math.round(Number(so) * 2);

function kiemTraVuotMucNam({ mucNam, daDuyet, choDuyet, soNgayMoi }) {
  const conLai = Math.max(nuaNgay(mucNam) - nuaNgay(daDuyet) - nuaNgay(choDuyet), 0) / 2;
  return { conLai, vuot: nuaNgay(soNgayMoi) > nuaNgay(conLai) };
}

module.exports = { tinhThamNienNam, laLoaiOmDau, coGioiHanNam, tinhMucNgayNam, kiemTraVuotMucNam };

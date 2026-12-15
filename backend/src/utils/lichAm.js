// Đổi ngày âm lịch Việt Nam -> dương lịch (thuật toán thiên văn của Hồ Ngọc Đức, múi giờ +7).
// Ký hiệu thiên văn ngắn (T, M, Mpr, F, C1, L0, DL, jd, k) giữ theo công thức gốc để dễ đối chiếu.
// Dùng để tính dự kiến Tết Âm lịch / Giỗ Tổ cho năm chưa khai báo trong THAM_SO_NGAY_LE.theoNam (rà soát D5).
const MUI_GIO = 7;
const PI = Math.PI;

function soNgayJulius(dd, mm, yy) {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  if (jd < 2299161) jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  return jd;
}

function juliusSangNgay(jd) {
  let b;
  let c;
  if (jd > 2299160) {
    const a = jd + 32044;
    b = Math.floor((4 * a + 3) / 146097);
    c = a - Math.floor((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const ngay = e - Math.floor((153 * m + 2) / 5) + 1;
  const thang = m + 3 - 12 * Math.floor(m / 10);
  const nam = b * 100 + d - 4800 + Math.floor(m / 10);
  return `${nam}-${String(thang).padStart(2, '0')}-${String(ngay).padStart(2, '0')}`;
}

// Ngày Julius của điểm sóc thứ k (tính từ 1/1/1900), làm tròn theo múi giờ
function ngaySoc(k) {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let jdSoc = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  jdSoc += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 -= 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const doLechThoiGian =
    T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return Math.floor(jdSoc + C1 - doLechThoiGian + 0.5 + MUI_GIO / 24);
}

// Cung hoàng đạo (0-11) của mặt trời lúc nửa đêm đầu ngày jdn
function kinhDoMatTroi(jdn) {
  const T = (jdn - 2451545.5 - MUI_GIO / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L -= PI * 2 * Math.floor(L / (PI * 2));
  return Math.floor((L / PI) * 6);
}

// Ngày bắt đầu tháng 11 âm lịch chứa đông chí của năm dương yy
function thangMuoiMot(yy) {
  const doLech = soNgayJulius(31, 12, yy) - 2415021;
  const k = Math.floor(doLech / 29.530588853);
  let ngaySoc11 = ngaySoc(k);
  if (kinhDoMatTroi(ngaySoc11) >= 9) ngaySoc11 = ngaySoc(k - 1);
  return ngaySoc11;
}

// Vị trí tháng nhuận sau tháng 11 bắt đầu tại a11
function viTriThangNhuan(a11) {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let i = 1;
  let cungHienTai = kinhDoMatTroi(ngaySoc(k + i));
  let cungTruoc;
  do {
    cungTruoc = cungHienTai;
    i += 1;
    cungHienTai = kinhDoMatTroi(ngaySoc(k + i));
  } while (cungHienTai !== cungTruoc && i < 14);
  return i - 1;
}

// Ngày dương 'YYYY-MM-DD' của ngày âm (ngayAm/thangAm/namAm), thangNhuan = true nếu là tháng nhuận
function amSangDuong(ngayAm, thangAm, namAm, thangNhuan = false) {
  let a11;
  let b11;
  if (thangAm < 11) {
    a11 = thangMuoiMot(namAm - 1);
    b11 = thangMuoiMot(namAm);
  } else {
    a11 = thangMuoiMot(namAm);
    b11 = thangMuoiMot(namAm + 1);
  }
  let doLech = thangAm - 11;
  if (doLech < 0) doLech += 12;
  if (b11 - a11 > 365) {
    const viTriNhuan = viTriThangNhuan(a11);
    let thangNhuanAm = viTriNhuan - 2;
    if (thangNhuanAm < 0) thangNhuanAm += 12;
    if (thangNhuan && thangAm !== thangNhuanAm) return null;
    if (thangNhuan || doLech >= viTriNhuan) doLech += 1;
  }
  const k = Math.floor(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  return juliusSangNgay(ngaySoc(k + doLech) + ngayAm - 1);
}

module.exports = { amSangDuong };

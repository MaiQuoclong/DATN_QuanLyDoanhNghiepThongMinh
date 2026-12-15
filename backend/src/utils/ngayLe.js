const { THAM_SO_NGAY_LE } = require('../config/thamSoNghiepVu');
const { amSangDuong } = require('./lichAm');

const laCuoiTuan = (ngay) => {
  const thu = new Date(`${ngay}T00:00:00Z`).getUTCDay();
  return thu === 0 || thu === 6;
};

function congMotNgay(ngay) {
  const d = new Date(`${ngay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function truMotNgay(ngay) {
  const d = new Date(`${ngay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Lễ âm lịch + ngày liền kề Quốc khánh DỰ KIẾN cho năm chưa khai báo chính thức (rà soát D5), theo Điều 112 BLLĐ 2019:
// - Tết: 5 ngày làm việc tính từ ngày cuối năm âm (lễ trùng T7/CN được bù sang ngày làm việc kế tiếp);
// - Giỗ Tổ 10/3 âm lịch (trùng cuối tuần thì bù ngày làm việc kế tiếp, giống lễ cố định);
// - Liền kề 2/9: ngày 1/9 nếu là ngày làm việc, ngược lại 3/9.
// Thông báo chính thức hằng năm có thể chọn khác -> HR khai báo THAM_SO_NGAY_LE.theoNam để ghi đè.
const boNhoDuKien = new Map();
function ngayLeAmLichDuKien(nam) {
  if (boNhoDuKien.has(nam)) return boNhoDuKien.get(nam);
  const tet = [];
  const cuoiNamAm = truMotNgay(amSangDuong(1, 1, nam));
  // Ngày lễ gốc (cả T7/CN) cho hệ số OT 300%: 30 Tết .. mùng 4 và Giỗ Tổ đúng ngày âm
  const goc = [cuoiNamAm];
  while (goc.length < 5) goc.push(congMotNgay(goc[goc.length - 1]));
  goc.push(amSangDuong(10, 3, nam));
  let ngay = cuoiNamAm;
  while (tet.length < 5) {
    if (!laCuoiTuan(ngay)) tet.push(ngay);
    ngay = congMotNgay(ngay);
  }
  let gioTo = amSangDuong(10, 3, nam);
  while (laCuoiTuan(gioTo)) gioTo = congMotNgay(gioTo);
  const lienKe = laCuoiTuan(`${nam}-09-01`) ? `${nam}-09-03` : `${nam}-09-01`;
  const ds = { nghi: [...tet, gioTo, lienKe], goc };
  boNhoDuKien.set(nam, ds);
  return ds;
}

// Lễ âm lịch của năm: khai báo chính thức nếu có, không thì dự kiến theo lịch âm
const cacNgayLeTheoNam = (nam) => THAM_SO_NGAY_LE.theoNam[nam] ?? ngayLeAmLichDuKien(nam).nghi;
// Ngày lễ âm lịch gốc (kể cả rơi T7/CN) của năm chưa khai báo
const cacNgayLeGocDuKien = (nam) => (THAM_SO_NGAY_LE.theoNam[nam] ? [] : ngayLeAmLichDuKien(nam).goc);

// Tập ngày lễ của một năm (đã gồm ngày nghỉ bù khi lễ cố định trùng cuối tuần), lưu đệm theo năm.
// Hai lượt: thêm mọi lễ rơi vào ngày thường trước, rồi mới tính nghỉ bù -> ngày bù không trùng một lễ khác
// (vd 2028: 30/4 Chủ nhật bù sang 02/5 vì 01/5 đã là lễ).
const boNhoDem = new Map();
function layNgayLeCuaNam(nam) {
  if (boNhoDem.has(nam)) return boNhoDem.get(nam);
  const tap = new Set(cacNgayLeTheoNam(nam).filter((ngay) => !laCuoiTuan(ngay)));
  const cacLeCoDinh = THAM_SO_NGAY_LE.coDinh.map((mmdd) => `${nam}-${mmdd}`);
  for (const ngay of cacLeCoDinh) if (!laCuoiTuan(ngay)) tap.add(ngay);
  for (const ngay of cacLeCoDinh.filter(laCuoiTuan)) {
    let bu = congMotNgay(ngay);
    while (laCuoiTuan(bu) || tap.has(bu)) bu = congMotNgay(bu);
    tap.add(bu);
  }
  boNhoDem.set(nam, tap);
  return tap;
}

// Năm đã khai báo CHÍNH THỨC lễ âm lịch chưa; chưa thì lễ âm lịch là dự kiến (giao diện nhắc HR đối chiếu)
const daKhaiBaoNgayLe = (nam) => Boolean(THAM_SO_NGAY_LE.theoNam[nam]);

const laNgayLe = (ngay) => layNgayLeCuaNam(Number(ngay.slice(0, 4))).has(ngay);

// Bao gồm cả ngày lễ gốc rơi vào Thứ 7 / Chủ nhật (dùng cho hệ số làm thêm 300% Điều 98 Bộ luật Lao động)
function laNgayLeBaoGomCuoiTuan(ngay) {
  if (laNgayLe(ngay)) return true;
  const nam = Number(ngay.slice(0, 4));
  const mmdd = ngay.slice(5, 10);
  if (THAM_SO_NGAY_LE.coDinh.includes(mmdd)) return true;
  return cacNgayLeTheoNam(nam).includes(ngay) || cacNgayLeGocDuKien(nam).includes(ngay);
}

// Ngày không phải làm việc theo ca hành chính: thứ 7, Chủ nhật hoặc ngày lễ
const laNgayNghiChung = (ngay) => laCuoiTuan(ngay) || laNgayLe(ngay);

module.exports = { laCuoiTuan, laNgayLe, laNgayLeBaoGomCuoiTuan, laNgayNghiChung, layNgayLeCuaNam, daKhaiBaoNgayLe };

const LoiUngDung = require('./LoiUngDung');
const { laNgayHopLe } = require('../middlewares/kiemTraDuLieu');

const KICH_THUOC_MAC_DINH = 20;
const KICH_THUOC_TOI_DA = 100;

// Đọc số nguyên dương từ query/params; sai định dạng trả 400
function laySoNguyenDuong(giaTri, macDinh, nhan) {
  if (giaTri === undefined || giaTri === '') return macDinh;
  if (!/^[1-9]\d{0,9}$/.test(String(giaTri)) || Number(giaTri) > 2147483647) {
    throw new LoiUngDung(400, `${nhan} phải là số nguyên dương`);
  }
  return Number(giaTri);
}

function layNgay(giaTri, nhan) {
  if (giaTri === undefined || giaTri === '') return undefined;
  if (typeof giaTri !== 'string' || !laNgayHopLe(giaTri)) {
    throw new LoiUngDung(400, `${nhan} phải là ngày hợp lệ dạng YYYY-MM-DD`);
  }
  return giaTri;
}

// Tháng dạng YYYY-MM (01-12), năm 2000-2100 như API ngày lễ: năm ngoài khoảng làm phép tính lịch âm lỗi 500
function layThang(giaTri, macDinh, nhan = 'Tháng') {
  if (giaTri === undefined || giaTri === '') return macDinh;
  if (typeof giaTri !== 'string' || !/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(giaTri)) {
    throw new LoiUngDung(400, `${nhan} phải có dạng YYYY-MM`);
  }
  return giaTri;
}

function layGiaTriTrongDanhSach(giaTri, danhSach, nhan) {
  if (giaTri === undefined || giaTri === '') return undefined;
  if (!danhSach.includes(giaTri)) throw new LoiUngDung(400, `${nhan} không hợp lệ`);
  return giaTri;
}

// Tham số lặp (?tuKhoa=a&tuKhoa=b) là mảng: báo lỗi thay vì âm thầm bỏ lọc rồi trả/xuất toàn bộ
function layTuKhoa(giaTri) {
  if (giaTri === undefined) return undefined;
  if (typeof giaTri !== 'string') throw new LoiUngDung(400, 'Từ khóa tìm kiếm không hợp lệ');
  return giaTri.trim().normalize('NFC').slice(0, 100) || undefined;
}

// Phân trang chuẩn: ?trang=1&kichThuoc=20 (tối đa 100)
function layPhanTrang(query) {
  const trang = laySoNguyenDuong(query.trang, 1, 'Trang');
  const kichThuoc = Math.min(laySoNguyenDuong(query.kichThuoc, KICH_THUOC_MAC_DINH, 'Kích thước trang'), KICH_THUOC_TOI_DA);
  return { trang, kichThuoc, viTri: (trang - 1) * kichThuoc, soLuong: kichThuoc };
}

module.exports = { laySoNguyenDuong, layNgay, layThang, layGiaTriTrongDanhSach, layTuKhoa, layPhanTrang };

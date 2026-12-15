// Nhãn hành động nhật ký lấy từ backend (GET /thamSo, nguồn duy nhất backend/src/config/nhanHanhDong.js — rà soát C6).
// nhanHanhDong: object { MA: 'Nhãn' } từ useThamSo(); chưa tải được thì hiển thị mã gốc.
export function tenHanhDong(ma, nhanHanhDong) {
  return nhanHanhDong?.[ma] ?? ma;
}

// KPI: xếp loại theo ngưỡng backend [[diemToiThieu, MA_XEP_LOAI], ...] xét từ cao xuống thấp
export function xepLoaiTheoNguong(diem, nguongXepLoai) {
  if (diem === null || !nguongXepLoai) return null;
  return nguongXepLoai.find(([nguong]) => diem >= nguong)?.[1] ?? null;
}

// mysql2 trả cột DECIMAL dưới dạng chuỗi: đổi sang Number ở tầng repository (rà soát F2, một nơi dùng chung).
// Các hàm tính toán thuần (utils/tinhLuong.js) vẫn bọc Number() để chịu được cả dữ liệu từ body request.
function chuanHoaSo(dong, cacCot) {
  if (!dong) return null;
  const ketQua = { ...dong };
  for (const cot of cacCot) if (ketQua[cot] !== null && ketQua[cot] !== undefined) ketQua[cot] = Number(ketQua[cot]);
  return ketQua;
}

module.exports = { chuanHoaSo };

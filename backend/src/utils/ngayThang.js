// Tiện ích ngày tháng dùng chung, theo giờ máy chủ Node (không nhận từ client)
function ngayHomNay() {
  return new Date().toLocaleDateString('sv-SE');
}

const thangHienTai = () => ngayHomNay().slice(0, 7);

// Hôm nay cộng soNgay ngày (âm = lùi), 'YYYY-MM-DD' theo giờ máy chủ (rà soát F2: dùng chung hồ sơ / hợp đồng)
function ngayHomNayCong(soNgay = 0) {
  const ngay = new Date();
  ngay.setDate(ngay.getDate() + soNgay);
  return ngay.toLocaleDateString('sv-SE');
}

// Khoảng ngày của tháng dạng 'YYYY-MM' -> { tuNgay, denNgay, ngayCuoi }
function khoangNgayCuaThang(thang) {
  const [nam, soThang] = thang.split('-').map(Number);
  const ngayCuoi = new Date(Date.UTC(nam, soThang, 0)).getUTCDate();
  return { tuNgay: `${thang}-01`, denNgay: `${thang}-${String(ngayCuoi).padStart(2, '0')}`, ngayCuoi };
}

// Cộng tháng, ngày cuối tháng không tồn tại thì lùi về ngày cuối của tháng đích (31/01 + 1 tháng = 28/02)
function congThang(ngay, soThang) {
  const [nam, thang, ngayTrongThang] = ngay.split('-').map(Number);
  const tongThang = thang - 1 + soThang;
  const namMoi = nam + Math.floor(tongThang / 12);
  const thangMoi = (tongThang % 12) + 1;
  const ngayCuoiThang = new Date(Date.UTC(namMoi, thangMoi, 0)).getUTCDate();
  return `${namMoi}-${String(thangMoi).padStart(2, '0')}-${String(Math.min(ngayTrongThang, ngayCuoiThang)).padStart(2, '0')}`;
}

function ngayDauThangSau(ngay) {
  return `${congThang(ngay, 1).slice(0, 7)}-01`;
}

module.exports = { ngayHomNay, ngayHomNayCong, thangHienTai, khoangNgayCuaThang, congThang, ngayDauThangSau };

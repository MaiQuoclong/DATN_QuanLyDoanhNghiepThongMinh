import ChipTrangThai from './ChipTrangThai';
import { dinhDangNgay, NHAN_GIOI_TINH } from '../utils/dinhDang';

export function layChuCaiDau(hoVaTen = '') {
  const tu = hoVaTen.trim().split(/\s+/);
  return ((tu[0]?.[0] ?? '') + (tu.length > 1 ? tu.at(-1)[0] : '')).toUpperCase() || '?';
}

// Đầu hồ sơ: avatar chữ cái, tên, chip trạng thái lao động, mã NV - vị trí
export function DauHoSo({ hoSo }) {
  return (
    <div className="dauHoSo">
      <span className="avatarLon">{layChuCaiDau(hoSo.hoVaTen)}</span>
      <div>
        <h1 className="tieuDeTrang">{hoSo.hoVaTen}</h1>
        <div className="chuPhu">
          {hoSo.maNhanVien} · {hoSo.tenChucDanh} - {hoSo.tenPhongBan} · <ChipTrangThai trangThai={hoSo.trangThaiLamViec} />
        </div>
      </div>
    </div>
  );
}

function O({ nhan, giaTri }) {
  return (
    <div className="oThongTin">
      <span>{nhan}</span>
      <strong>{giaTri || '—'}</strong>
    </div>
  );
}

function tinhThamNien(ngayVaoLam) {
  if (!ngayVaoLam) return null;
  const vao = new Date(`${ngayVaoLam}T00:00:00`);
  const nay = new Date();
  if (Number.isNaN(vao.getTime()) || vao > nay) return 'Chưa vào làm';
  let thang = (nay.getFullYear() - vao.getFullYear()) * 12 + (nay.getMonth() - vao.getMonth());
  if (nay.getDate() < vao.getDate()) thang -= 1;
  if (thang < 1) return 'Dưới 1 tháng';
  const nam = Math.floor(thang / 12);
  const duThang = thang % 12;
  if (nam === 0) return `${duThang} tháng`;
  return duThang > 0 ? `${nam} năm ${duThang} tháng` : `${nam} năm`;
}

// Lưới thông tin hồ sơ. Cột ngân hàng/tài khoản chỉ hiện khi API trả về (quanLy không nhận các cột này)
export function LuoiThongTinHoSo({ hoSo }) {
  const ql = hoSo.quanLyTrucTiep;
  return (
    <div className="luoiThongTin">
      <O nhan="Giới tính" giaTri={NHAN_GIOI_TINH[hoSo.gioiTinh]} />
      <O nhan="Ngày sinh" giaTri={dinhDangNgay(hoSo.ngaySinh)} />
      <O nhan="Số điện thoại" giaTri={hoSo.soDienThoai} />
      <O nhan="Địa chỉ" giaTri={hoSo.diaChi} />
      <O nhan="Ngày vào làm" giaTri={dinhDangNgay(hoSo.ngayVaoLam)} />
      <O nhan="Thâm niên" giaTri={tinhThamNien(hoSo.ngayVaoLam)} />
      <O nhan="Phòng ban" giaTri={`${hoSo.tenPhongBan} (${hoSo.maPhongBan})`} />
      <O nhan="Chức danh" giaTri={hoSo.tenChucDanh} />
      <O nhan="Quản lý trực tiếp" giaTri={ql ? `${ql.hoVaTen} (${ql.maNhanVien})` : 'Ban Giám đốc'} />
      {'soTaiKhoanNganHang' in hoSo && <O nhan="Số tài khoản ngân hàng" giaTri={hoSo.soTaiKhoanNganHang} />}
      {'tenNganHang' in hoSo && <O nhan="Ngân hàng" giaTri={hoSo.tenNganHang} />}
      {'tenDangNhap' in hoSo && <O nhan="Tên đăng nhập" giaTri={hoSo.tenDangNhap} />}
      {'email' in hoSo && <O nhan="Email" giaTri={hoSo.email} />}
    </div>
  );
}

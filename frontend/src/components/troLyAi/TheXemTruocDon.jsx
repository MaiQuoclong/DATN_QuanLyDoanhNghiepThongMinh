import { useState } from 'react';
import goiApi from '../../services/goiApi';
import { Link } from 'react-router-dom';
import { Check, Pencil, X } from 'lucide-react';
import NutBam from '../NutBam';
import ChipTrangThai from '../ChipTrangThai';
import { dinhDangNgay, layThu } from '../../utils/dinhDang';

// Trạng thái bản nháp (SQLite ai-service) → nhãn + màu chip
const NHAN_TRANG_THAI = {
  CHO_XAC_NHAN: ['Chờ bạn xác nhận', 'CHO_DUYET'],
  DANG_TAO: ['Đang tạo...', 'CHO_DUYET'],
  DA_TAO: ['Đã gửi, chờ duyệt', 'DA_DUYET'],
  HUY: ['Đã hủy', 'DA_HUY'],
  HET_HAN: ['Hết hạn', 'HET_HAN'],
  LOI: ['Không tạo được', 'TU_CHOI'],
  KHONG_RO: ['Chưa rõ kết quả, kiểm tra Đơn của tôi', 'HET_HAN'],
};

const ngayKemThu = (ngay) => `${layThu(ngay)}, ${dinhDangNgay(ngay)}`;

function DongThongTin({ nhan, children }) {
  return (
    <div className="dongXemTruoc">
      <span className="nhanXemTruoc">{nhan}</span>
      <span>{children}</span>
    </div>
  );
}

// Thẻ xem trước đơn do Trợ lý AI soạn. Đơn chỉ được tạo (CHO_DUYET) khi người dùng bấm Xác nhận.
// Hỗ trợ chỉnh sửa trực tiếp (inline edit) các trường chính trước khi gửi mà không cần gọi lại LLM.
function TheXemTruocDon({ banNhap, onXacNhan, onHuy }) {
  const [dangXuLy, setDangXuLy] = useState(false);
  const [dangSua, setDangSua] = useState(false);
  const [banSua, setBanSua] = useState(null);
  const [loi, setLoi] = useState('');
  const [dsLoaiNghi, setDsLoaiNghi] = useState([]);
  const { loai, thamSo, trangThai, ketQua } = banNhap;
  const laNghiPhep = loai === 'NGHI_PHEP';
  // Sau khi gửi: hiển thị dữ liệu thực đã gửi (người dùng có thể đã sửa trên thẻ)
  const tsHienThi = { ...thamSo, ...(ketQua?.thamSoDaGui ?? {}) };
  const [nhanTrangThai, maMau] = NHAN_TRANG_THAI[trangThai] ?? [trangThai, 'BAN_NHAP'];

  const moSua = () => {
    setLoi('');
    // Rà soát G1: cho đổi loại nghỉ ngay trên thẻ (danh sách loại đang áp dụng)
    if (laNghiPhep && !dsLoaiNghi.length) {
      goiApi
        .get('/loaiNghiPhep', { params: { trangThai: 'DANG_AP_DUNG' } })
        .then((kq) => setDsLoaiNghi(kq.data ?? []))
        .catch(() => setDsLoaiNghi([]));
    }
    setBanSua(
      laNghiPhep
        ? {
            maLoaiNghiPhep: thamSo.maLoaiNghiPhep ?? '',
            ngayBatDau: thamSo.ngayBatDau ?? '',
            ngayKetThuc: thamSo.ngayKetThuc ?? '',
            nuaNgay: Boolean(thamSo.nuaNgay),
            lyDo: thamSo.lyDo ?? '',
          }
        : {
            ngayCanDieuChinh: thamSo.ngayCanDieuChinh ?? '',
            gioVaoDeXuat: (thamSo.gioVaoDeXuat ?? '').slice(0, 5),
            gioRaDeXuat: (thamSo.gioRaDeXuat ?? '').slice(0, 5),
            lyDoGiaiTrinh: thamSo.lyDoGiaiTrinh ?? '',
          },
    );
    setDangSua(true);
  };

  const xacNhanGui = async () => {
    setLoi('');
    let thamSoChinhSua;
    if (dangSua && banSua) {
      if (laNghiPhep) {
        if (!banSua.ngayBatDau || (!banSua.nuaNgay && !banSua.ngayKetThuc)) {
          return setLoi('Vui lòng chọn đầy đủ từ ngày và đến ngày');
        }
        if (!banSua.nuaNgay && banSua.ngayKetThuc < banSua.ngayBatDau) return setLoi('Đến ngày không được trước từ ngày');
        if (banSua.lyDo.trim().length < 5) return setLoi('Lý do cần tối thiểu 5 ký tự');
        thamSoChinhSua = {
          ...(banSua.maLoaiNghiPhep ? { maLoaiNghiPhep: banSua.maLoaiNghiPhep } : {}),
          ngayBatDau: banSua.ngayBatDau,
          ngayKetThuc: banSua.nuaNgay ? banSua.ngayBatDau : banSua.ngayKetThuc,
          nuaNgay: Boolean(banSua.nuaNgay),
          lyDo: banSua.lyDo.trim(),
        };
      } else {
        if (!banSua.ngayCanDieuChinh) return setLoi('Vui lòng chọn ngày cần điều chỉnh');
        if (!banSua.gioVaoDeXuat && !banSua.gioRaDeXuat) return setLoi('Cần nhập ít nhất giờ vào hoặc giờ ra đề xuất');
        if (banSua.lyDoGiaiTrinh.trim().length < 5) return setLoi('Lý do giải trình cần tối thiểu 5 ký tự');
        thamSoChinhSua = {
          ngayCanDieuChinh: banSua.ngayCanDieuChinh,
          gioVaoDeXuat: banSua.gioVaoDeXuat || '',
          gioRaDeXuat: banSua.gioRaDeXuat || '',
          lyDoGiaiTrinh: banSua.lyDoGiaiTrinh.trim(),
        };
      }
    }
    setDangXuLy(true);
    try {
      await onXacNhan(banNhap, thamSoChinhSua);
      setDangSua(false);
    } catch (e) {
      setLoi(e.message);
    } finally {
      setDangXuLy(false);
    }
  };

  const thucHienHuy = async () => {
    setDangXuLy(true);
    setLoi('');
    try {
      await onHuy(banNhap);
      setDangSua(false);
    } catch (e) {
      setLoi(e.message);
    } finally {
      setDangXuLy(false);
    }
  };

  return (
    <div className="theXemTruocDon">
      <div className="dauXemTruoc">
        <strong>{laNghiPhep ? 'Đơn nghỉ phép' : 'Yêu cầu điều chỉnh công'}</strong>
        <ChipTrangThai trangThai={maMau} nhan={nhanTrangThai} kieu="chip" />
      </div>
      {dangSua && banSua && trangThai === 'CHO_XAC_NHAN' ? (
        laNghiPhep ? (
          <>
            <DongThongTin nhan="Loại nghỉ">
              {dsLoaiNghi.length ? (
                <select
                  className="oNhapXemTruoc"
                  value={banSua.maLoaiNghiPhep}
                  onChange={(e) => setBanSua((s) => ({ ...s, maLoaiNghiPhep: e.target.value }))}
                >
                  {!dsLoaiNghi.some((l) => l.maLoai === banSua.maLoaiNghiPhep) && (
                    <option value={banSua.maLoaiNghiPhep}>{banNhap.tenLoai ?? banSua.maLoaiNghiPhep}</option>
                  )}
                  {dsLoaiNghi.map((l) => (
                    <option key={l.maLoai} value={l.maLoai}>
                      {l.tenLoai}
                    </option>
                  ))}
                </select>
              ) : (
                (banNhap.tenLoai ?? thamSo.maLoaiNghiPhep)
              )}
            </DongThongTin>
            <DongThongTin nhan="Từ ngày">
              <input
                type="date"
                className="oNhapXemTruoc"
                value={banSua.ngayBatDau}
                onChange={(e) => {
                  const v = e.target.value;
                  setBanSua((s) => ({ ...s, ngayBatDau: v, ...(s.nuaNgay || s.ngayKetThuc < v ? { ngayKetThuc: v } : {}) }));
                }}
              />
            </DongThongTin>
            <DongThongTin nhan="Đến ngày">
              <input
                type="date"
                className="oNhapXemTruoc"
                value={banSua.nuaNgay ? banSua.ngayBatDau : banSua.ngayKetThuc}
                min={banSua.ngayBatDau}
                disabled={banSua.nuaNgay}
                onChange={(e) => setBanSua((s) => ({ ...s, ngayKetThuc: e.target.value }))}
              />
            </DongThongTin>
            <DongThongTin nhan="Hình thức">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={banSua.nuaNgay}
                  onChange={(e) =>
                    setBanSua((s) => ({ ...s, nuaNgay: e.target.checked, ...(e.target.checked ? { ngayKetThuc: s.ngayBatDau } : {}) }))
                  }
                />
                Nghỉ nửa ngày
              </label>
            </DongThongTin>
            <DongThongTin nhan="Lý do">
              <input
                type="text"
                className="oNhapXemTruoc"
                maxLength={500}
                value={banSua.lyDo}
                onChange={(e) => setBanSua((s) => ({ ...s, lyDo: e.target.value }))}
              />
            </DongThongTin>
          </>
        ) : (
          <>
            <DongThongTin nhan="Ngày">
              <input
                type="date"
                className="oNhapXemTruoc"
                value={banSua.ngayCanDieuChinh}
                onChange={(e) => setBanSua((s) => ({ ...s, ngayCanDieuChinh: e.target.value }))}
              />
            </DongThongTin>
            <DongThongTin nhan="Giờ vào">
              <input
                type="time"
                className="oNhapXemTruoc"
                value={banSua.gioVaoDeXuat}
                onChange={(e) => setBanSua((s) => ({ ...s, gioVaoDeXuat: e.target.value }))}
              />
            </DongThongTin>
            <DongThongTin nhan="Giờ ra">
              <input
                type="time"
                className="oNhapXemTruoc"
                value={banSua.gioRaDeXuat}
                onChange={(e) => setBanSua((s) => ({ ...s, gioRaDeXuat: e.target.value }))}
              />
            </DongThongTin>
            <DongThongTin nhan="Lý do">
              <input
                type="text"
                className="oNhapXemTruoc"
                maxLength={500}
                value={banSua.lyDoGiaiTrinh}
                onChange={(e) => setBanSua((s) => ({ ...s, lyDoGiaiTrinh: e.target.value }))}
              />
            </DongThongTin>
          </>
        )
      ) : laNghiPhep ? (
        <>
          <DongThongTin nhan="Loại nghỉ">
            {tsHienThi.maLoaiNghiPhep !== thamSo.maLoaiNghiPhep
              ? (dsLoaiNghi.find((l) => l.maLoai === tsHienThi.maLoaiNghiPhep)?.tenLoai ?? tsHienThi.maLoaiNghiPhep)
              : (banNhap.tenLoai ?? thamSo.maLoaiNghiPhep)}
          </DongThongTin>
          <DongThongTin nhan="Thời gian">
            {ngayKemThu(tsHienThi.ngayBatDau)}
            {tsHienThi.ngayKetThuc !== tsHienThi.ngayBatDau && ` → ${ngayKemThu(tsHienThi.ngayKetThuc)}`}
            {tsHienThi.nuaNgay && ' (nửa ngày)'}
          </DongThongTin>
          {banNhap.soNgayNghi !== undefined && <DongThongTin nhan="Số ngày dự kiến">{banNhap.soNgayNghi}</DongThongTin>}
          <DongThongTin nhan="Lý do">{tsHienThi.lyDo}</DongThongTin>
        </>
      ) : (
        <>
          <DongThongTin nhan="Ngày">{ngayKemThu(tsHienThi.ngayCanDieuChinh)}</DongThongTin>
          {tsHienThi.gioVaoDeXuat && <DongThongTin nhan="Giờ vào">{tsHienThi.gioVaoDeXuat}</DongThongTin>}
          {tsHienThi.gioRaDeXuat && <DongThongTin nhan="Giờ ra">{tsHienThi.gioRaDeXuat}</DongThongTin>}
          <DongThongTin nhan="Lý do">{tsHienThi.lyDoGiaiTrinh}</DongThongTin>
        </>
      )}
      {!dangSua && laNghiPhep && banNhap.soNgayNghi === 0 && trangThai === 'CHO_XAC_NHAN' && (
        <div className="loiXemTruoc">
          Khoảng ngày chọn rơi vào cuối tuần hoặc ngày lễ (0 ngày làm việc). Hãy bấm Chỉnh sửa ngay trên thẻ hoặc mở form.
        </div>
      )}
      {trangThai === 'DA_TAO' && ketQua?.maDon && <DongThongTin nhan="Mã đơn">{ketQua.maDon}</DongThongTin>}
      {trangThai === 'LOI' && ketQua?.loi && <div className="loiXemTruoc">{ketQua.loi}</div>}
      {loi && !(trangThai === 'LOI' && ketQua?.loi === loi) && <div className="loiXemTruoc">{loi}</div>}
      <div className="thaoTacXemTruoc">
        {trangThai === 'CHO_XAC_NHAN' && (
          <>
            <NutBam bieuTuong={Check} onClick={xacNhanGui} disabled={dangXuLy || (!dangSua && laNghiPhep && banNhap.soNgayNghi === 0)}>
              Xác nhận gửi
            </NutBam>
            {dangSua ? (
              <NutBam
                bienThe="phu"
                onClick={() => {
                  setDangSua(false);
                  setLoi('');
                }}
                disabled={dangXuLy}
              >
                Hủy sửa
              </NutBam>
            ) : (
              <NutBam bieuTuong={Pencil} bienThe="phu" onClick={moSua} disabled={dangXuLy}>
                Chỉnh sửa
              </NutBam>
            )}
            <NutBam bieuTuong={X} bienThe="phu" onClick={thucHienHuy} disabled={dangXuLy}>
              Hủy
            </NutBam>
          </>
        )}
        {['DA_TAO', 'KHONG_RO'].includes(trangThai) ? (
          <Link className="lienKetXemTruoc" to={laNghiPhep ? '/nghiPhep' : '/chamCong/dieuChinh'}>
            Xem đơn của tôi
          </Link>
        ) : (
          // Mở form tạo đơn (?tao=1) và điền sẵn tham số AI đã soạn (giữ phần đang sửa dở nếu có)
          <Link
            className="lienKetXemTruoc"
            to={laNghiPhep ? '/nghiPhep?tao=1' : '/chamCong/dieuChinh?tao=1'}
            state={{ mauDon: dangSua && banSua ? { ...thamSo, ...banSua } : thamSo }}
          >
            Tự tạo bằng form
          </Link>
        )}
      </div>
    </div>
  );
}

export default TheXemTruocDon;

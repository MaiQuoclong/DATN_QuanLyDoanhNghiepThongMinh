import { useCallback, useEffect, useState } from 'react';
import goiApi from '../../services/goiApi';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import BangDuLieu from '../../components/BangDuLieu';
import PhanTrang from '../../components/PhanTrang';
import { dinhDangThoiGian, locThamSo } from '../../utils/dinhDang';

// M2: Ánh xạ mã hành động nhật ký sang nhãn tiếng Việt dễ tra cứu
const NHAN_HANH_DONG = {
  DANG_NHAP: 'Đăng nhập',
  DANG_NHAP_THAT_BAI: 'Đăng nhập thất bại',
  DANG_XUAT: 'Đăng xuất',
  DOI_MAT_KHAU: 'Đổi mật khẩu',
  TAO_TAI_KHOAN: 'Tạo tài khoản',
  SUA_TAI_KHOAN: 'Sửa tài khoản',
  PHAN_QUYEN: 'Phân quyền vai trò',
  KHOA_TAI_KHOAN: 'Khóa tài khoản',
  MO_KHOA_TAI_KHOAN: 'Mở khóa tài khoản',
  CAP_MAT_KHAU_TAM: 'Cấp mật khẩu tạm',
  THEM_NHAN_VIEN: 'Thêm nhân viên',
  SUA_NHAN_VIEN: 'Sửa hồ sơ nhân viên',
  DOI_TRANG_THAI_LAM_VIEC: 'Đổi trạng thái làm việc',
  DIEU_CHUYEN_NHAN_VIEN: 'Điều chuyển nhân viên',
  THEM_HOP_DONG: 'Lập hợp đồng',
  GIA_HAN_HOP_DONG: 'Gia hạn hợp đồng',
  DIEU_CHINH_HOP_DONG: 'Điều chỉnh hợp đồng',
  CHAM_DUT_HOP_DONG: 'Chấm dứt hợp đồng',
  BO_NHIEM_TRUONG_BO_PHAN: 'Bổ nhiệm trưởng bộ phận',
  MIEN_NHIEM_TRUONG_BO_PHAN: 'Miễn nhiệm trưởng bộ phận',
  CHOT_CONG_THANG: 'Chốt công tháng',
  MO_CHOT_CONG_THANG: 'Mở chốt công tháng',
  XU_LY_THIEU_CHECK_OUT: 'Xử lý thiếu check-out',
  DUYET_OT: 'Duyệt tăng ca (OT)',
  TU_CHOI_OT: 'Từ chối tăng ca (OT)',
  DUYET_DIEU_CHINH_CONG: 'Duyệt điều chỉnh công',
  HUY_DIEU_CHINH_CONG: 'Hủy điều chỉnh công',
  DUYET_DON_NGHI_PHEP: 'Duyệt đơn nghỉ phép',
  TU_CHOI_DON_NGHI_PHEP: 'Từ chối đơn nghỉ phép',
  HUY_DON_NGHI_PHEP_DA_DUYET: 'Hủy đơn nghỉ đã duyệt',
  LAP_BANG_LUONG: 'Lập bảng lương',
  TINH_LAI_BANG_LUONG: 'Tính lại bảng lương',
  GUI_DUYET_BANG_LUONG: 'Gửi duyệt bảng lương',
  DUYET_BANG_LUONG: 'Duyệt bảng lương',
  TRA_LAI_BANG_LUONG: 'Trả lại bảng lương',
  SUA_PHIEU_LUONG: 'Sửa phiếu lương',
  NGHIEM_THU_KPI: 'Nghiệm thu KPI',
  KY_QUYET_DINH_KTKL: 'Ký quyết định KTKL',
  LAP_QUYET_DINH_KTKL: 'Lập quyết định KTKL',
  HUY_QUYET_DINH_KTKL: 'Hủy quyết định KTKL',
  AI_TAO_DON: 'AI tạo đơn',
  AI_TEXT_TO_SQL: 'AI báo cáo dữ liệu',
};

const COT = [
  { khoa: 'thoiGianTao', tieuDe: 'Thời gian', hienThi: (d) => dinhDangThoiGian(d.thoiGianTao) },
  { khoa: 'tenDangNhap', tieuDe: 'Tài khoản', hienThi: (d) => d.tenDangNhap ?? '—' },
  {
    khoa: 'hanhDong',
    tieuDe: 'Hành động',
    hienThi: (d) => (NHAN_HANH_DONG[d.hanhDong] ? `${NHAN_HANH_DONG[d.hanhDong]} (${d.hanhDong})` : d.hanhDong),
  },
  { khoa: 'chiTiet', tieuDe: 'Chi tiết', sapXep: false, hienThi: (d) => d.chiTiet ?? '—' },
  { khoa: 'diaChiIP', tieuDe: 'IP' },
];

// Nhật ký hệ thống (Admin, giamDoc): lọc theo hành động, tài khoản và khoảng ngày
function TrangNhatKy() {
  const { nguoiDung } = useXacThuc();
  const laAdmin = nguoiDung?.vaiTro?.includes('Admin');
  const [loc, setLoc] = useState({ hanhDong: '', nguoiDungId: '', tuNgay: '', denNgay: '' });
  const [dsTaiKhoan, setDsTaiKhoan] = useState([]);
  const [trang, setTrang] = useState(1);
  const [ketQua, setKetQua] = useState(null);
  const [loi, setLoi] = useState('');

  useEffect(() => {
    if (!laAdmin) return;
    goiApi
      .get('/nguoiDung', { params: { trang: 1, kichThuoc: 200 } })
      .then((kq) => setDsTaiKhoan(kq.data?.items ?? []))
      .catch(() => {});
  }, [laAdmin]);

  const tai = useCallback(() => {
    goiApi
      .get('/nhatKyHeThong', { params: locThamSo({ ...loc, hanhDong: loc.hanhDong.trim().toUpperCase(), trang, kichThuoc: 50 }) })
      .then((kq) => {
        setKetQua(kq.data);
        setLoi('');
      })
      .catch((e) => setLoi(e.message));
  }, [loc, trang]);

  useEffect(() => {
    const hen = setTimeout(tai, 300);
    return () => clearTimeout(hen);
  }, [tai]);

  const doi = (khoa) => (e) => {
    setLoc((cu) => ({ ...cu, [khoa]: e.target.value }));
    setTrang(1);
  };

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Nhật ký hệ thống</h1>
          <div className="chuPhu">Tổng {ketQua?.phanTrang.tongSo ?? 0} bản ghi, mới nhất trước</div>
        </div>
      </div>
      <div className="thanhLoc">
        <select className="oLoc" value={loc.hanhDong} onChange={doi('hanhDong')} title="Lọc theo hành động">
          <option value="">Tất cả hành động</option>
          {Object.entries(NHAN_HANH_DONG).map(([ma, nhan]) => (
            <option key={ma} value={ma}>
              {nhan} ({ma})
            </option>
          ))}
        </select>
        {laAdmin && dsTaiKhoan.length > 0 && (
          <select className="oLoc" value={loc.nguoiDungId} onChange={doi('nguoiDungId')} title="Lọc theo tài khoản">
            <option value="">Tất cả tài khoản</option>
            {dsTaiKhoan.map((tk) => (
              <option key={tk.nguoiDungId} value={String(tk.nguoiDungId)}>
                {tk.tenDangNhap}
                {tk.hoVaTen ? ` — ${tk.hoVaTen}` : ''}
              </option>
            ))}
          </select>
        )}
        <input type="date" className="oLoc" value={loc.tuNgay} onChange={doi('tuNgay')} title="Từ ngày" />
        <input type="date" className="oLoc" value={loc.denNgay} onChange={doi('denNgay')} title="Đến ngày" />
      </div>
      {loi && <div className="thongBao loi">{loi}</div>}
      <BangDuLieu cot={COT} duLieu={ketQua?.items ?? []} thongBaoRong="Không có bản ghi" />
      <PhanTrang phanTrang={ketQua?.phanTrang} onDoiTrang={setTrang} />
    </div>
  );
}

export default TrangNhatKy;

import { useEffect, useState } from 'react';
import goiApi from '../../services/goiApi';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import BangDuLieu from '../../components/BangDuLieu';
import HopThoai from '../../components/HopThoai';
import ChiTietPhieuLuong from '../../components/luong/ChiTietPhieuLuong';
import { dinhDangTien, namHienTai as layNamHienTai } from '../../utils/dinhDang';
import ThongBaoLoi from '../../components/ThongBaoLoi';

const namHienTai = layNamHienTai();

// Tab Phiếu lương (mọi vai trò): phiếu của chính mình, chỉ hiện khi bảng lương đã được giám đốc duyệt
function TrangPhieuLuong() {
  const { nguoiDung } = useXacThuc();
  const coHoSo = Boolean(nguoiDung?.nhanVienId);
  const [nam, setNam] = useState(namHienTai);
  const [dsPhieu, setDsPhieu] = useState([]);
  const [loi, setLoi] = useState('');
  // Tăng để chạy lại lần tải (nút "Thử lại" khi lỗi tải)
  const [khoaTaiLai, setKhoaTaiLai] = useState(0);
  const taiLai = () => setKhoaTaiLai((n) => n + 1);
  const [dangXem, setDangXem] = useState(null);

  useEffect(() => {
    if (!coHoSo) return;
    let daHuy = false;
    goiApi
      .get('/phieuLuong/cuaToi', { params: { nam } })
      .then((kq) => {
        if (daHuy) return;
        setDsPhieu(kq.data);
        setLoi('');
      })
      .catch((e) => {
        if (daHuy) return;
        // Bỏ phiếu của năm trước để không hiện số liệu sai nhãn năm
        setDsPhieu([]);
        setLoi(e.message);
      });
    return () => {
      daHuy = true;
    };
  }, [coHoSo, nam, khoaTaiLai]);

  const dangXemId = dangXem?.id;
  const daCoChiTietCong = Boolean(dangXem?.chiTietCong);
  useEffect(() => {
    if (!dangXemId || daCoChiTietCong) return;
    let daHuy = false;
    goiApi
      .get(`/phieuLuong/${dangXemId}`)
      .then((kq) => {
        if (!daHuy && kq.data) setDangXem((cu) => (cu?.id === dangXemId ? { ...cu, ...kq.data } : cu));
      })
      .catch(() => {});
    return () => {
      daHuy = true;
    };
  }, [dangXemId, daCoChiTietCong]);

  if (!coHoSo) return <div className="thongBao canhBao">Tài khoản này chưa liên kết hồ sơ nhân viên.</div>;

  const cot = [
    { khoa: 'thang', tieuDe: 'Kỳ lương', hienThi: (d) => `Tháng ${String(d.thang).padStart(2, '0')}/${d.nam}` },
    { khoa: 'soNgayCongThucTe', tieuDe: 'Ngày công', canPhai: true, hienThi: (d) => `${d.soNgayCongThucTe}/${d.ngayCongChuan}` },
    { khoa: 'tongThuNhap', tieuDe: 'Tổng thu nhập', canPhai: true, hienThi: (d) => dinhDangTien(d.tongThuNhap) },
    { khoa: 'khauTruBaoHiem', tieuDe: 'Bảo hiểm', canPhai: true, hienThi: (d) => dinhDangTien(d.khauTruBaoHiem) },
    { khoa: 'khauTruThueTNCN', tieuDe: 'Thuế TNCN', canPhai: true, hienThi: (d) => dinhDangTien(d.khauTruThueTNCN) },
    { khoa: 'thucLinh', tieuDe: 'Thực lĩnh', canPhai: true, hienThi: (d) => <strong>{dinhDangTien(d.thucLinh)}</strong> },
  ];

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Phiếu lương của tôi</h1>
          <div className="chuPhu">Chỉ hiển thị kỳ lương đã được Ban Giám đốc duyệt · bấm một dòng để xem chi tiết</div>
        </div>
        <label className="truongForm">
          Năm
          <select value={nam} onChange={(e) => setNam(Number(e.target.value))}>
            {[namHienTai - 2, namHienTai - 1, namHienTai].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ThongBaoLoi loi={loi} onThuLai={dsPhieu.length === 0 ? taiLai : undefined} />
      <BangDuLieu cot={cot} duLieu={dsPhieu} onHanhDong={setDangXem} thongBaoRong={`Chưa có phiếu lương năm ${nam}`} />

      {dangXem && (
        <HopThoai tieuDe={`Phiếu lương tháng ${String(dangXem.thang).padStart(2, '0')}/${dangXem.nam}`} onDong={() => setDangXem(null)}>
          <div className="chuPhu" style={{ marginBottom: 12 }}>
            {dangXem.hoVaTen} ({dangXem.maNhanVien}) · {dangXem.tenChucDanh} · {dangXem.tenPhongBan}
          </div>
          <ChiTietPhieuLuong phieu={dangXem} />
        </HopThoai>
      )}
    </div>
  );
}

export default TrangPhieuLuong;

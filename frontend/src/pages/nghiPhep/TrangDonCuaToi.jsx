import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import goiApi from '../../services/goiApi';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import useThongBao from '../../hooks/useThongBao';
import useMoKhiCoThamSo from '../../hooks/useMoKhiCoThamSo';
import NutBam from '../../components/NutBam';
import TheThongKe from '../../components/TheThongKe';
import DanhSachDon from '../../components/nghiPhep/DanhSachDon';
import HopThoaiTaoDon from '../../components/nghiPhep/HopThoaiTaoDon';
import ThongBaoLoi from '../../components/ThongBaoLoi';

// Đơn của tôi: quỹ phép năm nay + danh sách đơn, tạo / hủy đơn
function TrangDonCuaToi() {
  const { nguoiDung } = useXacThuc();
  const coHoSo = Boolean(nguoiDung?.nhanVienId);
  const [quy, setQuy] = useState(null);
  const { loi, thongBao, baoLoi, baoThanhCong } = useThongBao();
  const [dangTao, setDangTao] = useState(false);
  const [mauDon, setMauDon] = useState(null);
  const [lamMoi, setLamMoi] = useState(0);
  useMoKhiCoThamSo(
    useCallback((trangThaiDieuHuong) => {
      setMauDon(trangThaiDieuHuong?.mauDon ?? null);
      setDangTao(true);
    }, []),
    coHoSo,
  );

  const taiQuy = useCallback(() => {
    if (!coHoSo) return;
    goiApi
      .get('/quyPhep/cuaToi')
      .then((kq) => {
        setQuy(kq.data);
        baoLoi('');
      })
      .catch((e) => baoLoi(e.message));
  }, [coHoSo, baoLoi]);
  useEffect(taiQuy, [taiQuy]);

  if (!coHoSo) return <div className="thongBao canhBao">Tài khoản này chưa liên kết hồ sơ nhân viên.</div>;

  const coQuy = quy?.quy;
  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Đơn nghỉ phép của tôi</h1>
          <div className="chuPhu">Đơn được gửi tới trưởng bộ phận theo chuỗi duyệt; nghỉ dài ngày chuyển Ban Giám đốc</div>
        </div>
        <NutBam
          bieuTuong={Plus}
          onClick={() => {
            setMauDon(null);
            setDangTao(true);
          }}
        >
          Tạo đơn
        </NutBam>
      </div>

      <ThongBaoLoi loi={loi} onThuLai={quy === null ? taiQuy : undefined} />
      {thongBao && <div className="thongBao thanhCong">{thongBao}</div>}
      <div className="luoiThe" style={{ marginBottom: 16 }}>
        <TheThongKe
          tieuDe={`Quỹ phép năm ${quy?.nam ?? ''}`}
          giaTri={coQuy ? quy.quy.tongSoNgayPhep : '—'}
          moTa={coQuy ? 'ngày' : 'Chưa được cấp, liên hệ phòng Nhân sự'}
          trangThai={coQuy ? undefined : 'canhBao'}
        />
        <TheThongKe tieuDe="Đã nghỉ" giaTri={coQuy ? quy.quy.soNgayDaNghi : '—'} moTa="ngày (đơn đã duyệt)" />
        <TheThongKe
          tieuDe="Đang chờ duyệt"
          giaTri={quy?.soNgayChoDuyet ?? '—'}
          moTa="ngày đã giữ chỗ trong quỹ"
          trangThai={quy?.soNgayChoDuyet ? 'canhBao' : undefined}
        />
        <TheThongKe
          tieuDe="Còn lại"
          giaTri={coQuy ? quy.soNgayConLai : '—'}
          moTa="ngày có thể xin thêm"
          trangThai={!coQuy ? undefined : quy.soNgayConLai <= 0 ? 'loi' : 'thanhCong'}
        />
      </div>
      {quy?.hanMucTheoLoai?.length > 0 && (
        <div className="luoiThe" style={{ marginBottom: 16 }}>
          {quy.hanMucTheoLoai.map((h) => (
            <TheThongKe
              key={h.loaiNghiPhepId}
              tieuDe={`${h.tenLoai} năm ${quy.nam}`}
              giaTri={`${h.soNgayConLai}/${h.mucNam}`}
              moTa={`ngày còn lại (đã duyệt ${h.soNgayDaDuyet}, chờ duyệt ${h.soNgayChoDuyet})${
                h.thamNienNam !== null ? ` · thâm niên ${h.thamNienNam} năm` : ''
              }`}
              trangThai={h.soNgayConLai <= 0 ? 'loi' : undefined}
            />
          ))}
        </div>
      )}

      <DanhSachDon cheDo="cuaToi" lamMoi={lamMoi} onDaXuLy={taiQuy} />

      {dangTao && (
        <HopThoaiTaoDon
          quy={quy}
          mauDon={mauDon}
          onDong={() => setDangTao(false)}
          onDaGui={(kq) => {
            setDangTao(false);
            baoThanhCong(kq.message);
            setLamMoi((n) => n + 1);
            taiQuy();
          }}
        />
      )}
    </div>
  );
}

export default TrangDonCuaToi;

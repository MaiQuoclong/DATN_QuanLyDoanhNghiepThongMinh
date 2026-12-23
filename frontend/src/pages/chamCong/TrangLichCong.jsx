import { useCallback, useEffect, useState } from 'react';
import { LogIn, LogOut, FilePen } from 'lucide-react';
import goiApi from '../../services/goiApi';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import useThongBao from '../../hooks/useThongBao';
import NutBam from '../../components/NutBam';
import TheThongKe from '../../components/TheThongKe';
import BangCongNgay from '../../components/chamCong/BangCongNgay';
import { ChuThichThoiGian } from '../../components/chamCong/ThanhThoiGianCong';
import HopThoaiDieuChinhCong from '../../components/chamCong/HopThoaiDieuChinhCong';
import { dinhDangGio, dinhDangNgay, dinhDangThoiGian, layThu, thangHienTai } from '../../utils/dinhDang';
import ThongBaoLoi from '../../components/ThongBaoLoi';

// Thẻ chấm công hôm nay: giờ do máy chủ ghi nhận, trình duyệt chỉ gửi lệnh
function TheChamCongHomNay({ homNay, onDaChamCong }) {
  const [dangGui, setDangGui] = useState(false);
  const [thongBao, setThongBao] = useState(null);
  const banGhi = homNay?.banGhi;
  const caQuaDem = homNay?.caQuaDemChuaChot;

  const cham = async (loai) => {
    if (dangGui) return;
    setDangGui(true);
    setThongBao(null);
    try {
      const kq = await goiApi.post(`/chamCong/${loai}`);
      setThongBao({ loai: 'thanhCong', noiDung: kq.data?.canhBao || kq.message });
      onDaChamCong();
    } catch (loi) {
      setThongBao({ loai: 'loi', noiDung: loi.message });
    } finally {
      setDangGui(false);
    }
  };

  if (!homNay) return null;
  return (
    <div className="the theNoiDung">
      <div className="dauThe">
        <h3>
          Hôm nay · {layThu(homNay.ngay)}, {dinhDangNgay(homNay.ngay)}
        </h3>
        <span className="chuPhu">
          Ca {dinhDangGio(homNay.thamSo.gioVaoCa)} - {dinhDangGio(homNay.thamSo.gioRaCa)}, nghỉ trưa{' '}
          {dinhDangGio(homNay.thamSo.batDauNghiTrua)} - {dinhDangGio(homNay.thamSo.ketThucNghiTrua)}
        </span>
      </div>
      {thongBao && <div className={`thongBao ${thongBao.loai}`}>{thongBao.noiDung}</div>}
      <div className="dauTrangNghiepVu" style={{ marginBottom: 0, alignItems: 'center' }}>
        <div className="luoiThongTin" style={{ flex: 1 }}>
          <div className="oThongTin">
            <span>Giờ vào</span>
            <strong>{dinhDangGio(banGhi?.gioVao)}</strong>
          </div>
          <div className="oThongTin">
            <span>Giờ ra</span>
            <strong>{dinhDangGio(banGhi?.gioRa)}</strong>
          </div>
          <div className="oThongTin">
            <span>Giờ công</span>
            <strong>{banGhi?.gioRa ? banGhi.soGioLamThucTe : '—'}</strong>
          </div>
          <div className="oThongTin">
            <span>Tăng ca</span>
            <strong>{banGhi?.gioRa ? banGhi.soGioLamThemOT : '—'}</strong>
          </div>
        </div>
        <div className="hangNutPhai">
          {!banGhi && caQuaDem && (
            <NutBam bieuTuong={LogOut} bienThe="vang" disabled={dangGui} onClick={() => cham('checkOut')}>
              Chốt ca hôm qua ({dinhDangGio(caQuaDem.gioVao)})
            </NutBam>
          )}
          {!banGhi && (
            <NutBam bieuTuong={LogIn} disabled={dangGui} onClick={() => cham('checkIn')}>
              Check-in
            </NutBam>
          )}
          {banGhi && !banGhi.gioRa && (
            <NutBam bieuTuong={LogOut} bienThe="vang" disabled={dangGui} onClick={() => cham('checkOut')}>
              Check-out
            </NutBam>
          )}
          {banGhi?.gioRa && <span className="chuPhu">Đã hoàn thành chấm công hôm nay</span>}
        </div>
      </div>
    </div>
  );
}

// Lịch công của tôi (mọi vai trò có hồ sơ nhân viên)
function TrangLichCong() {
  const { nguoiDung } = useXacThuc();
  const coHoSo = Boolean(nguoiDung?.nhanVienId);
  const [thang, setThang] = useState(thangHienTai());
  const [homNay, setHomNay] = useState(null);
  const [cong, setCong] = useState(null);
  const { loi, thongBao, baoLoi, baoThanhCong } = useThongBao();
  const [ngayDieuChinh, setNgayDieuChinh] = useState(null);

  // Tải song song 2 nguồn; gộp lỗi để request thành công không xóa mất lỗi của request kia
  // conHieuLuc: bỏ qua phản hồi cũ khi đã đổi tháng (response về không theo thứ tự)
  const tai = useCallback(
    (conHieuLuc = () => true) => {
      if (!coHoSo) return;
      Promise.allSettled([goiApi.get('/chamCong/homNay'), goiApi.get('/chamCong/cuaToi', { params: { thang } })]).then(
        ([kqHomNay, kqCong]) => {
          if (!conHieuLuc()) return;
          if (kqHomNay.status === 'fulfilled') setHomNay(kqHomNay.value.data);
          // Lỗi thì bỏ dữ liệu tháng trước để không hiện số liệu sai nhãn tháng
          setCong(kqCong.status === 'fulfilled' ? kqCong.value.data : null);
          const cacLoi = [kqHomNay, kqCong].filter((kq) => kq.status === 'rejected').map((kq) => kq.reason?.message ?? 'Có lỗi xảy ra');
          baoLoi([...new Set(cacLoi)].join('. '));
        },
      );
    },
    [coHoSo, thang, baoLoi],
  );

  useEffect(() => {
    let daHuy = false;
    tai(() => !daHuy);
    return () => {
      daHuy = true;
    };
  }, [tai]);

  if (!coHoSo) return <div className="thongBao canhBao">Tài khoản này chưa liên kết hồ sơ nhân viên.</div>;

  const tongHop = cong?.tongHop;
  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Lịch công của tôi</h1>
          <div className="chuPhu">Sai giờ hoặc quên chấm công? Bấm ··· ở ngày đó để gửi yêu cầu điều chỉnh</div>
        </div>
        <div className="hangNutPhai">
          <label className="truongForm">
            Tháng
            <input type="month" value={thang} max={thangHienTai()} onChange={(e) => e.target.value && setThang(e.target.value)} />
          </label>
          <NutBam bieuTuong={FilePen} bienThe="phu" disabled={cong?.daChot} onClick={() => setNgayDieuChinh('')}>
            Gửi điều chỉnh
          </NutBam>
        </div>
      </div>

      <ThongBaoLoi loi={loi} onThuLai={cong === null ? () => tai() : undefined} />
      {thongBao && <div className="thongBao thanhCong">{thongBao}</div>}
      {thang === thangHienTai() && <TheChamCongHomNay homNay={homNay} onDaChamCong={tai} />}
      {cong?.daChot && (
        <div className="thongBao canhBao">Công tháng đã chốt lúc {dinhDangThoiGian(cong.chot.thoiGianChot)}, không thể gửi điều chỉnh.</div>
      )}

      {tongHop && (
        <div className="luoiThe" style={{ marginBottom: 16 }}>
          <TheThongKe
            tieuDe="Ngày có chấm công"
            giaTri={`${tongHop.soNgayChamCong}/${cong.soNgayCongChuan}`}
            moTa="So với ngày công chuẩn (T2 - T6)"
          />
          <TheThongKe
            tieuDe="Tổng giờ công"
            giaTri={tongHop.tongGioLamThucTe}
            moTa={`Tăng ca ${tongHop.tongGioLamThem} giờ`}
            trangThai="thanhCong"
          />
          <TheThongKe
            tieuDe="Đi muộn / Về sớm"
            giaTri={`${tongHop.soLanDiMuon} / ${tongHop.soLanVeSom}`}
            moTa={tongHop.soLanDiMuon + tongHop.soLanVeSom ? 'Cần chú ý giờ giấc' : 'Đúng giờ'}
            trangThai={tongHop.soLanDiMuon + tongHop.soLanVeSom ? 'canhBao' : 'thanhCong'}
          />
          <TheThongKe
            tieuDe="Thiếu check-out"
            giaTri={tongHop.soNgayThieuCheckOut}
            moTa={tongHop.soNgayThieuCheckOut ? 'Gửi điều chỉnh để được tính công' : 'Không có'}
            trangThai={tongHop.soNgayThieuCheckOut ? 'loi' : 'thanhCong'}
          />
        </div>
      )}

      <div style={{ marginBottom: 8 }}>
        <ChuThichThoiGian />
      </div>
      <BangCongNgay
        items={cong?.items ?? []}
        ca={homNay?.thamSo}
        onHanhDong={cong?.daChot ? undefined : (d) => setNgayDieuChinh(d.ngayChamCong)}
      />

      {ngayDieuChinh !== null && (
        <HopThoaiDieuChinhCong
          ngay={ngayDieuChinh}
          onDong={() => setNgayDieuChinh(null)}
          onDaGui={(yc) => {
            setNgayDieuChinh(null);
            baoThanhCong(`Đã gửi yêu cầu điều chỉnh ngày ${dinhDangNgay(yc.ngayCanDieuChinh)}, chờ duyệt`);
          }}
        />
      )}
    </div>
  );
}

export default TrangLichCong;

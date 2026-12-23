import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import goiApi from '../../services/goiApi';
import useThongBao from '../../hooks/useThongBao';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import { useViecCanChuYChung } from '../../context/NguCanhViecCanChuY';
import BangDuLieu from '../../components/BangDuLieu';
import ChipTrangThai from '../../components/ChipTrangThai';
import HopThoaiBieuMau from '../../components/HopThoaiBieuMau';
import HopThoaiXacNhan from '../../components/HopThoaiXacNhan';
import NutBam from '../../components/NutBam';
import { dinhDangNgay } from '../../utils/dinhDang';
import ThongBaoLoi from '../../components/ThongBaoLoi';

const TRUONG_KY = [
  { ten: 'tenKyDanhGia', nhan: 'Tên kỳ', batBuoc: true, rongHet: true, goiY: 'VD: KPI Quý 1/2027' },
  { ten: 'ngayBatDau', nhan: 'Ngày bắt đầu', kieu: 'date', batBuoc: true },
  { ten: 'ngayKetThuc', nhan: 'Ngày kết thúc', kieu: 'date', batBuoc: true },
];

// Tab Kỳ đánh giá: HR mở / sửa / đóng / mở lại / xóa kỳ chưa có phiếu; giamDoc, quanLy xem
function TrangKyDanhGia() {
  const { nguoiDung } = useXacThuc();
  const { taiLai: taiLaiViecCanChuY } = useViecCanChuYChung();
  const laHR = nguoiDung.vaiTro.includes('HR');
  const [ds, setDs] = useState([]);
  const [dangTai, setDangTai] = useState(true);
  const { loi, thongBao, baoLoi, baoThanhCong } = useThongBao();
  const [dangThem, setDangThem] = useState(false);
  const [dangSua, setDangSua] = useState(null);
  const [xacNhan, setXacNhan] = useState(null); // { loai: 'dong' | 'xoa', ky }

  const tai = useCallback(() => {
    goiApi
      .get('/kyDanhGiaKPI')
      .then((kq) => {
        setDs(kq.data);
        baoLoi('');
      })
      .catch((e) => baoLoi(e.message))
      .finally(() => setDangTai(false));
  }, [baoLoi]);
  useEffect(tai, [tai]);

  const [dangXuLy, setDangXuLy] = useState(false);

  const hanhDong = async (duongDan, phuongThuc = 'post') => {
    if (dangXuLy) return;
    setDangXuLy(true);
    try {
      const kq = await goiApi[phuongThuc](duongDan);
      setDangSua(null);
      baoThanhCong(kq.message);
      tai();
      taiLaiViecCanChuY?.();
    } catch (e) {
      setDangSua(null);
      baoLoi(e.message);
    } finally {
      setDangXuLy(false);
    }
  };

  const cot = [
    { khoa: 'tenKyDanhGia', tieuDe: 'Kỳ đánh giá' },
    { khoa: 'ngayBatDau', tieuDe: 'Bắt đầu', hienThi: (d) => dinhDangNgay(d.ngayBatDau) },
    { khoa: 'ngayKetThuc', tieuDe: 'Kết thúc', hienThi: (d) => dinhDangNgay(d.ngayKetThuc) },
    { khoa: 'soPhieu', tieuDe: 'Tổng phiếu', canPhai: true },
    {
      khoa: 'soPhieuBanNhap',
      tieuDe: 'Chưa gửi (Nháp)',
      canPhai: true,
      hienThi: (d) => Math.max(0, (d.soPhieu ?? 0) - (d.soPhieuChoDuyet ?? 0) - (d.soPhieuDaDuyet ?? 0)),
    },
    { khoa: 'soPhieuChoDuyet', tieuDe: 'Chờ nghiệm thu', canPhai: true },
    { khoa: 'soPhieuDaDuyet', tieuDe: 'Đã nghiệm thu', canPhai: true },
    { khoa: 'trangThai', tieuDe: 'Trạng thái', hienThi: (d) => <ChipTrangThai trangThai={d.trangThai} /> },
  ];

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Kỳ đánh giá KPI</h1>
          <div className="chuPhu">Chỉ kỳ đang mở mới tạo phiếu, tự chấm, nghiệm thu được · đóng kỳ khi không còn phiếu chờ nghiệm thu</div>
        </div>
        {laHR && (
          <NutBam bieuTuong={Plus} onClick={() => setDangThem(true)}>
            Mở kỳ mới
          </NutBam>
        )}
      </div>
      <ThongBaoLoi loi={loi} onThuLai={!dangTai && ds.length === 0 ? tai : undefined} />
      {thongBao && <div className="thongBao thanhCong">{thongBao}</div>}
      <BangDuLieu
        dangTai={dangTai}
        cot={cot}
        duLieu={ds}
        onHanhDong={
          laHR
            ? (d) => {
                baoLoi('');
                setDangSua(d);
              }
            : undefined
        }
        thongBaoRong="Chưa có kỳ đánh giá"
      />

      {dangThem && (
        <HopThoaiBieuMau
          tieuDe="Mở kỳ đánh giá"
          truong={TRUONG_KY}
          nhanNutGui="Mở kỳ"
          onGui={async (g) => {
            const kq = await goiApi.post('/kyDanhGiaKPI', g);
            setDangThem(false);
            baoThanhCong(kq.message);
            tai();
          }}
          onDong={() => setDangThem(false)}
        />
      )}
      {dangSua && dangSua.trangThai === 'DANG_MO' && (
        <HopThoaiBieuMau
          tieuDe={`Sửa kỳ ${dangSua.tenKyDanhGia}`}
          moTa={
            <>
              <button type="button" className="lienKet" onClick={() => setXacNhan({ loai: 'dong', ky: dangSua })}>
                Đóng kỳ
              </button>
              {!dangSua.soPhieu && (
                <>
                  {' · '}
                  <button type="button" className="lienKet" onClick={() => setXacNhan({ loai: 'xoa', ky: dangSua })}>
                    Xóa kỳ
                  </button>
                </>
              )}
            </>
          }
          truong={TRUONG_KY}
          giaTriBanDau={{ tenKyDanhGia: dangSua.tenKyDanhGia, ngayBatDau: dangSua.ngayBatDau, ngayKetThuc: dangSua.ngayKetThuc }}
          onGui={async (g) => {
            const body = Object.fromEntries(Object.entries(g).filter(([k, v]) => v !== dangSua[k]));
            if (!Object.keys(body).length) throw new Error('Không có thông tin nào thay đổi');
            const kq = await goiApi.patch(`/kyDanhGiaKPI/${dangSua.id}`, body);
            setDangSua(null);
            baoThanhCong(kq.message);
            tai();
          }}
          onDong={() => setDangSua(null)}
        />
      )}
      {dangSua && dangSua.trangThai === 'DA_DONG' && (
        <HopThoaiBieuMau
          tieuDe={`Mở lại kỳ ${dangSua.tenKyDanhGia}`}
          moTa="Kỳ đã đóng. Mở lại để tiếp tục chấm hoặc sửa phiếu."
          truong={[]}
          nhanNutGui="Mở lại kỳ"
          onGui={() => hanhDong(`/kyDanhGiaKPI/${dangSua.id}/moLai`)}
          onDong={() => setDangSua(null)}
        />
      )}
      {xacNhan && (
        <HopThoaiXacNhan
          tieuDe={xacNhan.loai === 'dong' ? `Đóng kỳ ${xacNhan.ky.tenKyDanhGia}` : `Xóa kỳ ${xacNhan.ky.tenKyDanhGia}`}
          noiDung={
            xacNhan.loai === 'dong'
              ? (() => {
                  const soNhap = Math.max(
                    0,
                    (xacNhan.ky.soPhieu ?? 0) - (xacNhan.ky.soPhieuChoDuyet ?? 0) - (xacNhan.ky.soPhieuDaDuyet ?? 0),
                  );
                  return soNhap > 0
                    ? `Còn ${soNhap} phiếu đang ở trạng thái Bản nháp chưa gửi. Khi đóng kỳ, các phiếu nháp này sẽ bị khóa và không tính thưởng KPI. Bạn có chắc chắn muốn đóng kỳ?`
                    : `Xác nhận đóng kỳ đánh giá ${xacNhan.ky.tenKyDanhGia}?`;
                })()
              : `Xác nhận xóa kỳ đánh giá ${xacNhan.ky.tenKyDanhGia}? Thao tác không thể hoàn tác.`
          }
          nhanXacNhan={xacNhan.loai === 'dong' ? 'Đóng kỳ' : 'Xóa kỳ'}
          onXacNhan={async () => {
            const { loai, ky } = xacNhan;
            setXacNhan(null);
            await hanhDong(loai === 'dong' ? `/kyDanhGiaKPI/${ky.id}/dong` : `/kyDanhGiaKPI/${ky.id}`, loai === 'dong' ? 'post' : 'delete');
          }}
          onDong={() => setXacNhan(null)}
        />
      )}
    </div>
  );
}

export default TrangKyDanhGia;

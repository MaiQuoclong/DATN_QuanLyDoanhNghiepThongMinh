import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import goiApi from '../../services/goiApi';
import useThongBao from '../../hooks/useThongBao';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import { useViecCanChuYChung } from '../../context/NguCanhViecCanChuY';
import BangDuLieu from '../../components/BangDuLieu';
import ChipTrangThai from '../../components/ChipTrangThai';
import HopThoai from '../../components/HopThoai';
import HopThoaiBieuMau from '../../components/HopThoaiBieuMau';
import NutBam from '../../components/NutBam';
import PhanTrang from '../../components/PhanTrang';
import ThanhLoc from '../../components/ThanhLoc';
import TheThongKe from '../../components/TheThongKe';
import useBangLuongTheoThang, { thongDiepThangLuong } from '../../hooks/useBangLuongTheoThang';
import { dinhDangNgay, dinhDangTien, locThamSo, namHienTai, ngayHomNay, thanhLuaChon } from '../../utils/dinhDang';
import ThongBaoLoi from '../../components/ThongBaoLoi';

export const NHAN_LOAI_KTKL = { KHEN_THUONG: 'Khen thưởng', KY_LUAT: 'Kỷ luật' };
const KICH_THUOC = 20;

// Trường lập quyết định trực tiếp (chỉ Giám đốc, tự ký)
export function truongQuyetDinh({ coNhanVien = true, coLoai = true, boQuaNhanVienId = null } = {}) {
  return [
    ...(coNhanVien
      ? [
          {
            ten: 'nhanVienId',
            nhan: 'Nhân viên',
            kieu: 'nhanVien',
            batBuoc: true,
            locNhanVien: (g) => ({
              // E6: Khen thưởng cho phép chọn cả NV TAM_NGHI; Kỷ luật chỉ THU_VIEC/CHINH_THUC
              trangThai: g.loaiQuyetDinh === 'KY_LUAT' ? ['THU_VIEC', 'CHINH_THUC'] : ['THU_VIEC', 'CHINH_THUC', 'TAM_NGHI'],
              ...(boQuaNhanVienId ? { boQuaIds: [boQuaNhanVienId] } : {}),
            }),
          },
        ]
      : []),
    ...(coLoai ? [{ ten: 'loaiQuyetDinh', nhan: 'Loại', kieu: 'select', batBuoc: true, luaChon: thanhLuaChon(NHAN_LOAI_KTKL) }] : []),
    { ten: 'tieuDe', nhan: 'Tiêu đề', batBuoc: true, rongHet: true },
    {
      ten: 'soTien',
      nhan: 'Số tiền (VNĐ)',
      kieu: 'number',
      ghiChu:
        'Khen thưởng: cộng vào lương. Kỷ luật: chỉ nhập khoản bồi thường thiệt hại vật chất (Điều 129 BLLĐ 2019), trừ vào lương tối đa 30% thực trả; không phạt tiền thay kỷ luật (Điều 127)',
    },
    { ten: 'ngayBanHanh', nhan: 'Ngày ban hành', kieu: 'date', batBuoc: true, ghiChu: 'Không chọn được tháng đã gửi/duyệt bảng lương' },
    { ten: 'soQuyetDinh', nhan: 'Số quyết định', goiY: 'Để trống để tự sinh QD<năm>-NNNN' },
    { ten: 'lyDo', nhan: 'Lý do', kieu: 'textarea', batBuoc: true },
  ];
}

// Tab Quyết định: HR, giamDoc xem toàn công ty; chỉ giamDoc lập trực tiếp (tự ký), HR trình ký ở tab Đề xuất; quanLy xem PM + của mình; nhanVien, Admin xem của mình
function TrangQuyetDinh() {
  const { nguoiDung } = useXacThuc();
  const { taiLai: taiLaiViecCanChuY } = useViecCanChuYChung();
  const lanTaiRef = useRef(0);
  const laGiamDoc = nguoiDung.vaiTro.includes('giamDoc');
  const duocLap = laGiamDoc && Boolean(nguoiDung?.nhanVienId);
  const [kq, setKq] = useState(null);
  const [tuKhoa, setTuKhoa] = useState('');
  const [loc, setLoc] = useState({});
  const [trang, setTrang] = useState(1);
  const { loi, thongBao, baoLoi, baoThanhCong } = useThongBao();
  const [chiTiet, setChiTiet] = useState(null);
  const [dangLap, setDangLap] = useState(false);
  const [dangHuyQd, setDangHuyQd] = useState(null);
  const thongTinThang = useBangLuongTheoThang(dangLap);

  const tai = useCallback(() => {
    const lan = ++lanTaiRef.current;
    goiApi
      .get('/quyetDinhKhenThuongKyLuat', { params: locThamSo({ tuKhoa: tuKhoa.trim(), ...loc, trang, kichThuoc: KICH_THUOC }) })
      .then((r) => {
        if (lan !== lanTaiRef.current) return;
        setKq(r.data);
        baoLoi('');
      })
      .catch((e) => {
        if (lan === lanTaiRef.current) baoLoi(e.message);
      });
  }, [tuKhoa, loc, trang, baoLoi]);
  useEffect(() => {
    const hen = setTimeout(tai, 250);
    return () => clearTimeout(hen);
  }, [tai]);

  const nam = namHienTai();
  const cot = [
    { khoa: 'soQuyetDinh', tieuDe: 'Số QĐ' },
    { khoa: 'hoVaTen', tieuDe: 'Nhân viên', hienThi: (d) => `${d.maNhanVien} - ${d.hoVaTen}` },
    { khoa: 'tenPhongBan', tieuDe: 'Phòng ban', hienThi: (d) => d.tenPhongBan ?? '—' },
    { khoa: 'loaiQuyetDinh', tieuDe: 'Loại', hienThi: (d) => <ChipTrangThai trangThai={d.loaiQuyetDinh} /> },
    { khoa: 'tieuDe', tieuDe: 'Tiêu đề' },
    { khoa: 'soTien', tieuDe: 'Số tiền', canPhai: true, hienThi: (d) => dinhDangTien(d.soTien) },
    { khoa: 'ngayBanHanh', tieuDe: 'Ngày ban hành', hienThi: (d) => dinhDangNgay(d.ngayBanHanh) },
    { khoa: 'tenNguoiKy', tieuDe: 'Người ký' },
  ];
  const tk = kq?.thongKe;

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Quyết định khen thưởng - kỷ luật</h1>
          <div className="chuPhu">
            Quyết định do Giám đốc ký (HR trình ký ở tab Đề xuất) · số tiền cộng (khen thưởng) hoặc trừ (kỷ luật) vào lương tháng ban hành
          </div>
        </div>
        {duocLap && (
          <NutBam
            bieuTuong={Plus}
            onClick={() => {
              baoThanhCong('');
              setDangLap(true);
            }}
          >
            Lập quyết định
          </NutBam>
        )}
      </div>
      <ThongBaoLoi loi={loi} onThuLai={kq === null ? tai : undefined} />
      {thongBao && <div className="thongBao thanhCong">{thongBao}</div>}
      {tk && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}>
          <TheThongKe tieuDe="Khen thưởng" giaTri={tk.soKhenThuong} moTa={dinhDangTien(tk.tongKhenThuong)} trangThai="thanhCong" />
          <TheThongKe
            tieuDe="Kỷ luật"
            giaTri={tk.soKyLuat}
            moTa={dinhDangTien(tk.tongKyLuat)}
            trangThai={tk.soKyLuat ? 'canhBao' : undefined}
          />
        </div>
      )}
      <ThanhLoc
        tuKhoa={tuKhoa}
        onDoiTuKhoa={(v) => {
          setTuKhoa(v);
          setTrang(1);
        }}
        goiYTim="Tìm số QĐ, mã/tên nhân viên, tiêu đề..."
        boLoc={[
          { khoa: 'loaiQuyetDinh', nhan: 'Tất cả loại', luaChon: thanhLuaChon(NHAN_LOAI_KTKL) },
          { khoa: 'nam', nhan: 'Tất cả năm', luaChon: [nam, nam - 1, nam - 2].map((n) => ({ giaTri: String(n), nhan: `Năm ${n}` })) },
        ]}
        giaTriLoc={loc}
        onDoiLoc={(k, v) => {
          setLoc((c) => ({ ...c, [k]: v }));
          setTrang(1);
        }}
      />
      <BangDuLieu cot={cot} duLieu={kq?.items ?? []} onHanhDong={setChiTiet} thongBaoRong="Chưa có quyết định" />
      <PhanTrang phanTrang={kq?.phanTrang} onDoiTrang={setTrang} />

      {chiTiet && (
        <HopThoai
          tieuDe={`Quyết định ${chiTiet.soQuyetDinh}`}
          onDong={() => setChiTiet(null)}
          chanTrang={
            // Rà soát A2: chỉ người ký hủy; người ký không còn hiệu lực (nghỉ/khóa/mất vai trò) thì Giám đốc khác hủy thay
            duocLap &&
            chiTiet.nhanVienId !== nguoiDung.nhanVienId &&
            (chiTiet.nguoiKyDuyetId === nguoiDung.nhanVienId || !chiTiet.nguoiKyConHieuLuc) ? (
              <>
                <NutBam bienThe="phu" onClick={() => setChiTiet(null)}>
                  Đóng
                </NutBam>
                <NutBam bienThe="vang" onClick={() => setDangHuyQd(chiTiet)}>
                  Hủy quyết định
                </NutBam>
              </>
            ) : undefined
          }
        >
          <div className="bieuMau">
            <div className="truongForm rongHet">
              <strong>{chiTiet.tieuDe}</strong> <ChipTrangThai trangThai={chiTiet.loaiQuyetDinh} />
            </div>
            <div className="truongForm">
              Nhân viên
              <div>
                {chiTiet.maNhanVien} - {chiTiet.hoVaTen}
              </div>
            </div>
            <div className="truongForm">
              Phòng ban<div>{chiTiet.tenPhongBan ?? '—'}</div>
            </div>
            <div className="truongForm">
              Số tiền<div>{dinhDangTien(chiTiet.soTien)}</div>
            </div>
            <div className="truongForm">
              Ngày ban hành<div>{dinhDangNgay(chiTiet.ngayBanHanh)}</div>
            </div>
            <div className="truongForm">
              Người ký
              <div>
                {chiTiet.maNguoiKy} - {chiTiet.tenNguoiKy}
              </div>
            </div>
            <div className="truongForm">
              Nguồn<div>{chiTiet.deXuatId ? `Từ đề xuất #${chiTiet.deXuatId}` : 'Lập trực tiếp'}</div>
            </div>
            <div className="truongForm rongHet">
              Lý do<div style={{ whiteSpace: 'pre-wrap' }}>{chiTiet.lyDo}</div>
            </div>
          </div>
        </HopThoai>
      )}
      {dangLap && (
        <HopThoaiBieuMau
          tieuDe="Lập quyết định khen thưởng - kỷ luật"
          moTa="Bạn là người ký quyết định này"
          truong={truongQuyetDinh({ boQuaNhanVienId: nguoiDung.nhanVienId })}
          giaTriBanDau={{ ngayBanHanh: ngayHomNay() }}
          nhanNutGui="Ban hành"
          thongBaoTheoGiaTri={(g) => thongDiepThangLuong(g.ngayBanHanh, thongTinThang)}
          onGui={async (g) => {
            const r = await goiApi.post('/quyetDinhKhenThuongKyLuat', locThamSo(g));
            setDangLap(false);
            baoThanhCong([r.message, r.data.canhBao].filter(Boolean).join('. '));
            taiLaiViecCanChuY?.();
            // Đang lọc năm khác năm ban hành thì chuyển bộ lọc sang năm đó để thấy quyết định vừa lập
            const namBanHanh = String(g.ngayBanHanh ?? '').slice(0, 4);
            if (loc.nam && namBanHanh && loc.nam !== namBanHanh) {
              setLoc((c) => ({ ...c, nam: namBanHanh }));
              setTrang(1);
            } else tai();
          }}
          onDong={() => setDangLap(false)}
        />
      )}
      {dangHuyQd && (
        <HopThoaiBieuMau
          tieuDe={`Hủy quyết định ${dangHuyQd.soQuyetDinh}`}
          moTa="Chỉ hủy được khi bảng lương tháng ban hành chưa gửi duyệt/đã duyệt. Nếu bảng lương đang nháp, số tiền thưởng/khấu trừ sẽ tự động hoàn lại."
          truong={[{ ten: 'lyDo', nhan: 'Lý do hủy quyết định', kieu: 'textarea', batBuoc: true }]}
          nhanNutGui="Xác nhận hủy"
          bienTheNut="vang"
          onGui={async (g) => {
            const r = await goiApi.delete(`/quyetDinhKhenThuongKyLuat/${dangHuyQd.id}`, { data: g });
            setDangHuyQd(null);
            setChiTiet(null);
            baoThanhCong([r.message, r.data?.canhBao].filter(Boolean).join('. '));
            tai();
            taiLaiViecCanChuY?.();
          }}
          onDong={() => setDangHuyQd(null)}
        />
      )}
    </div>
  );
}

export default TrangQuyetDinh;

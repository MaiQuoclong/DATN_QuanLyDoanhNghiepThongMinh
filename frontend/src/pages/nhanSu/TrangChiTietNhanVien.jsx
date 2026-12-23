import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, RefreshCw, Shuffle, KeyRound, FilePlus } from 'lucide-react';
import goiApi from '../../services/goiApi';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import useThongBao from '../../hooks/useThongBao';
import NutBam from '../../components/NutBam';
import HopThoai from '../../components/HopThoai';
import HopThoaiBieuMau from '../../components/HopThoaiBieuMau';
import BangDuLieu from '../../components/BangDuLieu';
import { DauHoSo, LuoiThongTinHoSo } from '../../components/TheHoSo';
import { COT_HOP_DONG, HopThoaiChiTietHopDong, HopThoaiLapHopDong } from '../../components/hopDong/HopThoaiHopDong';
import { NHAN_GIOI_TINH, NHAN_TRANG_THAI_LAM_VIEC, thanhLuaChon } from '../../utils/dinhDang';
import { layLuaChonViTri } from './TrangDanhSachNhanVien';
import ThongBaoLoi from '../../components/ThongBaoLoi';

// Trạng thái được chuyển tới, khớp máy trạng thái ở backend (nhanVienService.CHUYEN_TRANG_THAI_HOP_LE)
const CHUYEN_TRANG_THAI = {
  THU_VIEC: ['CHINH_THUC', 'TAM_NGHI', 'DA_NGHI_VIEC'],
  CHINH_THUC: ['TAM_NGHI', 'DA_NGHI_VIEC'],
  TAM_NGHI: ['THU_VIEC', 'CHINH_THUC', 'DA_NGHI_VIEC'],
  DA_NGHI_VIEC: ['THU_VIEC', 'CHINH_THUC'],
};
// Khớp VAI_TRO_CAP_CAO ở backend (nguoiDungService)
const VAI_TRO_CAP_CAO = ['Admin', 'giamDoc', 'HR'];

// Khớp backend: nghỉ việc bắt buộc lý do, có hiệu lực ngay hôm nay.
// TH-H-09: viecTon = { soDonHuy, soDonTreo, soDieuChinh } đếm trước khi gửi -> báo số đơn sẽ tự hủy / còn treo
function nhacNghiViec({ trangThaiLamViec, lyDo }, viecTon) {
  if (trangThaiLamViec !== 'DA_NGHI_VIEC') return null;
  if (!lyDo.trim()) return { loai: 'canhBao', noiDung: 'Vui lòng nhập lý do nghỉ việc.', khoaGui: true };
  const dongViecTon = viecTon
    ? ` Sẽ tự hủy ${viecTon.soDonHuy} đơn nghỉ chờ duyệt có ngày sau hôm nay; còn treo ${viecTon.soDonTreo} đơn nghỉ và ${viecTon.soDieuChinh} yêu cầu điều chỉnh công (trước hoặc đúng ngày nghỉ việc) cần quản lý xử lý.`
    : '';
  return {
    loai: 'canhBao',
    noiDung: `Nghỉ việc có hiệu lực từ hôm nay. Nếu đã nghỉ từ trước, hãy chấm dứt hợp đồng với đúng ngày đó rồi mới đổi trạng thái. Nếu ngày nghỉ chưa tới, chỉ chấm dứt hợp đồng với ngày đó và đợi đến ngày mới đổi trạng thái.${dongViecTon}`,
  };
}

const homNayVn = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

// Đơn nghỉ / yêu cầu điều chỉnh công CHO_DUYET của một nhân viên (lọc theo mã rồi khớp đúng id)
async function demViecTon(nhanVien) {
  const thamSo = { params: { trangThai: 'CHO_DUYET', tuKhoa: nhanVien.maNhanVien, kichThuoc: 100 } };
  const [don, dieuChinh] = await Promise.all([goiApi.get('/donNghiPhep', thamSo), goiApi.get('/dieuChinhCong', thamSo)]);
  const cuaNv = (ds) => (ds.data?.items ?? []).filter((d) => d.nhanVienId === nhanVien.id);
  const homNay = homNayVn();
  const dsDon = cuaNv(don);
  const soDonHuy = dsDon.filter((d) => String(d.ngayBatDau).slice(0, 10) > homNay).length;
  return { soDonHuy, soDonTreo: dsDon.length - soDonHuy, soDieuChinh: cuaNv(dieuChinh).length };
}

// chiCuaToi: người không phải HR/giamDoc xem hồ sơ của mình -> /hopDong/cuaToi (route /hopDong chỉ cho HR, giamDoc)
function TabHopDong({ nhanVien, laHR, chiCuaToi, onDaLapHopDong }) {
  const [danhSach, setDanhSach] = useState(null);
  const [lichSuLuong, setLichSuLuong] = useState([]);
  const [loi, setLoi] = useState('');
  const [dangXem, setDangXem] = useState(null);
  const [canhBaoTao, setCanhBaoTao] = useState('');
  const [dangLap, setDangLap] = useState(false);

  const tai = useCallback(() => {
    const yeuCau = chiCuaToi
      ? goiApi.get('/hopDong/cuaToi').then((kq) => kq.data)
      : goiApi.get('/hopDong', { params: { nhanVienId: nhanVien.id, kichThuoc: 100 } }).then((kq) => kq.data.items);
    yeuCau
      .then((ds) => {
        setDanhSach(ds);
        setLoi('');
      })
      .catch((e) => setLoi(e.message));
    goiApi
      .get('/hopDong/lichSuLuong', { params: chiCuaToi ? undefined : { nhanVienId: nhanVien.id } })
      .then((kq) => setLichSuLuong(kq.data ?? []))
      .catch(() => setLichSuLuong([]));
  }, [nhanVien.id, chiCuaToi]);
  // Đổi trạng thái lao động có thể chấm dứt hợp đồng ở backend -> tải lại
  useEffect(tai, [tai, nhanVien.trangThaiLamViec]);

  const moHopDongVuaLap = (hd) => {
    tai();
    onDaLapHopDong();
    setCanhBaoTao(hd.canhBao ?? '');
    setDangXem(hd.id);
  };

  const cotLichSuLuong = [
    { khoa: 'maHopDong', tieuDe: 'Hợp đồng' },
    { khoa: 'hanhDong', tieuDe: 'Sự kiện', hienThi: (d) => (d.hanhDong === 'TAO_MOI' ? 'Ký mới' : 'Điều chỉnh lương') },
    {
      khoa: 'luongCoBanMoi',
      tieuDe: 'Lương cơ bản',
      canPhai: true,
      hienThi: (d) =>
        d.luongCoBanCu && Number(d.luongCoBanCu) !== Number(d.luongCoBanMoi)
          ? `${Number(d.luongCoBanCu).toLocaleString('vi-VN')} → ${Number(d.luongCoBanMoi).toLocaleString('vi-VN')} đ`
          : `${Number(d.luongCoBanMoi).toLocaleString('vi-VN')} đ`,
    },
    {
      khoa: 'mucPhuCapMoi',
      tieuDe: 'Phụ cấp',
      canPhai: true,
      hienThi: (d) => `${Number(d.mucPhuCapMoi ?? 0).toLocaleString('vi-VN')} đ`,
    },
    { khoa: 'lyDo', tieuDe: 'Ghi chú', hienThi: (d) => d.lyDo || '—' },
  ];

  return (
    <div className="the theNoiDung">
      <div className="dauThe">
        <h3>Hợp đồng lao động</h3>
        {laHR && nhanVien.trangThaiLamViec !== 'DA_NGHI_VIEC' && (
          <NutBam bienThe="phu" bieuTuong={FilePlus} onClick={() => setDangLap(true)}>
            Lập hợp đồng
          </NutBam>
        )}
      </div>
      <ThongBaoLoi loi={loi} onThuLai={danhSach === null ? tai : undefined} />
      <BangDuLieu
        cot={COT_HOP_DONG}
        duLieu={danhSach ?? []}
        dangTai={danhSach === null && !loi}
        onHanhDong={(d) => setDangXem(d.id)}
        thongBaoRong="Chưa có hợp đồng"
      />
      {lichSuLuong.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Lịch sử biến động lương &amp; phụ cấp</h4>
          <BangDuLieu cot={cotLichSuLuong} duLieu={lichSuLuong} thongBaoRong="Chưa có biến động lương" />
        </div>
      )}
      {dangXem && (
        <HopThoaiChiTietHopDong
          key={dangXem}
          hopDongId={dangXem}
          canhBaoBanDau={canhBaoTao}
          onDaKyTiep={moHopDongVuaLap}
          onDong={() => {
            setDangXem(null);
            setCanhBaoTao('');
          }}
          onThayDoi={tai}
        />
      )}
      {dangLap && (
        <HopThoaiLapHopDong
          nhanVien={nhanVien}
          onDong={() => setDangLap(false)}
          onDaTao={(hd) => {
            setDangLap(false);
            moHopDongVuaLap(hd);
          }}
        />
      )}
    </div>
  );
}

// key={id}: chuyển sang nhân viên khác thì dựng lại toàn bộ state (hồ sơ, tab, lỗi) thay vì reset tay trong effect
function TrangChiTietNhanVien() {
  const { id } = useParams();
  return <ChiTietNhanVien key={id} id={id} />;
}

function ChiTietNhanVien({ id }) {
  const dieuHuong = useNavigate();
  const { nguoiDung } = useXacThuc();
  const [hoSo, setHoSo] = useState(null);
  const { loi, thongBao, baoLoi, baoThanhCong } = useThongBao();
  // Cảnh báo của thao tác gần nhất: giữ trên trang tới khi HR đóng hoặc làm thao tác khác (không tự ẩn)
  const [canhBao, setCanhBao] = useState('');
  const [tab, setTab] = useState('thongTin');
  const [thaoTac, setThaoTac] = useState(null);
  const [viecTon, setViecTon] = useState(null);
  const [viTri, setViTri] = useState([]);
  const [matKhauTam, setMatKhauTam] = useState(null);

  const taiHoSo = useCallback(() => {
    goiApi
      .get(`/nhanVien/${id}`)
      .then((kq) => {
        setHoSo(kq.data);
        baoLoi('');
      })
      .catch((e) => baoLoi(e.message));
  }, [id, baoLoi]);
  useEffect(taiHoSo, [taiHoSo]);
  // TH-H-09: mở hộp đổi trạng thái -> đếm đơn sẽ tự hủy / còn treo để hiện trong cảnh báo nghỉ việc
  useEffect(() => {
    if (thaoTac !== 'trangThai' || !hoSo) return undefined;
    let daHuy = false;
    demViecTon(hoSo)
      .then((kq) => !daHuy && setViecTon(kq))
      .catch(() => !daHuy && setViecTon(null));
    return () => {
      daHuy = true;
    };
  }, [thaoTac, hoSo]);

  // Lập hợp đồng có thể kèm chuyển chính thức -> tải lại hồ sơ, bỏ cảnh báo của thao tác trước (VD chưa có hợp đồng)
  const daLapHopDong = () => {
    setCanhBao('');
    taiHoSo();
  };

  const laMinh = hoSo && hoSo.id === nguoiDung.nhanVienId;
  // HR không tự sửa hồ sơ/hợp đồng của chính mình (docs/phan-quyen.md quy tắc 1) và cần có hồ sơ nhân viên để ghi nhận người thực hiện
  const laHR = nguoiDung.vaiTro.includes('HR') && Boolean(nguoiDung?.nhanVienId) && !laMinh;
  // HR chỉ cấp mật khẩu tạm cho tài khoản không có vai trò cấp cao (Admin dùng trang Tài khoản)
  const duocCapMatKhauTam = nguoiDung.vaiTro.includes('Admin') || !(hoSo?.vaiTroTaiKhoan ?? []).some((vt) => VAI_TRO_CAP_CAO.includes(vt));
  const xemHopDongToanCongTy = nguoiDung.vaiTro.some((vt) => ['HR', 'giamDoc'].includes(vt));
  const xemHopDong = laMinh || xemHopDongToanCongTy;

  const capNhat =
    (duongDan, phuongThuc = 'post') =>
    async (giaTri) => {
      const kq = await goiApi[phuongThuc](`/nhanVien/${id}${duongDan}`, giaTri);
      // API thao tác không trả vaiTroTaiKhoan -> giữ lại giá trị đã tải
      const { canhBao: canhBaoMoi, ...hoSoMoi } = kq.data;
      setHoSo((cu) => ({ ...cu, ...hoSoMoi }));
      setThaoTac(null);
      setCanhBao(canhBaoMoi ?? '');
      baoThanhCong(kq.message);
    };

  const moDieuChuyen = async () => {
    try {
      setViTri((await layLuaChonViTri()).filter((vt) => vt.giaTri !== hoSo.chucDanhPhongBanId));
      setThaoTac('dieuChuyen');
    } catch (e) {
      baoLoi(e.message);
    }
  };

  const [dangCapMatKhau, setDangCapMatKhau] = useState(false);

  const capMatKhauTam = async () => {
    if (dangCapMatKhau) return;
    setDangCapMatKhau(true);
    try {
      const kq = await goiApi.post(`/nguoiDung/${hoSo.nguoiDungId}/datLaiMatKhau`);
      setMatKhauTam(kq.data.matKhauTam);
    } catch (e) {
      setMatKhauTam(null);
      setThaoTac(null);
      baoLoi(e.message);
    } finally {
      setDangCapMatKhau(false);
    }
  };

  if (loi && !hoSo) return <ThongBaoLoi loi={loi} onThuLai={taiHoSo} />;
  if (!hoSo) return <div className="chuPhu">Đang tải hồ sơ...</div>;

  return (
    <div>
      <NutBam bienThe="ma" bieuTuong={ArrowLeft} onClick={() => dieuHuong('/nhanSu/danhSach')}>
        Danh sách nhân viên
      </NutBam>
      <div className="dauTrangNghiepVu" style={{ marginTop: 8 }}>
        <DauHoSo hoSo={hoSo} />
        {laHR && (
          <div className="hangNutPhai">
            <NutBam bienThe="phu" bieuTuong={Pencil} onClick={() => setThaoTac('sua')}>
              Sửa
            </NutBam>
            <NutBam bienThe="phu" bieuTuong={RefreshCw} onClick={() => setThaoTac('trangThai')}>
              Đổi trạng thái
            </NutBam>
            <NutBam bienThe="phu" bieuTuong={Shuffle} onClick={moDieuChuyen}>
              Điều chuyển
            </NutBam>
            {hoSo.nguoiDungId && hoSo.trangThaiTaiKhoan !== 'KHOA' && duocCapMatKhauTam && (
              <NutBam bienThe="phu" bieuTuong={KeyRound} onClick={() => setThaoTac('matKhau')}>
                Cấp mật khẩu tạm
              </NutBam>
            )}
          </div>
        )}
      </div>
      {loi && <div className="thongBao loi">{loi}</div>}
      {thongBao && <div className="thongBao thanhCong">{thongBao}</div>}
      {canhBao && (
        <div className="thongBao canhBao">
          {canhBao}{' '}
          <NutBam bienThe="ma" onClick={() => setCanhBao('')}>
            Đã hiểu
          </NutBam>
        </div>
      )}

      <div className="tabGachChan">
        <button type="button" className={tab === 'thongTin' ? 'dangChon' : ''} onClick={() => setTab('thongTin')}>
          Thông tin cá nhân
        </button>
        {xemHopDong && (
          <button type="button" className={tab === 'hopDong' ? 'dangChon' : ''} onClick={() => setTab('hopDong')}>
            Hợp đồng
          </button>
        )}
      </div>

      {tab === 'thongTin' && (
        <div className="the theNoiDung">
          <LuoiThongTinHoSo hoSo={hoSo} />
        </div>
      )}
      {tab === 'hopDong' && xemHopDong && (
        <TabHopDong nhanVien={hoSo} laHR={laHR} chiCuaToi={!xemHopDongToanCongTy} onDaLapHopDong={daLapHopDong} />
      )}

      {thaoTac === 'sua' && (
        <HopThoaiBieuMau
          tieuDe="Sửa hồ sơ nhân viên"
          giaTriBanDau={hoSo}
          truong={[
            { ten: 'hoVaTen', nhan: 'Họ và tên', batBuoc: true, rongHet: true },
            { ten: 'gioiTinh', nhan: 'Giới tính', kieu: 'select', luaChon: thanhLuaChon(NHAN_GIOI_TINH), batBuoc: true },
            { ten: 'ngaySinh', nhan: 'Ngày sinh', kieu: 'date', batBuoc: true },
            { ten: 'ngayVaoLam', nhan: 'Ngày vào làm', kieu: 'date', batBuoc: true },
            { ten: 'soDienThoai', nhan: 'Số điện thoại' },
            { ten: 'diaChi', nhan: 'Địa chỉ', rongHet: true },
            { ten: 'soTaiKhoanNganHang', nhan: 'Số tài khoản ngân hàng' },
            { ten: 'tenNganHang', nhan: 'Tên ngân hàng' },
          ]}
          onGui={(giaTri) => {
            // Chỉ gửi trường thay đổi để nhật ký SUA_NHAN_VIEN ghi đúng phần đã sửa
            const thayDoi = Object.fromEntries(Object.entries(giaTri).filter(([k, v]) => v !== (hoSo[k] ?? '')));
            if (Object.keys(thayDoi).length === 0) {
              setThaoTac(null);
              return Promise.resolve();
            }
            return capNhat('', 'patch')(thayDoi);
          }}
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac === 'trangThai' && (
        <HopThoaiBieuMau
          tieuDe="Đổi trạng thái lao động"
          moTa="Chuyển sang Đã nghỉ việc sẽ tự động khóa tài khoản, chấm dứt toàn bộ hợp đồng đang hiệu lực, hủy đơn nghỉ chờ duyệt có ngày sau hôm nay (đơn trước đó vẫn chờ quản lý duyệt) và chuyển phiếu KPI chờ duyệt về bản nháp. Tái tuyển quay lại làm việc sẽ tự mở khóa tài khoản nếu bị khóa do nghỉ việc."
          truong={[
            {
              ten: 'trangThaiLamViec',
              nhan: 'Trạng thái mới',
              kieu: 'select',
              batBuoc: true,
              rongHet: true,
              luaChon: (CHUYEN_TRANG_THAI[hoSo.trangThaiLamViec] ?? []).map((tt) => ({ giaTri: tt, nhan: NHAN_TRANG_THAI_LAM_VIEC[tt] })),
            },
            { ten: 'lyDo', nhan: 'Lý do', kieu: 'textarea', ghiChu: 'Bắt buộc khi chuyển sang Đã nghỉ việc' },
          ]}
          thongBaoTheoGiaTri={(giaTri) => nhacNghiViec(giaTri, viecTon)}
          onGui={capNhat('/doiTrangThai')}
          onDong={() => {
            setThaoTac(null);
            setViecTon(null);
          }}
        />
      )}
      {thaoTac === 'dieuChuyen' && (
        <HopThoaiBieuMau
          tieuDe="Điều chuyển nhân viên"
          truong={[
            { ten: 'chucDanhPhongBanId', nhan: 'Vị trí mới', kieu: 'select', luaChon: viTri, batBuoc: true, rongHet: true },
            { ten: 'lyDo', nhan: 'Lý do', kieu: 'textarea' },
          ]}
          nhanNutGui="Điều chuyển"
          onGui={capNhat('/dieuChuyen')}
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac === 'matKhau' && (
        <HopThoai
          tieuDe="Cấp mật khẩu tạm"
          onDong={() => {
            setThaoTac(null);
            setMatKhauTam(null);
          }}
          chanTrang={
            matKhauTam ? (
              <NutBam
                onClick={() => {
                  setThaoTac(null);
                  setMatKhauTam(null);
                }}
              >
                Xong
              </NutBam>
            ) : (
              <>
                <NutBam bienThe="phu" onClick={() => setThaoTac(null)} disabled={dangCapMatKhau}>
                  Hủy
                </NutBam>
                <NutBam onClick={capMatKhauTam} disabled={dangCapMatKhau}>
                  {dangCapMatKhau ? 'Đang cấp...' : 'Cấp mật khẩu'}
                </NutBam>
              </>
            )
          }
        >
          {matKhauTam ? (
            <>
              <div>Mật khẩu tạm của {hoSo.tenDangNhap} (chỉ hiển thị một lần, hết hạn sau 24 giờ):</div>
              <div className="matKhauTam">{matKhauTam}</div>
            </>
          ) : (
            <p>
              Mật khẩu hiện tại của <strong>{hoSo.tenDangNhap}</strong> sẽ mất hiệu lực, mọi phiên đăng nhập bị đăng xuất.
            </p>
          )}
        </HopThoai>
      )}
    </div>
  );
}

export default TrangChiTietNhanVien;

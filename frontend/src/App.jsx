import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import BoCucChinh from './layouts/BoCucChinh';
import TuyenBaoVe from './components/TuyenBaoVe';
import { useXacThuc } from './context/NguCanhXacThuc';
import danhSachMenu, { layTabDuocXem } from './config/danhSachMenu';
import TrangDangNhap from './pages/TrangDangNhap';
import TrangKhongTimThay from './pages/TrangKhongTimThay';

// C8.1: Tách chunk theo trang bằng React.lazy() để giảm kích thước bundle khởi tạo ban đầu
const TrangDoiMatKhau = lazy(() => import('./pages/TrangDoiMatKhau'));
const TrangTongQuan = lazy(() => import('./pages/TrangTongQuan'));
const TrangHoSoCuaToi = lazy(() => import('./pages/nhanSu/TrangHoSoCuaToi'));
const TrangDanhSachNhanVien = lazy(() => import('./pages/nhanSu/TrangDanhSachNhanVien'));
const TrangChiTietNhanVien = lazy(() => import('./pages/nhanSu/TrangChiTietNhanVien'));
const TrangHopDong = lazy(() => import('./pages/nhanSu/TrangHopDong'));
const TrangPhongBan = lazy(() => import('./pages/nhanSu/TrangPhongBan'));
const TrangTaiKhoan = lazy(() => import('./pages/heThong/TrangTaiKhoan'));
const TrangNhatKy = lazy(() => import('./pages/heThong/TrangNhatKy'));
const TrangLichCong = lazy(() => import('./pages/chamCong/TrangLichCong'));
const TrangDieuChinhCong = lazy(() => import('./pages/chamCong/TrangDieuChinhCong'));
const TrangBangCong = lazy(() => import('./pages/chamCong/TrangBangCong'));
const TrangDonCuaToi = lazy(() => import('./pages/nghiPhep/TrangDonCuaToi'));
const TrangDuyetDon = lazy(() => import('./pages/nghiPhep/TrangDuyetDon'));
const TrangLichNghi = lazy(() => import('./pages/nghiPhep/TrangLichNghi'));
const TrangQuyPhep = lazy(() => import('./pages/nghiPhep/TrangQuyPhep'));
const TrangPhieuLuong = lazy(() => import('./pages/luong/TrangPhieuLuong'));
const TrangBangLuong = lazy(() => import('./pages/luong/TrangBangLuong'));
const TrangPhieuKpiCuaToi = lazy(() => import('./pages/kpi/TrangPhieuKpiCuaToi'));
const TrangDanhGiaKpi = lazy(() => import('./pages/kpi/TrangDanhGiaKpi'));
const TrangChiTieuKpi = lazy(() => import('./pages/kpi/TrangChiTieuKpi'));
const TrangKyDanhGia = lazy(() => import('./pages/kpi/TrangKyDanhGia'));
const TrangBaoCaoKpi = lazy(() => import('./pages/kpi/TrangBaoCaoKpi'));
const TrangQuyetDinh = lazy(() => import('./pages/khenThuongKyLuat/TrangQuyetDinh'));
const TrangDeXuat = lazy(() => import('./pages/khenThuongKyLuat/TrangDeXuat'));
const TrangTaiLieuQuyChe = lazy(() => import('./pages/troLyAi/TrangTaiLieuQuyChe'));
const TrangTroLyAi = lazy(() => import('./pages/troLyAi/TrangTroLyAi'));
const TrangBaoCaoAi = lazy(() => import('./pages/troLyAi/TrangBaoCaoAi'));

// Sinh route từ cấu hình menu (kèm tab con), giới hạn theo vai trò.
const moduleTam = danhSachMenu.filter((m) => m.duongDan !== '/');
const TRANG_DA_LAM = {
  '/nhanSu': TrangHoSoCuaToi,
  '/nhanSu/danhSach': TrangDanhSachNhanVien,
  '/nhanSu/hopDong': TrangHopDong,
  '/nhanSu/phongBan': TrangPhongBan,
  '/heThong/taiKhoan': TrangTaiKhoan,
  '/heThong/nhatKy': TrangNhatKy,
  '/chamCong': TrangLichCong,
  '/chamCong/dieuChinh': TrangDieuChinhCong,
  '/chamCong/bangCong': TrangBangCong,
  '/nghiPhep': TrangDonCuaToi,
  '/nghiPhep/duyetDon': TrangDuyetDon,
  '/nghiPhep/lichNghi': TrangLichNghi,
  '/nghiPhep/quyPhep': TrangQuyPhep,
  '/luong': TrangPhieuLuong,
  '/luong/bangLuong': TrangBangLuong,
  '/kpi': TrangPhieuKpiCuaToi,
  '/kpi/danhGia': TrangDanhGiaKpi,
  '/kpi/chiTieu': TrangChiTieuKpi,
  '/kpi/kyDanhGia': TrangKyDanhGia,
  '/kpi/baoCao': TrangBaoCaoKpi,
  '/khenThuongKyLuat': TrangQuyetDinh,
  '/khenThuongKyLuat/deXuat': TrangDeXuat,
  '/troLyAi': TrangTroLyAi,
  '/troLyAi/taiLieu': TrangTaiLieuQuyChe,
  '/troLyAi/baoCao': TrangBaoCaoAi,
};
// Trang con không có trên menu: [đường dẫn module, đường dẫn con, component, vai trò của tab cha]
const TRANG_CON = [['/nhanSu', 'danhSach/:id', TrangChiTietNhanVien, 'danhSach']];

function hienTrang(duongDan) {
  const Trang = TRANG_DA_LAM[duongDan];
  return Trang ? <Trang /> : <TrangKhongTimThay />;
}

// Trang index của module: không có tab '' (hoặc không có quyền tab '') thì chuyển tới tab đầu tiên người dùng được xem
function TrangChiMucModule({ module }) {
  const { nguoiDung } = useXacThuc();
  const tabChinh = module.tab?.find((tab) => tab.duongDan === '');
  const vaiTroTabChinh = tabChinh?.vaiTro ?? module.vaiTro;
  if (!module.tab || (tabChinh && vaiTroTabChinh.some((vt) => nguoiDung.vaiTro.includes(vt)))) {
    return <TuyenBaoVe vaiTroChoPhep={vaiTroTabChinh}>{hienTrang(module.duongDan)}</TuyenBaoVe>;
  }
  const tabDau = layTabDuocXem(module, nguoiDung.vaiTro).find((t) => t.duongDan !== '');
  return tabDau ? <Navigate to={tabDau.duongDan} replace /> : <Navigate to="/" replace />;
}

function App() {
  return (
    <Suspense fallback={<div style={{ padding: 32, textAlign: 'center', color: 'var(--mauChuPhu)' }}>Đang tải trang...</div>}>
      <Routes>
        <Route path="/dangNhap" element={<TrangDangNhap />} />
        <Route
          path="/doiMatKhau"
          element={
            <TuyenBaoVe>
              <TrangDoiMatKhau />
            </TuyenBaoVe>
          }
        />

        <Route element={<TuyenBaoVe />}>
          <Route element={<BoCucChinh />}>
            <Route index element={<TrangTongQuan />} />
            {moduleTam.map((m) => (
              <Route key={m.duongDan} path={m.duongDan.slice(1)} element={<TuyenBaoVe vaiTroChoPhep={m.vaiTro} />}>
                <Route index element={<TrangChiMucModule module={m} />} />
                {m.tab
                  ?.filter((tab) => tab.duongDan)
                  .map((tab) => (
                    <Route
                      key={tab.duongDan}
                      path={tab.duongDan}
                      element={<TuyenBaoVe vaiTroChoPhep={tab.vaiTro ?? m.vaiTro}>{hienTrang(`${m.duongDan}/${tab.duongDan}`)}</TuyenBaoVe>}
                    />
                  ))}
                {TRANG_CON.filter(([cha]) => cha === m.duongDan).map(([, duongDan, Trang, tabCha]) => {
                  const tab = m.tab?.find((t) => t.duongDan === tabCha);
                  return (
                    <Route
                      key={duongDan}
                      path={duongDan}
                      element={
                        <TuyenBaoVe vaiTroChoPhep={tab?.vaiTro ?? m.vaiTro}>
                          <Trang />
                        </TuyenBaoVe>
                      }
                    />
                  );
                })}
              </Route>
            ))}
            <Route path="*" element={<TrangKhongTimThay />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}

export default App;

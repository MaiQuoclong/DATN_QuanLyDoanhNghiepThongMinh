import { useCallback, useEffect, useState } from 'react';
import goiApi from '../../services/goiApi';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import BangDuLieu from '../../components/BangDuLieu';
import NutBam from '../../components/NutBam';
import PhanTrang from '../../components/PhanTrang';
import '../../components/ThanhLoc.css';
import { dinhDangThoiGian, locThamSo } from '../../utils/dinhDang';
import useThamSo from '../../hooks/useThamSo';
import ThongBaoLoi from '../../components/ThongBaoLoi';

const taoCot = (nhanHanhDong) => [
  { khoa: 'thoiGianTao', tieuDe: 'Thời gian', hienThi: (d) => dinhDangThoiGian(d.thoiGianTao) },
  { khoa: 'tenDangNhap', tieuDe: 'Tài khoản', hienThi: (d) => d.tenDangNhap ?? '—' },
  {
    khoa: 'hanhDong',
    tieuDe: 'Hành động',
    hienThi: (d) => (nhanHanhDong[d.hanhDong] ? `${nhanHanhDong[d.hanhDong]} (${d.hanhDong})` : d.hanhDong),
  },
  { khoa: 'chiTiet', tieuDe: 'Chi tiết', sapXep: false, hienThi: (d) => d.chiTiet ?? '—' },
  { khoa: 'diaChiIP', tieuDe: 'IP' },
];

// Nhật ký hệ thống (Admin, giamDoc): lọc theo từ khóa, hành động, tài khoản và khoảng ngày
function TrangNhatKy() {
  const { nguoiDung } = useXacThuc();
  const laAdmin = nguoiDung?.vaiTro?.includes('Admin');
  const nhanHanhDong = useThamSo()?.nhanHanhDong ?? {};
  const [loc, setLoc] = useState({ tuKhoa: '', hanhDong: '', nguoiDungId: '', tuNgay: '', denNgay: '' });
  const [dsTaiKhoan, setDsTaiKhoan] = useState([]);
  const [trang, setTrang] = useState(1);
  const [ketQua, setKetQua] = useState(null);
  const [loi, setLoi] = useState('');

  useEffect(() => {
    if (!laAdmin) return;
    // Rà soát B8: API phân trang tối đa 100 dòng/trang → tải lần lượt đủ mọi trang để lọc được mọi tài khoản
    let daHuy = false;
    (async () => {
      const tatCa = [];
      for (let trangTai = 1; ; trangTai += 1) {
        const kq = await goiApi.get('/nguoiDung', { params: { trang: trangTai, kichThuoc: 100 } });
        tatCa.push(...(kq.data?.items ?? []));
        if (!kq.data?.items?.length || tatCa.length >= (kq.data?.phanTrang?.tongSo ?? 0)) break;
      }
      if (!daHuy) setDsTaiKhoan(tatCa);
    })().catch(() => {});
    return () => {
      daHuy = true;
    };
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
        <input
          className="oLoc"
          style={{ minWidth: 200 }}
          value={loc.tuKhoa}
          onChange={doi('tuKhoa')}
          placeholder={laAdmin ? 'Tìm theo tên tài khoản...' : 'Tìm theo tài khoản hoặc chi tiết...'}
        />
        <select className="oLoc" value={loc.hanhDong} onChange={doi('hanhDong')} title="Lọc theo hành động">
          <option value="">Tất cả hành động</option>
          {Object.entries(nhanHanhDong).map(([ma, nhan]) => (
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
        {(loc.tuKhoa || loc.hanhDong || loc.nguoiDungId || loc.tuNgay || loc.denNgay) && (
          <NutBam
            type="button"
            bienThe="phu"
            onClick={() => {
              setLoc({ tuKhoa: '', hanhDong: '', nguoiDungId: '', tuNgay: '', denNgay: '' });
              setTrang(1);
            }}
          >
            Đặt lại bộ lọc
          </NutBam>
        )}
      </div>
      <ThongBaoLoi loi={loi} onThuLai={ketQua === null ? tai : undefined} />
      <BangDuLieu
        cot={taoCot(nhanHanhDong)}
        duLieu={ketQua?.items ?? []}
        dangTai={ketQua === null && !loi}
        thongBaoRong="Không có bản ghi"
      />
      <PhanTrang phanTrang={ketQua?.phanTrang} onDoiTrang={setTrang} />
    </div>
  );
}

export default TrangNhatKy;

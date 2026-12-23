import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import goiApi from '../../services/goiApi';
import useMoKhiCoThamSo from '../../hooks/useMoKhiCoThamSo';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import { useViecCanChuYChung } from '../../context/NguCanhViecCanChuY';
import BangDuLieu from '../../components/BangDuLieu';
import ThanhLoc from '../../components/ThanhLoc';
import PhanTrang from '../../components/PhanTrang';
import NutBam from '../../components/NutBam';
import TheThongKe from '../../components/TheThongKe';
import { COT_HOP_DONG, HopThoaiChiTietHopDong, HopThoaiLapHopDong } from '../../components/hopDong/HopThoaiHopDong';
import { dinhDangNgay, locThamSo, NHAN_LOAI_HOP_DONG, thanhLuaChon } from '../../utils/dinhDang';
import ThongBaoLoi from '../../components/ThongBaoLoi';

const BO_LOC = [
  { khoa: 'loaiHopDong', nhan: 'Loại hợp đồng', luaChon: thanhLuaChon(NHAN_LOAI_HOP_DONG) },
  {
    khoa: 'trangThai',
    nhan: 'Trạng thái',
    luaChon: [
      { giaTri: 'HIEU_LUC', nhan: 'Hiệu lực' },
      { giaTri: 'HET_HAN', nhan: 'Hết hạn' },
      { giaTri: 'DA_CHAM_DUT', nhan: 'Đã chấm dứt' },
    ],
  },
];
const SO_NGAY_CANH_BAO_MAC_DINH = 30;

const COT_CO_NHAN_VIEN = [
  {
    khoa: 'hoVaTen',
    tieuDe: 'Nhân viên',
    hienThi: (d) => (
      <>
        {d.hoVaTen} <span className="chuPhu">{d.maNhanVien}</span>
      </>
    ),
  },
  ...COT_HOP_DONG,
];

// Bảng hợp đồng toàn công ty + cảnh báo sắp hết hạn (HR, giamDoc)
function HopDongToanCongTy({ laHR, dangLap, setDangLap }) {
  const viec = useViecCanChuYChung();
  const soNgayCanhBao = viec?.soNgayCanhBaoHopDong ?? SO_NGAY_CANH_BAO_MAC_DINH;
  const [tuKhoa, setTuKhoa] = useState('');
  const [loc, setLoc] = useState({});
  const [trang, setTrang] = useState(1);
  const [ketQua, setKetQua] = useState(null);
  const [sapHetHan, setSapHetHan] = useState([]);
  const [soChuaCoHd, setSoChuaCoHd] = useState(0);
  const [moRongCanhBao, setMoRongCanhBao] = useState(false);
  const [loi, setLoi] = useState('');
  const [dangXem, setDangXem] = useState(null);
  const [canhBaoTao, setCanhBaoTao] = useState('');

  // Chỉ nhận kết quả của lần gọi mới nhất: gõ tìm nhanh thì kết quả cũ về sau không ghi đè
  const lanGoi = useRef(0);
  const tai = useCallback(() => {
    lanGoi.current += 1;
    const lanNay = lanGoi.current;
    goiApi
      .get('/hopDong', { params: locThamSo({ tuKhoa, ...loc, trang, kichThuoc: 20 }) })
      .then((kq) => {
        if (lanNay !== lanGoi.current) return;
        setKetQua(kq.data);
        setLoi('');
      })
      .catch((e) => {
        if (lanNay === lanGoi.current) setLoi(e.message);
      });
    goiApi
      .get('/hopDong/sapHetHan', { params: { soNgay: soNgayCanhBao } })
      .then((kq) => {
        setSapHetHan(kq.data.items ?? []);
        setSoChuaCoHd(kq.data.soNhanVienChuaCoHopDong ?? 0);
      })
      .catch(() => {
        setSapHetHan([]);
        setSoChuaCoHd(0);
      });
  }, [tuKhoa, loc, trang, soNgayCanhBao]);

  // Chờ người dùng gõ xong mới gọi API
  useEffect(() => {
    const hen = setTimeout(tai, 300);
    return () => clearTimeout(hen);
  }, [tai]);

  const moHopDongVuaLap = (hd) => {
    tai();
    setCanhBaoTao(hd.canhBao ?? '');
    setDangXem(hd.id);
  };

  const quaHan = sapHetHan.filter((hd) => hd.soNgayConLai < 0).length;
  const sapHetHanThuc = sapHetHan.length - quaHan;

  return (
    <>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Hợp đồng lao động</h1>
          <div className="chuPhu">Tổng {ketQua?.phanTrang.tongSo ?? 0} hợp đồng</div>
        </div>
        {laHR && (
          <NutBam bieuTuong={Plus} onClick={() => setDangLap(true)}>
            Lập hợp đồng
          </NutBam>
        )}
      </div>

      <div className="luoiThe" style={{ marginBottom: 16 }}>
        <TheThongKe
          tieuDe={`Sắp hết hạn trong ${soNgayCanhBao} ngày`}
          giaTri={sapHetHanThuc}
          moTa={sapHetHanThuc ? 'Cần gia hạn hoặc ký hợp đồng mới' : 'Không có hợp đồng sắp hết hạn'}
          trangThai={sapHetHanThuc ? 'canhBao' : 'thanhCong'}
        />
        <TheThongKe
          tieuDe="Đã quá hạn, chưa xử lý"
          giaTri={quaHan}
          moTa={quaHan ? 'Nhân viên đang làm việc có hợp đồng quá hạn' : 'Không có'}
          trangThai={quaHan ? 'loi' : 'thanhCong'}
        />
        <TheThongKe
          tieuDe="NV chưa có HĐ hiệu lực"
          giaTri={soChuaCoHd}
          moTa={soChuaCoHd ? 'Cần lập hợp đồng mới để tính lương cuối tháng' : 'Tất cả NV đang làm việc đều có HĐ'}
          trangThai={soChuaCoHd ? 'canhBao' : 'thanhCong'}
        />
      </div>

      {sapHetHan.length > 0 && (
        <div className="the theNoiDung">
          <div className="dauThe">
            <h3>Cảnh báo hợp đồng ({sapHetHan.length})</h3>
            {sapHetHan.length > 4 && (
              <button type="button" className="lienKet" onClick={() => setMoRongCanhBao((v) => !v)}>
                {moRongCanhBao ? 'Thu gọn' : `Xem tất cả (${sapHetHan.length})`}
              </button>
            )}
          </div>
          {(moRongCanhBao ? sapHetHan : sapHetHan.slice(0, 4)).map((hd) => (
            <div key={hd.id} className="thongBao canhBao" style={{ marginBottom: 6 }}>
              <button type="button" className="lienKet" onClick={() => setDangXem(hd.id)}>
                {hd.maHopDong}
              </button>{' '}
              — {hd.hoVaTen} ({hd.maNhanVien}), kết thúc {dinhDangNgay(hd.ngayKetThuc)}
              {hd.soNgayConLai < 0 ? ` · đã quá hạn ${-hd.soNgayConLai} ngày` : ` · còn ${hd.soNgayConLai} ngày`}
            </div>
          ))}
        </div>
      )}

      <ThanhLoc
        tuKhoa={tuKhoa}
        onDoiTuKhoa={(v) => {
          setTuKhoa(v);
          setTrang(1);
        }}
        goiYTim="Mã hợp đồng, mã hoặc tên nhân viên..."
        boLoc={BO_LOC}
        giaTriLoc={loc}
        onDoiLoc={(khoa, v) => {
          setLoc((cu) => ({ ...cu, [khoa]: v }));
          setTrang(1);
        }}
        phanPhai={<span />}
      />
      <ThongBaoLoi loi={loi} onThuLai={ketQua === null ? tai : undefined} />
      <BangDuLieu
        cot={COT_CO_NHAN_VIEN}
        duLieu={ketQua?.items ?? []}
        dangTai={ketQua === null && !loi}
        onHanhDong={(d) => setDangXem(d.id)}
        thongBaoRong="Không có hợp đồng phù hợp"
      />
      <PhanTrang phanTrang={ketQua?.phanTrang} onDoiTrang={setTrang} />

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
          nhanVien={dangLap?.nhanVien}
          onDong={() => setDangLap(false)}
          onDaTao={(hd) => {
            setDangLap(false);
            moHopDongVuaLap(hd);
          }}
        />
      )}
    </>
  );
}

// Hợp đồng của chính mình (mọi vai trò có hồ sơ)
function HopDongCuaToi() {
  const [danhSach, setDanhSach] = useState(null);
  const [loi, setLoi] = useState('');
  const [dangXem, setDangXem] = useState(null);

  const tai = useCallback(() => {
    goiApi
      .get('/hopDong/cuaToi')
      .then((kq) => {
        setDanhSach(kq.data);
        setLoi('');
      })
      .catch((e) => setLoi(e.message));
  }, []);
  useEffect(tai, [tai]);

  return (
    <>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Hợp đồng của tôi</h1>
          <div className="chuPhu">Bấm ··· để xem chi tiết và lịch sử thay đổi</div>
        </div>
      </div>
      <ThongBaoLoi loi={loi} onThuLai={danhSach === null ? tai : undefined} />
      <BangDuLieu cot={COT_HOP_DONG} duLieu={danhSach ?? []} onHanhDong={(d) => setDangXem(d.id)} thongBaoRong="Bạn chưa có hợp đồng nào" />
      {dangXem && <HopThoaiChiTietHopDong hopDongId={dangXem} onDong={() => setDangXem(null)} />}
    </>
  );
}

function TrangHopDong() {
  const { nguoiDung } = useXacThuc();
  const xemToanCongTy = nguoiDung.vaiTro.some((vt) => ['HR', 'giamDoc'].includes(vt));
  const laHR = nguoiDung.vaiTro.includes('HR');
  const coHoSo = Boolean(nguoiDung.nhanVienId);
  const [tab, setTab] = useState(xemToanCongTy ? 'congTy' : 'cuaToi');
  const [dangLap, setDangLap] = useState(false);

  useMoKhiCoThamSo(
    useCallback((state) => {
      setTab('congTy');
      // Rà soát B3: mở từ "Lập hợp đồng ngay" sau khi thêm nhân viên → chọn sẵn nhân viên vừa tạo
      setDangLap(state?.nhanVien ? { nhanVien: state.nhanVien } : true);
    }, []),
    laHR && coHoSo,
  );

  if (!xemToanCongTy && !coHoSo) {
    return <div className="thongBao canhBao">Tài khoản chưa liên kết hồ sơ nhân viên nên không có hợp đồng.</div>;
  }

  return (
    <div>
      {xemToanCongTy && coHoSo && (
        <div className="tabGachChan">
          <button type="button" className={tab === 'congTy' ? 'dangChon' : ''} onClick={() => setTab('congTy')}>
            Toàn công ty
          </button>
          <button type="button" className={tab === 'cuaToi' ? 'dangChon' : ''} onClick={() => setTab('cuaToi')}>
            Của tôi
          </button>
        </div>
      )}
      {tab === 'congTy' ? <HopDongToanCongTy laHR={laHR && coHoSo} dangLap={dangLap} setDangLap={setDangLap} /> : <HopDongCuaToi />}
    </div>
  );
}

export default TrangHopDong;

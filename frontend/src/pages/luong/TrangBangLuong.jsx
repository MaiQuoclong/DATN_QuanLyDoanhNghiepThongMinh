import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Download, FilePlus, RefreshCw, Send, Trash2, Undo2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import goiApi from '../../services/goiApi';
import { taiTepTuApi } from '../../utils/taiTepBlob';
import useThongBao from '../../hooks/useThongBao';
import useMoKhiCoThamSo from '../../hooks/useMoKhiCoThamSo';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import { useViecCanChuYChung } from '../../context/NguCanhViecCanChuY';
import BangDuLieu from '../../components/BangDuLieu';
import ChipTrangThai from '../../components/ChipTrangThai';
import HopThoai from '../../components/HopThoai';
import HopThoaiBieuMau from '../../components/HopThoaiBieuMau';
import HopThoaiXacNhan from '../../components/HopThoaiXacNhan';
import NutBam from '../../components/NutBam';
import PhanTrang from '../../components/PhanTrang';
import TheThongKe from '../../components/TheThongKe';
import ThanhLoc from '../../components/ThanhLoc';
import ChiTietPhieuLuong from '../../components/luong/ChiTietPhieuLuong';
import { dinhDangTien, dinhDangThoiGian, locThamSo, namHienTai as layNamHienTai } from '../../utils/dinhDang';
import ThongBaoLoi from '../../components/ThongBaoLoi';

const namHienTai = layNamHienTai();
const kyLuong = (b) => `${String(b.thang).padStart(2, '0')}/${b.nam}`;
const LUOI_THE = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 16 };
const trieuDong = (so) => `${Math.round(so / 1e6).toLocaleString('vi-VN')} tr`;

// ===================== Chi tiết một bảng lương =====================

function ChiTietBang({ bangId, laHR, laGiamDoc, nhanVienIdCuaToi, onQuayLai }) {
  const [ketQua, setKetQua] = useState(null);
  const [tuKhoa, setTuKhoa] = useState('');
  const [phongBanId, setPhongBanId] = useState('');
  const [dsPhongBan, setDsPhongBan] = useState([]);
  const [trang, setTrang] = useState(1);
  const { loi, thongBao, baoLoi, baoThanhCong } = useThongBao();
  const [dangXem, setDangXem] = useState(null);
  const [dangSua, setDangSua] = useState(null);
  const [dangTraLai, setDangTraLai] = useState(false);
  const [dangThuHoi, setDangThuHoi] = useState(false);
  const [dangXoa, setDangXoa] = useState(false);
  const [dangDuyet, setDangDuyet] = useState(false);
  const [dangTinhLai, setDangTinhLai] = useState(false);
  const lanTaiRef = useRef(0);
  const { taiLai: taiLaiViecCanChuY } = useViecCanChuYChung() ?? {};

  useEffect(() => {
    goiApi
      .get('/phongBan')
      .then((kq) => setDsPhongBan(kq.data ?? []))
      .catch(() => {});
  }, []);

  const tai = useCallback(() => {
    const luot = ++lanTaiRef.current;
    goiApi
      .get(`/bangLuong/${bangId}`, { params: locThamSo({ tuKhoa, phongBanId, trang, kichThuoc: 20 }) })
      .then((kq) => {
        if (luot !== lanTaiRef.current) return;
        setKetQua(kq.data);
        baoLoi('');
      })
      .catch((e) => {
        if (luot === lanTaiRef.current) baoLoi(e.message);
      });
  }, [bangId, tuKhoa, phongBanId, trang, baoLoi]);
  useEffect(() => {
    const hen = setTimeout(tai, 300);
    return () => {
      clearTimeout(hen);
      lanTaiRef.current += 1;
    };
  }, [tai]);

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

  const bang = ketQua?.bangLuong;
  const laNhap = bang?.trangThai === 'BAN_NHAP';

  // Khóa nút khi đang gửi để bấm đúp không gửi 2 lần (lần 2 bị 409 che mất thông báo thành công)
  const [dangGui, setDangGui] = useState(false);
  const thucHien = async (hanhDong) => {
    if (dangGui) return;
    setDangGui(true);
    try {
      const kq = await goiApi.post(`/bangLuong/${bangId}/${hanhDong}`);
      baoThanhCong(kq.message);
      if (hanhDong === 'guiDuyet' || hanhDong === 'duyet') taiLaiViecCanChuY?.();
      tai();
    } catch (e) {
      baoLoi(e.message);
    } finally {
      setDangGui(false);
    }
  };

  const taiExcel = async () => {
    if (dangGui) return;
    setDangGui(true);
    try {
      await taiTepTuApi(`/bangLuong/${bangId}/xuatExcel`, undefined, `${bang.maBangLuong}_${bang.thangNam}.csv`);
    } catch (e) {
      baoLoi(e.message);
    } finally {
      setDangGui(false);
    }
  };

  const cot = [
    {
      khoa: 'hoVaTen',
      tieuDe: 'Nhân viên',
      hienThi: (d) => (
        <>
          {d.hoVaTen} <span className="chuPhu">{d.maNhanVien}</span>
        </>
      ),
    },
    { khoa: 'tenPhongBan', tieuDe: 'Phòng ban' },
    { khoa: 'soNgayCongThucTe', tieuDe: 'Công', canPhai: true },
    { khoa: 'luongTheoCong', tieuDe: 'Lương theo công', canPhai: true, hienThi: (d) => dinhDangTien(d.luongTheoCong) },
    { khoa: 'luongLamThemOT', tieuDe: 'OT', canPhai: true, hienThi: (d) => dinhDangTien(d.luongLamThemOT) },
    {
      khoa: 'thuongKPI',
      tieuDe: 'Thưởng/Khấu trừ',
      canPhai: true,
      hienThi: (d) => (
        <span
          title={
            d.thuongKpi !== undefined
              ? `Thưởng KPI ${dinhDangTien(d.thuongKpi)} · Khen thưởng − kỷ luật ${dinhDangTien(d.thuongPhatKhac)}`
              : undefined
          }
        >
          {dinhDangTien(d.thuongKPI)}
        </span>
      ),
    },
    { khoa: 'tongPhuCap', tieuDe: 'Phụ cấp', canPhai: true, hienThi: (d) => dinhDangTien(d.tongPhuCap) },
    { khoa: 'khauTruBaoHiem', tieuDe: 'BH', canPhai: true, hienThi: (d) => dinhDangTien(d.khauTruBaoHiem) },
    { khoa: 'khauTruThueTNCN', tieuDe: 'Thuế', canPhai: true, hienThi: (d) => dinhDangTien(d.khauTruThueTNCN) },
    { khoa: 'thucLinh', tieuDe: 'Thực lĩnh', canPhai: true, hienThi: (d) => <strong>{dinhDangTien(d.thucLinh)}</strong> },
  ];

  return (
    <>
      <div className="dauTrangNghiepVu">
        <div>
          <button type="button" className="lienKet" onClick={onQuayLai}>
            <ArrowLeft size={14} /> Danh sách bảng lương
          </button>
          <h1 className="tieuDeTrang">
            Bảng lương tháng {bang ? kyLuong(bang) : ''} {bang && <ChipTrangThai trangThai={bang.trangThai} kieu="chip" />}
          </h1>
          {bang && (
            <div className="chuPhu">
              {bang.maBangLuong} · {bang.soPhieu} phiếu · công chuẩn {bang.ngayCongChuan} ngày · lập bởi {bang.tenNguoiLap}
              {bang.tenNguoiDuyet ? ` · duyệt bởi ${bang.tenNguoiDuyet}` : ''}
            </div>
          )}
        </div>
        {bang && (
          <div className="hangNutPhai">
            <NutBam bienThe="phu" bieuTuong={Download} disabled={dangGui} onClick={taiExcel}>
              Xuất Excel
            </NutBam>
            {laHR && laNhap && (
              <>
                <NutBam bienThe="phu" bieuTuong={RefreshCw} disabled={dangGui} onClick={() => setDangTinhLai(true)}>
                  Tính lại
                </NutBam>
                <NutBam bienThe="phu" bieuTuong={Trash2} disabled={dangGui} onClick={() => setDangXoa(true)}>
                  Xóa
                </NutBam>
                <NutBam bieuTuong={Send} disabled={dangGui} onClick={() => thucHien('guiDuyet')}>
                  Gửi duyệt
                </NutBam>
              </>
            )}
            {laHR && bang.trangThai === 'CHO_DUYET' && (
              <NutBam bienThe="phu" bieuTuong={Undo2} disabled={dangGui} onClick={() => setDangThuHoi(true)}>
                Thu hồi
              </NutBam>
            )}
            {laGiamDoc && bang.trangThai === 'CHO_DUYET' && bang.duocDuyet && (
              <>
                <NutBam bienThe="phu" bieuTuong={Undo2} disabled={dangGui} onClick={() => setDangTraLai(true)}>
                  Trả lại
                </NutBam>
                <NutBam bieuTuong={Check} disabled={dangGui} onClick={() => setDangDuyet(true)}>
                  Duyệt
                </NutBam>
              </>
            )}
          </div>
        )}
      </div>

      {bang && (
        <div style={LUOI_THE}>
          <TheThongKe tieuDe="Tổng chi phí lương" giaTri={dinhDangTien(bang.tongChiPhiLuong)} moTa="Tổng thu nhập trước khấu trừ" />
          <TheThongKe tieuDe="Số phiếu" giaTri={bang.soPhieu} moTa={laNhap && laHR ? 'Bấm một dòng để sửa phiếu' : 'Bấm một dòng để xem'} />
        </div>
      )}
      {bang?.trangThai === 'BAN_NHAP' && bang?.lyDoTraLaiGanNhat && (
        <div className="thongBao canhBao" style={{ marginBottom: 12 }}>
          <strong>Lý do Giám đốc trả lại gần nhất:</strong> {bang.lyDoTraLaiGanNhat}
        </div>
      )}
      <ThanhLoc
        tuKhoa={tuKhoa}
        onDoiTuKhoa={(v) => {
          setTuKhoa(v);
          setTrang(1);
        }}
        goiYTim="Mã hoặc tên nhân viên..."
        boLoc={[{ khoa: 'phongBanId', nhan: 'Phòng ban', luaChon: dsPhongBan.map((pb) => ({ giaTri: pb.id, nhan: pb.tenPhongBan })) }]}
        giaTriLoc={{ phongBanId }}
        onDoiLoc={(_, v) => {
          setPhongBanId(v);
          setTrang(1);
        }}
      />
      <ThongBaoLoi loi={loi} onThuLai={ketQua === null ? tai : undefined} />
      {thongBao && <div className="thongBao thanhCong">{thongBao}</div>}
      <BangDuLieu
        cot={cot}
        duLieu={ketQua?.items ?? []}
        dangTai={ketQua === null && !loi}
        onHanhDong={(d) => setDangXem(d)}
        thongBaoRong="Không có phiếu lương phù hợp"
      />
      <PhanTrang phanTrang={ketQua?.phanTrang} onDoiTrang={setTrang} />

      {dangXem && (
        <HopThoai
          tieuDe={`Phiếu lương ${dangXem.hoVaTen} (${dangXem.maNhanVien})`}
          onDong={() => setDangXem(null)}
          chanTrang={
            <>
              <NutBam bienThe="phu" onClick={() => setDangXem(null)}>
                Đóng
              </NutBam>
              {laHR && laNhap && dangXem.nhanVienId !== nhanVienIdCuaToi && (
                <NutBam
                  onClick={() => {
                    const p = dangXem;
                    setDangXem(null);
                    setDangSua(p);
                  }}
                >
                  Sửa phiếu
                </NutBam>
              )}
            </>
          }
        >
          <ChiTietPhieuLuong phieu={dangXem} />
        </HopThoai>
      )}
      {dangTinhLai && (
        <HopThoaiXacNhan
          tieuDe="Tính lại bảng lương"
          noiDung="Tính lại sẽ tính lại toàn bộ phiếu từ dữ liệu gốc và bỏ mọi chỉnh sửa tay trên phiếu lương. Bạn có muốn tiếp tục?"
          nhanXacNhan="Tính lại"
          onXacNhan={async () => {
            await thucHien('tinhLai');
            setDangTinhLai(false);
          }}
          onDong={() => setDangTinhLai(false)}
        />
      )}
      {dangSua && (
        <HopThoaiBieuMau
          tieuDe={`Sửa phiếu lương ${dangSua.hoVaTen} (${dangSua.maNhanVien})`}
          moTa={`Lương cơ bản ${dinhDangTien(dangSua.luongCoBan)}, bảo hiểm ${dinhDangTien(dangSua.khauTruBaoHiem)}. Thuế TNCN tự tính lại; đổi ngày công mà giữ nguyên phụ cấp thì phụ cấp tự chia lại theo hợp đồng.`}
          truong={[
            { ten: 'soNgayCongThucTe', nhan: `Ngày công (tối đa ${dangSua.ngayCongChuan}, bước 0.5)`, kieu: 'number', batBuoc: true },
            { ten: 'luongLamThemOT', nhan: 'Lương làm thêm', kieu: 'number', batBuoc: true },
            {
              ten: 'thuongKPI',
              nhan: 'Thưởng / khấu trừ',
              // Rà soát B11: ô số nhưng cho phép âm (khoản khấu trừ bồi thường)
              kieu: 'number',
              giaTriNhoNhat: null,
              ghiChu: 'Tổng thưởng KPI + khen thưởng − kỷ luật; số âm nếu là khoản khấu trừ bồi thường thiệt hại',
              batBuoc: true,
            },
            { ten: 'tongPhuCap', nhan: 'Phụ cấp', kieu: 'number', batBuoc: true },
            { ten: 'khauTruBaoHiem', nhan: 'Khấu trừ bảo hiểm', kieu: 'number', batBuoc: true },
            {
              ten: 'khauTruThueTNCN',
              nhan: 'Thuế TNCN',
              kieu: 'number',
              batBuoc: true,
              ghiChu: 'Để nguyên để tự tính lại khi đổi thu nhập, hoặc sửa tay khi có giảm trừ người phụ thuộc',
            },
          ]}
          giaTriBanDau={Object.fromEntries(
            ['soNgayCongThucTe', 'luongLamThemOT', 'thuongKPI', 'tongPhuCap', 'khauTruBaoHiem', 'khauTruThueTNCN'].map((k) => [
              k,
              String(dangSua[k]),
            ]),
          )}
          onGui={async (giaTri) => {
            const body = Object.fromEntries(
              Object.entries(giaTri)
                .map(([k, v]) => [k, Number(v)])
                .filter(([k, v]) => v !== dangSua[k]),
            );
            if (Object.values(body).some(Number.isNaN)) throw new Error('Các khoản phải là số');
            if (!Object.keys(body).length) throw new Error('Không có thông tin nào thay đổi');
            await goiApi.patch(`/phieuLuong/${dangSua.id}`, body);
            setDangSua(null);
            baoThanhCong('Cập nhật phiếu lương thành công');
            tai();
          }}
          onDong={() => setDangSua(null)}
        />
      )}
      {dangThuHoi && (
        <HopThoaiBieuMau
          tieuDe={`Thu hồi bảng lương tháng ${kyLuong(bang)}`}
          moTa="Bảng lương sẽ quay về trạng thái bản nháp để chỉnh sửa và gửi duyệt lại."
          truong={[{ ten: 'lyDo', nhan: 'Lý do thu hồi', kieu: 'textarea', batBuoc: true }]}
          nhanNutGui="Thu hồi"
          onGui={async (giaTri) => {
            const kq = await goiApi.post(`/bangLuong/${bangId}/thuHoi`, { lyDo: giaTri.lyDo });
            setDangThuHoi(false);
            baoThanhCong(kq.message);
            taiLaiViecCanChuY?.();
            tai();
          }}
          onDong={() => setDangThuHoi(false)}
        />
      )}
      {dangTraLai && (
        <HopThoaiBieuMau
          tieuDe={`Trả lại bảng lương tháng ${kyLuong(bang)}`}
          truong={[{ ten: 'lyDo', nhan: 'Lý do trả lại', kieu: 'textarea', batBuoc: true }]}
          nhanNutGui="Trả lại"
          onGui={async (giaTri) => {
            const kq = await goiApi.post(`/bangLuong/${bangId}/traLai`, { lyDo: giaTri.lyDo });
            setDangTraLai(false);
            baoThanhCong(kq.message);
            taiLaiViecCanChuY?.();
            tai();
          }}
          onDong={() => setDangTraLai(false)}
        />
      )}
      {dangDuyet && (
        <HopThoai
          tieuDe={`Duyệt bảng lương tháng ${kyLuong(bang)}?`}
          onDong={() => setDangDuyet(false)}
          chanTrang={
            <>
              <NutBam bienThe="phu" onClick={() => setDangDuyet(false)}>
                Hủy
              </NutBam>
              <NutBam
                bieuTuong={Check}
                disabled={dangGui}
                onClick={async () => {
                  await thucHien('duyet');
                  setDangDuyet(false);
                }}
              >
                {dangGui ? 'Đang duyệt...' : 'Duyệt'}
              </NutBam>
            </>
          }
        >
          Sau khi duyệt, {bang.soPhieu} phiếu lương được công bố cho nhân viên và không thể sửa, tính lại hay xóa. Tổng chi phí lương:{' '}
          <strong>{dinhDangTien(bang.tongChiPhiLuong)}</strong>.
        </HopThoai>
      )}
      {dangXoa && (
        <HopThoai
          tieuDe={`Xóa bảng lương tháng ${kyLuong(bang)}?`}
          onDong={() => setDangXoa(false)}
          chanTrang={
            <>
              <NutBam bienThe="phu" onClick={() => setDangXoa(false)}>
                Hủy
              </NutBam>
              <NutBam
                bieuTuong={Trash2}
                disabled={dangGui}
                onClick={async () => {
                  if (dangGui) return;
                  setDangGui(true);
                  try {
                    await goiApi.delete(`/bangLuong/${bangId}`);
                    onQuayLai('Đã xóa bảng lương nháp');
                  } catch (e) {
                    setDangXoa(false);
                    setDangGui(false);
                    baoLoi(e.message);
                  }
                }}
              >
                {dangGui ? 'Đang xóa...' : 'Xóa'}
              </NutBam>
            </>
          }
        >
          Toàn bộ {bang.soPhieu} phiếu nháp sẽ bị xóa. Có thể lập lại bảng cho tháng này sau.
        </HopThoai>
      )}
    </>
  );
}

// ===================== Danh sách bảng lương =====================

function DanhSachBang({ laHR, onChon, thongBaoBanDau, moLapMacDinh = false, onDaMoLap }) {
  const [nam, setNam] = useState('');
  const [dsBang, setDsBang] = useState(null);
  const [thangDaCoBang, setThangDaCoBang] = useState([]);
  const [thangDaChot, setThangDaChot] = useState([]);
  const { loi, baoLoi } = useThongBao();
  const [dangLap, setDangLap] = useState(moLapMacDinh);
  const lanTaiRef = useRef(0);

  useEffect(() => {
    if (moLapMacDinh && laHR) {
      onDaMoLap?.();
    }
  }, [moLapMacDinh, laHR, onDaMoLap]);

  const tai = useCallback(() => {
    const luot = ++lanTaiRef.current;
    goiApi
      .get('/bangLuong', { params: locThamSo({ nam }) })
      .then((kq) => {
        if (luot !== lanTaiRef.current) return;
        setDsBang(kq.data);
        baoLoi('');
      })
      .catch((e) => {
        if (luot === lanTaiRef.current) baoLoi(e.message);
      });
    // Tháng đã có bảng phải tính trên mọi năm (không theo bộ lọc năm) để hộp thoại Lập bảng không đưa tháng đã lập
    if (laHR)
      goiApi
        .get('/bangLuong')
        .then((kq) => {
          if (luot === lanTaiRef.current) setThangDaCoBang(kq.data.map((b) => b.thangNam));
        })
        .catch(() => {});
  }, [nam, baoLoi, laHR]);
  useEffect(() => {
    tai();
    return () => {
      lanTaiRef.current += 1;
    };
  }, [tai]);
  useEffect(() => {
    if (laHR)
      goiApi
        .get('/chamCong/chotCong')
        .then((kq) => setThangDaChot(kq.data))
        .catch(() => {});
  }, [laHR]);

  // Tháng đã chốt công nhưng chưa có bảng lương
  const daCoBang = new Set(thangDaCoBang);
  const thangLapDuoc = thangDaChot.map((t) => t.thang).filter((t) => !daCoBang.has(t));

  const cot = [
    { khoa: 'maBangLuong', tieuDe: 'Mã bảng' },
    { khoa: 'thangNam', tieuDe: 'Kỳ lương', hienThi: kyLuong },
    { khoa: 'soPhieu', tieuDe: 'Số phiếu', canPhai: true },
    { khoa: 'tongChiPhiLuong', tieuDe: 'Tổng chi phí lương', canPhai: true, hienThi: (d) => dinhDangTien(d.tongChiPhiLuong) },
    { khoa: 'tenNguoiLap', tieuDe: 'Người lập' },
    { khoa: 'tenNguoiDuyet', tieuDe: 'Người duyệt', hienThi: (d) => d.tenNguoiDuyet ?? '—' },
    { khoa: 'ngayTao', tieuDe: 'Ngày lập', hienThi: (d) => dinhDangThoiGian(d.ngayTao) },
    { khoa: 'trangThai', tieuDe: 'Trạng thái', hienThi: (d) => <ChipTrangThai trangThai={d.trangThai} /> },
  ];

  return (
    <>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Bảng lương</h1>
          <div className="chuPhu">HR lập bảng nháp khi tháng đã chốt công → gửi duyệt → Ban Giám đốc duyệt hoặc trả lại</div>
        </div>
        <div className="hangNutPhai">
          <label className="truongForm">
            Năm
            <select value={nam} onChange={(e) => setNam(e.target.value)}>
              <option value="">Tất cả</option>
              {[namHienTai - 2, namHienTai - 1, namHienTai].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {laHR && (
            <NutBam bieuTuong={FilePlus} onClick={() => setDangLap(true)}>
              Lập bảng lương
            </NutBam>
          )}
        </div>
      </div>
      <ThongBaoLoi loi={loi} onThuLai={dsBang === null ? tai : undefined} />
      {thongBaoBanDau && !loi && <div className="thongBao thanhCong">{thongBaoBanDau}</div>}
      <BangDuLieu
        cot={cot}
        duLieu={dsBang ?? []}
        dangTai={dsBang === null && !loi}
        onHanhDong={(b) => onChon(b.id)}
        thongBaoRong="Chưa có bảng lương"
      />

      {dangLap && (
        <HopThoaiBieuMau
          tieuDe="Lập bảng lương"
          moTa={
            thangLapDuoc.length
              ? 'Phiếu được sinh từ hợp đồng hiệu lực, chấm công, đơn nghỉ đã duyệt và quyết định khen thưởng/kỷ luật trong tháng.'
              : 'Không còn tháng nào đã chốt công mà chưa có bảng lương. Hãy chốt công tháng ở mục Chấm công trước.'
          }
          truong={[
            {
              ten: 'thang',
              nhan: 'Tháng (đã chốt công)',
              kieu: 'select',
              batBuoc: true,
              luaChon: thangLapDuoc.map((t) => ({ giaTri: t, nhan: `${t.slice(5)}/${t.slice(0, 4)}` })),
            },
          ]}
          giaTriBanDau={{ thang: thangLapDuoc[0] ?? '' }}
          nhanNutGui="Lập bảng"
          onGui={async (giaTri) => {
            const kq = await goiApi.post('/bangLuong', { thang: giaTri.thang });
            setDangLap(false);
            onChon(kq.data.id);
          }}
          onDong={() => setDangLap(false)}
        />
      )}
    </>
  );
}

// ===================== Báo cáo quỹ lương =====================

function BaoCaoQuyLuong() {
  const [nam, setNam] = useState(namHienTai);
  const [baoCao, setBaoCao] = useState(null);
  const [loi, setLoi] = useState('');
  // Tăng để chạy lại lần tải (nút "Thử lại" khi lỗi tải)
  const [khoaTaiLai, setKhoaTaiLai] = useState(0);
  const taiLai = () => setKhoaTaiLai((n) => n + 1);

  useEffect(() => {
    let daHuy = false;
    goiApi
      .get('/bangLuong/baoCao', { params: { nam } })
      .then((kq) => {
        if (daHuy) return;
        setBaoCao(kq.data);
        setLoi('');
      })
      .catch((e) => {
        if (daHuy) return;
        // Bỏ báo cáo của năm trước để không hiện số liệu sai nhãn năm
        setBaoCao(null);
        setLoi(e.message);
      });
    return () => {
      daHuy = true;
    };
  }, [nam, khoaTaiLai]);

  const duLieuBieuDo = (baoCao?.theoThang ?? []).map((t) => ({ ten: `T${t.thang}`, tongThuNhap: t.tongThuNhap }));
  const tong = (khoa) => (baoCao?.theoThang ?? []).reduce((s, t) => s + t[khoa], 0);
  const cotPhongBan = [
    { khoa: 'tenPhongBan', tieuDe: 'Phòng ban' },
    { khoa: 'soNhanVien', tieuDe: 'Số phiếu', canPhai: true },
    { khoa: 'tongThuNhap', tieuDe: 'Tổng thu nhập', canPhai: true, hienThi: (d) => dinhDangTien(d.tongThuNhap) },
    { khoa: 'tongBaoHiem', tieuDe: 'Bảo hiểm', canPhai: true, hienThi: (d) => dinhDangTien(d.tongBaoHiem) },
    { khoa: 'tongThue', tieuDe: 'Thuế TNCN', canPhai: true, hienThi: (d) => dinhDangTien(d.tongThue) },
    { khoa: 'tongThucLinh', tieuDe: 'Thực lĩnh', canPhai: true, hienThi: (d) => dinhDangTien(d.tongThucLinh) },
  ];

  return (
    <>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Báo cáo quỹ lương {nam}</h1>
          <div className="chuPhu">Chỉ tính các bảng lương đã duyệt</div>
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
      <ThongBaoLoi loi={loi} onThuLai={baoCao === null ? taiLai : undefined} />
      <div style={LUOI_THE}>
        <TheThongKe
          tieuDe="Tổng quỹ lương"
          giaTri={dinhDangTien(baoCao?.tongNam ?? 0)}
          moTa={`${baoCao?.theoThang.length ?? 0} kỳ đã duyệt`}
        />
        <TheThongKe tieuDe="Bảo hiểm người lao động" giaTri={dinhDangTien(tong('tongBaoHiem'))} />
        <TheThongKe tieuDe="Thuế TNCN" giaTri={dinhDangTien(tong('tongThue'))} />
        <TheThongKe tieuDe="Tổng thực lĩnh" giaTri={dinhDangTien(tong('tongThucLinh'))} />
      </div>
      <div className="the theNoiDung" style={{ marginBottom: 16 }}>
        <div className="dauThe">
          <strong>Tổng thu nhập theo tháng</strong>
        </div>
        {duLieuBieuDo.length ? (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={duLieuBieuDo}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--mauVien)" vertical={false} />
              <XAxis dataKey="ten" />
              <YAxis tickFormatter={trieuDong} width={70} />
              <Tooltip formatter={(v) => dinhDangTien(v)} />
              <Bar dataKey="tongThuNhap" name="Tổng thu nhập" fill="var(--mauChinh)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="chuPhu">Chưa có bảng lương đã duyệt trong năm {nam}</div>
        )}
      </div>
      <BangDuLieu cot={cotPhongBan} khoaDong="phongBanId" duLieu={baoCao?.theoPhongBan ?? []} thongBaoRong="Chưa có dữ liệu" />
    </>
  );
}

// Tab Bảng lương (HR, giamDoc): danh sách / chi tiết bảng lương và báo cáo quỹ lương
function TrangBangLuong() {
  const { nguoiDung } = useXacThuc();
  const coHoSo = Boolean(nguoiDung.nhanVienId);
  const laHR = nguoiDung.vaiTro.includes('HR') && coHoSo;
  const laGiamDoc = nguoiDung.vaiTro.includes('giamDoc') && coHoSo;
  const [tab, setTab] = useState('bang');
  const [bangDangChon, setBangDangChon] = useState(null);
  const [moLapTuNhanh, setMoLapTuNhanh] = useState(false);
  const { thongBao, baoThanhCong } = useThongBao();

  const moLapBang = useCallback(() => {
    setTab('bang');
    setBangDangChon(null);
    setMoLapTuNhanh(true);
  }, []);
  useMoKhiCoThamSo('tao', moLapBang, laHR);

  const xoaCoMoLap = useCallback(() => setMoLapTuNhanh(false), []);

  return (
    <div>
      <div className="tabGachChan">
        <button type="button" className={tab === 'bang' ? 'dangChon' : ''} onClick={() => setTab('bang')}>
          Bảng lương
        </button>
        <button type="button" className={tab === 'baoCao' ? 'dangChon' : ''} onClick={() => setTab('baoCao')}>
          Báo cáo quỹ lương
        </button>
      </div>
      {tab === 'baoCao' && <BaoCaoQuyLuong />}
      {tab === 'bang' &&
        (bangDangChon ? (
          <ChiTietBang
            bangId={bangDangChon}
            laHR={laHR}
            laGiamDoc={laGiamDoc}
            nhanVienIdCuaToi={nguoiDung.nhanVienId}
            onQuayLai={(tb) => {
              baoThanhCong(typeof tb === 'string' ? tb : '');
              setBangDangChon(null);
            }}
          />
        ) : (
          <DanhSachBang
            key={moLapTuNhanh ? 'lap-nhanh' : 'danh-sach'}
            laHR={laHR}
            onChon={setBangDangChon}
            thongBaoBanDau={thongBao}
            moLapMacDinh={moLapTuNhanh}
            onDaMoLap={xoaCoMoLap}
          />
        ))}
    </div>
  );
}

export default TrangBangLuong;

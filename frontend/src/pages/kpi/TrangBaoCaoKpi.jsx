import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import goiApi from '../../services/goiApi';
import BangDuLieu from '../../components/BangDuLieu';
import TheThongKe from '../../components/TheThongKe';
import ThongBaoLoi from '../../components/ThongBaoLoi';

// Thứ tự và màu xếp loại (tốt -> kém), khớp THAM_SO_KPI ở backend
const XEP_LOAI = [
  ['XUAT_SAC', 'Xuất sắc', '#15803d'],
  ['TOT', 'Tốt', '#22c55e'],
  ['KHA', 'Khá', '#eab308'],
  ['TRUNG_BINH', 'Trung bình', '#f97316'],
  ['YEU', 'Yếu', '#dc2626'],
];

// Tab Báo cáo: xếp loại KPI theo kỳ và phòng ban (HR, giamDoc toàn công ty; quanLy phòng mình)
function TrangBaoCaoKpi() {
  const [dsKy, setDsKy] = useState([]);
  const [dangTaiKy, setDangTaiKy] = useState(true);
  const [kyId, setKyId] = useState('');
  const [baoCao, setBaoCao] = useState(null);
  // Tách lỗi của hai lần tải chạy song song: lần này thành công không xóa mất lỗi của lần kia
  const [loiKy, setLoiKy] = useState('');
  const [loiBaoCao, setLoiBaoCao] = useState('');
  const loi = loiKy || loiBaoCao;
  // Tăng để chạy lại các lần tải (nút "Thử lại" khi lỗi tải)
  const [khoaTaiLai, setKhoaTaiLai] = useState(0);
  const taiLai = () => setKhoaTaiLai((n) => n + 1);

  useEffect(() => {
    goiApi
      .get('/kyDanhGiaKPI')
      .then((kq) => {
        setDsKy(kq.data);
        setLoiKy('');
        // Mặc định kỳ gần nhất đã có phiếu nghiệm thu
        const ky = kq.data.find((k) => k.soPhieuDaDuyet > 0) ?? kq.data[0];
        // Thử lại không ghi đè kỳ người dùng đã chọn
        if (ky) setKyId((cu) => cu || String(ky.id));
      })
      .catch((e) => setLoiKy(e.message))
      .finally(() => setDangTaiKy(false));
  }, [khoaTaiLai]);

  useEffect(() => {
    if (!kyId) return;
    let daHuy = false;
    goiApi
      .get('/phieuDanhGiaKPI/baoCao', { params: { kyDanhGiaId: kyId } })
      .then((kq) => {
        if (daHuy) return;
        setBaoCao(kq.data);
        setLoiBaoCao('');
      })
      .catch((e) => {
        if (daHuy) return;
        setBaoCao(null);
        setLoiBaoCao(e.message);
      });
    return () => {
      daHuy = true;
    };
  }, [kyId, khoaTaiLai]);

  const tong = baoCao?.tongHop;
  const duLieuBieuDo = (baoCao?.theoPhongBan ?? []).map((pb) => ({
    ten: pb.tenPhongBan,
    ...Object.fromEntries(XEP_LOAI.map(([ma]) => [ma, pb.theoXepLoai[ma] ?? 0])),
  }));
  const cot = [
    { khoa: 'tenPhongBan', tieuDe: 'Phòng ban' },
    { khoa: 'soPhieu', tieuDe: 'Số phiếu', canPhai: true },
    { khoa: 'daDuyet', tieuDe: 'Đã nghiệm thu', canPhai: true, sapXep: false, hienThi: (d) => d.theoTrangThai.DA_DUYET },
    { khoa: 'diemTrungBinh', tieuDe: 'Điểm TB', canPhai: true, hienThi: (d) => d.diemTrungBinh ?? '—' },
    ...XEP_LOAI.map(([ma, nhan]) => ({ khoa: ma, tieuDe: nhan, canPhai: true, sapXep: false, hienThi: (d) => d.theoXepLoai[ma] ?? 0 })),
  ];

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Báo cáo xếp loại KPI</h1>
          <div className="chuPhu">Chỉ tính phiếu đã nghiệm thu · điểm tổng = trung bình có trọng số điểm nghiệm thu (thang 10)</div>
        </div>
        <label className="truongForm">
          Kỳ đánh giá
          <select value={kyId} onChange={(e) => setKyId(e.target.value)}>
            {dsKy.map((k) => (
              <option key={k.id} value={k.id}>
                {k.tenKyDanhGia}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ThongBaoLoi loi={loi} onThuLai={baoCao === null ? taiLai : undefined} />
      {!loi && !dangTaiKy && dsKy.length === 0 && <div className="thongBao canhBao">Chưa có kỳ đánh giá nào</div>}
      {tong && (
        <>
          <div
            className="luoiThongKe"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}
          >
            <TheThongKe
              tieuDe="Tổng số phiếu"
              giaTri={tong.soPhieu}
              moTa={`${tong.theoTrangThai.CHO_DUYET} chờ nghiệm thu · ${tong.theoTrangThai.BAN_NHAP} nháp`}
            />
            <TheThongKe tieuDe="Đã nghiệm thu" giaTri={tong.theoTrangThai.DA_DUYET} />
            <TheThongKe tieuDe="Điểm trung bình" giaTri={tong.diemTrungBinh ?? '—'} />
            <TheThongKe
              tieuDe="Xuất sắc + Tốt"
              giaTri={tong.theoXepLoai.XUAT_SAC + tong.theoXepLoai.TOT}
              moTa={`${tong.theoXepLoai.YEU} xếp loại Yếu`}
              trangThai={tong.theoXepLoai.YEU ? 'canhBao' : 'thanhCong'}
            />
          </div>
          <div className="chuPhu" style={{ marginBottom: 16 }}>
            Thưởng KPI = hệ số × 10% lương hợp đồng × số tháng của kỳ (Xuất sắc 1.3 · Tốt 1.1 · Khá 1.0 · Trung bình 0.5 · Yếu 0), trả một
            lần vào bảng lương tháng nghiệm thu phiếu.
          </div>
          {duLieuBieuDo.length > 0 && (
            <div className="the" style={{ padding: 16, marginBottom: 16 }}>
              <h3 style={{ marginTop: 0 }}>Phân bố xếp loại theo phòng ban</h3>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={duLieuBieuDo}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="ten" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  {XEP_LOAI.map(([ma, nhan, mau]) => (
                    <Bar key={ma} dataKey={ma} name={nhan} stackId="xl" fill={mau} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <BangDuLieu cot={cot} khoaDong="tenPhongBan" duLieu={baoCao.theoPhongBan} thongBaoRong="Kỳ này chưa có phiếu đánh giá" />
        </>
      )}
    </div>
  );
}

export default TrangBaoCaoKpi;

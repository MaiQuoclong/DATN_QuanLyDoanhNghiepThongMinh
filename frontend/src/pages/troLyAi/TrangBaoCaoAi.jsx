import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, History, Send, Square } from 'lucide-react';
import goiApi from '../../services/goiApi';
import BangDuLieu from '../../components/BangDuLieu';
import NutBam from '../../components/NutBam';
import '../../components/ThanhLoc.css';
import BieuDoKetQua from '../../components/baoCaoAi/BieuDoKetQua';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import { layGoiYBaoCao } from '../../utils/cauHoiSoLieu';

// Báo cáo AI tốn 1-2 lần gọi LLM + 1 truy vấn: chờ lâu hơn mặc định 10s của goiApi (backend tự cắt ở AI_TIMEOUT_MS)
const THOI_GIAN_CHO_BAO_CAO = 40000;
const SO_LICH_SU_TOI_DA = 10;

const MO_TA_PHAM_VI = {
  TOAN_CONG_TY: 'toàn công ty',
  PHONG_BAN: 'phòng ban bạn phụ trách (lương/hợp đồng: của bạn)',
  CA_NHAN: 'dữ liệu của chính bạn',
  HE_THONG: 'tài khoản, vai trò, nhật ký hệ thống',
};

const NHAN_COT_PHO_BIEN = {
  tenPhongBan: 'Phòng ban',
  maPhongBan: 'Mã phòng ban',
  hoVaTen: 'Họ và tên',
  maNhanVien: 'Mã NV',
  tenChucDanh: 'Chức danh',
  soNhanVien: 'Số nhân viên',
  tongChiPhiLuong: 'Tổng chi phí lương',
  tongThuNhap: 'Tổng thu nhập',
  thucLinh: 'Thực lĩnh',
  luongCoBan: 'Lương cơ bản',
  khauTruBaoHiem: 'Bảo hiểm',
  khauTruThueTNCN: 'Thuế TNCN',
  thang: 'Tháng',
  nam: 'Năm',
  diemTong: 'Điểm KPI',
  diemTrungBinh: 'Điểm TB',
  soNgayPhep: 'Số ngày phép',
  soNgayDaNghi: 'Đã nghỉ',
  conLai: 'Còn lại',
  soLanDiMuon: 'Lần đi muộn',
  tenDangNhap: 'Tài khoản',
  trangThai: 'Trạng thái',
  soLuong: 'Số lượng',
};

function dinhDangO(gt, kieu) {
  if (gt === null || gt === undefined || gt === '') return '—';
  if (kieu === 'SO') {
    const so = Number(gt);
    if (Number.isFinite(so)) return so.toLocaleString('vi-VN');
  }
  return gt;
}

function xuatCsvKetQua(cauHoi, cot, dong) {
  const thoat = (v) => {
    const s = String(v ?? '');
    const chongCongThuc = /^[=+\-@\t\r\n]/.test(s) ? `'${s}` : s;
    return `"${chongCongThuc.replace(/"/g, '""')}"`;
  };
  const dongCsv = [cot.map((c) => thoat(NHAN_COT_PHO_BIEN[c.ten] ?? c.ten)).join(','), ...dong.map((d) => d.map(thoat).join(','))];
  const blob = new Blob(['\uFEFF' + dongCsv.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BaoCaoAI_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Tab Báo cáo dữ liệu (Text-to-SQL), mọi vai trò; phạm vi do backend giới hạn
function TrangBaoCaoAi() {
  const { nguoiDung } = useXacThuc();
  const khoaLuu = `smartHrm_baoCaoAi_${nguoiDung?.nguoiDungId ?? 0}`;
  const [cheDoPhamVi, setCheDoPhamVi] = useState(null);
  const [aiKhaDung, setAiKhaDung] = useState(true);
  const goiY = layGoiYBaoCao(nguoiDung?.vaiTro, cheDoPhamVi);

  useEffect(() => {
    let conGan = true;
    goiApi
      .get('/baoCaoAi/phamVi')
      .then((kq) => conGan && setCheDoPhamVi(kq.data?.cheDoPhamVi ?? null))
      .catch(() => {});
    goiApi
      .get('/sucKhoe')
      .then((kq) => conGan && setAiKhaDung(kq.data?.ai === 'HOAT_DONG'))
      .catch(() => {});
    return () => {
      conGan = false;
    };
  }, []);

  const [cauHoi, setCauHoi] = useState('');
  const [dangGui, setDangGui] = useState(false);
  const [ketQua, setKetQua] = useState(null);
  const [cauHoiDaGui, setCauHoiDaGui] = useState('');
  const [loi, setLoi] = useState('');
  const [lichSu, setLichSu] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(khoaLuu) || '[]');
    } catch {
      return [];
    }
  });
  const boHuy = useRef(null);
  useEffect(() => () => boHuy.current?.abort(), []);

  const dungGui = () => boHuy.current?.abort();

  const gui = async (noiDung = cauHoi) => {
    const cauHoiGon = noiDung.trim();
    if (cauHoiGon.length < 5 || dangGui) return;
    setDangGui(true);
    setLoi('');
    const dieuKhien = new AbortController();
    boHuy.current = dieuKhien;
    try {
      const kq = await goiApi.post(
        '/baoCaoAi/truyVan',
        { cauHoi: cauHoiGon },
        { timeout: THOI_GIAN_CHO_BAO_CAO, signal: dieuKhien.signal },
      );
      setKetQua(kq.data);
      setCauHoiDaGui(cauHoiGon);
      if (kq.data?.loaiPhanHoi === 'KET_QUA') {
        setLichSu((cu) => {
          const moi = [{ cauHoi: cauHoiGon, ketQua: kq.data }, ...cu.filter((m) => m.cauHoi !== cauHoiGon)].slice(0, SO_LICH_SU_TOI_DA);
          try {
            sessionStorage.setItem(khoaLuu, JSON.stringify(moi));
          } catch {
            // Bỏ qua nếu sessionStorage đầy
          }
          return moi;
        });
      }
    } catch (e) {
      const daHuy = e?.code === 'ERR_CANCELED' || e?.name === 'CanceledError' || dieuKhien.signal.aborted;
      // E10: Không xóa ketQua cũ khi câu mới lỗi hoặc bị hủy
      if (!daHuy) setLoi(e.message);
    } finally {
      if (boHuy.current === dieuKhien) boHuy.current = null;
      setDangGui(false);
    }
  };

  // Chuyển từ Trợ lý AI (gợi ý câu hỏi số liệu): điền sẵn và hỏi luôn, mỗi lần điều hướng chỉ một lần (StrictMode)
  const { key: khoaViTri, state: trangThaiViTri } = useLocation();
  const daHoiTheoViTri = useRef(null);
  useEffect(() => {
    const cauHoiChuyenToi = trangThaiViTri?.cauHoi;
    if (!cauHoiChuyenToi || daHoiTheoViTri.current === khoaViTri) return;
    daHoiTheoViTri.current = khoaViTri;
    setCauHoi(cauHoiChuyenToi);
    gui(cauHoiChuyenToi);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy theo lần điều hướng; gui đổi mỗi lần render
  }, [khoaViTri, trangThaiViTri]);

  const cot = (ketQua?.cot ?? []).map((c, i) => ({
    khoa: String(i),
    tieuDe: NHAN_COT_PHO_BIEN[c.ten] ?? c.ten,
    canPhai: c.kieu === 'SO',
    hienThi: (d) => dinhDangO(d[String(i)], c.kieu),
  }));
  const duLieu = (ketQua?.dong ?? []).map((d, i) => ({ _stt: i, ...Object.fromEntries(d.map((gt, j) => [String(j), gt])) }));

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Báo cáo dữ liệu bằng AI</h1>
          <div className="chuPhu">
            Đặt câu hỏi bằng tiếng Việt, AI lập truy vấn chỉ đọc (tối đa 200 dòng) và vẽ biểu đồ khi phù hợp
            {cheDoPhamVi && MO_TA_PHAM_VI[cheDoPhamVi] && (
              <>
                {' · '}
                <strong>Phạm vi dữ liệu: {MO_TA_PHAM_VI[cheDoPhamVi]}</strong>
              </>
            )}
          </div>
        </div>
      </div>

      {!aiKhaDung && (
        <div className="thongBao canhBao">
          Dịch vụ Trợ lý AI hiện đang tạm ngưng hoặc khởi động. Vui lòng thử lại sau ít phút để chạy báo cáo mới.
        </div>
      )}

      <form
        className="the"
        style={{ padding: 16, marginBottom: 16, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
        onSubmit={(e) => {
          e.preventDefault();
          gui();
        }}
      >
        <input
          className="oLoc"
          style={{ flex: '1 1 280px', minWidth: 0, height: 38, padding: '0 12px', fontSize: 14 }}
          value={cauHoi}
          maxLength={500}
          placeholder="VD: Số ngày nghỉ phép đã dùng theo phòng ban năm nay"
          onChange={(e) => setCauHoi(e.target.value)}
          disabled={dangGui}
        />
        {dangGui ? (
          <NutBam type="button" bienThe="phu" bieuTuong={Square} onClick={dungGui}>
            Dừng
          </NutBam>
        ) : (
          <NutBam type="submit" bieuTuong={Send} disabled={cauHoi.trim().length < 5}>
            Lập báo cáo
          </NutBam>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', width: '100%' }}>
          {goiY.map((g) => (
            <NutBam
              key={g}
              type="button"
              bienThe="ma"
              style={{ whiteSpace: 'normal', textAlign: 'left', height: 'auto', padding: '6px 10px', maxWidth: '100%' }}
              disabled={dangGui}
              onClick={() => {
                setCauHoi(g);
                gui(g);
              }}
            >
              {g}
            </NutBam>
          ))}
        </div>
        {lichSu.length > 0 && (
          <div
            style={{
              display: 'flex',
              gap: 6,
              flexWrap: 'wrap',
              alignItems: 'center',
              width: '100%',
              paddingTop: 6,
              borderTop: '1px solid var(--mauVien)',
            }}
          >
            <span className="chuPhu" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
              <History size={13} /> Lịch sử phiên này:
            </span>
            {lichSu.map((muc) => (
              <button
                key={muc.cauHoi}
                type="button"
                className="nutMa"
                disabled={dangGui}
                style={{
                  border: '1px solid var(--mauVien)',
                  background: cauHoiDaGui === muc.cauHoi ? 'var(--mauChinhNhat)' : 'transparent',
                  borderRadius: 999,
                  padding: '3px 10px',
                  fontSize: 12,
                  cursor: dangGui ? 'not-allowed' : 'pointer',
                  color: 'var(--mauChu)',
                }}
                onClick={() => {
                  setCauHoi(muc.cauHoi);
                  setCauHoiDaGui(muc.cauHoi);
                  setKetQua(muc.ketQua);
                  setLoi('');
                }}
              >
                {muc.cauHoi.length > 45 ? `${muc.cauHoi.slice(0, 45)}…` : muc.cauHoi}
              </button>
            ))}
          </div>
        )}
      </form>

      {loi && <div className="thongBao loi">{loi}</div>}
      {dangGui && <div className="thongBao">AI đang phân tích câu hỏi và truy vấn dữ liệu báo cáo...</div>}

      {ketQua && ketQua.loaiPhanHoi !== 'KET_QUA' && (
        <div className={`thongBao ${ketQua.loaiPhanHoi === 'DU_PHONG' ? 'canhBao' : 'loi'}`}>
          {ketQua.lyDo || 'Không lập được báo cáo cho câu hỏi này'}
        </div>
      )}

      {ketQua?.loaiPhanHoi === 'KET_QUA' && (
        <>
          <div
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}
          >
            <div className="chuPhu">
              <strong>{cauHoiDaGui}</strong>
              {ketQua.giaiThich && <> · {ketQua.giaiThich}</>} · {ketQua.soDong} dòng
              {ketQua.biCatBot && ' (đã cắt bớt, hãy thu hẹp câu hỏi để xem đủ)'}
              {MO_TA_PHAM_VI[ketQua.phamVi] && ` · phạm vi: ${MO_TA_PHAM_VI[ketQua.phamVi]}`}
            </div>
            {(ketQua.dong?.length ?? 0) > 0 && (
              <NutBam bienThe="phu" bieuTuong={Download} onClick={() => xuatCsvKetQua(cauHoiDaGui, ketQua.cot, ketQua.dong)}>
                Xuất CSV
              </NutBam>
            )}
          </div>
          <BieuDoKetQua bieuDo={ketQua.bieuDo} cot={ketQua.cot} dong={ketQua.dong} />
          <BangDuLieu cot={cot} duLieu={duLieu} khoaDong="_stt" thongBaoRong="Không có dữ liệu phù hợp" />
          <div className="chuPhu" style={{ marginTop: 8, fontSize: 12 }}>
            Lưu ý: Số liệu thống kê do AI tổng hợp tự động để tham khảo nhanh; với các quyết định tài chính/lương, vui lòng đối chiếu tại
            màn hình Bảng lương chính thức.
          </div>
        </>
      )}
    </div>
  );
}

export default TrangBaoCaoAi;

import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Send } from 'lucide-react';
import goiApi from '../../services/goiApi';
import BangDuLieu from '../../components/BangDuLieu';
import NutBam from '../../components/NutBam';
import BieuDoKetQua from '../../components/baoCaoAi/BieuDoKetQua';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import { layGoiYBaoCao } from '../../utils/cauHoiSoLieu';

// Báo cáo AI tốn 1-2 lần gọi LLM + 1 truy vấn: chờ lâu hơn mặc định 10s của goiApi (backend tự cắt ở AI_TIMEOUT_MS)
const THOI_GIAN_CHO_BAO_CAO = 40000;

const MO_TA_PHAM_VI = {
  PHONG_BAN: 'phòng ban bạn phụ trách (lương/hợp đồng: của bạn)',
  CA_NHAN: 'dữ liệu của chính bạn',
  HE_THONG: 'tài khoản, vai trò, nhật ký hệ thống',
};

// Tab Báo cáo dữ liệu (Text-to-SQL), mọi vai trò; phạm vi do backend giới hạn: giamDoc/HR toàn công ty,
// quanLy phòng mình phụ trách, nhanVien dữ liệu của mình, Admin dữ liệu hệ thống
function TrangBaoCaoAi() {
  const { nguoiDung } = useXacThuc();
  const [cheDoPhamVi, setCheDoPhamVi] = useState(null);
  const goiY = layGoiYBaoCao(nguoiDung?.vaiTro, cheDoPhamVi);
  useEffect(() => {
    let conGan = true;
    goiApi
      .get('/baoCaoAi/phamVi')
      .then((kq) => conGan && setCheDoPhamVi(kq.data?.cheDoPhamVi ?? null))
      .catch(() => {}); // lỗi thì giữ câu gợi ý đoán theo vai trò
    return () => {
      conGan = false;
    };
  }, []);
  const [cauHoi, setCauHoi] = useState('');
  const [dangGui, setDangGui] = useState(false);
  const [ketQua, setKetQua] = useState(null);
  const [cauHoiDaGui, setCauHoiDaGui] = useState('');
  const [loi, setLoi] = useState('');
  const [hienSql, setHienSql] = useState(false);

  const gui = async (noiDung = cauHoi) => {
    const cauHoiGon = noiDung.trim();
    if (cauHoiGon.length < 5 || dangGui) return;
    setDangGui(true);
    setLoi('');
    try {
      const kq = await goiApi.post('/baoCaoAi/truyVan', { cauHoi: cauHoiGon }, { timeout: THOI_GIAN_CHO_BAO_CAO });
      setKetQua(kq.data);
      setCauHoiDaGui(cauHoiGon);
      setHienSql(false);
    } catch (e) {
      setKetQua(null);
      setLoi(e.message);
    } finally {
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

  const cot = (ketQua?.cot ?? []).map((c, i) => ({ khoa: String(i), tieuDe: c.ten, canPhai: c.kieu === 'SO' }));
  const duLieu = (ketQua?.dong ?? []).map((d, i) => ({ _stt: i, ...Object.fromEntries(d.map((gt, j) => [String(j), gt ?? '—'])) }));

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Báo cáo dữ liệu bằng AI</h1>
          <div className="chuPhu">Đặt câu hỏi bằng tiếng Việt, AI lập truy vấn chỉ đọc (tối đa 200 dòng) và vẽ biểu đồ khi phù hợp</div>
        </div>
      </div>

      <form
        className="the"
        style={{ padding: 16, marginBottom: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}
        onSubmit={(e) => {
          e.preventDefault();
          gui();
        }}
      >
        <input
          style={{ flex: '1 1 260px', minWidth: 0 }}
          value={cauHoi}
          maxLength={500}
          placeholder="VD: Số ngày nghỉ phép đã dùng theo phòng ban năm nay"
          onChange={(e) => setCauHoi(e.target.value)}
          disabled={dangGui}
        />
        <NutBam type="submit" bieuTuong={Send} disabled={dangGui || cauHoi.trim().length < 5}>
          {dangGui ? 'Đang lập báo cáo...' : 'Lập báo cáo'}
        </NutBam>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', width: '100%' }}>
          {goiY.map((g) => (
            <NutBam
              key={g}
              type="button"
              bienThe="ma"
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
      </form>

      {loi && <div className="thongBao loi">{loi}</div>}

      {ketQua && ketQua.loaiPhanHoi !== 'KET_QUA' && (
        <div className={`thongBao ${ketQua.loaiPhanHoi === 'DU_PHONG' ? 'canhBao' : 'loi'}`}>
          {ketQua.lyDo || 'Không lập được báo cáo cho câu hỏi này'}
        </div>
      )}

      {ketQua?.loaiPhanHoi === 'KET_QUA' && (
        <>
          <div className="chuPhu" style={{ marginBottom: 12 }}>
            <strong>{cauHoiDaGui}</strong>
            {ketQua.giaiThich && <> · {ketQua.giaiThich}</>} · {ketQua.soDong} dòng
            {ketQua.biCatBot && ' (đã cắt bớt, hãy thu hẹp câu hỏi để xem đủ)'}
            {MO_TA_PHAM_VI[ketQua.phamVi] && ` · phạm vi: ${MO_TA_PHAM_VI[ketQua.phamVi]}`}
          </div>
          <BieuDoKetQua bieuDo={ketQua.bieuDo} cot={ketQua.cot} dong={ketQua.dong} />
          <BangDuLieu cot={cot} duLieu={duLieu} khoaDong="_stt" thongBaoRong="Không có dữ liệu phù hợp" />
        </>
      )}

      {ketQua?.sql && (
        <div style={{ marginTop: 12 }}>
          <NutBam type="button" bienThe="ma" onClick={() => setHienSql((h) => !h)}>
            {hienSql ? 'Ẩn câu SQL' : 'Xem câu SQL đã chạy'}
          </NutBam>
          {hienSql && (
            <pre className="the" style={{ padding: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 13 }}>
              {ketQua.sql}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

export default TrangBaoCaoAi;

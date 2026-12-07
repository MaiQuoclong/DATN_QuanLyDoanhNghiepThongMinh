import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import goiApi from '../../services/goiApi';

const THOI_GIAN_CHO = 40000;
const SO_DONG_HIEN = 10;

// Gợi ý dưới câu trả lời của tab chat khi câu hỏi là số liệu: xem nhanh kết quả Text-to-SQL ngay trong khung chat
// (gọi cùng API /baoCaoAi/truyVan nên phạm vi/nhật ký giống tab Báo cáo; kết quả không lưu vào lịch sử chat),
// hoặc mở tab Báo cáo dữ liệu để xem biểu đồ và câu SQL.
function TheSoLieuNhanh({ cauHoi }) {
  const [trangThai, setTrangThai] = useState('chua');
  const [ketQua, setKetQua] = useState(null);
  const [loi, setLoi] = useState('');

  const xem = async () => {
    setTrangThai('dangTai');
    setLoi('');
    try {
      const kq = await goiApi.post('/baoCaoAi/truyVan', { cauHoi: cauHoi.slice(0, 500) }, { timeout: THOI_GIAN_CHO });
      setKetQua(kq.data);
      setTrangThai('xong');
    } catch (e) {
      setLoi(e.message);
      setTrangThai('chua');
    }
  };

  const dong = ketQua?.dong ?? [];
  return (
    <div className="goiYBaoCao">
      <div className="dongGoiY">
        <BarChart3 size={14} />
        <span>Đây có vẻ là câu hỏi số liệu (trợ lý chat chỉ tra cứu quy chế).</span>
        {trangThai !== 'xong' && (
          <button type="button" className="nutLienKet" onClick={xem} disabled={trangThai === 'dangTai'}>
            {trangThai === 'dangTai' ? 'Đang lấy số liệu...' : 'Xem số liệu ngay'}
          </button>
        )}
        <Link to="/troLyAi/baoCao" state={{ cauHoi }}>
          Mở Báo cáo dữ liệu
        </Link>
      </div>
      {loi && <div className="loiSoLieu">{loi}</div>}
      {ketQua && ketQua.loaiPhanHoi !== 'KET_QUA' && (
        <div className="loiSoLieu">{ketQua.lyDo || 'Không lập được báo cáo cho câu hỏi này'}</div>
      )}
      {ketQua?.loaiPhanHoi === 'KET_QUA' && (
        <div className="bangSoLieuNhanh">
          {ketQua.giaiThich && <div className="chuPhu">{ketQua.giaiThich}</div>}
          {dong.length === 0 ? (
            <div className="chuPhu">Không có dữ liệu phù hợp</div>
          ) : (
            <table>
              <thead>
                <tr>
                  {ketQua.cot.map((c, i) => (
                    // SQL có thể trả hai cột trùng tên (a.id, b.id): khóa kèm vị trí
                    <th key={`${i}-${c.ten}`}>{c.ten}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dong.slice(0, SO_DONG_HIEN).map((d, i) => (
                  // Kết quả tĩnh, không sắp xếp lại: khóa theo vị trí là ổn định
                  <tr key={i}>
                    {d.map((gt, j) => (
                      <td key={j}>{gt ?? '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {dong.length > SO_DONG_HIEN && <div className="chuPhu">Còn {dong.length - SO_DONG_HIEN} dòng, mở Báo cáo dữ liệu để xem đủ</div>}
        </div>
      )}
    </div>
  );
}

export default TheSoLieuNhanh;

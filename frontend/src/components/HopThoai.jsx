import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import './HopThoai.css';

// Ngăn xếp các hộp thoại đang mở (Đề xuất 3): nhấn Esc chỉ đóng hộp thoại trên cùng khi có modal lồng nhau
const nganXepHopThoai = [];

// Hộp thoại (modal) chung: bấm nền tối hoặc Esc để đóng. chanTrang: các nút ở chân hộp thoại
function HopThoai({ tieuDe, onDong, children, chanTrang, rong = 520 }) {
  const maRef = useRef(null);
  const onDongRef = useRef(onDong);
  useEffect(() => {
    onDongRef.current = onDong;
  }, [onDong]);

  useEffect(() => {
    const ma = Symbol('hopThoai');
    maRef.current = ma;
    nganXepHopThoai.push(ma);
    const dongKhiEsc = (e) => {
      if (e.key === 'Escape' && nganXepHopThoai[nganXepHopThoai.length - 1] === ma) {
        onDongRef.current?.();
      }
    };
    document.addEventListener('keydown', dongKhiEsc);
    return () => {
      document.removeEventListener('keydown', dongKhiEsc);
      const viTri = nganXepHopThoai.lastIndexOf(ma);
      if (viTri !== -1) nganXepHopThoai.splice(viTri, 1);
    };
  }, []);

  return (
    <div className="nenHopThoai" onMouseDown={(e) => e.target === e.currentTarget && onDong?.()}>
      <div className="hopThoai the" style={{ maxWidth: rong }} role="dialog" aria-modal="true">
        <div className="dauHopThoai">
          <h2>{tieuDe}</h2>
          <button type="button" className="nutDong" onClick={() => onDong?.()} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <div className="thanHopThoai">{children}</div>
        {chanTrang && <div className="chanHopThoai">{chanTrang}</div>}
      </div>
    </div>
  );
}

export default HopThoai;

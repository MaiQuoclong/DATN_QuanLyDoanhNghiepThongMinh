import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import './HopThoai.css';

// Ngăn xếp các hộp thoại đang mở (Đề xuất 3): nhấn Esc / Focus Trap chỉ tác động lên hộp thoại trên cùng khi có modal lồng nhau
const nganXepHopThoai = [];
const BO_CHON_NHAP = 'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])';
const BO_CHON_FOCUS = `a[href], button:not([disabled]), ${BO_CHON_NHAP}, [tabindex]:not([tabindex="-1"])`;

function laHienThi(el) {
  return el instanceof HTMLElement && el.getClientRects().length > 0 && window.getComputedStyle(el).visibility !== 'hidden';
}

// Hộp thoại (modal) chung: bấm nền tối hoặc Esc để đóng, giữ Focus Trap bên trong và khôi phục focus khi đóng (C8.2).
function HopThoai({ tieuDe, onDong, children, chanTrang, rong = 520 }) {
  const idTieuDe = useId();
  const hopRef = useRef(null);
  const maRef = useRef(null);
  const onDongRef = useRef(onDong);
  useEffect(() => {
    onDongRef.current = onDong;
  }, [onDong]);

  useEffect(() => {
    const phanTuTruoc = document.activeElement;
    const ma = Symbol('hopThoai');
    maRef.current = ma;
    nganXepHopThoai.push(ma);

    // Chuyển focus vào ô nhập liệu đầu tiên trong thân modal (giữ nguyên nếu phần tử con đã autoFocus)
    const khung = hopRef.current;
    if (khung && !(khung.contains(document.activeElement) && document.activeElement !== khung)) {
      const than = khung.querySelector('.thanHopThoai');
      const oNhapDau = than ? Array.from(than.querySelectorAll(BO_CHON_NHAP)).find(laHienThi) : null;
      const mucDau = oNhapDau ?? Array.from(khung.querySelectorAll(BO_CHON_FOCUS)).find(laHienThi) ?? khung;
      if (mucDau instanceof HTMLElement) mucDau.focus();
    }

    const xuLyPhim = (e) => {
      if (nganXepHopThoai[nganXepHopThoai.length - 1] !== ma) return;
      if (e.key === 'Escape') {
        onDongRef.current?.();
        return;
      }
      if (e.key === 'Tab' && hopRef.current) {
        const dsFocus = Array.from(hopRef.current.querySelectorAll(BO_CHON_FOCUS)).filter(laHienThi);
        if (dsFocus.length === 0) {
          e.preventDefault();
          hopRef.current.focus();
          return;
        }
        const dau = dsFocus[0];
        const cuoi = dsFocus[dsFocus.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === dau || !hopRef.current.contains(document.activeElement)) {
            e.preventDefault();
            cuoi.focus();
          }
        } else if (document.activeElement === cuoi || !hopRef.current.contains(document.activeElement)) {
          e.preventDefault();
          dau.focus();
        }
      }
    };
    document.addEventListener('keydown', xuLyPhim);
    return () => {
      document.removeEventListener('keydown', xuLyPhim);
      const viTri = nganXepHopThoai.lastIndexOf(ma);
      if (viTri !== -1) nganXepHopThoai.splice(viTri, 1);
      if (phanTuTruoc instanceof HTMLElement && phanTuTruoc.isConnected) {
        phanTuTruoc.focus();
      }
    };
  }, []);

  return (
    <div className="nenHopThoai" onMouseDown={(e) => e.target === e.currentTarget && onDong?.()}>
      <div
        ref={hopRef}
        className="hopThoai the"
        style={{ maxWidth: rong }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTieuDe}
        tabIndex={-1}
      >
        <div className="dauHopThoai">
          <h2 id={idTieuDe}>{tieuDe}</h2>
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

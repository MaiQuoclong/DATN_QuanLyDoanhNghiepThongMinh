import { useState } from 'react';
import { Bot, Check, Copy, User } from 'lucide-react';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import { laCauHoiSoLieu, VAI_TRO_BAO_CAO } from '../../utils/cauHoiSoLieu';
import TheTrichDan from './TheTrichDan';
import TheXemTruocDon from './TheXemTruocDon';
import TheSoLieuNhanh from './TheSoLieuNhanh';
import { dinhDangThoiGian } from '../../utils/dinhDang';

const GHI_CHU_CHE_DO = {
  DU_PHONG: 'Chế độ dự phòng: trích nguyên văn quy chế liên quan (AI tạm thời không tạo được câu trả lời).',
  KHONG_TIM_THAY: 'Không có đoạn quy chế nào đủ liên quan.',
};

// D10: Render inline Markdown an toàn (**đậm**, *nghiêng*, `code`, [n] trích dẫn) không dùng dangerouslySetInnerHTML
function renderInline(doan, tienToKhoa) {
  const mau = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[\d{1,2}\])/g;
  return doan.split(mau).map((phan, i) => {
    const k = `${tienToKhoa}-${i}`;
    if (phan.startsWith('**') && phan.endsWith('**') && phan.length > 4) {
      return <strong key={k}>{renderInline(phan.slice(2, -2), `${k}b`)}</strong>;
    }
    if (phan.startsWith('*') && phan.endsWith('*') && phan.length > 2) {
      return <em key={k}>{renderInline(phan.slice(1, -1), `${k}i`)}</em>;
    }
    if (phan.startsWith('`') && phan.endsWith('`') && phan.length > 2) {
      return (
        <code key={k} style={{ background: 'rgba(0,0,0,0.06)', padding: '1px 4px', borderRadius: 4, fontSize: '0.92em' }}>
          {phan.slice(1, -1)}
        </code>
      );
    }
    const khop = /^\[(\d{1,2})\]$/.exec(phan);
    if (khop) {
      return (
        <sup key={k} className="kyHieuTrichDan">
          {khop[1]}
        </sup>
      );
    }
    return <span key={k}>{phan}</span>;
  });
}

function NoiDungMarkdown({ vanBan }) {
  const cacDong = String(vanBan ?? '').split('\n');
  const khoi = [];
  let dsHienTai = null;

  const dayDanhSach = () => {
    if (!dsHienTai) return;
    const The = dsHienTai.loai === 'ol' ? 'ol' : 'ul';
    khoi.push(
      <The key={`ds-${khoi.length}`} style={{ margin: '4px 0', paddingLeft: 20 }}>
        {dsHienTai.muc.map((m, idx) => (
          <li key={idx} style={{ margin: '2px 0' }}>
            {renderInline(m, `li-${khoi.length}-${idx}`)}
          </li>
        ))}
      </The>,
    );
    dsHienTai = null;
  };

  cacDong.forEach((dong, idx) => {
    const sach = dong.trim();
    if (!sach) {
      dayDanhSach();
      return;
    }
    const khopUl = /^[-*•]\s+(.+)$/.exec(sach);
    if (khopUl) {
      if (dsHienTai && dsHienTai.loai !== 'ul') dayDanhSach();
      if (!dsHienTai) dsHienTai = { loai: 'ul', muc: [] };
      dsHienTai.muc.push(khopUl[1]);
      return;
    }
    const khopOl = /^\d+\.\s+(.+)$/.exec(sach);
    if (khopOl) {
      if (dsHienTai && dsHienTai.loai !== 'ol') dayDanhSach();
      if (!dsHienTai) dsHienTai = { loai: 'ol', muc: [] };
      dsHienTai.muc.push(khopOl[1]);
      return;
    }
    dayDanhSach();
    const khopH = /^#{1,4}\s+(.+)$/.exec(sach);
    if (khopH) {
      khoi.push(
        <div key={`h-${idx}`} style={{ fontWeight: 700, margin: '6px 0 2px' }}>
          {renderInline(khopH[1], `h-${idx}`)}
        </div>,
      );
      return;
    }
    khoi.push(
      <p key={`p-${idx}`} style={{ margin: '4px 0' }}>
        {renderInline(dong, `p-${idx}`)}
      </p>,
    );
  });
  dayDanhSach();
  return <>{khoi}</>;
}

function TinNhan({ tinNhan, onXacNhanBanNhap, onHuyBanNhap }) {
  const [daSaoChep, setDaSaoChep] = useState(false);
  const laTroLy = tinNhan.vaiTro === 'troLy';
  const nguon = tinNhan.nguonTrichDan ?? [];
  const { nguoiDung } = useXacThuc();
  // Câu hỏi số liệu mà quy chế không trả lời được (không trích dẫn, không phải đơn) → gợi ý tab Báo cáo dữ liệu
  const goiYBaoCao =
    laTroLy &&
    !tinNhan.banNhap &&
    nguon.length === 0 &&
    laCauHoiSoLieu(tinNhan.cauHoi) &&
    (nguoiDung?.vaiTro ?? []).some((v) => VAI_TRO_BAO_CAO.includes(v));

  const saoChep = async () => {
    try {
      await navigator.clipboard.writeText(tinNhan.noiDung ?? '');
      setDaSaoChep(true);
      setTimeout(() => setDaSaoChep(false), 1800);
    } catch {
      // Trình duyệt chặn clipboard trên ngữ cảnh không bảo mật
    }
  };

  return (
    <div className={`dongTinNhan ${laTroLy ? 'troLy' : 'nguoiDung'}`}>
      <div className="anhDaiDienChat">{laTroLy ? <Bot size={16} /> : <User size={16} />}</div>
      <div className="bongTinNhan">
        <div className="noiDungTinNhan">{laTroLy ? <NoiDungMarkdown vanBan={tinNhan.noiDung} /> : tinNhan.noiDung}</div>
        {laTroLy && GHI_CHU_CHE_DO[tinNhan.cheDo] && <div className="ghiChuCheDo">{GHI_CHU_CHE_DO[tinNhan.cheDo]}</div>}
        {goiYBaoCao && <TheSoLieuNhanh cauHoi={tinNhan.cauHoi} />}
        {laTroLy && tinNhan.banNhap && <TheXemTruocDon banNhap={tinNhan.banNhap} onXacNhan={onXacNhanBanNhap} onHuy={onHuyBanNhap} />}
        {nguon.length > 0 && (
          <div className="dsTrichDan">
            <div className="nhanTrichDan">Nguồn trích dẫn</div>
            {nguon.map((n) => (
              <TheTrichDan key={`${n.taiLieuId}-${n.soThuTu}`} nguon={n} />
            ))}
          </div>
        )}
        <div className="thoiGianTinNhan" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span>{tinNhan.thoiGian ? dinhDangThoiGian(tinNhan.thoiGian) : ''}</span>
          {laTroLy && tinNhan.noiDung && (
            <button
              type="button"
              onClick={saoChep}
              title="Sao chép câu trả lời"
              style={{
                border: 0,
                background: 'transparent',
                color: 'var(--mauChuPhu)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                padding: '2px 4px',
              }}
            >
              {daSaoChep ? <Check size={12} /> : <Copy size={12} />}
              {daSaoChep ? 'Đã sao chép' : 'Sao chép'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default TinNhan;

import { useMemo, useState } from 'react';
import { ArrowUpDown, Inbox, MoreHorizontal } from 'lucide-react';
import './BangDuLieu.css';

const LA_SO = /^-?\d+(\.\d+)?$/;

function soSanhGiaTri(x, y) {
  const xRong = x === null || x === undefined || x === '';
  const yRong = y === null || y === undefined || y === '';
  if (xRong && yRong) return 0;
  if (xRong) return 1;
  if (yRong) return -1;
  const xLaSo = typeof x === 'number' || (typeof x === 'string' && LA_SO.test(x));
  const yLaSo = typeof y === 'number' || (typeof y === 'string' && LA_SO.test(y));
  if (xLaSo && yLaSo) return Number(x) - Number(y);
  return String(x).localeCompare(String(y), 'vi', { numeric: true });
}

// Bảng dữ liệu chung: header sticky, bấm tiêu đề cột để sắp xếp.
// dangTai: true thì hiện "Đang tải..." thay cho thông báo rỗng.
// cot: [{ khoa, tieuDe, bieuTuong?, canPhai?, hienThi?: (dong) => node, sapXep?: false }]
function BangDuLieu({ cot, duLieu, khoaDong = 'id', onHanhDong, thongBaoRong = 'Không có dữ liệu', dangTai = false }) {
  const [sapXep, setSapXep] = useState({ khoa: null, tang: true });

  const duLieuDaXep = useMemo(() => {
    if (!sapXep.khoa) return duLieu;
    return [...duLieu].sort((a, b) => {
      const x = a[sapXep.khoa];
      const y = b[sapXep.khoa];
      const xRong = x === null || x === undefined || x === '';
      const yRong = y === null || y === undefined || y === '';
      if (xRong && yRong) return 0;
      if (xRong) return 1;
      if (yRong) return -1;
      const ketQua = soSanhGiaTri(x, y);
      return sapXep.tang ? ketQua : -ketQua;
    });
  }, [duLieu, sapXep]);

  const doiSapXep = (khoa) => setSapXep((cu) => ({ khoa, tang: cu.khoa === khoa ? !cu.tang : true }));

  return (
    <div className="bangBoc the">
      <table className="bangDuLieu">
        <thead>
          <tr>
            {cot.map(({ khoa, tieuDe, bieuTuong: BieuTuong, canPhai, sapXep: choSapXep = true }) => (
              <th key={khoa} className={canPhai ? 'canPhai' : ''}>
                <button
                  type="button"
                  className="tieuDeCot"
                  disabled={!choSapXep}
                  title={choSapXep ? 'Sắp xếp trên trang hiện tại' : undefined}
                  onClick={() => doiSapXep(khoa)}
                >
                  {BieuTuong && <BieuTuong size={14} />}
                  {tieuDe}
                  {choSapXep && <ArrowUpDown size={12} className="iconSapXep" />}
                </button>
              </th>
            ))}
            {onHanhDong && <th className="cotHanhDong" />}
          </tr>
        </thead>
        <tbody>
          {duLieuDaXep.length === 0 && (
            <tr>
              <td colSpan={cot.length + (onHanhDong ? 1 : 0)} className="oRong">
                {dangTai ? (
                  'Đang tải...'
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Inbox size={15} />
                    {thongBaoRong}
                  </span>
                )}
              </td>
            </tr>
          )}
          {duLieuDaXep.map((dong) => (
            <tr key={dong[khoaDong]}>
              {cot.map(({ khoa, canPhai, hienThi }) => (
                <td key={khoa} className={canPhai ? 'canPhai' : ''}>
                  {hienThi ? hienThi(dong) : dong[khoa]}
                </td>
              ))}
              {onHanhDong && (
                <td className="cotHanhDong">
                  <button
                    type="button"
                    className="nutHanhDong"
                    aria-label="Hành động"
                    title="Hành động"
                    onClick={(e) => onHanhDong(dong, e)}
                  >
                    <MoreHorizontal size={16} />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default BangDuLieu;

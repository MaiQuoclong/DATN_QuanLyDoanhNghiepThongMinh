import { Printer } from 'lucide-react';
import NutBam from '../NutBam';
import { dinhDangNgay, dinhDangTien } from '../../utils/dinhDang';

// Bảng chi tiết một phiếu lương: minh bạch công/OT/BHXH/Thuế TNCN + nút In/Lưu PDF (E4, C1)
function ChiTietPhieuLuong({ phieu, choPhepIn = true }) {
  const cc = phieu.chiTietCong;
  const moTaCong = cc
    ? `${phieu.soNgayCongThucTe} / ${phieu.ngayCongChuan} (đi làm ${cc.soNgayDiLam} ngày · nghỉ có lương ${cc.soNgayNghiCoLuong} ngày${cc.tongGioOt > 0 ? ` · OT ${cc.tongGioOt}h` : ''})`
    : `${phieu.soNgayCongThucTe} / ${phieu.ngayCongChuan}`;

  const dong = [
    ['Lương cơ bản (hợp đồng)', dinhDangTien(phieu.luongCoBan)],
    ['Ngày công thực tế / chuẩn', moTaCong],
    ['Lương theo ngày công', dinhDangTien(phieu.luongTheoCong)],
    ['Lương làm thêm (OT — 150%/200%/300%)', dinhDangTien(phieu.luongLamThemOT)],
    ...(phieu.thuongKpi !== undefined
      ? [
          ['Thưởng KPI (nghiệm thu trong tháng)', dinhDangTien(phieu.thuongKpi)],
          ['Khen thưởng − kỷ luật / điều chỉnh', dinhDangTien(phieu.thuongPhatKhac)],
          ['Tổng thưởng / phạt', dinhDangTien(phieu.thuongKPI)],
        ]
      : [['Thưởng / phạt (KPI, khen thưởng, kỷ luật)', dinhDangTien(phieu.thuongKPI)]]),
    ['Phụ cấp', dinhDangTien(phieu.tongPhuCap)],
    ['Tổng thu nhập', <strong key="tn">{dinhDangTien(phieu.tongThuNhap)}</strong>],
    ['Bảo hiểm (BHXH 8% · BHYT 1,5% · BHTN 1%, trần 46,8tr)', `− ${dinhDangTien(phieu.khauTruBaoHiem)}`],
    ['Thuế TNCN (giảm trừ bản thân 11tr, miễn phần chênh OT)', `− ${dinhDangTien(phieu.khauTruThueTNCN)}`],
  ];
  const cacQuyetDinh = phieu.cacQuyetDinhKtkl ?? [];
  const tongQuyetDinh = cacQuyetDinh.reduce((s, q) => s + (q.loaiQuyetDinh === 'KHEN_THUONG' ? q.soTien : -q.soTien), 0);
  const chenhLech = phieu.thuongPhatKhac !== undefined ? Number(phieu.thuongPhatKhac) - tongQuyetDinh : 0;

  return (
    <div>
      {choPhepIn && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
          <NutBam bienThe="phu" bieuTuong={Printer} onClick={() => window.print()}>
            In / Lưu PDF
          </NutBam>
        </div>
      )}
      <div className="luoiThongTin" style={{ gridTemplateColumns: '1fr auto' }}>
        {dong.map(([nhan, giaTri]) => (
          <div key={nhan} style={{ display: 'contents' }}>
            <span className="chuPhu">{nhan}</span>
            <span style={{ textAlign: 'right' }}>{giaTri}</span>
          </div>
        ))}
      </div>
      <div className="dauThe" style={{ marginTop: 12, borderTop: '1px solid var(--mauVien)', paddingTop: 12 }}>
        <span>Thực lĩnh</span>
        <strong style={{ fontSize: 20, color: 'var(--mauChinh)' }}>{dinhDangTien(phieu.thucLinh)}</strong>
      </div>
      {phieu.cacQuyetDinhKtkl !== undefined && (
        <div style={{ marginTop: 16 }}>
          <strong>Khen thưởng / Kỷ luật trong tháng</strong>
          {cacQuyetDinh.length ? (
            <div className="bangBoc the" style={{ marginTop: 8 }}>
              <table className="bangDuLieu">
                <thead>
                  <tr>
                    <th>Số quyết định</th>
                    <th>Nội dung</th>
                    <th>Ngày ban hành</th>
                    <th style={{ textAlign: 'right' }}>Số tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {cacQuyetDinh.map((q) => (
                    <tr key={q.soQuyetDinh}>
                      <td>{q.soQuyetDinh}</td>
                      <td>{q.tieuDe}</td>
                      <td>{dinhDangNgay(q.ngayBanHanh)}</td>
                      <td style={{ textAlign: 'right', color: q.loaiQuyetDinh === 'KY_LUAT' ? 'var(--mauLoi)' : undefined }}>
                        {q.loaiQuyetDinh === 'KY_LUAT' ? '− ' : '+ '}
                        {dinhDangTien(q.soTien)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="chuPhu">Không có quyết định khen thưởng/kỷ luật nào ban hành trong tháng.</p>
          )}
          {Math.abs(chenhLech) >= 1 && (
            <p className="chuPhu" style={{ marginTop: 8 }}>
              Chênh lệch {dinhDangTien(chenhLech)} so với tổng quyết định là điều chỉnh tay của HR trên phiếu hoặc phần phạt vượt trần khấu
              trừ 30% thực trả (Điều 102 &amp; 127 BLLĐ 2019).
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default ChiTietPhieuLuong;

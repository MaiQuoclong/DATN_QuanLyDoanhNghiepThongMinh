// Demo luồng tháng trước (docs/thiet-ke/kich-ban-test-web.md mục "Demo luồng tháng trước"):
// duyệt điều chỉnh công + đơn nghỉ tháng trước -> HR chốt công -> lập lương -> giamDoc ban hành QĐ ngày tháng trước
// -> phiếu nháp tự cộng -> gửi duyệt -> QĐ tháng đó bị chặn -> duyệt -> nhanVien xem phiếu có dòng QĐ -> ký đề xuất CHO_KY.
// Chạy trên DB vừa dựng lại (npm run khoiTaoCsdl).
import { kiemTraMayChu, goi, dangNhap, kiem, tom, coNhatKy, tongKet, thang } from './lib.mjs';

await kiemTraMayChu();
for (const t of ['admin', 'hr', 'nhanvien', 'quanly', 'quanly2', 'giamdoc']) await dangNhap(t);
const T1 = thang(-1);
const [NAM1, THANG1] = T1.split('-').map(Number);
const homNay = new Date().toLocaleDateString('sv-SE');

console.log(`Demo luồng tháng trước (${T1})`);

// 1. HR thử chốt khi còn yêu cầu/đơn chờ duyệt -> 409
let r = await goi('POST', '/chamCong/chotCong', { tk: 'hr', body: { thang: T1 } });
kiem('LT.1 chốt công khi còn yêu cầu chờ duyệt -> 409', r.status === 409 && /chờ duyệt/.test(r.msg), tom(r));

// 2. quanly / quanly2 duyệt yêu cầu điều chỉnh tháng trước trong phạm vi
for (const tk of ['quanly', 'quanly2']) {
  r = await goi('GET', `/dieuChinhCong?thang=${T1}&trangThai=CHO_DUYET&kichThuoc=50`, { tk });
  const ds = r.d?.items ?? [];
  kiem(`LT.2 ${tk} thấy yêu cầu chờ duyệt tháng trước`, r.status === 200 && ds.length >= 1, tom(r));
  for (const yc of ds) {
    const d = await goi('POST', `/dieuChinhCong/${yc.id}/duyet`, { tk });
    kiem(`LT.2 ${tk} duyệt yêu cầu #${yc.id}`, d.status === 200, tom(d));
  }
}

// 3. Còn đơn nghỉ chờ duyệt -> vẫn 409, quanly duyệt đơn của NV0005
r = await goi('POST', '/chamCong/chotCong', { tk: 'hr', body: { thang: T1 } });
kiem('LT.3 chốt công khi còn đơn nghỉ chờ duyệt -> 409', r.status === 409 && /đơn nghỉ phép/.test(r.msg), tom(r));
r = await goi('GET', '/donNghiPhep?trangThai=CHO_DUYET&kichThuoc=50', { tk: 'quanly' });
const donThangTruoc = (r.d?.items ?? []).filter((d) => String(d.ngayBatDau).slice(0, 7) === T1);
kiem('LT.3 quanly thấy đơn chờ duyệt tháng trước', donThangTruoc.length >= 1, tom(r));
for (const d of donThangTruoc) {
  const x = await goi('POST', `/donNghiPhep/${d.id}/duyet`, { tk: 'quanly' });
  kiem(`LT.3 quanly duyệt đơn ${d.maDon}`, x.status === 200, tom(x));
}

// 3b. Duyệt điều chỉnh làm phát sinh OT (NV0005 đến 19:00) -> chuông của quanly mở đúng tháng, duyệt xong mới chốt được
r = await goi('GET', '/viecCanChuY', { tk: 'quanly' });
const chuongOt = (r.d?.items ?? []).find((m) => m.loai === 'OT_CHO_DUYET');
kiem('LT.3b chuông OT chờ duyệt mở tháng trước', chuongOt?.duongDan === `/chamCong/bangCong?thang=${T1}`, tom(r));
r = await goi('GET', `/chamCong/bangCong/5?thang=${T1}`, { tk: 'quanly' });
const cacOt = (r.d?.items ?? []).filter((b) => b.duocDuyetOt);
kiem('LT.3b quanly thấy OT duyệt được của NV0005', cacOt.length >= 1, tom(r));
for (const b of cacOt) {
  const x = await goi('POST', `/chamCong/${b.id}/duyetOt`, { tk: 'quanly', body: { chapNhan: true } });
  kiem(`LT.3b quanly duyệt OT ngày ${b.ngayChamCong}`, x.status === 200, tom(x));
}

// 4. Chốt công + lập bảng lương
r = await goi('POST', '/chamCong/chotCong', { tk: 'hr', body: { thang: T1 } });
kiem('LT.4 HR chốt công tháng trước', r.status === 200 || r.status === 201, tom(r));
r = await goi('POST', '/bangLuong', { tk: 'hr', body: { thang: T1 } });
kiem('LT.4 HR lập bảng lương tháng trước', r.status === 201, tom(r));
const bangId = r.d?.id ?? r.d?.bangLuong?.id;
const layPhieuNv = async (maNv, tk = 'hr') => {
  const x = await goi('GET', `/bangLuong/${bangId}?kichThuoc=100`, { tk });
  return (x.d?.items ?? []).find((p) => p.maNhanVien === maNv);
};
const goc = await layPhieuNv('NV0005');
kiem('LT.4 phiếu NV0005 chưa có QĐ', goc && Array.isArray(goc.cacQuyetDinhKtkl) && goc.cacQuyetDinhKtkl.length === 0, JSON.stringify(goc));
const kpi = await layPhieuNv('NV0007');
// Tháng đầu quý: phiếu KPI #14 bị kẹp về đầu quý hiện tại (seed) -> không có thưởng KPI tháng trước
const thangDauQuy = new Date().getMonth() % 3 === 0;
kiem('LT.4 NV0007 có thưởng KPI nghiệm thu tháng trước', thangDauQuy || Number(kpi?.thuongKpi) > 0, JSON.stringify(kpi));

// 5. giamDoc ban hành QĐ khen ngày 15 tháng trước -> phiếu nháp tự cộng
r = await goi('POST', '/quyetDinhKhenThuongKyLuat', {
  tk: 'giamdoc',
  body: {
    nhanVienId: 5,
    loaiQuyetDinh: 'KHEN_THUONG',
    tieuDe: 'Khen thưởng demo tháng trước',
    lyDo: 'Demo E2E',
    soTien: 1000000,
    ngayBanHanh: `${T1}-15`,
  },
});
kiem('LT.5 giamdoc tạo QĐ ngày tháng trước -> 201 + canhBao bảng nháp', r.status === 201 && /BL/.test(r.d?.canhBao ?? ''), tom(r));
const sau = await layPhieuNv('NV0005');
kiem('LT.5 phiếu NV0005 tự cộng 1.000.000', Number(sau?.thuongKPI) === Number(goc?.thuongKPI) + 1000000, JSON.stringify(sau));
kiem(
  'LT.5 phiếu NV0005 có dòng QĐ',
  sau?.cacQuyetDinhKtkl?.length === 1 && sau.cacQuyetDinhKtkl[0].soTien === 1000000,
  JSON.stringify(sau?.cacQuyetDinhKtkl),
);
r = await goi('GET', `/bangLuong?nam=${NAM1}`, { tk: 'giamdoc' });
kiem(
  'LT.5 giamdoc xem được trạng thái bảng tháng trước (BAN_NHAP)',
  r.status === 200 && r.d?.some((b) => b.thang === THANG1 && b.trangThai === 'BAN_NHAP'),
  tom(r),
);
r = await goi('GET', `/bangLuong?nam=${NAM1}`, { tk: 'quanly' });
kiem('LT.5 quanly không xem danh sách bảng lương -> 403', r.status === 403, tom(r));

// 6. Gửi duyệt -> QĐ tháng đó bị chặn 409
r = await goi('POST', `/bangLuong/${bangId}/guiDuyet`, { tk: 'hr' });
kiem('LT.6 HR gửi duyệt', r.status === 200, tom(r));
r = await goi('POST', '/quyetDinhKhenThuongKyLuat', {
  tk: 'giamdoc',
  body: { nhanVienId: 5, loaiQuyetDinh: 'KY_LUAT', tieuDe: 'Kỷ luật demo', lyDo: 'Demo E2E', soTien: 100000, ngayBanHanh: `${T1}-20` },
});
kiem('LT.6 QĐ vào tháng đã gửi duyệt -> 409', r.status === 409, tom(r));

// 7. Duyệt -> nhanVien xem phiếu có dòng QĐ
r = await goi('POST', `/bangLuong/${bangId}/duyet`, { tk: 'giamdoc' });
kiem('LT.7 giamdoc duyệt bảng', r.status === 200, tom(r));
r = await goi('GET', `/phieuLuong/cuaToi?nam=${NAM1}`, { tk: 'nhanvien' });
const phieuToi = (r.d ?? []).find((p) => p.thang === THANG1 && p.nam === NAM1);
kiem('LT.7 nhanvien thấy phiếu tháng trước kèm QĐ', phieuToi?.cacQuyetDinhKtkl?.length === 1, tom(r));
kiem(
  'LT.7 nhanvien chỉ thấy phiếu của mình',
  (r.d ?? []).every((p) => p.maNhanVien === 'NV0005'),
  tom(r),
);
if (phieuToi) {
  r = await goi('GET', `/phieuLuong/${phieuToi.id}`, { tk: 'quanly' });
  kiem('LT.7 quanly xem phiếu người khác -> 404', r.status === 404, tom(r));
}
r = await goi('GET', `/bangLuong/${bangId}/xuatExcel`, { tk: 'hr', raw: true });
kiem(
  'LT.7 file xuất có cột QĐ',
  r.status === 200 && r.text.includes('Quyết định KT/KL trong tháng') && /QD\d{4}-\d+ \(\+1000000\)/.test(r.text),
  r.text?.slice(0, 300),
);

// 8. giamDoc ký đề xuất CHO_KY -> ngày ban hành hôm nay
r = await goi('GET', '/deXuatKhenThuongKyLuat?trangThai=CHO_KY', { tk: 'giamdoc' });
const dx = (r.d?.items ?? [])[0];
kiem('LT.8 có đề xuất CHO_KY', !!dx, tom(r));
if (dx) {
  r = await goi('POST', `/deXuatKhenThuongKyLuat/${dx.id}/ky`, { tk: 'giamdoc', body: { ngayCapNhat: dx.ngayCapNhat } });
  kiem('LT.8 giamdoc ký đề xuất', r.status === 200 || r.status === 201, tom(r));
  const qd = r.d?.quyetDinh;
  kiem('LT.8 QĐ ký có ngày ban hành hôm nay (vào lương tháng này)', !qd || String(qd.ngayBanHanh).slice(0, 10) === homNay, tom(r));
}

// 9. Admin xem nhật ký
kiem('LT.9 nhật ký CHOT_CONG_THANG', !!(await coNhatKy('CHOT_CONG_THANG')));
kiem('LT.9 nhật ký DUYET_BANG_LUONG', !!(await coNhatKy('DUYET_BANG_LUONG')));
tongKet();

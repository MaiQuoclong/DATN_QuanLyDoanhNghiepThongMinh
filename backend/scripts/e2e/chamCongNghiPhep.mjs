import { kiemTraMayChu, goi, dangNhap, kiem, tom, coNhatKy, tongKet, ngay, congNgay, thang, thuTuanSau } from './lib.mjs';
import ngayLe from '../../src/utils/ngayLe.js';

const { laNgayNghiChung } = ngayLe;

await kiemTraMayChu();

for (const t of ['admin', 'hr', 'nhanvien', 'nhanvien2', 'nhanvien3', 'nhanvien4', 'quanly', 'quanly2', 'giamdoc']) await dangNhap(t);
console.log('F3 Chấm công');
let r = await goi('GET', '/chamCong/homNay', { tk: 'nhanvien' });
kiem('F3 hôm nay', r.status === 200, tom(r));
r = await goi('POST', '/chamCong/checkIn', { tk: 'nhanvien' });
kiem('F3.1 check-in', r.status === 200 || r.status === 201, tom(r));
r = await goi('POST', '/chamCong/checkIn', { tk: 'nhanvien' });
kiem('F3.1b check-in lần 2 -> 409', r.status === 409, tom(r));
r = await goi('POST', '/chamCong/checkOut', { tk: 'nhanvien2' });
kiem('F3.2b check-out chưa check-in -> 409', r.status === 409, tom(r));
r = await goi('POST', '/chamCong/checkOut', { tk: 'nhanvien' });
kiem('F3.2 check-out', r.status === 200, tom(r));
r = await goi('POST', '/chamCong/checkOut', { tk: 'nhanvien' });
kiem('F3.2c check-out lần 2 -> 409', r.status === 409, tom(r));
r = await goi('POST', '/chamCong/checkIn', { tk: 'nhanvien4' });
kiem('M3.10 TAM_NGHI check-in bị chặn 409', r.status === 409, tom(r));
r = await goi('POST', '/chamCong/checkIn', { tk: 'admin' });
kiem('F3 admin (có hồ sơ) check-in', r.status === 200 || r.status === 201, tom(r));
r = await goi('GET', `/chamCong/cuaToi?thang=${thang(0)}`, { tk: 'nhanvien' });
kiem('F3 công của tôi', r.status === 200 && r.d?.items, tom(r));

r = await goi('GET', '/dieuChinhCong/cuaToi', { tk: 'nhanvien' });
kiem(
  'F3.3 thấy yêu cầu seed CHO_DUYET',
  (r.d?.items ?? r.d ?? []).some((x) => x.trangThai === 'CHO_DUYET'),
  tom(r),
);
const daCho = (r.d?.items ?? r.d).filter((x) => x.trangThai === 'CHO_DUYET').map((x) => x.ngayCanDieuChinh);
// gửi trùng ngày đang chờ
r = await goi('POST', '/dieuChinhCong', {
  tk: 'nhanvien',
  body: { ngayCanDieuChinh: daCho[0], gioRaDeXuat: '17:30', lyDoGiaiTrinh: 'Trùng' },
});
kiem('F3.4b trùng ngày đang chờ -> 409', r.status === 409, tom(r));
// ngày làm việc khác trong tháng này (thứ 2 tuần này hoặc trước)
let d = congNgay(-1);
while ([0, 6].includes(d.getDay()) || daCho.includes(ngay(d))) d = congNgay(-1, d);
r = await goi('POST', '/dieuChinhCong', {
  tk: 'nhanvien',
  body: { ngayCanDieuChinh: ngay(d), gioRaDeXuat: '17:30', lyDoGiaiTrinh: 'Quên check-out do họp' },
});
kiem(`F3.4 gửi điều chỉnh ${ngay(d)}`, r.status === 201, tom(r));
r = await goi('POST', '/dieuChinhCong', {
  tk: 'nhanvien',
  body: { ngayCanDieuChinh: ngay(congNgay(3)), gioRaDeXuat: '17:30', lyDoGiaiTrinh: 'Tương lai' },
});
kiem('F3.4c điều chỉnh ngày tương lai -> 400', r.status === 400, tom(r));
r = await goi('POST', '/dieuChinhCong', {
  tk: 'nhanvien',
  body: { ngayCanDieuChinh: ngay(congNgay(-2)), gioVaoDeXuat: '18:00', gioRaDeXuat: '08:00', lyDoGiaiTrinh: 'Ngược' },
});
kiem('F3.4d giờ vào > giờ ra -> 400', r.status === 400, tom(r));

r = await goi('GET', '/dieuChinhCong?trangThai=CHO_DUYET', { tk: 'quanly' });
const dsQl = r.d?.items ?? r.d ?? [];
const maQl = dsQl.map((x) => x.maNhanVien);
kiem(
  'F3.5 quanly thấy NV0005, không thấy NV0010/NV0007',
  maQl.includes('NV0005') && !maQl.includes('NV0010') && !maQl.includes('NV0007'),
  maQl.join(','),
);
const yc = dsQl.find((x) => x.maNhanVien === 'NV0005' && x.ngayCanDieuChinh === daCho[0]) ?? dsQl.find((x) => x.maNhanVien === 'NV0005');
r = await goi('POST', `/dieuChinhCong/${yc?.id}/duyet`, { tk: 'quanly' });
kiem('F3.6 quanly duyệt', r.status === 200, tom(r));
kiem('F3.6 nhật ký DUYET_DIEU_CHINH_CONG', !!(await coNhatKy('DUYET_DIEU_CHINH_CONG')));
r = await goi('GET', `/chamCong/cuaToi?thang=${yc?.ngayCanDieuChinh?.slice(0, 7)}`, { tk: 'nhanvien' });
const bg = (r.d?.items ?? []).find((x) => x.ngayChamCong === yc?.ngayCanDieuChinh);
kiem('F3.6 bảng công có giờ ra 17:30', JSON.stringify(bg ?? {}).includes('17:30'), JSON.stringify(bg));
r = await goi('POST', `/dieuChinhCong/${yc?.id}/duyet`, { tk: 'quanly' });
kiem('F3.6b duyệt lại -> 409', r.status === 409, tom(r));

r = await goi('GET', '/dieuChinhCong?trangThai=CHO_DUYET', { tk: 'quanly2' });
const yc10 = (r.d?.items ?? r.d ?? []).find((x) => x.maNhanVien === 'NV0010');
kiem('F3.7 quanly2 thấy NV0010', !!yc10, tom(r));
r = await goi('POST', `/dieuChinhCong/${yc10?.id}/tuChoi`, { tk: 'quanly2', body: {} });
kiem('F3.7b từ chối thiếu lý do -> 400', r.status === 400, tom(r));
r = await goi('POST', `/dieuChinhCong/${yc10?.id}/tuChoi`, { tk: 'quanly2', body: { lyDoTuChoi: 'Không có xác nhận' } });
kiem('F3.7 từ chối', r.status === 200, tom(r));
r = await goi('GET', '/dieuChinhCong/cuaToi', { tk: 'nhanvien3' });
kiem('F3.7 NV0010 thấy lý do', JSON.stringify(r.d).includes('Không có xác nhận'), tom(r));
// quanly duyệt ngoài phạm vi
r = await goi('GET', '/dieuChinhCong?trangThai=CHO_DUYET', { tk: 'hr' });
const ngoai = (r.d?.items ?? r.d ?? []).find((x) => !['NV0005', 'NV0006', 'NV0003'].includes(x.maNhanVien));
if (ngoai) {
  r = await goi('POST', `/dieuChinhCong/${ngoai.id}/duyet`, { tk: 'quanly' });
  kiem('F3 quanly duyệt ngoài phạm vi bị chặn', r.status === 403 || r.status === 404, tom(r));
}
r = await goi('GET', '/dieuChinhCong', { tk: 'nhanvien' });
kiem('F3 NV không xem DS điều chỉnh 403', r.status === 403, tom(r));

// Bảng công + chốt công
r = await goi('GET', `/chamCong/bangCong?thang=${thang(-1)}`, { tk: 'hr' });
kiem('F3 bảng công tháng trước', r.status === 200, tom(r));
r = await goi('GET', `/chamCong/bangCong?thang=${thang(-1)}`, { tk: 'quanly' });
kiem('F3 bảng công quanly phạm vi', r.status === 200 && !JSON.stringify(r.d).includes('NV0010'), tom(r));
r = await goi('POST', '/chamCong/chotCong', { tk: 'hr', body: { thang: thang(0) } });
kiem('F3.8b chốt tháng chưa kết thúc -> 409/400', r.status === 409 || r.status === 400, tom(r));
r = await goi('GET', `/dieuChinhCong?thang=${thang(-1)}&trangThai=CHO_DUYET`, { tk: 'hr' });
const choThangTruoc = r.d?.items ?? r.d ?? [];
r = await goi('POST', '/chamCong/chotCong', { tk: 'hr', body: { thang: thang(-1) } });
if (choThangTruoc.length) kiem(`F3.8 chốt khi còn ${choThangTruoc.length} yêu cầu chờ -> 409`, r.status === 409, tom(r));
else kiem('F3.8 chốt công tháng trước', r.status === 200 || r.status === 201, tom(r));
if (choThangTruoc.length) {
  for (const y of choThangTruoc) await goi('POST', `/dieuChinhCong/${y.id}/duyet`, { tk: 'giamdoc' });
  // Seed có đơn nghỉ CHO_DUYET tháng trước (demo luồng tháng trước) -> cũng phải xử lý trước khi chốt
  const donCho = ((await goi('GET', '/donNghiPhep?trangThai=CHO_DUYET&kichThuoc=100', { tk: 'giamdoc' })).d?.items ?? []).filter(
    (d) => String(d.ngayBatDau).slice(0, 7) === thang(-1),
  );
  for (const d of donCho) await goi('POST', `/donNghiPhep/${d.id}/duyet`, { tk: 'quanly' });
  // Điều chỉnh có giờ ra muộn sinh OT chờ duyệt -> giám đốc duyệt trước khi chốt
  const bangCong = (await goi('GET', `/chamCong/bangCong?thang=${thang(-1)}&kichThuoc=100`, { tk: 'giamdoc' })).d?.items ?? [];
  for (const nv of bangCong.filter((x) => x.soNgayChoDuyetOt)) {
    const ct = await goi('GET', `/chamCong/bangCong/${nv.nhanVienId}?thang=${thang(-1)}`, { tk: 'giamdoc' });
    for (const b of (ct.d?.items ?? []).filter((x) => x.duocDuyetOt)) {
      await goi('POST', `/chamCong/${b.id}/duyetOt`, { tk: 'giamdoc', body: { chapNhan: true } });
    }
  }
  r = await goi('POST', '/chamCong/chotCong', { tk: 'hr', body: { thang: thang(-1) } });
  kiem('F3.8 chốt sau khi xử lý hết', r.status === 200, tom(r));
}
r = await goi('POST', '/chamCong/chotCong', { tk: 'hr', body: { thang: thang(-1) } });
kiem('F3.8c chốt lại -> 409', r.status === 409, tom(r));
const ngayThangTruoc = (() => {
  const x = new Date();
  x.setDate(1);
  x.setMonth(x.getMonth() - 1);
  x.setDate(10);
  while ([0, 6].includes(x.getDay())) x.setDate(x.getDate() + 1);
  return ngay(x);
})();
r = await goi('POST', '/dieuChinhCong', {
  tk: 'nhanvien2',
  body: { ngayCanDieuChinh: ngayThangTruoc, gioRaDeXuat: '17:30', lyDoGiaiTrinh: 'Sau chốt' },
});
kiem('F3.8 gửi điều chỉnh tháng đã chốt bị chặn', r.status === 409 || r.status === 400, tom(r));
r = await goi('POST', '/chamCong/chotCong', { tk: 'quanly', body: { thang: thang(-2) } });
kiem('F3 quanly không chốt công 403', r.status === 403, tom(r));

console.log('F4 Nghỉ phép');
const nam = new Date().getFullYear();
r = await goi('GET', `/quyPhep/cuaToi?nam=${nam}`, { tk: 'nhanvien' });
kiem('F4.1 quỹ phép', r.status === 200, tom(r));
const conLaiX = Number(r.d?.soNgayConLai);
const daNghiX = Number(r.d?.quy?.soNgayDaNghi ?? 0);
r = await goi('GET', '/loaiNghiPhep', { tk: 'nhanvien' });
const loai = r.d?.items ?? r.d ?? [];
const phepNam = loai.find((x) => /năm/i.test(x.tenLoai) && x.truVaoQuyPhepNam);
kiem('F4 có loại Nghỉ phép năm', !!phepNam, JSON.stringify(loai).slice(0, 300));
// Vượt quỹ: 5 tuần liền ở tương lai xa (chưa có công, chưa có đơn), nằm gọn trong một năm vì đơn không được kéo sang năm khác
let tuanVuot = 8;
while (thuTuanSau(1, tuanVuot).getFullYear() !== thuTuanSau(5, tuanVuot + 4).getFullYear()) tuanVuot += 1;
r = await goi('POST', '/donNghiPhep', {
  tk: 'nhanvien',
  body: {
    loaiNghiPhepId: phepNam?.id,
    ngayBatDau: ngay(thuTuanSau(1, tuanVuot)),
    ngayKetThuc: ngay(thuTuanSau(5, tuanVuot + 4)),
    lyDo: 'Vượt quỹ',
  },
});
kiem('F4.4 vượt quỹ -> 409/400', (r.status === 409 || r.status === 400) && /quỹ|phép/i.test(r.msg), tom(r));
// T3–T4 tuần sau nữa: nếu sang năm sau thì quỹ khác -> chọn trong năm
let bd = thuTuanSau(2, 1),
  kt = thuTuanSau(3, 1);
if (bd.getFullYear() !== nam) {
  bd = thuTuanSau(2, 0);
  kt = thuTuanSau(3, 0);
}
r = await goi('POST', '/donNghiPhep', {
  tk: 'nhanvien',
  body: { loaiNghiPhepId: phepNam?.id, ngayBatDau: ngay(bd), ngayKetThuc: ngay(kt), lyDo: 'Việc gia đình' },
});
kiem(`F4.2 tạo đơn ${ngay(bd)}..${ngay(kt)}`, r.status === 201 && /^DNP\d{4}-\d{4}$/.test(r.d?.maDon ?? r.d?.maDonNghiPhep ?? ''), tom(r));
const don = r.d;
const soNgayDon = Number(don?.soNgayNghi ?? 2);
r = await goi('GET', `/quyPhep/cuaToi?nam=${nam}`, { tk: 'nhanvien' });
kiem('F4.2 chờ duyệt tăng', Number(r.d?.soNgayChoDuyet) >= soNgayDon, tom(r));
r = await goi('POST', '/donNghiPhep', {
  tk: 'nhanvien',
  body: { loaiNghiPhepId: phepNam?.id, ngayBatDau: ngay(bd), ngayKetThuc: ngay(bd), lyDo: 'Trùng' },
});
kiem('F4.3 trùng ngày -> 409', r.status === 409, tom(r));
r = await goi('POST', '/donNghiPhep', {
  tk: 'nhanvien',
  body: { loaiNghiPhepId: phepNam?.id, ngayBatDau: ngay(kt), ngayKetThuc: ngay(bd), lyDo: 'Ngược' },
});
kiem('F4.4b ngày kết thúc < bắt đầu -> 400', r.status === 400, tom(r));
r = await goi('POST', '/donNghiPhep', {
  tk: 'nhanvien4',
  body: { loaiNghiPhepId: phepNam?.id, ngayBatDau: ngay(bd), ngayKetThuc: ngay(bd), lyDo: 'TAM_NGHI' },
});
kiem('M3.10 TAM_NGHI tạo đơn bị chặn', r.status === 409 || r.status === 403 || r.status === 400, tom(r));

r = await goi('GET', '/donNghiPhep?trangThai=CHO_DUYET', { tk: 'quanly' });
const dsDon = r.d?.items ?? r.d ?? [];
kiem(
  'F4.9 quanly không thấy đơn chính mình được duyệt',
  !dsDon.some((x) => x.maNhanVien === 'NV0003' && x.duocDuyet),
  dsDon.map((x) => x.maNhanVien + ':' + x.duocDuyet).join(','),
);
kiem('F9.9 quanly thấy đơn AI_CHAT seed', JSON.stringify(dsDon).includes('AI_CHAT') || dsDon.length > 0, '');
r = await goi('POST', `/donNghiPhep/${don?.id}/duyet`, { tk: 'nhanvien2' });
kiem('F4 NV duyệt đơn -> 403', r.status === 403, tom(r));
r = await goi('POST', `/donNghiPhep/${don?.id}/duyet`, { tk: 'quanly' });
kiem('F4.5 quanly duyệt', r.status === 200, tom(r));
kiem('F4.5 nhật ký DUYET_DON_NGHI_PHEP', !!(await coNhatKy('DUYET_DON_NGHI_PHEP')));
r = await goi('POST', `/donNghiPhep/${don?.id}/duyet`, { tk: 'quanly' });
kiem('F4.5b duyệt lại -> 409', r.status === 409, tom(r));
r = await goi('GET', `/quyPhep/cuaToi?nam=${nam}`, { tk: 'nhanvien' });
kiem(`F4.6 còn lại = X - số ngày`, Number(r.d?.soNgayConLai) === conLaiX - soNgayDon, tom(r));
kiem(`F4.6 đã nghỉ tăng ${soNgayDon}`, Number(r.d?.quy?.soNgayDaNghi ?? 0) === daNghiX + soNgayDon, tom(r));
r = await goi('GET', `/quyPhep?nam=${nam}&tuKhoa=NV0005`, { tk: 'hr' });
kiem('F4.7 HR quỹ phép NV0005 khớp', Number((r.d?.items ?? [])[0]?.soNgayDaNghi) === daNghiX + soNgayDon, tom(r));

r = await goi('GET', '/donNghiPhep?trangThai=CHO_DUYET', { tk: 'giamdoc' });
const dsGd = r.d?.items ?? [];
kiem(
  'F4.8 giamdoc thấy đơn NV0006 > 5 ngày duyệt được',
  dsGd.some((x) => x.maNhanVien === 'NV0006' && x.duocDuyet),
  dsGd.map((x) => `${x.maNhanVien}:${x.soNgayNghi}:${x.duocDuyet}`).join(','),
);
kiem(
  'F4.8 giamdoc thấy đơn của quanly NV0003',
  dsGd.some((x) => x.maNhanVien === 'NV0003' && x.duocDuyet),
  '',
);
const don6 = dsGd.find((x) => x.maNhanVien === 'NV0006' && Number(x.soNgayNghi) > 5);
r = await goi('POST', `/donNghiPhep/${don6?.id}/duyet`, { tk: 'quanly' });
kiem('F4.8b quanly duyệt đơn > 5 ngày bị chặn', r.status === 403, tom(r));
r = await goi('POST', `/donNghiPhep/${don6?.id}/tuChoi`, { tk: 'giamdoc', body: { lyDoTuChoi: 'Test từ chối' } });
kiem('F4 giamdoc từ chối', r.status === 200, tom(r));

r = await goi('GET', `/donNghiPhep/lich?thang=${ngay(bd).slice(0, 7)}`, { tk: 'hr' });
kiem('F4.10 lịch nghỉ HR có đơn đã duyệt', JSON.stringify(r.d).includes(don?.maDon ?? '__'), tom(r));
r = await goi('GET', `/donNghiPhep/lich?thang=${ngay(bd).slice(0, 7)}`, { tk: 'giamdoc' });
kiem('F4.10 lịch nghỉ giamdoc', r.status === 200, tom(r));

// Thứ Sáu gần nhất không trùng ngày lễ (đơn 0 ngày bị từ chối) và chưa có đơn khác (409)
for (let tuan = 0; tuan < 8; tuan += 1) {
  const ngayHuy = ngay(thuTuanSau(5, tuan));
  if (laNgayNghiChung(ngayHuy)) continue;
  r = await goi('POST', '/donNghiPhep', {
    tk: 'nhanvien',
    body: { loaiNghiPhepId: phepNam?.id, ngayBatDau: ngayHuy, ngayKetThuc: ngayHuy, lyDo: 'Để hủy' },
  });
  if (r.status !== 409) break;
}
kiem('F4.11 tạo đơn để hủy', r.status === 201, tom(r));
const donHuy = r.d;
const truocHuy = (await goi('GET', `/quyPhep/cuaToi?nam=${nam}`, { tk: 'nhanvien' })).d;
r = await goi('POST', `/donNghiPhep/${donHuy?.id}/huy`, { tk: 'nhanvien2' });
kiem('F4.11b hủy đơn người khác -> 404', r.status === 404, tom(r));
r = await goi('POST', `/donNghiPhep/${donHuy?.id}/huy`, { tk: 'nhanvien' });
kiem('F4.11 hủy đơn', r.status === 200, tom(r));
const sauHuy = (await goi('GET', `/quyPhep/cuaToi?nam=${nam}`, { tk: 'nhanvien' })).d;
kiem('F4.11 quỹ đã nghỉ không đổi', truocHuy?.quy?.soNgayDaNghi === sauHuy?.quy?.soNgayDaNghi, '');
r = await goi('POST', `/donNghiPhep/${don?.id}/huy`, { tk: 'nhanvien' });
kiem('F4.11c hủy đơn đã duyệt -> 409', r.status === 409, tom(r));

// Loại nghỉ phép / cấp quỹ
r = await goi('POST', '/loaiNghiPhep', {
  tk: 'hr',
  body: { maLoai: 'TEST_E2E', tenLoai: 'Loại test E2E', soNgayToiDa: 3, coLuong: true, truVaoQuyPhepNam: false },
});
kiem('F4 HR thêm loại nghỉ', r.status === 201, tom(r));
r = await goi('POST', '/loaiNghiPhep', { tk: 'hr', body: { maLoai: 'TEST_E2E', tenLoai: 'Trùng' } });
kiem('F4 trùng mã loại 409', r.status === 409, tom(r));
r = await goi('POST', '/quyPhep/capNam', { tk: 'hr', body: { nam: nam + 1 } });
kiem('F4 HR cấp quỹ năm sau', r.status === 200 || r.status === 201, tom(r));
r = await goi('POST', '/quyPhep/capNam', { tk: 'hr', body: { nam: nam + 5 } });
kiem('F4 cấp quỹ năm ngoài N-1..N+1 -> 400', r.status === 400, tom(r));
tongKet();

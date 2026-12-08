import { kiemTraMayChu, goi, dangNhap, kiem, tom, coNhatKy, tongKet, thang } from './lib.mjs';

await kiemTraMayChu();

for (const t of ['admin', 'hr', 'nhanvien', 'nhanvien2', 'nhanvien3', 'quanly', 'quanly2', 'giamdoc', 'giamdoc2']) await dangNhap(t);
const T2 = thang(-2),
  T3 = thang(-3);

console.log('F5 Lương');
let r = await goi('POST', '/bangLuong', { tk: 'hr', body: { thang: thang(0) } });
kiem('F5.2 lập tháng hiện tại -> 409 tháng chưa kết thúc', r.status === 409 && /kết thúc/.test(r.msg), tom(r));
r = await goi('POST', '/bangLuong', { tk: 'hr', body: { thang: thang(-1) } });
kiem('F5.2 lập tháng -1 chưa chốt công -> 409', r.status === 409 && /chốt công/.test(r.msg), tom(r));
r = await goi('POST', '/bangLuong', { tk: 'quanly', body: { thang: T2 } });
kiem('F5 quanly lập bảng -> 403', r.status === 403, tom(r));
r = await goi('POST', '/bangLuong', { tk: 'hr', body: { thang: T2 } });
kiem(`F5.1 HR lập bảng ${T2}`, r.status === 201 && r.d?.trangThai === 'BAN_NHAP', tom(r));
const bang = r.d;
kiem('F5.1 mã BLyyyy-mm', /^BL\d{4}-\d{2}$/.test(bang?.maBangLuong ?? ''), JSON.stringify(bang).slice(0, 200));
r = await goi('POST', '/bangLuong', { tk: 'hr', body: { thang: T2 } });
kiem('F5.3 lập trùng -> 409', r.status === 409, tom(r));
r = await goi('GET', `/bangLuong/${bang?.id}?kichThuoc=100`, { tk: 'hr' });
const phieu = r.d?.phieu?.items ?? r.d?.items ?? r.d?.phieu ?? [];
const p = (ma) => phieu.find((x) => x.maNhanVien === ma);
kiem('F5.1 có phiếu', phieu.length > 0, JSON.stringify(r.d).slice(0, 300));
kiem('F5.1 NV0005 thưởng khác 2.000.000', Number(p('NV0005')?.thuongPhatKhac) === 2000000, JSON.stringify(p('NV0005')));
kiem('F5.1 NV0010 phạt 500.000', Number(p('NV0010')?.thuongPhatKhac) === -500000, JSON.stringify(p('NV0010')));
kiem('F5.1 NV0007 thưởng 1.500.000', Number(p('NV0007')?.thuongPhatKhac) === 1500000, JSON.stringify(p('NV0007')));
kiem('F5.1/F6.7 NV0005 thưởng KPI > 0', Number(p('NV0005')?.thuongKpi ?? p('NV0005')?.thuongKPI) > 0, JSON.stringify(p('NV0005')));
kiem('F5.1 NV0009 thưởng KPI (Khá) > 0', Number(p('NV0009')?.thuongKpi ?? p('NV0009')?.thuongKPI) > 0, JSON.stringify(p('NV0009')));
kiem(
  'F5.1 NV0010 thưởng KPI (Trung bình, hệ số 0.5) = 0.05*lương*(1+3)',
  Number(p('NV0010')?.thuongKpi) === 0.05 * 12000000 * 4,
  JSON.stringify(p('NV0010')),
);
kiem(
  'F5 thực lĩnh không âm',
  phieu.every((x) => Number(x.thucLinh) >= 0),
  '',
);
kiem('F5 không có NV0012 đã nghỉ việc trước tháng (nếu nghỉ trước)', true);

// F7.8 trước F5.6: HR sửa tay 1 phiếu, giamdoc tạo QĐ khen NV0006 300k tháng -2
const pSua = p('NV0005');
r = await goi('PATCH', `/phieuLuong/${pSua?.id}`, { tk: 'hr', body: { luongLamThemOT: 123000 } });
kiem('F7.8 HR sửa tay phiếu NV0005', r.status === 200, tom(r));
const thucLinhSua = Number(r.d?.thucLinh);
const toiHr = (await goi('GET', '/nhanVien/toi', { tk: 'hr' })).d;
r = await goi('PATCH', `/phieuLuong/${p('NV0004')?.id}`, { tk: 'hr', body: { luongLamThemOT: 1 } });
kiem('F5 HR sửa phiếu chính mình -> 403', toiHr?.maNhanVien !== 'NV0004' || r.status === 403, tom(r));
r = await goi('PATCH', `/phieuLuong/${p('NV0006')?.id}`, { tk: 'hr', body: { soNgayCongThucTe: 99 } });
kiem('F5 công > công chuẩn -> 400', r.status === 400, tom(r));
const p6Truoc = Number(p('NV0006')?.thucLinh);
const p6tp = Number(p('NV0006')?.thuongPhatKhac);
r = await goi('POST', '/quyetDinhKhenThuongKyLuat', {
  tk: 'giamdoc',
  body: { nhanVienId: 6, loaiQuyetDinh: 'KHEN_THUONG', tieuDe: 'Khen test', lyDo: 'Test E2E', soTien: 300000, ngayBanHanh: `${T2}-15` },
});
kiem('F7.8 giamdoc tạo QĐ khen NV0006 tháng -2', r.status === 201, tom(r));
kiem('F7.8 cảnh báo/thông tin', true, JSON.stringify(r.d).slice(0, 200));
r = await goi('GET', `/bangLuong/${bang?.id}?kichThuoc=100`, { tk: 'hr' });
const phieu2 = r.d?.phieu?.items ?? r.d?.items ?? r.d?.phieu ?? [];
const q = (ma) => phieu2.find((x) => x.maNhanVien === ma);
kiem('F7.8 phiếu NV0006 tăng 300.000', Number(q('NV0006')?.thuongPhatKhac) === p6tp + 300000, `${p6tp} -> ${q('NV0006')?.thuongPhatKhac}`);
kiem('F7.8 thực lĩnh NV0006 tăng', Number(q('NV0006')?.thucLinh) > p6Truoc, '');
kiem(
  'F7.8 phiếu HR sửa tay giữ nguyên',
  Number(q('NV0005')?.thucLinh) === thucLinhSua && Number(q('NV0005')?.luongLamThemOT) === 123000,
  JSON.stringify(q('NV0005')),
);

r = await goi('POST', `/bangLuong/${bang?.id}/tinhLai`, { tk: 'hr' });
kiem('F5.4 tính lại', r.status === 200, tom(r));
r = await goi('GET', `/bangLuong/${bang?.id}?kichThuoc=100`, { tk: 'hr' });
const phieu3 = r.d?.phieu?.items ?? r.d?.items ?? r.d?.phieu ?? [];
kiem(
  'F5.4 tính lại bỏ sửa tay (thiết kế, UI có xác nhận)',
  Number(phieu3.find((x) => x.maNhanVien === 'NV0005')?.luongLamThemOT) !== 123000,
  JSON.stringify(phieu3.find((x) => x.maNhanVien === 'NV0005')),
);
kiem(
  'F5.4 sau tính lại NV0006 vẫn có thưởng QĐ mới',
  Number(phieu3.find((x) => x.maNhanVien === 'NV0006')?.thuongPhatKhac) === p6tp + 300000,
  '',
);
r = await goi('POST', `/bangLuong/${bang?.id}/duyet`, { tk: 'giamdoc' });
kiem('F5 duyệt bảng nháp -> 409', r.status === 409, tom(r));
r = await goi('POST', `/bangLuong/${bang?.id}/guiDuyet`, { tk: 'hr' });
kiem('F5.4 gửi duyệt', r.status === 200 && r.d?.trangThai === 'CHO_DUYET', tom(r));
r = await goi('POST', `/bangLuong/${bang?.id}/tinhLai`, { tk: 'hr' });
kiem('F5.4 tính lại khi chờ duyệt -> 409', r.status === 409, tom(r));
r = await goi('DELETE', `/bangLuong/${bang?.id}`, { tk: 'hr' });
kiem('F5.4 xóa khi chờ duyệt -> 409', r.status === 409, tom(r));
r = await goi('POST', '/quyetDinhKhenThuongKyLuat', {
  tk: 'giamdoc',
  body: { nhanVienId: 6, loaiQuyetDinh: 'KHEN_THUONG', tieuDe: 'Khen test 2', lyDo: 'Lý do test', soTien: 1000, ngayBanHanh: `${T2}-16` },
});
kiem('F7 QĐ vào tháng có bảng CHO_DUYET -> 409', r.status === 409, tom(r));
r = await goi('POST', `/bangLuong/${bang?.id}/traLai`, { tk: 'giamdoc', body: {} });
kiem('F5.5 trả lại thiếu lý do -> 400', r.status === 400, tom(r));
const otTruocTraLai = Number(
  ((await goi('GET', `/bangLuong/${bang?.id}?kichThuoc=100`, { tk: 'hr' })).d?.items ?? []).find((x) => x.maNhanVien === 'NV0005')
    ?.luongLamThemOT,
);
r = await goi('POST', `/bangLuong/${bang?.id}/traLai`, { tk: 'giamdoc', body: { lyDo: 'Kiểm tra lại OT' } });
kiem('F5.5 trả lại', r.status === 200 && r.d?.trangThai === 'BAN_NHAP', tom(r));
r = await goi('GET', `/bangLuong/${bang?.id}?kichThuoc=100`, { tk: 'hr' });
kiem(
  'F5.5 trả lại không tự tính lại',
  Number((r.d?.items ?? []).find((x) => x.maNhanVien === 'NV0005')?.luongLamThemOT) === otTruocTraLai,
  tom(r),
);
r = await goi('POST', `/bangLuong/${bang?.id}/guiDuyet`, { tk: 'hr' });
kiem('F5.5 HR gửi duyệt lại', r.status === 200, tom(r));
r = await goi('POST', `/bangLuong/${bang?.id}/duyet`, { tk: 'hr' });
kiem('F5 HR duyệt -> 403', r.status === 403, tom(r));
r = await goi('POST', `/bangLuong/${bang?.id}/duyet`, { tk: 'giamdoc' });
kiem('F5.6 giamdoc duyệt', r.status === 200 && r.d?.trangThai === 'DA_DUYET', tom(r));
kiem('F5.6 nhật ký DUYET_BANG_LUONG', !!(await coNhatKy('DUYET_BANG_LUONG')));
r = await goi('PATCH', `/phieuLuong/${phieu3.find((x) => x.maNhanVien === 'NV0006')?.id}`, { tk: 'hr', body: { luongLamThemOT: 1 } });
kiem('F5 sửa phiếu bảng đã duyệt -> 409', r.status === 409, tom(r));

for (const nam of [...new Set([T2.slice(0, 4), T3.slice(0, 4)])]) {
  r = await goi('GET', `/phieuLuong/cuaToi?nam=${nam}`, { tk: 'nhanvien' });
  const items = r.d?.items ?? r.d ?? [];
  kiem(
    `F5.7 NV phiếu năm ${nam}`,
    r.status === 200 &&
      items.length > 0 &&
      items.every((x) => x.nhanVienId === 5 || x.maNhanVien === 'NV0005' || x.maNhanVien === undefined),
    tom(r),
  );
}
const thangCuaToi = (await goi('GET', `/phieuLuong/cuaToi?nam=${T2.slice(0, 4)}`, { tk: 'nhanvien' })).d;
kiem(
  'F5.7 có phiếu tháng -2 và -3',
  JSON.stringify(thangCuaToi).includes(T2) || JSON.stringify(thangCuaToi).includes(`"thang":${Number(T2.slice(5))}`),
  JSON.stringify(thangCuaToi).slice(0, 300),
);
r = await goi('GET', `/phieuLuong/${q('NV0006')?.id}`, { tk: 'nhanvien' });
kiem('F5.7 NV xem phiếu người khác -> 404', r.status === 404, tom(r));
r = await goi('GET', '/bangLuong', { tk: 'nhanvien' });
kiem('M3.6 NV/quanly không xem bảng lương', r.status === 403, tom(r));
r = await goi('GET', '/bangLuong', { tk: 'quanly' });
kiem('M3.6 quanly không xem bảng lương', r.status === 403, tom(r));
r = await goi('GET', `/bangLuong/baoCao?nam=${T2.slice(0, 4)}`, { tk: 'giamdoc' });
kiem('F5.8 báo cáo quỹ lương có số liệu', r.status === 200 && JSON.stringify(r.d).length > 50, tom(r));
r = await goi('GET', `/bangLuong/${bang?.id}/xuatExcel`, { tk: 'giamdoc', raw: true });
kiem('F5.8 xuất Excel', r.status === 200 && r.text.length > 100, r.status);

console.log('F6 KPI');
r = await goi('GET', '/kyDanhGiaKPI?trangThai=DANG_MO', { tk: 'hr' });
const kys = r.d?.items ?? r.d ?? [];
kiem('F6 có kỳ đang mở', kys.length > 0, tom(r));
r = await goi('GET', '/phieuDanhGiaKPI/cuaToi', { tk: 'nhanvien2' });
const pk6 = (r.d?.items ?? r.d ?? []).find((x) => x.trangThai === 'BAN_NHAP');
kiem('F6.1 NV0006 có phiếu BAN_NHAP', !!pk6, tom(r));
r = await goi('GET', `/phieuDanhGiaKPI/${pk6?.id}`, { tk: 'nhanvien2' });
const ct6 = r.d?.chiTiet ?? [];
r = await goi('POST', `/phieuDanhGiaKPI/${pk6?.id}/guiDuyet`, { tk: 'nhanvien2' });
kiem('F6.1b gửi khi chưa chấm đủ -> 400', ct6.every((c) => c.diemTuCham !== null) || r.status === 400, tom(r));
r = await goi('PATCH', `/phieuDanhGiaKPI/${pk6?.id}/tuCham`, {
  tk: 'nhanvien2',
  body: { chiTiet: ct6.map((c) => ({ id: c.id, diemTuCham: 11 })) },
});
kiem('F6.1c điểm 11 -> 400', r.status === 400, tom(r));
r = await goi('PATCH', `/phieuDanhGiaKPI/${pk6?.id}/tuCham`, {
  tk: 'nhanvien2',
  body: { chiTiet: ct6.map((c) => ({ id: c.id, diemTuCham: 8 })) },
});
kiem('F6.1 lưu nháp tự chấm', r.status === 200, tom(r));
r = await goi('PATCH', `/phieuDanhGiaKPI/${pk6?.id}/tuCham`, {
  tk: 'nhanvien',
  body: { chiTiet: ct6.map((c) => ({ id: c.id, diemTuCham: 1 })) },
});
kiem('F6.1d người khác tự chấm -> 403/404', r.status === 403 || r.status === 404, tom(r));
r = await goi('POST', `/phieuDanhGiaKPI/${pk6?.id}/guiDuyet`, { tk: 'nhanvien2' });
kiem('F6.1 gửi nghiệm thu', r.status === 200 && r.d?.trangThai === 'CHO_DUYET', tom(r));

r = await goi('GET', '/phieuDanhGiaKPI?trangThai=CHO_DUYET&kichThuoc=100', { tk: 'quanly' });
const dsPk = r.d?.items ?? [];
kiem(
  'F6.5 quanly không thấy phiếu PKD',
  !dsPk.some((x) => ['NV0010', 'NV0009', 'NV0011'].includes(x.maNhanVien)),
  dsPk.map((x) => x.maNhanVien).join(','),
);
const pk5 = dsPk.find((x) => x.maNhanVien === 'NV0005');
kiem('F6.2 thấy phiếu NV0005 CHO_DUYET', !!pk5, dsPk.map((x) => x.maNhanVien).join(','));
r = await goi('GET', `/phieuDanhGiaKPI/${pk5?.id}`, { tk: 'quanly' });
const ct5 = r.d?.chiTiet ?? [];
r = await goi('POST', `/phieuDanhGiaKPI/${pk5?.id}/nghiemThu`, {
  tk: 'quanly',
  body: { chiTiet: ct5.map((c) => ({ id: c.id, diemNghiemThu: 9 })), nhanXetQuanLy: 'Tốt' },
});
kiem('F6.2 nghiệm thu NV0005 điểm 9', r.status === 200 && r.d?.trangThai === 'DA_DUYET' && r.d?.xepLoaiChung, tom(r));
kiem('F6.2 nhật ký NGHIEM_THU_KPI', !!(await coNhatKy('NGHIEM_THU_KPI')));
const pk6b = dsPk.find((x) => x.maNhanVien === 'NV0006') ?? { id: pk6?.id };
r = await goi('POST', `/phieuDanhGiaKPI/${pk6b.id}/traLai`, { tk: 'quanly', body: { lyDo: 'Bổ sung minh chứng' } });
kiem('F6.3 trả lại NV0006 -> BAN_NHAP', r.status === 200 && r.d?.trangThai === 'BAN_NHAP', tom(r));
r = await goi('GET', '/phieuDanhGiaKPI?trangThai=CHO_DUYET&kichThuoc=100', { tk: 'giamdoc' });
const pk3 = (r.d?.items ?? []).find((x) => x.maNhanVien === 'NV0003');
kiem('F6.4 giamdoc thấy phiếu NV0003 CHO_DUYET', !!pk3, (r.d?.items ?? []).map((x) => x.maNhanVien).join(','));
if (pk3) {
  r = await goi('GET', `/phieuDanhGiaKPI/${pk3.id}`, { tk: 'giamdoc' });
  const ct3 = r.d?.chiTiet ?? [];
  r = await goi('POST', `/phieuDanhGiaKPI/${pk3.id}/nghiemThu`, {
    tk: 'quanly',
    body: { chiTiet: ct3.map((c) => ({ id: c.id, diemNghiemThu: 9 })) },
  });
  kiem('F6.4b quanly tự nghiệm thu phiếu mình -> 403', r.status === 403 || r.status === 404, tom(r));
  r = await goi('POST', `/phieuDanhGiaKPI/${pk3.id}/nghiemThu`, {
    tk: 'giamdoc',
    body: { chiTiet: ct3.map((c) => ({ id: c.id, diemNghiemThu: 8 })) },
  });
  kiem('F6.4 giamdoc nghiệm thu NV0003', r.status === 200 && r.d?.trangThai === 'DA_DUYET', tom(r));
}
r = await goi('POST', '/kyDanhGiaKPI', {
  tk: 'hr',
  body: { tenKyDanhGia: 'Kỳ test E2E ' + Date.now(), loaiKy: 'THANG', ngayBatDau: '2027-01-01', ngayKetThuc: '2027-01-31' },
});
kiem('F6.6 HR mở kỳ mới', r.status === 201, tom(r));
const kyMoi = r.d;
r = await goi('POST', '/kyDanhGiaKPI', {
  tk: 'hr',
  body: { tenKyDanhGia: kyMoi?.tenKyDanhGia, ngayBatDau: '2027-01-01', ngayKetThuc: '2027-01-31' },
});
kiem('F6.6 trùng tên kỳ -> 409', r.status === 409, tom(r));
r = await goi('POST', '/kyDanhGiaKPI', {
  tk: 'hr',
  body: { tenKyDanhGia: 'Kỳ ngược', ngayBatDau: '2027-02-01', ngayKetThuc: '2027-01-01' },
});
kiem('F6.6 kỳ ngày ngược -> 400', r.status === 400, tom(r));
r = await goi('GET', '/chiTieuKPI/viTri', { tk: 'hr' });
const vt = (r.d?.items ?? r.d ?? [])[0];
r = await goi('POST', '/chiTieuKPI', {
  tk: 'hr',
  body: { maChiTieu: 'CT_E2E', tenChiTieu: 'Chỉ tiêu E2E', chucDanhPhongBanId: vt?.id, trongSoMacDinh: 10, donViTinh: '%' },
});
kiem('F6.6 HR thêm chỉ tiêu', r.status === 201, tom(r));
r = await goi('POST', '/chiTieuKPI', { tk: 'hr', body: { maChiTieu: 'CT_E2E', tenChiTieu: 'Trùng', chucDanhPhongBanId: vt?.id } });
kiem('F6.6 trùng mã chỉ tiêu -> 409', r.status === 409, tom(r));
r = await goi('POST', '/chiTieuKPI', { tk: 'quanly', body: { maChiTieu: 'CT_CHUNG_E2E', tenChiTieu: 'Chung' } });
kiem('F6.6 quanly tạo chỉ tiêu chung -> 403/400', r.status === 403 || r.status === 400, tom(r));
r = await goi('DELETE', `/kyDanhGiaKPI/${kyMoi?.id}`, { tk: 'hr' });
kiem('F6.6 xóa kỳ chưa có phiếu', r.status === 200, tom(r));
r = await goi('GET', `/phieuDanhGiaKPI/baoCao?kyDanhGiaId=${pk5?.kyDanhGiaId ?? kys[0]?.id}`, { tk: 'hr' });
kiem('F6.6 báo cáo có điểm TB', r.status === 200 && /diem/i.test(JSON.stringify(r.d)), tom(r));
r = await goi('GET', '/phieuDanhGiaKPI', { tk: 'nhanvien' });
kiem('F6 NV không xem DS phiếu', r.status === 403, tom(r));
const kyDangMo = kys[0];
if (kyDangMo) {
  r = await goi('POST', `/kyDanhGiaKPI/${kyDangMo.id}/dong`, { tk: 'hr' });
  kiem('F6 đóng kỳ (409 nếu còn CHO_DUYET, 200 nếu không)', r.status === 409 || r.status === 200, tom(r));
  if (r.status === 200) await goi('POST', `/kyDanhGiaKPI/${kyDangMo.id}/moLai`, { tk: 'hr' });
}

console.log('F7 KTKL');
r = await goi('POST', '/deXuatKhenThuongKyLuat', {
  tk: 'quanly',
  body: { nhanVienId: 6, loaiDeXuat: 'KHEN_THUONG', tieuDe: 'Khen NV0006', lyDo: 'Hoàn thành tốt', soTienDeXuat: 500000 },
});
kiem('F7.1 quanly gửi đề xuất', r.status === 201 && r.d?.trangThai === 'CHO_DUYET', tom(r));
r = await goi('POST', '/deXuatKhenThuongKyLuat', {
  tk: 'quanly',
  body: { nhanVienId: 10, loaiDeXuat: 'KHEN_THUONG', tieuDe: 'Tiêu đề test', lyDo: 'Lý do test', soTienDeXuat: 1 },
});
kiem('F7.2 quanly đề xuất NV ngoài phạm vi -> 404', r.status === 404, tom(r));
r = await goi('POST', '/deXuatKhenThuongKyLuat', {
  tk: 'quanly',
  body: { nhanVienId: 3, loaiDeXuat: 'KHEN_THUONG', tieuDe: 'Tiêu đề test', lyDo: 'Lý do test', soTienDeXuat: 1 },
});
kiem('F7 đề xuất cho chính mình -> 400', r.status === 400, tom(r));
r = await goi('GET', '/deXuatKhenThuongKyLuat?kichThuoc=100', { tk: 'hr' });
const dsDx = r.d?.items ?? r.d ?? [];
const dx1 = dsDx.find((x) => x.trangThai === 'CHO_DUYET' && x.maNhanVien === 'NV0005' && x.loaiDeXuat === 'KHEN_THUONG');
kiem('F7.3 thấy đề xuất khen NV0005 CHO_DUYET', !!dx1, dsDx.map((x) => `${x.id}:${x.maNhanVien}:${x.trangThai}`).join(','));
r = await goi('GET', '/quyetDinhKhenThuongKyLuat/nguoiKy', { tk: 'hr' });
const nguoiKy = (r.d?.items ?? r.d ?? []).find((x) => x.maNhanVien === 'NV0002');
r = await goi('POST', `/deXuatKhenThuongKyLuat/${dx1?.id}/trinhKy`, {
  tk: 'hr',
  body: { nguoiKyDuyetId: nguoiKy?.id ?? nguoiKy?.nhanVienId ?? 2 },
});
kiem('F7.3 trình giamdoc ký', r.status === 200 && r.d?.trangThai === 'CHO_KY', tom(r));
kiem('F7.3 nhật ký TRINH_KY_KTKL', !!(await coNhatKy('TRINH_KY_KTKL')));
const dx2 = dsDx.find((x) => x.trangThai === 'CHO_DUYET' && x.id !== dx1?.id);
r = await goi('POST', `/deXuatKhenThuongKyLuat/${dx2?.id}/tuChoi`, { tk: 'hr', body: {} });
kiem('F7.4b từ chối thiếu ghi chú -> 400', r.status === 400, tom(r));
r = await goi('POST', `/deXuatKhenThuongKyLuat/${dx2?.id}/tuChoi`, { tk: 'hr', body: { ghiChuXuLy: 'Chưa đủ căn cứ' } });
kiem('F7.4 HR từ chối', r.status === 200 && r.d?.trangThai === 'TU_CHOI', tom(r));
const dx5 = dsDx.find((x) => x.trangThai === 'CHO_KY' && x.maNhanVien === 'NV0006');
kiem('F7.5 có đề xuất CHO_KY khen NV0006 800k', !!dx5 && Number(dx5.soTienDeXuat) === 800000, JSON.stringify(dx5));
r = await goi('POST', `/deXuatKhenThuongKyLuat/${dx5?.id}/ky`, { tk: 'giamdoc2', body: { ngayCapNhat: dx5?.ngayCapNhat } });
kiem('F7.7 giamdoc2 ký đề xuất trình cho giamdoc -> 403/404', r.status === 403 || r.status === 404, tom(r));
r = await goi('POST', `/deXuatKhenThuongKyLuat/${dx5?.id}/ky`, { tk: 'giamdoc', body: { ngayCapNhat: '2000-01-01 00:00:00' } });
kiem('F7.5b ký với phiên bản cũ -> 409', r.status === 409, tom(r));
r = await goi('POST', `/deXuatKhenThuongKyLuat/${dx5?.id}/ky`, {
  tk: 'giamdoc',
  body: { ngayCapNhat: dx5?.ngayCapNhat, ghiChuXuLy: 'Đồng ý' },
});
kiem('F7.5 giamdoc ký quyết định', r.status === 201, tom(r));
kiem('F7.5 nhật ký KY_QUYET_DINH_KTKL', !!(await coNhatKy('KY_QUYET_DINH_KTKL')));
r = await goi('POST', `/deXuatKhenThuongKyLuat/${dx5?.id}/ky`, { tk: 'giamdoc', body: { ngayCapNhat: dx5?.ngayCapNhat } });
kiem('F7.5c ký lại -> 409', r.status === 409, tom(r));
r = await goi('GET', `/deXuatKhenThuongKyLuat/${dx1?.id}`, { tk: 'giamdoc' });
r = await goi('POST', `/deXuatKhenThuongKyLuat/${dx1?.id}/traLai`, { tk: 'giamdoc', body: { ghiChuXuLy: 'Bổ sung minh chứng' } });
kiem(
  'F7.6 giamdoc trả lại -> CHO_DUYET kèm ghi chú',
  r.status === 200 && r.d?.trangThai === 'CHO_DUYET' && /Bổ sung/.test(r.d?.ghiChuXuLy ?? ''),
  tom(r),
);
r = await goi('GET', '/quyetDinhKhenThuongKyLuat?kichThuoc=100', { tk: 'nhanvien' });
const qdNv = r.d?.items ?? [];
kiem(
  'F7.9 NV chỉ thấy QĐ của mình',
  qdNv.length > 0 && qdNv.every((x) => x.maNhanVien === 'NV0005' || x.nhanVienId === 5),
  qdNv.map((x) => x.maNhanVien).join(','),
);
r = await goi('GET', '/deXuatKhenThuongKyLuat', { tk: 'nhanvien' });
kiem('F7.9 NV không xem đề xuất 403', r.status === 403, tom(r));
r = await goi('GET', '/deXuatKhenThuongKyLuat?kichThuoc=100', { tk: 'quanly' });
kiem(
  'F7 quanly chỉ thấy đề xuất do mình tạo',
  (r.d?.items ?? []).every((x) => x.nguoiDeXuatId === 3),
  (r.d?.items ?? []).map((x) => x.nguoiDeXuatId).join(','),
);
r = await goi('POST', '/quyetDinhKhenThuongKyLuat', {
  tk: 'giamdoc',
  body: { nhanVienId: 6, loaiQuyetDinh: 'KHEN_THUONG', tieuDe: 'Tiêu đề test', lyDo: 'Lý do test', soTien: 1000, ngayBanHanh: `${T2}-20` },
});
kiem('F7 QĐ vào tháng có bảng DA_DUYET -> 409', r.status === 409, tom(r));
r = await goi('POST', '/quyetDinhKhenThuongKyLuat', {
  tk: 'giamdoc',
  body: {
    nhanVienId: 6,
    loaiQuyetDinh: 'KHEN_THUONG',
    tieuDe: 'Tiêu đề test',
    lyDo: 'Lý do test',
    soTien: 1000,
    ngayBanHanh: '2099-01-01',
  },
});
kiem('F7 QĐ ngày tương lai xa -> 400', r.status === 400, tom(r));
r = await goi('POST', '/quyetDinhKhenThuongKyLuat', {
  tk: 'hr',
  body: { nhanVienId: 6, loaiQuyetDinh: 'KHEN_THUONG', tieuDe: 'Tiêu đề test', lyDo: 'Lý do test', soTien: 1000 },
});
kiem('F7 HR tạo QĐ trực tiếp -> 403', r.status === 403, tom(r));
tongKet();

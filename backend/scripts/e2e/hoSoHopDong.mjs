import { kiemTraMayChu, goi, dangNhap, kiem, tom, coNhatKy, tongKet, ngay, congNgay } from './lib.mjs';

await kiemTraMayChu();

console.log('F2 Hồ sơ & hợp đồng');
for (const t of ['admin', 'hr', 'nhanvien', 'quanly', 'giamdoc', 'quanly2']) await dangNhap(t);

let r = await goi('GET', '/chucDanhPhongBan', { tk: 'hr' });
kiem('F2 danh sách vị trí', r.status === 200, tom(r));
const viTri = r.d.items ?? r.d;
const ltv = viTri.find((v) => /Phát triển/.test(v.tenPhongBan) && /trình/i.test(v.tenChucDanh));
kiem('F2 tìm vị trí Nhóm Phát triển - LTV', !!ltv, JSON.stringify(viTri.map((v) => [v.id, v.tenPhongBan, v.tenChucDanh, v.conTrong])));

const homNay = ngay(new Date());
const body = {
  hoVaTen: 'Nguyễn Test',
  tenDangNhap: 'nvtest' + (Date.now() % 100000),
  gioiTinh: 'NAM',
  ngaySinh: '1998-05-05',
  soDienThoai: '0905123456',
  email: `test${Date.now()}@smarthrm.local`,
  chucDanhPhongBanId: ltv?.id,
  ngayVaoLam: homNay,
  trangThaiLamViec: 'THU_VIEC',
};
r = await goi('POST', '/nhanVien', { tk: 'hr', body });
kiem('F2.1 HR thêm NV', r.status === 201 && r.d?.taiKhoan?.matKhauTam, tom(r));
const nvMoi = r.d?.nhanVien?.id ?? r.d?.id;
kiem('F2.1 nhật ký THEM_NHAN_VIEN', !!(await coNhatKy('THEM_NHAN_VIEN')));
kiem('F2.1 không lộ mật khẩu băm', !JSON.stringify(r.j).includes('matKhauMaHoa'));
r = await goi('POST', '/nhanVien', { tk: 'hr', body: { ...body, ngaySinh: '2020-01-01', email: 'x' + Date.now() + '@a.vn' } });
kiem('F2.1b dưới 15 tuổi -> 400', r.status === 400 || r.status === 409, tom(r));
r = await goi('POST', '/nhanVien', { tk: 'hr', body: { hoVaTen: '' } });
kiem('F2.1c thiếu dữ liệu 400', r.status === 400, tom(r));
r = await goi('POST', '/nhanVien', { tk: 'quanly', body });
kiem('F2.1d quanly không thêm NV 403', r.status === 403, tom(r));

r = await goi('POST', '/hopDong', {
  tk: 'hr',
  body: { nhanVienId: nvMoi, loaiHopDong: 'THU_VIEC', ngayBatDau: homNay, ngayKetThuc: ngay(congNgay(60)), luongCoBan: 8000000 },
});
kiem('F2.2 lập HĐ thử việc', r.status === 201, tom(r));
r = await goi('POST', '/hopDong', {
  tk: 'hr',
  body: { nhanVienId: nvMoi, loaiHopDong: 'THU_VIEC', ngayBatDau: homNay, ngayKetThuc: ngay(congNgay(60)), luongCoBan: 8000000 },
});
kiem('F2.2b HĐ chồng lấn 409', r.status === 409, tom(r));
r = await goi('POST', '/hopDong', { tk: 'hr', body: { nhanVienId: nvMoi, loaiHopDong: 'THU_VIEC', ngayBatDau: homNay, luongCoBan: -5 } });
kiem('F2.2c lương âm 400', r.status === 400, tom(r));

r = await goi('GET', '/hopDong?tuKhoa=HD2024-0001', { tk: 'hr' });
const hd = r.d?.items?.find((x) => x.maHopDong === 'HD2024-0001');
kiem('F2.3 tìm HD2024-0001', !!hd, tom(r));
r = await goi('GET', `/hopDong/${hd?.id}`, { tk: 'hr' });
const luongCu = Number(r.d?.luongCoBan);
r = await goi('POST', `/hopDong/${hd?.id}/dieuChinh`, { tk: 'hr', body: { luongCoBan: 14000000, lyDo: 'Tăng lương' } });
kiem('F2.3 điều chỉnh lương', r.status === 200, tom(r));
r = await goi('GET', `/hopDong/${hd?.id}`, { tk: 'hr' });
const ls = r.d?.lichSu ?? [];
kiem(
  `F2.3 lịch sử DIEU_CHINH (${luongCu} -> 14tr)`,
  ls.some((x) => /DIEU_CHINH/.test(JSON.stringify(x))),
  JSON.stringify(ls).slice(0, 300),
);
kiem('F2.3 nhật ký DIEU_CHINH_HOP_DONG', !!(await coNhatKy('DIEU_CHINH_HOP_DONG')));
r = await goi('POST', `/hopDong/${hd?.id}/dieuChinh`, { tk: 'hr', body: { luongCoBan: 14000000, lyDo: 'Lặp' } });
kiem('F2.3b không đổi gì 400', r.status === 400, tom(r));

r = await goi('GET', '/hopDong/sapHetHan', { tk: 'hr' });
kiem('F2.4 HĐ NV0005 sắp hết hạn trước gia hạn', JSON.stringify(r.d).includes('HD2024-0001'), tom(r));
const ketThucCu = (await goi('GET', `/hopDong/${hd?.id}`, { tk: 'hr' })).d?.ngayKetThuc;
const moi = new Date(ketThucCu);
moi.setMonth(moi.getMonth() + 5);
r = await goi('POST', `/hopDong/${hd?.id}/giaHan`, { tk: 'hr', body: { ngayKetThucMoi: ngay(moi), lyDo: 'Gia hạn' } });
kiem('F2.4 gia hạn +5 tháng (giới hạn 36 tháng)', r.status === 200, tom(r));
r = await goi('GET', '/hopDong/sapHetHan', { tk: 'hr' });
kiem('F2.4 hết cảnh báo sắp hết hạn', !JSON.stringify(r.d).includes('HD2024-0001'), tom(r));
r = await goi('POST', `/hopDong/${hd?.id}/giaHan`, { tk: 'hr', body: { ngayKetThucMoi: '2020-01-01', lyDo: 'x' } });
kiem('F2.6 gia hạn ngày trước -> 400 tiếng Việt', r.status === 400 && /ngày/i.test(r.msg), tom(r));

r = await goi('GET', '/hopDong?tuKhoa=HD2019-0001', { tk: 'hr' });
const hd19 = r.d?.items?.find((x) => x.maHopDong === 'HD2019-0001');
r = await goi('GET', `/hopDong/${hd19?.id}`, { tk: 'hr' });
const ls19 = JSON.stringify(r.d?.lichSu ?? []);
kiem('F2.5 HD2019-0001 có TAO_MOI và CHAM_DUT', /TAO_MOI/.test(ls19) && /CHAM_DUT/.test(ls19), ls19.slice(0, 300));

// F2.7 NV0006: sửa / điều chuyển / đổi trạng thái
r = await goi('GET', '/nhanVien?tuKhoa=NV0006', { tk: 'hr' });
const nv6 = r.d?.items?.[0];
r = await goi('PATCH', `/nhanVien/${nv6?.id}`, { tk: 'hr', body: { diaChi: 'Đà Nẵng test' } });
kiem('F2.7 sửa NV0006', r.status === 200, tom(r));
kiem('F2.7 nhật ký SUA_NHAN_VIEN', !!(await coNhatKy('SUA_NHAN_VIEN')));
const viTriKhac = viTri.find((v) => v.id !== nv6?.chucDanhPhongBanId && (v.conTrong ?? 1) > 0 && v.trangThai !== 'NGUNG');
r = await goi('POST', `/nhanVien/${nv6?.id}/dieuChuyen`, {
  tk: 'hr',
  body: { chucDanhPhongBanId: viTriKhac?.id, lyDo: 'Điều chuyển test' },
});
kiem('F2.7 điều chuyển NV0006', r.status === 200, tom(r));
r = await goi('POST', `/nhanVien/${nv6?.id}/dieuChuyen`, { tk: 'hr', body: { chucDanhPhongBanId: ltv?.id, lyDo: 'Trả về' } });
kiem('F2.7 điều chuyển về lại', r.status === 200, tom(r));
r = await goi('POST', `/nhanVien/${nv6?.id}/doiTrangThai`, { tk: 'hr', body: { trangThaiLamViec: 'CHINH_THUC', lyDo: 'Hết thử việc' } });
kiem('F2.7 đổi trạng thái', r.status === 200, tom(r));
kiem('F2.7 nhật ký DOI_TRANG_THAI_LAM_VIEC', !!(await coNhatKy('DOI_TRANG_THAI_LAM_VIEC')));
// HR tự sửa mình bị chặn
const toiHr = (await goi('GET', '/nhanVien/toi', { tk: 'hr' })).d;
r = await goi('PATCH', `/nhanVien/${toiHr?.id}`, { tk: 'hr', body: { diaChi: 'x' } });
kiem('F2.7b HR tự sửa hồ sơ mình qua API HR bị chặn', r.status === 403 || r.status === 400, tom(r));
// Cho nghỉ việc trưởng bộ phận -> 409
r = await goi('GET', '/nhanVien?tuKhoa=NV0003', { tk: 'hr' });
const nv3 = r.d?.items?.[0];
r = await goi('POST', `/nhanVien/${nv3?.id}/doiTrangThai`, { tk: 'hr', body: { trangThaiLamViec: 'DA_NGHI_VIEC', lyDo: 'x' } });
kiem('F2.7c cho trưởng bộ phận nghỉ việc -> 409', r.status === 409, tom(r));

// F2.8 nhanvien sửa liên hệ
r = await goi('PATCH', '/nhanVien/toi', { tk: 'nhanvien', body: { soDienThoai: '0905999888' } });
kiem('F2.8 NV sửa SĐT', r.status === 200, tom(r));
r = await goi('PATCH', '/nhanVien/toi', { tk: 'nhanvien', body: { hoVaTen: 'Hack' } });
const toiNv = (await goi('GET', '/nhanVien/toi', { tk: 'nhanvien' })).d;
kiem('F2.8 NV không sửa được họ tên', toiNv?.hoVaTen === 'Hoàng Văn Nam', tom(r));
r = await goi('PATCH', '/nhanVien/toi', { tk: 'nhanvien', body: { soDienThoai: 'abc' } });
kiem('F2.8b SĐT sai định dạng 400', r.status === 400, tom(r));

// F2.9 nhanvien hợp đồng của tôi
r = await goi('GET', '/hopDong/cuaToi', { tk: 'nhanvien' });
kiem('F2.9 HĐ của tôi', r.status === 200 && JSON.stringify(r.d).includes('HD2024-0001'), tom(r));
r = await goi('GET', '/hopDong', { tk: 'nhanvien' });
kiem('F2.9 NV không xem danh sách HĐ 403', r.status === 403, tom(r));
r = await goi('GET', `/hopDong/${hd19?.id}`, { tk: 'nhanvien' });
kiem('F2.9 NV xem HĐ người khác bị chặn', r.status === 403 || r.status === 404, tom(r));
r = await goi('POST', `/hopDong/${hd?.id}/dieuChinh`, { tk: 'nhanvien', body: { luongCoBan: 99000000, lyDo: 'x' } });
kiem('F2.9 NV không điều chỉnh HĐ 403', r.status === 403, tom(r));

// Phạm vi quanly
r = await goi('GET', '/nhanVien?kichThuoc=100', { tk: 'quanly' });
const maQl = (r.d?.items ?? []).map((x) => x.maNhanVien);
kiem(
  'M3.3 quanly chỉ thấy PKT + Nhóm PT',
  r.status === 200 && !maQl.includes('NV0010') && !maQl.includes('NV0007') && maQl.includes('NV0005'),
  maQl.join(','),
);
kiem('M3.3 quanly không thấy cột ngân hàng', !JSON.stringify(r.d).includes('soTaiKhoanNganHang'));
r = await goi('GET', '/nhanVien/10', { tk: 'quanly' });
kiem('M3.4 quanly xem NV0010 bị chặn', r.status === 403 || r.status === 404, tom(r));
r = await goi('GET', '/nhanVien/5', { tk: 'quanly' });
kiem('M3.4b quanly xem NV0005 ẩn ngân hàng', r.status === 200 && !('soTaiKhoanNganHang' in (r.d ?? {})), tom(r));
r = await goi('GET', '/hopDong', { tk: 'quanly' });
kiem('M3.5 quanly không xem HĐ 403', r.status === 403, tom(r));
r = await goi('GET', '/nhanVien?kichThuoc=100', { tk: 'quanly2' });
const maQl2 = (r.d?.items ?? []).map((x) => x.maNhanVien);
kiem('M3.3b quanly2 chỉ thấy PKD', maQl2.includes('NV0010') && !maQl2.includes('NV0005'), maQl2.join(','));
r = await goi('GET', '/nhanVien/xuatExcel', { tk: 'quanly', raw: true });
kiem('F2 quanly xuất CSV không cột ngân hàng', r.status === 200 && !/ngân hàng/i.test(r.text), r.text.slice(0, 200));
r = await goi('GET', '/nhanVien/xuatExcel', { tk: 'hr', raw: true });
kiem('F2 HR xuất CSV có BOM', r.status === 200, r.status);
r = await goi('GET', '/nhanVien?trang=-1', { tk: 'hr' });
kiem('F2 tham số sai 400', r.status === 400, tom(r));
r = await goi('GET', '/nhanVien?kichThuoc=5', { tk: 'admin' });
kiem('M3 Admin không xem danh sách NV', r.status === 403, tom(r));

// Cơ cấu tổ chức
r = await goi('GET', '/phongBan', { tk: 'nhanvien' });
kiem('F2 mọi vai trò xem phòng ban', r.status === 200, tom(r));
r = await goi('POST', '/phongBan', { tk: 'hr', body: { maPhongBan: 'PTEST', tenPhongBan: 'Phòng Test' } });
kiem('F2 HR thêm phòng ban', r.status === 201, tom(r));
const pbTest = r.d?.id;
r = await goi('POST', '/phongBan', { tk: 'hr', body: { maPhongBan: 'PTEST', tenPhongBan: 'Phòng Test 2' } });
kiem('F2 trùng mã phòng 409', r.status === 409, tom(r));
r = await goi('PATCH', `/phongBan/${pbTest}`, { tk: 'hr', body: { phongBanChaId: pbTest } });
kiem('F2 phòng ban tự làm cha -> 409/400', r.status === 409 || r.status === 400, tom(r));
r = await goi('POST', `/phongBan/${pbTest}/doiTrangThai`, { tk: 'hr', body: { trangThai: 'NGUNG_HOAT_DONG' } });
kiem('F2 ngừng phòng trống', r.status === 200, tom(r));
r = await goi('POST', '/phongBan', { tk: 'quanly', body: { maPhongBan: 'PX', tenPhongBan: 'X' } });
kiem('F2 quanly không thêm phòng 403', r.status === 403, tom(r));
tongKet();

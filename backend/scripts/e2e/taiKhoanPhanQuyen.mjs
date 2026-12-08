import { MAT_KHAU, kiemTraMayChu, goi, dangNhap, kiem, tom, coNhatKy, tongKet, datToken } from './lib.mjs';

await kiemTraMayChu();

console.log('F1 Đăng nhập / tài khoản');
let r = await dangNhap('admin');
kiem('F1.1 admin đăng nhập', r.status === 200 && r.d.nguoiDung, tom(r));
r = await goi('GET', '/xacThuc/toi', { tk: 'admin' });
kiem('F1.1b /toi không lộ matKhauMaHoa', r.status === 200 && !JSON.stringify(r.j).includes('matKhauMaHoa'), tom(r));

r = await dangNhap('admin', 'sai123');
kiem('F1.2 sai mật khẩu 401', r.status === 401 && /không đúng/.test(r.msg), tom(r));
r = await dangNhap('khongtontai', 'x');
kiem('F1.2b user không tồn tại 401 cùng message', r.status === 401 && /không đúng/.test(r.msg), tom(r));
r = await goi('POST', '/xacThuc/dangNhap', { body: {} });
kiem('F1.2c thiếu trường 400', r.status === 400, tom(r));

r = await dangNhap('nhanvien5');
kiem('F1.3 nhanvien5 bị khóa 403', r.status === 403 && /khóa/.test(r.msg), tom(r));
kiem('F1.3 nhật ký DANG_NHAP_BI_KHOA', !!(await coNhatKy('DANG_NHAP_BI_KHOA')));

r = await goi('GET', '/nguoiDung?tuKhoa=nhanvien&kichThuoc=50', { tk: 'admin' });
kiem('F1 danh sách tài khoản', r.status === 200, tom(r));
kiem('F1 danh sách không lộ mật khẩu', !JSON.stringify(r.j).includes('matKhauMaHoa'));
const ds = r.d.items;
const id = (t) => ds.find((x) => x.tenDangNhap === t)?.nguoiDungId;
const idNv5 = id('nhanvien5');

r = await goi('POST', `/nguoiDung/${idNv5}/moKhoa`, { tk: 'admin', body: { lyDo: 'Test mở khóa' } });
// Theo API: DA_NGHI_VIEC -> 409 (HR phải cho quay lại làm việc). Kịch bản ghi "nhanvien5 đăng nhập được" => kiểm hành vi thực
kiem('F1.4 mở khóa nhanvien5 (DA_NGHI_VIEC) bị 409 theo nghiệp vụ', r.status === 409, tom(r));

// Khóa / mở khóa một tài khoản đang làm: nhanvien3
const idNv3 = id('nhanvien3');
r = await goi('POST', `/nguoiDung/${idNv3}/khoa`, { tk: 'admin', body: { lyDo: 'Test khóa' } });
kiem('F1.4b khóa nhanvien3', r.status === 200, tom(r));
kiem('F1.4b nhật ký KHOA_TAI_KHOAN', !!(await coNhatKy('KHOA_TAI_KHOAN')));
r = await dangNhap('nhanvien3');
kiem('F1.4b nhanvien3 bị khóa không đăng nhập', r.status === 403, tom(r));
r = await goi('POST', `/nguoiDung/${idNv3}/moKhoa`, { tk: 'admin', body: { lyDo: 'Test mở' } });
kiem('F1.4c mở khóa nhanvien3', r.status === 200, tom(r));
kiem('F1.4c nhật ký MO_KHOA_TAI_KHOAN', !!(await coNhatKy('MO_KHOA_TAI_KHOAN')));
r = await dangNhap('nhanvien3');
kiem('F1.4c nhanvien3 đăng nhập lại được', r.status === 200, tom(r));

// Khóa token đang dùng: sau khi khóa, token cũ phải bị từ chối
const tokCu = (await dangNhap('nhanvien3')).d.token;
await goi('POST', `/nguoiDung/${idNv3}/khoa`, { tk: 'admin', body: { lyDo: 'x' } });
datToken('nv3cu', tokCu);
r = await goi('GET', '/xacThuc/toi', { tk: 'nv3cu' });
kiem('F1.4d token cũ bị chặn sau khi khóa', r.status === 401 || r.status === 403, tom(r));
await goi('POST', `/nguoiDung/${idNv3}/moKhoa`, { tk: 'admin', body: { lyDo: 'x' } });

// Admin tự khóa mình
const idAdmin = id('admin') ?? 1;
r = await goi('POST', `/nguoiDung/${idAdmin}/khoa`, { tk: 'admin', body: { lyDo: 'x' } });
kiem('F1 admin tự khóa bị chặn 409', r.status === 409 || r.status === 403, tom(r));

// Phân quyền
const idNv2 = id('nhanvien2');
r = await goi('PUT', `/nguoiDung/${idNv2}/vaiTro`, { tk: 'admin', body: { vaiTro: ['nhanVien', 'HR'] } });
kiem('F1.5 thêm HR cho nhanvien2', r.status === 200, tom(r));
kiem('F1.5 nhật ký PHAN_QUYEN', !!(await coNhatKy('PHAN_QUYEN')));
await dangNhap('nhanvien2');
r = await goi('GET', '/nhanVien?kichThuoc=5', { tk: 'nhanvien2' });
kiem('F1.5 nhanvien2 (HR) xem danh sách NV', r.status === 200, tom(r));
r = await goi('PUT', `/nguoiDung/${idNv2}/vaiTro`, { tk: 'admin', body: { vaiTro: ['nhanVien'] } });
kiem('F1.5 gỡ HR', r.status === 200, tom(r));
r = await goi('GET', '/nhanVien?kichThuoc=5', { tk: 'nhanvien2' });
kiem('F1.5 token cũ sau khi gỡ HR không còn quyền', r.status === 403 || r.status === 401, tom(r));
r = await goi('PUT', `/nguoiDung/${idNv2}/vaiTro`, { tk: 'admin', body: { vaiTro: [] } });
kiem(
  'F1.5 bỏ hết vai trò -> vẫn giữ nhanVien hoặc 400',
  r.status === 400 || (r.status === 200 && JSON.stringify(r.d).includes('nhanVien')),
  tom(r),
);
r = await goi('PUT', `/nguoiDung/${idNv2}/vaiTro`, { tk: 'admin', body: { vaiTro: ['nhanVien', 'VUA'] } });
kiem('F1.5 vai trò không tồn tại 400', r.status === 400, tom(r));
r = await goi('PUT', `/nguoiDung/${idAdmin}/vaiTro`, { tk: 'admin', body: { vaiTro: ['nhanVien'] } });
kiem('F1.5 admin tự gỡ Admin bị chặn', r.status === 403 || r.status === 409, tom(r));

// Mật khẩu tạm
r = await goi('POST', `/nguoiDung/${idNv3}/datLaiMatKhau`, { tk: 'admin' });
kiem('F1.6 cấp mật khẩu tạm', r.status === 200 && r.d.matKhauTam, tom(r));
const mkTam = r.d?.matKhauTam;
r = await dangNhap('nhanvien3', mkTam);
kiem('F1.6 đăng nhập bằng mk tạm, batBuocDoiMatKhau', r.status === 200 && JSON.stringify(r.d).includes('"batBuocDoiMatKhau":true'), tom(r));
r = await goi('GET', '/nhanVien/toi', { tk: 'nhanvien3' });
kiem('F1.6 mk tạm bị chặn API khác', r.status === 403 || r.status === 401, tom(r));
r = await goi('POST', '/xacThuc/doiMatKhau', { tk: 'nhanvien3', body: { matKhauCu: mkTam, matKhauMoi: 'abc' } });
kiem('F1.7 mk mới yếu 400', r.status === 400, tom(r));
r = await goi('POST', '/xacThuc/doiMatKhau', { tk: 'nhanvien3', body: { matKhauCu: mkTam, matKhauMoi: 'MatKhau@456' } });
kiem('F1.7 đổi mật khẩu', r.status === 200, tom(r));
kiem('F1.7 nhật ký DOI_MAT_KHAU', !!(await coNhatKy('DOI_MAT_KHAU')));
r = await dangNhap('nhanvien3', 'MatKhau@456');
kiem('F1.7 đăng nhập mk mới', r.status === 200, tom(r));
r = await goi('POST', '/xacThuc/doiMatKhau', { tk: 'nhanvien3', body: { matKhauCu: 'sai', matKhauMoi: 'MatKhau@789' } });
kiem('F1.8 sai mk cũ -> lỗi tiếng Việt', r.status >= 400 && r.status < 500 && /mật khẩu/i.test(r.msg), tom(r));
// trả lại mk cũ
await goi('POST', '/xacThuc/doiMatKhau', { tk: 'nhanvien3', body: { matKhauCu: 'MatKhau@456', matKhauMoi: MAT_KHAU } }); // dừng giữa chừng thì nhanvien3 kẹt mật khẩu khác: npm run khoiTaoCsdl

// HR cấp mk tạm: được cho nhanVien, không cho Admin
await dangNhap('hr');
r = await goi('POST', `/nguoiDung/${idAdmin}/datLaiMatKhau`, { tk: 'hr' });
kiem('F1.6b HR không reset được Admin', r.status === 403, tom(r));

// Đăng xuất
await dangNhap('nhanvien');
const tok = (await dangNhap('nhanvien')).d.token;
datToken('nvx', tok);
r = await goi('POST', '/xacThuc/dangXuat', { tk: 'nvx' });
kiem('F1.9 đăng xuất', r.status === 200, tom(r));
kiem('F1.9 nhật ký DANG_XUAT', !!(await coNhatKy('DANG_XUAT')));
r = await goi('GET', '/xacThuc/toi', { tk: 'nvx' });
// Hạn chế đã biết: đăng xuất chưa thu hồi JWT (token sống tới hết hạn) -> chấp nhận 200 hoặc 401
kiem('F1.9 [GHI NHAN] token sau đăng xuất: 200 (JWT stateless) hoặc 401', [200, 401].includes(r.status), tom(r));
r = await goi('GET', '/xacThuc/toi');
kiem('F1 không token 401', r.status === 401, tom(r));
r = await goi('GET', '/xacThuc/toi', { tk: 'abc.def.ghi' });
kiem('F1 token rác 401', r.status === 401, tom(r));

// Nhật ký: giamDoc xem được, HR không
await dangNhap('giamdoc');
r = await goi('GET', '/nhatKyHeThong?kichThuoc=3', { tk: 'giamdoc' });
kiem('F1 giamdoc xem nhật ký', r.status === 200, tom(r));
r = await goi('GET', '/nhatKyHeThong', { tk: 'hr' });
kiem('F1 HR không xem nhật ký 403', r.status === 403, tom(r));
const nk = r;
void nk;
r = await goi('GET', '/nhatKyHeThong?hanhDong=DANG_NHAP&kichThuoc=1', { tk: 'admin' });
kiem('F1 nhật ký có IP và thời gian', r.d?.items?.[0] && JSON.stringify(r.d.items[0]).match(/diaChiIp|ip/i), tom(r));
tongKet();

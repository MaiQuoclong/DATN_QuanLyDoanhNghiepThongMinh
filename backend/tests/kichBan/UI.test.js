// Kịch bản kiểm thử module UI — Giao diện & nhất quán phân quyền 5 vai trò (docs/kich-ban-kiem-thu/UI.md):
// Đối chiếu danhSachMenu.js / thaoTacNhanh.js / App.jsx với maTranQuyen.js và gọi toàn bộ API TrangTongQuan cho cả 5 vai trò.
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const { MA_TRAN_QUYEN } = require('../maTran/maTranQuyen');

const MAT_KHAU = 'MatKhau@123';
const GOC_FRONTEND = path.join(__dirname, '..', '..', '..', 'frontend', 'src');
const VAI_TRO_5 = ['Admin', 'giamDoc', 'quanLy', 'HR', 'nhanVien'];

const token = {};
let anhChup;
let demTam = 0;

const dangNhap = (tenDangNhap, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

async function taoAdminKhongHoSo() {
  demTam += 1;
  const ten = `qaui${Date.now() % 100000}${demTam}`;
  const hash = await bcrypt.hash(MAT_KHAU, 10);
  const [kq] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
    ten,
    `${ten}@qa.local`,
    hash,
  ]);
  await pool.query("INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro = 'Admin'", [kq.insertId]);
  const r = await dangNhap(ten);
  expect(r.status).toBe(200);
  return { id: kq.insertId, token: r.body.data.token };
}

// Đọc cấu trúc menu từ danhSachMenu.js không cần bundler JSX (bỏ dòng import icon)
function docCauHinhMenu() {
  const noiDung = fs.readFileSync(path.join(GOC_FRONTEND, 'config', 'danhSachMenu.js'), 'utf8');
  const sach = noiDung
    .replace(/^import .*$/gm, '')
    .replace(/bieuTuong:\s*[A-Za-z0-9_.]+/g, 'bieuTuong: null')
    .replace(/export const /g, 'const ')
    .replace(/export function /g, 'function ')
    .replace(/export default danhSachMenu;/g, '');
  const ham = new Function(`${sach}; return { danhSachMenu, coQuyen, layTabDuocXem, layMucTimKiem };`);
  return ham();
}

function docThaoTacNhanh(coQuyen) {
  const noiDung = fs.readFileSync(path.join(GOC_FRONTEND, 'config', 'thaoTacNhanh.js'), 'utf8');
  const sach = noiDung
    .replace(/^import .*$/gm, '')
    .replace(/bieuTuong:\s*[A-Za-z0-9_.]+/g, 'bieuTuong: null')
    .replace(/export function /g, 'function ');
  const ham = new Function('coQuyen', `${sach}; return { thaoTacNhanh, layThaoTacDuocDung };`);
  return ham(coQuyen);
}

beforeAll(async () => {
  anhChup = {
    nguoidung: (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nguoidung'))[0][0].m,
    nhatkyhethong: (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong'))[0][0].m,
  };
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien']) {
    const r = await dangNhap(ten);
    expect(r.status).toBe(200);
    token[ten] = r.body.data.token;
  }
});

afterEach(async () => {
  await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anhChup.nguoidung]);
  await pool.execute('DELETE FROM nguoidung WHERE id > ?', [anhChup.nguoidung]);
  await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [anhChup.nhatkyhethong]);
  await pool.query('ALTER TABLE nguoidung AUTO_INCREMENT = 1');
  await pool.query('ALTER TABLE nhatkyhethong AUTO_INCREMENT = 1');
});

afterAll(() => pool.end());

describe('UI — B. Phạm vi dữ liệu & đối chiếu quyền giao diện', () => {
  test('[UI-B-01] danhSachMenu, App.jsx (TuyenBaoVe) và thaoTacNhanh nhất quán 100% quyền 5 vai trò', () => {
    const { danhSachMenu, coQuyen } = docCauHinhMenu();
    const { thaoTacNhanh } = docThaoTacNhanh(coQuyen);
    const appSrc = fs.readFileSync(path.join(GOC_FRONTEND, 'App.jsx'), 'utf8');

    // App.jsx sinh route từ danhSachMenu và bọc TuyenBaoVe theo vaiTroChoPhep
    expect(appSrc).toContain('danhSachMenu');
    expect(appSrc).toContain('TuyenBaoVe');
    expect(appSrc).toContain('vaiTroChoPhep');

    // Thao tác nhanh baoCaoAi đồng bộ mở cho cả 5 vai trò như tab /troLyAi/baoCao (UI-L2)
    const nutBaoCao = thaoTacNhanh.find((t) => t.ma === 'baoCaoAi');
    expect(nutBaoCao).toBeTruthy();
    expect(nutBaoCao.vaiTro).toBeUndefined();

    // Mọi thao tác nhanh phải dẫn tới đường dẫn hợp lệ tồn tại trong danhSachMenu
    const tatCaDuongDan = new Set(
      danhSachMenu.flatMap((m) => (m.tab ? m.tab.map((t) => (t.duongDan ? `${m.duongDan}/${t.duongDan}` : m.duongDan)) : [m.duongDan])),
    );
    for (const t of thaoTacNhanh) {
      const goc = t.duongDan.split('?')[0];
      expect(tatCaDuongDan.has(goc)).toBe(true);
    }
  });

  test('[UI-B-02] toàn bộ tập API TrangTongQuan.jsx gọi theo từng vai trò (5 tài khoản seed) đều trả 200, không 403/500', async () => {
    const thang = new Date().toISOString().slice(0, 7);
    const nam = new Date().getFullYear();

    // Tập API chung có hồ sơ (cả 5 tài khoản seed đều có hồ sơ nhân viên)
    const apiCaNhan = [
      '/viecCanChuY',
      '/chamCong/homNay',
      `/chamCong/cuaToi?thang=${thang}`,
      '/quyPhep/cuaToi',
      '/donNghiPhep/cuaToi?trang=1&kichThuoc=5',
      '/phieuDanhGiaKPI/cuaToi',
      `/phieuLuong/cuaToi?nam=${nam}`,
    ];
    const apiTheoVai = {
      nhanvien: [...apiCaNhan],
      quanly: [
        ...apiCaNhan,
        '/phongBan',
        `/chamCong/bangCong?thang=${thang}&trang=1&kichThuoc=100`,
        '/dieuChinhCong?trangThai=CHO_DUYET&chiDuocDuyet=1&trang=1&kichThuoc=20',
        '/donNghiPhep?trangThai=CHO_DUYET&chiDuocDuyet=1&trang=1&kichThuoc=20',
        '/deXuatKhenThuongKyLuat?trangThai=CHO_DUYET&trang=1&kichThuoc=1',
        '/deXuatKhenThuongKyLuat?trangThai=CHO_KY&trang=1&kichThuoc=1',
      ],
      hr: [
        ...apiCaNhan,
        '/phongBan',
        `/chamCong/bangCong?thang=${thang}&trang=1&kichThuoc=100`,
        '/dieuChinhCong?trangThai=CHO_DUYET&chiDuocDuyet=1&trang=1&kichThuoc=20',
        `/bangLuong/baoCao?nam=${nam}`,
      ],
      giamdoc: [
        ...apiCaNhan,
        '/phongBan',
        `/chamCong/bangCong?thang=${thang}&trang=1&kichThuoc=100`,
        '/dieuChinhCong?trangThai=CHO_DUYET&chiDuocDuyet=1&trang=1&kichThuoc=20',
        '/donNghiPhep?trangThai=CHO_DUYET&chiDuocDuyet=1&trang=1&kichThuoc=20',
        `/bangLuong/baoCao?nam=${nam}`,
        '/nhatKyHeThong?trang=1&kichThuoc=5',
      ],
      admin: [
        ...apiCaNhan,
        '/nguoiDung?trangThai=DANG_HOAT_DONG&trang=1&kichThuoc=1',
        '/nguoiDung?trangThai=KHOA&trang=1&kichThuoc=1',
        '/nhatKyHeThong?trang=1&kichThuoc=5',
      ],
    };

    for (const [vai, dsApi] of Object.entries(apiTheoVai)) {
      for (const api of dsApi) {
        const r = await goi('get', api, token[vai]);
        expect({ vai, api, status: r.status }).toEqual({ vai, api, status: 200 });
      }
    }
  });

  test('[UI-B-03] Admin tạm chưa có hồ sơ (nhanVienId = null) tải tập API hệ thống TrangTongQuan trả 200', async () => {
    const admin = await taoAdminKhongHoSo();
    for (const api of [
      '/viecCanChuY',
      '/nguoiDung?trangThai=DANG_HOAT_DONG&trang=1&kichThuoc=1',
      '/nguoiDung?trangThai=KHOA&trang=1&kichThuoc=1',
      '/nhatKyHeThong?trang=1&kichThuoc=5',
    ]) {
      const r = await goi('get', api, admin.token);
      expect(r.status).toBe(200);
    }
  });
});

describe('UI — C. Trạng thái & ca biên menu / ma trận quyền', () => {
  test('[UI-C-01] layMucTimKiem lọc đúng các trang được phép cho từng vai trò đơn lẻ trong 5 vai trò', () => {
    const { layMucTimKiem } = docCauHinhMenu();
    const duongDanCua = (vaiTro) => layMucTimKiem(vaiTro).map((m) => m.duongDan);

    const nv = duongDanCua(['nhanVien']);
    expect(nv).not.toContain('/nhanSu/danhSach');
    expect(nv).not.toContain('/luong/bangLuong');
    expect(nv).not.toContain('/heThong/taiKhoan');
    expect(nv).toContain('/troLyAi/baoCao');

    const ad = duongDanCua(['Admin']);
    expect(ad).toContain('/heThong/taiKhoan');
    expect(ad).toContain('/heThong/nhatKy');
    expect(ad).not.toContain('/luong/bangLuong');
    expect(ad).not.toContain('/nhanSu/danhSach');

    const hr = duongDanCua(['HR']);
    expect(hr).toContain('/luong/bangLuong');
    expect(hr).toContain('/nhanSu/danhSach');
    expect(hr).not.toContain('/heThong/taiKhoan');
    expect(hr).not.toContain('/heThong/nhatKy');

    const gd = duongDanCua(['giamDoc']);
    expect(gd).toContain('/heThong/nhatKy');
    expect(gd).not.toContain('/heThong/taiKhoan');
    expect(gd).toContain('/luong/bangLuong');

    const ql = duongDanCua(['quanLy']);
    expect(ql).toContain('/nghiPhep/duyetDon');
    expect(ql).toContain('/chamCong/bangCong');
    expect(ql).toContain('/kpi/danhGia');
    expect(ql).toContain('/khenThuongKyLuat/deXuat');
    expect(ql).not.toContain('/luong/bangLuong');
  });

  test('[UI-C-02] đối chiếu danhSachMenu.js và maTranQuyen.js: mọi tab cho phép vai trò nào thì API đọc chính của tab cũng cho phép vai trò đó', () => {
    const { layMucTimKiem } = docCauHinhMenu();
    const anhXaApiDocChinh = {
      '/nhanSu/danhSach': ['GET', '/nhanVien'],
      '/nhanSu/hopDong': ['GET', '/hopDong/cuaToi'],
      '/nhanSu/phongBan': ['GET', '/phongBan'],
      '/chamCong': ['GET', '/chamCong/cuaToi'],
      '/chamCong/dieuChinh': ['GET', '/dieuChinhCong/cuaToi'],
      '/chamCong/bangCong': ['GET', '/chamCong/bangCong'],
      '/nghiPhep': ['GET', '/donNghiPhep/cuaToi'],
      '/nghiPhep/duyetDon': ['GET', '/donNghiPhep'],
      '/nghiPhep/lichNghi': ['GET', '/donNghiPhep/lich'],
      '/nghiPhep/quyPhep': ['GET', '/quyPhep'],
      '/luong': ['GET', '/phieuLuong/cuaToi'],
      '/luong/bangLuong': ['GET', '/bangLuong'],
      '/kpi': ['GET', '/phieuDanhGiaKPI/cuaToi'],
      '/kpi/danhGia': ['GET', '/phieuDanhGiaKPI'],
      '/kpi/chiTieu': ['GET', '/chiTieuKPI'],
      '/kpi/kyDanhGia': ['GET', '/kyDanhGiaKPI'],
      '/kpi/baoCao': ['GET', '/phieuDanhGiaKPI/baoCao'],
      '/khenThuongKyLuat': ['GET', '/quyetDinhKhenThuongKyLuat'],
      '/khenThuongKyLuat/deXuat': ['GET', '/deXuatKhenThuongKyLuat'],
      '/heThong/taiKhoan': ['GET', '/nguoiDung'],
      '/heThong/nhatKy': ['GET', '/nhatKyHeThong'],
      '/troLyAi': ['GET', '/troLyAi/phien'],
      '/troLyAi/taiLieu': ['GET', '/taiLieuQuyChe'],
      '/troLyAi/baoCao': ['GET', '/baoCaoAi/phamVi'],
    };

    for (const vai of VAI_TRO_5) {
      const dsTrang = layMucTimKiem([vai]).map((m) => m.duongDan);
      for (const trang of dsTrang) {
        const api = anhXaApiDocChinh[trang];
        if (!api) continue;
        const dong = MA_TRAN_QUYEN.find(([, method, route]) => method === api[0] && route === api[1]);
        expect(dong).toBeTruthy();
        expect({ vai, trang, api, duocPhep: dong[3].includes(vai) }).toEqual({ vai, trang, api, duocPhep: true });
      }
    }
  });
});

describe('UI — D. Hành trình người dùng', () => {
  test('[UI-D-01] hành trình 5 vai trò kiểm tra số liệu Tổng quan + danh sách thao tác nhanh khớp quyền', async () => {
    const { coQuyen } = docCauHinhMenu();
    const { layThaoTacDuocDung } = docThaoTacNhanh(coQuyen);

    for (const [vai, vaiMang] of [
      ['admin', ['Admin', 'nhanVien']],
      ['giamdoc', ['giamDoc', 'nhanVien']],
      ['quanly', ['quanLy', 'nhanVien']],
      ['hr', ['HR', 'nhanVien']],
      ['nhanvien', ['nhanVien']],
    ]) {
      const thaoTac = layThaoTacDuocDung({ vaiTro: vaiMang, nhanVienId: 1 });
      expect(thaoTac.some((t) => t.ma === 'baoCaoAi')).toBe(true);
      const rViec = await goi('get', '/viecCanChuY', token[vai]);
      expect(rViec.status).toBe(200);
    }
  });
});

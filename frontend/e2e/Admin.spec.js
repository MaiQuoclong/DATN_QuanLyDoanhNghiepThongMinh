// Playwright E2E — Vai trò Quản trị hệ thống (admin).
// Bao phủ: [UI-C-03], phần giao diện của [NS-D-04], [HD-D-02], [CC-D-03].
import { test, expect } from '@playwright/test';
import { dangNhapWeb, kiemTraKhongTranNgang, kiemTraTrangSach, kiemTraTrangCamVeTrangChu, kiemTraGiuPhienSauF5 } from './troGiupE2e.js';

test.describe('E2E Giao diện — Vai trò Admin', () => {
  test('[UI-C-03] Admin quản trị Tài khoản & Nhật ký ở 1366px/390px, xem trang cá nhân và bị chặn trang nghiệp vụ HR/Lương', async ({
    page,
  }) => {
    await dangNhapWeb(page, 'admin');
    await kiemTraKhongTranNgang(page);

    // Các trang được phép với Admin (Hệ thống + Cá nhân + Trợ lý AI)
    const trangAdmin = ['/heThong/taiKhoan', '/heThong/nhatKy', '/nhanSu', '/nhanSu/hopDong', '/nhanSu/phongBan', '/troLyAi/baoCao'];
    for (const duongDan of trangAdmin) {
      await page.goto(duongDan);
      await expect(page).toHaveURL(new RegExp(`${duongDan}$`));
      await kiemTraTrangSach(page);
    }

    // Trang Tài khoản hiển thị sạch, giữ phiên sau F5 và không tràn ngang ở 390px
    await page.goto('/heThong/taiKhoan');
    await kiemTraTrangSach(page);
    await kiemTraKhongTranNgang(page);
    await kiemTraGiuPhienSauF5(page, /\/heThong\/taiKhoan$/);

    // [NS-D-04] & [UI-C-03]: Trang nghiệp vụ cấm Admin -> chuyển về '/'
    for (const duongDanCam of ['/nhanSu/danhSach', '/nhanSu/danhSach/5', '/luong/bangLuong', '/nghiPhep/duyetDon', '/kpi/danhGia']) {
      await kiemTraTrangCamVeTrangChu(page, duongDanCam);
    }
  });
});

// Playwright E2E — Vai trò Nhân sự (hr).
// Bao phủ: [UI-C-03], xác minh các màn hình nghiệp vụ HR ở 1366px/390px và chặn trang Hệ thống.
import { test, expect } from '@playwright/test';
import { dangNhapWeb, kiemTraKhongTranNgang, kiemTraTrangSach, kiemTraTrangCamVeTrangChu, kiemTraGiuPhienSauF5 } from './troGiupE2e.js';

test.describe('E2E Giao diện — Vai trò HR', () => {
  test('[UI-C-03] HR thao tác đầy đủ các màn hình nhân sự, hợp đồng, công, lương, KPI, KT-KL, quy chế ở 1366px/390px', async ({ page }) => {
    await dangNhapWeb(page, 'hr');
    await kiemTraKhongTranNgang(page);

    const trangHr = [
      '/nhanSu/danhSach',
      '/nhanSu/hopDong',
      '/nhanSu/phongBan',
      '/chamCong/bangCong',
      '/nghiPhep/lichNghi',
      '/nghiPhep/quyPhep',
      '/luong/bangLuong',
      '/kpi/kyDanhGia',
      '/kpi/chiTieu',
      '/kpi/danhGia',
      '/khenThuongKyLuat/deXuat',
      '/troLyAi/taiLieu',
      '/troLyAi/baoCao',
    ];
    for (const duongDan of trangHr) {
      await page.goto(duongDan);
      await expect(page).toHaveURL(new RegExp(`${duongDan}$`));
      await kiemTraTrangSach(page);
    }

    // Kiểm tra nút nghiệp vụ chính của HR hiển thị và không tràn ngang ở 390px
    await page.goto('/nhanSu/danhSach');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('button', { name: /Thêm nhân viên/i })).toBeVisible();
    await kiemTraKhongTranNgang(page);

    await page.goto('/luong/bangLuong');
    await kiemTraTrangSach(page);
    await kiemTraKhongTranNgang(page);
    await kiemTraGiuPhienSauF5(page, /\/luong\/bangLuong$/);

    // Trang cấm với HR -> chuyển về '/'
    for (const duongDanCam of ['/heThong/taiKhoan', '/heThong/nhatKy', '/nghiPhep/duyetDon']) {
      await kiemTraTrangCamVeTrangChu(page, duongDanCam);
    }
  });
});

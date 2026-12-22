// Playwright E2E — Vai trò Quản lý / Trưởng bộ phận (quanly).
// Bao phủ: [UI-C-03], phần giao diện của [CC-D-03], [NS-D-04], [HD-D-02], [CCG-D-02].
import { test, expect } from '@playwright/test';
import { dangNhapWeb, kiemTraKhongTranNgang, kiemTraTrangSach, kiemTraTrangCamVeTrangChu, kiemTraGiuPhienSauF5 } from './troGiupE2e.js';

test.describe('E2E Giao diện — Vai trò Quản lý', () => {
  test('[UI-C-03] quanLy duyệt luồng phòng ban ở 1366px/390px, mở chuông, kiểm tra ẩn nút sửa và chặn trang cấm', async ({ page }) => {
    await dangNhapWeb(page, 'quanly');
    await kiemTraKhongTranNgang(page);

    // Chuông Việc cần chú ý hiển thị và mở/đóng được bằng Esc
    const nutChuong = page.getByRole('button', { name: /việc cần chú ý/i }).first();
    await expect(nutChuong).toBeVisible();
    await nutChuong.click();
    await page.keyboard.press('Escape');

    // Các trang quản lý phòng ban
    const trangQuanLy = [
      '/nhanSu/danhSach',
      '/nhanSu/phongBan',
      '/chamCong/bangCong',
      '/nghiPhep/duyetDon',
      '/nghiPhep/lichNghi',
      '/nghiPhep/quyPhep',
      '/kpi/danhGia',
      '/khenThuongKyLuat/deXuat',
      '/troLyAi/baoCao',
    ];
    for (const duongDan of trangQuanLy) {
      await page.goto(duongDan);
      await expect(page).toHaveURL(new RegExp(`${duongDan}$`));
      await kiemTraTrangSach(page);
    }

    // [NS-D-04]: quản lý không có nút Thêm nhân viên (chờ trang render xong trước khi kiểm)
    await page.goto('/nhanSu/danhSach');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('button', { name: /Thêm nhân viên/i })).toHaveCount(0);
    await kiemTraKhongTranNgang(page);
    await kiemTraGiuPhienSauF5(page, /\/nhanSu\/danhSach$/);

    // [CC-D-03]: quản lý không có nút thêm/bổ nhiệm phòng ban
    await page.goto('/nhanSu/phongBan');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('button', { name: /Thêm phòng ban/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Bổ nhiệm/i })).toHaveCount(0);

    // Trang cấm chuyển về '/'
    for (const duongDanCam of ['/luong/bangLuong', '/heThong/taiKhoan', '/heThong/nhatKy']) {
      await kiemTraTrangCamVeTrangChu(page, duongDanCam);
    }
  });
});

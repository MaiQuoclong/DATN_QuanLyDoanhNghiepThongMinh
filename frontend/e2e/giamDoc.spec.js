// Playwright E2E — Vai trò Giám đốc (giamdoc).
// Bao phủ: [UI-C-03], phần giao diện của [NS-D-04] và [HD-D-02].
import { test, expect } from '@playwright/test';
import { dangNhapWeb, kiemTraKhongTranNgang, kiemTraTrangSach, kiemTraTrangCamVeTrangChu, kiemTraGiuPhienSauF5 } from './troGiupE2e.js';

test.describe('E2E Giao diện — Vai trò Giám đốc', () => {
  test('[UI-C-03] giamDoc xem điều hành toàn công ty ở 1366px/390px, không có nút sửa NV/HĐ và bị chặn Tài khoản', async ({ page }) => {
    await dangNhapWeb(page, 'giamdoc');
    await kiemTraKhongTranNgang(page);

    const trangGiamDoc = [
      '/nhanSu/danhSach',
      '/nhanSu/hopDong',
      '/nhanSu/phongBan',
      '/chamCong/bangCong',
      '/nghiPhep/duyetDon',
      '/luong/bangLuong',
      '/kpi/danhGia',
      '/kpi/baoCao',
      '/khenThuongKyLuat/deXuat',
      '/heThong/nhatKy',
      '/troLyAi/baoCao',
    ];
    for (const duongDan of trangGiamDoc) {
      await page.goto(duongDan);
      await expect(page).toHaveURL(new RegExp(`${duongDan}$`));
      await kiemTraTrangSach(page);
    }

    // [NS-D-04]: Giám đốc xem danh sách nhân viên nhưng không có nút Thêm nhân viên
    await page.goto('/nhanSu/danhSach');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('button', { name: /Thêm nhân viên/i })).toHaveCount(0);
    await kiemTraKhongTranNgang(page);

    // [HD-D-02]: Giám đốc xem hợp đồng toàn công ty nhưng không có nút Lập hợp đồng
    await page.goto('/nhanSu/hopDong');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('button', { name: /Lập hợp đồng/i })).toHaveCount(0);
    await kiemTraGiuPhienSauF5(page, /\/nhanSu\/hopDong$/);

    // Quản trị tài khoản chỉ dành cho Admin -> chuyển về '/'
    await kiemTraTrangCamVeTrangChu(page, '/heThong/taiKhoan');
  });
});

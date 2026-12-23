// Khung hiển thị 1366px và 390px (việc 1, feature/demo-web): mỗi vai trò mở các màn hình của mình,
// trang không tràn ngang, ở 390px thanh điều hướng vẫn hiện và hộp thoại vừa màn hình.
import { test, expect } from '@playwright/test';
import { dangNhapWeb, kiemTraTrangSach, kiemTraKhongTranNgang } from '../troGiupE2e.js';

const TRANG_THEO_VAI_TRO = {
  admin: ['/', '/heThong/taiKhoan', '/heThong/nhatKy', '/troLyAi/baoCao'],
  giamdoc: ['/', '/luong/bangLuong', '/kpi/baoCao', '/khenThuongKyLuat/deXuat', '/heThong/nhatKy'],
  hr: ['/', '/nhanSu/danhSach', '/chamCong/bangCong', '/luong/bangLuong', '/kpi/danhGia'],
  quanly: ['/', '/nghiPhep/duyetDon', '/chamCong/bangCong', '/kpi/danhGia', '/khenThuongKyLuat/deXuat'],
  nhanvien: ['/', '/nhanSu', '/chamCong', '/nghiPhep', '/luong', '/kpi', '/troLyAi'],
};

test.describe('Khung hiển thị 1366px / 390px', () => {
  for (const [vaiTro, dsTrang] of Object.entries(TRANG_THEO_VAI_TRO)) {
    test(`${vaiTro}: các màn hình chính không tràn ngang`, async ({ page }) => {
      await dangNhapWeb(page, vaiTro);
      for (const duongDan of dsTrang) {
        await page.goto(duongDan);
        await kiemTraTrangSach(page);
        await kiemTraKhongTranNgang(page);
      }
    });
  }

  test('390px: hộp thoại phiếu lương nằm gọn trong màn hình', async ({ page }) => {
    await dangNhapWeb(page, 'nhanvien');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/luong');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('banner').getByRole('navigation')).toBeVisible();
    const dong = page.locator('main table tbody tr').first();
    await expect(
      dong.getByRole('button', { name: 'Hành động' }),
      'Seed phải có sẵn dữ liệu cho bảng này (chạy npm run khoiTaoCsdl)',
    ).toBeVisible();
    await dong.getByRole('button', { name: 'Hành động' }).click();
    const hop = page.getByRole('dialog');
    await expect(hop).toBeVisible();
    const khung = await hop.boundingBox();
    expect(khung.x).toBeGreaterThanOrEqual(0);
    expect(khung.x + khung.width).toBeLessThanOrEqual(390 + 1);
  });
});

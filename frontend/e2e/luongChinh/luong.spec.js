// Luồng chính Lương trên trình duyệt (việc 1, feature/demo-web): không ghi dữ liệu nghiệp vụ (chỉ nhật ký đăng nhập).
// HR/giamDoc mở bảng lương -> chi tiết bảng -> xem phiếu; nhanVien xem phiếu của mình; quanLy/Admin không vào được Bảng lương.
import { test, expect } from '@playwright/test';
import { dangNhapWeb, kiemTraTrangSach, kiemTraTrangCamVeTrangChu, kiemTraKhongTranNgang } from '../troGiupE2e.js';

async function moChiTietBangDauTien(page) {
  await page.goto('/luong/bangLuong');
  await kiemTraTrangSach(page);
  await expect(page.getByRole('heading', { name: 'Bảng lương' })).toBeVisible();
  const dong = page.locator('main table tbody tr').first();
  await expect(
    dong.getByRole('button', { name: 'Hành động' }),
    'Seed phải có sẵn dữ liệu cho bảng này (chạy npm run khoiTaoCsdl)',
  ).toBeVisible();
  await dong.getByRole('button', { name: 'Hành động' }).click();
  await expect(page.getByText('Tổng chi phí lương')).toBeVisible();
  await expect(page.getByText('Số phiếu')).toBeVisible();
}

test.describe('Luồng Lương', () => {
  for (const vaiTro of ['hr', 'giamdoc']) {
    test(`${vaiTro} mở bảng lương, xem chi tiết một phiếu`, async ({ page }) => {
      await dangNhapWeb(page, vaiTro);
      await moChiTietBangDauTien(page);
      await page.locator('main table tbody tr').first().getByRole('button', { name: 'Hành động' }).click();
      const hop = page.getByRole('dialog');
      await expect(hop).toBeVisible();
      await expect(hop).toContainText(/Phiếu lương|Sửa phiếu lương/);
      await page.keyboard.press('Escape');
      await expect(hop).toHaveCount(0);
      await kiemTraKhongTranNgang(page);
    });
  }

  test('nhanvien xem phiếu lương của mình', async ({ page }) => {
    await dangNhapWeb(page, 'nhanvien');
    await page.goto('/luong');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('heading', { name: 'Phiếu lương của tôi' })).toBeVisible();
    const dong = page.locator('main table tbody tr').first();
    await expect(
      dong.getByRole('button', { name: 'Hành động' }),
      'Seed phải có sẵn dữ liệu cho bảng này (chạy npm run khoiTaoCsdl)',
    ).toBeVisible();
    await dong.getByRole('button', { name: 'Hành động' }).click();
    await expect(page.getByRole('dialog')).toContainText(/Phiếu lương tháng \d{2}\/\d{4}/);
    await kiemTraKhongTranNgang(page);
  });

  for (const vaiTro of ['quanly', 'admin']) {
    test(`${vaiTro} không vào được Bảng lương`, async ({ page }) => {
      await dangNhapWeb(page, vaiTro);
      await kiemTraTrangCamVeTrangChu(page, '/luong/bangLuong');
    });
  }
});

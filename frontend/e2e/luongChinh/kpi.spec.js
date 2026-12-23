// Luồng chính KPI trên trình duyệt (việc 1, feature/demo-web): chỉ đọc, không ghi dữ liệu.
import { test, expect } from '@playwright/test';
import { dangNhapWeb, kiemTraTrangSach, kiemTraTrangCamVeTrangChu, kiemTraKhongTranNgang } from '../troGiupE2e.js';

async function moPhieuDauTien(page) {
  const dong = page.locator('main table tbody tr').first();
  await expect(
    dong.getByRole('button', { name: 'Hành động' }),
    'Seed phải có sẵn dữ liệu cho bảng này (chạy npm run khoiTaoCsdl)',
  ).toBeVisible();
  await dong.getByRole('button', { name: 'Hành động' }).click();
  const hop = page.getByRole('dialog');
  await expect(hop).toContainText(/Phiếu KPI|Phiếu đánh giá KPI/);
  await page.keyboard.press('Escape');
  await expect(hop).toHaveCount(0);
}

test.describe('Luồng KPI', () => {
  test('nhanvien xem phiếu KPI của mình, không vào được trang quản lý KPI', async ({ page }) => {
    await dangNhapWeb(page, 'nhanvien');
    await page.goto('/kpi');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('heading', { name: 'Phiếu KPI của tôi' })).toBeVisible();
    await moPhieuDauTien(page);
    await kiemTraKhongTranNgang(page);
    for (const duongDan of ['/kpi/danhGia', '/kpi/chiTieu', '/kpi/kyDanhGia', '/kpi/baoCao']) {
      await kiemTraTrangCamVeTrangChu(page, duongDan);
    }
  });

  for (const vaiTro of ['hr', 'quanly', 'giamdoc']) {
    test(`${vaiTro} mở Đánh giá KPI, xem một phiếu và các tab quản lý`, async ({ page }) => {
      await dangNhapWeb(page, vaiTro);
      await page.goto('/kpi/danhGia');
      await kiemTraTrangSach(page);
      await expect(page.getByRole('heading', { name: 'Đánh giá KPI' })).toBeVisible();
      await moPhieuDauTien(page);
      for (const duongDan of ['/kpi/chiTieu', '/kpi/kyDanhGia', '/kpi/baoCao']) {
        await page.goto(duongDan);
        await kiemTraTrangSach(page);
      }
      await kiemTraKhongTranNgang(page);
    });
  }

  test('admin chỉ thấy Phiếu của tôi, không vào được Đánh giá KPI', async ({ page }) => {
    await dangNhapWeb(page, 'admin');
    await kiemTraTrangCamVeTrangChu(page, '/kpi/danhGia');
  });
});

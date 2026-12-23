// Luồng chính Khen thưởng - Kỷ luật trên trình duyệt (việc 1, feature/demo-web): chỉ đọc, mở form rồi đóng, không gửi.
import { test, expect } from '@playwright/test';
import { dangNhapWeb, kiemTraTrangSach, kiemTraTrangCamVeTrangChu, kiemTraKhongTranNgang } from '../troGiupE2e.js';

async function moQuyetDinh(page) {
  await page.goto('/khenThuongKyLuat');
  await kiemTraTrangSach(page);
  await expect(page.getByRole('heading', { name: 'Quyết định khen thưởng - kỷ luật' })).toBeVisible();
}

test.describe('Luồng Khen thưởng - Kỷ luật', () => {
  test('giamdoc xem chi tiết quyết định và danh sách đề xuất chờ ký', async ({ page }) => {
    await dangNhapWeb(page, 'giamdoc');
    await moQuyetDinh(page);
    const dong = page.locator('main table tbody tr').first();
    await expect(
      dong.getByRole('button', { name: 'Hành động' }),
      'Seed phải có sẵn dữ liệu cho bảng này (chạy npm run khoiTaoCsdl)',
    ).toBeVisible();
    await dong.getByRole('button', { name: 'Hành động' }).click();
    await expect(page.getByRole('dialog')).toContainText(/Quyết định /);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goto('/khenThuongKyLuat/deXuat');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('heading', { name: 'Đề xuất khen thưởng - kỷ luật' })).toBeVisible();
    await kiemTraKhongTranNgang(page);
  });

  test('hr mở form Lập và trình ký rồi hủy, không tạo bản ghi', async ({ page }) => {
    await dangNhapWeb(page, 'hr');
    await page.goto('/khenThuongKyLuat/deXuat');
    await kiemTraTrangSach(page);
    await page.getByRole('button', { name: 'Lập và trình ký' }).click();
    const hop = page.getByRole('dialog');
    await expect(hop).toContainText('Lập khen thưởng - kỷ luật và trình Giám đốc ký');
    await page.keyboard.press('Escape');
    await expect(hop).toHaveCount(0);
    await kiemTraKhongTranNgang(page);
  });

  test('quanly mở form Tạo đề xuất rồi hủy', async ({ page }) => {
    await dangNhapWeb(page, 'quanly');
    await page.goto('/khenThuongKyLuat/deXuat');
    await kiemTraTrangSach(page);
    await page.getByRole('button', { name: 'Tạo đề xuất' }).click();
    await expect(page.getByRole('dialog')).toContainText('Tạo đề xuất khen thưởng - kỷ luật');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  for (const vaiTro of ['nhanvien', 'admin']) {
    test(`${vaiTro} chỉ xem Quyết định, không vào được Đề xuất`, async ({ page }) => {
      await dangNhapWeb(page, vaiTro);
      await moQuyetDinh(page);
      await expect(page.getByRole('button', { name: 'Lập quyết định' })).toHaveCount(0);
      await kiemTraTrangCamVeTrangChu(page, '/khenThuongKyLuat/deXuat');
    });
  }
});

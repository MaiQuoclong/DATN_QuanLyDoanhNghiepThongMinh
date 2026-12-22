// Tiện ích dùng chung cho 5 spec Playwright (frontend/e2e/<vaiTro>.spec.js).
import { expect } from '@playwright/test';

export const MAT_KHAU_SEED = 'MatKhau@123';

export async function dangNhapWeb(page, tenDangNhap, matKhau = MAT_KHAU_SEED) {
  await page.goto('/dangNhap');
  await page.locator('input[name="tenDangNhap"]').fill(tenDangNhap);
  await page.locator('input[name="matKhau"]').fill(matKhau);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/$/);
  await kiemTraTrangSach(page);
}

// Kiểm tra trang không bị tràn ngang vượt quá chiều rộng khung nhìn (1366px và 390px)
export async function kiemTraKhongTranNgang(page, kichThuoc = [1366, 390]) {
  for (const chieuRong of kichThuoc) {
    await page.setViewportSize({ width: chieuRong, height: chieuRong <= 480 ? 844 : 768 });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const html = document.documentElement;
            return html.scrollWidth - html.clientWidth;
          }),
        { message: `Trang ${page.url()} bị tràn ngang ở chiều rộng ${chieuRong}px`, timeout: 5_000 },
      )
      .toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}

// Chờ trang lazy-load render xong thật (hết màn hình chờ Suspense/TuyenBaoVe) và không có lỗi hiển thị
export async function kiemTraTrangSach(page) {
  await expect(page.locator('main')).toBeVisible();
  await expect(page.getByText('Đang tải phiên đăng nhập...')).toHaveCount(0);
  await expect(page.getByText('Đang tải trang...')).toHaveCount(0);
  await expect(page.locator('main h1, main h2').first()).toBeVisible();
  await expect(page.getByText('Đã xảy ra lỗi hiển thị')).toHaveCount(0);
  await expect(page.getByText('Lỗi hệ thống')).toHaveCount(0);
}

// Kiểm tra gõ trực tiếp URL trang cấm sẽ bị TuyenBaoVe chuyển hướng về Trang chủ '/'
export async function kiemTraTrangCamVeTrangChu(page, duongDanCam) {
  await page.goto(duongDanCam);
  await expect(page).toHaveURL(/\/$/);
}

// Kiểm tra F5 vẫn giữ phiên đăng nhập ở đúng trang hiện tại
export async function kiemTraGiuPhienSauF5(page, mauUrl) {
  await page.reload();
  await expect(page).toHaveURL(mauUrl);
  await kiemTraTrangSach(page);
}

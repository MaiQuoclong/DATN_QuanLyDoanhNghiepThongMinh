// Playwright E2E — Vai trò Nhân viên (nhanvien).
// Bao phủ: [UI-C-03], phần giao diện của [NS-D-04], [HD-D-02], [CC-D-03] và lối tắt Báo cáo AI (UI-L2).
import { test, expect } from '@playwright/test';
import { dangNhapWeb, kiemTraKhongTranNgang, kiemTraTrangSach, kiemTraTrangCamVeTrangChu, kiemTraGiuPhienSauF5 } from './troGiupE2e.js';

test.describe('E2E Giao diện — Vai trò Nhân viên', () => {
  test('[UI-C-03] nhanVien đăng nhập, xem các trang cá nhân ở 1366px/390px, giữ phiên sau F5 và bị chặn trang cấm', async ({ page }) => {
    await dangNhapWeb(page, 'nhanvien');
    await kiemTraKhongTranNgang(page);

    // F5 tại Tổng quan vẫn giữ phiên đăng nhập
    await kiemTraGiuPhienSauF5(page, /\/$/);

    // Kiểm tra các trang cá nhân được phép
    const trangCaNhan = [
      '/nhanSu',
      '/nhanSu/hopDong',
      '/nhanSu/phongBan',
      '/chamCong',
      '/chamCong/dieuChinh',
      '/nghiPhep',
      '/luong',
      '/kpi',
      '/khenThuongKyLuat',
      '/troLyAi',
      '/troLyAi/taiLieu',
      '/troLyAi/baoCao',
    ];
    for (const duongDan of trangCaNhan) {
      await page.goto(duongDan);
      await expect(page).toHaveURL(new RegExp(`${duongDan}$`));
      await kiemTraTrangSach(page);
    }

    // [CC-D-03]: Phòng ban đã render xong và không có nút thêm phòng ban hay bổ nhiệm
    await page.goto('/nhanSu/phongBan');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('button', { name: /Thêm phòng ban/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Bổ nhiệm/i })).toHaveCount(0);
    await kiemTraKhongTranNgang(page);

    // [HD-D-02]: Hợp đồng đã render xong, chỉ xem của mình, không có nút lập hợp đồng
    await page.goto('/nhanSu/hopDong');
    await kiemTraTrangSach(page);
    await expect(page.getByRole('button', { name: /Lập hợp đồng/i })).toHaveCount(0);

    // [NS-D-04] & [UI-C-03]: Gõ thẳng URL trang cấm -> bị đưa về trang chủ '/'
    for (const duongDanCam of ['/nhanSu/danhSach', '/nhanSu/danhSach/5', '/luong/bangLuong', '/heThong/taiKhoan', '/nghiPhep/duyetDon']) {
      await kiemTraTrangCamVeTrangChu(page, duongDanCam);
    }
  });
});

// Kịch bản trải nghiệm loại I (docs/kich-ban-kiem-thu/UX.md), phần tự động UX-I-04..I-16.
// Chạy trên web dev (Vite :5173 -> backend :5000) với seed chuẩn; không ghi dữ liệu (lỗi/độ trễ giả lập bằng page.route).
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { dangNhapWeb, kiemTraTrangSach, MAT_KHAU_SEED } from '../troGiupE2e.js';

const MAN_HINH_CHINH = ['/', '/nhanSu/danhSach', '/chamCong', '/nghiPhep', '/luong/bangLuong', '/kpi', '/troLyAi'];
const TEN_DAI = 'Nguyễn Thị Phương Hoàng Ngọc Diễm Quỳnh Trang Thùy Dương';

test.describe('UX-I tự động', () => {
  test('[UX-I-04] đang tải và trạng thái rỗng trên danh sách', async ({ page }) => {
    await dangNhapWeb(page, 'hr');
    // Trễ API danh sách nhân viên 1,5 s để thấy trạng thái đang tải
    await page.route('**/api/v1/nhanVien?*', async (route) => {
      await new Promise((xong) => setTimeout(xong, 1500));
      await route.continue();
    });
    await page.goto('/nhanSu/danhSach');
    await expect(page.getByText('Đang tải...')).toBeVisible();
    await page.unroute('**/api/v1/nhanVien?*');
    await expect(page.getByText('Đang tải...')).toHaveCount(0);
    // Bộ lọc không có kết quả: có lời nhắn, không phải bảng trắng
    await page.locator('.thanhLoc input').first().fill('khongtontaixyz123');
    await expect(page.locator('td.oRong')).toContainText(/Không có|không tìm thấy/i);
  });

  test('[UX-I-05] backend 500 hoặc mất mạng: thông báo tiếng Việt, trang không trắng', async ({ page }) => {
    await dangNhapWeb(page, 'hr');
    await page.route('**/api/v1/donNghiPhep**', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, code: 500, message: 'Lỗi hệ thống, vui lòng thử lại sau', data: null }),
      }),
    );
    await page.goto('/nghiPhep');
    await expect(page.locator('.thongBao.loi').first()).toContainText('Lỗi hệ thống, vui lòng thử lại sau');
    await expect(page.locator('main h1, main h2').first()).toBeVisible();
    // Có nút "Thử lại": backend hồi phục -> bấm là tải lại được, thông báo lỗi biến mất
    const thuLaiDon = page.locator('.thongBao.loi').getByRole('button', { name: 'Thử lại' });
    await expect(thuLaiDon).toBeVisible();
    await page.unroute('**/api/v1/donNghiPhep**');
    await thuLaiDon.click();
    await expect(page.locator('.thongBao.loi')).toHaveCount(0);
    await expect(page.locator('table tbody tr').first()).toBeVisible();
    // Mất mạng: request bị hủy -> câu mặc định của goiApi
    await page.route('**/api/v1/nhanVien?*', (route) => route.abort('internetdisconnected'));
    await page.goto('/nhanSu/danhSach');
    await expect(page.locator('.thongBao.loi').first()).toContainText('Không kết nối được máy chủ');
    await expect(page.locator('nav, aside').first()).toBeVisible();
    await page.unroute('**/api/v1/nhanVien?*');
    await page.locator('.thongBao.loi').getByRole('button', { name: 'Thử lại' }).click();
    await expect(page.locator('.thongBao.loi')).toHaveCount(0);
    await expect(page.getByText('Nguyễn').first()).toBeVisible();
  });

  test('[UX-I-06] AI service tắt: trợ lý báo tạm thời không khả dụng, phần còn lại vẫn dùng được', async ({ page }) => {
    await dangNhapWeb(page, 'nhanvien');
    const thongBao = 'Trợ lý AI tạm thời không khả dụng, vui lòng thử lại sau';
    await page.route('**/api/v1/troLyAi/**', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, code: 503, message: thongBao, data: null }),
      }),
    );
    await page.goto('/troLyAi');
    await expect(page.getByText(/tạm thời không khả dụng/).first()).toBeVisible();
    await page.goto('/nghiPhep');
    await kiemTraTrangSach(page);
  });

  test('[UX-I-07] form lỗi validate: focus trường lỗi đầu tiên, giữ dữ liệu đã nhập', async ({ page }) => {
    await dangNhapWeb(page, 'nhanvien');
    await page.goto('/nghiPhep?tao=1');
    const form = page.locator('#formTaoDon');
    await expect(form).toBeVisible();
    const lyDo = form.locator('textarea, input[type="text"]').last();
    await lyDo.fill('Việc gia đình');
    await page.locator('button[form="formTaoDon"]').click();
    // Trình duyệt chặn gửi (required), focus nhảy vào trường lỗi đầu tiên và báo tại trường
    const trangThai = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      khongHopLe: document.activeElement?.matches(':invalid'),
      thongBao: document.activeElement?.validationMessage,
    }));
    expect(trangThai.khongHopLe).toBe(true);
    expect(trangThai.thongBao).not.toBe('');
    await expect(form).toBeVisible();
    await expect(lyDo).toHaveValue('Việc gia đình');
  });

  test('[UX-I-08] thao tác không hoàn tác được có hộp xác nhận nêu hậu quả', async ({ page }) => {
    await dangNhapWeb(page, 'hr');
    await page.goto('/nhanSu/danhSach');
    await page.locator('tbody tr').first().locator('button').last().click();
    await expect(page).toHaveURL(/\/nhanSu\/(danhSach\/)?\d+/);
    const nut = page.getByRole('button', { name: /trạng thái/i }).first();
    await nut.click();
    const hop = page.getByRole('dialog');
    await expect(hop).toBeVisible();
    await hop.locator('select').first().selectOption('DA_NGHI_VIEC');
    await expect(hop).toContainText(/hủy|không thể hoàn tác|nghỉ việc/i);
    await page.keyboard.press('Escape');
    await expect(hop).toHaveCount(0);
  });

  test('[UX-I-09] phiên hết hạn: về đăng nhập có thông báo, đăng nhập lại quay về đúng trang', async ({ page, context }) => {
    await dangNhapWeb(page, 'nhanvien');
    await page.goto('/nghiPhep');
    await kiemTraTrangSach(page);
    await context.clearCookies();
    await page.goto('/kpi');
    await expect(page).toHaveURL(/\/dangNhap/);
    await page.locator('input[name="tenDangNhap"]').fill('nhanvien');
    await page.locator('input[name="matKhau"]').fill(MAT_KHAU_SEED);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/kpi/);
    // Phiên bị backend từ chối giữa chừng (401) -> thông báo hết phiên ở trang đăng nhập
    await page.route('**/api/v1/**', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, code: 401, message: 'Phiên đăng nhập đã hết hạn', data: null }),
      }),
    );
    // Chuyển trang trong ứng dụng (không tải lại) để request bị 401 giữa phiên
    // Request nền (chuông) có thể nhận 401 trước và đã đưa về đăng nhập: khi đó không còn link để bấm
    await page
      .locator('a[href="/nghiPhep"]:visible')
      .first()
      .click({ timeout: 3000 })
      .catch(() => {});
    await expect(page).toHaveURL(/\/dangNhap/);
    await expect(page.locator('.hopLoi')).toBeVisible();
  });

  test('[UX-I-10] viewport 375/768/1366: không tràn ngang, vùng bấm ≥ 24px', async ({ page }) => {
    test.setTimeout(120_000);
    await dangNhapWeb(page, 'hr');
    for (const duongDan of MAN_HINH_CHINH) {
      await page.goto(duongDan);
      await kiemTraTrangSach(page);
      for (const rong of [375, 768, 1366]) {
        await page.setViewportSize({ width: rong, height: 800 });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
            message: `${duongDan} tràn ngang ở ${rong}px`,
          })
          .toBeLessThanOrEqual(2);
        const nutNho = await page.evaluate(() =>
          [...document.querySelectorAll('button, a[href], select, input:not([type="hidden"])')]
            .filter((e) => {
              // Ô nhập nằm trong <label> thì vùng bấm là cả nhãn (bấm nhãn cũng focus ô)
              const r = (e.closest('label') ?? e).getBoundingClientRect();
              return (
                r.width > 0 && r.height > 0 && (r.height < 24 || r.width < 24) && !e.closest('td, .oChu, p, li') && !e.matches('a.lienKet')
              );
            })
            .map((e) => e.outerHTML.slice(0, 80)),
        );
        expect(nutNho, `${duongDan} ${rong}px có vùng bấm < 24px`).toEqual([]);
      }
      await page.setViewportSize({ width: 1366, height: 768 });
    }
  });

  test('[UX-I-11] axe-core: 0 vi phạm serious/critical trên 8 màn hình chính', async ({ page }) => {
    test.setTimeout(120_000);
    const quet = async (ten) => {
      const kq = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const nghiemTrong = kq.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id} (${v.nodes.length})`);
      expect(nghiemTrong, `axe ${ten}`).toEqual([]);
    };
    await page.goto('/dangNhap');
    await quet('/dangNhap');
    await dangNhapWeb(page, 'hr');
    for (const duongDan of MAN_HINH_CHINH) {
      await page.goto(duongDan);
      await kiemTraTrangSach(page);
      await page.waitForLoadState('networkidle');
      await quet(duongDan);
    }
  });

  test('[UX-I-12] dùng bằng bàn phím: đăng nhập, mở form xin nghỉ, Esc đóng hộp thoại, focus nhìn thấy', async ({ page }) => {
    await page.goto('/dangNhap');
    await expect(page.locator('input[name="tenDangNhap"]')).toBeFocused(); // autoFocus
    await page.keyboard.type('nhanvien');
    await page.keyboard.press('Tab');
    await page.keyboard.type(MAT_KHAU_SEED);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/nghiPhep?tao=1');
    const hop = page.getByRole('dialog');
    await expect(hop).toBeVisible();
    // Focus nằm trong hộp thoại; Tab không thoát ra ngoài (focus trap)
    for (let i = 0; i < 15; i += 1) await page.keyboard.press('Tab');
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))).toBe(true);
    // Focus nhìn thấy được (outline từ :focus-visible)
    const vien = await page.evaluate(() => {
      const kieu = getComputedStyle(document.activeElement);
      return kieu.outlineStyle !== 'none' || kieu.boxShadow !== 'none';
    });
    expect(vien).toBe(true);
    await page.keyboard.press('Escape');
    await expect(hop).toHaveCount(0);
  });

  test('[UX-I-13] định dạng Việt Nam: tiền có dấu chấm + đ, ngày dd/mm/yyyy', async ({ page }) => {
    await dangNhapWeb(page, 'nhanvien');
    await page.goto('/luong');
    await kiemTraTrangSach(page);
    await expect(page.locator('main')).toContainText(/\d{1,3}(\.\d{3})+\s?(₫|đ)/);
    await page.goto('/nghiPhep');
    await kiemTraTrangSach(page);
    await expect(page.locator('main tbody').first()).toContainText(/\d{2}\/\d{2}\/\d{4}/);
    await expect(page.locator('main tbody').first()).not.toContainText(/\d{4}-\d{2}-\d{2}/);
  });

  test('[UX-I-14] tên rất dài nhiều dấu không vỡ bảng', async ({ page }) => {
    await dangNhapWeb(page, 'hr');
    await page.route('**/api/v1/nhanVien?*', async (route) => {
      const phanHoi = await route.fetch();
      const body = await phanHoi.json();
      body.data.items[0].hoVaTen = TEN_DAI;
      await route.fulfill({ response: phanHoi, json: body });
    });
    await page.goto('/nhanSu/danhSach');
    await expect(page.getByText(TEN_DAI)).toBeVisible();
    // Ô chứa tên không đè sang ô bên cạnh (đo ở 1366px, dạng bảng)
    const vuot = await page.evaluate((ten) => {
      const td = [...document.querySelectorAll('tbody td')].find((o) => o.textContent.includes(ten));
      return td.scrollWidth - td.clientWidth;
    }, TEN_DAI);
    expect(vuot).toBeLessThanOrEqual(1);
    for (const rong of [1366, 375]) {
      await page.setViewportSize({ width: rong, height: 800 });
      const tran = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(tran, `tràn ngang ở ${rong}px`).toBeLessThanOrEqual(2);
    }
  });

  test('[UX-I-15] tìm kiếm không dấu ra tên có dấu', async ({ page }) => {
    await dangNhapWeb(page, 'hr');
    await page.goto('/nhanSu/danhSach');
    await kiemTraTrangSach(page);
    await page.locator('.thanhLoc input').first().fill('nguyen van');
    await expect(page.locator('tbody tr').first()).toContainText(/Nguyễn Văn/);
  });

  test('[UX-I-16] visual regression trang tĩnh (đăng nhập, 404)', async ({ page }) => {
    // Mốc ảnh chụp trên Windows (font khác Linux); CI Ubuntu bỏ qua để không lệch giả
    test.skip(process.platform !== 'win32', 'Mốc ảnh chỉ có cho Windows');
    await page.goto('/dangNhap');
    await expect(page.locator('form')).toBeVisible();
    await expect(page).toHaveScreenshot('dangNhap.png', { maxDiffPixelRatio: 0.01 });
    await dangNhapWeb(page, 'nhanvien');
    await page.goto('/khongTonTai');
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('main')).toHaveScreenshot('trang404.png', { maxDiffPixelRatio: 0.01 });
  });
});

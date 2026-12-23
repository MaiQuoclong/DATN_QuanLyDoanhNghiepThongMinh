// Luồng chính Trợ lý AI trên trình duyệt (việc 1, feature/demo-web).
// Giả lập phản hồi hỏi đáp/báo cáo và mọi API phiên bằng page.route: không gọi LLM thật, không tạo phiên trong DB.
// Ngoại lệ duy nhất ghi DB: nhật ký đăng nhập của dangNhapWeb (giống mọi spec E2E khác).
import { test, expect } from '@playwright/test';
import { dangNhapWeb, kiemTraTrangSach, kiemTraKhongTranNgang } from '../troGiupE2e.js';

const PHIEN_GIA = { id: 999999, tieuDePhien: 'Phiên kiểm thử E2E' };

function traVe(route, data) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, code: 200, message: 'OK', data }),
  });
}

test.describe('Luồng Trợ lý AI', () => {
  test('nhanvien hỏi quy chế: hiện câu trả lời kèm nguồn trích dẫn số điều', async ({ page }) => {
    await dangNhapWeb(page, 'nhanvien');
    await page.route('**/api/v1/troLyAi/hoiDap', (route) =>
      traVe(route, {
        phien: PHIEN_GIA,
        traLoi: 'Nhân viên được nghỉ phép năm **12 ngày** theo Điều 5 quy chế.',
        nguonTrichDan: [{ taiLieuId: 1, soThuTu: 1, viTri: 'Điều 5', tieuDe: 'Quy chế nghỉ phép', doanTrich: 'Người lao động...' }],
        cheDo: 'RAG',
        loaiPhanHoi: 'TRA_LOI',
        banNhap: null,
        thoiGian: new Date().toISOString(),
      }),
    );
    // Danh sách phiên trống, thao tác phiên khác trả phiên giả: không phụ thuộc và không ghi phiên thật
    await page.route('**/api/v1/troLyAi/phien**', (route) => traVe(route, route.request().method() === 'GET' ? [] : PHIEN_GIA));
    await page.goto('/troLyAi');
    await kiemTraTrangSach(page);
    const o = page.getByRole('textbox', { name: 'Câu hỏi cho Trợ lý AI' });
    await o.fill('Tôi được nghỉ phép năm bao nhiêu ngày?');
    await page.getByRole('button', { name: 'Gửi' }).click();
    await expect(page.getByText('Tôi được nghỉ phép năm bao nhiêu ngày?')).toBeVisible();
    await expect(page.getByText('12 ngày')).toBeVisible();
    await expect(page.getByText('Nguồn trích dẫn')).toBeVisible();
    await expect(page.locator('.viTriTrichDan').first()).toHaveText('Điều 5');
    await kiemTraKhongTranNgang(page);
  });

  for (const vaiTro of ['hr', 'giamdoc', 'quanly', 'admin']) {
    test(`${vaiTro} hỏi Báo cáo dữ liệu: hiện bảng kết quả`, async ({ page }) => {
      await dangNhapWeb(page, vaiTro);
      await page.route('**/api/v1/baoCaoAi/truyVan', (route) =>
        traVe(route, {
          loaiPhanHoi: 'KET_QUA',
          giaiThich: 'Đếm theo phòng ban',
          cot: [
            { ten: 'tenPhongBan', kieu: 'CHU' },
            { ten: 'soLuong', kieu: 'SO' },
          ],
          dong: [
            ['Phòng Kỹ thuật', 12],
            ['Phòng Nhân sự', 4],
          ],
          soDong: 2,
          biCatBot: false,
          phamVi: null,
        }),
      );
      await page.goto('/troLyAi/baoCao');
      await kiemTraTrangSach(page);
      await expect(page.getByRole('heading', { name: 'Báo cáo dữ liệu bằng AI' })).toBeVisible();
      const o = page.getByPlaceholder('VD: Số ngày nghỉ phép đã dùng theo phòng ban năm nay');
      await o.fill('Số nhân viên theo phòng ban');
      await o.press('Enter');
      await expect(page.locator('main table tbody tr')).toHaveCount(2);
      await expect(page.getByRole('cell', { name: 'Phòng Kỹ thuật' })).toBeVisible();
      await kiemTraKhongTranNgang(page);
    });
  }
});

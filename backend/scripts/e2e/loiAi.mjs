// Mục 4: AI lỗi. Tham số: tat | khongKhoa | lechKhoa | bat
import { kiemTraMayChu, goi, dangNhap, kiem, tom, tongKet } from './lib.mjs';

await kiemTraMayChu();

const cheDo = process.argv[2];
for (const t of ['hr', 'nhanvien', 'giamdoc']) await dangNhap(t);
const s = (r) => JSON.stringify(r.d ?? r.j).slice(0, 400);
let r;
if (cheDo === 'tat' || cheDo === 'lechKhoa') {
  r = await goi('POST', '/troLyAi/hoiDap', { tk: 'nhanvien', body: { cauHoi: 'Nghỉ kết hôn được mấy ngày?' } });
  kiem(`M4.1/8 [${cheDo}] hỏi AI -> 503 thân thiện`, r.status === 503 && /tạm thời không khả dụng|thử lại/i.test(r.msg), tom(r));
  r = await goi('POST', '/baoCaoAi/truyVan', { tk: 'giamdoc', body: { cauHoi: 'Số nhân viên theo phòng ban' } });
  kiem(`M4.2 [${cheDo}] báo cáo -> 503 thân thiện`, r.status === 503, tom(r));
  r = await goi('GET', '/sucKhoe', { tk: 'hr' });
  kiem(
    `M4.1 [${cheDo}] sucKhoe backend OK, ai MAT_KET_NOI`,
    r.status === 200 && r.d?.csdl === 'KET_NOI' && r.d?.ai !== 'HOAT_DONG' && (cheDo !== 'lechKhoa' || r.d?.ai === 'SAI_KHOA_NOI_BO'),
    tom(r),
  );
  r = await goi('GET', '/taiLieuQuyChe', { tk: 'hr' });
  const tl = r.d?.items?.[0];
  r = await goi('POST', `/taiLieuQuyChe/${tl?.id}/lapChiMuc`, { tk: 'hr' });
  kiem(`M4.3 [${cheDo}] lập chỉ mục -> cảnh báo, không 500`, r.status !== 500 && r.status < 600, tom(r));
  const f = new FormData();
  f.append('maTaiLieu', 'QC-M4' + (Date.now() % 1000));
  f.append('tieuDe', 'Tài liệu khi AI tắt');
  f.append('tep', new Blob(['# QC\n\nĐiều 1. Nội dung test.\n']), 'a.md');
  r = await goi('POST', '/taiLieuQuyChe', { tk: 'hr', body: f });
  kiem(`M4.3 [${cheDo}] tải lên vẫn lưu bản ghi (201 + cảnh báo)`, r.status === 201, tom(r));
  if (r.status === 201) await goi('DELETE', `/taiLieuQuyChe/${r.d?.id ?? r.d?.taiLieu?.id}`, { tk: 'hr' });
  r = await goi('GET', `/quyPhep/cuaToi?nam=${new Date().getFullYear()}`, { tk: 'nhanvien' });
  kiem(`M4.4 [${cheDo}] nghỉ phép bình thường`, r.status === 200, tom(r));
  r = await goi('GET', '/bangLuong', { tk: 'hr' });
  kiem(`M4.4 [${cheDo}] lương bình thường`, r.status === 200, tom(r));
  r = await goi('GET', '/troLyAi/phien', { tk: 'nhanvien' });
  kiem(`M4 [${cheDo}] danh sách phiên -> không 500`, r.status !== 500, tom(r));
}
if (cheDo === 'khongKhoa') {
  r = await goi('GET', '/sucKhoe');
  kiem('M4.5 llm CHUA_CAU_HINH', r.d?.llm === 'CHUA_CAU_HINH', tom(r));
  r = await goi('POST', '/troLyAi/hoiDap', { tk: 'nhanvien', body: { cauHoi: 'Nghỉ kết hôn được mấy ngày?' } });
  kiem('M4.5 RAG dự phòng (đoạn trích), không 500', r.status === 200 && r.d?.nguonTrichDan?.length > 0 && r.d?.cheDo !== 'LLM', s(r));
  r = await goi('POST', '/troLyAi/hoiDap', { tk: 'nhanvien', body: { cauHoi: 'Xin nghỉ phép thứ Sáu tuần sau' } });
  kiem('M4.6 tạo đơn dự phòng, gợi ý link', r.status === 200 && /nghiPhep|Nghỉ phép|tạo đơn/i.test(r.d?.traLoi), s(r));
  r = await goi('POST', '/baoCaoAi/truyVan', { tk: 'giamdoc', body: { cauHoi: 'Số nhân viên theo phòng ban' } });
  kiem('M4.7 báo cáo DU_PHONG, không 500', r.status === 200 && r.d?.loaiPhanHoi === 'DU_PHONG', s(r));
}
if (cheDo === 'bat') {
  r = await goi('POST', '/troLyAi/hoiDap', { tk: 'nhanvien', body: { cauHoi: 'Nghỉ kết hôn được mấy ngày?' } });
  kiem('M4.9 bật lại, hỏi được không cần restart backend', r.status === 200 && r.d?.cheDo === 'LLM', s(r));
  r = await goi('GET', '/sucKhoe');
  kiem('M4.9 sucKhoe ai HOAT_DONG', r.d?.ai === 'HOAT_DONG', tom(r));
}
tongKet();

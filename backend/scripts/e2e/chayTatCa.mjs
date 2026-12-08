// Chạy lần lượt các nhóm E2E; mặc định dựng lại CSDL (scripts/khoiTaoCsdl.js) trước mỗi nhóm và sau nhóm cuối.
// Dùng: npm run e2e [-- --khongDungLai] [-- troLyAi luongThangTruoc ...]. Thoát mã 1 nếu có nhóm FAIL.
// Không gồm loiAi (cần tắt/bật ai-service bằng tay, xem README.md).
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const thuMuc = path.dirname(fileURLToPath(import.meta.url));
const thuMucBackend = path.resolve(thuMuc, '../..');
const NHOM = ['taiKhoanPhanQuyen', 'hoSoHopDong', 'chamCongNghiPhep', 'luongKpiKhenThuong', 'troLyAi', 'luongThangTruoc'];
const thamSo = process.argv.slice(2);
const dungLai = !thamSo.includes('--khongDungLai');
const chon = thamSo.filter((t) => !t.startsWith('--'));
const cacNhom = chon.length ? NHOM.filter((n) => chon.includes(n)) : NHOM;

function dungLaiCsdl() {
  const kq = spawnSync(process.execPath, ['scripts/khoiTaoCsdl.js'], { cwd: thuMucBackend, stdio: 'inherit' });
  if (kq.status !== 0) {
    console.error('Dựng lại CSDL thất bại, dừng.');
    process.exit(2);
  }
}

const ketQua = [];
for (const nhom of cacNhom) {
  if (dungLai) dungLaiCsdl();
  // Nhóm AI cần chỉ mục RAG khớp tài liệu mẫu hiện tại (ai-service phải đang chạy)
  if (nhom === 'troLyAi') spawnSync(process.execPath, ['scripts/lapChiMucTatCa.js'], { cwd: thuMucBackend, stdio: 'inherit' });
  console.log(`\n########## ${nhom} ##########`);
  const kq = spawnSync(process.execPath, [path.join(thuMuc, `${nhom}.mjs`)], { cwd: thuMucBackend, stdio: 'inherit' });
  if (kq.status === 2) process.exit(2); // backend chưa chạy
  ketQua.push([nhom, kq.status === 0]);
}
if (dungLai) dungLaiCsdl();

console.log('\n========== TỔNG KẾT E2E ==========');
for (const [nhom, ok] of ketQua) console.log(`${ok ? 'OK  ' : 'FAIL'} ${nhom}`);
if (ketQua.some(([, ok]) => !ok)) process.exitCode = 1;

// Thư viện E2E: đăng nhập, gọi API, ghi kết quả PASS/FAIL (gọi API thật của backend đang chạy, xem README.md)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env'), quiet: true });

// E2E_BASE_URL (vd http://localhost:5000 hoặc http://localhost:5000/api/v1); để trống thì dùng cổng CONG của backend
function layBase() {
  const goc = (process.env.E2E_BASE_URL || `http://localhost:${process.env.CONG || 5000}`).replace(/\/+$/, '');
  return goc.endsWith('/api/v1') ? goc : `${goc}/api/v1`;
}
export const BASE = layBase();
// Mật khẩu chung của tài khoản seed; ghi đè bằng E2E_MAT_KHAU nếu đã đổi
export const MAT_KHAU = process.env.E2E_MAT_KHAU || 'MatKhau@123';
const tokens = {};
export const ketQua = { pass: 0, fail: 0, loi: [] };

export async function goi(method, url, { tk, body, raw, headers = {} } = {}) {
  const h = { ...headers };
  if (tk) h.Authorization = `Bearer ${tokens[tk] ?? tk}`;
  let b;
  if (body instanceof FormData) b = body;
  else if (body !== undefined) {
    h['Content-Type'] = 'application/json';
    b = JSON.stringify(body);
  }
  const t0 = Date.now();
  const r = await fetch(BASE + url, { method, headers: h, body: b });
  const ms = Date.now() - t0;
  if (raw) return { status: r.status, text: await r.text(), headers: r.headers, ms };
  let j;
  try {
    j = await r.json();
  } catch {
    j = null;
  }
  return { status: r.status, j, d: j?.data, msg: j?.message, ms };
}

export async function dangNhap(ten, mk = MAT_KHAU) {
  const r = await goi('POST', '/xacThuc/dangNhap', {
    body: { tenDangNhap: ten, matKhau: mk },
    headers: { 'X-Tra-Token': '1' },
  });
  if (r.status === 200) tokens[ten] = r.d.token;
  return r;
}

export function datToken(ten, tok) {
  tokens[ten] = tok;
}

export function kiem(ten, dieuKien, chiTiet = '') {
  if (dieuKien) {
    ketQua.pass++;
    console.log(`  PASS ${ten}`);
  } else {
    ketQua.fail++;
    ketQua.loi.push(`${ten} :: ${chiTiet}`);
    console.log(`  FAIL ${ten} :: ${typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet)}`.slice(0, 600));
  }
}

export function tom(r) {
  return `${r.status} ${r.msg ?? ''} ${JSON.stringify(r.d ?? '').slice(0, 300)}`;
}

export function ngay(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function thang(offset = 0) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export function congNgay(n, tu = new Date()) {
  const d = new Date(tu);
  d.setDate(d.getDate() + n);
  return d;
}
// Thứ trong tuần (1=T2..5=T6) của tuần sau + k tuần
export function thuTuanSau(thu, k = 0) {
  const d = new Date();
  const dow = d.getDay() || 7;
  return congNgay(7 - dow + thu + 7 * k, d);
}

export async function coNhatKy(hanhDong, tk = 'admin') {
  const r = await goi('GET', `/nhatKyHeThong?hanhDong=${hanhDong}&kichThuoc=5`, { tk });
  const items = r.d?.items ?? [];
  return items.length > 0 ? items[0] : null;
}

// Dừng sớm nếu backend chưa chạy hoặc chưa kết nối CSDL (tránh hàng loạt FAIL khó hiểu)
export async function kiemTraMayChu() {
  try {
    const r = await fetch(`${BASE}/sucKhoe`);
    const j = await r.json();
    if (r.status !== 200 || j?.data?.csdl !== 'KET_NOI') throw new Error(`sucKhoe trả ${r.status} ${JSON.stringify(j?.data)}`);
    return j.data;
  } catch (loi) {
    console.error(`Không gọi được backend tại ${BASE} (${loi.message}). Chạy "npm run dev" và kiểm tra E2E_BASE_URL/CONG.`);
    process.exit(2);
  }
}

export function tongKet() {
  console.log(`
=== ${ketQua.pass} PASS / ${ketQua.fail} FAIL ===`);
  for (const l of ketQua.loi) console.log(' - ' + String(l).slice(0, 500));
  if (ketQua.fail > 0) process.exitCode = 1;
}

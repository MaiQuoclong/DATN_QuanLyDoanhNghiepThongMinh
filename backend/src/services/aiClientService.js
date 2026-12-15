const LoiUngDung = require('../utils/LoiUngDung');

// Cầu nối Express -> ai-service (FastAPI). Mọi lỗi mạng/timeout/khóa nội bộ sai đều quy về 503 thân thiện
// để backend không sập; lỗi nghiệp vụ 4xx (trừ 401/403) của ai-service được chuyển tiếp nguyên thông báo.
const THONG_BAO_KHONG_KHA_DUNG = 'Trợ lý AI tạm thời không khả dụng, vui lòng thử lại sau';

function layCauHinhAi() {
  return {
    duongDanGoc: (process.env.AI_SERVICE_URL || 'http://localhost:8000').replace(/\/+$/, ''),
    khoaNoiBo: process.env.AI_SERVICE_KEY || '',
    thoiGianCho: Number(process.env.AI_TIMEOUT_MS) || 30000,
  };
}

async function goiAiService(duongDan, { method = 'GET', body, thoiGianCho } = {}) {
  const cauHinh = layCauHinhAi();
  const boHuy = new AbortController();
  const hen = setTimeout(() => boHuy.abort(), thoiGianCho || cauHinh.thoiGianCho);
  let phanHoi;
  let duLieu = null;
  try {
    phanHoi = await fetch(`${cauHinh.duongDanGoc}${duongDan}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Khoa-Noi-Bo': cauHinh.khoaNoiBo },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: boHuy.signal,
    });
    // Đọc body vẫn nằm trong thời gian chờ: ai-service treo giữa chừng cũng bị hủy
    try {
      duLieu = await phanHoi.json();
    } catch (loiDoc) {
      if (loiDoc.name === 'AbortError') throw loiDoc;
      duLieu = null;
    }
  } catch (loi) {
    // ECONNREFUSED, DNS, timeout (AbortError)...
    console.error(`[aiClientService] ${method} ${duongDan} thất bại: ${loi.name} ${loi.cause?.code || loi.message}`);
    throw new LoiUngDung(503, THONG_BAO_KHONG_KHA_DUNG);
  } finally {
    clearTimeout(hen);
  }

  if (phanHoi.ok && duLieu?.success) return duLieu.data;

  const laLoiNghiepVu = phanHoi.status >= 400 && phanHoi.status < 500 && ![401, 403].includes(phanHoi.status);
  if (laLoiNghiepVu && typeof duLieu?.message === 'string') {
    throw new LoiUngDung(phanHoi.status, duLieu.message);
  }
  // Chỉ ghi log phía server (không trả ra client) để phân biệt sai khóa nội bộ / ai-service chưa cấu hình khóa
  const chiTiet = typeof duLieu?.message === 'string' ? `: ${duLieu.message}` : '';
  console.error(`[aiClientService] ${method} ${duongDan} trả HTTP ${phanHoi.status}${chiTiet}`);
  const loi = new LoiUngDung(503, THONG_BAO_KHONG_KHA_DUNG);
  loi.maHttpGoc = phanHoi.status; // chỉ dùng nội bộ (phân biệt sai khóa 401/403 khi kiểm tra sức khỏe)
  throw loi;
}

// Kiểm tra nhanh ai-service cho trang tổng quan: không ném lỗi, chỉ trả trạng thái.
// /sucKhoe không cần khóa nên phải gọi thêm /noiBo/kiemTra: AI_SERVICE_KEY hai bên lệch nhau thì mọi chức năng AI
// đều 503 dù ai-service vẫn chạy -> SAI_KHOA_NOI_BO (chỉ khi ai-service trả 401/403; timeout/5xx/404 = MAT_KET_NOI).
// Kết quả giữ 30 giây: route /sucKhoe công khai, tránh mỗi request sinh 2 lời gọi sang ai-service.
const THOI_GIAN_GIU_SUC_KHOE_MS = 30000;
let boNhoDemSucKhoe = null;

async function kiemTraSucKhoeAiTrucTiep() {
  let duLieu;
  try {
    duLieu = await goiAiService('/sucKhoe', { thoiGianCho: 2000 });
  } catch {
    return { ai: 'MAT_KET_NOI', llm: null };
  }
  const llm = duLieu?.llm || 'CHUA_CAU_HINH';
  try {
    await goiAiService('/noiBo/kiemTra', { thoiGianCho: 2000 });
  } catch (loi) {
    return { ai: [401, 403].includes(loi.maHttpGoc) ? 'SAI_KHOA_NOI_BO' : 'MAT_KET_NOI', llm };
  }
  return { ai: 'HOAT_DONG', llm };
}

let promiseDangKiemTra = null;

async function kiemTraSucKhoeAi() {
  if (boNhoDemSucKhoe && boNhoDemSucKhoe.hetHan > Date.now()) return boNhoDemSucKhoe.ketQua;
  if (!promiseDangKiemTra) {
    promiseDangKiemTra = kiemTraSucKhoeAiTrucTiep()
      .then((ketQua) => {
        boNhoDemSucKhoe = { ketQua, hetHan: Date.now() + THOI_GIAN_GIU_SUC_KHOE_MS };
        return ketQua;
      })
      .finally(() => {
        promiseDangKiemTra = null;
      });
  }
  return promiseDangKiemTra;
}

// Cho test: bỏ kết quả đã giữ
function xoaBoNhoDemSucKhoe() {
  boNhoDemSucKhoe = null;
  promiseDangKiemTra = null;
}

module.exports = { goiAiService, kiemTraSucKhoeAi, xoaBoNhoDemSucKhoe, THONG_BAO_KHONG_KHA_DUNG };

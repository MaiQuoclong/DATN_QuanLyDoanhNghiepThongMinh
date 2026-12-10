const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const aiClientService = require('../src/services/aiClientService');
const LoiUngDung = require('../src/utils/LoiUngDung');

const MAT_KHAU = 'MatKhau@123';
const THU_MUC_MAU_GOC = path.join(__dirname, '..', 'uploads', 'quyChe', 'mau');
const token = {};

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

beforeAll(async () => {
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien']) {
    const res = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: ten, matKhau: MAT_KHAU });
    expect(res.status).toBe(200);
    token[ten] = res.body.data.token;
  }
});

afterAll(async () => {
  await pool.end();
});

describe('S2 — Quản lý xem định biên vị trí thuộc phòng ban mình phụ trách', () => {
  it('quanLy xem được dinhBien/soDangGiu/conTrong ở phòng ban trong phạm vi (PKT id=3, PKT-PT id=4)', async () => {
    for (const id of [3, 4]) {
      const res = await goi('get', `/phongBan/${id}`, token.quanly);
      expect(res.status).toBe(200);
      expect(res.body.data.viTri.length).toBeGreaterThan(0);
      for (const vt of res.body.data.viTri) {
        expect(vt.dinhBien).toBeDefined();
        expect(vt.soDangGiu).toBeDefined();
        expect(vt.conTrong).toBeDefined();
      }
    }
  });

  it('quanLy KHÔNG xem được dinhBien/soDangGiu ở phòng ban ngoài phạm vi (PNS id=2, PKD id=5)', async () => {
    for (const id of [2, 5]) {
      const res = await goi('get', `/phongBan/${id}`, token.quanly);
      expect(res.status).toBe(200);
      expect(res.body.data.viTri.length).toBeGreaterThan(0);
      for (const vt of res.body.data.viTri) {
        expect(vt.dinhBien).toBeUndefined();
        expect(vt.soDangGiu).toBeUndefined();
        expect(vt.conTrong).toBeUndefined();
        expect(vt.ghiChu).toBeUndefined();
      }
    }
  });

  it('nhanVien và Admin vẫn bị ẩn dinhBien/soDangGiu trên chi tiết phòng ban', async () => {
    for (const role of ['nhanvien', 'admin']) {
      const res = await goi('get', '/phongBan/3', token[role]);
      expect(res.status).toBe(200);
      for (const vt of res.body.data.viTri) {
        expect(vt.dinhBien).toBeUndefined();
        expect(vt.soDangGiu).toBeUndefined();
      }
    }
  });

  it('HR và Giám đốc xem được dinhBien trên mọi phòng ban', async () => {
    for (const role of ['hr', 'giamdoc']) {
      const res = await goi('get', '/phongBan/2', token[role]);
      expect(res.status).toBe(200);
      expect(res.body.data.viTri[0].dinhBien).toBeDefined();
    }
  });
});

describe('S3 — Ngừng hoạt động phòng ban tự động ngừng toàn bộ vị trí đang áp dụng', () => {
  let phongBanId;
  let viTriId;

  afterAll(async () => {
    if (viTriId) await pool.execute('DELETE FROM chucdanhphongban WHERE id = ?', [viTriId]);
    if (phongBanId) await pool.execute('DELETE FROM phongban WHERE id = ?', [phongBanId]);
  });

  it('ngừng phòng ban trống -> tất cả vị trí DANG_AP_DUNG trong phòng chuyển sang NGUNG_AP_DUNG', async () => {
    const ma = `QA-S3-${Date.now() % 100000}`;
    const taoPb = await goi('post', '/phongBan', token.hr).send({ maPhongBan: ma, tenPhongBan: 'Phòng QA S3' });
    expect(taoPb.status).toBe(201);
    phongBanId = taoPb.body.data.id;

    const taoVt = await goi('post', '/chucDanhPhongBan', token.hr).send({ phongBanId, chucDanhId: 5, dinhBien: 2 });
    expect(taoVt.status).toBe(201);
    viTriId = taoVt.body.data.id;

    const doiTt = await goi('post', `/phongBan/${phongBanId}/doiTrangThai`, token.hr).send({ trangThai: 'NGUNG_HOAT_DONG' });
    expect(doiTt.status).toBe(200);
    expect(doiTt.body.data.trangThai).toBe('NGUNG_HOAT_DONG');

    const [dong] = await pool.execute('SELECT trangThai FROM chucdanhphongban WHERE id = ?', [viTriId]);
    expect(dong[0].trangThai).toBe('NGUNG_AP_DUNG');
  });
});

describe('S4 — Nâng trần số ngày tối đa loại nghỉ phép lên 180 ngày (thai sản)', () => {
  let loaiId;

  afterAll(async () => {
    if (loaiId) await pool.execute('DELETE FROM loainghiphep WHERE id = ?', [loaiId]);
  });

  it('HR tạo được loại nghỉ phép có soNgayToiDa = 180', async () => {
    const ma = `THAI_SAN_${Date.now() % 10000}`;
    const res = await goi('post', '/loaiNghiPhep', token.hr).send({
      maLoai: ma,
      tenLoai: 'Nghỉ thai sản (QA)',
      coHuongLuong: false,
      soNgayToiDa: 180,
      coTruPhepNam: false,
    });
    expect(res.status).toBe(201);
    loaiId = res.body.data.id;
    expect(Number(res.body.data.soNgayToiDa)).toBe(180);
  });

  it('chặn soNgayToiDa vượt quá 180 ngày (180.5 -> 400)', async () => {
    const res = await goi('post', '/loaiNghiPhep', token.hr).send({
      maLoai: `VUOT_TRAN_${Date.now() % 10000}`,
      tenLoai: 'Vượt trần',
      coHuongLuong: false,
      soNgayToiDa: 180.5,
      coTruPhepNam: false,
    });
    expect(res.status).toBe(400);
  });
});

describe('S5 — Cập nhật phiên bản tệp tài liệu quy chế (PUT /taiLieuQuyChe/:id)', () => {
  let thuMucTam;
  let goiAi;
  let anhChupTaiLieu;
  let mocNhatKy;
  const MD_V1 = Buffer.from('# Quy chế bản 1\n\nĐiều 1. Nội dung cũ.', 'utf8');
  const MD_V2 = Buffer.from('# Quy chế bản 2\n\nĐiều 1. Nội dung mới cập nhật.', 'utf8');

  beforeAll(async () => {
    anhChupTaiLieu = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM tailieuquyche'))[0][0].m;
  });

  beforeEach(async () => {
    mocNhatKy = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong'))[0][0].m;
    thuMucTam = fs.mkdtempSync(path.join(os.tmpdir(), 'qaS5TaiLieu-'));
    fs.cpSync(THU_MUC_MAU_GOC, path.join(thuMucTam, 'mau'), { recursive: true });
    process.env.THU_MUC_TAI_LIEU = thuMucTam;
    goiAi = jest.spyOn(aiClientService, 'goiAiService').mockResolvedValue({ soDoan: 5 });
  });

  afterEach(async () => {
    await pool.execute('DELETE FROM tailieuquyche WHERE id > ?', [anhChupTaiLieu]);
    await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
    delete process.env.THU_MUC_TAI_LIEU;
    goiAi.mockRestore();
    fs.rmSync(thuMucTam, { recursive: true, force: true });
  });

  it('HR cập nhật tệp + tiêu đề mới, giữ nguyên maTaiLieu, xóa tệp cũ, lập lại chỉ mục & ghi nhật ký', async () => {
    const ma = `QA-S5-${Date.now() % 100000}`;
    const tao = await goi('post', '/taiLieuQuyChe', token.hr).field('maTaiLieu', ma).field('tieuDe', 'Bản 1').attach('tep', MD_V1, 'v1.md');
    expect(tao.status).toBe(201);
    const id = tao.body.data.id;
    const [[banGhiCu]] = await pool.execute('SELECT duongDanTep FROM tailieuquyche WHERE id = ?', [id]);
    const tepCuPath = path.join(thuMucTam, banGhiCu.duongDanTep);
    expect(fs.existsSync(tepCuPath)).toBe(true);

    const capNhat = await goi('put', `/taiLieuQuyChe/${id}`, token.hr).field('tieuDe', 'Bản 2 cập nhật').attach('tep', MD_V2, 'v2.md');
    expect(capNhat.status).toBe(200);
    expect(capNhat.body.data.id).toBe(id);
    expect(capNhat.body.data.maTaiLieu).toBe(ma);
    expect(capNhat.body.data.tieuDe).toBe('Bản 2 cập nhật');
    expect(capNhat.body.data.soDoanChiMuc).toBe(5);
    expect(capNhat.body.data.canhBao).toBeNull();

    const [[banGhiMoi]] = await pool.execute('SELECT duongDanTep FROM tailieuquyche WHERE id = ?', [id]);
    expect(banGhiMoi.duongDanTep).not.toBe(banGhiCu.duongDanTep);
    expect(fs.existsSync(tepCuPath)).toBe(false);
    expect(fs.existsSync(path.join(thuMucTam, banGhiMoi.duongDanTep))).toBe(true);

    const [nhatKy] = await pool.execute('SELECT hanhDong, chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = ?', [
      mocNhatKy,
      'CAP_NHAT_TAI_LIEU',
    ]);
    expect(nhatKy.length).toBe(1);
    expect(nhatKy[0].chiTiet).toContain(ma);
  });

  it('khi ai-service lỗi lúc lập lại chỉ mục: trả 200 kèm canhBao và gọi best-effort DELETE vector cũ', async () => {
    const ma = `QA-S5-ERR-${Date.now() % 100000}`;
    const tao = await goi('post', '/taiLieuQuyChe', token.hr).field('maTaiLieu', ma).field('tieuDe', 'Bản 1').attach('tep', MD_V1, 'v1.md');
    const id = tao.body.data.id;

    goiAi.mockReset();
    goiAi.mockRejectedValueOnce(new LoiUngDung(503, aiClientService.THONG_BAO_KHONG_KHA_DUNG)).mockResolvedValueOnce({ daXoa: 1 });

    const capNhat = await goi('put', `/taiLieuQuyChe/${id}`, token.hr).attach('tep', MD_V2, 'v2.md');
    expect(capNhat.status).toBe(200);
    expect(capNhat.body.data.tieuDe).toBe('Bản 1');
    expect(capNhat.body.data.soDoanChiMuc).toBeNull();
    expect(capNhat.body.data.canhBao).toMatch(/chưa lập lại được chỉ mục/);
    expect(goiAi).toHaveBeenCalledWith(`/noiBo/rag/taiLieu/${id}`, { method: 'DELETE' });
  });

  it('chặn non-HR (403), thiếu tệp (400), tài liệu không tồn tại (404)', async () => {
    for (const role of ['quanly', 'giamdoc', 'nhanvien']) {
      const r = await goi('put', '/taiLieuQuyChe/1', token[role]).attach('tep', MD_V2, 'v2.md');
      expect(r.status).toBe(403);
    }

    const thieuTep = await goi('put', '/taiLieuQuyChe/1', token.hr).field('tieuDe', 'Chỉ đổi tiêu đề');
    expect(thieuTep.status).toBe(400);

    const khongTonTai = await goi('put', '/taiLieuQuyChe/999999', token.hr).attach('tep', MD_V2, 'v2.md');
    expect(khongTonTai.status).toBe(404);
  });
});

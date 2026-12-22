// Kịch bản kiểm thử module AI — Tài liệu quy chế, Trợ lý AI, Báo cáo AI (docs/kich-ban-kiem-thu/AI.md):
// B (phạm vi dữ liệu/IDOR), C (trạng thái & ca biên, ai-service tắt, Human-in-the-loop), D (hành trình người dùng).
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/app');
const { pool } = require('../../src/config/ketNoiCsdl');
const aiClientService = require('../../src/services/aiClientService');
const LoiUngDung = require('../../src/utils/LoiUngDung');
const { gioiHanHoiDap, gioiHanXacNhan } = require('../../src/routes/troLyAiRoutes');
const { gioiHanBaoCao } = require('../../src/routes/baoCaoAiRoutes');

const MAT_KHAU = 'MatKhau@123';
const token = {};
const ndId = {};
let anhChup;
let mocNhatKy = 0;
let demTam = 0;
let thuMucTam;
let thuMucGocEnv;

const dangNhap = (tenDangNhap, matKhau = MAT_KHAU) =>
  request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

async function taoTaiKhoanTam(vaiTro) {
  demTam += 1;
  const ten = `qaai${Date.now() % 100000}${demTam}`;
  const hash = await bcrypt.hash(MAT_KHAU, 10);
  const [kq] = await pool.execute('INSERT INTO nguoidung (tenDangNhap, email, matKhauMaHoa) VALUES (?, ?, ?)', [
    ten,
    `${ten}@qa.local`,
    hash,
  ]);
  await pool.query('INSERT INTO nguoidungvaitro (nguoiDungId, vaiTroId) SELECT ?, id FROM vaitro WHERE maVaiTro IN (?)', [
    kq.insertId,
    vaiTro,
  ]);
  const r = await dangNhap(ten);
  expect(r.status).toBe(200);
  return { id: kq.insertId, token: r.body.data.token };
}

async function layNhatKy(hanhDong) {
  const [d] = await pool.execute('SELECT nguoiDungId, chiTiet FROM nhatkyhethong WHERE id > ? AND hanhDong = ? ORDER BY id', [
    mocNhatKy,
    hanhDong,
  ]);
  return d;
}

const BANG_XOA = ['phientrochuyenai', 'tailieuquyche', 'dondexuatnghiphep', 'yeucaudieuchinhchamcong', 'nguoidung', 'nhatkyhethong'];

beforeAll(async () => {
  thuMucGocEnv = process.env.THU_MUC_TAI_LIEU;
  thuMucTam = await fs.mkdtemp(path.join(os.tmpdir(), 'smart-hrm-ai-kb-'));
  // Chép tệp mẫu vào thư mục tạm để tải tệp seed vẫn hoạt động
  const thuMucMauGoc = path.join(__dirname, '..', '..', 'uploads', 'quyChe', 'mau');
  await fs.cp(thuMucMauGoc, path.join(thuMucTam, 'mau'), { recursive: true });
  process.env.THU_MUC_TAI_LIEU = thuMucTam;

  anhChup = {};
  for (const bang of BANG_XOA) {
    anhChup[bang] = (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`))[0][0].m;
  }
  for (const ten of ['admin', 'giamdoc', 'quanly', 'hr', 'nhanvien', 'nhanvien2']) {
    const r = await dangNhap(ten);
    expect(r.status).toBe(200);
    token[ten] = r.body.data.token;
    ndId[ten] = r.body.data.nguoiDung.nguoiDungId ?? r.body.data.nguoiDung.id;
  }
});

beforeEach(async () => {
  mocNhatKy = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM nhatkyhethong'))[0][0].m;
  for (const id of Object.values(ndId)) {
    gioiHanHoiDap.resetKey(`nguoiDung:${id}`);
    gioiHanXacNhan.resetKey(`nguoiDung:${id}`);
    gioiHanBaoCao.resetKey(`nguoiDung:${id}`);
  }
});

afterEach(async () => {
  jest.restoreAllMocks();
  for (const bang of BANG_XOA) {
    if (bang === 'nguoidung') {
      await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [anhChup.nguoidung]);
    }
    await pool.execute(`DELETE FROM ${bang} WHERE id > ?`, [anhChup[bang]]);
  }
  for (const bang of BANG_XOA) {
    await pool.query(`ALTER TABLE ${bang} AUTO_INCREMENT = 1`);
  }
});

afterAll(async () => {
  if (thuMucGocEnv === undefined) delete process.env.THU_MUC_TAI_LIEU;
  else process.env.THU_MUC_TAI_LIEU = thuMucGocEnv;
  await fs.rm(thuMucTam, { recursive: true, force: true });
  await pool.end();
});

// =========================================================================
// B. PHẠM VI DỮ LIỆU / IDOR
// =========================================================================
describe('AI — B. Phạm vi dữ liệu / IDOR', () => {
  test('[AI-B-01] truy cập / sửa / xóa / hỏi đáp trên phiên chat của người khác đều trả 404', async () => {
    const tao = await goi('post', '/troLyAi/phien', token.nhanvien).send({ tieuDePhien: 'Phiên riêng NV5' });
    expect(tao.status).toBe(201);
    const id = tao.body.data.id;

    expect((await goi('get', `/troLyAi/phien/${id}/tinNhan`, token.nhanvien2)).status).toBe(404);
    expect((await goi('patch', `/troLyAi/phien/${id}`, token.nhanvien2).send({ tieuDePhien: 'Sửa trộm' })).status).toBe(404);
    expect((await goi('delete', `/troLyAi/phien/${id}`, token.admin)).status).toBe(404);
    expect((await goi('post', '/troLyAi/hoiDap', token.nhanvien2).send({ phienId: id, cauHoi: 'Hỏi ké phiên' })).status).toBe(404);
  });

  test('[AI-B-02] xác nhận hoặc hủy bản nháp đơn của người khác trả 404', async () => {
    const banNhapId = crypto.randomUUID();
    const phien = (await goi('post', '/troLyAi/phien', token.nhanvien).send({ tieuDePhien: 'Phiên bản nháp' })).body.data;

    jest.spyOn(aiClientService, 'goiAiService').mockImplementation(async (duongDan) => {
      if (duongDan.includes(`nguoiDungId=${ndId.nhanvien2}`)) {
        throw new LoiUngDung(404, 'Không tìm thấy bản nháp đơn');
      }
      return {
        id: banNhapId,
        phienId: phien.id,
        dauPhien: `${ndId.nhanvien}|${String(phien.thoiGianTao).slice(0, 19)}`,
        loai: 'NGHI_PHEP',
        trangThai: 'CHO_XAC_NHAN',
        thamSo: {},
      };
    });

    expect((await goi('post', `/troLyAi/banNhap/${banNhapId}/xacNhan`, token.nhanvien2)).status).toBe(404);
    expect((await goi('post', `/troLyAi/banNhap/${banNhapId}/huy`, token.nhanvien2)).status).toBe(404);
  });

  test('[AI-B-03] tài khoản chưa có hồ sơ nhân viên bị chặn 403 ở tải tài liệu/xác nhận đơn, và TU_CHOI ở báo cáo AI CA_NHAN', async () => {
    const hrKhongHs = await taoTaiKhoanTam(['HR']);
    const nvKhongHs = await taoTaiKhoanTam(['nhanVien']);

    const rTaiLen = await goi('post', '/taiLieuQuyChe', hrKhongHs.token)
      .field('maTaiLieu', 'QC-NOHS')
      .field('tieuDe', 'Quy chế thử')
      .attach('tep', Buffer.from('# Nội dung quy chế'), 'quyche.md');
    expect(rTaiLen.status).toBe(403);

    expect((await goi('post', `/troLyAi/banNhap/${crypto.randomUUID()}/xacNhan`, nvKhongHs.token)).status).toBe(403);

    const rBc = await goi('post', '/baoCaoAi/truyVan', nvKhongHs.token).send({ cauHoi: 'Thống kê ngày công của tôi' });
    expect(rBc.status).toBe(200);
    expect(rBc.body.data.loaiPhanHoi).toBe('TU_CHOI');
    expect(await layNhatKy('AI_TEXT_TO_SQL')).toHaveLength(1);
  });

  test('[AI-B-04] GET /baoCaoAi/phamVi trả đúng cheDoPhamVi cho cả 5 vai trò và không lộ phongBanIds', async () => {
    const kyVong = {
      giamdoc: 'TOAN_CONG_TY',
      hr: 'TOAN_CONG_TY',
      quanly: 'PHONG_BAN',
      admin: 'HE_THONG',
      nhanvien: 'CA_NHAN',
    };
    for (const [vai, phamVi] of Object.entries(kyVong)) {
      const r = await goi('get', '/baoCaoAi/phamVi', token[vai]);
      expect(r.status).toBe(200);
      expect(r.body.data).toEqual({ cheDoPhamVi: phamVi });
      expect(r.body.data.phongBanIds).toBeUndefined();
    }
  });

  test('[AI-B-05] nhật ký AI_TEXT_TO_SQL bị ẩn chiTiet với Admin thuần, giamDoc thấy đầy đủ; response không lộ sql', async () => {
    jest.spyOn(aiClientService, 'goiAiService').mockResolvedValue({
      loaiPhanHoi: 'KET_QUA',
      sql: 'SELECT COUNT(*) AS tong FROM nhanvien LIMIT 200',
      cot: [{ ten: 'tong', kieu: 'SO' }],
      dong: [{ tong: 12 }],
      biCatBot: false,
      bieuDo: { loai: 'BANG', x: null, y: [] },
      giaiThich: 'Tổng nhân viên',
    });

    const r = await goi('post', '/baoCaoAi/truyVan', token.giamdoc).send({ cauHoi: 'Tổng số nhân viên hiện tại?' });
    expect(r.status).toBe(200);
    expect(r.body.data.sql).toBeUndefined();

    const nkAdmin = await goi('get', '/nhatKyHeThong?hanhDong=AI_TEXT_TO_SQL', token.admin);
    expect(nkAdmin.status).toBe(200);
    expect(nkAdmin.body.data.items[0].chiTiet).toMatch(/Ẩn chi tiết nhạy cảm/i);

    const nkGd = await goi('get', '/nhatKyHeThong?hanhDong=AI_TEXT_TO_SQL', token.giamdoc);
    expect(nkGd.status).toBe(200);
    expect(nkGd.body.data.items[0].chiTiet).toContain('SELECT COUNT');
  });
});

// =========================================================================
// C. TRẠNG THÁI & CA BIÊN
// =========================================================================
describe('AI — C. Trạng thái & ca biên', () => {
  test('[AI-C-01] tài liệu quy chế: mọi vai trò xem/tải tệp, tải id lạ 404, HR trùng mã 409, sai mã/đuôi tệp 400', async () => {
    jest.spyOn(aiClientService, 'goiAiService').mockRejectedValue(new LoiUngDung(503, 'AI tạm dừng'));

    const ds = await goi('get', '/taiLieuQuyChe', token.nhanvien);
    expect(ds.status).toBe(200);
    expect(ds.body.data.items.length).toBeGreaterThan(0);

    const tep = await goi('get', `/taiLieuQuyChe/${ds.body.data.items[0].id}/tep`, token.nhanvien);
    expect(tep.status).toBe(200);
    expect((await goi('get', '/taiLieuQuyChe/999999/tep', token.nhanvien)).status).toBe(404);

    // Sai định dạng mã tài liệu -> 400
    const saiMa = await goi('post', '/taiLieuQuyChe', token.hr)
      .field('maTaiLieu', 'ma thuong')
      .field('tieuDe', 'Sai mã')
      .attach('tep', Buffer.from('abc'), 'a.md');
    expect(saiMa.status).toBe(400);

    // Sai đuôi tệp (.exe) -> 400
    const saiDuoi = await goi('post', '/taiLieuQuyChe', token.hr)
      .field('maTaiLieu', 'QC-EXE')
      .field('tieuDe', 'Sai đuôi')
      .attach('tep', Buffer.from('abc'), 'virus.exe');
    expect(saiDuoi.status).toBe(400);

    // Trùng mã tài liệu seed (QC-LUONG) -> 409
    const trung = await goi('post', '/taiLieuQuyChe', token.hr)
      .field('maTaiLieu', 'QC-LUONG')
      .field('tieuDe', 'Trùng mã')
      .attach('tep', Buffer.from('# Trùng'), 'trung.md');
    expect(trung.status).toBe(409);
  });

  test('[AI-C-02] HR tải lên, cập nhật phiên bản, xóa tài liệu khi ai-service tắt: trả canhBao thân thiện, không sót tệp rác', async () => {
    jest.spyOn(aiClientService, 'goiAiService').mockRejectedValue(new LoiUngDung(503, 'Trợ lý AI tạm không khả dụng'));

    const rUp = await goi('post', '/taiLieuQuyChe', token.hr)
      .field('maTaiLieu', 'QC-TEST-C02')
      .field('tieuDe', 'Quy chế C02')
      .attach('tep', Buffer.from('# Điều 1. Nội dung bản 1'), 'c02.md');
    expect(rUp.status).toBe(201);
    expect(rUp.body.data.canhBao).toMatch(/chưa lập được chỉ mục/i);
    const id = rUp.body.data.id;

    const rPut = await goi('put', `/taiLieuQuyChe/${id}`, token.hr)
      .field('tieuDe', 'Quy chế C02 v2')
      .attach('tep', Buffer.from('# Điều 1. Nội dung bản 2'), 'c02-v2.md');
    expect(rPut.status).toBe(200);
    expect(rPut.body.data.tieuDe).toBe('Quy chế C02 v2');
    expect(rPut.body.data.canhBao).toMatch(/chưa lập lại được chỉ mục/i);

    const rDel = await goi('delete', `/taiLieuQuyChe/${id}`, token.hr);
    expect(rDel.status).toBe(200);
    expect(rDel.body.data.canhBao).toMatch(/chưa xóa được chỉ mục/i);
    expect((await layNhatKy('TAI_LEN_TAI_LIEU')).length).toBe(1);
    expect((await layNhatKy('CAP_NHAT_TAI_LIEU')).length).toBe(1);
    expect((await layNhatKy('XOA_TAI_LIEU')).length).toBe(1);

    // Kiểm tra không còn tệp .tmp hay tệp uuid sót lại trong thư mục gốc tạm
    const tepConLai = (await fs.readdir(thuMucTam)).filter((f) => f !== 'mau');
    expect(tepConLai).toEqual([]);
  });

  test('[AI-C-03] quản lý phiên chat: tạo mặc định, đổi tên (rỗng 400), xóa khi ai-service tắt vẫn xóa sạch MySQL', async () => {
    jest.spyOn(aiClientService, 'goiAiService').mockRejectedValue(new LoiUngDung(503, 'AI tắt'));

    const rTao = await goi('post', '/troLyAi/phien', token.nhanvien).send({});
    expect(rTao.status).toBe(201);
    const id = rTao.body.data.id;

    expect((await goi('patch', `/troLyAi/phien/${id}`, token.nhanvien).send({ tieuDePhien: '   ' })).status).toBe(400);
    const rDoi = await goi('patch', `/troLyAi/phien/${id}`, token.nhanvien).send({ tieuDePhien: 'Hỏi phép năm' });
    expect(rDoi.status).toBe(200);
    expect(rDoi.body.data.tieuDePhien).toBe('Hỏi phép năm');

    const rXoa = await goi('delete', `/troLyAi/phien/${id}`, token.nhanvien);
    expect(rXoa.status).toBe(200);
    const [con] = await pool.execute('SELECT id FROM phientrochuyenai WHERE id = ?', [id]);
    expect(con).toHaveLength(0);
  });

  test('[AI-C-04] hỏi đáp: câu hỏi rỗng 400, ai-service tắt tự dọn phiên mới & trả 503, lọc trích dẫn theo tài liệu còn trong DB', async () => {
    expect((await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: '   ' })).status).toBe(400);

    // ai-service tắt khi tạo phiên mới -> 503 và không để rác phiên trong MySQL
    const spy = jest.spyOn(aiClientService, 'goiAiService').mockRejectedValue(new LoiUngDung(503, 'Trợ lý AI tạm không khả dụng'));
    const truoc = (await pool.query('SELECT COUNT(*) AS n FROM phientrochuyenai'))[0][0].n;
    const r503 = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'Nghỉ kết hôn mấy ngày?' });
    expect(r503.status).toBe(503);
    expect((await pool.query('SELECT COUNT(*) AS n FROM phientrochuyenai'))[0][0].n).toBe(truoc);

    // ai-service trả lời kèm 1 trích dẫn thật + 1 trích dẫn mồ côi -> lọc bỏ mồ côi
    const [[tlThat]] = await pool.query('SELECT id, maTaiLieu FROM tailieuquyche ORDER BY id LIMIT 1');
    spy.mockResolvedValue({
      traLoi: 'Theo Điều 115, nghỉ kết hôn được 3 ngày.',
      nguonTrichDan: [
        { taiLieuId: tlThat.id, maTaiLieu: tlThat.maTaiLieu, tieuDe: 'Thật' },
        { taiLieuId: 999999, maTaiLieu: 'QC-DA-XOA', tieuDe: 'Mồ côi' },
      ],
      cheDo: 'RAG',
      loaiPhanHoi: 'TRA_LOI',
      banNhap: null,
    });
    const rOk = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'Nghỉ kết hôn mấy ngày?' });
    expect(rOk.status).toBe(200);
    expect(rOk.body.data.nguonTrichDan).toHaveLength(1);
    expect(rOk.body.data.nguonTrichDan[0].maTaiLieu).toBe(tlThat.maTaiLieu);
  });

  test('[AI-C-05] xác nhận bản nháp đơn: UUID sai 404, đã tạo/hủy 409, lỗi nghiệp vụ 4xx hoàn CHO_XAC_NHAN, hợp lệ tạo đơn CHO_DUYET + AI_TAO_DON', async () => {
    expect((await goi('post', '/troLyAi/banNhap/khong-phai-uuid/xacNhan', token.nhanvien)).status).toBe(404);

    const phien = (await goi('post', '/troLyAi/phien', token.nhanvien).send({ tieuDePhien: 'Soạn đơn AI' })).body.data;
    const dauPhien = `${ndId.nhanvien}|${String(phien.thoiGianTao).slice(0, 19)}`;
    const banNhapId = crypto.randomUUID();
    let trangThaiBn = 'CHO_XAC_NHAN';
    const chuyenLog = [];

    jest.spyOn(aiClientService, 'goiAiService').mockImplementation(async (duongDan, tuyChon = {}) => {
      if (duongDan.startsWith(`/noiBo/banNhap/${banNhapId}/chuyenTrangThai`)) {
        const { tu, sang } = tuyChon.body;
        chuyenLog.push(`${tu}->${sang}`);
        if (trangThaiBn !== tu) return { daChuyen: false };
        trangThaiBn = sang;
        return { daChuyen: true };
      }
      return {
        id: banNhapId,
        phienId: phien.id,
        dauPhien,
        loai: 'NGHI_PHEP',
        trangThai: trangThaiBn,
        thamSo: {
          maLoaiNghiPhep: 'PHEP_NAM',
          ngayBatDau: '2026-12-28',
          ngayKetThuc: '2026-12-28',
          nuaNgay: false,
          lyDo: 'Việc gia đình qua AI',
        },
      };
    });

    // Lỗi nghiệp vụ 4xx (loại nghỉ không tồn tại) -> hoàn CHO_XAC_NHAN thay vì LOI
    const r400 = await goi('post', `/troLyAi/banNhap/${banNhapId}/xacNhan`, token.nhanvien).send({
      thamSoChinhSua: { maLoaiNghiPhep: 'LOAI_AO', nhanVienId: 1, trangThai: 'DA_DUYET' },
    });
    expect(r400.status).toBe(400);
    expect(trangThaiBn).toBe('CHO_XAC_NHAN');

    // Xác nhận hợp lệ -> 201 tạo đơn thật ở CHO_DUYET, ghi AI_TAO_DON (bỏ qua nhanVienId/trangThai giả)
    const rOk = await goi('post', `/troLyAi/banNhap/${banNhapId}/xacNhan`, token.nhanvien).send({
      thamSoChinhSua: { ngayBatDau: '2026-12-29', ngayKetThuc: '2026-12-29', nhanVienId: 1, trangThai: 'DA_DUYET' },
    });
    expect(rOk.status).toBe(201);
    expect(trangThaiBn).toBe('DA_TAO');
    const [[don]] = await pool.execute('SELECT nhanVienId, trangThai, phuongThucTao FROM dondexuatnghiphep WHERE id = ?', [
      rOk.body.data.id,
    ]);
    expect(don).toEqual({ nhanVienId: 5, trangThai: 'CHO_DUYET', phuongThucTao: 'AI_CHAT' });
    expect(await layNhatKy('AI_TAO_DON')).toHaveLength(1);

    // Xác nhận lại lần 2 -> 409
    expect((await goi('post', `/troLyAi/banNhap/${banNhapId}/xacNhan`, token.nhanvien)).status).toBe(409);
  });

  test('[AI-C-06] hủy bản nháp: hợp lệ 200 HUY, hủy lần 2 trả 409', async () => {
    const phien = (await goi('post', '/troLyAi/phien', token.nhanvien).send({ tieuDePhien: 'Hủy nháp' })).body.data;
    const dauPhien = `${ndId.nhanvien}|${String(phien.thoiGianTao).slice(0, 19)}`;
    const banNhapId = crypto.randomUUID();
    let trangThaiBn = 'CHO_XAC_NHAN';

    jest.spyOn(aiClientService, 'goiAiService').mockImplementation(async (duongDan, tuyChon = {}) => {
      if (duongDan.includes('/chuyenTrangThai')) {
        if (trangThaiBn !== tuyChon.body.tu) return { daChuyen: false };
        trangThaiBn = tuyChon.body.sang;
        return { daChuyen: true };
      }
      return { id: banNhapId, phienId: phien.id, dauPhien, loai: 'NGHI_PHEP', trangThai: trangThaiBn, thamSo: {} };
    });

    const r1 = await goi('post', `/troLyAi/banNhap/${banNhapId}/huy`, token.nhanvien);
    expect(r1.status).toBe(200);
    expect(r1.body.data.trangThai).toBe('HUY');
    expect((await goi('post', `/troLyAi/banNhap/${banNhapId}/huy`, token.nhanvien)).status).toBe(409);
  });

  test('[AI-C-07] báo cáo AI: câu hỏi < 5 ký tự 400, ai-service tắt trả 503 + ghi AI_TEXT_TO_SQL, cắt kết quả > 200 dòng', async () => {
    expect((await goi('post', '/baoCaoAi/truyVan', token.giamdoc).send({ cauHoi: 'abc' })).status).toBe(400);

    // ai-service tắt -> 503 vẫn ghi nhật ký
    const spy = jest.spyOn(aiClientService, 'goiAiService').mockRejectedValue(new LoiUngDung(503, 'AI tạm không khả dụng'));
    expect((await goi('post', '/baoCaoAi/truyVan', token.giamdoc).send({ cauHoi: 'Số nhân viên theo phòng ban?' })).status).toBe(503);
    expect(await layNhatKy('AI_TEXT_TO_SQL')).toHaveLength(1);

    // Kết quả > 200 dòng bị cắt còn 200 + biCatBot = true
    spy.mockResolvedValue({
      loaiPhanHoi: 'KET_QUA',
      sql: 'SELECT id FROM nhanvien',
      cot: [{ ten: 'id', kieu: 'SO' }],
      dong: Array.from({ length: 250 }, (_, i) => ({ id: i + 1 })),
      biCatBot: false,
      bieuDo: { loai: 'BANG', x: null, y: [] },
    });
    const rCut = await goi('post', '/baoCaoAi/truyVan', token.giamdoc).send({ cauHoi: 'Liệt kê toàn bộ mã nhân viên' });
    expect(rCut.status).toBe(200);
    expect(rCut.body.data.soDong).toBe(200);
    expect(rCut.body.data.biCatBot).toBe(true);
    expect(rCut.body.data.sql).toBeUndefined();
  });
});

// =========================================================================
// D. HÀNH TRÌNH NGƯỜI DÙNG
// =========================================================================
describe('AI — D. Hành trình người dùng', () => {
  test('[AI-D-01] hành trình HR → nhanVien: HR tải tài liệu → nhân viên xem & tải tệp → HR cập nhật bản mới → HR xóa', async () => {
    jest.spyOn(aiClientService, 'goiAiService').mockResolvedValue({ soDoan: 3, soDieu: 1, theoDieuKhoan: true, taiLieu: [] });

    const rUp = await goi('post', '/taiLieuQuyChe', token.hr)
      .field('maTaiLieu', 'QC-HT-D01')
      .field('tieuDe', 'Quy chế hành trình D01')
      .attach('tep', Buffer.from('# Điều 1. Quy định thử nghiệm'), 'd01.md');
    expect(rUp.status).toBe(201);
    const id = rUp.body.data.id;

    expect((await goi('get', `/taiLieuQuyChe/${id}/tep`, token.nhanvien)).status).toBe(200);
    expect(
      (
        await goi('put', `/taiLieuQuyChe/${id}`, token.hr)
          .field('tieuDe', 'Quy chế D01 cập nhật')
          .attach('tep', Buffer.from('# Điều 1. Bản cập nhật'), 'd01-v2.md')
      ).status,
    ).toBe(200);
    expect((await goi('delete', `/taiLieuQuyChe/${id}`, token.hr)).status).toBe(200);
  });

  test('[AI-D-02] hành trình nhanVien: hỏi đáp có bản nháp → xác nhận tạo đơn thật CHO_DUYET → xóa phiên', async () => {
    const banNhapId = crypto.randomUUID();
    let phienId;
    let dauPhien;
    let trangThaiBn = 'CHO_XAC_NHAN';

    jest.spyOn(aiClientService, 'goiAiService').mockImplementation(async (duongDan, tuyChon = {}) => {
      if (duongDan === '/noiBo/troLy/xuLy') {
        phienId = tuyChon.body.phienId;
        dauPhien = tuyChon.body.dauPhien;
        return {
          traLoi: 'Tôi đã soạn sẵn bản nháp đơn nghỉ phép cho bạn.',
          nguonTrichDan: [],
          cheDo: 'TAO_DON',
          loaiPhanHoi: 'BAN_NHAP_DON',
          banNhap: {
            id: banNhapId,
            loai: 'NGHI_PHEP',
            trangThai: trangThaiBn,
            thamSo: { maLoaiNghiPhep: 'PHEP_NAM', ngayBatDau: '2026-12-30', ngayKetThuc: '2026-12-30', nuaNgay: false, lyDo: 'Việc riêng' },
          },
        };
      }
      if (duongDan.includes('/chuyenTrangThai')) {
        trangThaiBn = tuyChon.body.sang;
        return { daChuyen: true };
      }
      if (duongDan.startsWith(`/noiBo/banNhap/${banNhapId}`)) {
        return {
          id: banNhapId,
          phienId,
          dauPhien,
          loai: 'NGHI_PHEP',
          trangThai: trangThaiBn,
          thamSo: { maLoaiNghiPhep: 'PHEP_NAM', ngayBatDau: '2026-12-30', ngayKetThuc: '2026-12-30', nuaNgay: false, lyDo: 'Việc riêng' },
        };
      }
      return { ok: true };
    });

    const rHoi = await goi('post', '/troLyAi/hoiDap', token.nhanvien).send({ cauHoi: 'Xin nghỉ phép ngày 30/12 vì việc riêng' });
    expect(rHoi.status).toBe(200);
    expect(rHoi.body.data.banNhap.id).toBe(banNhapId);

    const rXn = await goi('post', `/troLyAi/banNhap/${banNhapId}/xacNhan`, token.nhanvien);
    expect(rXn.status).toBe(201);
    expect(await layNhatKy('AI_TAO_DON')).toHaveLength(1);

    expect((await goi('delete', `/troLyAi/phien/${rHoi.body.data.phien.id}`, token.nhanvien)).status).toBe(200);
  });
});

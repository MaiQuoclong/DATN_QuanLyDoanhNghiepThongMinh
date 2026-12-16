const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const { ngayHomNayCong } = require('../src/utils/ngayThang');

const MAT_KHAU = 'MatKhau@123';
const token = {};
let mocNhatKy = 0;

function dangNhap(tenDangNhap, matKhau = MAT_KHAU) {
  return request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap, matKhau });
}

const goi = (phuongThuc, duongDan, tk) => {
  const r = request(app)[phuongThuc](`/api/v1${duongDan}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

describe('Rà soát đợt 2 — Module Nhân sự & Hợp đồng (6 lỗi)', () => {
  const nvIdsCanXoa = [];
  const hdIdsCanXoa = [];
  const bangIdsCanXoa = [];
  const ccIdsCanXoa = [];

  beforeAll(async () => {
    const [[maxNk]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS maxId FROM nhatkyhethong');
    mocNhatKy = Number(maxNk.maxId);
    for (const tk of ['hr', 'giamdoc']) {
      const kq = await dangNhap(tk);
      expect(kq.status).toBe(200);
      token[tk] = kq.body.data.token;
    }
  });

  afterAll(async () => {
    for (const id of bangIdsCanXoa) {
      await pool.execute('DELETE FROM bangtonghopluong WHERE id = ?', [id]);
    }
    for (const id of ccIdsCanXoa) {
      await pool.execute('DELETE FROM banghichamcong WHERE id = ?', [id]);
    }
    for (const id of hdIdsCanXoa) {
      await pool.execute('DELETE FROM lichsuhopdong WHERE hopDongLaoDongId = ?', [id]);
      await pool.execute('DELETE FROM hopdonglaodong WHERE id = ?', [id]);
    }
    for (const id of nvIdsCanXoa) {
      await pool.execute('DELETE FROM nhanvien WHERE id = ?', [id]);
    }
    // Khôi phục trưởng phòng & vị trí nếu có thay đổi tạm thời
    await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [mocNhatKy]);
    await pool.end();
  });

  test('Lỗi 1 & 5: Cho nghỉ việc không chấm dứt HĐ đã HET_HAN; HĐ tương lai tự chấm dứt trước ngayBatDau không chặn tái tuyển', async () => {
    const [[vtTrong]] = await pool.query(
      `SELECT cdpb.id FROM chucdanhphongban cdpb
         JOIN phongban pb ON pb.id = cdpb.phongBanId
        WHERE cdpb.trangThai = 'DANG_AP_DUNG' AND pb.trangThai = 'DANG_HOAT_DONG'
          AND cdpb.dinhBien > (SELECT COUNT(*) FROM nhanvien nv WHERE nv.chucDanhPhongBanId = cdpb.id AND nv.trangThaiLamViec <> 'DA_NGHI_VIEC')
        LIMIT 1`,
    );
    const [rNv] = await pool.execute(
      `INSERT INTO nhanvien (maNhanVien, hoVaTen, gioiTinh, ngaySinh, ngayVaoLam, trangThaiLamViec, chucDanhPhongBanId)
       VALUES ('NV_TEST_NS1', 'Test NS Lỗi 1-5', 'NAM', '1995-01-01', '2023-01-01', 'CHINH_THUC', ?)`,
      [vtTrong.id],
    );
    const nvId = rNv.insertId;
    nvIdsCanXoa.push(nvId);

    // HĐ 1 đã hết hạn từ 2023 (trangThai vẫn 'HIEU_LUC' trong DB)
    const [hdCu] = await pool.execute(
      `INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, ngayKetThuc, luongCoBan, mucPhuCap, trangThai)
       VALUES ('HD2023-9901', ?, 'XAC_DINH_THOI_HAN', '2023-01-01', '2023-12-31', 15000000, 0, 'HIEU_LUC')`,
      [nvId],
    );
    // HĐ 2 tương lai (bắt đầu sau hôm nay 15 ngày)
    const ngayTuongLai = ngayHomNayCong(15);
    const ngayKetThucTuongLai = ngayHomNayCong(120);
    const [hdTuongLai] = await pool.execute(
      `INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, ngayKetThuc, luongCoBan, mucPhuCap, trangThai)
       VALUES ('HD2099-9902', ?, 'XAC_DINH_THOI_HAN', ?, ?, 18000000, 0, 'HIEU_LUC')`,
      [nvId, ngayTuongLai, ngayKetThucTuongLai],
    );
    hdIdsCanXoa.push(hdCu.insertId, hdTuongLai.insertId);

    // Cho nghỉ việc
    const kqNghi = await goi('post', `/nhanVien/${nvId}/doiTrangThai`, token.hr).send({
      trangThaiLamViec: 'DA_NGHI_VIEC',
      lyDo: 'Nghỉ việc cá nhân',
    });
    expect(kqNghi.status).toBe(200);

    // Lỗi 1: HĐ cũ đã hết hạn phải giữ nguyên trangThai = 'HIEU_LUC' (không bị đổi thành DA_CHAM_DUT)
    const [[hdCuSau]] = await pool.execute('SELECT trangThai FROM hopdonglaodong WHERE id = ?', [hdCu.insertId]);
    expect(hdCuSau.trangThai).toBe('HIEU_LUC');

    // HĐ tương lai đã bị tự chấm dứt về ngayTuongLai
    const [[hdTlSau]] = await pool.execute(
      "SELECT trangThai, DATE_FORMAT(ngayKetThuc, '%Y-%m-%d') AS ngayKetThuc FROM hopdonglaodong WHERE id = ?",
      [hdTuongLai.insertId],
    );
    expect(hdTlSau.trangThai).toBe('DA_CHAM_DUT');
    expect(hdTlSau.ngayKetThuc).toBe(ngayTuongLai);

    // Lỗi 5: Tái tuyển -> ký HĐ mới bắt đầu đúng ngayTuongLai không bị chặn trùng 1 ngày
    const kqTaiTuyen = await goi('post', `/nhanVien/${nvId}/doiTrangThai`, token.hr).send({
      trangThaiLamViec: 'CHINH_THUC',
      lyDo: 'Tái tuyển',
    });
    expect(kqTaiTuyen.status).toBe(200);

    const kqHdMoi = await goi('post', '/hopDong', token.hr).send({
      nhanVienId: nvId,
      loaiHopDong: 'XAC_DINH_THOI_HAN',
      ngayBatDau: ngayTuongLai,
      ngayKetThuc: ngayKetThucTuongLai,
      luongCoBan: 19000000,
      mucPhuCap: 0,
    });
    expect(kqHdMoi.status).toBe(201);
    hdIdsCanXoa.push(kqHdMoi.body.data.id);
  });

  test('Lỗi 2: Chấm dứt HĐ giữa tháng trên NV có 2 HĐ trong tháng cảnh báo và chặn gửi duyệt bảng lương nháp tháng đó', async () => {
    const thang = '2020-05';
    await pool.execute("INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (4, 'CHOT_CONG_THANG', ?)", [thang]);

    const [rNv] = await pool.execute(
      `INSERT INTO nhanvien (maNhanVien, hoVaTen, gioiTinh, ngaySinh, ngayVaoLam, trangThaiLamViec, chucDanhPhongBanId)
       VALUES ('NV_TEST_NS2', 'Test NS Lỗi 2', 'NAM', '1995-01-01', '2020-05-01', 'CHINH_THUC', 1)`,
    );
    const nvId = rNv.insertId;
    nvIdsCanXoa.push(nvId);

    const [hd1] = await pool.execute(
      `INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, ngayKetThuc, luongCoBan, mucPhuCap, trangThai)
       VALUES ('HD2020-9911', ?, 'THU_VIEC', '2020-05-01', '2020-05-15', 15000000, 0, 'DA_CHAM_DUT')`,
      [nvId],
    );
    const [hd2] = await pool.execute(
      `INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, ngayKetThuc, luongCoBan, mucPhuCap, trangThai)
       VALUES ('HD2020-9912', ?, 'XAC_DINH_THOI_HAN', '2020-05-16', '2029-12-31', 20000000, 0, 'HIEU_LUC')`,
      [nvId],
    );
    hdIdsCanXoa.push(hd1.insertId, hd2.insertId);

    const kqLap = await goi('post', '/bangLuong', token.hr).send({ thang });
    expect(kqLap.status).toBe(201);
    const bangId = kqLap.body.data.id;
    bangIdsCanXoa.push(bangId);

    // Chấm dứt HĐ 2 về 2020-05-20 (trong tháng 2020-05) -> phải cảnh báo bảng lương BL2020-05
    const kqChamDut = await goi('post', `/hopDong/${hd2.insertId}/chamDut`, token.hr).send({
      ngayChamDut: '2020-05-20',
      lyDo: 'Chấm dứt hợp đồng giữa tháng 5',
    });
    expect(kqChamDut.status).toBe(200);
    expect(kqChamDut.body.data.canhBao).toMatch(/BL2020-05/);

    // Gửi duyệt BL2020-05 khi chưa tính lại -> phải bị chặn 409
    const kqGui = await goi('post', `/bangLuong/${bangId}/guiDuyet`, token.hr);
    expect(kqGui.status).toBe(409);
  });

  test('Lỗi 3: Không thể lách H2 lập HĐ THU_VIEC cho NV chính thức đang TAM_NGHI', async () => {
    const [rNv] = await pool.execute(
      `INSERT INTO nhanvien (maNhanVien, hoVaTen, gioiTinh, ngaySinh, ngayVaoLam, trangThaiLamViec, chucDanhPhongBanId)
       VALUES ('NV_TEST_NS3', 'Test NS Lỗi 3', 'NAM', '1995-01-01', '2023-01-01', 'CHINH_THUC', 1)`,
    );
    const nvId = rNv.insertId;
    nvIdsCanXoa.push(nvId);

    // Chuyển CHINH_THUC -> TAM_NGHI qua API (ghi nhật ký CHINH_THUC -> TAM_NGHI)
    const kqTamNghi = await goi('post', `/nhanVien/${nvId}/doiTrangThai`, token.hr).send({
      trangThaiLamViec: 'TAM_NGHI',
      lyDo: 'Nghỉ không lương ngắn hạn',
    });
    expect(kqTamNghi.status).toBe(200);

    // Cố tình lập HĐ THU_VIEC khi đang TAM_NGHI -> bị chặn 409
    const kqHd = await goi('post', '/hopDong', token.hr).send({
      nhanVienId: nvId,
      loaiHopDong: 'THU_VIEC',
      ngayBatDau: ngayHomNayCong(0),
      ngayKetThuc: ngayHomNayCong(30),
      luongCoBan: 12000000,
      mucPhuCap: 0,
    });
    expect(kqHd.status).toBe(409);
  });

  test('Lỗi 4: Trưởng bộ phận kiêm nhiệm vẫn đổi được chức danh trong CÙNG phòng ban hiện tại', async () => {
    const [[vt1Row]] = await pool.query(
      `SELECT cdpb.id, cdpb.phongBanId, cdpb.chucDanhId
         FROM chucdanhphongban cdpb
         JOIN phongban pb ON pb.id = cdpb.phongBanId
        WHERE cdpb.trangThai = 'DANG_AP_DUNG' AND pb.trangThai = 'DANG_HOAT_DONG'
          AND cdpb.dinhBien > (SELECT COUNT(*) FROM nhanvien nv WHERE nv.chucDanhPhongBanId = cdpb.id AND nv.trangThaiLamViec <> 'DA_NGHI_VIEC')
        LIMIT 1`,
    );
    const phongId = vt1Row.phongBanId;
    const vt1 = vt1Row.id;
    // Tạo thêm 1 chức danh + vị trí cùng phòng để đảm bảo luôn có 2 vị trí trống cùng phòng
    const [rCd] = await pool.execute(
      "INSERT INTO chucdanh (maChucDanh, tenChucDanh, capBac, trangThai) VALUES ('CD_TEST_L4', 'Chức danh test L4', 'Chuyên viên', 'DANG_HOAT_DONG')",
    );
    const [rVt2] = await pool.execute(
      "INSERT INTO chucdanhphongban (phongBanId, chucDanhId, dinhBien, trangThai) VALUES (?, ?, 5, 'DANG_AP_DUNG')",
      [phongId, rCd.insertId],
    );
    const vt2 = rVt2.insertId;

    const [[phongKhac]] = await pool.execute(
      "SELECT id, truongBoPhanId FROM phongban WHERE trangThai = 'DANG_HOAT_DONG' AND id <> ? LIMIT 1",
      [phongId],
    );
    expect(phongKhac).toBeTruthy();

    const [rNv] = await pool.execute(
      `INSERT INTO nhanvien (maNhanVien, hoVaTen, gioiTinh, ngaySinh, ngayVaoLam, trangThaiLamViec, chucDanhPhongBanId)
       VALUES ('NV_TEST_NS4', 'Test NS Lỗi 4', 'NAM', '1995-01-01', '2023-01-01', 'CHINH_THUC', ?)`,
      [vt1],
    );
    const nvId = rNv.insertId;

    // Gán NV làm trưởng kiêm nhiệm phòng khác
    await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [nvId, phongKhac.id]);
    try {
      const kqDc = await goi('post', `/nhanVien/${nvId}/dieuChuyen`, token.hr).send({
        chucDanhPhongBanId: vt2,
        lyDo: 'Nâng chức danh trong cùng phòng ban',
      });
      expect(kqDc.status).toBe(200);
      expect(kqDc.body.data.chucDanhPhongBanId).toBe(vt2);
    } finally {
      await pool.execute('UPDATE phongban SET truongBoPhanId = ? WHERE id = ?', [phongKhac.truongBoPhanId, phongKhac.id]);
      await pool.execute('DELETE FROM nhanvien WHERE id = ?', [nvId]);
      await pool.execute('DELETE FROM chucdanhphongban WHERE id = ?', [vt2]);
      await pool.execute('DELETE FROM chucdanh WHERE id = ?', [rCd.insertId]);
    }
  });

  test('Lỗi 6: capNhatHoSo chặn sửa ngayVaoLam sau ngày chấm công sớm nhất và trả canhBao khi đổi ngayVaoLam', async () => {
    const [rNv] = await pool.execute(
      `INSERT INTO nhanvien (maNhanVien, hoVaTen, gioiTinh, ngaySinh, ngayVaoLam, trangThaiLamViec, chucDanhPhongBanId)
       VALUES ('NV_TEST_NS6', 'Test NS Lỗi 6', 'NAM', '1995-01-01', '2025-03-01', 'CHINH_THUC', 1)`,
    );
    const nvId = rNv.insertId;
    nvIdsCanXoa.push(nvId);

    const [rCc] = await pool.execute(
      `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, trangThai)
       VALUES (?, '2025-03-05', '08:00:00', '17:00:00', 8, 0, 'HOP_LE')`,
      [nvId],
    );
    ccIdsCanXoa.push(rCc.insertId);

    // Đổi ngayVaoLam sang 2025-03-10 (> 2025-03-05) -> phải chặn 409
    const kqChan = await goi('patch', `/nhanVien/${nvId}`, token.hr).send({ ngayVaoLam: '2025-03-10' });
    expect(kqChan.status).toBe(409);
    expect(kqChan.body.message).toMatch(/chấm công sớm nhất/i);

    // Đổi ngayVaoLam lùi về 2025-02-01 (hợp lệ) -> thành công kèm canhBao kiểm tra quỹ phép năm
    const kqOk = await goi('patch', `/nhanVien/${nvId}`, token.hr).send({ ngayVaoLam: '2025-02-01' });
    expect(kqOk.status).toBe(200);
    expect(kqOk.body.data.canhBao).toMatch(/quỹ phép năm/i);
  });
});

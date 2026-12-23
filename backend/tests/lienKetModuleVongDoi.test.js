const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');
const { tinhOtTheoHopDong, tinhLuongOtMienThue } = require('../src/utils/tinhLuong');

const MAT_KHAU = 'MatKhau@123';
const goi = (method, url, tk) => {
  const r = request(app)[method](`/api/v1${url}`);
  return tk ? r.set('Authorization', `Bearer ${tk}`) : r;
};

describe('Liên kết module vòng đời nhân viên & đảo thứ tự', () => {
  const token = {};
  const moc = {};

  beforeAll(async () => {
    for (const tk of ['hr', 'quanly', 'giamdoc', 'nhanvien']) {
      const r = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: tk, matKhau: MAT_KHAU });
      expect(r.status).toBe(200);
      token[tk] = r.body.data.token;
    }
    for (const bang of [
      'bangtonghopluong',
      'quyetdinhkhenthuongkyluat',
      'dondexuatnghiphep',
      'yeucaudieuchinhchamcong',
      'banghichamcong',
      'hopdonglaodong',
      'quyngayphep',
      'nhanvien',
      'nguoidung',
      'nhatkyhethong',
    ]) {
      const [[row]] = await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${bang}`);
      moc[bang] = row.m;
    }
  });

  afterAll(async () => {
    await pool.execute('DELETE FROM bangtonghopluong WHERE id > ?', [moc.bangtonghopluong]);
    await pool.execute('DELETE FROM quyetdinhkhenthuongkyluat WHERE id > ?', [moc.quyetdinhkhenthuongkyluat]);
    await pool.execute('DELETE FROM dondexuatnghiphep WHERE id > ?', [moc.dondexuatnghiphep]);
    await pool.execute('DELETE FROM yeucaudieuchinhchamcong WHERE id > ?', [moc.yeucaudieuchinhchamcong]);
    await pool.execute('DELETE FROM banghichamcong WHERE id > ?', [moc.banghichamcong]);
    await pool.execute('DELETE FROM hopdonglaodong WHERE id > ?', [moc.hopdonglaodong]);
    await pool.execute('DELETE FROM quyngayphep WHERE id > ?', [moc.quyngayphep]);
    await pool.execute('DELETE FROM nhanvien WHERE id > ?', [moc.nhanvien]);
    await pool.execute('DELETE FROM nguoidungvaitro WHERE nguoiDungId > ?', [moc.nguoidung]);
    await pool.execute('DELETE FROM nguoidung WHERE id > ?', [moc.nguoidung]);
    await pool.execute('DELETE FROM nhatkyhethong WHERE id > ?', [moc.nhatkyhethong]);
    await pool.end();
  });

  test('Unit tinhOtTheoHopDong & tinhLuongOtMienThue: tách đúng đơn giá OT theo từng HĐ và xử lý edge cases', () => {
    const dsHd = [
      { ngayBatDau: '2020-06-01', ngayKetThuc: '2020-06-15', luongCoBan: 16000000 },
      { ngayBatDau: '2020-06-16', ngayKetThuc: null, luongCoBan: 20000000 }, // không xác định thời hạn
    ];
    const banGhi = [
      { ngayChamCong: '2020-06-15', trangThai: 'HOP_LE', soGioLamThemOT: 2 }, // gioVao undefined (như layChamCongTrongThang)
      { ngayChamCong: new Date('2020-06-27T00:00:00Z'), gioVao: '08:00:00', trangThai: 'HOP_LE', soGioLamThemOT: 4 },
      { ngayChamCong: '2020-06-10', gioVao: null, trangThai: 'HOP_LE', soGioLamThemOT: 3 }, // bỏ qua vì gioVao === null
      { ngayChamCong: '2020-06-11', gioVao: '08:00:00', trangThai: 'CHO_DUYET_OT', soGioLamThemOT: 2 }, // bỏ qua vì chưa duyệt OT
    ];
    const kq = tinhOtTheoHopDong(banGhi, dsHd, 18000000, 22);
    expect(kq.luongLamThemOT).toBe(1181818);
    expect(kq.luongOtMienThue).toBe(545454);

    // Khớp tiền OT -> giữ nguyên miễn thuế 2 HĐ; sửa tay tiền OT -> trả null để fallback 1/3
    expect(tinhLuongOtMienThue(18000000, 22, banGhi, 1181818, dsHd)).toBe(545454);
    expect(tinhLuongOtMienThue(18000000, 22, banGhi, 1500000, dsHd)).toBeNull();

    // Khe hở giữa 2 HĐ (16/06 không thuộc HĐ nào) -> fallback luongMacDinh (18.000.000)
    const dsHdKheHo = [
      { ngayBatDau: '2020-06-01', ngayKetThuc: '2020-06-15', luongCoBan: 16000000 },
      { ngayBatDau: '2020-06-18', ngayKetThuc: '2020-06-30', luongCoBan: 20000000 },
    ];
    const otKheHo = tinhOtTheoHopDong(
      [{ ngayChamCong: '2020-06-16', gioVao: '08:00:00', trangThai: 'HOP_LE', soGioLamThemOT: 2 }],
      dsHdKheHo,
      18000000,
      22,
    );
    expect(otKheHo.luongLamThemOT).toBe(Math.round((18000000 / 22 / 8) * 2 * 1.5));
  });

  test('Vòng đời NV thử việc -> chính thức giữa tháng 2020-06: lương OT, thuế TNCN, thực lĩnh khớp 100% tính tay + đảo thứ tự bị chặn đúng thông báo', async () => {
    // Dùng tháng 2020-06 (T2 01/06 -> T3 30/06, 22 ngày công chuẩn, bất biến theo đồng hồ CI)
    const tenDn = `vdlk${Date.now() % 100000}`;
    const rNv = await goi('post', '/nhanVien', token.hr).send({
      hoVaTen: 'Lê Minh Đạt',
      gioiTinh: 'NAM',
      ngaySinh: '1998-05-15',
      ngayVaoLam: '2020-06-01',
      chucDanhPhongBanId: 5,
      trangThaiLamViec: 'THU_VIEC',
      tenDangNhap: tenDn,
      email: `${tenDn}@smarthrm.local`,
    });
    expect(rNv.status).toBe(201);
    const nv = rNv.body.data.nhanVien;
    const mkTam = rNv.body.data.taiKhoan.matKhauTam;

    // Cấp quỹ phép năm 2020 cho NV test (vì nhanVienService chỉ tự cấp quỹ cho năm hiện tại)
    await pool.execute('INSERT INTO quyngayphep (nhanVienId, namHieuLuc, tongSoNgayPhep, soNgayDaNghi) VALUES (?, 2020, 7, 0)', [nv.id]);

    // Đăng nhập mật khẩu tạm -> đổi mật khẩu -> đăng nhập lại
    const rDnTam = await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: tenDn, matKhau: mkTam });
    expect(rDnTam.status).toBe(200);
    expect((await goi('post', '/xacThuc/doiMatKhau', rDnTam.body.data.token).send({ matKhauCu: mkTam, matKhauMoi: MAT_KHAU })).status).toBe(
      200,
    );
    const tkNv = (
      await request(app).post('/api/v1/xacThuc/dangNhap').set('X-Tra-Token', '1').send({ tenDangNhap: tenDn, matKhau: MAT_KHAU })
    ).body.data.token;

    // HĐ thử việc 16tr (01..15/06/2020) -> lên chính thức 20tr (16/06/2020..)
    expect(
      (
        await goi('post', '/hopDong', token.hr).send({
          nhanVienId: nv.id,
          loaiHopDong: 'THU_VIEC',
          ngayBatDau: '2020-06-01',
          ngayKetThuc: '2020-06-15',
          luongCoBan: 16000000,
          mucPhuCap: 1000000,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await goi('post', `/nhanVien/${nv.id}/doiTrangThai`, token.hr).send({
          trangThaiLamViec: 'CHINH_THUC',
          lyDo: 'Đạt yêu cầu thử việc',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await goi('post', '/hopDong', token.hr).send({
          nhanVienId: nv.id,
          loaiHopDong: 'XAC_DINH_THOI_HAN',
          ngayBatDau: '2020-06-16',
          ngayKetThuc: '2021-06-15',
          luongCoBan: 20000000,
          mucPhuCap: 2000000,
        })
      ).status,
    ).toBe(201);

    // 20 ngày thường + 15/06 (T2, 2h OT thường) + 27/06 (T7, 4h OT cuối tuần)
    const ngayThuong = [
      '2020-06-01',
      '2020-06-02',
      '2020-06-03',
      '2020-06-04',
      '2020-06-05',
      '2020-06-08',
      '2020-06-09',
      '2020-06-10',
      '2020-06-11',
      '2020-06-12',
      '2020-06-16',
      '2020-06-17',
      '2020-06-18',
      '2020-06-19',
      '2020-06-22',
      '2020-06-23',
      '2020-06-24',
      '2020-06-25',
      '2020-06-29',
      '2020-06-30',
    ];
    for (const ngay of ngayThuong) {
      await pool.execute(
        `INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT, trangThai)
         VALUES (?, ?, '08:00:00', '17:00:00', 8, 0, 'HOP_LE')`,
        [nv.id, ngay],
      );
    }
    // 2 ngày OT đi qua API điều chỉnh + duyệt OT
    for (const [ngay, ra, lyDo] of [
      ['2020-06-15', '19:00', 'OT 2h ngày thường thử việc'],
      ['2020-06-27', '12:00', 'OT 4h cuối tuần chính thức'],
    ]) {
      const rDc = await goi('post', '/dieuChinhCong', tkNv).send({
        ngayCanDieuChinh: ngay,
        gioVaoDeXuat: '08:00',
        gioRaDeXuat: ra,
        lyDoGiaiTrinh: lyDo,
      });
      expect(rDc.status).toBe(201);
      expect((await goi('post', `/dieuChinhCong/${rDc.body.data.id}/duyet`, token.quanly)).status).toBe(200);
    }
    const [otRows] = await pool.execute("SELECT id FROM banghichamcong WHERE nhanVienId = ? AND trangThai = 'CHO_DUYET_OT'", [nv.id]);
    expect(otRows).toHaveLength(2);
    for (const row of otRows) {
      expect((await goi('post', `/chamCong/${row.id}/duyetOt`, token.quanly).send({ chapNhan: true })).status).toBe(200);
    }

    // Nghỉ phép năm 2020-06-26 (Thứ Sáu, 1 ngày)
    const rDon = await goi('post', '/donNghiPhep', tkNv).send({
      loaiNghiPhepId: 1,
      ngayBatDau: '2020-06-26',
      ngayKetThuc: '2020-06-26',
      lyDo: 'Nghỉ phép năm giải quyết việc gia đình',
    });
    expect(rDon.status).toBe(201);
    const donId = rDon.body.data.id;
    expect((await goi('post', `/donNghiPhep/${donId}/duyet`, token.quanly)).status).toBe(200);

    // Khen thưởng 2.000.000 ngày 2020-06-28
    const rQd = await goi('post', '/quyetDinhKhenThuongKyLuat', token.giamdoc).send({
      nhanVienId: nv.id,
      loaiQuyetDinh: 'KHEN_THUONG',
      tieuDe: 'Thưởng sprint tháng 6',
      lyDo: 'Hoàn thành xuất sắc mục tiêu tháng 6',
      soTien: 2000000,
      ngayBanHanh: '2020-06-28',
    });
    expect(rQd.status).toBe(201);
    const qdId = rQd.body.data.quyetDinh.id;

    // Chốt công & lập bảng lương tháng 2020-06
    expect((await goi('post', '/chamCong/chotCong', token.hr).send({ thang: '2020-06' })).status).toBe(200);
    const rLap = await goi('post', '/bangLuong', token.hr).send({ thang: '2020-06' });
    expect(rLap.status).toBe(201);
    const bangId = rLap.body.data.id;

    const rCt = await goi('get', `/bangLuong/${bangId}?kichThuoc=100`, token.hr);
    const phieu = rCt.body.data.items.find((p) => p.nhanVienId === nv.id);
    expect(phieu).toMatchObject({
      soNgayCongThucTe: 22,
      luongTheoCong: 18000000,
      luongLamThemOT: 1181818,
      tongPhuCap: 1500000,
      thuongKPI: 2000000,
      tongThuNhap: 22681818,
      khauTruBaoHiem: 2100000,
      khauTruThueTNCN: 905455, // tháng 2020-06 (trước NQ 954/2020): giảm trừ 9.000.000 -> tính thuế 11.036.364
      thucLinh: 19676363,
    });

    // Mở chốt công khi đang BAN_NHAP -> báo xóa bảng lương nháp
    const rMoNhap = await goi('delete', '/chamCong/chotCong/2020-06', token.hr);
    expect(rMoNhap.status).toBe(409);
    expect(rMoNhap.body.message).toMatch(/xóa bảng lương nháp/i);

    // Gửi duyệt -> mở chốt công báo bảng lương đang chờ duyệt
    expect((await goi('post', `/bangLuong/${bangId}/guiDuyet`, token.hr)).status).toBe(200);
    const rMoCho = await goi('delete', '/chamCong/chotCong/2020-06', token.hr);
    expect(rMoCho.status).toBe(409);
    expect(rMoCho.body.message).toMatch(/đang chờ duyệt/i);

    // Giám đốc duyệt -> mở chốt công báo bảng lương đã duyệt, không thể mở lại
    expect((await goi('post', `/bangLuong/${bangId}/duyet`, token.giamdoc)).status).toBe(200);
    const rMoDuyet = await goi('delete', '/chamCong/chotCong/2020-06', token.hr);
    expect(rMoDuyet.status).toBe(409);
    expect(rMoDuyet.body.message).toMatch(/đã duyệt, không thể mở lại chốt công/i);

    // Đảo thứ tự: sửa công sau chốt -> 409; hủy phép sau lập/duyệt lương -> 409 (có chữ "hủy"); hủy khen thưởng sau duyệt lương -> 409
    const rSuaCong = await goi('post', '/dieuChinhCong', tkNv).send({
      ngayCanDieuChinh: '2020-06-10',
      gioVaoDeXuat: '08:00',
      gioRaDeXuat: '17:30',
      lyDoGiaiTrinh: 'Thử sửa công sau khi chốt',
    });
    expect(rSuaCong.status).toBe(409);
    expect(rSuaCong.body.message).toMatch(/đã chốt/i);

    const rHuyPhep = await goi('post', `/donNghiPhep/${donId}/huyDaDuyet`, token.hr).send({
      lyDo: 'Thử hủy đơn nghỉ sau khi duyệt lương',
    });
    expect(rHuyPhep.status).toBe(409);
    expect(rHuyPhep.body.message).toMatch(/tạo, duyệt hoặc hủy/i);

    const rHuyQd = await goi('delete', `/quyetDinhKhenThuongKyLuat/${qdId}`, token.giamdoc).send({
      lyDo: 'Thử hủy khen thưởng sau khi duyệt lương',
    });
    expect(rHuyQd.status).toBe(409);
  });
});

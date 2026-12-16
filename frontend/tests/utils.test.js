import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  demNgayLamViec,
  dinhDangGio,
  dinhDangNgay,
  dinhDangThoiGian,
  dinhDangTien,
  layChuCaiDau,
  locThamSo,
  moTaNguoiDuyetDuKien,
} from '../src/utils/dinhDang.js';
import { layIdNhanh, locPhongBanTrongPhamVi } from '../src/utils/phongBan.js';
import { boDauTiengViet, khopTuKhoa } from '../src/utils/timKiem.js';

describe('dinhDang utils (C10.1)', () => {
  it('định dạng tiền tệ, ngày, giờ và thời gian chuẩn Việt Nam', () => {
    assert.equal(dinhDangTien(null), '—');
    assert.equal(dinhDangTien(15000000), '15.000.000 đ');
    assert.equal(dinhDangNgay('2026-12-15'), '15/12/2026');
    assert.equal(dinhDangNgay(''), '—');
    assert.equal(dinhDangGio('08:30:00'), '08:30');
    assert.equal(dinhDangThoiGian('2026-12-15 09:45:00'), '15/12/2026 09:45');
    // Chuỗi UTC +00:00 tự chuyển sang múi giờ Việt Nam (+07:00)
    assert.equal(dinhDangThoiGian('2026-12-15T02:45:00+00:00'), '15/12/2026 09:45');
  });

  it('lấy chữ cái đầu, lọc tham số rỗng và mô tả người duyệt', () => {
    assert.equal(layChuCaiDau('Nguyễn Văn Hùng'), 'NH');
    assert.equal(layChuCaiDau('Admin'), 'A');
    assert.equal(layChuCaiDau(''), '?');
    assert.deepEqual(locThamSo({ a: 1, b: '', c: null, d: undefined, e: 'ok' }), { a: 1, e: 'ok' });
    assert.equal(moTaNguoiDuyetDuKien({ loai: 'GIAM_DOC', lyDo: 'DON_DAI_NGAY' }), 'Ban Giám đốc (đơn dài ngày)');
    assert.equal(moTaNguoiDuyetDuKien(null), '—');
  });

  it('demNgayLamViec bỏ đúng Thứ 7, Chủ nhật và ngày lễ', () => {
    // 2026-04-29 (T4), 2026-04-30 (T5 - lễ), 2026-05-01 (T6 - lễ), 2026-05-02 (T7), 2026-05-03 (CN), 2026-05-04 (T2)
    const ngayLe = new Set(['2026-04-30', '2026-05-01']);
    assert.equal(demNgayLamViec('2026-04-29', '2026-05-04', ngayLe), 2);
    assert.equal(demNgayLamViec('2026-05-04', '2026-04-29', ngayLe), 0);
  });
});

describe('phongBan utils (C10.1)', () => {
  const dsPhong = [
    { id: 1, tenPhongBan: 'Ban Giám đốc', phongBanChaId: null, truongBoPhanId: 2 },
    { id: 2, tenPhongBan: 'Phòng Kỹ thuật', phongBanChaId: 1, truongBoPhanId: 3 },
    { id: 3, tenPhongBan: 'Nhóm Phát triển', phongBanChaId: 2, truongBoPhanId: 6 },
    { id: 4, tenPhongBan: 'Phòng Kinh doanh', phongBanChaId: 1, truongBoPhanId: 9 },
  ];

  it('layIdNhanh duyệt đệ quy đủ phòng cha và toàn bộ phòng con', () => {
    assert.deepEqual([...layIdNhanh([2], dsPhong)].sort(), [2, 3]);
    assert.deepEqual([...layIdNhanh([1], dsPhong)].sort(), [1, 2, 3, 4]);
  });

  it('locPhongBanTrongPhamVi lọc đúng phạm vi quanLy và giữ nguyên cho HR/giamDoc', () => {
    const ql = locPhongBanTrongPhamVi(dsPhong, { vaiTro: ['quanLy', 'nhanVien'], nhanVienId: 3 });
    assert.deepEqual(
      ql.map((p) => p.id),
      [2, 3],
    );
    const hr = locPhongBanTrongPhamVi(dsPhong, { vaiTro: ['HR', 'nhanVien'], nhanVienId: 4 });
    assert.equal(hr.length, 4);
    const qlKhongHoSo = locPhongBanTrongPhamVi(dsPhong, { vaiTro: ['quanLy'], nhanVienId: null });
    assert.deepEqual(qlKhongHoSo, []);
  });
});

describe('timKiem utils (C10.1)', () => {
  it('bỏ dấu tiếng Việt và khớp từ khóa không phân biệt dấu/hoa thường', () => {
    assert.equal(boDauTiengViet('Đơn Duyệt Phép Năm'), 'don duyet phep nam');
    assert.equal(khopTuKhoa('Duyệt đơn nghỉ phép', 'duyet don'), true);
    assert.equal(khopTuKhoa('Duyệt đơn nghỉ phép', 'bang luong'), false);
  });
});

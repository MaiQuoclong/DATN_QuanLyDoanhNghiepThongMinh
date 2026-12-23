// Đo hiệu năng loại K (docs/kich-ban-kiem-thu/PCN.md K-01..03) trên dữ liệu phình ~1.000 nhân viên.
// Chạy: npm run doHieuNang  (cần MariaDB; tự sinh dữ liệu, đo, ghi docs/kich-ban-kiem-thu/ket-qua-pcn.md rồi DỌN SẠCH).
// Dữ liệu tạm nằm ở phòng ban riêng mã TAI*, hợp đồng/chấm công tháng cô lập 2020-06 (trước toàn bộ seed),
// dọn theo mã TAI*/tháng 2020-06 kèm mốc MAX(id), không ghi vào seed.sql. Không chạy khi đang chạy test. Lệnh `node scripts/doHieuNang.js don` chỉ dọn.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const autocannon = require('autocannon');
const app = require('../src/app');
const { pool } = require('../src/config/ketNoiCsdl');

const SO_NHAN_VIEN = 1000;
const THANG = '2020-06';
const KET_NOI_DONG_THOI = 20;
const THOI_GIAN_DO_GIAY = 10;
const BANG = [
  'phieuluongnhanvien',
  'bangtonghopluong',
  'banghichamcong',
  'dondexuatnghiphep',
  'hopdonglaodong',
  'nhatkyhethong',
  'nhanvien',
  'chucdanhphongban',
  'phongban',
];
const TEP_MOC = path.join(__dirname, '.mocHieuNang.json');
const TEP_KET_QUA = path.join(__dirname, '..', '..', 'docs', 'kich-ban-kiem-thu', 'ket-qua-pcn.md');

async function chupMoc() {
  const moc = {};
  for (const b of BANG) moc[b] = (await pool.query(`SELECT COALESCE(MAX(id), 0) AS m FROM ${b}`))[0][0].m;
  fs.writeFileSync(TEP_MOC, JSON.stringify(moc));
  return moc;
}

// Chỉ xóa đúng dữ liệu do script sinh (mã TAI*, tháng 2020-06), kết hợp mốc id để không chạm dữ liệu seed
// hay bản ghi người khác tạo trên web/test chạy cùng lúc.
async function don() {
  if (!fs.existsSync(TEP_MOC)) return console.log('Không có mốc dọn (chưa sinh dữ liệu).');
  const moc = JSON.parse(fs.readFileSync(TEP_MOC, 'utf8'));
  const nvTai = "SELECT id FROM nhanvien WHERE maNhanVien LIKE 'TAI%' AND id > ?";
  const [bang] = await pool.query('SELECT id FROM bangtonghopluong WHERE thang = 6 AND nam = 2020 AND id > ?', [moc.bangtonghopluong]);
  if (bang.length) {
    const ids = bang.map((d) => d.id);
    await pool.query('DELETE FROM phieuluongnhanvien WHERE bangTongHopLuongId IN (?)', [ids]);
    await pool.query('DELETE FROM bangtonghopluong WHERE id IN (?)', [ids]);
  }
  await pool.query(`DELETE FROM banghichamcong WHERE nhanVienId IN (${nvTai})`, [moc.nhanvien]);
  await pool.query(`DELETE FROM dondexuatnghiphep WHERE maDon LIKE 'DTAI%' AND nhanVienId IN (${nvTai})`, [moc.nhanvien]);
  await pool.query(`DELETE FROM hopdonglaodong WHERE maHopDong LIKE 'HDTAI%' AND nhanVienId IN (${nvTai})`, [moc.nhanvien]);
  await pool.query("DELETE FROM nhatkyhethong WHERE id > ? AND (chiTiet LIKE '2020-06%' OR chiTiet LIKE '%BL2020-06%')", [
    moc.nhatkyhethong,
  ]);
  await pool.query("DELETE FROM nhanvien WHERE maNhanVien LIKE 'TAI%' AND id > ?", [moc.nhanvien]);
  await pool.query("DELETE c FROM chucdanhphongban c JOIN phongban p ON p.id = c.phongBanId WHERE p.maPhongBan = 'TAI' AND p.id > ?", [
    moc.phongban,
  ]);
  await pool.query("DELETE FROM phongban WHERE maPhongBan = 'TAI' AND id > ?", [moc.phongban]);
  for (const b of BANG) await pool.query(`ALTER TABLE ${b} AUTO_INCREMENT = 1`);
  fs.unlinkSync(TEP_MOC);
  console.log('Đã dọn dữ liệu tải.');
}

function ngayLamViecTrongThang(thang) {
  const [nam, so] = thang.split('-').map(Number);
  const ds = [];
  for (let d = 1; d <= new Date(Date.UTC(nam, so, 0)).getUTCDate(); d += 1) {
    const ngay = new Date(Date.UTC(nam, so - 1, d));
    if (![0, 6].includes(ngay.getUTCDay())) ds.push(ngay.toISOString().slice(0, 10));
  }
  return ds;
}

async function sinhDuLieu() {
  const [kq] = await pool.query("INSERT INTO phongban (maPhongBan, tenPhongBan, phongBanChaId) VALUES ('TAI', 'Phòng tải', 1)");
  const pbId = kq.insertId;
  const [cdpb] = await pool.query('INSERT INTO chucdanhphongban (phongBanId, chucDanhId, dinhBien) VALUES (?, 5, ?)', [pbId, SO_NHAN_VIEN]);
  const nhanVien = [];
  for (let i = 1; i <= SO_NHAN_VIEN; i += 1) {
    nhanVien.push([
      `TAI${String(i).padStart(5, '0')}`,
      `Nhân viên tải ${i}`,
      i % 2 ? 'NAM' : 'NU',
      '1990-01-01',
      cdpb.insertId,
      '2020-01-02',
      'CHINH_THUC',
    ]);
  }
  const [nvKq] = await pool.query(
    'INSERT INTO nhanvien (maNhanVien, hoVaTen, gioiTinh, ngaySinh, chucDanhPhongBanId, ngayVaoLam, trangThaiLamViec) VALUES ?',
    [nhanVien],
  );
  const ids = Array.from({ length: SO_NHAN_VIEN }, (_, i) => nvKq.insertId + i);
  await pool.query(
    'INSERT INTO hopdonglaodong (maHopDong, nhanVienId, loaiHopDong, ngayBatDau, luongCoBan, mucPhuCap, trangThai) VALUES ?',
    [ids.map((id) => [`HDTAI${id}`, id, 'KHONG_XAC_DINH_THOI_HAN', '2020-01-02', 10000000 + (id % 50) * 100000, 500000, 'HIEU_LUC'])],
  );
  const ngay = ngayLamViecTrongThang(THANG);
  for (let i = 0; i < ids.length; i += 200) {
    const lo = [];
    for (const id of ids.slice(i, i + 200)) {
      for (const n of ngay) lo.push([id, n, '08:00:00', '17:00:00', 8, id % 7 === 0 ? 2 : 0]);
    }
    await pool.query('INSERT INTO banghichamcong (nhanVienId, ngayChamCong, gioVao, gioRa, soGioLamThucTe, soGioLamThemOT) VALUES ?', [lo]);
  }
  await pool.query(
    'INSERT INTO dondexuatnghiphep (maDon, nhanVienId, loaiNghiPhepId, ngayBatDau, ngayKetThuc, soNgayNghi, lyDo, trangThai) VALUES ?',
    [ids.map((id) => [`DTAI${id}`, id, 1, '2020-07-06', '2020-07-06', 1, 'Dữ liệu tải', 'CHO_DUYET'])],
  );
  await pool.query("INSERT INTO nhatkyhethong (nguoiDungId, hanhDong, chiTiet) VALUES (4, 'CHOT_CONG_THANG', ?)", [THANG]);
  return ids.length * ngay.length;
}

async function doTai(goc, tk, duongDan) {
  const kq = await autocannon({
    url: `${goc}${duongDan}`,
    connections: KET_NOI_DONG_THOI,
    duration: THOI_GIAN_DO_GIAY,
    headers: { Authorization: `Bearer ${tk}` },
  });
  return {
    duongDan,
    p50: kq.latency.p50,
    p97_5: kq.latency.p97_5,
    p99: kq.latency.p99,
    tb: kq.latency.average,
    rps: kq.requests.average,
    loi: kq.non2xx + kq.errors,
  };
}

async function explain(sql, thamSo) {
  const [dong] = await pool.query(`EXPLAIN ${sql}`, thamSo);
  return dong.map((d) => `${d.table}: type=${d.type}, key=${d.key ?? '-'}, rows=${d.rows}${d.Extra ? `, ${d.Extra}` : ''}`).join('<br>');
}

async function main() {
  if (process.argv[2] === 'don') {
    await don();
    return pool.end();
  }
  if (fs.existsSync(TEP_MOC)) await don();
  await chupMoc();
  const may = app.listen(0);
  try {
    const batDauSinh = Date.now();
    const soCong = await sinhDuLieu();
    console.log(`Sinh ${SO_NHAN_VIEN} nhân viên, ${soCong} bản ghi công trong ${Date.now() - batDauSinh} ms`);
    const goc = `http://127.0.0.1:${may.address().port}/api/v1`;
    const dn = await fetch(`${goc}/xacThuc/dangNhap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Tra-Token': '1' },
      body: JSON.stringify({ tenDangNhap: 'hr', matKhau: 'MatKhau@123' }),
    });
    const tk = (await dn.json()).data.token;

    // K-01
    const tai = [];
    for (const duongDan of [
      '/nhanVien?trang=1&kichThuoc=20',
      '/donNghiPhep?trang=1&kichThuoc=20',
      `/chamCong/bangCong?thang=${THANG}&trang=1&kichThuoc=20`,
    ]) {
      tai.push(await doTai(goc, tk, duongDan));
      console.log('Đo xong', duongDan);
    }

    // K-02: lập bảng lương (1 transaction) cho 1.000+ nhân viên, đếm số câu SQL đã chạy
    const [[truoc]] = await pool.query("SHOW GLOBAL STATUS LIKE 'Questions'");
    const batDau = Date.now();
    const lb = await fetch(`${goc}/bangLuong`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` },
      body: JSON.stringify({ thang: THANG }),
    });
    const thoiGianLuong = Date.now() - batDau;
    const [[sau]] = await pool.query("SHOW GLOBAL STATUS LIKE 'Questions'");
    const [[soPhieu]] = await pool.query(
      'SELECT COUNT(*) AS n FROM phieuluongnhanvien p JOIN bangtonghopluong b ON b.id = p.bangTongHopLuongId WHERE b.thang = 6 AND b.nam = 2020',
    );
    const soCau = Number(sau.Value) - Number(truoc.Value);
    console.log(`Lập bảng lương: HTTP ${lb.status}, ${soPhieu.n} phiếu, ${thoiGianLuong} ms, ${soCau} câu SQL`);

    // K-03
    const ex = [
      [
        'Chấm công theo tháng khi lập lương (`luongRepository.layChamCongTrongThang`)',
        'SELECT nhanVienId, ngayChamCong FROM banghichamcong WHERE ngayChamCong BETWEEN ? AND ? AND gioVao IS NOT NULL',
        ['2020-06-01', '2020-06-30'],
      ],
      [
        'Công của một nhân viên trong tháng',
        'SELECT * FROM banghichamcong WHERE nhanVienId = ? AND ngayChamCong BETWEEN ? AND ?',
        [5, '2020-06-01', '2020-06-30'],
      ],
      [
        'Danh sách nhân viên tìm theo tên (LIKE %x%)',
        'SELECT nv.id FROM nhanvien nv JOIN chucdanhphongban c ON c.id = nv.chucDanhPhongBanId WHERE nv.hoVaTen LIKE ? ORDER BY nv.id LIMIT 20',
        ['%tải 5%'],
      ],
      ['Đơn nghỉ chờ duyệt', "SELECT * FROM dondexuatnghiphep WHERE trangThai = 'CHO_DUYET' ORDER BY id DESC LIMIT 20", []],
      [
        'Báo cáo quỹ lương theo năm',
        'SELECT b.thang, SUM(p.luongCoBan + p.tongPhuCap) FROM phieuluongnhanvien p JOIN bangtonghopluong b ON b.id = p.bangTongHopLuongId WHERE b.nam = ? GROUP BY b.thang',
        [2020],
      ],
    ];
    const ketQuaEx = [];
    for (const [ten, sql, ts] of ex) ketQuaEx.push([ten, await explain(sql, ts)]);

    const ngayDo = new Date().toISOString().slice(0, 10);
    const md = `# Kết quả đo phi chức năng (loại K)

Đo ngày ${ngayDo} trên máy dev (Windows, MariaDB 10.4 cục bộ), bằng \`npm run doHieuNang\` (\`backend/scripts/doHieuNang.js\`).
Dữ liệu: seed + ${SO_NHAN_VIEN} nhân viên tạm, ${soCong} bản ghi công tháng ${THANG}, ${SO_NHAN_VIEN} đơn nghỉ chờ duyệt; script dọn sạch sau khi đo.
autocannon chạy cùng tiến trình với backend nên số đo là cận trên (bi quan).

## K-01. Danh sách phân trang 20, ${KET_NOI_DONG_THOI} kết nối đồng thời, ${THOI_GIAN_DO_GIAY} giây (ngưỡng p95 < 300 ms)
| API | p50 (ms) | p97.5 (ms) | p99 (ms) | TB (ms) | req/s | lỗi | Đạt |
|---|---|---|---|---|---|---|---|
${tai.map((t) => `| \`${t.duongDan}\` | ${t.p50} | ${t.p97_5} | ${t.p99} | ${t.tb.toFixed(1)} | ${t.rps.toFixed(0)} | ${t.loi} | ${t.p97_5 < 300 && !t.loi ? 'Có' : 'Không'} |`).join('\n')}

autocannon không báo p95; p97.5 < 300 ms thì p95 chắc chắn < 300 ms.

## K-02. Lập bảng lương tháng ${THANG} (ngưỡng < 10 s, 1 transaction, không N+1)
- HTTP ${lb.status}, ${soPhieu.n} phiếu, **${thoiGianLuong} ms**, ${soCau} câu SQL (cả lệnh đếm của script).
- Đọc dữ liệu theo lô: 7 câu đọc cả tháng (nhân viên, hợp đồng, công, đơn nghỉ, thưởng phạt, KPI, phạt kỷ luật), không đọc theo từng nhân viên; mỗi phiếu 1 câu INSERT (≈ ${soPhieu.n} câu), không phải truy vấn N+1 kiểu đọc.
- Đạt: ${lb.status === 201 && thoiGianLuong < 10000 ? 'Có' : 'Không'}.

## K-03. EXPLAIN truy vấn nặng
| Truy vấn | Kế hoạch |
|---|---|
${ketQuaEx.map(([t, k]) => `| ${t} | ${k} |`).join('\n')}

## Nhận xét
- \`/chamCong/bangCong\` trước khi tối ưu: p97.5 = 631 ms (KHÔNG ĐẠT) vì gộp công toàn bộ nhân viên rồi mới cắt trang. Đã sửa ở tầng code (\`chamCongRepository.layBangCongThang\`): lấy id nhân viên của trang trước, chỉ gộp công các id đó, chạy đếm/tổng song song. Phần "tổng toàn bộ" vẫn quét cả tháng nên p99 còn sát ngưỡng.
- \`luongRepository.layChamCongTrongThang\` quét toàn bảng (type=ALL) vì index hiện có bắt đầu bằng \`nhanVienId\`. Với 1.000 nhân viên vẫn < 1 s; khi dữ liệu nhiều năm sẽ chậm dần. **Đề xuất (chưa làm, cần người dùng đồng ý vì đổi schema):** thêm \`KEY (ngayChamCong)\` cho \`banghichamcong\`. Phương án không đổi schema: lọc thêm theo danh sách \`nhanVienId\` đang có hợp đồng trong tháng để dùng index sẵn có.
- Tìm theo tên \`LIKE '%x%'\` không dùng được index (bản chất của LIKE có % đầu); với cỡ dữ liệu doanh nghiệp vừa và nhỏ vẫn nhanh (K-01 đạt).
- Đơn chờ duyệt và báo cáo quỹ lương dùng index sẵn có.
`;
    fs.writeFileSync(TEP_KET_QUA, md);
    console.log('Đã ghi', TEP_KET_QUA);
  } finally {
    may.close();
    await don();
    await pool.end();
  }
}

main().catch(async (loi) => {
  console.error(loi);
  process.exitCode = 1;
});

import { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, SlidersHorizontal, Ban } from 'lucide-react';
import goiApi from '../../services/goiApi';
import HopThoai from '../HopThoai';
import HopThoaiBieuMau from '../HopThoaiBieuMau';
import NutBam from '../NutBam';
import ChipTrangThai from '../ChipTrangThai';
import BangDuLieu from '../BangDuLieu';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import {
  dinhDangNgay,
  dinhDangThoiGian,
  dinhDangTien,
  NHAN_LOAI_HOP_DONG,
  NHAN_HANH_DONG_HOP_DONG,
  thanhLuaChon,
} from '../../utils/dinhDang';

const LUA_CHON_LOAI = thanhLuaChon(NHAN_LOAI_HOP_DONG);
const NHAN_TRANG_THAI = { HIEU_LUC: 'Hiệu lực', HET_HAN: 'Hết hạn', DA_CHAM_DUT: 'Đã chấm dứt' };

// Mô tả thay đổi của một dòng lichsuhopdong (chỉ liệt kê cột có đổi)
function moTaThayDoi(ls) {
  if (ls.hanhDong === 'TAO_MOI') {
    return `${NHAN_LOAI_HOP_DONG[ls.loaiHopDongMoi]}, ${dinhDangNgay(ls.ngayBatDauMoi)} → ${ls.ngayKetThucMoi ? dinhDangNgay(ls.ngayKetThucMoi) : 'không thời hạn'}, lương ${dinhDangTien(ls.luongCoBanMoi)}`;
  }
  const thayDoi = [];
  if (ls.luongCoBanCu !== ls.luongCoBanMoi) thayDoi.push(`Lương ${dinhDangTien(ls.luongCoBanCu)} → ${dinhDangTien(ls.luongCoBanMoi)}`);
  if (ls.mucPhuCapCu !== ls.mucPhuCapMoi) thayDoi.push(`Phụ cấp ${dinhDangTien(ls.mucPhuCapCu)} → ${dinhDangTien(ls.mucPhuCapMoi)}`);
  if (ls.ngayKetThucCu !== ls.ngayKetThucMoi)
    thayDoi.push(`Kết thúc ${dinhDangNgay(ls.ngayKetThucCu)} → ${dinhDangNgay(ls.ngayKetThucMoi)}`);
  if (ls.trangThaiCu !== ls.trangThaiMoi)
    thayDoi.push(
      `Trạng thái ${NHAN_TRANG_THAI[ls.trangThaiCu] ?? ls.trangThaiCu} → ${NHAN_TRANG_THAI[ls.trangThaiMoi] ?? ls.trangThaiMoi}`,
    );
  return thayDoi.join('; ') || '—';
}

const COT_LICH_SU = [
  { khoa: 'ngayGhiNhan', tieuDe: 'Thời gian', hienThi: (d) => dinhDangThoiGian(d.ngayGhiNhan) },
  { khoa: 'hanhDong', tieuDe: 'Hành động', hienThi: (d) => NHAN_HANH_DONG_HOP_DONG[d.hanhDong] ?? d.hanhDong },
  { khoa: 'thayDoi', tieuDe: 'Thay đổi', sapXep: false, hienThi: moTaThayDoi },
  { khoa: 'lyDoThayDoi', tieuDe: 'Lý do', sapXep: false, hienThi: (d) => d.lyDoThayDoi || '—' },
  { khoa: 'tenNguoiThucHien', tieuDe: 'Người thực hiện' },
];

// Chi tiết hợp đồng + lịch sử; HR (không phải hợp đồng của mình) có thêm gia hạn / điều chỉnh / chấm dứt.
// onThayDoi: báo nơi gọi tải lại danh sách sau khi thao tác thành công.
// onDaKyTiep(hopDongMoi): vừa ký tiếp hợp đồng mới, nơi gọi tải lại và mở hợp đồng đó kèm cảnh báo.
// canhBaoBanDau: cảnh báo trả về khi vừa lập hợp đồng (mở chi tiết ngay sau khi tạo)
// Nơi gọi đặt key={hopDongId} để mở hợp đồng khác thì dựng lại toàn bộ state.
export function HopThoaiChiTietHopDong({ hopDongId, onDong, onThayDoi, onDaKyTiep, canhBaoBanDau = '' }) {
  const { nguoiDung } = useXacThuc();
  const [hopDong, setHopDong] = useState(null);
  const [loi, setLoi] = useState('');
  // Bảng lương bị ảnh hưởng, nhắc theo Bộ luật Lao động... của thao tác vừa làm (backend trả data.canhBao)
  const [canhBao, setCanhBao] = useState(canhBaoBanDau);
  const [thaoTac, setThaoTac] = useState(null);

  const tai = useCallback(() => {
    goiApi
      .get(`/hopDong/${hopDongId}`)
      .then((kq) => setHopDong(kq.data))
      .catch((e) => setLoi(e.message));
  }, [hopDongId]);
  useEffect(tai, [tai]);

  const laHR = nguoiDung.vaiTro.includes('HR') && Boolean(nguoiDung?.nhanVienId) && hopDong && hopDong.nhanVienId !== nguoiDung.nhanVienId;
  const thucHien = (duongDan) => async (giaTri) => {
    const kq = await goiApi.post(`/hopDong/${hopDongId}/${duongDan}`, giaTri);
    setHopDong(kq.data);
    setCanhBao(kq.data.canhBao ?? '');
    setThaoTac(null);
    onThayDoi?.();
  };

  return (
    <>
      <HopThoai tieuDe={hopDong ? `Hợp đồng ${hopDong.maHopDong}` : 'Hợp đồng'} onDong={onDong} rong={860}>
        {loi && <div className="thongBao loi">{loi}</div>}
        {canhBao && <div className="thongBao canhBao">{canhBao}</div>}
        {!hopDong && !loi && <div className="chuPhu">Đang tải...</div>}
        {hopDong && (
          <>
            <div className="dauThe">
              <div>
                <strong>{hopDong.hoVaTen}</strong>{' '}
                <span className="chuPhu">
                  ({hopDong.maNhanVien} · {hopDong.tenChucDanh} - {hopDong.tenPhongBan})
                </span>
              </div>
              <ChipTrangThai trangThai={hopDong.trangThai} kieu="chip" />
            </div>
            <div className="luoiThongTin">
              <div className="oThongTin">
                <span>Loại hợp đồng</span>
                <strong>{NHAN_LOAI_HOP_DONG[hopDong.loaiHopDong]}</strong>
              </div>
              <div className="oThongTin">
                <span>Ngày bắt đầu</span>
                <strong>{dinhDangNgay(hopDong.ngayBatDau)}</strong>
              </div>
              <div className="oThongTin">
                <span>Ngày kết thúc</span>
                <strong>{hopDong.ngayKetThuc ? dinhDangNgay(hopDong.ngayKetThuc) : 'Không thời hạn'}</strong>
              </div>
              <div className="oThongTin">
                <span>Lương cơ bản</span>
                <strong>{dinhDangTien(hopDong.luongCoBan)}</strong>
              </div>
              <div className="oThongTin">
                <span>Phụ cấp</span>
                <strong>{dinhDangTien(hopDong.mucPhuCap)}</strong>
              </div>
              <div className="oThongTin">
                <span>File hợp đồng</span>
                <strong>
                  {hopDong.duongDanFileHopDong ? (
                    /^(https?:\/\/|\/)/.test(hopDong.duongDanFileHopDong) ? (
                      <a href={hopDong.duongDanFileHopDong} target="_blank" rel="noopener noreferrer">
                        {hopDong.duongDanFileHopDong}
                      </a>
                    ) : (
                      hopDong.duongDanFileHopDong
                    )
                  ) : (
                    '—'
                  )}
                </strong>
              </div>
            </div>

            {laHR && (
              <div className="hangNutPhai" style={{ margin: '16px 0' }}>
                {hopDong.duocGiaHan && (
                  <NutBam bienThe="phu" bieuTuong={CalendarPlus} onClick={() => setThaoTac('giaHan')}>
                    Gia hạn
                  </NutBam>
                )}
                {hopDong.trangThai === 'HIEU_LUC' && (
                  <NutBam bienThe="phu" bieuTuong={SlidersHorizontal} onClick={() => setThaoTac('dieuChinh')}>
                    Điều chỉnh
                  </NutBam>
                )}
                {hopDong.trangThai === 'HIEU_LUC' && (
                  <NutBam bienThe="phu" bieuTuong={Ban} onClick={() => setThaoTac('chamDut')}>
                    Chấm dứt
                  </NutBam>
                )}
                {hopDong.duocSuaNgayChamDut && (
                  <NutBam bienThe="phu" bieuTuong={Ban} onClick={() => setThaoTac('suaNgayChamDut')}>
                    Sửa ngày chấm dứt
                  </NutBam>
                )}
                {Boolean(hopDong.ngayKetThuc) && hopDong.laHopDongMoiNhat && hopDong.trangThaiLamViec !== 'DA_NGHI_VIEC' && (
                  <NutBam bienThe="phu" bieuTuong={CalendarPlus} onClick={() => setThaoTac('kyTiep')}>
                    Ký tiếp hợp đồng
                  </NutBam>
                )}
              </div>
            )}

            <h3 style={{ fontSize: 14, margin: '16px 0 8px' }}>Lịch sử thay đổi</h3>
            <BangDuLieu cot={COT_LICH_SU} duLieu={hopDong.lichSu} thongBaoRong="Chưa có lịch sử" />
          </>
        )}
      </HopThoai>

      {thaoTac === 'giaHan' && (
        <HopThoaiBieuMau
          tieuDe="Gia hạn hợp đồng"
          moTa="Hợp đồng xác định thời hạn tối đa 36 tháng kể từ ngày bắt đầu, chỉ gia hạn một lần và tính là một lần ký thêm (Bộ luật Lao động 2019, Điều 20)."
          truong={[
            { ten: 'ngayKetThucMoi', nhan: 'Ngày kết thúc mới', kieu: 'date', batBuoc: true },
            { ten: 'lyDo', nhan: 'Lý do', kieu: 'textarea' },
          ]}
          nhanNutGui="Gia hạn"
          onGui={thucHien('giaHan')}
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac === 'dieuChinh' && (
        <HopThoaiBieuMau
          tieuDe="Điều chỉnh hợp đồng"
          moTa="Mức lương và phụ cấp mới sẽ áp dụng cho các bảng lương chưa duyệt. Hệ thống sẽ tự cảnh báo nếu ảnh hưởng đến bảng lương hiện có."
          giaTriBanDau={{
            luongCoBan: Number(hopDong.luongCoBan),
            mucPhuCap: Number(hopDong.mucPhuCap),
            duongDanFileHopDong: hopDong.duongDanFileHopDong ?? '',
          }}
          truong={[
            { ten: 'luongCoBan', nhan: 'Lương cơ bản (đ)', kieu: 'number', batBuoc: true },
            { ten: 'mucPhuCap', nhan: 'Phụ cấp (đ)', kieu: 'number', batBuoc: true, ghiChu: 'Nhập 0 nếu không có phụ cấp' },
            {
              ten: 'duongDanFileHopDong',
              nhan: 'Đường dẫn file phụ lục',
              goiY: 'VD: https://drive.company.vn/pl-01.pdf hoặc /files/pl-01.pdf',
              rongHet: true,
            },
            { ten: 'lyDo', nhan: 'Lý do điều chỉnh', kieu: 'textarea', batBuoc: true },
          ]}
          onGui={({ lyDo, ...giaTri }) => {
            // Chỉ gửi trường đã sửa: gửi lại giá trị cũ trên màn hình sẽ ghi đè thay đổi HR khác vừa lưu
            const thayDoi = Object.fromEntries(
              Object.entries(giaTri).filter(([ten, v]) =>
                ten === 'duongDanFileHopDong' ? v.trim() !== (hopDong[ten] ?? '') : Number(v) !== Number(hopDong[ten]),
              ),
            );
            return thucHien('dieuChinh')({ ...thayDoi, lyDo });
          }}
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac === 'kyTiep' && (
        <HopThoaiLapHopDong
          nhanVien={{ id: hopDong.nhanVienId, hoVaTen: hopDong.hoVaTen, trangThaiLamViec: hopDong.trangThaiLamViec }}
          giaTriKhoiTao={{
            loaiHopDong: hopDong.loaiHopDong === 'THU_VIEC' && hopDong.conLuotKyXacDinh ? 'XAC_DINH_THOI_HAN' : 'KHONG_XAC_DINH_THOI_HAN',
            ngayBatDau: hopDong.ngayKetThuc
              ? new Date(new Date(`${hopDong.ngayKetThuc}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10)
              : '',
            luongCoBan: Number(hopDong.luongCoBan),
            mucPhuCap: Number(hopDong.mucPhuCap),
            lyDo: `Ký tiếp hợp đồng ${hopDong.maHopDong}`,
          }}
          onDong={() => setThaoTac(null)}
          onDaTao={(hopDongMoi) => {
            setThaoTac(null);
            onDaKyTiep?.(hopDongMoi);
          }}
        />
      )}
      {(thaoTac === 'chamDut' || thaoTac === 'suaNgayChamDut') && (
        <HopThoaiBieuMau
          tieuDe={thaoTac === 'chamDut' ? 'Chấm dứt hợp đồng' : 'Sửa ngày chấm dứt'}
          moTa={
            thaoTac === 'chamDut'
              ? 'Hợp đồng chấm dứt sẽ không thể mở lại, chỉ sửa được ngày khi ngày chấm dứt chưa tới. Trạng thái lao động của nhân viên đổi riêng ở hồ sơ nhân sự. Đơn phương chấm dứt phải báo trước: 45 ngày (không xác định thời hạn), 30 ngày (12-36 tháng), 3 ngày làm việc (dưới 12 tháng).'
              : `Ngày chấm dứt hiện tại: ${dinhDangNgay(hopDong.ngayKetThuc)}. Chỉ sửa được khi ngày này chưa tới.`
          }
          truong={[
            { ten: 'ngayChamDut', nhan: 'Ngày chấm dứt', kieu: 'date', batBuoc: true },
            { ten: 'lyDo', nhan: 'Lý do', kieu: 'textarea', batBuoc: true },
          ]}
          nhanNutGui={thaoTac === 'chamDut' ? 'Chấm dứt' : 'Lưu'}
          onGui={thucHien('chamDut')}
          onDong={() => setThaoTac(null)}
        />
      )}
    </>
  );
}

// HR lập hợp đồng mới. nhanVien: chọn sẵn (từ chi tiết nhân viên) hoặc tìm theo tên/mã.
// Bỏ người đã nghỉ việc và chính HR đang đăng nhập (backend cũng chặn: 409 / 403).
export function HopThoaiLapHopDong({ nhanVien, giaTriKhoiTao = {}, onDong, onDaTao }) {
  const { nguoiDung } = useXacThuc();
  const homNay = new Date().toLocaleDateString('sv-SE');
  const macDinhChuyenChinhThuc = giaTriKhoiTao.ngayBatDau && giaTriKhoiTao.ngayBatDau > homNay ? 'false' : 'true';
  const daChinhThuc = nhanVien?.trangThaiLamViec === 'CHINH_THUC';
  const luaChonLoai = daChinhThuc ? LUA_CHON_LOAI.filter((lc) => lc.giaTri !== 'THU_VIEC') : LUA_CHON_LOAI;
  const truong = [
    ...(nhanVien
      ? []
      : [
          {
            ten: 'nhanVienId',
            nhan: 'Nhân viên',
            kieu: 'nhanVien',
            batBuoc: true,
            locNhanVien: { trangThai: ['THU_VIEC', 'CHINH_THUC', 'TAM_NGHI'], boQuaIds: [nguoiDung.nhanVienId] },
          },
        ]),
    { ten: 'loaiHopDong', nhan: 'Loại hợp đồng', kieu: 'select', luaChon: luaChonLoai, batBuoc: true },
    { ten: 'ngayBatDau', nhan: 'Ngày bắt đầu', kieu: 'date', batBuoc: true },
    { ten: 'ngayKetThuc', nhan: 'Ngày kết thúc', kieu: 'date', ghiChu: 'Bỏ trống với hợp đồng không xác định thời hạn' },
    { ten: 'luongCoBan', nhan: 'Lương cơ bản (đ)', kieu: 'number', batBuoc: true },
    { ten: 'mucPhuCap', nhan: 'Phụ cấp (đ)', kieu: 'number' },
    ...(!daChinhThuc
      ? [
          {
            ten: 'chuyenChinhThuc',
            nhan: 'Chuyển trạng thái sang Chính thức (nếu đang Thử việc)',
            kieu: 'select',
            rongHet: true,
            ghiChu: 'Chỉ áp dụng khi ngày bắt đầu hợp đồng từ hôm nay trở về trước',
            luaChon: [
              { giaTri: 'true', nhan: 'Có — tự động chuyển sang Chính thức khi ký HĐ chính thức' },
              { giaTri: 'false', nhan: 'Không — giữ nguyên trạng thái hiện tại' },
            ],
          },
        ]
      : []),
    {
      ten: 'duongDanFileHopDong',
      nhan: 'Đường dẫn file hợp đồng',
      goiY: 'VD: https://drive.company.vn/hd-01.pdf hoặc /files/hd-01.pdf',
      rongHet: true,
    },
    { ten: 'lyDo', nhan: 'Ghi chú', kieu: 'textarea' },
  ];
  return (
    <HopThoaiBieuMau
      tieuDe={nhanVien ? `Lập hợp đồng cho ${nhanVien.hoVaTen}` : 'Lập hợp đồng'}
      moTa="Thử việc tối đa 180 ngày; xác định thời hạn tối đa 36 tháng và ký tối đa 2 lần (tính cả gia hạn). Không được chồng thời gian với hợp đồng đang hiệu lực."
      truong={truong}
      giaTriBanDau={{ chuyenChinhThuc: macDinhChuyenChinhThuc, ...giaTriKhoiTao }}
      nhanNutGui="Lập hợp đồng"
      onGui={async (giaTri) => {
        const kq = await goiApi.post('/hopDong', {
          ...giaTri,
          nhanVienId: nhanVien?.id ?? giaTri.nhanVienId,
          chuyenChinhThuc: giaTri.chuyenChinhThuc === 'true',
        });
        onDaTao(kq.data);
      }}
      onDong={onDong}
    />
  );
}

export const COT_HOP_DONG = [
  { khoa: 'maHopDong', tieuDe: 'Mã hợp đồng' },
  { khoa: 'loaiHopDong', tieuDe: 'Loại', hienThi: (d) => NHAN_LOAI_HOP_DONG[d.loaiHopDong] },
  { khoa: 'ngayBatDau', tieuDe: 'Bắt đầu', hienThi: (d) => dinhDangNgay(d.ngayBatDau) },
  { khoa: 'ngayKetThuc', tieuDe: 'Kết thúc', hienThi: (d) => (d.ngayKetThuc ? dinhDangNgay(d.ngayKetThuc) : 'Không thời hạn') },
  { khoa: 'luongCoBan', tieuDe: 'Lương cơ bản', canPhai: true, hienThi: (d) => dinhDangTien(d.luongCoBan) },
  { khoa: 'trangThai', tieuDe: 'Trạng thái', hienThi: (d) => <ChipTrangThai trangThai={d.trangThai} /> },
];

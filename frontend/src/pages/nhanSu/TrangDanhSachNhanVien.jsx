import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Download, UserPlus } from 'lucide-react';
import { taiTepTuApi, tenTepTheoNgay } from '../../utils/taiTepBlob';
import goiApi from '../../services/goiApi';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import { locPhongBanTrongPhamVi } from '../../utils/phongBan';
import useMoKhiCoThamSo from '../../hooks/useMoKhiCoThamSo';
import useThongBao from '../../hooks/useThongBao';
import BangDuLieu from '../../components/BangDuLieu';
import ThanhLoc from '../../components/ThanhLoc';
import PhanTrang from '../../components/PhanTrang';
import NutBam from '../../components/NutBam';
import ChipTrangThai from '../../components/ChipTrangThai';
import HopThoai from '../../components/HopThoai';
import HopThoaiBieuMau from '../../components/HopThoaiBieuMau';
import { dinhDangNgay, locThamSo, NHAN_GIOI_TINH, NHAN_TRANG_THAI_LAM_VIEC, thanhLuaChon } from '../../utils/dinhDang';
import ThongBaoLoi from '../../components/ThongBaoLoi';

const COT = [
  { khoa: 'maNhanVien', tieuDe: 'Mã NV' },
  { khoa: 'hoVaTen', tieuDe: 'Họ và tên' },
  { khoa: 'tenPhongBan', tieuDe: 'Phòng ban' },
  { khoa: 'tenChucDanh', tieuDe: 'Chức danh' },
  { khoa: 'soDienThoai', tieuDe: 'Điện thoại' },
  { khoa: 'ngayVaoLam', tieuDe: 'Ngày vào làm', hienThi: (d) => dinhDangNgay(d.ngayVaoLam) },
  { khoa: 'trangThaiLamViec', tieuDe: 'Trạng thái', hienThi: (d) => <ChipTrangThai trangThai={d.trangThaiLamViec} /> },
];

// Vị trí còn trống (đang áp dụng, chưa đủ định biên) cho form thêm nhân viên / điều chuyển
export async function layLuaChonViTri() {
  const kq = await goiApi.get('/chucDanhPhongBan', { params: { trangThai: 'DANG_AP_DUNG' } });
  // Chỉ vị trí còn chỗ, thuộc phòng ban và chức danh đang hoạt động (backend chặn các trường hợp khác bằng 409)
  return kq.data
    .filter(
      (vt) =>
        (vt.conTrong ?? vt.dinhBien - vt.soDangGiu) > 0 &&
        vt.trangThaiPhongBan !== 'NGUNG_HOAT_DONG' &&
        vt.trangThaiChucDanh !== 'NGUNG_HOAT_DONG',
    )
    .map((vt) => ({
      giaTri: vt.id,
      nhan: `${vt.tenChucDanh} - ${vt.tenPhongBan} (còn ${vt.conTrong ?? vt.dinhBien - vt.soDangGiu}/${vt.dinhBien})`,
    }));
}

// Bộ lọc mở sẵn từ đường dẫn: ?phongBanId= (trang Phòng ban), ?trangThaiLamViec= (chuông việc cần chú ý)
function layLocTuDuongDan(thamSo) {
  const pbId = thamSo.get('phongBanId');
  const trangThai = thamSo.get('trangThaiLamViec');
  return {
    ...(pbId && /^\d+$/.test(pbId) ? { phongBanId: pbId } : {}),
    ...(NHAN_TRANG_THAI_LAM_VIEC[trangThai] ? { trangThaiLamViec: trangThai } : {}),
  };
}

function TrangDanhSachNhanVien() {
  const { nguoiDung } = useXacThuc();
  const dieuHuong = useNavigate();
  const [thamSo, setThamSo] = useSearchParams();
  const laHR = nguoiDung.vaiTro.includes('HR');
  const [tuKhoa, setTuKhoa] = useState('');
  const [loc, setLoc] = useState(() => layLocTuDuongDan(thamSo));
  const [trang, setTrang] = useState(1);
  // Bấm chuông khi đang ở sẵn trang này: trang không dựng lại nên áp bộ lọc mới ngay khi đường dẫn đổi
  const [thamSoDaXem, setThamSoDaXem] = useState(thamSo.toString());
  if (thamSo.toString() !== thamSoDaXem) {
    setThamSoDaXem(thamSo.toString());
    const locMoi = layLocTuDuongDan(thamSo);
    if (Object.keys(locMoi).length > 0) {
      setLoc(locMoi);
      setTrang(1);
    }
  }

  useEffect(() => {
    if (thamSo.has('phongBanId') || thamSo.has('trangThaiLamViec')) {
      const moi = new URLSearchParams(thamSo);
      moi.delete('phongBanId');
      moi.delete('trangThaiLamViec');
      setThamSo(moi, { replace: true });
    }
  }, [thamSo, setThamSo]);
  const [ketQua, setKetQua] = useState(null);
  const [loi, setLoi] = useState('');
  const [phongBan, setPhongBan] = useState([]);
  const [viTri, setViTri] = useState(null);
  const [taiKhoanMoi, setTaiKhoanMoi] = useState(null);

  useEffect(() => {
    goiApi
      .get('/phongBan')
      .then((kq) => setPhongBan(locPhongBanTrongPhamVi(kq.data, nguoiDung)))
      .catch(() => {});
  }, [nguoiDung]);

  // Chỉ nhận kết quả của lần tải mới nhất: phản hồi chậm của từ khóa/bộ lọc trước không ghi đè kết quả hiện tại
  const lanTai = useRef(0);
  const tai = useCallback(() => {
    lanTai.current += 1;
    const lanNay = lanTai.current;
    goiApi
      .get('/nhanVien', { params: locThamSo({ tuKhoa, ...loc, trang, kichThuoc: 20 }) })
      .then((kq) => {
        if (lanNay !== lanTai.current) return;
        setKetQua(kq.data);
        setLoi('');
      })
      .catch((e) => {
        if (lanNay === lanTai.current) setLoi(e.message);
      });
  }, [tuKhoa, loc, trang]);

  useEffect(() => {
    const hen = setTimeout(tai, 300);
    return () => clearTimeout(hen);
  }, [tai]);

  const moThem = useCallback(async () => {
    try {
      setViTri(await layLuaChonViTri());
    } catch (e) {
      setLoi(e.message);
    }
  }, []);
  useMoKhiCoThamSo(moThem, laHR);

  // Xuất đúng bộ lọc đang chọn (không gửi trang/kích thước: backend xuất toàn bộ, tối đa 5000 dòng)
  const [dangXuat, setDangXuat] = useState(false);
  // Lỗi xuất tách khỏi lỗi tải danh sách: lần tải danh sách thành công không xóa mất thông báo này
  const { loi: loiXuat, baoLoi: baoLoiXuat } = useThongBao();
  const xuatExcel = async () => {
    setDangXuat(true);
    try {
      await taiTepTuApi('/nhanVien/xuatExcel', locThamSo({ tuKhoa, ...loc }), tenTepTheoNgay('DanhSachNhanVien'));
      baoLoiXuat('');
    } catch (e) {
      baoLoiXuat(e.message);
    } finally {
      setDangXuat(false);
    }
  };

  const boLoc = [
    { khoa: 'phongBanId', nhan: 'Phòng ban', luaChon: phongBan.map((pb) => ({ giaTri: pb.id, nhan: pb.tenPhongBan })) },
    { khoa: 'trangThaiLamViec', nhan: 'Trạng thái', luaChon: thanhLuaChon(NHAN_TRANG_THAI_LAM_VIEC) },
  ];

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Nhân viên</h1>
          <div className="chuPhu">
            {nguoiDung.vaiTro.some((vt) => ['HR', 'giamDoc'].includes(vt)) ? 'Toàn công ty' : 'Phòng ban bạn phụ trách'}
            {' · '}Tổng {ketQua?.phanTrang.tongSo ?? 0} người
          </div>
        </div>
        <div className="hangNutPhai">
          {/* HR, giamDoc, quanLy (phạm vi phòng mình) đều xuất được; backend ẩn cột ngân hàng với quanLy */}
          <NutBam
            bienThe="phu"
            bieuTuong={Download}
            onClick={xuatExcel}
            disabled={dangXuat}
            title="Tải tệp CSV (mở bằng Excel) theo bộ lọc đang chọn"
          >
            {dangXuat ? 'Đang xuất...' : 'Xuất Excel'}
          </NutBam>
          {laHR && (
            <NutBam bieuTuong={UserPlus} onClick={moThem}>
              Thêm nhân viên
            </NutBam>
          )}
        </div>
      </div>

      <ThanhLoc
        tuKhoa={tuKhoa}
        onDoiTuKhoa={(v) => {
          setTuKhoa(v);
          setTrang(1);
        }}
        goiYTim="Mã, họ tên, số điện thoại..."
        boLoc={boLoc}
        giaTriLoc={loc}
        onDoiLoc={(khoa, v) => {
          setLoc((cu) => ({ ...cu, [khoa]: v }));
          setTrang(1);
        }}
        phanPhai={<span />}
      />
      <ThongBaoLoi loi={loi} onThuLai={ketQua === null ? tai : undefined} />
      {loiXuat && <div className="thongBao loi">{loiXuat}</div>}
      <BangDuLieu
        cot={COT}
        duLieu={ketQua?.items ?? []}
        dangTai={ketQua === null && !loi}
        onHanhDong={(d) => dieuHuong(`/nhanSu/danhSach/${d.id}`)}
        thongBaoRong="Không có nhân viên phù hợp"
      />
      <PhanTrang phanTrang={ketQua?.phanTrang} onDoiTrang={setTrang} />

      {viTri && (
        <HopThoaiBieuMau
          tieuDe="Thêm nhân viên"
          moTa="Hệ thống tạo tài khoản với mật khẩu tạm (hết hạn sau 72 giờ kể từ ngày vào làm, tối đa 7 ngày kể từ lúc cấp) và tự động cấp quỹ phép năm."
          truong={[
            { ten: 'hoVaTen', nhan: 'Họ và tên', batBuoc: true, rongHet: true },
            { ten: 'gioiTinh', nhan: 'Giới tính', kieu: 'select', luaChon: thanhLuaChon(NHAN_GIOI_TINH), batBuoc: true },
            { ten: 'ngaySinh', nhan: 'Ngày sinh', kieu: 'date', batBuoc: true },
            { ten: 'chucDanhPhongBanId', nhan: 'Vị trí', kieu: 'select', luaChon: viTri, batBuoc: true, rongHet: true },
            { ten: 'ngayVaoLam', nhan: 'Ngày vào làm', kieu: 'date', batBuoc: true },
            {
              ten: 'trangThaiLamViec',
              nhan: 'Trạng thái',
              kieu: 'select',
              batBuoc: true,
              luaChon: [
                { giaTri: 'THU_VIEC', nhan: 'Thử việc' },
                { giaTri: 'CHINH_THUC', nhan: 'Chính thức' },
              ],
            },
            { ten: 'tenDangNhap', nhan: 'Tên đăng nhập', batBuoc: true },
            { ten: 'email', nhan: 'Email', kieu: 'email', batBuoc: true },
            { ten: 'soDienThoai', nhan: 'Số điện thoại' },
            { ten: 'diaChi', nhan: 'Địa chỉ' },
          ]}
          giaTriBanDau={{ trangThaiLamViec: 'THU_VIEC' }}
          nhanNutGui="Thêm nhân viên"
          onGui={async (giaTri) => {
            const kq = await goiApi.post('/nhanVien', giaTri);
            setViTri(null);
            setTaiKhoanMoi(kq.data);
            tai();
          }}
          onDong={() => setViTri(null)}
        />
      )}

      {taiKhoanMoi && (
        <HopThoai
          tieuDe="Đã thêm nhân viên"
          onDong={() => setTaiKhoanMoi(null)}
          chanTrang={
            <>
              <NutBam bienThe="phu" onClick={() => setTaiKhoanMoi(null)}>
                Đóng
              </NutBam>
              <NutBam bienThe="phu" onClick={() => dieuHuong(`/nhanSu/danhSach/${taiKhoanMoi.nhanVien.id}`)}>
                Xem hồ sơ
              </NutBam>
              <NutBam onClick={() => dieuHuong('/nhanSu/hopDong?tao=1', { state: { nhanVien: taiKhoanMoi.nhanVien } })}>
                Lập hợp đồng ngay
              </NutBam>
            </>
          }
        >
          <p>
            {taiKhoanMoi.nhanVien.maNhanVien} - {taiKhoanMoi.nhanVien.hoVaTen}
            <br />
            Tên đăng nhập: <strong>{taiKhoanMoi.taiKhoan.tenDangNhap}</strong>
          </p>
          <div>Mật khẩu tạm (chỉ hiển thị một lần):</div>
          <div className="matKhauTam">{taiKhoanMoi.taiKhoan.matKhauTam}</div>
          <p className="chuPhu">Hãy bàn giao trực tiếp cho nhân viên. Tiếp theo nên lập hợp đồng trong hồ sơ nhân viên.</p>
        </HopThoai>
      )}
    </div>
  );
}

export default TrangDanhSachNhanVien;

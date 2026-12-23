import { useCallback, useEffect, useRef, useState } from 'react';
import { DatabaseZap, Download, RefreshCw, Trash2, Upload } from 'lucide-react';
import goiApi from '../../services/goiApi';
import useThongBao from '../../hooks/useThongBao';
import useMoKhiCoThamSo from '../../hooks/useMoKhiCoThamSo';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import BangDuLieu from '../../components/BangDuLieu';
import ChipTrangThai from '../../components/ChipTrangThai';
import HopThoai from '../../components/HopThoai';
import HopThoaiBieuMau from '../../components/HopThoaiBieuMau';
import NutBam from '../../components/NutBam';
import PhanTrang from '../../components/PhanTrang';
import { dinhDangThoiGian, locThamSo } from '../../utils/dinhDang';
import ThongBaoLoi from '../../components/ThongBaoLoi';

const DINH_DANG_CHAP_NHAN = '.pdf,.docx,.md';
const KICH_THUOC_TOI_DA = 10 * 1024 * 1024;
// Tải/gửi tệp lâu hơn request JSON thường (goiApi mặc định 10 giây)
const THOI_GIAN_CHO_TEP = 60000;
// Tải lên kèm lập chỉ mục / lập lại chỉ mục: backend chờ ai-service tối đa 120 giây
const THOI_GIAN_CHO_CHI_MUC = 150000;

// soDoanChiMuc: null = không kiểm tra được (ai-service tắt), 0 = chưa lập, n = số đoạn đã lập
function ChiMuc({ soDoan }) {
  if (soDoan === null || soDoan === undefined) return <ChipTrangThai trangThai="KHONG_RO_CHI_MUC" />;
  if (soDoan === 0) return <ChipTrangThai trangThai="CHUA_LAP_CHI_MUC" />;
  return <ChipTrangThai trangThai="DA_LAP_CHI_MUC" nhan={`${soDoan} đoạn`} />;
}

function dinhDangKichThuoc(soByte) {
  if (soByte === null || soByte === undefined) return 'Mất tệp';
  if (soByte < 1024) return `${soByte} B`;
  if (soByte < 1024 * 1024) return `${(soByte / 1024).toFixed(1)} KB`;
  return `${(soByte / 1024 / 1024).toFixed(1)} MB`;
}

// Lỗi của request responseType 'blob' có body là Blob JSON -> đọc lại để lấy thông báo tiếng Việt
async function layThongBaoLoi(loi) {
  if (loi instanceof Blob) {
    try {
      return JSON.parse(await loi.text()).message ?? 'Không tải được tệp';
    } catch {
      return 'Không tải được tệp';
    }
  }
  return loi?.message ?? 'Có lỗi xảy ra';
}

// Tài liệu quy chế: mọi vai trò xem và tải về; HR tải lên, xóa, lập chỉ mục (nguồn tra cứu của Trợ lý AI)
function TrangTaiLieuQuyChe() {
  const { nguoiDung } = useXacThuc();
  const laHR = nguoiDung.vaiTro.includes('HR');
  const [tuKhoa, setTuKhoa] = useState('');
  const [trang, setTrang] = useState(1);
  const [ketQua, setKetQua] = useState(null);
  const [dangTai, setDangTai] = useState(true);
  const [dangThem, setDangThem] = useState(false);
  const [dangCapNhat, setDangCapNhat] = useState(null);
  useMoKhiCoThamSo(
    useCallback(() => setDangThem(true), []),
    laHR && Boolean(nguoiDung.nhanVienId),
  );
  const [dangXoa, setDangXoa] = useState(null);
  const [dangGuiXoa, setDangGuiXoa] = useState(false);
  const [dangLapId, setDangLapId] = useState(null);
  const [dangTaiVeId, setDangTaiVeId] = useState(null);
  // Cảnh báo khi thao tác thành công nhưng ai-service chưa cập nhật được chỉ mục
  const [canhBao, setCanhBao] = useState('');
  const { loi, thongBao, baoLoi, baoThanhCong } = useThongBao();
  const lanTaiRef = useRef(0);

  const tai = useCallback(() => {
    const lan = ++lanTaiRef.current;
    setDangTai(true);
    goiApi
      .get('/taiLieuQuyChe', { params: locThamSo({ tuKhoa, trang, kichThuoc: 20 }) })
      .then((kq) => {
        if (lan !== lanTaiRef.current) return;
        setKetQua(kq.data);
        baoLoi('');
      })
      .catch((e) => {
        if (lan === lanTaiRef.current) baoLoi(e.message);
      })
      .finally(() => {
        if (lan === lanTaiRef.current) setDangTai(false);
      });
  }, [tuKhoa, trang, baoLoi]);

  useEffect(() => {
    const hen = setTimeout(tai, 300);
    return () => clearTimeout(hen);
  }, [tai]);

  const taiVe = async (taiLieu) => {
    if (dangTaiVeId === taiLieu.id) return;
    setDangTaiVeId(taiLieu.id);
    try {
      const blob = await goiApi.get(`/taiLieuQuyChe/${taiLieu.id}/tep`, { responseType: 'blob', timeout: THOI_GIAN_CHO_TEP });
      const url = URL.createObjectURL(blob);
      const the = document.createElement('a');
      the.href = url;
      the.download = `${taiLieu.maTaiLieu}.${taiLieu.loaiTep}`;
      document.body.appendChild(the);
      the.click();
      the.remove();
      // Thu hồi sau khi trình duyệt đã bắt đầu tải (thu hồi ngay có thể làm hỏng lượt tải trên Firefox/Safari)
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      baoLoi(await layThongBaoLoi(e));
    } finally {
      setDangTaiVeId((id) => (id === taiLieu.id ? null : id));
    }
  };

  const lapChiMuc = async (taiLieu) => {
    if (dangLapId !== null) return;
    setDangLapId(taiLieu.id);
    setCanhBao('');
    try {
      const kq = await goiApi.post(`/taiLieuQuyChe/${taiLieu.id}/lapChiMuc`, null, { timeout: THOI_GIAN_CHO_CHI_MUC });
      baoThanhCong(`${taiLieu.maTaiLieu}: ${kq.message}`);
      tai();
    } catch (e) {
      baoLoi(e.message);
    } finally {
      setDangLapId(null);
    }
  };

  const xacNhanXoa = async () => {
    if (!dangXoa || dangGuiXoa) return;
    setDangGuiXoa(true);
    setCanhBao('');
    try {
      const kq = await goiApi.delete(`/taiLieuQuyChe/${dangXoa.id}`);
      baoThanhCong(kq.message);
      setCanhBao(kq.data?.canhBao ?? '');
      setDangXoa(null);
      tai();
    } catch (e) {
      baoLoi(e.message);
      setDangXoa(null);
    } finally {
      setDangGuiXoa(false);
    }
  };

  const cot = [
    { khoa: 'maTaiLieu', tieuDe: 'Mã tài liệu' },
    { khoa: 'tieuDe', tieuDe: 'Tiêu đề' },
    { khoa: 'loaiTep', tieuDe: 'Định dạng', hienThi: (d) => d.loaiTep.toUpperCase() },
    { khoa: 'kichThuocTep', tieuDe: 'Dung lượng', canPhai: true, hienThi: (d) => dinhDangKichThuoc(d.kichThuocTep) },
    { khoa: 'soDoanChiMuc', tieuDe: 'Chỉ mục AI', hienThi: (d) => <ChiMuc soDoan={d.soDoanChiMuc} /> },
    { khoa: 'tenNguoiTaiLen', tieuDe: 'Người tải lên', hienThi: (d) => `${d.tenNguoiTaiLen} (${d.maNguoiTaiLen})` },
    { khoa: 'ngayTao', tieuDe: 'Ngày tải lên', hienThi: (d) => dinhDangThoiGian(d.ngayTao) },
    {
      khoa: 'thaoTac',
      tieuDe: 'Thao tác',
      sapXep: false,
      hienThi: (d) => (
        <div className="hangNutPhai">
          <NutBam
            bienThe="ma"
            bieuTuong={Download}
            onClick={() => taiVe(d)}
            disabled={d.kichThuocTep === null || dangTaiVeId !== null}
            title="Tải về"
          >
            {dangTaiVeId === d.id ? 'Đang tải...' : 'Tải về'}
          </NutBam>
          {/* Rà soát B7 (chủ đích): tải lên/cập nhật ghi nguoiTaiLenId nên cần hồ sơ; lập chỉ mục/xóa không ghi người tải lên */}
          {laHR && Boolean(nguoiDung.nhanVienId) && (
            <NutBam bienThe="ma" bieuTuong={RefreshCw} onClick={() => setDangCapNhat(d)} title="Cập nhật phiên bản tệp mới">
              Cập nhật tệp
            </NutBam>
          )}
          {laHR && (
            <NutBam
              bienThe="ma"
              bieuTuong={DatabaseZap}
              onClick={() => lapChiMuc(d)}
              disabled={d.kichThuocTep === null || dangLapId !== null}
              title="Lập lại chỉ mục cho Trợ lý AI"
            >
              {dangLapId === d.id ? 'Đang lập...' : 'Lập chỉ mục'}
            </NutBam>
          )}
          {laHR && (
            <NutBam bienThe="ma" bieuTuong={Trash2} onClick={() => setDangXoa(d)} title="Xóa tài liệu">
              Xóa
            </NutBam>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Tài liệu quy chế</h1>
          <div className="chuPhu">Nội quy, quy chế công ty dùng làm nguồn tra cứu cho Trợ lý AI</div>
        </div>
        {laHR && Boolean(nguoiDung.nhanVienId) && (
          <NutBam bieuTuong={Upload} onClick={() => setDangThem(true)}>
            Tải lên tài liệu
          </NutBam>
        )}
      </div>
      <div className="thanhLoc">
        <label className="oTimKiem">
          <input
            value={tuKhoa}
            onChange={(e) => {
              setTuKhoa(e.target.value);
              setTrang(1);
            }}
            placeholder="Tìm theo mã hoặc tiêu đề"
          />
        </label>
      </div>
      <ThongBaoLoi loi={loi} onThuLai={ketQua === null ? tai : undefined} />
      {thongBao && <div className="thongBao thanhCong">{thongBao}</div>}
      {canhBao && <div className="thongBao canhBao">{canhBao}</div>}
      {laHR && ketQua && ketQua.chiMucKhaDung === false && (
        <div className="thongBao canhBao">Chưa kết nối được AI service nên không kiểm tra được trạng thái chỉ mục của tài liệu.</div>
      )}
      <BangDuLieu cot={cot} duLieu={ketQua?.items ?? []} dangTai={dangTai} thongBaoRong="Chưa có tài liệu quy chế" />
      <PhanTrang phanTrang={ketQua?.phanTrang} onDoiTrang={setTrang} />

      {dangThem && (
        <HopThoaiBieuMau
          tieuDe="Tải lên tài liệu quy chế"
          moTa="Nên trình bày theo Điều/Khoản (VD: “Điều 3. Thời giờ làm việc”) để Trợ lý AI trích dẫn chính xác."
          truong={[
            { ten: 'maTaiLieu', nhan: 'Mã tài liệu', batBuoc: true, goiY: 'VD: QC-TUYENDUNG', ghiChu: 'Chữ in hoa, số, "-" hoặc "_"' },
            { ten: 'tieuDe', nhan: 'Tiêu đề', batBuoc: true, goiY: 'VD: Quy chế tuyển dụng' },
            {
              ten: 'tep',
              nhan: 'Tệp tài liệu',
              kieu: 'tep',
              chapNhan: DINH_DANG_CHAP_NHAN,
              batBuoc: true,
              ghiChu: '.pdf, .docx hoặc .md, tối đa 10MB',
            },
          ]}
          nhanNutGui="Tải lên"
          onGui={async (giaTri) => {
            if (!giaTri.tep) throw new Error('Vui lòng chọn tệp tài liệu');
            if (giaTri.tep.size > KICH_THUOC_TOI_DA) throw new Error('Tệp vượt quá dung lượng cho phép (tối đa 10MB)');
            const duLieu = new FormData();
            duLieu.append('maTaiLieu', giaTri.maTaiLieu.trim().toUpperCase());
            duLieu.append('tieuDe', giaTri.tieuDe.trim());
            duLieu.append('tep', giaTri.tep);
            const kq = await goiApi.post('/taiLieuQuyChe', duLieu, { timeout: THOI_GIAN_CHO_CHI_MUC });
            setDangThem(false);
            baoThanhCong(kq.message);
            setCanhBao(kq.data?.canhBao ?? '');
            if (trang === 1) tai();
            else setTrang(1);
          }}
          onDong={() => setDangThem(false)}
        />
      )}
      {dangCapNhat && (
        <HopThoaiBieuMau
          tieuDe={`Cập nhật tài liệu ${dangCapNhat.maTaiLieu}`}
          moTa="Tải tệp phiên bản mới để thay thế tệp hiện tại mà vẫn giữ nguyên mã tài liệu. Trợ lý AI sẽ tự động lập lại chỉ mục."
          giaTriBanDau={{ tieuDe: dangCapNhat.tieuDe }}
          truong={[
            { ten: 'tieuDe', nhan: 'Tiêu đề', batBuoc: true },
            {
              ten: 'tep',
              nhan: 'Tệp phiên bản mới',
              kieu: 'tep',
              chapNhan: DINH_DANG_CHAP_NHAN,
              batBuoc: true,
              ghiChu: '.pdf, .docx hoặc .md, tối đa 10MB',
            },
          ]}
          nhanNutGui="Cập nhật"
          onGui={async (giaTri) => {
            if (!giaTri.tep) throw new Error('Vui lòng chọn tệp tài liệu mới');
            if (giaTri.tep.size > KICH_THUOC_TOI_DA) throw new Error('Tệp vượt quá dung lượng cho phép (tối đa 10MB)');
            const duLieu = new FormData();
            duLieu.append('tieuDe', giaTri.tieuDe.trim());
            duLieu.append('tep', giaTri.tep);
            const kq = await goiApi.put(`/taiLieuQuyChe/${dangCapNhat.id}`, duLieu, { timeout: THOI_GIAN_CHO_CHI_MUC });
            setDangCapNhat(null);
            baoThanhCong(kq.message);
            setCanhBao(kq.data?.canhBao ?? '');
            tai();
          }}
          onDong={() => setDangCapNhat(null)}
        />
      )}
      {dangXoa && (
        <HopThoai
          tieuDe="Xóa tài liệu quy chế"
          onDong={dangGuiXoa ? undefined : () => setDangXoa(null)}
          chanTrang={
            <>
              <NutBam bienThe="phu" onClick={() => setDangXoa(null)} disabled={dangGuiXoa}>
                Hủy
              </NutBam>
              <NutBam bienThe="vang" onClick={xacNhanXoa} disabled={dangGuiXoa}>
                {dangGuiXoa ? 'Đang xóa...' : 'Xóa'}
              </NutBam>
            </>
          }
        >
          Xóa tài liệu <strong>{dangXoa.maTaiLieu}</strong> – {dangXoa.tieuDe}? Tệp trên máy chủ cũng bị xóa và Trợ lý AI không còn tra cứu
          được tài liệu này.
        </HopThoai>
      )}
    </div>
  );
}

export default TrangTaiLieuQuyChe;

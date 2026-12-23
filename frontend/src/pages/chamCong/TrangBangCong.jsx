import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Lock, Unlock } from 'lucide-react';
import goiApi from '../../services/goiApi';
import useThongBao from '../../hooks/useThongBao';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import { useViecCanChuYChung } from '../../context/NguCanhViecCanChuY';
import { locPhongBanTrongPhamVi } from '../../utils/phongBan';
import BangDuLieu from '../../components/BangDuLieu';
import ChipTrangThai from '../../components/ChipTrangThai';
import HopThoai from '../../components/HopThoai';
import HopThoaiBieuMau from '../../components/HopThoaiBieuMau';
import NutBam from '../../components/NutBam';
import PhanTrang from '../../components/PhanTrang';
import ThanhLoc from '../../components/ThanhLoc';
import TheThongKe from '../../components/TheThongKe';
import BangCongNgay from '../../components/chamCong/BangCongNgay';
import { ChuThichThoiGian } from '../../components/chamCong/ThanhThoiGianCong';
import { dinhDangThoiGian, locThamSo, thangHienTai } from '../../utils/dinhDang';
import ThongBaoLoi from '../../components/ThongBaoLoi';

// Tổng toàn phạm vi cũ hơn 60 giây thì tính lại kể cả khi chỉ chuyển trang
const TUOI_TOI_DA_TONG = 60_000;

const COT_BANG_CONG = [
  {
    khoa: 'hoVaTen',
    tieuDe: 'Nhân viên',
    hienThi: (d) => (
      <>
        {d.hoVaTen} <span className="chuPhu">{d.maNhanVien}</span>
      </>
    ),
  },
  { khoa: 'tenPhongBan', tieuDe: 'Phòng ban' },
  { khoa: 'soNgayChamCong', tieuDe: 'Ngày công', canPhai: true },
  { khoa: 'tongGioLamThucTe', tieuDe: 'Giờ công', canPhai: true },
  { khoa: 'tongGioLamThem', tieuDe: 'Tăng ca', canPhai: true },
  { khoa: 'soLanDiMuon', tieuDe: 'Đi muộn', canPhai: true },
  { khoa: 'soLanVeSom', tieuDe: 'Về sớm', canPhai: true },
  {
    khoa: 'soNgayThieuCheckOut',
    tieuDe: 'Thiếu check-out',
    canPhai: true,
    hienThi: (d) => (d.soNgayThieuCheckOut ? <ChipTrangThai trangThai="TU_CHOI" nhan={String(d.soNgayThieuCheckOut)} /> : 0),
  },
  {
    khoa: 'soNgayChoDuyetOt',
    tieuDe: 'Chờ duyệt OT',
    canPhai: true,
    hienThi: (d) => (d.soNgayChoDuyetOt ? <ChipTrangThai trangThai="CHO_DUYET" nhan={String(d.soNgayChoDuyetOt)} /> : 0),
  },
  { khoa: 'trangThaiLamViec', tieuDe: 'Trạng thái', hienThi: (d) => <ChipTrangThai trangThai={d.trangThaiLamViec} /> },
];

function HopThoaiCongNhanVien({ nhanVienId, thang, onDong, onDaCapNhat }) {
  const [cong, setCong] = useState(null);
  const [loi, setLoi] = useState('');
  const [thongBao, setThongBao] = useState('');
  const [canhBao, setCanhBao] = useState('');
  const [banGhiXuLy, setBanGhiXuLy] = useState(null); // { loai: 'thieuCheckOut' | 'duyetOt', banGhi }

  const taiChiTiet = useCallback(() => {
    goiApi
      .get(`/chamCong/bangCong/${nhanVienId}`, { params: { thang } })
      .then((kq) => {
        setCong(kq.data);
        setLoi('');
      })
      .catch((e) => setLoi(e.message));
  }, [nhanVienId, thang]);

  useEffect(() => {
    taiChiTiet();
  }, [taiChiTiet]);

  const chonBanGhi = (banGhi) => {
    // Quyền từng dòng do backend tính (không phải của mình, đúng phạm vi, tháng chưa chốt)
    if (banGhi.duocXuLyThieuCheckOut) setBanGhiXuLy({ loai: 'thieuCheckOut', banGhi });
    else if (banGhi.duocDuyetOt) setBanGhiXuLy({ loai: 'duyetOt', banGhi });
  };
  const coViecXuLy = Boolean(cong?.items.some((b) => b.duocXuLyThieuCheckOut || b.duocDuyetOt));

  return (
    <>
      <HopThoai
        tieuDe={cong ? `Công tháng ${thang} · ${cong.nhanVien.hoVaTen} (${cong.nhanVien.maNhanVien})` : 'Công theo ngày'}
        onDong={onDong}
        rong={1000}
      >
        <ThongBaoLoi loi={loi} onThuLai={cong === null ? taiChiTiet : undefined} />
        {thongBao && <div className="thongBao thanhCong">{thongBao}</div>}
        {canhBao && <div className="thongBao canhBao">{canhBao}</div>}
        {cong && (
          <>
            <div className="chuPhu" style={{ marginBottom: 8 }}>
              {cong.tongHop.soNgayChamCong}/{cong.soNgayCongChuan} ngày · {cong.tongHop.tongGioLamThucTe} giờ công · tăng ca{' '}
              {cong.tongHop.tongGioLamThem} giờ
              {coViecXuLy && ' · Bấm vào dòng thiếu check-out hoặc chờ duyệt OT để xử lý'}
            </div>
            <div style={{ marginBottom: 8 }}>
              <ChuThichThoiGian />
            </div>
            <BangCongNgay items={cong.items} onHanhDong={coViecXuLy ? chonBanGhi : undefined} />
          </>
        )}
      </HopThoai>

      {banGhiXuLy?.loai === 'thieuCheckOut' && (
        <HopThoaiBieuMau
          tieuDe={`Xử lý thiếu check-out ngày ${banGhiXuLy.banGhi.ngayChamCong}`}
          moTa="HR chốt giờ ra giúp nhân viên (mặc định 17:00 nếu để trống) hoặc đánh dấu không hợp lệ (0 giờ công) để mở khóa chốt công tháng."
          giaTriBanDau={{ cheDo: 'chotGio', gioRa: '17:00' }}
          truong={[
            {
              ten: 'cheDo',
              nhan: 'Hình thức xử lý',
              kieu: 'select',
              batBuoc: true,
              luaChon: [
                { giaTri: 'chotGio', nhan: 'Chốt giờ ra thay nhân viên' },
                { giaTri: 'khongHopLe', nhan: 'Đánh dấu không hợp lệ (0 giờ công)' },
              ],
            },
            { ten: 'gioRa', nhan: 'Giờ ra (dùng khi chốt giờ ra)', kieu: 'time' },
            { ten: 'lyDo', nhan: 'Lý do xử lý', kieu: 'textarea', batBuoc: true },
          ]}
          nhanNutGui="Xác nhận xử lý"
          onGui={async (giaTri) => {
            const khongHopLe = giaTri.cheDo === 'khongHopLe';
            const payload = khongHopLe
              ? { khongHopLe: true, lyDo: giaTri.lyDo }
              : { gioRa: (giaTri.gioRa || '17:00').trim(), lyDo: giaTri.lyDo };
            const kq = await goiApi.post(`/chamCong/${banGhiXuLy.banGhi.id}/xuLyThieuCheckOut`, payload);
            setBanGhiXuLy(null);
            setCanhBao('');
            setThongBao(kq.message);
            taiChiTiet();
            onDaCapNhat?.();
          }}
          onDong={() => setBanGhiXuLy(null)}
        />
      )}

      {banGhiXuLy?.loai === 'duyetOt' && (
        <HopThoaiBieuMau
          tieuDe={`Duyệt tăng ca ngày ${banGhiXuLy.banGhi.ngayChamCong} (${banGhiXuLy.banGhi.soGioLamThemOT} giờ)`}
          moTa={`Nếu từ chối, giờ OT của ngày này sẽ được đặt về 0 và không tính vào bảng lương (bắt buộc nhập lý do). Tháng này đã duyệt ${cong.tongHop.tongGioLamThemDaDuyet}/${cong.tranLamThemThang} giờ làm thêm.`}
          giaTriBanDau={{ chapNhan: 'true' }}
          truong={[
            {
              ten: 'chapNhan',
              nhan: 'Quyết định',
              kieu: 'select',
              batBuoc: true,
              luaChon: [
                { giaTri: 'true', nhan: 'Duyệt tăng ca (tính lương OT)' },
                { giaTri: 'false', nhan: 'Từ chối tăng ca (đặt OT = 0)' },
              ],
            },
            { ten: 'lyDo', nhan: 'Ghi chú / Lý do', kieu: 'textarea', ghiChu: 'Bắt buộc khi từ chối' },
          ]}
          nhanNutGui="Lưu quyết định"
          onGui={async (giaTri) => {
            const kq = await goiApi.post(`/chamCong/${banGhiXuLy.banGhi.id}/duyetOt`, {
              chapNhan: giaTri.chapNhan === 'true',
              lyDo: giaTri.lyDo,
            });
            setBanGhiXuLy(null);
            setThongBao(kq.data?.canhBao ? '' : kq.message);
            setCanhBao(kq.data?.canhBao ?? '');
            taiChiTiet();
            onDaCapNhat?.();
          }}
          onDong={() => setBanGhiXuLy(null)}
        />
      )}
    </>
  );
}

function HopThoaiChotCong({ thang, onDong, onDaChot }) {
  const [loi, setLoi] = useState('');
  const [dangGui, setDangGui] = useState(false);

  const chot = async () => {
    setDangGui(true);
    setLoi('');
    try {
      const kq = await goiApi.post('/chamCong/chotCong', { thang });
      onDaChot(kq.message);
    } catch (e) {
      setLoi(e.message);
      setDangGui(false);
    }
  };

  return (
    <HopThoai
      tieuDe={`Chốt công tháng ${thang}`}
      onDong={onDong}
      chanTrang={
        <>
          <NutBam bienThe="phu" onClick={onDong}>
            Hủy
          </NutBam>
          <NutBam bienThe="vang" bieuTuong={Lock} disabled={dangGui} onClick={chot}>
            {dangGui ? 'Đang chốt...' : 'Chốt công'}
          </NutBam>
        </>
      }
    >
      {loi && <div className="thongBao loi">{loi}</div>}
      <div className="thongBao canhBao">
        Sau khi chốt, không ai có thể chấm công, gửi hoặc duyệt điều chỉnh công trong tháng {thang}. Bảng công tháng này sẽ dùng để lập bảng
        lương. Thao tác được ghi nhật ký hệ thống.
      </div>
      <div className="chuPhu">
        Trước khi chốt cần xử lý hết yêu cầu điều chỉnh công, đơn nghỉ phép, làm thêm giờ đang chờ duyệt và các ngày thiếu check-out của
        tháng.
      </div>
    </HopThoai>
  );
}

// ?thang=YYYY-MM: chuông "OT chờ duyệt" mở đúng tháng còn việc
function layThangTuDuongDan(thamSo) {
  const thang = thamSo.get('thang');
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(thang ?? '') && thang <= thangHienTai() ? thang : null;
}

// Bảng công tháng: HR, giamDoc toàn công ty; quanLy phòng ban mình phụ trách (lọc ở backend)
function TrangBangCong() {
  const { nguoiDung } = useXacThuc();
  const laHR = nguoiDung.vaiTro.includes('HR');
  const viec = useViecCanChuYChung();
  const [thamSo, setThamSo] = useSearchParams();
  const [thang, setThang] = useState(() => layThangTuDuongDan(thamSo) ?? thangHienTai());
  const [tuKhoa, setTuKhoa] = useState('');
  const [loc, setLoc] = useState({});
  const [trang, setTrang] = useState(1);
  const [phongBan, setPhongBan] = useState([]);
  const [ketQua, setKetQua] = useState(null);
  const { loi, thongBao, baoLoi, baoThanhCong } = useThongBao();
  const [dangXem, setDangXem] = useState(null);
  const [dangChot, setDangChot] = useState(false);
  const [dangMoChot, setDangMoChot] = useState(false);

  // Bấm chuông khi đang ở sẵn trang này: trang không dựng lại nên áp tháng mới ngay khi đường dẫn đổi
  const [thamSoDaXem, setThamSoDaXem] = useState(thamSo.toString());
  if (thamSo.toString() !== thamSoDaXem) {
    setThamSoDaXem(thamSo.toString());
    const thangMoi = layThangTuDuongDan(thamSo);
    if (thangMoi && thangMoi !== thang) {
      setThang(thangMoi);
      setTrang(1);
      setKetQua(null);
      setDangXem(null);
      setDangChot(false);
      setDangMoChot(false);
    }
  }
  useEffect(() => {
    goiApi
      .get('/phongBan')
      .then((kq) => setPhongBan(locPhongBanTrongPhamVi(kq.data, nguoiDung)))
      .catch(() => {});
  }, [nguoiDung]);

  // Chỉ nhận phản hồi của lần gọi mới nhất: đổi tháng nhanh không để số liệu và cờ "đã chốt" của tháng cũ ghi đè
  const lanGoi = useRef(0);
  // Bộ lọc ứng với tổng toàn phạm vi đang hiển thị: chỉ chuyển trang thì không cần tính lại tổng cả tháng (kemTong=0).
  // lamMoiTong = true sau thao tác làm đổi số liệu (xử lý thiếu check-out, duyệt OT, chốt công).
  const khoaTong = useRef(null);
  // Thời điểm tính tổng gần nhất: tổng cũ hơn TUOI_TOI_DA_TONG thì chuyển trang cũng tính lại,
  // để số liệu không đứng yên khi người khác vừa duyệt OT/chốt công (hạn chế 9)
  const thoiDiemTong = useRef(0);
  const tai = useCallback(
    (lamMoiTong = false) => {
      lanGoi.current += 1;
      const lan = lanGoi.current;
      const khoa = JSON.stringify({ thang, tuKhoa, loc });
      const kemTong = lamMoiTong === true || khoaTong.current !== khoa || Date.now() - thoiDiemTong.current > TUOI_TOI_DA_TONG;
      goiApi
        .get('/chamCong/bangCong', {
          params: locThamSo({ thang, tuKhoa, ...loc, trang, kichThuoc: 20, ...(kemTong ? {} : { kemTong: 0 }) }),
        })
        .then((kq) => {
          if (lan !== lanGoi.current) return;
          if (kemTong) {
            khoaTong.current = khoa;
            thoiDiemTong.current = Date.now();
          }
          setKetQua((cu) => (kemTong ? kq.data : { ...kq.data, tongToanBo: cu?.tongToanBo ?? null }));
          baoLoi('');
        })
        .catch((e) => {
          if (lan === lanGoi.current) baoLoi(e.message);
        });
    },
    [thang, tuKhoa, loc, trang, baoLoi],
  );

  // Quay lại tab (người dùng vừa thao tác ở cửa sổ khác) thì tải lại cả tổng nếu tổng đã cũ
  useEffect(() => {
    const khiHien = () => {
      if (document.visibilityState === 'visible' && Date.now() - thoiDiemTong.current > TUOI_TOI_DA_TONG) tai(true);
    };
    document.addEventListener('visibilitychange', khiHien);
    return () => document.removeEventListener('visibilitychange', khiHien);
  }, [tai]);

  // Tháng đang xem ở lần commit trước: biết điều hướng ?thang= có làm đổi tháng hay không
  const thangTruoc = useRef(null); // null ở lần mount: lần tải đầu do effect debounce đảm nhận
  useEffect(() => {
    if (!thamSo.has('thang')) return;
    // Bấm chuông khi đang ở đúng tháng đó (hạn chế CCG 6): tháng không đổi nên effect debounce không chạy -> tải lại cả tổng.
    // Tháng đổi thì effect debounce đã tải tháng mới, không tải trùng.
    if (layThangTuDuongDan(thamSo) === thangTruoc.current) tai(true);
    const moi = new URLSearchParams(thamSo);
    moi.delete('thang');
    setThamSo(moi, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy khi đường dẫn đổi; tai đổi theo bộ lọc
  }, [thamSo, setThamSo]);
  useEffect(() => {
    thangTruoc.current = thang;
  }, [thang]);

  // Chờ người dùng gõ xong mới gọi API; đổi bộ lọc thì bỏ ngay phản hồi đang chờ
  useEffect(() => {
    const hen = setTimeout(tai, 300);
    return () => {
      clearTimeout(hen);
      lanGoi.current += 1;
    };
  }, [tai]);

  const items = ketQua?.items ?? [];
  const tong = (khoa) => Math.round(items.reduce((s, d) => s + d[khoa], 0) * 100) / 100;
  const boLoc = [
    {
      khoa: 'phongBanId',
      nhan: 'Phòng ban',
      luaChon: phongBan.map((pb) => ({ giaTri: String(pb.id), nhan: pb.tenPhongBan })),
    },
  ];
  const thangDaKetThuc = thang < thangHienTai();

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Bảng công tháng</h1>
          <div className="chuPhu">
            {ketQua ? `${ketQua.soNgayCongChuan} ngày công chuẩn · ${ketQua.phanTrang.tongSo} nhân viên` : loi ? '' : 'Đang tải...'}
            {ketQua?.daChot && ` · Đã chốt lúc ${dinhDangThoiGian(ketQua.chot.thoiGianChot)} (${ketQua.chot.nguoiChot ?? '—'})`}
          </div>
        </div>
        <div className="hangNutPhai">
          <label className="truongForm">
            Tháng
            <input
              type="month"
              value={thang}
              max={thangHienTai()}
              onChange={(e) => {
                if (e.target.value) {
                  setThang(e.target.value);
                  setTrang(1);
                  setKetQua(null);
                }
              }}
            />
          </label>
          {laHR && ketQua && !ketQua.daChot && (
            <NutBam
              bienThe="vang"
              bieuTuong={Lock}
              disabled={!thangDaKetThuc}
              title={thangDaKetThuc ? '' : 'Chỉ chốt được tháng đã kết thúc'}
              onClick={() => setDangChot(true)}
            >
              Chốt công tháng
            </NutBam>
          )}
          {ketQua?.daChot && <ChipTrangThai trangThai="DA_DUYET" nhan="Đã chốt công" kieu="chip" />}
          {laHR && ketQua?.daChot && (
            <NutBam bienThe="phu" bieuTuong={Unlock} onClick={() => setDangMoChot(true)}>
              Mở chốt công
            </NutBam>
          )}
        </div>
      </div>

      {thongBao && <div className="thongBao thanhCong">{thongBao}</div>}
      <div className="luoiThe" style={{ marginBottom: 16 }}>
        <TheThongKe
          tieuDe="Tổng giờ công (trang này)"
          giaTri={tong('tongGioLamThucTe')}
          moTa={`Tăng ca ${tong('tongGioLamThem')} giờ`}
          trangThai="thanhCong"
        />
        <TheThongKe
          tieuDe="Lượt đi muộn (toàn phạm vi)"
          giaTri={ketQua?.tongToanBo?.tongDiMuon ?? tong('soLanDiMuon')}
          moTa={`Về sớm ${ketQua?.tongToanBo?.tongVeSom ?? tong('soLanVeSom')} lượt`}
          trangThai={(ketQua?.tongToanBo?.tongDiMuon ?? tong('soLanDiMuon')) ? 'canhBao' : 'thanhCong'}
        />
        <TheThongKe
          tieuDe="Ngày thiếu check-out"
          giaTri={ketQua?.tongToanBo?.tongThieuCheckOut ?? tong('soNgayThieuCheckOut')}
          moTa={(ketQua?.tongToanBo?.tongThieuCheckOut ?? tong('soNgayThieuCheckOut')) ? 'Cần xử lý trước khi chốt công' : 'Không có'}
          trangThai={(ketQua?.tongToanBo?.tongThieuCheckOut ?? tong('soNgayThieuCheckOut')) ? 'loi' : 'thanhCong'}
        />
        <TheThongKe
          tieuDe="Ngày OT chờ duyệt"
          giaTri={ketQua?.tongToanBo?.tongChoDuyetOt ?? tong('soNgayChoDuyetOt')}
          moTa={(ketQua?.tongToanBo?.tongChoDuyetOt ?? tong('soNgayChoDuyetOt')) ? 'Bấm vào nhân viên để duyệt OT' : 'Không có'}
          trangThai={(ketQua?.tongToanBo?.tongChoDuyetOt ?? tong('soNgayChoDuyetOt')) ? 'canhBao' : 'thanhCong'}
        />
      </div>

      <ThanhLoc
        tuKhoa={tuKhoa}
        onDoiTuKhoa={(v) => {
          setTuKhoa(v);
          setTrang(1);
        }}
        goiYTim="Mã hoặc tên nhân viên..."
        boLoc={boLoc}
        giaTriLoc={loc}
        onDoiLoc={(khoa, v) => {
          setLoc((cu) => ({ ...cu, [khoa]: v }));
          setTrang(1);
        }}
        phanPhai={<span />}
      />
      <ThongBaoLoi loi={loi} onThuLai={() => tai(true)} />
      <BangDuLieu
        cot={COT_BANG_CONG}
        khoaDong="nhanVienId"
        duLieu={items}
        onHanhDong={(d) => setDangXem(d.nhanVienId)}
        thongBaoRong="Không có nhân viên phù hợp"
      />
      <PhanTrang phanTrang={ketQua?.phanTrang} onDoiTrang={setTrang} />

      {dangXem && (
        <HopThoaiCongNhanVien
          nhanVienId={dangXem}
          thang={thang}
          onDong={() => setDangXem(null)}
          onDaCapNhat={() => {
            tai(true);
            viec?.taiLai(); // số trên chuông giảm ngay, không đợi lượt tải định kỳ
          }}
        />
      )}
      {dangChot && (
        <HopThoaiChotCong
          thang={thang}
          onDong={() => setDangChot(false)}
          onDaChot={(tb) => {
            setDangChot(false);
            baoThanhCong(tb);
            tai(true);
          }}
        />
      )}
      {dangMoChot && (
        <HopThoaiBieuMau
          tieuDe={`Mở chốt công tháng ${thang}`}
          moTa="Chỉ mở chốt công được khi tháng này chưa có bảng lương. Thao tác được ghi nhật ký hệ thống."
          truong={[{ ten: 'lyDo', nhan: 'Lý do mở chốt công', kieu: 'textarea', batBuoc: true }]}
          nhanNutGui="Xác nhận mở chốt"
          bienTheNut="vang"
          onGui={async (giaTri) => {
            const kq = await goiApi.delete(`/chamCong/chotCong/${thang}`, { data: giaTri });
            setDangMoChot(false);
            baoThanhCong(kq.message);
            tai(true);
          }}
          onDong={() => setDangMoChot(false)}
        />
      )}
    </div>
  );
}

export default TrangBangCong;

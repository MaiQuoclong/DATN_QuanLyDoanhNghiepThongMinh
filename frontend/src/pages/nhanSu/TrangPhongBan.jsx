import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, Plus, Pencil, Power, UserCheck, UserMinus, Users } from 'lucide-react';
import goiApi from '../../services/goiApi';
import { layIdNhanh, locPhongBanTrongPhamVi } from '../../utils/phongBan';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import NutBam from '../../components/NutBam';
import ChipTrangThai from '../../components/ChipTrangThai';
import BangDuLieu from '../../components/BangDuLieu';
import HopThoai from '../../components/HopThoai';
import HopThoaiBieuMau from '../../components/HopThoaiBieuMau';
import HopThoaiXacNhan from '../../components/HopThoaiXacNhan';
import OChonNhanVien from '../../components/OChonNhanVien';
import './TrangPhongBan.css';
import ThongBaoLoi from '../../components/ThongBaoLoi';

function HopThoaiBoNhiem({ chiTiet, nguoiDung, onDong, onDaBoNhiem }) {
  const [nhanVienId, setNhanVienId] = useState('');
  const [kiemNhiem, setKiemNhiem] = useState(false);
  const [loi, setLoi] = useState('');
  const [dangGui, setDangGui] = useState(false);

  const guiBoNhiem = async (e) => {
    e.preventDefault();
    if (!nhanVienId || dangGui) return;
    setDangGui(true);
    setLoi('');
    try {
      const kq = await goiApi.post(`/phongBan/${chiTiet.id}/boNhiem`, { nhanVienId: Number(nhanVienId), kiemNhiem });
      onDaBoNhiem(kq.data?.canhBao);
    } catch (err) {
      setLoi(err.message);
      setDangGui(false);
    }
  };

  return (
    <HopThoai
      tieuDe={`Bổ nhiệm trưởng ${chiTiet.tenPhongBan}`}
      onDong={onDong}
      chanTrang={
        <>
          <NutBam bienThe="phu" onClick={onDong}>
            Hủy
          </NutBam>
          <NutBam type="submit" form="formBoNhiem" disabled={dangGui || !nhanVienId}>
            {dangGui ? 'Đang xử lý...' : 'Bổ nhiệm'}
          </NutBam>
        </>
      }
    >
      <div className="thongBao canhBao">
        Chỉ bổ nhiệm nhân viên đang làm việc và có tài khoản đang hoạt động. Nếu cần bổ nhiệm nhân sự từ phòng ban khác, bật chế độ kiêm
        nhiệm.
      </div>
      {loi && <div className="thongBao loi">{loi}</div>}
      <form id="formBoNhiem" className="bieuMau" onSubmit={guiBoNhiem}>
        <label className="truongForm rongHet" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input
            type="checkbox"
            checked={kiemNhiem}
            onChange={(e) => {
              setKiemNhiem(e.target.checked);
              setNhanVienId('');
            }}
          />
          Bổ nhiệm kiêm nhiệm (chọn nhân viên từ phòng ban khác)
        </label>
        <label className="truongForm rongHet">
          Nhân viên *
          <OChonNhanVien
            value={nhanVienId}
            onChange={(e) => setNhanVienId(e.target.value)}
            batBuoc
            hienThuViec
            loc={{
              ...(kiemNhiem ? {} : { phongBanId: chiTiet.id }),
              trangThai: ['THU_VIEC', 'CHINH_THUC'],
              boQuaIds: [chiTiet.truongBoPhanId, nguoiDung.nhanVienId].filter(Boolean),
            }}
          />
        </label>
      </form>
    </HopThoai>
  );
}

// Dựng cây từ danh sách phẳng theo phongBanChaId
function dungCay(danhSach) {
  const theoCha = new Map();
  danhSach.forEach((pb) => {
    const cha = pb.phongBanChaId ?? 0;
    theoCha.set(cha, [...(theoCha.get(cha) ?? []), pb]);
  });
  const coId = new Set(danhSach.map((pb) => pb.id));
  // Phòng có cha không nằm trong danh sách (bị lọc) cũng hiện ở gốc
  const goc = danhSach.filter((pb) => !pb.phongBanChaId || !coId.has(pb.phongBanChaId));
  return { goc, theoCha };
}

function NutCay({ phongBan, theoCha, dangChon, onChon, capDo = 0 }) {
  const [mo, setMo] = useState(true);
  const con = theoCha.get(phongBan.id) ?? [];
  return (
    <>
      <button
        type="button"
        className={`nutCay ${dangChon === phongBan.id ? 'dangChon' : ''}`}
        style={{ paddingLeft: 8 + capDo * 18 }}
        onClick={() => onChon(phongBan.id)}
      >
        <span
          className="muiTen"
          onClick={(e) => {
            e.stopPropagation();
            setMo(!mo);
          }}
        >
          {con.length > 0 && (mo ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
        </span>
        <span className="tenNut">{phongBan.tenPhongBan}</span>
        {phongBan.trangThai !== 'DANG_HOAT_DONG' && <ChipTrangThai trangThai={phongBan.trangThai} />}
        <span className="chuPhu" title={`Tổng quân số: ${phongBan.tongQuanSo ?? phongBan.soNhanVien} nhân viên`}>
          {phongBan.tongQuanSo ?? phongBan.soNhanVien} NV
        </span>
      </button>
      {mo && con.map((c) => <NutCay key={c.id} phongBan={c} theoCha={theoCha} dangChon={dangChon} onChon={onChon} capDo={capDo + 1} />)}
    </>
  );
}

function TrangPhongBan() {
  const { nguoiDung } = useXacThuc();
  const dieuHuong = useNavigate();
  const laHR = nguoiDung.vaiTro.includes('HR');
  const laGiamDoc = nguoiDung.vaiTro.includes('giamDoc');
  const laQuanLy = nguoiDung.vaiTro.includes('quanLy');
  const [danhSach, setDanhSach] = useState([]);
  const [chucDanh, setChucDanh] = useState([]);
  const [dangChon, setDangChon] = useState(null);
  const [chiTiet, setChiTiet] = useState(null);
  const [loi, setLoi] = useState('');
  const [canhBao, setCanhBao] = useState(''); // cảnh báo từ backend sau khi bổ nhiệm (người đang thử việc)
  const [dangGui, setDangGui] = useState(false);
  const [thaoTac, setThaoTac] = useState(null); // { loai, duLieu }
  const [tab, setTab] = useState('phongBan');

  const taiDanhSach = useCallback(() => {
    goiApi
      .get('/phongBan')
      .then((kq) => {
        setDanhSach(kq.data);
        setLoi('');
        setDangChon((cu) => cu ?? kq.data[0]?.id ?? null);
      })
      .catch((e) => setLoi(e.message));
    goiApi
      .get('/chucDanh')
      .then((kq) => setChucDanh(kq.data))
      .catch(() => {});
  }, []);
  useEffect(taiDanhSach, [taiDanhSach]);

  const taiChiTiet = useCallback(() => {
    if (!dangChon) return;
    goiApi
      .get(`/phongBan/${dangChon}`)
      .then((kq) => {
        setChiTiet(kq.data);
        setLoi('');
      })
      .catch((e) => {
        // Bỏ chi tiết phòng cũ để không hiện nhầm phòng, và để có nút Thử lại
        setChiTiet(null);
        setLoi(e.message);
      });
  }, [dangChon]);
  useEffect(taiChiTiet, [taiChiTiet]);

  const { goc, theoCha } = useMemo(() => dungCay(danhSach), [danhSach]);
  const luaChonPhongBan = danhSach
    .filter((pb) => pb.trangThai === 'DANG_HOAT_DONG')
    .map((pb) => ({ giaTri: pb.id, nhan: `${pb.tenPhongBan} (${pb.maPhongBan})` }));
  const luaChonChucDanh = chucDanh.filter((cd) => cd.trangThai === 'DANG_HOAT_DONG').map((cd) => ({ giaTri: cd.id, nhan: cd.tenChucDanh }));
  const idKhongLamCha = thaoTac?.loai === 'suaPhongBan' && chiTiet ? layIdNhanh([chiTiet.id], danhSach) : new Set();

  const chonPhongBan = (id) => {
    setCanhBao(''); // cảnh báo bổ nhiệm chỉ thuộc phòng ban vừa thao tác
    setDangChon(id);
  };
  const xong = (canhBaoMoi) => {
    setThaoTac(null);
    setCanhBao(canhBaoMoi ?? '');
    taiDanhSach();
    taiChiTiet();
  };
  const gui = (phuongThuc, duongDan) => async (giaTri) => {
    await goiApi[phuongThuc](duongDan, giaTri);
    xong();
  };
  const doiTrangThai = async (duongDan, trangThai) => {
    if (dangGui) return;
    setDangGui(true);
    try {
      setLoi('');
      await goiApi.post(duongDan, { trangThai });
      xong();
    } catch (e) {
      setLoi(e.message);
    } finally {
      setDangGui(false);
    }
  };

  const moBoNhiem = () => setThaoTac({ loai: 'boNhiem' });

  const phongBanTrongPhamVi = useMemo(() => new Set(locPhongBanTrongPhamVi(danhSach, nguoiDung).map((pb) => pb.id)), [danhSach, nguoiDung]);
  const xemDinhBien = laHR || laGiamDoc || Boolean(chiTiet?.viTri?.some((v) => v.dinhBien !== undefined));
  const duocXemNhanVien = laHR || laGiamDoc || (laQuanLy && Boolean(chiTiet) && phongBanTrongPhamVi.has(chiTiet.id));
  const cotViTri = [
    { khoa: 'tenChucDanh', tieuDe: 'Chức danh' },
    { khoa: 'capBac', tieuDe: 'Cấp bậc' },
    ...(xemDinhBien
      ? [
          { khoa: 'soDangGiu', tieuDe: 'Đang giữ', canPhai: true, hienThi: (d) => `${d.soDangGiu}/${d.dinhBien}` },
          { khoa: 'ghiChu', tieuDe: 'Ghi chú', hienThi: (d) => d.ghiChu || '—' },
        ]
      : []),
    { khoa: 'trangThai', tieuDe: 'Trạng thái', hienThi: (d) => <ChipTrangThai trangThai={d.trangThai} /> },
  ];

  const cotChucDanh = [
    { khoa: 'maChucDanh', tieuDe: 'Mã' },
    { khoa: 'tenChucDanh', tieuDe: 'Tên chức danh' },
    { khoa: 'capBac', tieuDe: 'Cấp bậc' },
    { khoa: 'trangThai', tieuDe: 'Trạng thái', hienThi: (d) => <ChipTrangThai trangThai={d.trangThai} /> },
  ];

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Cơ cấu tổ chức</h1>
          <div className="chuPhu">
            {danhSach.length} phòng ban · {chucDanh.length} chức danh
          </div>
        </div>
        {laHR && (
          <div className="hangNutPhai">
            <NutBam bieuTuong={Plus} onClick={() => setThaoTac({ loai: 'themPhongBan' })}>
              Thêm phòng ban
            </NutBam>
            <NutBam bienThe="phu" bieuTuong={Plus} onClick={() => setThaoTac({ loai: 'themChucDanh' })}>
              Thêm chức danh
            </NutBam>
          </div>
        )}
      </div>
      <ThongBaoLoi loi={loi} onThuLai={danhSach.length === 0 ? taiDanhSach : chiTiet === null ? taiChiTiet : undefined} />
      {canhBao && <div className="thongBao canhBao">{canhBao}</div>}

      {(laHR || laGiamDoc) && (
        <div className="tabGachChan">
          <button type="button" className={tab === 'phongBan' ? 'dangChon' : ''} onClick={() => setTab('phongBan')}>
            Sơ đồ phòng ban
          </button>
          <button type="button" className={tab === 'chucDanh' ? 'dangChon' : ''} onClick={() => setTab('chucDanh')}>
            Danh mục chức danh
          </button>
        </div>
      )}

      {tab === 'chucDanh' && (
        <BangDuLieu
          cot={cotChucDanh}
          duLieu={chucDanh}
          onHanhDong={laHR ? (d) => setThaoTac({ loai: 'suaChucDanh', duLieu: d }) : undefined}
        />
      )}

      {tab === 'phongBan' && (
        <div className="boCucPhongBan">
          <div className="the cayPhongBan">
            {goc.map((pb) => (
              <NutCay key={pb.id} phongBan={pb} theoCha={theoCha} dangChon={dangChon} onChon={chonPhongBan} />
            ))}
          </div>

          {chiTiet && (
            <div>
              <div className="the theNoiDung">
                <div className="dauThe">
                  <div>
                    <h3>
                      {chiTiet.tenPhongBan} <span className="chuPhu">({chiTiet.maPhongBan})</span>
                    </h3>
                    <ChipTrangThai trangThai={chiTiet.trangThai} />
                  </div>
                  <div className="hangNutPhai">
                    {duocXemNhanVien && (
                      <NutBam bienThe="phu" bieuTuong={Users} onClick={() => dieuHuong(`/nhanSu/danhSach?phongBanId=${chiTiet.id}`)}>
                        Xem nhân viên
                      </NutBam>
                    )}
                    {laHR && (
                      <>
                        <NutBam bienThe="phu" bieuTuong={Pencil} onClick={() => setThaoTac({ loai: 'suaPhongBan' })}>
                          Sửa
                        </NutBam>
                        <NutBam
                          bienThe="phu"
                          bieuTuong={Power}
                          disabled={dangGui}
                          onClick={() => {
                            const seNgung = chiTiet.trangThai === 'DANG_HOAT_DONG';
                            if (seNgung) {
                              setThaoTac({ loai: 'xacNhanNgung' });
                              return;
                            }
                            doiTrangThai(`/phongBan/${chiTiet.id}/doiTrangThai`, 'DANG_HOAT_DONG');
                          }}
                        >
                          {chiTiet.trangThai === 'DANG_HOAT_DONG' ? 'Ngừng hoạt động' : 'Kích hoạt'}
                        </NutBam>
                      </>
                    )}
                    {laGiamDoc && chiTiet.trangThai === 'DANG_HOAT_DONG' && (
                      <NutBam bienThe="phu" bieuTuong={UserCheck} onClick={moBoNhiem}>
                        Bổ nhiệm trưởng
                      </NutBam>
                    )}
                    {laGiamDoc && chiTiet.truongBoPhanId && chiTiet.truongBoPhanId !== nguoiDung.nhanVienId && (
                      <NutBam bienThe="phu" bieuTuong={UserMinus} onClick={() => setThaoTac({ loai: 'xacNhanMienNhiem' })}>
                        Miễn nhiệm
                      </NutBam>
                    )}
                  </div>
                </div>
                <div className="luoiThongTin">
                  <div className="oThongTin">
                    <span>Trưởng bộ phận</span>
                    <strong>{chiTiet.tenTruongBoPhan ? `${chiTiet.tenTruongBoPhan} (${chiTiet.maTruongBoPhan})` : 'Chưa bổ nhiệm'}</strong>
                  </div>
                  <div className="oThongTin">
                    <span>Phòng ban cha</span>
                    <strong>{danhSach.find((pb) => pb.id === chiTiet.phongBanChaId)?.tenPhongBan ?? '— (gốc)'}</strong>
                  </div>
                  <div className="oThongTin">
                    <span>Quân số trực tiếp</span>
                    <strong>{chiTiet.soNhanVien}</strong>
                  </div>
                  <div className="oThongTin">
                    <span>Tổng quân số (cả phòng con)</span>
                    <strong>{chiTiet.tongQuanSo}</strong>
                  </div>
                </div>
              </div>

              <div className="dauThe">
                <h3>Vị trí trong phòng ban</h3>
                {laHR && chiTiet.trangThai === 'DANG_HOAT_DONG' && (
                  <NutBam bienThe="phu" bieuTuong={Plus} onClick={() => setThaoTac({ loai: 'themViTri' })}>
                    Thêm vị trí
                  </NutBam>
                )}
              </div>
              <BangDuLieu
                cot={cotViTri}
                duLieu={chiTiet.viTri}
                onHanhDong={laHR ? (d) => setThaoTac({ loai: 'suaViTri', duLieu: d }) : undefined}
                thongBaoRong="Chưa có vị trí nào"
              />
            </div>
          )}
        </div>
      )}

      {thaoTac?.loai === 'xacNhanNgung' && chiTiet && (
        <HopThoaiXacNhan
          tieuDe="Ngừng hoạt động phòng ban"
          noiDung={`Ngừng hoạt động phòng ban "${chiTiet.tenPhongBan}"? Toàn bộ vị trí đang áp dụng trong phòng ban này sẽ tự động chuyển sang ngừng áp dụng. Nếu kích hoạt lại phòng ban sau này, các vị trí vẫn ở trạng thái ngừng và cần kích hoạt lại từng vị trí trước khi thêm hoặc điều chuyển nhân viên vào.`}
          nhanXacNhan="Ngừng hoạt động"
          onXacNhan={async () => {
            await doiTrangThai(`/phongBan/${chiTiet.id}/doiTrangThai`, 'NGUNG_HOAT_DONG');
            setThaoTac(null);
          }}
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac?.loai === 'xacNhanMienNhiem' && chiTiet && (
        <HopThoaiXacNhan
          tieuDe="Miễn nhiệm trưởng bộ phận"
          noiDung={`Miễn nhiệm trưởng bộ phận ${chiTiet.tenTruongBoPhan ?? ''} của ${chiTiet.tenPhongBan}?`}
          nhanXacNhan="Miễn nhiệm"
          onXacNhan={async () => {
            try {
              await goiApi.post(`/phongBan/${chiTiet.id}/mienNhiem`);
              xong();
            } catch (e) {
              // Rà soát B2: đóng hộp xác nhận để thông báo lỗi của trang không bị che
              setThaoTac(null);
              setLoi(e.message);
            }
          }}
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac?.loai === 'themPhongBan' && (
        <HopThoaiBieuMau
          tieuDe="Thêm phòng ban"
          truong={[
            { ten: 'maPhongBan', nhan: 'Mã phòng ban', batBuoc: true, goiY: 'VD: PKD', ghiChu: 'Chữ in hoa, số, gạch ngang' },
            { ten: 'tenPhongBan', nhan: 'Tên phòng ban', batBuoc: true },
            { ten: 'phongBanChaId', nhan: 'Phòng ban cha', kieu: 'select', luaChon: luaChonPhongBan, rongHet: true },
          ]}
          giaTriBanDau={{ phongBanChaId: luaChonPhongBan.some((lc) => lc.giaTri === dangChon) ? dangChon : '' }}
          onGui={(g) => gui('post', '/phongBan')({ ...g, phongBanChaId: g.phongBanChaId || undefined })}
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac?.loai === 'suaPhongBan' && (
        <HopThoaiBieuMau
          tieuDe={`Sửa ${chiTiet.tenPhongBan}`}
          truong={[
            { ten: 'tenPhongBan', nhan: 'Tên phòng ban', batBuoc: true, rongHet: true },
            {
              ten: 'phongBanChaId',
              nhan: 'Phòng ban cha (bỏ trống = gốc)',
              kieu: 'select',
              rongHet: true,
              luaChon: luaChonPhongBan.filter((lc) => !idKhongLamCha.has(lc.giaTri)),
            },
          ]}
          giaTriBanDau={chiTiet}
          onGui={(g) =>
            gui(
              'patch',
              `/phongBan/${chiTiet.id}`,
            )({
              tenPhongBan: g.tenPhongBan,
              // Không gửi lại phòng cha khi không đổi (phòng cha cũ có thể đã ngừng, không có trong lựa chọn)
              ...(Number(g.phongBanChaId || 0) !== Number(chiTiet.phongBanChaId || 0) && { phongBanChaId: g.phongBanChaId || null }),
            })
          }
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac?.loai === 'boNhiem' && (
        <HopThoaiBoNhiem chiTiet={chiTiet} nguoiDung={nguoiDung} onDong={() => setThaoTac(null)} onDaBoNhiem={xong} />
      )}
      {thaoTac?.loai === 'themViTri' && (
        <HopThoaiBieuMau
          tieuDe={`Thêm vị trí vào ${chiTiet.tenPhongBan}`}
          truong={[
            { ten: 'chucDanhId', nhan: 'Chức danh', kieu: 'select', luaChon: luaChonChucDanh, batBuoc: true },
            { ten: 'dinhBien', nhan: 'Định biên (người)', kieu: 'number', batBuoc: true },
            { ten: 'ghiChu', nhan: 'Ghi chú', kieu: 'textarea' },
          ]}
          onGui={(g) => gui('post', '/chucDanhPhongBan')({ ...g, phongBanId: chiTiet.id, dinhBien: Number(g.dinhBien) })}
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac?.loai === 'suaViTri' && (
        <HopThoaiBieuMau
          tieuDe={`Vị trí ${thaoTac.duLieu.tenChucDanh}`}
          moTa={`Đang có ${thaoTac.duLieu.soDangGiu} người giữ vị trí này. Định biên không được nhỏ hơn số này.`}
          truong={[
            { ten: 'dinhBien', nhan: 'Định biên (người)', kieu: 'number', batBuoc: true },
            {
              ten: 'trangThai',
              nhan: 'Trạng thái',
              kieu: 'select',
              batBuoc: true,
              luaChon: [
                { giaTri: 'DANG_AP_DUNG', nhan: 'Đang áp dụng' },
                { giaTri: 'NGUNG_AP_DUNG', nhan: 'Ngừng áp dụng' },
              ],
            },
            { ten: 'ghiChu', nhan: 'Ghi chú', kieu: 'textarea' },
          ]}
          giaTriBanDau={thaoTac.duLieu}
          onGui={async (g) => {
            const vt = thaoTac.duLieu;
            // Một lời gọi duy nhất: backend sửa thông tin + trạng thái trong cùng transaction
            const thayDoi = {
              ...(Number(g.dinhBien) !== vt.dinhBien && { dinhBien: Number(g.dinhBien) }),
              ...(g.ghiChu !== (vt.ghiChu ?? '') && { ghiChu: g.ghiChu }),
              ...(g.trangThai !== vt.trangThai && { trangThai: g.trangThai }),
            };
            if (Object.keys(thayDoi).length) await goiApi.patch(`/chucDanhPhongBan/${vt.id}`, thayDoi);
            xong();
          }}
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac?.loai === 'themChucDanh' && (
        <HopThoaiBieuMau
          tieuDe="Thêm chức danh"
          truong={[
            { ten: 'maChucDanh', nhan: 'Mã chức danh', batBuoc: true, goiY: 'VD: KT' },
            { ten: 'tenChucDanh', nhan: 'Tên chức danh', batBuoc: true },
            { ten: 'capBac', nhan: 'Cấp bậc', batBuoc: true, rongHet: true, goiY: 'VD: Chuyên viên' },
          ]}
          onGui={gui('post', '/chucDanh')}
          onDong={() => setThaoTac(null)}
        />
      )}
      {thaoTac?.loai === 'suaChucDanh' && (
        <HopThoaiBieuMau
          tieuDe={`Chức danh ${thaoTac.duLieu.maChucDanh}`}
          truong={[
            { ten: 'tenChucDanh', nhan: 'Tên chức danh', batBuoc: true },
            { ten: 'capBac', nhan: 'Cấp bậc', batBuoc: true },
            {
              ten: 'trangThai',
              nhan: 'Trạng thái',
              kieu: 'select',
              batBuoc: true,
              rongHet: true,
              luaChon: [
                { giaTri: 'DANG_HOAT_DONG', nhan: 'Hoạt động' },
                { giaTri: 'NGUNG_HOAT_DONG', nhan: 'Ngừng hoạt động' },
              ],
            },
          ]}
          giaTriBanDau={thaoTac.duLieu}
          onGui={async (g) => {
            const cd = thaoTac.duLieu;
            const thayDoi = {
              ...(g.tenChucDanh !== cd.tenChucDanh && { tenChucDanh: g.tenChucDanh }),
              ...(g.capBac !== cd.capBac && { capBac: g.capBac }),
              ...(g.trangThai !== cd.trangThai && { trangThai: g.trangThai }),
            };
            if (Object.keys(thayDoi).length) await goiApi.patch(`/chucDanh/${cd.id}`, thayDoi);
            xong();
          }}
          onDong={() => setThaoTac(null)}
        />
      )}
    </div>
  );
}

export default TrangPhongBan;

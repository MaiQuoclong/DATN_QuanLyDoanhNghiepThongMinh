import { useCallback, useEffect, useState } from 'react';
import { Lock, Unlock, ShieldCheck, KeyRound, Plus, Mail } from 'lucide-react';
import goiApi from '../../services/goiApi';
import { useXacThuc } from '../../context/NguCanhXacThuc';
import useMoKhiCoThamSo from '../../hooks/useMoKhiCoThamSo';
import { NHAN_VAI_TRO } from '../../config/danhSachMenu';
import BangDuLieu from '../../components/BangDuLieu';
import ThanhLoc from '../../components/ThanhLoc';
import PhanTrang from '../../components/PhanTrang';
import NutBam from '../../components/NutBam';
import ChipTrangThai from '../../components/ChipTrangThai';
import HopThoai from '../../components/HopThoai';
import HopThoaiBieuMau from '../../components/HopThoaiBieuMau';
import { dinhDangThoiGian, locThamSo, thanhLuaChon } from '../../utils/dinhDang';
import ThongBaoLoi from '../../components/ThongBaoLoi';

const DS_VAI_TRO = ['Admin', 'giamDoc', 'quanLy', 'HR', 'nhanVien'];

const COT = [
  { khoa: 'tenDangNhap', tieuDe: 'Tên đăng nhập' },
  {
    khoa: 'hoVaTen',
    tieuDe: 'Nhân viên',
    hienThi: (d) =>
      d.hoVaTen ? (
        <>
          {d.hoVaTen} <span className="chuPhu">{d.maNhanVien}</span>
        </>
      ) : (
        '—'
      ),
  },
  { khoa: 'email', tieuDe: 'Email' },
  { khoa: 'vaiTro', tieuDe: 'Vai trò', sapXep: false, hienThi: (d) => d.vaiTro.map((vt) => NHAN_VAI_TRO[vt] ?? vt).join(', ') },
  { khoa: 'lanDangNhapCuoi', tieuDe: 'Đăng nhập cuối', hienThi: (d) => dinhDangThoiGian(d.lanDangNhapCuoi) },
  { khoa: 'trangThai', tieuDe: 'Trạng thái', hienThi: (d) => <ChipTrangThai trangThai={d.trangThai} /> },
];

// Hộp thoại phân quyền: tick các vai trò, gửi PUT thay toàn bộ
function HopThoaiVaiTro({ taiKhoan, onDong, onXong }) {
  const [chon, setChon] = useState(taiKhoan.vaiTro);
  const [loi, setLoi] = useState('');
  const [dangGui, setDangGui] = useState(false);
  const doi = (vt) => setChon((cu) => (cu.includes(vt) ? cu.filter((x) => x !== vt) : [...cu, vt]));
  const luu = async () => {
    if (dangGui) return;
    setDangGui(true);
    try {
      await goiApi.put(`/nguoiDung/${taiKhoan.nguoiDungId}/vaiTro`, { vaiTro: chon });
      onXong();
    } catch (e) {
      setLoi(e.message);
      setDangGui(false);
    }
  };
  return (
    <HopThoai
      tieuDe={`Phân quyền ${taiKhoan.tenDangNhap}`}
      onDong={onDong}
      chanTrang={
        <>
          <NutBam bienThe="phu" onClick={onDong}>
            Hủy
          </NutBam>
          <NutBam disabled={dangGui} onClick={luu}>
            {dangGui ? 'Đang lưu...' : 'Lưu'}
          </NutBam>
        </>
      }
    >
      {loi && <div className="thongBao loi">{loi}</div>}
      <div className="danhSachChon">
        {DS_VAI_TRO.map((vt) => {
          const camGanDocLap = !taiKhoan.nhanVienId && ['giamDoc', 'HR'].includes(vt) && !taiKhoan.vaiTro.includes(vt);
          return (
            <label key={vt} title={camGanDocLap ? 'Tài khoản độc lập chưa có hồ sơ nhân viên không được gán vai trò này' : undefined}>
              <input type="checkbox" checked={chon.includes(vt)} disabled={camGanDocLap} onChange={() => doi(vt)} />
              {NHAN_VAI_TRO[vt]}
            </label>
          );
        })}
      </div>
      <p className="chuPhu">
        Tài khoản có hồ sơ nhân viên luôn giữ vai trò Nhân viên. Quản lý gắn với trưởng bộ phận do Giám đốc bổ nhiệm. Tài khoản độc lập
        không được gán mới vai trò Giám đốc hoặc Nhân sự.
      </p>
    </HopThoai>
  );
}

function HopThoaiTaoTaiKhoan({ onDong, onDaTao }) {
  const [tenDangNhap, setTenDangNhap] = useState('');
  const [email, setEmail] = useState('');
  const [vaiTro, setVaiTro] = useState(['Admin']);
  const [loi, setLoi] = useState('');
  const [dangGui, setDangGui] = useState(false);
  const [ketQuaTao, setKetQuaTao] = useState(null);

  const doiVaiTro = (vt) => setVaiTro((cu) => (cu.includes(vt) ? cu.filter((x) => x !== vt) : [...cu, vt]));

  const luu = async (e) => {
    e.preventDefault();
    if (dangGui) return;
    setDangGui(true);
    setLoi('');
    try {
      const kq = await goiApi.post('/nguoiDung', { tenDangNhap, email, vaiTro });
      setKetQuaTao(kq.data);
      onDaTao();
    } catch (err) {
      setLoi(err.message);
      setDangGui(false);
    }
  };

  return (
    <HopThoai
      tieuDe="Tạo tài khoản độc lập"
      onDong={onDong}
      chanTrang={
        ketQuaTao ? (
          <NutBam onClick={onDong}>Xong</NutBam>
        ) : (
          <>
            <NutBam bienThe="phu" onClick={onDong}>
              Hủy
            </NutBam>
            <NutBam type="submit" form="formTaoTaiKhoan" disabled={dangGui || vaiTro.length === 0}>
              {dangGui ? 'Đang tạo...' : 'Tạo tài khoản'}
            </NutBam>
          </>
        )
      }
    >
      {ketQuaTao ? (
        <>
          <div>
            Đã tạo tài khoản <strong>{ketQuaTao.taiKhoan.tenDangNhap}</strong>. Mật khẩu tạm (chỉ hiển thị một lần, hết hạn sau 24 giờ):
          </div>
          <div className="matKhauTam">{ketQuaTao.matKhauTam}</div>
        </>
      ) : (
        <>
          {loi && <div className="thongBao loi">{loi}</div>}
          <form id="formTaoTaiKhoan" className="bieuMau" onSubmit={luu}>
            <label className="truongForm rongHet">
              Tên đăng nhập *
              <input value={tenDangNhap} onChange={(e) => setTenDangNhap(e.target.value)} required placeholder="VD: admin_kythuat" />
            </label>
            <label className="truongForm rongHet">
              Email *
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="VD: admin@congty.vn" />
            </label>
            <div className="truongForm rongHet">
              Vai trò *
              <div className="danhSachChon">
                {DS_VAI_TRO.filter((vt) => vt !== 'giamDoc' && vt !== 'HR').map((vt) => (
                  <label key={vt}>
                    <input type="checkbox" checked={vaiTro.includes(vt)} onChange={() => doiVaiTro(vt)} />
                    {NHAN_VAI_TRO[vt]}
                  </label>
                ))}
              </div>
              <small className="chuPhu" style={{ marginTop: 4 }}>
                Tài khoản độc lập dùng cho quản trị kỹ thuật. Để cấp vai trò Giám đốc hoặc Nhân sự (xem lương/hợp đồng), hãy tạo hồ sơ từ
                trang Nhân viên rồi phân quyền theo nguyên tắc tách bạch nhiệm vụ.
              </small>
            </div>
          </form>
        </>
      )}
    </HopThoai>
  );
}

function TrangTaiKhoan() {
  const { nguoiDung } = useXacThuc();
  const [tuKhoa, setTuKhoa] = useState('');
  const [loc, setLoc] = useState({});
  const [trang, setTrang] = useState(1);
  const [ketQua, setKetQua] = useState(null);
  const [loi, setLoi] = useState('');
  const [dangChon, setDangChon] = useState(null);
  const [thaoTac, setThaoTac] = useState(null);
  const [matKhauTam, setMatKhauTam] = useState(null);
  const [dangCapMatKhau, setDangCapMatKhau] = useState(false);

  const moTaoMoi = useCallback(() => setThaoTac('taoMoi'), []);
  useMoKhiCoThamSo('tao', moTaoMoi);

  const tai = useCallback(() => {
    goiApi
      .get('/nguoiDung', { params: locThamSo({ tuKhoa, ...loc, trang, kichThuoc: 20 }) })
      .then((kq) => {
        setKetQua(kq.data);
        setLoi('');
      })
      .catch((e) => setLoi(e.message));
  }, [tuKhoa, loc, trang]);

  useEffect(() => {
    const hen = setTimeout(tai, 300);
    return () => clearTimeout(hen);
  }, [tai]);

  const dong = () => {
    setThaoTac(null);
    setDangChon(null);
    setMatKhauTam(null);
  };
  const xong = () => {
    dong();
    tai();
  };
  const laMinh = dangChon?.nguoiDungId === nguoiDung.nguoiDungId;

  const capMatKhau = async () => {
    if (dangCapMatKhau) return;
    setDangCapMatKhau(true);
    try {
      const kq = await goiApi.post(`/nguoiDung/${dangChon.nguoiDungId}/datLaiMatKhau`);
      setMatKhauTam(kq.data.matKhauTam);
      tai();
    } catch (e) {
      setLoi(e.message);
      dong();
    } finally {
      setDangCapMatKhau(false);
    }
  };

  return (
    <div>
      <div className="dauTrangNghiepVu">
        <div>
          <h1 className="tieuDeTrang">Tài khoản người dùng</h1>
          <div className="chuPhu">Tổng {ketQua?.phanTrang.tongSo ?? 0} tài khoản</div>
        </div>
        <div className="hangNutPhai">
          <NutBam bieuTuong={Plus} onClick={() => setThaoTac('taoMoi')}>
            Tạo tài khoản
          </NutBam>
        </div>
      </div>
      <ThanhLoc
        tuKhoa={tuKhoa}
        onDoiTuKhoa={(v) => {
          setTuKhoa(v);
          setTrang(1);
        }}
        goiYTim="Tên đăng nhập, email, họ tên..."
        boLoc={[
          {
            khoa: 'trangThai',
            nhan: 'Trạng thái',
            luaChon: [
              { giaTri: 'DANG_HOAT_DONG', nhan: 'Hoạt động' },
              { giaTri: 'KHOA', nhan: 'Bị khóa' },
            ],
          },
          { khoa: 'vaiTro', nhan: 'Vai trò', luaChon: thanhLuaChon(NHAN_VAI_TRO) },
        ]}
        giaTriLoc={loc}
        onDoiLoc={(khoa, v) => {
          setLoc((cu) => ({ ...cu, [khoa]: v }));
          setTrang(1);
        }}
        phanPhai={<span />}
      />
      <ThongBaoLoi loi={loi} onThuLai={ketQua === null ? tai : undefined} />
      <BangDuLieu
        cot={COT}
        khoaDong="nguoiDungId"
        duLieu={ketQua?.items ?? []}
        dangTai={ketQua === null && !loi}
        onHanhDong={(d) => {
          setDangChon(d);
          setThaoTac('menu');
        }}
      />
      <PhanTrang phanTrang={ketQua?.phanTrang} onDoiTrang={setTrang} />

      {thaoTac === 'menu' && dangChon && (
        <HopThoai tieuDe={dangChon.tenDangNhap} onDong={dong} rong={420}>
          <div style={{ display: 'grid', gap: 8 }}>
            {/* Rà soát A6: tách người phân quyền và người được phân quyền — Admin khác sửa vai trò của mình */}
            {!laMinh && (
              <NutBam bienThe="phu" bieuTuong={ShieldCheck} onClick={() => setThaoTac('vaiTro')}>
                Phân quyền
              </NutBam>
            )}
            <NutBam bienThe="phu" bieuTuong={Mail} onClick={() => setThaoTac('suaEmail')}>
              Sửa email
            </NutBam>
            {!laMinh && dangChon.trangThai !== 'KHOA' && (
              <NutBam bienThe="phu" bieuTuong={KeyRound} onClick={() => setThaoTac('matKhau')}>
                Cấp mật khẩu tạm
              </NutBam>
            )}
            {!laMinh && dangChon.trangThai === 'DANG_HOAT_DONG' && (
              <NutBam bienThe="phu" bieuTuong={Lock} onClick={() => setThaoTac('khoa')}>
                Khóa tài khoản
              </NutBam>
            )}
            {dangChon.trangThai === 'KHOA' && (
              <NutBam bienThe="phu" bieuTuong={Unlock} onClick={() => setThaoTac('moKhoa')}>
                Mở khóa
              </NutBam>
            )}
          </div>
        </HopThoai>
      )}
      {thaoTac === 'taoMoi' && <HopThoaiTaoTaiKhoan onDong={dong} onDaTao={tai} />}
      {thaoTac === 'vaiTro' && <HopThoaiVaiTro taiKhoan={dangChon} onDong={dong} onXong={xong} />}
      {thaoTac === 'suaEmail' && dangChon && (
        <HopThoaiBieuMau
          tieuDe={`Sửa email của ${dangChon.tenDangNhap}`}
          giaTriBanDau={{ email: dangChon.email ?? '' }}
          truong={[{ ten: 'email', nhan: 'Email mới', kieu: 'email', batBuoc: true, rongHet: true }]}
          nhanNutGui="Lưu email"
          onGui={async (g) => {
            await goiApi.patch(`/nguoiDung/${dangChon.nguoiDungId}`, g);
            xong();
          }}
          onDong={dong}
        />
      )}
      {['khoa', 'moKhoa'].includes(thaoTac) && (
        <HopThoaiBieuMau
          tieuDe={`${thaoTac === 'khoa' ? 'Khóa' : 'Mở khóa'} ${dangChon.tenDangNhap}`}
          truong={[{ ten: 'lyDo', nhan: 'Lý do', kieu: 'textarea', batBuoc: true }]}
          nhanNutGui={thaoTac === 'khoa' ? 'Khóa' : 'Mở khóa'}
          onGui={async (g) => {
            await goiApi.post(`/nguoiDung/${dangChon.nguoiDungId}/${thaoTac}`, g);
            xong();
          }}
          onDong={dong}
        />
      )}
      {thaoTac === 'matKhau' && (
        <HopThoai
          tieuDe="Cấp mật khẩu tạm"
          onDong={dong}
          chanTrang={
            matKhauTam ? (
              <NutBam onClick={dong}>Xong</NutBam>
            ) : (
              <>
                <NutBam bienThe="phu" onClick={dong}>
                  Hủy
                </NutBam>
                <NutBam disabled={dangCapMatKhau} onClick={capMatKhau}>
                  {dangCapMatKhau ? 'Đang cấp...' : 'Cấp mật khẩu'}
                </NutBam>
              </>
            )
          }
        >
          {matKhauTam ? (
            <>
              <div>Mật khẩu tạm của {dangChon.tenDangNhap} (chỉ hiển thị một lần, hết hạn sau 24 giờ):</div>
              <div className="matKhauTam">{matKhauTam}</div>
            </>
          ) : (
            <p>
              Mật khẩu hiện tại của <strong>{dangChon.tenDangNhap}</strong> sẽ mất hiệu lực và mọi phiên đăng nhập bị thu hồi.
            </p>
          )}
        </HopThoai>
      )}
    </div>
  );
}

export default TrangTaiKhoan;

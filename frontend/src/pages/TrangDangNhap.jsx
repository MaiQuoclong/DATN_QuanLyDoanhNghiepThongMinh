import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useXacThuc } from '../context/NguCanhXacThuc';
import NutBam from '../components/NutBam';
import './TrangXacThuc.css';

function TrangDangNhap() {
  const { nguoiDung, dangTai, dangNhap } = useXacThuc();
  const dieuHuong = useNavigate();
  const { state } = useLocation();
  const [form, setForm] = useState({ tenDangNhap: '', matKhau: '' });
  const [hienMk, setHienMk] = useState(false);
  const [loi, setLoi] = useState('');
  const [dangGui, setDangGui] = useState(false);

  // Chờ khôi phục phiên xong để không nháy form đăng nhập khi đã có token
  if (dangTai) return <div className="manHinhCho">Đang tải phiên đăng nhập...</div>;
  // UX-I-09: dangNhap() đặt nguoiDung trước khi guiForm kịp điều hướng -> nhánh này chạy trước,
  // nên phải quay về trang đang mở dở (state.tu) chứ không về trang chủ.
  if (nguoiDung) return <Navigate to={nguoiDung.batBuocDoiMatKhau ? '/doiMatKhau' : (state?.tu ?? '/')} replace />;

  const capNhat = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const guiForm = async (e) => {
    e.preventDefault();
    setLoi('');
    setDangGui(true);
    try {
      const thongTin = await dangNhap(form.tenDangNhap, form.matKhau);
      dieuHuong(thongTin.batBuocDoiMatKhau ? '/doiMatKhau' : (state?.tu ?? '/'), { replace: true });
    } catch (loiApi) {
      setLoi(loiApi.message);
    } finally {
      setDangGui(false);
    }
  };

  return (
    <div className="trangXacThuc">
      <form className="theXacThuc the" onSubmit={guiForm}>
        <div className="dauTheXacThuc">
          <span className="logo">S</span>
          <div>
            <h1>Smart HRM</h1>
            <p>Quản lý doanh nghiệp thông minh tích hợp AI Agent</p>
          </div>
        </div>

        {!loi && state?.canhBao && <div className="hopLoi">{state.canhBao}</div>}
        {loi && <div className="hopLoi">{loi}</div>}

        <label className="truongNhap">
          <span>Tên đăng nhập hoặc email</span>
          <input name="tenDangNhap" value={form.tenDangNhap} onChange={capNhat} autoComplete="username" autoFocus required />
        </label>
        <label className="truongNhap">
          <span>Mật khẩu</span>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input
              name="matKhau"
              type={hienMk ? 'text' : 'password'}
              value={form.matKhau}
              onChange={capNhat}
              autoComplete="current-password"
              required
              style={{ width: '100%', paddingRight: 36 }}
            />
            <button
              type="button"
              onClick={() => setHienMk((v) => !v)}
              aria-label={hienMk ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              style={{
                position: 'absolute',
                right: 8,
                border: 0,
                background: 'transparent',
                color: 'var(--mauChuPhu)',
                cursor: 'pointer',
                display: 'inline-flex',
                padding: 4,
              }}
            >
              {hienMk ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        <NutBam type="submit" bieuTuong={LogIn} disabled={dangGui} className="nutRong">
          {dangGui ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </NutBam>
        <p className="ghiChuXacThuc">Quên mật khẩu? Liên hệ bộ phận Nhân sự hoặc Quản trị hệ thống.</p>
      </form>
    </div>
  );
}

export default TrangDangNhap;

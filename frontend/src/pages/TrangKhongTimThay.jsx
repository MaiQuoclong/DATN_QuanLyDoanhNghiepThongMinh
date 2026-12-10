import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FileQuestion, Home } from 'lucide-react';
import NutBam from '../components/NutBam';

// D13: Trang 404 chuẩn thay cho TrangDangPhatTrien
function TrangKhongTimThay() {
  const dieuHuong = useNavigate();
  return (
    <div
      className="the"
      style={{ maxWidth: 480, margin: '64px auto', padding: 32, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <FileQuestion size={42} color="var(--mauChuDao)" />
      </div>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--mauChuDao)', letterSpacing: '0.06em' }}>LỖI 404</div>
      <h1 style={{ margin: 0, fontSize: 20 }}>Không tìm thấy trang yêu cầu</h1>
      <p className="chuPhu" style={{ margin: 0, fontSize: 13 }}>
        Đường dẫn có thể đã thay đổi hoặc bạn không có quyền truy cập chức năng này.
      </p>
      <div className="hangNutPhai" style={{ justifyContent: 'center', marginTop: 8 }}>
        <NutBam bieuTuong={Home} onClick={() => dieuHuong('/')}>
          Về Tổng quan
        </NutBam>
        <NutBam bienThe="phu" bieuTuong={ArrowLeft} onClick={() => dieuHuong(-1)}>
          Quay lại
        </NutBam>
      </div>
    </div>
  );
}

export default TrangKhongTimThay;

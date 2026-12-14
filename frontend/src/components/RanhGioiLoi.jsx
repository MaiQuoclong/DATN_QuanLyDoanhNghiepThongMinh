import { Component } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import NutBam from './NutBam';

// D9: Bắt lỗi runtime của cây React, tránh màn hình trắng khi trình diễn
class RanhGioiLoi extends Component {
  constructor(props) {
    super(props);
    this.state = { coLoi: false };
  }

  static getDerivedStateFromError() {
    return { coLoi: true };
  }

  componentDidCatch(loi, thongTin) {
    console.error('[RanhGioiLoi]', loi, thongTin?.componentStack);
  }

  render() {
    if (!this.state.coLoi) return this.props.children;
    return (
      <div
        style={{
          maxWidth: 460,
          margin: '72px auto',
          padding: 28,
          background: 'var(--mauThe)',
          border: '1px solid var(--mauVien)',
          borderRadius: 12,
          textAlign: 'center',
        }}
      >
        <AlertTriangle size={36} color="var(--mauCanhBao)" style={{ marginBottom: 10 }} />
        <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>Đã xảy ra sự cố hiển thị</h2>
        <p className="chuPhu" style={{ margin: '0 0 18px', fontSize: 13 }}>
          Trang hiện tại gặp lỗi ngoài ý muốn. Bạn có thể tải lại trang hoặc quay về Tổng quan để tiếp tục làm việc.
        </p>
        <div className="hangNutPhai" style={{ justifyContent: 'center' }}>
          <NutBam bieuTuong={RefreshCw} onClick={() => window.location.reload()}>
            Tải lại trang
          </NutBam>
          <NutBam
            bienThe="phu"
            bieuTuong={Home}
            onClick={() => {
              this.setState({ coLoi: false });
              window.location.href = '/';
            }}
          >
            Về Tổng quan
          </NutBam>
        </div>
      </div>
    );
  }
}

export default RanhGioiLoi;

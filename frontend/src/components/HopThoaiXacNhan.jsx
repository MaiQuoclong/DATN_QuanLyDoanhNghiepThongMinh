import { useState } from 'react';
import HopThoai from './HopThoai';
import NutBam from './NutBam';

// B1: Hộp thoại xác nhận dùng chung thay thế toàn bộ window.confirm() của trình duyệt
function HopThoaiXacNhan({
  tieuDe = 'Xác nhận thao tác',
  noiDung,
  nhanXacNhan = 'Xác nhận',
  nhanHuy = 'Hủy',
  bienTheXacNhan = 'vang',
  onXacNhan,
  onDong,
}) {
  const [dangXuLy, setDangXuLy] = useState(false);

  const thucHien = async () => {
    if (dangXuLy) return;
    setDangXuLy(true);
    try {
      await onXacNhan();
    } finally {
      setDangXuLy(false);
    }
  };

  return (
    <HopThoai
      tieuDe={tieuDe}
      onDong={dangXuLy ? undefined : onDong}
      chanTrang={
        <>
          <NutBam bienThe="phu" onClick={onDong} disabled={dangXuLy}>
            {nhanHuy}
          </NutBam>
          <NutBam bienThe={bienTheXacNhan} onClick={thucHien} disabled={dangXuLy}>
            {dangXuLy ? 'Đang xử lý...' : nhanXacNhan}
          </NutBam>
        </>
      }
    >
      <div style={{ lineHeight: 1.55 }}>{noiDung}</div>
    </HopThoai>
  );
}

export default HopThoaiXacNhan;

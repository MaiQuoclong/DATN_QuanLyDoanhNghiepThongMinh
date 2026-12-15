import { useEffect, useState } from 'react';
import goiApi from '../services/goiApi';

// Tham số nghiệp vụ từ backend GET /thamSo (rà soát C6, D1-D4): nhãn hành động nhật ký, tỷ lệ bảo hiểm,
// ngưỡng xếp loại KPI, mã loại phép theo sự kiện, giờ ca. Tải một lần mỗi phiên trang; lỗi thì trả null
// (giao diện hiển thị mã gốc / bỏ phần mô tả) và cho tải lại ở lần gọi sau.
let lanTai = null;
function taiThamSo() {
  if (!lanTai) {
    lanTai = goiApi
      .get('/thamSo')
      .then((kq) => kq.data)
      .catch(() => {
        lanTai = null;
        return null;
      });
  }
  return lanTai;
}

function useThamSo() {
  const [thamSo, setThamSo] = useState(null);
  useEffect(() => {
    let huy = false;
    taiThamSo().then((ts) => {
      if (!huy) setThamSo(ts);
    });
    return () => {
      huy = true;
    };
  }, []);
  return thamSo;
}

export default useThamSo;

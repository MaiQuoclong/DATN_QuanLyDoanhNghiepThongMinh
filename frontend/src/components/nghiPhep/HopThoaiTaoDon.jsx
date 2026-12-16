import { useEffect, useState } from 'react';
import goiApi from '../../services/goiApi';
import HopThoai from '../HopThoai';
import NutBam from '../NutBam';
import { demNgayLamViec } from '../../utils/dinhDang';
import useNgayLe from '../../hooks/useNgayLe';

// Tạo đơn nghỉ phép của chính mình (CHO_DUYET). Số ngày xem trước bỏ T7/CN; backend tính lại và kiểm tra quỹ.
// mauDon: tham số do Trợ lý AI soạn ({ maLoaiNghiPhep, ngayBatDau, ngayKetThuc, nuaNgay, lyDo }) để điền sẵn
function HopThoaiTaoDon({ quy, mauDon = null, onDong, onDaGui }) {
  const [dsLoai, setDsLoai] = useState([]);
  const [giaTri, setGiaTri] = useState({
    loaiNghiPhepId: '',
    ngayBatDau: mauDon?.ngayBatDau ?? '',
    ngayKetThuc: mauDon?.ngayKetThuc ?? mauDon?.ngayBatDau ?? '',
    nuaNgay: Boolean(mauDon?.nuaNgay),
    lyDo: mauDon?.lyDo ?? '',
  });
  const [loi, setLoi] = useState('');
  const [dangGui, setDangGui] = useState(false);

  useEffect(() => {
    goiApi
      .get('/loaiNghiPhep', { params: { trangThai: 'DANG_AP_DUNG' } })
      .then((kq) => {
        setDsLoai(kq.data);
        // AI trả mã loại (PHEP_NAM...), form chọn theo id
        if (!mauDon?.maLoaiNghiPhep) return;
        const loaiMau = kq.data.find((l) => l.maLoai === mauDon.maLoaiNghiPhep);
        if (loaiMau) setGiaTri((cu) => (cu.loaiNghiPhepId ? cu : { ...cu, loaiNghiPhepId: String(loaiMau.id) }));
        else setLoi('Loại nghỉ Trợ lý AI gợi ý hiện không áp dụng, vui lòng chọn lại');
      })
      .catch((e) => setLoi(e.message));
  }, [mauDon]);

  const doi = (ten) => (e) => {
    const moi = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setGiaTri((cu) => {
      const tiep = { ...cu, [ten]: moi };
      // Chọn ngày bắt đầu mà chưa có ngày kết thúc (hoặc kết thúc trước đó) thì gợi ý nghỉ 1 ngày
      if (ten === 'ngayBatDau' && (!cu.ngayKetThuc || cu.ngayKetThuc < moi)) tiep.ngayKetThuc = moi;
      return tiep;
    });
  };

  const loai = dsLoai.find((l) => String(l.id) === giaTri.loaiNghiPhepId);
  const motNgay = giaTri.ngayBatDau && giaTri.ngayBatDau === giaTri.ngayKetThuc;
  // Quỹ truyền vào là quỹ năm hiện tại: chỉ nhắc số dư khi đơn thuộc đúng năm đó
  const quyCungNam = quy && (!giaTri.ngayBatDau || Number(giaTri.ngayBatDau.slice(0, 4)) === quy.nam) ? quy : null;
  const { ngayLe, loi: loiNgayLe } = useNgayLe([giaTri.ngayBatDau?.slice(0, 4), giaTri.ngayKetThuc?.slice(0, 4)]);
  // Cùng cách tính với backend: bỏ T7/CN và ngày lễ; nửa ngày chỉ khi ngày đó là ngày làm việc
  const soNgayLamViec = demNgayLamViec(giaTri.ngayBatDau, giaTri.ngayKetThuc, ngayLe);
  const soNgay = motNgay && giaTri.nuaNgay && soNgayLamViec === 1 ? 0.5 : soNgayLamViec;
  // Loại không trừ quỹ (ốm, kết hôn, tang): hạn mức năm của chính mình, backend kiểm tra lại khi gửi
  const hanMuc = loai && !loai.truVaoQuyPhepNam ? quyCungNam?.hanMucTheoLoai?.find((h) => h.loaiNghiPhepId === loai.id) : null;

  const khongCoNgayLamViec = Boolean(giaTri.ngayBatDau && giaTri.ngayKetThuc && soNgay === 0);
  const namBatDau = giaTri.ngayBatDau ? Number(giaTri.ngayBatDau.slice(0, 4)) : null;
  const namKetThuc = giaTri.ngayKetThuc ? Number(giaTri.ngayKetThuc.slice(0, 4)) : null;
  // C4.3: chặn đơn trải quá 2 năm liên tiếp và chỉ tách 2 đơn khi cả 2 đoạn năm đều có ngày làm việc > 0
  const vuotQuaHaiNam = Boolean(namBatDau && namKetThuc && namKetThuc - namBatDau > 1);
  const vatQuaHaiNam = Boolean(namBatDau && namKetThuc && namKetThuc - namBatDau === 1);
  const soNgayNamDau = vatQuaHaiNam ? demNgayLamViec(giaTri.ngayBatDau, `${namBatDau}-12-31`, ngayLe) : 0;
  const soNgayNamSau = vatQuaHaiNam ? demNgayLamViec(`${namKetThuc}-01-01`, giaTri.ngayKetThuc, ngayLe) : 0;
  const canTachHaiDon = vatQuaHaiNam && soNgayNamDau > 0 && soNgayNamSau > 0;

  const gui = async (e) => {
    e.preventDefault();
    if (dangGui || khongCoNgayLamViec || vuotQuaHaiNam) return;
    setDangGui(true);
    setLoi('');
    try {
      if (vatQuaHaiNam) {
        // E3 & C4.3: chỉ gửi các đoạn năm thực sự có ngày làm việc > 0 (tránh tạo đơn 0 ngày khi 01/01 là lễ/cuối tuần)
        const cacDoan = [];
        if (soNgayNamDau > 0) cacDoan.push({ nam: namBatDau, ngayBatDau: giaTri.ngayBatDau, ngayKetThuc: `${namBatDau}-12-31` });
        if (soNgayNamSau > 0) cacDoan.push({ nam: namKetThuc, ngayBatDau: `${namKetThuc}-01-01`, ngayKetThuc: giaTri.ngayKetThuc });
        if (cacDoan.length === 0) {
          setLoi('Khoảng ngày đã chọn không có ngày làm việc nào');
          setDangGui(false);
          return;
        }
        if (cacDoan.length === 1) {
          const doan = cacDoan[0];
          const kq = await goiApi.post('/donNghiPhep', {
            loaiNghiPhepId: Number(giaTri.loaiNghiPhepId),
            ngayBatDau: doan.ngayBatDau,
            ngayKetThuc: doan.ngayKetThuc,
            nuaNgay: false,
            lyDo: giaTri.lyDo,
          });
          onDaGui(kq);
          return;
        }
        const [doan1, doan2] = cacDoan;
        const kq1 = await goiApi.post('/donNghiPhep', {
          loaiNghiPhepId: Number(giaTri.loaiNghiPhepId),
          ngayBatDau: doan1.ngayBatDau,
          ngayKetThuc: doan1.ngayKetThuc,
          nuaNgay: false,
          lyDo: giaTri.lyDo,
        });
        let kq2;
        try {
          kq2 = await goiApi.post('/donNghiPhep', {
            loaiNghiPhepId: Number(giaTri.loaiNghiPhepId),
            ngayBatDau: doan2.ngayBatDau,
            ngayKetThuc: doan2.ngayKetThuc,
            nuaNgay: false,
            lyDo: giaTri.lyDo,
          });
        } catch (loiDon2) {
          // Rà soát A5: đơn năm đầu đã tạo → đóng form và báo rõ, tránh gửi lại bị 409 chồng lấn với đơn 1
          onDaGui({
            ...kq1,
            message:
              `Đã tạo đơn ${kq1.data?.maDon ?? ''} cho năm ${doan1.nam}, nhưng đơn năm ${doan2.nam} lỗi: ${loiDon2.message}. ` +
              `Vui lòng tạo lại đơn từ 01/01/${doan2.nam}.`,
          });
          return;
        }
        onDaGui({ ...kq2, message: `Đã tự động tách và gửi 2 đơn nghỉ phép cho năm ${doan1.nam} và năm ${doan2.nam}` });
        return;
      }
      const kq = await goiApi.post('/donNghiPhep', {
        loaiNghiPhepId: Number(giaTri.loaiNghiPhepId),
        ngayBatDau: giaTri.ngayBatDau,
        ngayKetThuc: giaTri.ngayKetThuc,
        nuaNgay: Boolean(motNgay && giaTri.nuaNgay),
        lyDo: giaTri.lyDo,
      });
      onDaGui(kq);
    } catch (loiApi) {
      setLoi(loiApi.message);
      setDangGui(false);
    }
  };

  return (
    <HopThoai
      tieuDe="Tạo đơn nghỉ phép"
      onDong={onDong}
      chanTrang={
        <>
          <NutBam bienThe="phu" type="button" onClick={onDong}>
            Hủy
          </NutBam>
          <NutBam type="submit" form="formTaoDon" disabled={dangGui || khongCoNgayLamViec || vuotQuaHaiNam}>
            {dangGui ? 'Đang gửi...' : canTachHaiDon ? 'Tách & gửi 2 đơn' : 'Gửi đơn'}
          </NutBam>
        </>
      }
    >
      {loi && <div className="thongBao loi">{loi}</div>}
      {vuotQuaHaiNam && (
        <div className="thongBao loi">
          Đơn nghỉ phép chỉ hỗ trợ tối đa trong 2 năm liên tiếp ({namBatDau} → {namBatDau + 1}). Vui lòng tách riêng từng năm.
        </div>
      )}
      {canTachHaiDon && (
        <div className="thongBao canhBao">
          Khoảng ngày nghỉ vắt qua 2 năm ({namBatDau}: {soNgayNamDau} ngày · {namKetThuc}: {soNgayNamSau} ngày). Hệ thống sẽ tự động tách
          thành 2 đơn riêng theo từng năm khi bạn bấm gửi.
        </div>
      )}
      {vatQuaHaiNam && !canTachHaiDon && soNgayNamDau + soNgayNamSau > 0 && (
        <div className="thongBao canhBao">
          Đoạn {soNgayNamDau === 0 ? `năm ${namBatDau}` : `năm ${namKetThuc}`} không có ngày làm việc (cuối tuần/ngày lễ). Hệ thống sẽ chỉ
          gửi 1 đơn cho phần có ngày làm việc ({soNgayNamDau > 0 ? `năm ${namBatDau}` : `năm ${namKetThuc}`}).
        </div>
      )}
      <form id="formTaoDon" className="bieuMau" onSubmit={gui}>
        <label className="truongForm rongHet">
          Loại nghỉ phép *
          <select value={giaTri.loaiNghiPhepId} onChange={doi('loaiNghiPhepId')} required>
            <option value="">-- Chọn --</option>
            {dsLoai.map((l) => (
              <option key={l.id} value={l.id}>
                {l.tenLoai}
              </option>
            ))}
          </select>
          {loai && (
            <small className="chuPhu">
              {loai.coLuong ? 'Có lương' : 'Không lương'}
              {loai.truVaoQuyPhepNam ? ' · trừ quỹ phép năm' : ' · không trừ quỹ phép'}
              {hanMuc && ` · tối đa ${hanMuc.mucNam} ngày/năm · còn ${hanMuc.soNgayConLai} ngày`}
              {!hanMuc &&
                loai.soNgayToiDa !== null &&
                (loai.truVaoQuyPhepNam || ['KET_HON', 'VIEC_TANG', 'THAI_SAN'].includes(loai.maLoai)
                  ? ` · tối đa ${loai.soNgayToiDa} ngày/đơn`
                  : ` · tối đa ${loai.soNgayToiDa} ngày/năm (ốm đau tăng theo thâm niên)`)}
              {loai.moTa && ` · ${loai.moTa}`}
            </small>
          )}
        </label>
        <label className="truongForm">
          Từ ngày *
          <input type="date" value={giaTri.ngayBatDau} onChange={doi('ngayBatDau')} required />
        </label>
        <label className="truongForm">
          Đến ngày *
          <input type="date" value={giaTri.ngayKetThuc} min={giaTri.ngayBatDau || undefined} onChange={doi('ngayKetThuc')} required />
        </label>
        {motNgay && (
          <label className="truongForm rongHet" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={giaTri.nuaNgay} onChange={doi('nuaNgay')} />
            Chỉ nghỉ nửa ngày
          </label>
        )}
        <label className="truongForm rongHet">
          Lý do *
          <textarea
            value={giaTri.lyDo}
            onChange={doi('lyDo')}
            required
            minLength={5}
            maxLength={1000}
            placeholder="Ví dụ: về quê có việc gia đình"
          />
        </label>
      </form>
      <div className="chuPhu">
        Số ngày nghỉ (bỏ thứ 7, Chủ nhật, ngày lễ): <strong>{soNgay}</strong>
        {loiNgayLe && ' (chưa tải được ngày lễ, số ngày chính xác do hệ thống tính khi gửi đơn)'}
        {loai?.truVaoQuyPhepNam && quyCungNam && quyCungNam.soNgayConLai !== null && ` · quỹ phép còn ${quyCungNam.soNgayConLai} ngày`}
        {loai?.truVaoQuyPhepNam && quyCungNam && quyCungNam.soNgayConLai === null && ' · bạn chưa được cấp quỹ phép năm nay'}
        {loai?.truVaoQuyPhepNam && quy && !quyCungNam && ' · quỹ phép năm khác được kiểm tra khi gửi'}
        {hanMuc && soNgay > hanMuc.soNgayConLai && ` · vượt hạn mức năm (còn ${hanMuc.soNgayConLai} ngày)`}
      </div>
    </HopThoai>
  );
}

export default HopThoaiTaoDon;

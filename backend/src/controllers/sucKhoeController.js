const { kiemTraKetNoi } = require('../config/ketNoiCsdl');
const { thanhCong } = require('../utils/phanHoi');
const aiClientService = require('../services/aiClientService');

async function kiemTraSucKhoe(req, res) {
  const [ketQuaCsdl, trangThaiAiGoc] = await Promise.all([
    kiemTraKetNoi().then(
      () => 'KET_NOI',
      () => 'MAT_KET_NOI',
    ),
    aiClientService.kiemTraSucKhoeAi(),
  ]);
  let trangThaiAi = trangThaiAiGoc;
  // Người chưa đăng nhập không được biết hệ thống đang cấu hình sai khóa nội bộ
  if (!req.nguoiDung && trangThaiAi.ai === 'SAI_KHOA_NOI_BO') trangThaiAi = { ...trangThaiAi, ai: 'MAT_KET_NOI' };
  return thanhCong(
    res,
    { mayChu: 'HOAT_DONG', csdl: ketQuaCsdl, ...trangThaiAi, thoiGian: new Date().toISOString() },
    'Hệ thống đang hoạt động',
  );
}

module.exports = { kiemTraSucKhoe };

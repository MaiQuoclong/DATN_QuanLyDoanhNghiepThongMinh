const express = require('express');
const batLoiBatDongBo = require('../utils/batLoiBatDongBo');
const phanQuyen = require('../middlewares/phanQuyen');
const { xacThucJwt } = require('../middlewares/xacThucJwt');
const thamSoController = require('../controllers/thamSoController');

// GET /api/v1/thamSo — mọi vai trò (tham số quy chế công khai trong công ty)
const router = express.Router();
router.get('/', xacThucJwt, phanQuyen(['Admin', 'giamDoc', 'quanLy', 'HR', 'nhanVien']), batLoiBatDongBo(thamSoController.layThamSo));

module.exports = router;

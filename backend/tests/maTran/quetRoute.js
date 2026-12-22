// Quét toàn bộ route của app Express 5 (không sửa code nguồn):
// bọc Router.prototype.use để ghi lại tiền tố mount, sau đó duyệt stack của từng router.
// Phải gọi TRƯỚC khi require('../src/app') trong cùng file test (mỗi file Jest có registry module riêng).
const Router = require('router');

const canhMount = []; // { cha, tienTo, con }
const useGoc = Router.prototype.use;
Router.prototype.use = function useGhiLai(...thamSo) {
  const tienTo = typeof thamSo[0] === 'string' ? thamSo[0] : '/';
  for (const fn of thamSo.flat()) {
    if (typeof fn === 'function' && Array.isArray(fn.stack)) canhMount.push({ cha: this, tienTo, con: fn });
  }
  return useGoc.apply(this, thamSo);
};

const noiDuongDan = (a, b) => `${a}/${b}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1');

// Trả về [{ method, duongDan, vaiTroChoPhep: string[] | null }], duongDan đầy đủ /api/v1/...
function layDanhSachRoute(app) {
  const ketQua = [];
  const duyet = (router, tienTo) => {
    for (const layer of router.stack) {
      if (layer.route) {
        const route = layer.route;
        const phanQuyenFn = route.stack.map((l) => l.handle).find((h) => Array.isArray(h.vaiTroChoPhep));
        for (const method of Object.keys(route.methods)) {
          if (method === '_all') continue;
          ketQua.push({
            method,
            duongDan: noiDuongDan(tienTo, route.path),
            vaiTroChoPhep: phanQuyenFn ? [...phanQuyenFn.vaiTroChoPhep].sort() : null,
          });
        }
      }
    }
    for (const canh of canhMount.filter((c) => c.cha === router)) duyet(canh.con, noiDuongDan(tienTo, canh.tienTo));
  };
  duyet(app.router, '/');
  // Một route có thể khai báo trùng ở 2 router cùng tiền tố '/': bỏ trùng theo method + đường dẫn
  const daCo = new Set();
  return ketQua.filter((r) => {
    const khoa = `${r.method} ${r.duongDan}`;
    if (daCo.has(khoa)) return false;
    daCo.add(khoa);
    return true;
  });
}

module.exports = { layDanhSachRoute };

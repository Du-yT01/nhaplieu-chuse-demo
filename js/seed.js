/* Khởi tạo CSDL trống: chỉ danh mục cơ bản (tổ, khu vực, đội, tháng hiện tại, mã công).
   Không chứa dữ liệu nhân viên, chấm công, phiếu hay số lương — dữ liệu thật nhập / đồng bộ trên web. */
(function (root) {
  'use strict';

  const TEAMS = [
    ['CKCD', 'Cơ khí – cấp điện – nước thải', 'CKCD'], ['CT', 'Chà thùng', 'CB'], ['DD', 'Tổ đánh đông', 'CB'],
    ['N1', 'Tổ N1', 'CB'], ['N2', 'Tổ N2', 'CB'], ['N3', 'Tổ N3', 'CB'], ['ĐL', 'Tổ ĐL', 'CB'],
    ['CA', 'Ca sản xuất (chưa ghi tổ)', 'CB'], ['XE', 'Xe nâng + xe múc', 'CB'], ['LX', 'Lái xe chở mủ', 'LX'],
  ];
  const TEAMS_TC = [
    ['DD', 'Tổ đánh đông + cán', 'CB'], ['TP', 'Tổ thành phẩm', 'CB'], ['GCN', 'Tổ gia công nhiệt', 'CB'], ['S10', 'Phân xưởng SVR10-20', 'CB'],
    ['XE', 'Lái xe nâng', 'CB'], ['CKCD', 'XLNT (tổ cơ điện nước)', 'CKCD'], ['PT', 'Phụ trợ (phục vụ, bảo vệ)', 'QL'], ['QL', 'Quản lý nhà máy', 'QL'],
    ['LX', 'Lái xe chở mủ', 'LX'],
  ];
  // Khu vực KV1…KVn theo nhà máy (Chư Sê KV1–KV6, Thành Công KV1–KV8)
  const regionList = n => Array.from({ length: n }, (_, i) => ({ id: 'KV' + String(i + 1).padStart(2, '0'), name: 'KV' + (i + 1), status: 'dang_dung' }));
  // Đội nhận mủ của Chư Sê (khu vực KV1)
  const AREAS = [['A1', 'Ia Glai'], ['A2', 'Ia Tiêm'], ['A3', 'Ia Hlốp'], ['A4', 'Ia Ko'], ['A6', 'Ia Lâu']];
  const pad = (n, l = 2) => String(n).padStart(l, '0');

  // f: nhà máy (Factories.LIST); bỏ trống = Chư Sê
  function build(f) {
    f = f || (root.Factories ? root.Factories.LIST[0] : { id: 'chuse', name: 'Chư Sê', regions: 6 });
    const now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1, tc = f.id === 'thanhcong';
    const out = {
      meta: [{ id: 'seed', version: 4, factory: f.id, seededAt: now.toISOString().slice(0, 19) }],
      teams: (tc ? TEAMS_TC : TEAMS).map(([id, name, dept]) => ({ id, name, dept })),
      regions: f.regions ? regionList(f.regions) : [{ id: 'KV01', name: f.name, status: 'dang_dung' }],
      periods: [{ id: `${y}-${pad(m)}`, year: y, month: m, holidays: [], note: '' }],
      areas: tc ? (f.areas || []).map((name, i) => ({ id: 'D' + pad(i + 1), name, region: 'KV01', status: 'dang_dung' }))
        : AREAS.map(([id, name]) => ({ id, name, region: 'KV01', status: 'dang_dung' })),
    };
    // Bản thử: 3 lái xe, 3 xe mẫu (tên, biển số giả) để thử nhập phiếu Giao nhận mủ
    if (!tc) {
      out.employees = [1, 2, 3].map(i => ({ id: 'LX0' + i, name: 'Lái xe mẫu ' + i, gender: 'nam', mst: '', bankAcc: '', bank: '', dept: 'LX', team: 'LX', title: 'Lái xe', status: 'dang_lam', start: '', end: '' }));
      out.vehicles = [1, 2, 3].map(i => ({ id: 'XE0' + i, plate: '81C-000.0' + i, type: '', status: 'dang_dung' }));
      out.drivers = [1, 2, 3].map(i => ({ id: 'LXD0' + i, emp: 'LX0' + i, vehicle: 'XE0' + i, status: 'dang_lam' }));
    }
    // Thành Công: thêm mã "1/2SP" (nửa công sản phẩm), "CĐ" (Chế độ — Lương chế độ ở mục Lương khác), "CĐM" (Chế độ muộn — tính vào Lương chế độ tháng sau)
    if (tc && root.Engine) out.attendance_codes = root.Engine.DEFAULT_CODES.concat([{ id: '1/2SP', label: 'Nửa công sản phẩm', group: 'sp' }, { id: 'CĐ', label: 'Chế độ', group: 'nghi' }, { id: 'CĐM', label: 'Chế độ muộn', group: 'nghi' }]);
    return out;
  }
  root.Seed = { build };
})(typeof window !== 'undefined' ? window : globalThis);

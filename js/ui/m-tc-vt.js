/* NM Thành Công — Giao nhận vật tư: lái xe chở mủ chấm công những ngày chạy vật tư (không có phiếu giao nhận mủ).
   Một cột Công, danh sách = lái xe (bộ phận LX). Tự tổng hợp vào Chấm công của lái xe cùng các ngày có phiếu giao nhận.
   Bảng lương: cột "Lương vận chuyển vật tư · Công". Nhà máy Chư Sê không hiện phân hệ này. */
App.crewModule({
  kind: 'vt', key: 'tc_vt', title: 'Giao nhận vật tư', short: 'Vật tư', roles: ['totruong', 'ketoan', 'lanhdao', 'kho'],
  headTitle: 'Lái xe — chấm công giao nhận vật tư',
  desc: 'Lái xe chở mủ ngày chạy giao nhận vật tư (không có phiếu giao nhận mủ): tích ô = 1 công, nửa ngày sửa 0,5. Công tự vào Chấm công của lái xe (cùng với ngày có phiếu giao nhận) và cột "Lương vận chuyển vật tư · Công" của bảng lương. Ngày lái xe đã có phiếu giao nhận mủ thì không được ăn ca sáng.',
  team: () => App.DB.all('employees').filter(e => e.dept === 'LX' || e.team === 'LX'), teamLabel: 'Lái xe (bộ phận LX trong danh mục)',
  colNoun: 'cột', addLabel: 'Thêm cột', simpleMonth: true,
  note: 'Tổng công giao nhận vật tư trong tháng của từng lái xe.',
});
// Đứng thứ 2 trên menu, ngay sau Giao nhận mủ
App.modules.splice(App.modules.indexOf(App.mod.trips) + 1, 0, ...App.modules.splice(App.modules.indexOf(App.mod.tc_vt), 1));

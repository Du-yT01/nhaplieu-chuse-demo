/* NM Thành Công — Tổ sản xuất: đánh đông – cán, gia công nhiệt, thành phẩm, PX SVR10-20 chấm chung một phân hệ, tự tổng hợp vào Chấm công.
   Mỗi tổ một cột Công (hàng phân vùng theo tổ, không chia loại mủ).
   Người thuộc tổ theo Danh mục › Nhân viên, chỉ chấm ở cột tổ mình; mỗi tổ một tổ trưởng chỉ chấm cột tổ mình.
   Một người một ngày tối đa 1 công; đủ 1 công thì mặc định ăn ca, nửa công thì không. Nhà máy Chư Sê không hiện phân hệ này. */
App.crewModule({
  kind: 'tsc', key: 'tc_sx', title: 'Tổ sản xuất', short: 'Tổ sản xuất', roles: ['totruong', 'ketoan', 'lanhdao', 'kho'],
  headTitle: 'Tổ sản xuất — chấm công theo tổ',
  desc: 'Đánh đông – cán, gia công nhiệt, thành phẩm, PX SVR10-20 chấm chung một bảng, mỗi tổ một cột Công (không chia loại mủ). Mỗi người chỉ chấm ở cột tổ mình (tổ theo Danh mục › Nhân viên), tổ trưởng từng tổ chấm cột tổ mình. Đủ công 1, nửa công 0,5; một người một ngày tối đa 1 công. Chấm 1 công thì tự đánh dấu ăn ca, 0,5 công thì không. Tự tổng hợp vào sheet Chấm công.',
  team: () => App.DB.all('employees').filter(e => ['DD', 'GCN', 'TP', 'S10'].includes(e.team)), teamLabel: 'Tổ sản xuất (tổ DD, GCN, TP, S10 trong danh mục)',
  rates: ['tc_dd', 'tc_gcn', 'tc_tp', 'tc_s10'],
  colNoun: 'cột', addLabel: 'Thêm cột', simpleMonth: true,
  memberGroups: true, groupKind: 'team', groupCol: 'to', zones: true,
  groupLabel: k => ({ DD: 'Tổ đánh đông – cán', GCN: 'Tổ gia công nhiệt', TP: 'Tổ thành phẩm', S10: 'Phân xưởng SVR10-20' })[k] || k,
  note: 'Tổng công trong tháng của từng người theo cột tổ; dòng tiêu đề tổ cộng công cả tổ.',
});

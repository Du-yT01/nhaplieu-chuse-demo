/* Phân hệ Chà thùng (vệ sinh thùng) — sheet CHÀ THÙNG của mẫu lương 20/10/2026: chấm công từng ngày theo 3 cột
   Mủ SVR3L + 10, Mủ SVR10, RSS. Sản lượng tự lấy từ phiếu nhập kho thành phẩm. */
App.crewModule({
  kind: 'ct', key: 'chathung', title: 'Chà thùng', short: 'Chà thùng', roles: ['totruong', 'ketoan', 'lanhdao', 'kho'],
  headTitle: 'Chà thùng — chấm công theo loại mủ',
  desc: 'Chấm công từng ngày cho tổ chà thùng theo 3 cột: Mủ SVR3L + 10, Mủ SVR10, RSS (đủ công 1, nửa công 0,5). Tự tổng hợp vào sheet Chấm công. Sản lượng (tấn) từng cột tự lấy từ phiếu nhập kho thành phẩm theo ngày.',
  team: () => App.DB.all('employees').filter(e => e.team === 'CT'), teamLabel: 'Tổ chà thùng (tổ "CT" trong danh mục)',
  colNoun: 'cột', addLabel: 'Thêm cột', simpleMonth: true,
  note: 'Tổng công trong tháng của từng người theo từng cột loại mủ. Dòng Sản lượng (t) tự cộng từ phiếu nhập kho thành phẩm.',
});

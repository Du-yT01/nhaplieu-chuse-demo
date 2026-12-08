/* Phân hệ Công nhân CKCĐ + NT (cơ khí – cấp điện – nước thải): tổ trưởng chấm công từng ngày theo 3 cột
   Mủ SVR3L + 10, Mủ SVR10, RSS, đánh dấu ăn ca sáng.
   Tự tổng hợp vào sheet Chấm công. */
App.crewModule({
  kind: 'ck', key: 'ckcd', title: 'CKCĐ + NT', short: 'CKCĐ', roles: ['totruong', 'ketoan', 'lanhdao', 'kho'],
  headTitle: 'Công nhân CKCĐ + NT — chấm công theo loại mủ',
  desc: 'Chấm công từng ngày cho công nhân cơ khí – cấp điện – nước thải theo 3 cột: Mủ SVR3L + 10, Mủ SVR10, RSS (đủ công 1, nửa công 0,5) và đánh dấu ăn ca sáng. Tự tổng hợp vào sheet Chấm công. Sản lượng (tấn) từng cột tự lấy từ phiếu nhập kho thành phẩm theo ngày.',
  team: () => App.DB.all('employees').filter(e => e.dept === 'CKCD'), teamLabel: 'Công nhân CKCĐ + NT (bộ phận CKCĐ trong danh mục)',
  colNoun: 'cột', addLabel: 'Thêm cột', simpleMonth: true,
  note: 'Tổng công trong tháng theo từng cột loại mủ và số ngày ăn ca sáng của từng người.',
});

/* Phân hệ Tổ Đánh Đông, xuống nguyên liệu — sheet ĐÁNH ĐÔNG XUỐNG MỦ của mẫu lương 20/10/2026: tổ trưởng chấm công từng ngày theo 3 cột
   Mủ SVR3L + 10 (mủ nước), Mủ SVR10 (đông tạp, gồm cả Ia Lâu) và RSS. */
App.crewModule({
  kind: 'dd', key: 'dongdong', title: 'Tổ Đánh Đông', short: 'Đánh đông', roles: ['totruong', 'ketoan', 'lanhdao', 'kho'],
  headTitle: 'Tổ Đánh Đông — chấm công theo ngày',
  desc: 'Tổ trưởng chấm công từng ngày cho từng người theo 3 cột: Mủ SVR3L + 10 (mủ nước), Mủ SVR10 (đông tạp, gồm Ia Lâu) và RSS. Quy khô tự lấy từ Giao nhận mủ theo ngày.',
  team: () => App.DB.all('employees').filter(e => e.team === 'DD'), teamLabel: 'Tổ đánh đông (tổ "DD" trong danh mục)',
  colNoun: 'cột', addLabel: 'Thêm cột', simpleMonth: true,
  note: 'Công trong tháng của từng người theo Mủ SVR3L + 10, Mủ SVR10 và RSS (đủ công 1, tổ trưởng 1,1, nửa công 0,5). Quy khô tự lấy từ Giao nhận mủ theo ngày: mủ nước → Mủ SVR3L + 10; tạp/chén, đông khối, dây, NL → Mủ SVR10.',
});

/* Phân hệ Chế biến (trước là "Nhà máy") — chấm công công nhân chế biến theo ngày, dây chuyền và loại mủ.
   3 dây chuyền (phân vùng màu trên bảng): 2 tấn (Mủ SVR3L + 10), 1,5 tấn (Mủ SVR10 khai thác, Mủ SVR10 thu mua, Ngoại lệ), Khác (RSS).
   Mỗi cột nhập công từng người và sản lượng trong ngày; tổng hợp tháng là công theo từng loại của từng người. */
App.crewModule({
  chipLabel: c => `${App.E.crewLabel('nm', 'line', c.line, true)} · ${App.E.crewLabel('nm', 'loai', c.loai, true)}`,
  kind: 'nm', key: 'nhamay', title: 'Chế biến', short: 'Chế biến', roles: ['totruong', 'ketoan', 'lanhdao', 'kho'],
  headTitle: 'Chế biến — chấm công theo dây chuyền',
  desc: 'Hằng ngày chấm công từng người theo loại mủ; sản lượng (tấn) từng loại tự lấy từ phiếu nhập kho thành phẩm của ngày: Dây chuyền 2 tấn (Mủ SVR3L + 10), Dây chuyền 1,5 tấn (Mủ SVR10 khai thác, Mủ SVR10 thu mua, Ngoại lệ), Khác (RSS).',
  team: () => App.DB.all('employees').filter(e => e.dept === 'CB' && !['DD', 'CT', 'XE'].includes(e.team)), teamLabel: 'Nhóm chế biến của tháng (chọn ở tab Nhóm tháng)',
  colNoun: 'cột', addLabel: 'Thêm cột loại mủ', simpleMonth: true, memberGroups: true,
  note: 'Ô là công ngày như cột "Công ngày" trong Excel (đủ công = 1, tổ trưởng 1,1, nửa công 0,5). Sản lượng (tấn) từng loại tự cộng từ phiếu nhập kho thành phẩm theo ngày: SVR3L và SVR10 Công ty DC 2 tấn → Mủ SVR3L + 10; SVR10 Công ty DC 1,5 tấn, Ia Lâu → SVR10 khai thác; SVR10 thu mua → SVR10 thu mua; ngoại lệ → Ngoại lệ; RSS → RSS. Tổng hợp tháng: công của từng người theo từng loại mủ, dòng cuối là sản lượng và tổng công từng cột.',
});

/* Phân hệ Xe nâng — chấm công từng ngày theo 3 vùng (phân vùng màu trên bảng), mỗi vùng các cột thành phẩm, sản lượng (tấn) tự lấy:
   Xe nâng (Mủ SVR3L + 10, phiếu nhập kho hàng pallet), Xe xúc lật cán ủ (Mủ SVR10, sản lượng phân hệ Cán ủ),
   Lái máy phục vụ xuất hàng (Mủ SVR3L + 10, Mủ SVR10) nhập sản lượng cả tháng một lần vào cuối tháng (ô dưới tiêu đề cột hoặc tab Tổng hợp tháng). */
App.crewModule({
  chipLabel: c => `${App.E.crewLabel('xe', 'viec', c.viec, true)} · ${App.E.crewLabel('xe', 'loai', c.loai, true)}`,
  kind: 'xe', key: 'xenang', title: 'Xe nâng', short: 'Xe nâng', roles: ['totruong', 'ketoan', 'lanhdao', 'kho'],
  headTitle: 'Xe nâng — chấm công theo vùng',
  desc: 'Hằng ngày chấm công từng người theo 3 vùng; sản lượng (tấn) tự lấy: Xe nâng (Mủ SVR3L + 10) từ phiếu nhập kho hàng pallet, Xe xúc lật cán ủ (Mủ SVR10) từ sản lượng Cán ủ nhập trong ngày (cộng các nhóm), Lái máy phục vụ xuất hàng (Mủ SVR3L + 10, Mủ SVR10) nhập sản lượng cả tháng một lần vào cuối tháng ngay ô dưới tiêu đề cột (hoặc tab Tổng hợp tháng).',
  team: () => App.DB.all('employees').filter(e => e.team === 'XE'), teamLabel: 'Tổ xe nâng (tổ "XE" trong danh mục)',
  colNoun: 'cột', addLabel: 'Thêm cột',
  slSource: { 'XUCLAT|X_10': 'Tự lấy từ sản lượng Cán ủ của ngày (cộng các nhóm)' },
  note: 'Ô là công ngày (đủ công = 1, nửa công 0,5). Sản lượng (tấn) tự cộng theo ngày: xe nâng từ phiếu nhập kho, xúc lật cán ủ từ phân hệ Cán ủ; lái máy phục vụ xuất hàng nhập tổng tháng ở thẻ trên cùng. Các cột bên phải tách công theo vùng và thành phẩm.',
});

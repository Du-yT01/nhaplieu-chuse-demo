/* Phân hệ Cán ủ — tách khỏi Chế biến (sheet CÁN Ủ): mỗi ngày mỗi nhóm N1 / N2 / N3 ba cột đơn vị Chư Sê / Thu mua / Ia Lâu, nhóm nào chấm công
   và nhập sản lượng (tấn) của cột nhóm đó, không chia loại thành phẩm. Người thuộc nhóm theo nhóm tháng của Chế biến (cột NHÓM của sheet CÁN Ủ trùng nhóm Chế biến). */
App.crewModule({
  kind: 'cu', key: 'canu', title: 'Cán ủ', short: 'Cán ủ', roles: ['totruong', 'ketoan', 'lanhdao', 'kho'],
  headTitle: 'Cán ủ — chấm công theo nhóm × đơn vị',
  desc: 'Hằng ngày mỗi nhóm (N1, N2, N3) chấm công cho 3 đơn vị Chư Sê, Thu mua, Ia Lâu — mỗi đơn vị một cột, nhập sản lượng (tấn) ở tab Sản lượng ngày (hoặc ngay dưới tiêu đề cột) và chấm công người trong nhóm (đủ công 1, nửa công 0,5), không chia loại thành phẩm. Người thuộc nhóm theo Chế biến › Nhóm tháng. Tự tổng hợp vào sheet Chấm công.',
  team: () => App.DB.all('employees').filter(e => e.dept === 'CB' && !['DD', 'CT', 'XE'].includes(e.team)), teamLabel: 'Nhóm chế biến của tháng (chọn ở Chế biến › Nhóm tháng)',
  colNoun: 'cột', addLabel: 'Thêm cột', slTab: true, simpleMonth: true,
  memberGroups: true, groupKind: 'nm', groupCol: 'nhom',
  note: 'Ô là công ngày (đủ công = 1, tổ trưởng 1,1, nửa công 0,5). Mỗi nhóm 3 cột đơn vị Chư Sê / Thu mua / Ia Lâu, sản lượng (tấn) của cột nhập ngay dưới tiêu đề cột hoặc ở tab Sản lượng ngày. Tổng hợp tháng: công từng người theo cột nhóm × đơn vị, dòng cuối là sản lượng và tổng công từng cột.',
});

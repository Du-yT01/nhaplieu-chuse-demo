/* Phân hệ Nhập kho thành phẩm: 2 tab — Nhập theo ngày (m-slips.js) và Tổng hợp tháng (cộng từ phiếu ngày, bảng sản lượng
   khai thác & chế biến m-kcs.js). Đã bỏ phần nhập tay sản lượng khác (lái máy, chuyển pallet) và sản lượng làm ngày lễ. */
(function () {
  'use strict';
  const monthView = () => `<div style="display:flex;flex-direction:column;gap:14px;min-width:0">${App.goodsMonthCard()}<div>${App.goodsSummaryView()}</div></div>`;

  App.register({
    key: 'goods', title: 'Nhập kho thành phẩm', short: 'Nhập kho', roles: ['kho', 'ketoan', 'lanhdao'],
    render() {
      const ui = App.ui.goods;
      if (!['slips', 'sum'].includes(ui.tab)) ui.tab = 'slips';
      return App.head('Nhập kho thành phẩm', 'Nhập từng phiếu nhập kho hằng ngày; tab Tổng hợp tháng tự cộng lại từ các phiếu ngày.',
        App.tabs('goods.tab', [['slips', 'Nhập theo ngày'], ['sum', 'Tổng hợp tháng']], ui.tab))
        + App.moduleIssueBar('goods') + (App.period() ? (ui.tab === 'sum' ? monthView : App.goodsSlipsView)() : '');
    },
  });
})();

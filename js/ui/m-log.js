/* Nhật ký thay đổi (audit_logs) */
(function () {
  'use strict';
  const { A, DB, esc, F } = App;
  const ui = App.ui.log = Object.assign({ store: '', limit: 200 }, App.ui.log || {});
  const NAMES = {
    latex_trips: 'Phiếu giao nhận mủ', factory_shifts: 'Chấm công chế biến', ck_shifts: 'Chấm công CKCĐ + NT', ct_shifts: 'Chấm công chà thùng', cu_shifts: 'Chấm công cán ủ', xe_shifts: 'Chấm công xe nâng', qk_days: 'SL quy khô lái xe', dd_shifts: 'Tổ đánh đông', fg_slips: 'Phiếu nhập kho ngày',
    finished_goods: 'Nhập kho tháng', attendance: 'Chấm công', employees: 'Nhân viên', vehicles: 'Xe', drivers: 'Lái xe', regions: 'Khu vực', areas: 'Đội',
    periods: 'Tháng', teams: 'Tổ', attendance_codes: 'Mã công',
  };
  App.register({
    key: 'log', title: 'Nhật ký thay đổi', short: 'Nhật ký', hidden: true, roles: ['ketoan', 'lanhdao'], noStatus: true,
    render() {
      const logs = DB.all('audit_logs').filter(l => !ui.store || l.store === ui.store).sort((a, b) => b.ts.localeCompare(a.ts));
      return `<div class="pane-head"><div><div class="eyebrow">Mọi tháng</div><h2>Nhật ký thay đổi</h2><p>Mọi lần tạo, sửa, xóa dữ liệu đều được ghi lại kèm vai trò thực hiện.</p></div>
        <div class="toolbar"><select data-act="log-store" aria-label="Loại dữ liệu">${App.opts(Object.entries(NAMES), ui.store, 'Mọi loại dữ liệu')}</select><button class="btn sm" data-act="go" data-key="trips">← Quay lại</button></div></div>
        <div class="card flush"><div class="scroll tall sticky"><table><thead><tr><th>Lúc</th><th>Vai trò</th><th>Dữ liệu</th><th>Mã</th><th>Thao tác</th></tr></thead><tbody>
        ${logs.slice(0, ui.limit).map(l => `<tr><td class="nw small">${F.ts(l.ts)}</td><td class="small">${esc(A.ROLES[l.role] || l.role)}${l.user && l.user !== A.ROLES[l.role] ? ' · ' + esc(l.user) : ''}</td><td>${esc(NAMES[l.store] || l.store)}</td><td class="mono small">${esc(l.key)}</td><td>${{ create: 'Tạo', update: 'Sửa', delete: 'Xóa' }[l.action]}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Chưa có thay đổi nào kể từ khi nạp dữ liệu</td></tr>'}
        </tbody></table></div></div>${logs.length > ui.limit ? `<button class="btn" data-act="log-more">Xem thêm (${logs.length - ui.limit})</button>` : ''}`;
    },
  });
  App.on('change', 'log-store', el => { ui.store = el.value; App.render(); });
  App.on('click', 'log-more', () => { ui.limit += 200; App.render(); });
})();

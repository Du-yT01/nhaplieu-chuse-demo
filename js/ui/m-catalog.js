/* Phân hệ Danh mục: nhân viên, lái xe & xe, khu vực nhận mủ, mã chấm công & ngày lễ, định mức & đơn giá */
(function () {
  'use strict';
  const { E, A, DB, esc, F, Z } = App;
  const ui = App.ui.catalog = Object.assign({ tab: 'emp', q: '', dept: '' }, App.ui.catalog || {});
  const EMP_STATUS = { dang_lam: 'Đang làm', tam_nghi: 'Tạm nghỉ', nghi_viec: 'Nghỉ việc' };
  const VEH_STATUS = { dang_dung: 'Đang dùng', sua_chua: 'Sửa chữa', ngung: 'Ngừng dùng' };
  const GROUPS = E.CODE_GROUPS;
  const canC = () => A.can('catalog.edit');
  // Số bảo hiểm của từng người (dùng cho form Các khoản khấu trừ qua lương): Chư Sê hệ số lương, PC trách nhiệm, % thâm niên vượt khung; Thành Công mức lương
  const BH_COLS = () => (window.Factories.cur.id === 'thanhcong'
    ? [{ k: 'luong', h: 'Mức lương', label: 'Mức lương (bao gồm phụ cấp, chênh lệch, bảo lưu)', step: '1', show: v => F.n(v) }]
    : [{ k: 'hsl', h: 'Hệ số lương', label: 'Hệ số lương', step: '0.01', show: v => E.fmtNum(v, 2) },
      { k: 'pctn', h: 'PC trách nhiệm', label: 'PC trách nhiệm (hệ số)', step: '0.01', show: v => E.fmtNum(v, 2) },
      { k: 'tnvk', h: '% TNVK', label: '% thâm niên vượt khung (ví dụ 5 = 5%)', step: '0.01', pct: true, show: v => E.fmtNum(v * 100, 2) + '%' }]);

  /* ---------- nhân viên ---------- */
  function empView() {
    const q = ui.q.trim().toLowerCase();
    const list = DB.all('employees').filter(e => (!ui.dept || e.dept === ui.dept) && (!q || e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q) || (e.mst || '').includes(q) || (e.bankAcc || '').includes(q)))
      .sort((a, b) => a.id.localeCompare(b.id));
    const team = id => (DB.get('teams', id) || {}).name || id;
    return `<div class="toolbar"><input type="search" id="cat-q" placeholder="Tìm tên, mã, ${window.Factories.cur.mstLabel ? esc(window.Factories.mstLabel()) : 'MST'}, số TK" value="${esc(ui.q)}" data-act="cat-q" aria-label="Tìm nhân viên">
      <select data-act="cat-dept" aria-label="Bộ phận">${App.opts(Object.entries(E.DEPTS), ui.dept, 'Mọi bộ phận')}</select><span class="grow"></span>
      <span class="muted small">${list.length} nhân viên</span>${canC() ? '<button class="btn primary" data-act="emp-new">+ Nhân viên</button>' : ''}</div>
      <div class="card flush"><div class="scroll tall sticky" data-sk="emp"><table><thead><tr><th class="sc">Mã NV</th><th>Họ và tên</th><th>Giới tính</th><th>${esc(window.Factories.mstLabel())}</th><th>Số tài khoản</th><th>Ngân hàng</th><th>Bộ phận</th><th>Tổ</th><th>Chức danh</th>
        ${BH_COLS().map(c => `<th class="r">${esc(c.h)}</th>`).join('')}<th>Trạng thái</th><th>Làm việc</th></tr></thead><tbody>
      ${list.map(e => `<tr class="click" data-act="emp-edit" data-id="${e.id}"><td class="mono sc">${esc(e.id)}</td><td>${esc(e.name)}</td><td class="small">${esc(E.GENDERS[e.gender] || '')}</td><td class="mono small">${esc(e.mst)}</td><td class="mono small">${esc(e.bankAcc || '')}</td><td class="small">${esc(e.bank || '')}</td><td class="small">${esc(E.DEPTS[e.dept])}</td>
        <td class="small">${esc(team(e.team))}</td><td class="small">${esc(e.title)}</td>${BH_COLS().map(c => `<td class="r nw">${e[c.k] != null && e[c.k] !== '' ? esc(c.show(+e[c.k])) : ''}</td>`).join('')}
        <td><span class="chip ${e.status === 'dang_lam' ? 'ok' : e.status === 'nghi_viec' ? '' : 'warn'}">${EMP_STATUS[e.status]}</span></td><td class="small nw">${F.date(e.start)}${e.end ? ' → ' + F.date(e.end) : ''}</td></tr>`).join('')
        || `<tr><td colspan="${11 + BH_COLS().length}" class="empty">Không có nhân viên phù hợp</td></tr>`}</tbody></table></div></div>`;
  }
  function empForm(e, isNew) {
    return App.formModal({
      title: isNew ? 'Nhân viên mới' : `Nhân viên ${e.id}`, readonly: !canC(),
      note: isNew ? 'Mã nhân viên là khóa liên kết với phiếu, ca, tổ đánh đông, chấm công — không đổi được sau khi tạo.' : '',
      fields: [
        { k: 'id', label: 'Mã nhân viên', value: e.id, disabled: !isNew }, { k: 'name', label: 'Họ và tên', value: e.name },
        { k: 'gender', label: 'Giới tính', type: 'select', opts: Object.entries(E.GENDERS), value: e.gender || '', empty: '—' }, { k: 'mst', label: window.Factories.cur.mstLabel || 'Mã số thuế cá nhân', value: e.mst },
        { k: 'bankAcc', label: 'Số tài khoản', value: e.bankAcc || '' }, { k: 'bank', label: 'Ngân hàng (tên, chi nhánh)', value: e.bank || '' },
        { k: 'dept', label: 'Bộ phận', type: 'select', opts: Object.entries(E.DEPTS), value: e.dept },
        { k: 'team', label: 'Tổ sản xuất', type: 'select', opts: DB.all('teams').map(t => [t.id, t.name]), value: e.team, empty: '—' },
        { k: 'title', label: 'Chức danh', value: e.title },
        ...BH_COLS().map(c => ({ k: c.k, label: c.label, type: 'number', step: c.step, value: e[c.k] == null || e[c.k] === '' ? '' : c.pct ? +(+e[c.k] * 100).toFixed(4) : e[c.k] })),
        { k: 'status', label: 'Trạng thái', type: 'select', opts: Object.entries(EMP_STATUS), value: e.status },
        { k: 'start', label: 'Ngày bắt đầu', type: 'date', value: e.start }, { k: 'end', label: 'Ngày kết thúc', type: 'date', value: e.end },
      ],
      onSave: v => { BH_COLS().filter(c => c.pct && v[c.k] !== '' && v[c.k] != null).forEach(c => { v[c.k] = +v[c.k] / 100; }); return A.saveEmployee(Object.assign(v, { isNew })); },
      onDelete: isNew ? null : () => A.deleteEmployee(e.id),
    });
  }
  App.on('click', 'emp-new', () => {
    const ids = DB.all('employees').map(e => +e.id.replace(/\D/g, '') || 0);
    empForm({ id: 'NV' + String(Math.max(0, ...ids) + 1).padStart(3, '0'), name: '', gender: '', mst: '', bankAcc: '', bank: '', dept: 'CB', team: '', title: 'Công nhân', status: 'dang_lam', start: new Date().toISOString().slice(0, 10), end: '' }, true);
  });
  App.on('click', 'emp-edit', el => empForm(DB.get('employees', el.dataset.id), false));
  App.on('input', 'cat-q', el => { ui.q = el.value; clearTimeout(ui._t); ui._t = setTimeout(() => App.render(), 250); });
  App.on('change', 'cat-dept', el => { ui.dept = el.value; App.render(); });

  /* ---------- lái xe & xe ---------- */
  function fleetView() {
    const trips = DB.all('latex_trips');
    const veh = DB.all('vehicles');
    return `<div class="grid2">
      <div class="card flush"><div class="card-h"><h3>Lái xe</h3>${canC() ? '<button class="btn sm primary" data-act="drv-new">+ Lái xe</button>' : ''}</div>
        <div class="scroll"><table><thead><tr><th>Mã</th><th>Nhân viên</th><th>Xe gợi ý</th><th class="r">Phiếu</th><th>Trạng thái</th></tr></thead><tbody>
        ${DB.all('drivers').map(d => `<tr class="click" data-act="drv-edit" data-id="${d.id}"><td class="mono">${esc(d.id)}</td><td>${esc(App.empName(d.emp))} <span class="muted small">${esc(d.emp)}</span></td>
          <td class="mono">${esc((DB.get('vehicles', d.vehicle) || {}).plate || '—')}</td><td class="r">${trips.filter(t => t.driver === d.emp).length}</td><td><span class="chip ${d.status === 'dang_lam' ? 'ok' : ''}">${EMP_STATUS[d.status] || d.status}</span></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Chưa có lái xe</td></tr>'}</tbody></table></div></div>
      <div class="card flush"><div class="card-h"><h3>Phương tiện</h3>${canC() ? '<button class="btn sm primary" data-act="veh-new">+ Xe</button>' : ''}</div>
        <div class="scroll"><table><thead><tr><th>Biển số</th><th>Loại xe</th><th class="r">Phiếu</th><th>Trạng thái</th></tr></thead><tbody>
        ${veh.map(v => `<tr class="click" data-act="veh-edit" data-id="${v.id}"><td class="mono">${esc(v.plate)}</td><td>${esc(v.type)}</td><td class="r">${trips.filter(t => t.plate === v.plate).length}</td><td><span class="chip ${v.status === 'dang_dung' ? 'ok' : 'warn'}">${VEH_STATUS[v.status] || v.status}</span></td></tr>`).join('') || '<tr><td colspan="4" class="empty">Chưa có xe</td></tr>'}</tbody></table></div></div></div>
      <p class="muted small">Phiếu chuyến lưu biển số tại thời điểm giao nhận, nên một lái xe có thể đổi xe giữa các chuyến.</p>`;
  }
  const drvForm = (d, isNew) => App.formModal({
    title: isNew ? 'Thêm lái xe' : 'Lái xe ' + App.empName(d.emp), readonly: !canC(),
    note: 'Lái xe phải là nhân viên trong danh mục nhân sự (bộ phận lái xe).',
    fields: [{ k: 'emp', label: 'Nhân viên', type: 'select', opts: DB.all('employees').filter(e => e.dept === 'LX' || e.id === d.emp).map(e => [e.id, `${e.name} · ${e.id}`]), value: d.emp, empty: 'Chọn nhân viên', disabled: !isNew },
      { k: 'vehicle', label: 'Xe gợi ý (lái xe đổi được trên từng phiếu)', type: 'select', opts: DB.all('vehicles').map(v => [v.id, v.plate]), value: d.vehicle, empty: '—' },
      { k: 'status', label: 'Trạng thái', type: 'select', opts: Object.entries(EMP_STATUS), value: d.status }],
    onSave: v => A.saveDriver(Object.assign({ id: isNew ? undefined : d.id }, v, isNew ? {} : { emp: d.emp })),
    onDelete: isNew ? null : () => A.deleteDriver(d.id),
  });
  App.on('click', 'drv-new', () => drvForm({ emp: '', vehicle: '', status: 'dang_lam' }, true));
  App.on('click', 'drv-edit', el => drvForm(DB.get('drivers', el.dataset.id), false));
  const vehForm = (v, isNew) => App.formModal({
    title: isNew ? 'Thêm xe' : 'Xe ' + v.plate, readonly: !canC(),
    fields: [{ k: 'plate', label: 'Biển số', value: v.plate }, { k: 'type', label: 'Loại xe', value: v.type }, { k: 'status', label: 'Trạng thái', type: 'select', opts: Object.entries(VEH_STATUS), value: v.status }],
    onSave: x => A.saveVehicle(Object.assign({ id: isNew ? undefined : v.id }, x)), onDelete: isNew ? null : () => A.deleteVehicle(v.id),
  });
  App.on('click', 'veh-new', () => vehForm({ plate: '', type: 'Xe bồn chở mủ', status: 'dang_dung' }, true));
  App.on('click', 'veh-edit', el => vehForm(DB.get('vehicles', el.dataset.id), false));

  /* ---------- khu vực ---------- */
  function areaView() {
    const trips = DB.all('latex_trips');
    const kvs = DB.all('regions'), teams = DB.all('areas');
    const st = x => `<span class="chip ${x.status === 'dang_dung' ? 'ok' : ''}">${VEH_STATUS[x.status] || x.status}</span>`;
    const used = id => trips.filter(t => E.tripTeams(t).some(x => x.area === id)).length;
    return `<div class="grid2" style="grid-template-columns:minmax(260px,1fr) minmax(0,2fr)">
      <div class="card flush"><div class="card-h"><div><h3>Khu vực</h3><div class="muted small">Khu vực nhà máy nhận mủ</div></div>${canC() ? '<button class="btn sm primary" data-act="kv-new">+ Khu vực</button>' : ''}</div>
        <div class="scroll"><table><thead><tr><th>Mã</th><th>Khu vực</th><th class="r">Số đội</th><th>Trạng thái</th></tr></thead><tbody>
        ${kvs.map(r => `<tr class="click" data-act="kv-edit" data-id="${r.id}"><td class="mono">${esc(r.id)}</td><td class="b">${esc(r.name)}</td><td class="r">${teams.filter(a => a.region === r.id).length}</td><td>${st(r)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Chưa có khu vực</td></tr>'}</tbody></table></div></div>
      <div class="card flush"><div class="card-h"><div><h3>Đội</h3><div class="muted small">Mỗi đội thuộc một khu vực; lái xe chọn một hoặc nhiều đội trên phiếu</div></div>${canC() && kvs.length ? '<button class="btn sm primary" data-act="area-new">+ Đội</button>' : ''}</div>
        <div class="scroll"><table><thead><tr><th>Mã</th><th>Đội</th><th>Khu vực</th><th class="r">Phiếu</th><th>Trạng thái</th></tr></thead><tbody>
        ${teams.slice().sort((a, b) => (a.region || '').localeCompare(b.region || '') || a.name.localeCompare(b.name, 'vi', { numeric: true })).map(a => `<tr class="click" data-act="area-edit" data-id="${a.id}"><td class="mono">${esc(a.id)}</td><td>${esc(a.name)}</td>
          <td>${esc((DB.get('regions', a.region) || {}).name || '—')}</td><td class="r">${used(a.id)}</td><td>${st(a)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Chưa có đội</td></tr>'}</tbody></table></div></div></div>`;
  }
  const STATUS_OPTS = [['dang_dung', 'Đang dùng'], ['ngung', 'Ngừng dùng']];
  const kvForm = (r, isNew) => App.formModal({
    title: isNew ? 'Thêm khu vực' : 'Khu vực ' + r.name, readonly: !canC(),
    fields: [{ k: 'name', label: 'Tên khu vực', value: r.name }, { k: 'status', label: 'Trạng thái', type: 'select', opts: STATUS_OPTS, value: r.status }],
    onSave: x => A.saveRegion(Object.assign({ id: isNew ? undefined : r.id }, x)), onDelete: isNew ? null : () => A.deleteRegion(r.id),
  });
  App.on('click', 'kv-new', () => kvForm({ name: '', status: 'dang_dung' }, true));
  App.on('click', 'kv-edit', el => kvForm(DB.get('regions', el.dataset.id), false));
  const areaForm = (a, isNew) => App.formModal({
    title: isNew ? 'Thêm đội' : 'Đội ' + a.name, readonly: !canC(),
    fields: [{ k: 'name', label: 'Tên đội', value: a.name }, { k: 'region', label: 'Khu vực', type: 'select', opts: DB.all('regions').map(r => [r.id, r.name]), value: a.region },
      { k: 'status', label: 'Trạng thái', type: 'select', opts: STATUS_OPTS, value: a.status }],
    onSave: x => A.saveArea(Object.assign({ id: isNew ? undefined : a.id }, x)), onDelete: isNew ? null : () => A.deleteArea(a.id),
  });
  App.on('click', 'area-new', () => areaForm({ name: '', region: (DB.all('regions')[0] || {}).id, status: 'dang_dung' }, true));
  App.on('click', 'area-edit', el => areaForm(DB.get('areas', el.dataset.id), false));

  /* ---------- tổ ---------- */
  function teamView() {
    const emps = DB.all('employees');
    const list = DB.all('teams').slice().sort((a, b) => a.dept.localeCompare(b.dept) || a.id.localeCompare(b.id));
    return `<div class="toolbar"><span class="muted small grow">Tổ của nhân viên. Tổ đánh đông mã "DD", chà thùng "CT", xe nâng "XE" — mỗi tổ chấm ở phân hệ riêng; phân hệ Chế biến, Cán ủ lấy công nhân chế biến còn lại.</span>${canC() ? '<button class="btn primary" data-act="team-new">+ Tổ</button>' : ''}</div>
      <div class="card flush" style="max-width:820px"><div class="scroll"><table><thead><tr><th>Mã</th><th>Tên tổ</th><th>Bộ phận</th><th class="r">Nhân viên</th></tr></thead><tbody>
      ${list.map(t => `<tr class="click" data-act="team-edit" data-id="${esc(t.id)}"><td class="mono b">${esc(t.id)}</td><td>${esc(t.name)}</td><td class="small">${esc(E.DEPTS[t.dept] || t.dept)}</td>
        <td class="r">${emps.filter(e => e.team === t.id && e.status !== 'nghi_viec').length}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Chưa có tổ</td></tr>'}</tbody></table></div></div>`;
  }
  const teamForm = (t, isNew) => App.formModal({
    title: isNew ? 'Thêm tổ' : 'Tổ ' + t.name, readonly: !canC(),
    note: isNew ? 'Mã tổ là khóa gắn với nhân viên — không đổi được sau khi tạo.' : '',
    fields: [{ k: 'id', label: 'Mã tổ', value: t.id, disabled: !isNew }, { k: 'name', label: 'Tên tổ', value: t.name },
      { k: 'dept', label: 'Bộ phận', type: 'select', opts: Object.entries(E.DEPTS), value: t.dept }],
    onSave: v => A.saveTeam(Object.assign(v, { id: isNew ? v.id : t.id, isNew })), onDelete: isNew ? null : () => A.deleteTeam(t.id),
  });
  App.on('click', 'team-new', () => teamForm({ id: '', name: '', dept: 'CB' }, true));
  App.on('click', 'team-edit', el => teamForm(DB.get('teams', el.dataset.id), false));

  /* ---------- mã công & ngày lễ ---------- */
  function codeView() {
    const p = App.period();
    const canP = A.can('codes.edit');
    const codes = Object.values(E.codesOf(App.D()));
    return `<div class="grid2">
      <div class="card flush"><div class="card-h"><h3>Mã chấm công</h3>${canP ? '<button class="btn sm primary" data-act="code-new">+ Mã công</button>' : ''}</div>
        <div class="scroll"><table><thead><tr><th>Mã</th><th>Ý nghĩa</th><th>Nhóm</th></tr></thead><tbody>${codes.map(c => `<tr class="click" data-act="code-edit" data-id="${esc(c.id)}"><td class="mono b">${esc(c.id)}</td><td>${esc(c.label)}</td><td>${esc(GROUPS[c.group])}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="card flush"><div class="card-h"><div><h3>Ngày lễ tháng ${esc(App.plabel())}</h3><div class="muted small">Hệ số nhân công làm ngày lễ (mặc định ${E.HOL_RATE} = ${E.HOL_RATE * 100}%)</div></div>${canP && p ? '<button class="btn sm primary" data-act="hol-new">+ Ngày lễ</button>' : ''}</div>
        <div class="scroll"><table><thead><tr><th>Ngày</th><th>Tên ngày lễ</th><th class="r">Hệ số nhân</th></tr></thead><tbody>
        ${E.holidayList(p).map(h => `<tr class="click" data-act="hol-edit" data-day="${h.day}"><td class="mono b">${String(h.day).padStart(2, '0')}/${esc(App.pid.slice(5))}</td><td>${esc(h.name) || '<span class="muted">—</span>'}</td><td class="r mono">× ${esc(E.fmtNum(h.rate, (String(h.rate).split('.')[1] || '').length))}</td></tr>`).join('')
          || `<tr><td colspan="3" class="empty">${p ? 'Tháng này không có ngày lễ' : 'Chưa tạo tháng'}</td></tr>`}</tbody></table></div>
        <p class="small muted" style="margin:8px 12px">Ngày lễ được tô màu trên lịch phiếu chuyến, ca sản xuất, các tổ và chấm công. Hệ số nhân để kế toán tính lương ngày lễ, ứng dụng không tính lương.</p></div>
      </div>`;
  }
  /* ---------- định mức, hệ số, đơn giá: khai báo một chỗ cho mọi phân hệ chấm công (ghi chú cho kế toán, không tính lương) ---------- */
  const rateNum = v => (v == null ? '' : String(v));
  // Số theo tháng đang chọn: sửa áp dụng từ tháng đó trở đi, tháng trước giữ số cũ; mỗi dòng có lịch sử các lần đổi
  function rateView() {
    const can = canC(), D = App.D(), pid = App.pid, pl = p => p.slice(5) + '/' + p.slice(0, 4);
    const show = (r, v) => (v == null ? 'chưa có' : r.type === 'dg' ? F.n(v) : rateNum(v).replace('.', ','));
    const card = mod => {
      const def = E.RATE_DEFAULTS[mod], rows = E.rateList(D, mod, pid);
      return `<div class="card flush"><div class="card-h"><div><h3>${esc(def.title)}</h3>${def.note ? `<div class="muted small">${esc(def.note)}</div>` : ''}</div></div>
        <table><thead><tr><th>Hạng mục</th><th class="r">Giá trị ${esc(App.plabel())}</th></tr></thead><tbody>
        ${rows.map(r => {
          const later = r.hist.filter(h => (h.from || '') > pid);
          const hist = r.hist.length ? `<div class="muted small">Lịch sử: mặc định ${esc(show(r, r.def))}${r.hist.map(h => ` · ${h.from ? 'từ ' + pl(h.from) : 'ban đầu'}: ${esc(show(r, h.value))}`).join('')}</div>` : '';
          return `<tr><td style="white-space:normal">${esc(r.label)}<div class="muted small">${esc(E.RATE_TYPES[r.type])}${r.edited ? ` · <span class="warnc">đã sửa${r.from ? ' từ ' + pl(r.from) : ''}</span>${can && r.def != null ? ` · <button class="lnk small" data-act="rate-def" data-id="${esc(r.id)}" title="Về số mặc định ${esc(rateNum(r.def))} từ ${esc(App.plabel())}">về mặc định ${esc(show(r, r.def))}</button>` : ''}` : ''}</div>${hist}${later.length ? `<div class="small warnc">Tháng sau đã có số riêng (${later.map(h => pl(h.from)).join(', ')}) — giữ nguyên</div>` : ''}</td>
          <td class="r nw">${can ? `<input type="number" class="sl-in" min="0" step="any" inputmode="decimal" data-act="rate-in" data-id="${esc(r.id)}" value="${esc(rateNum(r.value))}" placeholder="chưa có" aria-label="${esc(def.title + ' · ' + r.label)}" style="width:${r.type === 'dg' ? 110 : 80}px">` : `<span class="mono">${r.value == null ? '—' : esc(r.type === 'dg' ? F.n(r.value) : E.fmtNum(r.value, (String(r.value).split('.')[1] || '').length))}</span>`}</td></tr>`;
        }).join('')}
        </tbody></table></div>`;
    };
    return `<p class="muted small">Định mức, hệ số, đơn giá của từng phân hệ chấm công khai báo ở đây; dòng ghi chú trên mỗi phân hệ tự lấy số này. Ứng dụng không tính lương — số dùng để kế toán đối chiếu. Để trống = chưa khai báo.${can ? '' : ' Vai trò này chỉ xem.'}</p>
      <div class="banner">Đang xem số của <b>${esc(App.plabel())}</b>. Sửa ở đây <b>áp dụng từ ${esc(App.plabel())} trở đi</b>; các tháng trước giữ số cũ. Muốn sửa tháng khác thì đổi tháng trên thanh trên cùng.</div>
      <div class="grid2">${E.rateModules().map(card).join('')}</div>`;
  }
  App.on('change', 'rate-in', el => App.run(() => A.saveRate(el.dataset.id, String(el.value).replace(',', '.'), App.pid), 'Đã lưu, áp dụng từ ' + App.plabel()));
  App.on('click', 'rate-def', el => App.run(() => A.saveRate(el.dataset.id, 'default', App.pid), 'Đã về số mặc định từ ' + App.plabel()));
  // Nút "Sửa" trên ghi chú định mức của các phân hệ → mở tab này
  App.on('click', 'go-rates', () => { ui.tab = 'rate'; App.go('catalog'); });
  const holForm = (h, isNew) => App.formModal({
    title: isNew ? 'Thêm ngày lễ tháng ' + App.plabel() : `Ngày lễ ${h.day}/${App.pid.slice(5)}`, readonly: !A.can('codes.edit'),
    fields: [{ k: 'day', label: 'Ngày (1–' + E.daysIn(App.pid) + ')', type: 'number', value: h.day }, { k: 'name', label: 'Tên ngày lễ', value: h.name },
      { k: 'rate', label: 'Hệ số nhân', type: 'number', step: 'any', value: h.rate, hint: 'vd 3 = 300% lương ngày thường' }],
    onSave: v => A.saveHoliday(App.pid, Object.assign(v, { oldDay: isNew ? null : h.day })), onDelete: isNew ? null : () => A.deleteHoliday(App.pid, h.day),
  });
  App.on('click', 'hol-new', () => holForm({ day: '', name: '', rate: E.HOL_RATE }, true));
  App.on('click', 'hol-edit', el => holForm(E.holidayList(App.period()).find(h => h.day === +el.dataset.day), false));
  const codeForm = (c, isNew) => App.formModal({
    title: isNew ? 'Mã công mới' : 'Mã công ' + c.id, readonly: !A.can('codes.edit'),
    fields: [{ k: 'id', label: 'Mã', value: c.id, disabled: !isNew }, { k: 'label', label: 'Ý nghĩa', value: c.label }, { k: 'group', label: 'Nhóm', type: 'select', opts: Object.entries(GROUPS), value: c.group }],
    onSave: v => A.saveCode(Object.assign(v, { id: isNew ? v.id : c.id })), onDelete: isNew ? null : () => A.deleteCode(c.id),
  });
  App.on('click', 'code-new', () => codeForm({ id: '', label: '', group: 'khong' }, true));
  App.on('click', 'code-edit', el => codeForm(E.codesOf(App.D())[el.dataset.id], false));

  App.register({
    key: 'catalog', title: 'Danh mục', short: 'Danh mục', roles: ['kho', 'totruong', 'ketoan', 'lanhdao'], noStatus: true,
    render() {
      const tabs = [['emp', 'Nhân viên'], ['team', 'Tổ'], ['fleet', 'Lái xe & xe'], ['area', 'Khu vực & đội'], ['code', 'Mã công & ngày lễ'], ['rate', 'Định mức & đơn giá']];
      const body = { emp: empView, team: teamView, fleet: fleetView, area: areaView, code: codeView, rate: rateView }[ui.tab] || empView;
      return `<div class="pane-head"><div><div class="eyebrow">Dùng chung các tháng</div><h2>Danh mục</h2>${canC() ? '<p>Bấm một dòng để sửa hoặc xóa; mục đã có dữ liệu thì chuyển trạng thái “Ngừng dùng / Nghỉ việc” thay vì xóa.</p>' : '<p>Vai trò này chỉ xem. Văn phòng / kế toán, Nhà máy / kho, Lãnh đạo được thêm, sửa, xóa danh mục.</p>'}</div><div class="toolbar">${App.tabs('catalog.tab', tabs, ui.tab)}<button class="btn sm" data-act="xlsx" data-kind="${{ emp: 'employees', team: 'teams', fleet: 'fleet', area: 'regionsAreas', code: 'codes' }[ui.tab] || 'catalog'}">↓ Xuất Excel</button></div></div>` + body();
    },
  });
})();

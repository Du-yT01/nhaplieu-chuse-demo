/* Phân hệ Chấm công: bảng tổng hợp chấm công tháng.
   Mỗi bộ phận tự chấm ở phân hệ của mình (Tổ Đánh Đông, Chế biến, Chà thùng, Xe nâng, Cán ủ, CKCĐ + NT; Lái xe theo phiếu giao nhận) → ngày có công tự hiện SP.
   Bộ phận chưa có phân hệ riêng (CKCĐ, Chà thùng…) chấm trực tiếp tại đây; mã nghỉ (P, Ô, CN…) ghi tay đè lên ô tự động. */
(function () {
  'use strict';
  const { E, A, DB, esc, F, Z } = App;
  const ui = App.ui.attendance = Object.assign({ tab: 'days', team: '', q: '', src: '' }, App.ui.attendance || {});
  const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const cg = x => F.n(x, Math.abs(x % 1) > 1e-9 ? 1 : 0);
  const fromLabel = a => a.from.map(s => E.ATT_SOURCES[s] || (E.CREWS[s] || {}).title || s).join(', ');
  const UNITS = (window.Factories && window.Factories.cur.units) || null;

  function data() {
    const pid = App.pid, n = E.daysIn(pid);
    const codes = E.codesOf(App.D());
    const att = Object.fromEntries(DB.all('attendance').filter(a => a.period === pid).map(a => [a.emp, a]));
    const work = E.autoWork(App.D(), pid);
    const start = pid + '-01', end = `${pid}-${n}`;
    const q = ui.q.trim().toLowerCase();
    const emps = DB.all('employees').filter(e => (!UNITS || E.attSource(e)) && (att[e.id] || work[e.id] || ((!e.start || e.start <= end) && (!e.end || e.end >= start) && e.status !== 'nghi_viec'))
      && (!ui.team || e.team === ui.team) && (!ui.src || E.attSource(e) === ui.src) && (!q || e.name.toLowerCase().includes(q)));
    const order = { CKCD: 0, CB: 1, LX: 2 };
    const uo = UNITS ? Object.fromEntries(UNITS.map((u, i) => [u.id, i])) : null;
    emps.sort((a, b) => (uo ? uo[E.attSource(a)] - uo[E.attSource(b)] : (order[a.dept] ?? 9) - (order[b.dept] ?? 9)) || a.id.localeCompare(b.id));
    return { pid, n, codes, att, work, emps };
  }
  // Một ô: mã ghi tay (ưu tiên) hoặc SP tự động từ bộ phận
  function cellInfo(Dt, e, d, kind) {
    const manual = (((Dt.att[e.id] || {})[kind]) || [])[d - 1] || '';
    const auto = kind === 'days' ? (Dt.work[e.id] || {})[d] : null;
    const code = kind === 'days' ? E.attCode(manual, auto) : manual;
    const g = manual ? ((Dt.codes[manual] || {}).group || 'x') : auto ? 'auto' : '';
    const flag = !!(auto && manual && manual !== 'SP' && manual !== 'L');
    const title = flag ? `Bộ phận ${fromLabel(auto)} đã chấm ${cg(auto.cong)} công nhưng ở đây ghi ${manual}` : auto && !manual ? `Tự động từ ${fromLabel(auto)} · ${cg(auto.cong)} công` : '';
    // Ngày công sản phẩm tự động dưới 1 công: ô ghi 1/2 SP
    const half = !!(auto && !manual && E.attLabel('SP', auto) !== 'SP');
    return { manual, auto, code, g, flag, title, half };
  }
  const codeList = (Dt, kind, auto) => (kind === 'sang' ? [['', '·'], ['SP', 'SP']] : [['', auto ? E.attLabel('SP', auto) : '·']].concat(Object.keys(Dt.codes).map(c => [c, c])));

  function view() {
    const Dt = data();
    const { pid, n, codes, emps } = Dt;
    const hol = (App.period() || {}).holidays || [];
    const ro = !App.can('attendance.edit');
    const kind = ui.tab === 'sang' ? 'sang' : 'days';
    const dayHead = Array.from({ length: n }, (_, i) => { const d = new Date(+pid.slice(0, 4), +pid.slice(5) - 1, i + 1); return `<th class="${hol.includes(i + 1) ? 'hol' : ''}" title="${WD[d.getDay()]}">${i + 1}<br><span class="muted">${WD[d.getDay()]}</span></th>`; }).join('');
    const rows = emps.map(e => {
      let cells = '';
      const cnt = { sp: 0, tg: 0, nghi: 0, bhxh: 0 };
      let cong = 0, cs = 0;
      for (let d = 1; d <= n; d++) {
        const c = cellInfo(Dt, e, d, kind);
        const grp = c.code && (codes[c.code] || {}).group;
        if (grp in cnt) cnt[grp]++;
        if (c.code === 'SP' || c.code === 'L') cs++;
        if (c.auto && (!c.manual || c.manual === 'SP' || c.manual === 'L')) cong += c.auto.cong;
        cells += `<td class="${c.flag ? 'flag' : ''}"${c.title ? ` title="${esc(c.title)}"` : ''}><select class="g-${c.g}${c.half ? ' half' : ''}" data-act="cc-set" data-emp="${e.id}" data-d="${d}" aria-label="${esc(e.name)} ngày ${d}"${ro ? ' disabled' : ''}>${App.opts(codeList(Dt, kind, c.auto), c.manual)}</select></td>`;
      }
      const src = E.attSource(e);
      return `<tr><td class="sc">${esc(e.name)}<div class="muted small">${esc(e.id)} · ${esc(e.team)} · <span class="${E.attAuto(src) ? 'okc' : ''}">${esc(E.ATT_SOURCES[src])}</span></div></td>${cells}
        ${kind === 'days' ? `<td class="r b">${Z(cnt.sp, F.n)}</td><td class="r">${Z(cong, cg)}</td><td class="r">${Z(cnt.tg, F.n)}</td><td class="r">${Z(cnt.nghi, F.n)}</td><td class="r">${Z(cnt.bhxh, F.n)}</td>` : `<td class="r b">${Z(cs, F.n)}</td>`}
        <td>${ro || (kind === 'days' && E.attAuto(src)) ? '' : `<button class="btn ghost sm" data-act="cc-fill" data-emp="${e.id}" title="Điền SP vào các ô trống">Điền SP</button>`}</td></tr>`;
    }).join('');
    const bySrc = E.groupBy(DB.all('employees').filter(e => e.status !== 'nghi_viec'), e => E.attSource(e));
    return `
      ${UNITS ? `<div class="note small">Chấm công theo ${UNITS.length} bộ phận: ${UNITS.map(u => `<b>${esc(u.name)}</b>`).join(', ')}. <b>Lái xe</b> tự có SP ngày có phiếu giao nhận${UNITS.some(u => u.crews) ? '; ' + UNITS.filter(u => u.crews).map(u => `<b>${esc(u.name)}</b> tự lấy công từ ${u.crews.map(k => esc(E.CREWS[k].title)).join(', ')}`).join('; ') : ''}; các bộ phận khác chấm trực tiếp tại đây (nút “Điền SP” điền nhanh các ô trống).</div>` : `<div class="note small">Mỗi bộ phận tự chấm công ở phân hệ của mình — <b>Tổ Đánh Đông</b>, <b>Chế biến</b>, <b>Chà thùng</b>, <b>Xe nâng</b>, <b>Cán ủ</b>, <b>CKCĐ + NT</b>; <b>Lái xe</b> theo ngày có phiếu giao nhận — và tự tổng hợp vào đây (ô <span class="chip ok">SP</span> xanh nghiêng).
        Bộ phận chưa có phân hệ riêng chấm trực tiếp tại đây. Ngày nghỉ (P, Ô, CN…) chọn mã đè lên ô tự động; chọn lại “SP” (ô trống) để trả về tự động.</div>`}
      <div class="toolbar">${App.tabs('attendance.tab', [['days', 'Chấm công tháng'], ['sang', 'Ăn ca sáng']], ui.tab)}
        <select data-act="cc-src" aria-label="Bộ phận">${App.opts(Object.entries(E.ATT_SOURCES).map(([k, l]) => [k, `${l} (${(bySrc[k] || []).length})`]), ui.src, 'Mọi bộ phận')}</select>
        <select data-act="cc-team" aria-label="Tổ">${App.opts(DB.all('teams').filter(t => !UNITS || UNITS.some(u => u.teams.includes(t.id))).map(t => [t.id, t.name]), ui.team, 'Mọi tổ')}</select>
        <input type="search" id="cc-q" placeholder="Tìm tên" value="${esc(ui.q)}" data-act="cc-q" aria-label="Tìm"><span class="grow"></span>
        <span class="muted small">${emps.length} người</span><button class="btn sm" data-act="xlsx" data-kind="attendance">↓ Xuất Excel</button></div>
      <div class="legend toolbar small muted d-only">${Object.values(codes).map(c => `<span><b class="mono">${esc(c.id)}</b> ${esc(c.label)}</span>`).join(' · ')}</div>
      ${App.mobile() ? mobileDay(Dt, ro, kind, hol) : `<div class="card flush"><div class="scroll tall sticky" data-sk="cc"><table class="cc"><thead><tr><th class="sc">Họ và tên · bộ phận chấm</th>${dayHead}
        ${kind === 'days' ? '<th class="r">SP</th><th class="r" title="Tổng công bộ phận đã chấm (tổ trưởng 1,1; nửa công 0,5)">Công BP</th><th class="r">TG</th><th class="r">Nghỉ HL</th><th class="r">BHXH</th>' : '<th class="r">Công ca sáng</th>'}<th></th></tr></thead>
        <tbody>${rows || `<tr><td colspan="${n + 8}"><div class="empty"><b>Chưa có nhân viên</b></div></td></tr>`}</tbody></table></div></div>`}
      <p class="small muted">SP = số ngày công sản phẩm (tự động + ghi tay). Công BP = tổng công các bộ phận đã chấm (có công 1,1 / 0,5; lái xe 1 công mỗi ngày có phiếu). Ô viền đỏ: bộ phận đã chấm công nhưng ở đây ghi mã nghỉ.</p>`;
  }
  // Điện thoại: chấm theo từng ngày — chọn ngày ở dải trên, mỗi người một dòng với mã công
  function mobileDay(Dt, ro, kind, hol) {
    const { n, emps } = Dt;
    if (!ui.day || ui.day > n) { const t = new Date(); ui.day = t.toISOString().slice(0, 7) === App.pid ? t.getDate() : 1; }
    const d = ui.day;
    const days = Array.from({ length: n }, (_, i) => {
      const x = i + 1, done = emps.filter(e => cellInfo(Dt, e, x, kind).code).length;
      return `<button class="day ${hol.includes(x) ? 'hol' : ''} ${done ? '' : 'empty'}" aria-pressed="${x === d}" data-act="cc-day" data-d="${x}"><span class="d">${String(x).padStart(2, '0')}${hol.includes(x) ? ' · lễ' : ''}</span><span class="v">${done ? done + '/' + emps.length : '—'}</span></button>`;
    }).join('');
    const info = emps.map(e => [e, cellInfo(Dt, e, d, kind)]);
    const empty = info.filter(([, c]) => !c.code).length;
    const rows = info.map(([e, c]) => `<div class="m-row${c.code === 'SP' || c.code === 'L' ? ' on' : ''}" style="grid-template-columns:minmax(0,1fr) auto"><span>${esc(e.name)}<div class="muted small">${esc(e.id)} · ${esc(e.team)}${c.auto && !c.manual ? ` · <span class="okc">tự động: ${esc(fromLabel(c.auto))}</span>` : ''}${c.flag ? ' · <span class="flag">bộ phận đã chấm công</span>' : ''}</div></span>
        <select class="g-${c.g}${c.half ? ' half' : ''}" id="ccm-${e.id}" data-act="cc-set" data-emp="${e.id}" data-d="${d}" aria-label="${esc(e.name)} ngày ${d}"${ro ? ' disabled' : ''}>${App.opts(codeList(Dt, kind, c.auto), c.manual)}</select></div>`).join('');
    return `<div class="card"><div class="days">${days}</div></div>
      <div class="toolbar"><b>Ngày ${String(d).padStart(2, '0')}/${App.pid.slice(5)}</b><span class="muted small">${emps.length - empty}/${emps.length} người có công</span><span class="grow"></span>
        ${ro || !empty ? '' : `<button class="btn sm primary" data-act="cc-fillday" data-d="${d}">Điền SP cho ${empty} người trống</button>`}</div>
      <div class="m-people">${rows || '<div class="empty"><b>Chưa có nhân viên</b></div>'}</div>`;
  }
  App.on('click', 'cc-day', el => { ui.day = +el.dataset.d; App.render(); });
  App.on('click', 'cc-fillday', el => {
    const kind = ui.tab === 'sang' ? 'sang' : 'days';
    const Dt = data();
    const ids = Dt.emps.filter(e => !cellInfo(Dt, e, +el.dataset.d, kind).code).map(e => e.id);
    App.run(() => A.fillDay(App.pid, +el.dataset.d, ids, 'SP', kind), `Đã điền SP cho ${ids.length} người`);
  });
  App.on('change', 'cc-set', el => {
    const kind = ui.tab === 'sang' ? 'sang' : 'days';
    App.run(() => A.setAttendance(App.pid, el.dataset.emp, +el.dataset.d, el.value, kind));
  });
  App.on('click', 'cc-fill', el => App.run(() => A.fillAttendance(App.pid, el.dataset.emp, 'SP', ui.tab === 'sang' ? 'sang' : 'days'), 'Đã điền SP vào các ô trống'));
  App.on('change', 'cc-team', el => { ui.team = el.value; App.render(); });
  App.on('change', 'cc-src', el => { ui.src = el.value; App.render(); });
  App.on('input', 'cc-q', el => { ui.q = el.value; clearTimeout(ui._t); ui._t = setTimeout(() => App.render(), 250); });

  App.register({
    key: 'attendance', title: 'Chấm công', short: 'Chấm công', roles: ['totruong', 'ketoan', 'lanhdao'],
    render() { return App.head('Chấm công', 'Tổng hợp chấm công tháng của mọi nhân viên: tự lấy từ chấm công của từng bộ phận, cộng phần chấm trực tiếp và mã nghỉ.') + App.moduleIssueBar('attendance') + (A.can('attendance.edit') ? '' : `<div class="banner warn">Vai trò “${esc(A.ROLES[A.ctx.role])}” chỉ được xem. Muốn chấm công, chọn vai trò <b>Tổ trưởng</b> hoặc <b>Văn phòng / kế toán</b> ở thanh trên cùng.</div>`) + (App.period() ? view() : ''); },
  });
})();

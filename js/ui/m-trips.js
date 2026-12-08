/* Phân hệ Giao nhận mủ:
   01 Lái xe nhập phiếu tại khu vực (chọn một đội, kg 5 loại: nước, tạp/chén, đông khối, dây, NL) → 02 Nhà máy kiểm đếm, xác nhận thực nhận
   → 03 Giao nhận ngày: một bảng đối chiếu kg tại đội / nhà máy nhận / chênh, nhập DRC, ra quy khô · Tổng tháng: kg và quy khô theo từng lái xe. */
(function () {
  'use strict';
  const { E, A, DB, esc, F, Z } = App;
  const ui = App.ui.trips = Object.assign({ tab: '', q: '', kv: '', day: '', fst: 'cho_xn', editId: '', form: false, est: '', eday: '', tmId: null, src: 'lx' }, App.ui.trips || {});
  const K = E.KG_KEYS, L = E.KG_LABEL;
  // Thành Công: lái xe nhập DRC từng KV × loại mủ; nhà máy cân chung tạp/chén, đông khối, dây, NL một phiếu nên chỉ xác nhận 2 cột mủ nước / tổng mủ đông
  const FAC = (window.Factories && window.Factories.cur) || {};
  const tdOf = o => E.sum(E.TD_KEYS, k => +(o || {})[k] || 0), nuocOf = o => E.sum(E.NUOC_KEYS, k => +(o || {})[k] || 0);
  const CF = (FAC.confirmTd ? [['n', E.NUOC_KEYS.length > 1 ? 'Mủ nước (loại 1 + loại 2)' : 'Mủ nước', nuocOf], ['td', 'Mủ đông (tạp, đông khối, dây, NL)', tdOf]] : K.map(k => [k, L[k], o => +o[k] || 0]))
    // Thành Công: mủ nước tươi đông bồn (ĐB) nhà máy cân riêng, lái xe không ghi — cộng vào mủ nước khi so với phiếu
    .concat(FAC.confirmDb ? [['db', 'Mủ nước tươi đông bồn (ĐB)', o => +(o || {}).db || 0]] : []);
  const totC = o => tot(o) + (+(o || {}).db || 0);
  // Nhà máy bật tripSheet: xuất bảng giao nhận theo mẫu Excel (ngày × đội × KV × lái xe, nhận tại đội / tại nhà máy)
  const sheetBtn = () => (FAC.tripSheet ? '<button class="btn sm" data-act="xlsx" data-kind="tripTC" title="Bảng giao nhận theo mẫu Excel của nhà máy">↓ Bảng giao nhận</button>' : '');
  const drcTxt = x => (x == null || x === '' ? '' : E.fmtNum(+x, Math.abs(x % 1) > 1e-9 ? 2 : 0) + '%');
  const teamName = id => (DB.get('areas', id) || {}).name || id || '—';
  const regionName = id => (DB.get('regions', id) || {}).name || id || '—';
  const teamsText = t => E.tripTeams(t).map(x => teamName(x.area)).join(', ') || '—';
  const kvText = t => E.tripRegions(t).map(regionName).join(', ') || '—';
  const tot = E.tripTotal;
  const kgFmt = x => E.fmtNum(x, Math.abs(x % 1) > 1e-9 ? 1 : 0);
  const badge = t => (t.status === 'da_xn' ? '<span class="chip ok">✓ Đã xác nhận</span>' : '<span class="chip warn">◷ Chờ nhà máy</span>');
  const isDriver = () => A.ctx.role === 'laixe';
  const TABS = [['entry', 'Lái xe nhập phiếu', '✎', 'Bước 01 · Tại đội nhận mủ'], ['factory', 'Nhà máy xác nhận', '▣', 'Bước 02 · Kiểm đếm thực nhận'],
    ['day', 'Giao nhận ngày', '◔', 'Bước 03 · DRC & quy khô'], ['month', 'Tổng tháng', 'Σ', 'Kg và quy khô theo lái xe']];
  // Lái xe: tab nhập phiếu và tổng tháng (quy khô) của mình; các vai trò khác (gồm nhà máy / kho — được tạo phiếu) đủ 4 tab
  const tabsFor = () => (isDriver() ? [TABS[0], ['month', 'Quy khô của tôi', 'Σ', 'Kg và quy khô trong tháng']] : TABS);
  // Nhà máy có đơn vị thu mua (Thành Công): tab nhập phiếu có thêm nút chuyển Phiếu lái xe / Thu mua (không cho lái xe)
  const hasTm = () => FAC.thuMua && !isDriver();
  const srcOf = () => (hasTm() && ui.src === 'tm' ? 'tm' : 'lx');
  const srcBar = () => (hasTm() ? `<div class="gn-steps gn-src" role="tablist">${[['lx', 'Phiếu lái xe', '✎', 'Lái xe giao mủ tại đội · KV'], ['tm', 'Thu mua', '⌂', 'Hộ tiểu điền · mủ nước, đông tạp']].map(([k, l, ico, sub]) => `<button role="tab" aria-selected="${k === srcOf()}" data-act="gn-src" data-val="${k}"><span class="gn-ico">${ico}</span><span><b>${esc(l)}</b><small>${esc(sub)}</small></span></button>`).join('')}</div>` : '');
  // Phiếu được sửa / xóa: lái xe chỉ phiếu của mình; nhà máy / kho chỉ phiếu do nhà máy / kho tạo
  const ownTrip = t => (!isDriver() || t.driver === A.ctx.driverEmp) && (A.ctx.role !== 'kho' || t.createdBy === 'kho');
  const curTab = () => { const ok = tabsFor().map(t => t[0]); return ok.includes(ui.tab) ? ui.tab : ok[0]; };
  const activeRegions = val => DB.all('regions').filter(r => r.status === 'dang_dung' || r.id === val);
  // Một lái xe có thể chạy xe khác nhau theo ngày: gợi ý xe của phiếu gần nhất, rồi các xe lái xe đã chạy, rồi xe mặc định trong danh mục
  const defaultPlate = emp => { const dr = DB.all('drivers').find(x => x.emp === emp); return dr && dr.vehicle ? (DB.get('vehicles', dr.vehicle) || {}).plate || '' : ''; };
  const platesOf = emp => [...new Set(DB.all('latex_trips').filter(t => t.driver === emp && t.plate).sort(byNewest).map(t => t.plate).concat(defaultPlate(emp)).filter(Boolean))];
  // Dropdown số xe: nhóm "xe đã chạy" của lái xe trước, rồi các xe đang dùng trong danh mục; giữ số xe cũ của phiếu nếu xe đã ngừng dùng
  const plateOptions = (emp, cur) => {
    const active = DB.all('vehicles').filter(x => x.status === 'dang_dung').map(x => x.plate);
    const mine = (emp ? platesOf(emp) : []).filter(p => active.includes(p) || p === cur);
    const rest = active.filter(p => !mine.includes(p)).sort();
    if (cur && !mine.includes(cur) && !rest.includes(cur)) mine.unshift(cur);
    const o = list => list.map(p => `<option value="${esc(p)}"${p === cur ? ' selected' : ''}>${esc(p)}</option>`).join('');
    return `<option value=""${cur ? '' : ' selected'}>-- Chọn số xe --</option>${mine.length ? `<optgroup label="Xe đã chạy">${o(mine)}</optgroup>` : ''}${rest.length ? `<optgroup label="${mine.length ? 'Xe khác' : 'Xe trong danh mục'}">${o(rest)}</optgroup>` : ''}`;
  };
  // Mọi đội đang dùng (đội không gắn cố định với một KV; KV chọn riêng trên phiếu)
  const teamsOf = (keep = []) => DB.all('areas').filter(a => a.status === 'dang_dung' || keep.includes(a.id)).sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));

  function trips() {
    let list = DB.all('latex_trips').filter(t => t.period === App.pid && !E.isThuMua(t));
    if (isDriver()) list = list.filter(t => t.driver === A.ctx.driverEmp);
    return list;
  }
  const byNewest = (a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '') || b.id.localeCompare(a.id);
  const kpi = (label, v, sub = '') => `<div class="kpi"><div class="s">${label}</div><div class="v">${v}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
  const kgSplit = o => (o ? `<div class="muted small mono">${CF.map(([, , f]) => kgFmt(f(o))).join(' · ')}</div>` : '');
  const matchQ = (t, q) => !q || [t.id, App.empName(t.driver), t.plate, kvText(t), teamsText(t)].join(' ').toLowerCase().includes(q);
  // Thẻ phiếu cho điện thoại (thay một dòng bảng)
  function tripCard(t, act) {
    const p = tot(t.p), x = t.confirm ? tot(t.confirm) : null;
    return `<button class="m-card" data-act="${act}" data-id="${t.id}">
      <div class="m-top"><b>${isDriver() ? `${F.date(t.date)}${t.time ? ' · ' + esc(t.time) : ''}` : esc(App.empName(t.driver))}</b>${badge(t)}</div>
      <div class="muted small">${isDriver() ? '' : `${F.dm(t.date)}${t.time ? ' · ' + esc(t.time) : ''} · `}${esc(teamsText(t))} · ${esc(kvText(t))} · <span class="mono">${esc(t.plate)}</span> · <span class="mono">${esc(t.id)}</span></div>
      <div class="m-kg">${K.map(k => `<div><span>${L[k]}</span>${kgFmt(+t.p[k] || 0)}</div>`).join('')}<div><span>Tổng phiếu</span><b>${F.kg(p)}</b></div></div>
      ${x !== null ? `<div class="small">Nhà máy nhận <b>${F.kg(x)} kg</b>${x - p ? ` · <span class="warnc b">chênh ${x - p > 0 ? '+' : ''}${kgFmt(x - p)}</span>` : ' · khớp phiếu'}${(q => (q ? (q.missing ? ' · <span class="warnc">quy khô chờ DRC</span>' : ` · quy khô <b>${F.kg(q.all)} kg</b>`) : ''))(E.tripQkTotal(App.D(), t))}</div>` : ''}
    </button>`;
  }
  // phiếu có kết chuyển: ghi thêm dưới tổng phiếu
  const kcTag = t => (t.kc ? `<div class="kc-tag">KC ${F.kg(tot(t.kc.p))}${t.kc.confirm ? ' · NM ' + F.kg(tot(t.kc.confirm)) : ''}</div>` : '');
  const noTrips = msg => `<div class="card empty"><b>${msg}</b></div>`;

  function stepBar(tab) {
    if (tabsFor().length < 2) return '';
    return `<div class="gn-steps" role="tablist">${tabsFor().map(([k, l, ico, sub]) => `<button role="tab" aria-selected="${k === tab}" data-act="gn-tab" data-val="${k}"><span class="gn-ico">${ico}</span><span><b>${esc(l)}</b><small>${esc(sub)}</small></span></button>`).join('')}</div>`;
  }

  /* ---------- 01 · Lái xe nhập phiếu: danh sách phiếu đã nhập + form nhập / sửa ---------- */
  const canNew = () => App.can('trip.create') && !(isDriver() && !A.ctx.driverEmp);
  function entryList() {
    const all = trips();
    const done = all.filter(t => t.status === 'da_xn');
    const n = E.daysIn(App.pid);
    const list = all.filter(t => (!ui.est || t.status === ui.est) && (!ui.eday || +t.date.slice(8) === +ui.eday)).sort(byNewest);
    const sumP = E.sum(list, t => tot(t.p)), sumX = E.sum(list.filter(t => t.confirm), t => tot(t.confirm)), sumPx = E.sum(list.filter(t => t.confirm), t => tot(t.p));
    const editable = t => t.status !== 'da_xn' && ownTrip(t) && App.can('trip.edit');
    const qc = {}, qkCell = t => { const q = E.tripQkTotal(App.D(), t, qc); return q === null ? '<span class="muted">—</span>' : `<b>${F.kg(q.all)}</b>${q.missing ? '<div class="small warnc">chờ DRC</div>' : ''}`; };
    const newBtn = canNew() ? '<button class="btn primary" data-act="gn-new">＋ Nhập phiếu mới</button>' : '';
    const rows = list.map(t => {
      const p = tot(t.p), x = t.confirm ? tot(t.confirm) : null;
      return `<tr class="click" data-act="gn-open" data-id="${t.id}"><td class="sc"><b class="mono small">${esc(t.id)}</b></td><td class="nw">${F.dm(t.date)}<div class="muted small">${esc(t.time || '')}</div></td>
        ${isDriver() ? '' : `<td>${esc(App.empName(t.driver))}</td>`}<td class="mono small">${esc(t.plate)}</td><td>${esc(teamsText(t))}<div class="muted small">${esc(kvText(t))}</div></td>
        ${K.map(k => `<td class="r">${Z(+t.p[k] || 0, kgFmt)}</td>`).join('')}<td class="r b">${F.kg(p)}${kcTag(t)}</td>
        <td class="r">${x === null ? '<span class="muted">—</span>' : F.kg(x)}</td><td class="r ${x !== null && x - p ? 'warnc b' : 'muted'}">${x === null ? '—' : (x - p > 0 ? '+' : '') + kgFmt(x - p)}</td>
        <td class="r">${qkCell(t)}</td><td>${badge(t)}</td><td class="nw">${editable(t) ? `<button class="btn sm" data-act="gn-edit" data-id="${t.id}">Sửa</button> <button class="btn sm danger" data-act="gn-del" data-id="${t.id}">Xóa</button>` : ''}</td></tr>`;
    }).join('');
    const cols = (isDriver() ? 11 : 12) + K.length;
    return `
      ${isDriver() && !A.ctx.driverEmp ? '<div class="banner warn">Chọn lái xe trên thanh trên cùng để xem và nhập phiếu của mình.</div>' : ''}
      <div class="kpis">${kpi(isDriver() ? 'Phiếu đã nhập' : 'Số phiếu', F.n(all.length), 'Trong tháng ' + esc(App.plabel()))}${kpi('Chờ nhà máy', F.n(all.length - done.length), 'Còn sửa, xóa được')}${kpi('Đã xác nhận', F.n(done.length))}${kpi('Tổng trên phiếu', F.kg(E.sum(all, t => tot(t.p))) + ' kg', 'Nhà máy nhận ' + F.kg(E.sum(done, t => tot(t.confirm))) + ' kg')}</div>
      <div class="card flush"><div class="card-h"><div><h3>${isDriver() ? 'Phiếu tôi đã nhập' : 'Phiếu lái xe đã nhập'}</h3><div class="muted small">Bấm một phiếu để xem chi tiết; phiếu chờ nhà máy còn sửa, xóa được</div></div>
        <div class="toolbar"><select data-act="gn-f" data-k="eday" aria-label="Ngày">${App.opts(Array.from({ length: n }, (_, i) => [i + 1, `Ngày ${String(i + 1).padStart(2, '0')}`]), ui.eday, 'Cả tháng')}</select>
          <select data-act="gn-f" data-k="est" aria-label="Trạng thái">${App.opts(Object.entries(E.TRIP_STATUS), ui.est, 'Tất cả trạng thái')}</select>
          <button class="btn sm" data-act="xlsx" data-kind="trips">↓ Xuất Excel</button>${sheetBtn()}<span class="d-only">${newBtn}</span></div></div>
${App.mobile() ? `</div><div class="m-list">${list.map(t => tripCard(t, 'gn-open')).join('') || noTrips(canNew() ? 'Chưa có phiếu — bấm “＋ Nhập phiếu mới”' : 'Chưa có phiếu')}</div>
        ${list.length ? `<p class="small muted">${list.length} phiếu · trên phiếu ${F.kg(sumP)} kg · nhà máy nhận ${F.kg(sumX)} kg</p>` : ''}
        ${canNew() ? `<div class="toolbar gn-actions" style="margin:0">${newBtn}</div>` : ''}`
      : `<div class="scroll tall sticky" data-sk="gn-mine"><table class="small-tbl"><thead><tr><th class="sc">Mã phiếu</th><th>Ngày · giờ về</th>${isDriver() ? '' : '<th>Lái xe</th>'}<th>Số xe</th><th>Đội / KV</th>
          ${K.map(k => `<th class="r">${L[k]}</th>`).join('')}<th class="r">Tổng phiếu</th><th class="r">Nhà máy nhận</th><th class="r">Chênh</th><th class="r">Quy khô (kg)</th><th>Trạng thái</th><th></th></tr></thead>
          <tbody>${rows || `<tr><td colspan="${cols}"><div class="empty"><b>Chưa có phiếu</b>${canNew() ? 'Bấm “＋ Nhập phiếu mới” để nhập phiếu nhận mủ.' : ''}</div></td></tr>`}</tbody>
          ${list.length ? `<tfoot><tr><td class="sc" colspan="${isDriver() ? 4 : 5}">Tổng · ${list.length} phiếu</td>${K.map(k => `<td class="r">${F.kg(E.sum(list, t => +t.p[k] || 0))}</td>`).join('')}<td class="r">${F.kg(sumP)}</td><td class="r">${F.kg(sumX)}</td><td class="r">${kgFmt(sumX - sumPx)}</td><td class="r">${F.kg(E.sum(list, t => (E.tripQkTotal(App.D(), t, qc) || { all: 0 }).all))}</td><td colspan="2"></td></tr></tfoot>` : ''}</table></div></div>`}`;
  }

  // Đội của khu vực: chọn một đội (phiếu cũ nhiều đội thì chọn sẵn đội đầu tiên)
  const teamBoxes = (region, chosen, dis) => {
    const list = teamsOf(chosen), pick = chosen[0];
    return list.map(a => `<label class="area"><input type="radio" name="gn-team" data-act="gn-team" value="${a.id}"${a.id === pick ? ' checked' : ''}${dis}><span>${esc(a.name)}</span></label>`).join('')
      || '<span class="muted small">Chưa có đội trong danh mục</span>';
  };
  // Khối lượng theo KV: mỗi dòng một KV của đội × 5 loại mủ (Thành Công: dưới ô kg là ô DRC %); thêm / bớt dòng
  const drcBox = (l, k, dis) => (FAC.driverDrc ? `<input type="number" class="drc-lx" min="0" max="100" step="0.01" inputmode="decimal" data-act="gn-drc" data-k="${k}"${(l._auto || []).includes(k) ? ' data-auto="1"' : ''} value="${l.drc && l.drc[k] != null ? esc(l.drc[k]) : ''}" placeholder="DRC %" aria-label="${L[k]} · DRC (%)"${dis}>` : '');
  // DRC lần trước của đội × KV (phiếu lái xe gần nhất không sau ngày phiếu, từng loại mủ có DRC) — ô DRC trống thì điền sẵn, sửa được
  const lastDrc = (team, region, date, skip) => {
    const out = {};
    if (!FAC.driverDrc || !team || !region) return out;
    DB.all('latex_trips').filter(t => !E.isThuMua(t) && t.id !== skip && (!date || t.date <= date) && E.tripTeams(t).some(x => x.area === team)).sort(byNewest)
      .forEach(t => E.tripLines(t).filter(l => l.region === region).forEach(l => K.forEach(k => { if (out[k] == null && l.drc[k] != null && l.drc[k] !== '') out[k] = l.drc[k]; })));
    return out;
  };
  const fillDrc = f => {
    if (!FAC.driverDrc) return;
    const team = (f.querySelector('[data-act=gn-team]:checked') || {}).value, date = f.querySelector('#gn-date').value;
    f.querySelectorAll('#gn-lines tr[data-line]').forEach(tr => {
      const d = lastDrc(team, tr.querySelector('[data-act=gn-line-kv]').value, date, f.dataset.id);
      tr.querySelectorAll('[data-act=gn-drc]').forEach(i => {
        if (i.value && !i.dataset.auto) return;
        const v = d[i.dataset.k];
        i.value = v == null ? '' : v; if (v == null) delete i.dataset.auto; else i.dataset.auto = '1';
        i.title = v == null ? '' : 'Điền sẵn DRC lần trước của đội · KV này — sửa nếu khác';
      });
    });
  };
  const lineRow = (l, kvs, dis, canDel) => `<tr data-line><td><select data-act="gn-line-kv" aria-label="KV"${dis}>${App.opts(kvs.map(r => [r.id, r.name]), l.region, '-- KV --')}</select></td>
    ${K.map(k => `<td><input type="number" min="0" step="0.1" inputmode="decimal" data-act="gn-kg" data-k="${k}" value="${l[k] === 0 || l[k] ? esc(l[k]) : ''}" placeholder="0" aria-label="${L[k]} (kg)"${dis}>${drcBox(l, k, dis)}</td>`).join('')}
    <td class="r b" data-line-sum>${F.kg(tot(l))}</td><td>${canDel ? '<button type="button" class="btn ghost sm" data-act="gn-line-del" aria-label="Bỏ dòng KV">✕</button>' : ''}</td></tr>`;
  const linesTable = (lines, kvs, dis) => `<div class="scroll"><table class="small-tbl gn-lines"><thead><tr><th>KV</th>${K.map(k => `<th class="r">${L[k]}</th>`).join('')}<th class="r">Cộng</th><th></th></tr></thead>
    <tbody id="gn-lines">${lines.map(l => lineRow(l, kvs, dis, !dis && lines.length > 1)).join('')}</tbody></table></div>
    ${dis ? '' : '<div class="toolbar" style="margin-top:6px"><button type="button" class="btn sm" data-act="gn-line-add">＋ Thêm KV</button></div>'}`;
  /* Kết chuyển sang năm sau (nhà máy bật ketChuyen): nhập như số giao tại đội — mỗi dòng một KV × loại mủ (kg tươi); bấm "＋ Kết chuyển" để thêm dòng.
     Luồng song song: không cộng vào số giao nhận thường, chỉ dùng cho lương kết chuyển */
  const kcRow = (l, kvs, dis) => `<tr data-kc><td><select data-act="gn-kc-kv" aria-label="KV kết chuyển"${dis}>${App.opts(kvs.map(r => [r.id, r.name]), l.region, '-- KV --')}</select></td>
    ${K.map(k => `<td><input type="number" min="0" step="0.1" inputmode="decimal" data-act="gn-kc-kg" data-k="${k}" value="${l[k] === 0 || l[k] ? esc(l[k]) : ''}" placeholder="0" aria-label="Kết chuyển ${L[k]} (kg)"${dis}></td>`).join('')}
    <td class="r b" data-kc-sum>${F.kg(tot(l))}</td><td>${dis ? '' : '<button type="button" class="btn ghost sm" data-act="gn-kc-del" aria-label="Bỏ dòng kết chuyển">✕</button>'}</td></tr>`;
  const kcBlock = (kl, kvs, dis) => (FAC.ketChuyen ? `<div class="kc-box" id="gn-kc">
    <div class="kc-head"><h4>Kết chuyển sang năm sau</h4><span class="muted small">Nếu có: nhập như số lượng giao tại đội (kg tươi theo KV × loại mủ). Tính riêng cho lương kết chuyển, không cộng vào số trên.</span></div>
    ${kl.length ? `<div class="scroll"><table class="small-tbl gn-lines kc-lines"><thead><tr><th>KV</th>${K.map(k => `<th class="r">${L[k]}</th>`).join('')}<th class="r">Cộng</th><th></th></tr></thead>
      <tbody id="gn-kc-lines">${kl.map(l => kcRow(l, kvs, dis)).join('')}</tbody></table></div>
      <div class="kg-total kc-total"><span>Tổng kết chuyển</span><b id="gn-kc-sum">${F.kg(E.sum(kl, l => tot(l)))} kg</b></div>` : ''}
    ${dis ? '' : `<div class="toolbar" style="margin-top:6px"><button type="button" class="btn sm kc-btn" data-act="gn-kc-add">＋ Kết chuyển${kl.length ? ' (thêm KV)' : ''}</button></div>`}</div>` : '');
  const readKc = f => [...f.querySelectorAll('#gn-kc-lines tr[data-kc]')].map(tr => Object.assign({ region: tr.querySelector('[data-act=gn-kc-kv]').value }, Object.fromEntries(K.map(k => [k, tr.querySelector(`[data-act=gn-kc-kg][data-k="${k}"]`).value]))));
  const redrawKc = (f, kl) => { const box = f.querySelector('#gn-kc'); box.outerHTML = kcBlock(kl, activeRegions(), ''); };
  App.on('click', 'gn-kc-add', el => {
    const f = el.closest('form'), kl = readKc(f), used = kl.map(l => l.region);
    // dòng mới: KV của phiếu chưa có dòng kết chuyển, rồi các KV khác
    const pref = readLines(f).map(l => l.region).concat(activeRegions().map(r => r.id)).find(r => r && !used.includes(r)) || '';
    kl.push({ region: pref }); redrawKc(f, kl);
  });
  App.on('click', 'gn-kc-del', el => {
    const f = el.closest('form'), i = [...f.querySelectorAll('#gn-kc-lines tr[data-kc]')].indexOf(el.closest('tr')), kl = readKc(f);
    kl.splice(i, 1); redrawKc(f, kl);
  });
  App.on('input', 'gn-kc-kg', el => {
    const f = el.closest('form');
    f.querySelectorAll('#gn-kc-lines tr[data-kc]').forEach(tr => { tr.querySelector('[data-kc-sum]').textContent = F.kg(E.sum([...tr.querySelectorAll('[data-act=gn-kc-kg]')], i => +i.value || 0)); });
    f.querySelector('#gn-kc-sum').textContent = F.kg(E.sum([...f.querySelectorAll('[data-act=gn-kc-kg]')], i => +i.value || 0)) + ' kg';
  });
  function entryForm() {
    const t = ui.editId ? DB.get('latex_trips', ui.editId) : null;
    if (ui.editId && (!t || t.status === 'da_xn' || !ownTrip(t))) ui.editId = '';
    const role = A.ctx.role;
    const pid = App.pid;
    const today = new Date().toISOString().slice(0, 10);
    const kvs = activeRegions(t && t.region);
    const v = t || { date: today.slice(0, 7) === pid ? today : `${pid}-01`, time: '', driver: isDriver() ? A.ctx.driverEmp : '', plate: '', region: (kvs[0] || {}).id || '', teams: [], note: '' };
    if (!t && v.driver && !v.plate) v.plate = platesOf(v.driver)[0] || '';
    const drivers = DB.all('drivers').filter(d => d.status === 'dang_lam' || d.emp === v.driver);
    const can = App.can(t ? 'trip.edit' : 'trip.create') && !(isDriver() && !A.ctx.driverEmp);
    const dis = can ? '' : ' disabled';
    const teams = E.tripTeams(v);
    const lines = t ? E.tripLines(t).map(l => Object.assign({ region: l.region, drc: l.drc }, l.doi)) : [{ region: (kvs[0] || {}).id || '' }];
    return `
      <div class="toolbar"><button class="btn" data-act="gn-list">← Danh sách phiếu</button></div>
      <div class="card" style="max-width:860px"><div class="card-h"><div><h3>${t ? 'Sửa phiếu ' + esc(t.id) : 'Phiếu nhận mủ mới'}</h3><div class="muted small">Các trường có dấu * là bắt buộc. Lưu xong phiếu chuyển sang “Chờ nhà máy”.</div></div></div>
          ${isDriver() && !A.ctx.driverEmp ? '<div class="banner warn">Chọn lái xe trên thanh trên cùng để nhập phiếu của mình.</div>' : ''}
          <form id="gn-form" data-act="gn-save" data-id="${esc(t ? t.id : '')}">
            <div class="fields">
              <div class="field"><label for="gn-date">Ngày nhận mủ *</label><input type="date" id="gn-date" data-act="gn-date" value="${esc(v.date)}" min="${pid}-01" max="${pid}-${E.daysIn(pid)}" required${dis}></div>
              <div class="field"><label for="gn-hh">Thời gian</label><div class="time24">${time24(v.time, dis)}</div></div>
              <div class="field"><label for="gn-drv">Lái xe *</label><select id="gn-drv" data-act="gn-drv"${role === 'laixe' ? ' disabled' : dis}>${App.opts(drivers.map(d => [d.emp, App.empName(d.emp)]), v.driver, '-- Chọn lái xe --')}</select></div>
              <div class="field"><label for="gn-plate">Số xe hôm nay *</label><div class="row-in"><select id="gn-plate"${dis}>${plateOptions(v.driver, v.plate)}</select>${!dis && App.can('vehicle.add') ? '<button type="button" class="btn sm" data-act="gn-plate-add" title="Thêm biển số mới vào danh mục xe">＋ Thêm xe</button>' : ''}</div></div>
              <div class="field"><label for="gn-note">Ghi chú</label><input type="text" id="gn-note" placeholder="Nếu có" value="${esc(v.note || '')}"${dis}></div>
            </div>
            <div class="field" style="margin-top:10px"><span class="lbl">Đội nhận mủ * · chọn một đội</span><div class="areas" id="gn-teams">${teamBoxes(v.region, teams.map(x => x.area), dis)}</div></div>
            <h4 style="margin:14px 0 6px">${FAC.driverDrc ? 'Số lượng (kg) và DRC (%) giao tại đội theo từng KV *' : 'Số lượng giao tại đội theo từng KV (kg) *'}</h4>
            ${linesTable(lines, kvs, dis)}
            <div class="kg-total"><span>Tổng phiếu</span><b id="gn-sum">${F.kg(tot(t ? t.p : null))} kg</b></div>
            ${kcBlock(t && t.kc ? t.kc.lines : [], kvs, dis)}
            ${can ? `<div class="toolbar gn-actions" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn" data-act="gn-list">Hủy</button><button type="submit" class="btn primary">${t ? 'Lưu thay đổi' : 'Lưu phiếu & chờ nhà máy →'}</button></div>` : ''}
          </form></div>
      <div class="note" style="max-width:860px"><b>ⓘ Lưu ý.</b> Nhập kg tươi theo biên bản giao nhận, tách ${K.length} loại (${esc(K.map(k => L[k].toLowerCase()).join(', '))}) vì DRC mỗi loại khác nhau. Mỗi phiếu một đội; nhận ở nhiều KV của đội thì bấm “＋ Thêm KV” để nhập từng KV.${FAC.driverDrc ? ' Ô DRC % dưới mỗi ô kg là DRC của loại mủ đó ở KV đó (để trống thì nhà máy nhập ở Giao nhận ngày); quy khô = kg nhà máy nhận × DRC. Chọn đội và KV thì ô DRC tự điền sẵn DRC lần trước của đội · KV đó — khác thì sửa lại.' : ''} Nhà máy không sửa số gốc của lái xe; phiếu đã xác nhận thì lái xe không sửa được nữa.</div>`;
  }
  // Giờ về nhà máy dạng 24h: chọn giờ 00–23 và phút 00–59 (không phụ thuộc kiểu SA/CH của trình duyệt)
  const pad2 = x => String(x).padStart(2, '0');
  function time24(val, dis) {
    const [h, m] = /^\d{1,2}:\d{2}$/.test(val || '') ? val.split(':') : ['', ''];
    const opts = (n, cur) => Array.from({ length: n }, (_, i) => `<option value="${pad2(i)}"${cur !== '' && +cur === i ? ' selected' : ''}>${pad2(i)}</option>`).join('');
    return `<select id="gn-hh" aria-label="Giờ (0–23)"${dis}><option value="">Giờ</option>${opts(24, h)}</select><b>:</b><select id="gn-mm" aria-label="Phút"${dis}><option value="">Phút</option>${opts(60, m)}</select>`;
  }
  const readTime24 = f => { const h = f.querySelector('#gn-hh').value, m = f.querySelector('#gn-mm').value; return h ? `${h}:${m || '00'}` : ''; };
  const readTeams = f => [...f.querySelectorAll('[data-act=gn-team]:checked')].map(c => ({ area: c.value }));
  const readLines = f => [...f.querySelectorAll('#gn-lines tr[data-line]')].map(tr => Object.assign({ region: tr.querySelector('[data-act=gn-line-kv]').value }, Object.fromEntries(K.map(k => [k, tr.querySelector(`[data-act=gn-kg][data-k="${k}"]`).value])),
    FAC.driverDrc ? { drc: Object.fromEntries(K.map(k => [k, tr.querySelector(`[data-act=gn-drc][data-k="${k}"]`).value])), _auto: K.filter(k => tr.querySelector(`[data-act=gn-drc][data-k="${k}"]`).dataset.auto) } : {}));
  const updateSum = f => {
    f.querySelectorAll('#gn-lines tr[data-line]').forEach(tr => { tr.querySelector('[data-line-sum]').textContent = F.kg(E.sum([...tr.querySelectorAll('[data-act=gn-kg]')], i => +i.value || 0)); });
    f.querySelector('#gn-sum').textContent = F.kg(E.sum([...f.querySelectorAll('[data-act=gn-kg]')], i => +i.value || 0)) + ' kg';
  };
  const redrawLines = (f, lines) => {
    const kvs = activeRegions(), body = f.querySelector('#gn-lines');
    body.innerHTML = lines.map(l => lineRow(l, kvs, '', lines.length > 1)).join('');
    updateSum(f); fillDrc(f);
  };
  App.on('click', 'gn-line-add', el => {
    const f = el.closest('form'), lines = readLines(f), used = lines.map(l => l.region);
    lines.push({ region: (activeRegions().find(r => !used.includes(r.id)) || {}).id || '' });
    redrawLines(f, lines);
  });
  App.on('click', 'gn-line-del', el => {
    const f = el.closest('form'), tr = el.closest('tr'), i = [...f.querySelectorAll('#gn-lines tr[data-line]')].indexOf(tr), lines = readLines(f);
    lines.splice(i, 1); redrawLines(f, lines);
  });
  App.on('change', 'gn-drv', el => {
    const sel = el.closest('form').querySelector('#gn-plate');
    sel.innerHTML = plateOptions(el.value, platesOf(el.value)[0] || sel.value);
  });
  App.on('click', 'gn-plate-add', async el => {
    const sel = el.closest('form').querySelector('#gn-plate');
    const p = await App.ask('Thêm biển số xe', 'Biển số mới (vd 81C-123.45)', { okLabel: 'Thêm' });
    if (!p) return;
    const r = await App.run(() => A.addVehicle(p), x => `Đã thêm xe ${x.plate} vào danh mục`);
    if (r && r.plate) { const drv = el.closest('form').querySelector('#gn-drv'); sel.innerHTML = plateOptions(drv ? drv.value : '', r.plate); }
  });
  App.on('input', 'gn-kg', el => updateSum(el.closest('form')));
  App.on('input', 'gn-drc', el => { delete el.dataset.auto; el.title = ''; });
  ['gn-team', 'gn-line-kv'].forEach(a => App.on('change', a, el => fillDrc(el.closest('form'))));
  App.on('change', 'gn-date', el => fillDrc(el.closest('form')));
  App.on('click', 'gn-new', () => { document.querySelectorAll('.overlay,.drawer').forEach(o => o.remove()); ui.tab = 'entry'; ui.src = 'lx'; ui.form = true; ui.editId = ''; App.render(); window.scrollTo(0, 0); });
  App.on('click', 'gn-list', () => { ui.form = false; ui.editId = ''; App.render(); window.scrollTo(0, 0); });
  App.on('submit', 'gn-save', async el => {
    const g = id => el.querySelector('#' + id).value;
    const input = {
      id: el.dataset.id || undefined, date: g('gn-date'), time: readTime24(el), driver: isDriver() ? A.ctx.driverEmp : g('gn-drv'), plate: g('gn-plate'),
      teams: readTeams(el), lines: readLines(el), kcLines: FAC.ketChuyen ? readKc(el) : undefined, note: g('gn-note'),
    };
    const r = await App.run(() => A.saveTrip(input), x => `Đã lưu ${x.id} · Chờ nhà máy xác nhận`);
    if (r) { ui.editId = ''; ui.form = false; ui.tab = 'entry'; ui.est = ''; ui.eday = ''; App.render(); window.scrollTo(0, 0); }
  });

  /* ---------- 02 · Nhà máy xác nhận ---------- */
  function factory() {
    const all = trips();
    const done = all.filter(t => t.status === 'da_xn');
    const n = E.daysIn(App.pid);
    const q = ui.q.trim().toLowerCase();
    const list = all.filter(t => (!ui.fst || t.status === ui.fst) && (!ui.kv || E.tripRegions(t).includes(ui.kv)) && (!ui.day || +t.date.slice(8) === +ui.day) && matchQ(t, q)).sort(byNewest);
    const canC = App.can('trip.confirm');
    const sumP = E.sum(list, t => tot(t.p)), sumX = E.sum(list.filter(t => t.confirm), t => tot(t.confirm));
    const kvs = DB.all('regions');
    return `
      <div class="kpis">${kpi('Chờ nhà máy', F.n(all.length - done.length), 'Phiếu cần xử lý')}${kpi('Đã tiếp nhận', F.n(done.length), 'Phiếu đã chốt thực nhận')}${kpi('Tổng trên phiếu', F.kg(E.sum(all, t => tot(t.p))) + ' kg')}${kpi('Thực nhận', F.kg(E.sum(done, t => tot(t.confirm))) + ' kg')}</div>
      <div class="card flush"><div class="card-h"><div><h3>Danh sách chuyến xe đến nhà máy</h3><div class="muted small">Chọn “Xác nhận” để nhập số lượng thực nhận; bấm mã phiếu để xem chi tiết, lịch sử</div></div>
        <div class="toolbar"><input type="search" id="gn-q" placeholder="Tìm lái xe, số xe, đội…" value="${esc(ui.q)}" data-act="gn-q" aria-label="Tìm phiếu">
          <select data-act="gn-f" data-k="day" aria-label="Ngày">${App.opts(Array.from({ length: n }, (_, i) => [i + 1, `Ngày ${String(i + 1).padStart(2, '0')}`]), ui.day, 'Cả tháng')}</select>
          ${kvs.length > 1 ? `<select data-act="gn-f" data-k="kv" aria-label="Khu vực">${App.opts(kvs.map(r => [r.id, r.name]), ui.kv, 'Mọi khu vực')}</select>` : ''}
          <select data-act="gn-f" data-k="fst" aria-label="Trạng thái">${App.opts([['cho_xn', 'Chờ xác nhận'], ['da_xn', 'Đã xác nhận']], ui.fst, 'Tất cả trạng thái')}</select>
          <button class="btn sm" data-act="xlsx" data-kind="trips">↓ Xuất Excel</button>${sheetBtn()}${App.can('trip.create') ? '<button class="btn sm" data-act="gn-new">＋ Tạo phiếu</button>' : ''}</div></div>
${App.mobile() ? `</div><div class="m-list">${list.map(t => tripCard(t, canC ? 'gn-confirm' : 'gn-open')).join('') || noTrips('Chưa có phiếu phù hợp')}</div>${list.length ? `<p class="small muted">${list.length} phiếu · phiếu ${F.kg(sumP)} kg · nhà máy nhận ${F.kg(sumX)} kg</p>` : ''}` : `        <div class="scroll tall sticky" data-sk="gn-fac"><table class="small-tbl"><thead><tr><th class="sc">Phiếu</th><th>Lái xe</th><th>Đội / KV</th><th>Giờ về</th><th class="r">Phiếu (kg)</th><th class="r">Nhà máy (kg)</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>
        ${list.map(t => `<tr><td class="sc"><button class="lnk mono small" data-act="gn-open" data-id="${t.id}" title="Chi tiết, lịch sử">${esc(t.id)}</button><div class="muted small">${F.date(t.date)}</div></td><td>${esc(App.empName(t.driver))}<div class="muted small mono">${esc(t.plate)}</div></td>
          <td>${esc(teamsText(t))}<div class="muted small">${esc(kvText(t))}</div></td><td>${esc(t.time || '—')}</td><td class="r"><b>${F.kg(tot(t.p))}</b>${kgSplit(t.p)}${kcTag(t)}</td>
          <td class="r">${t.confirm ? `<b>${F.kg(tot(t.confirm))}</b>${kgSplit(t.confirm)}` : '—'}</td><td>${badge(t)}</td>
          <td><button class="btn sm${t.confirm || !canC ? '' : ' primary'}" data-act="gn-confirm" data-id="${t.id}">${!canC ? 'Xem' : t.confirm ? 'Xem / Sửa' : 'Xác nhận'}</button></td></tr>`).join('')
          || '<tr><td colspan="8"><div class="empty"><b>Chưa có phiếu phù hợp</b></div></td></tr>'}</tbody>
          ${list.length ? `<tfoot><tr><td class="sc" colspan="4">Tổng · ${list.length} phiếu</td><td class="r">${F.kg(sumP)}</td><td class="r">${F.kg(sumX)}</td><td colspan="2"></td></tr></tfoot>` : ''}</table></div></div>`}`;
  }
  // Bảng KV của phiếu (Thành Công: luôn hiện, kèm DRC lái xe nhập dưới kg)
  const kvTable = t => { const ls = E.tripLines(t); return ls.length > 1 || FAC.driverDrc ? `<table class="small-tbl"><thead><tr><th>KV</th>${K.map(k => `<th class="r">${L[k]}</th>`).join('')}<th class="r">Cộng</th></tr></thead><tbody>
    ${ls.map(l => `<tr><td>${esc(regionName(l.region))}</td>${K.map(k => `<td class="r">${kgFmt(l.doi[k])}${drcTxt(l.drc[k]) ? `<div class="muted small">DRC ${drcTxt(l.drc[k])}</div>` : ''}</td>`).join('')}<td class="r b">${F.kg(tot(l.doi))}</td></tr>`).join('')}</tbody></table>` : ''; };
  const teamTable = t => kvTable(t) + (E.tripTeams(t).length > 1 && E.tripTeams(t).some(x => tot(x)) ? `<table class="small-tbl"><thead><tr><th>Đội</th>${K.map(k => `<th class="r">${L[k]}</th>`).join('')}<th class="r">Cộng</th></tr></thead><tbody>
    ${E.tripTeams(t).map(x => `<tr><td>${esc(teamName(x.area))}</td>${K.map(k => `<td class="r">${kgFmt(+x[k] || 0)}</td>`).join('')}<td class="r b">${F.kg(tot(x))}</td></tr>`).join('')}</tbody></table>` : '');
  // Bảng kết chuyển của phiếu (KV × loại mủ, kg tươi lái xe ghi)
  const kcTable = t => `<table class="small-tbl kc-lines"><thead><tr><th>KV</th>${K.map(k => `<th class="r">${L[k]}</th>`).join('')}<th class="r">Cộng</th></tr></thead><tbody>
    ${t.kc.lines.map(l => `<tr><td>${esc(regionName(l.region))}</td>${K.map(k => `<td class="r">${Z(+l[k] || 0, kgFmt)}</td>`).join('')}<td class="r b">${F.kg(tot(l))}</td></tr>`).join('')}</tbody></table>`;
  const kcConfirm = (t, canC) => { const c = t.kc.confirm || t.kc.p, ks = K.filter(k => +t.kc.p[k] || +(t.kc.confirm || {})[k]);
    return `<div class="kc-box"><div class="kc-head"><h4>Kết chuyển sang năm sau · nhà máy xác nhận (kg)</h4><span class="muted small">Lái xe ghi ${F.kg(tot(t.kc.p))} kg; tính riêng, không cộng vào số trên.</span></div>${kcTable(t)}
      <div class="fields">${ks.map(k => `<div class="field"><label for="cf-kc-${k}">XN kết chuyển · ${esc(L[k])}</label><input type="number" min="0" step="0.1" id="cf-kc-${k}" data-k="${k}" class="cf-kc" value="${esc(+c[k] || 0)}"${canC ? '' : ' disabled'}><span class="hint">phiếu ${kgFmt(+t.kc.p[k] || 0)}</span></div>`).join('')}</div></div>`; };
  function confirmBody(t, canC) {
    const c = t.confirm || t.p;
    return `<div class="zone"><b>${esc(App.empName(t.driver))} · <span class="mono">${esc(t.plate)}</span></b><div class="muted small">${F.date(t.date)}${t.time ? ' · về ' + esc(t.time) : ''} · ${esc(teamsText(t))} · ${esc(kvText(t))}</div>
        ${teamTable(t)}
        <div class="fields" style="margin-top:8px">${CF.filter(c => c[0] !== 'db').map(([, l, f]) => `<div><div class="eyebrow">Phiếu · ${esc(l)}</div><b class="money">${kgFmt(f(t.p))} kg</b></div>`).join('')}</div></div>
      <h4 style="margin:12px 0 6px">Số lượng nhà máy xác nhận (kg)</h4>
      ${FAC.confirmTd ? `<p class="small muted" style="margin:0 0 6px">Nhà máy cân chung tạp/chén, đông khối, dây, NL một phiếu: nhập tổng mủ đông; số này tự chia cho 4 loại theo tỉ lệ kg lái xe ghi để tính quy khô.${E.NUOC_KEYS.length > 1 ? ' Mủ nước nhập tổng loại 1 + loại 2, tự chia theo tỉ lệ kg lái xe ghi.' : ''}</p>` : ''}
      <div class="fields">${CF.map(([k, l, f]) => `<div class="field"><label for="cf-${k}">XN · ${esc(l)}</label><input type="number" min="0" step="0.1" id="cf-${k}" data-act="cf-in" data-k="${k}" value="${esc(f(c))}"${canC ? '' : ' disabled'}><span class="hint" data-diff="${k}"></span></div>`).join('')}</div>
      <div class="kg-total"><span>Thực nhận · chênh so với phiếu</span><b id="cf-sum"></b></div>
      ${t.kc ? kcConfirm(t, canC) : ''}
      <div class="field" style="margin-top:10px"><label for="cf-note">Ghi chú của nhà máy</label><textarea id="cf-note" rows="2" placeholder="Ghi nhận lý do chênh lệch nếu có"${canC ? '' : ' disabled'}>${esc((t.confirm && t.confirm.note) || '')}</textarea></div>
      ${t.confirm ? `<p class="small muted" style="margin-top:6px">Đã xác nhận bởi ${esc(t.confirm.by)} lúc ${F.ts(t.confirm.at)}.</p>` : ''}`;
  }
  function refreshDiff(ov, t) {
    let sx = 0;
    const v = k => +ov.querySelector('#cf-' + k).value || 0;
    CF.forEach(([k, , f]) => {
      const x = v(k);
      sx += x;
      const h = ov.querySelector(`[data-diff=${k}]`);
      // ĐB tính chung với mủ nước khi so với phiếu
      if (k === 'db') { h.textContent = 'tính vào mủ nước khi so với phiếu'; h.className = 'hint'; return; }
      const d = x + (k === 'n' && FAC.confirmDb ? v('db') : 0) - f(t.p);
      h.textContent = d ? `chênh ${d > 0 ? '+' : ''}${kgFmt(d)} kg${k === 'n' && v('db') ? ' (gồm ĐB)' : ''}` : 'khớp phiếu';
      h.className = 'hint' + (d ? ' warnc b' : '');
    });
    const d = sx - tot(t.p);
    ov.querySelector('#cf-sum').textContent = `${F.kg(sx)} kg · ${d > 0 ? '+' : ''}${kgFmt(d)} kg`;
  }
  async function openConfirm(id) {
    const t = DB.get('latex_trips', id);
    if (!t) return;
    const canC = App.can('trip.confirm');
    const actions = [{ label: 'Hủy', value: null }];
    if (canC && t.confirm && A.can('trip.reopen')) actions.unshift({ label: 'Hủy xác nhận', value: 'reopen', kind: 'danger' });
    if (canC) actions.push({ label: 'Lưu xác nhận', value: 'save', kind: 'primary' });
    await App.modal({
      title: 'Nhà máy xác nhận · ' + t.id, body: confirmBody(t, canC), actions,
      onOpen: ov => { ov._trip = t; refreshDiff(ov, t); },
      onAction: async (v, ov) => {
        if (v === 'save') {
          const x = { note: ov.querySelector('#cf-note').value };
          CF.forEach(([k]) => { x[k] = ov.querySelector('#cf-' + k).value; });
          if (t.kc) x.kc = Object.fromEntries([...ov.querySelectorAll('.cf-kc')].map(i => [i.dataset.k, i.value]));
          return (await App.run(() => A.confirmTrip(id, x), 'Nhà máy đã xác nhận ' + id)) ? undefined : false;
        }
        if (v === 'reopen') {
          if (!(await App.confirm('Hủy xác nhận sẽ đưa phiếu về "Chờ nhà máy" và xóa số thực nhận. Tiếp tục?', { okLabel: 'Hủy xác nhận', danger: true }))) return false;
          return (await App.run(() => A.reopenTrip(id), 'Đã hủy xác nhận ' + id)) ? undefined : false;
        }
      },
    });
  }
  App.on('input', 'cf-in', el => { const ov = el.closest('.overlay'); refreshDiff(ov, ov._trip); });
  App.on('click', 'gn-confirm', el => openConfirm(el.dataset.id));

  /* ---------- chi tiết phiếu ---------- */
  function history(id) {
    const logs = DB.all('audit_logs').filter(l => l.store === 'latex_trips' && l.key === id).sort((a, b) => a.ts.localeCompare(b.ts));
    if (!logs.length) return '<p class="muted small">Dữ liệu khởi tạo, chưa có chỉnh sửa.</p>';
    return `<table><thead><tr><th>Lúc</th><th>Ai</th><th>Thay đổi</th></tr></thead><tbody>${logs.map(l => {
      const b = l.before || {}, a = l.after || {};
      const ch = [];
      if (!l.before) ch.push('Tạo phiếu');
      else if (!l.after) ch.push('Xóa phiếu');
      else {
        if (b.status !== a.status) ch.push(`${E.TRIP_STATUS[b.status] || b.status} → ${E.TRIP_STATUS[a.status] || a.status}`);
        if (JSON.stringify(b.p) !== JSON.stringify(a.p)) ch.push(`Phiếu ${F.kg(tot(b.p))} → ${F.kg(tot(a.p))} kg`);
        if (JSON.stringify(b.confirm) !== JSON.stringify(a.confirm) && a.confirm) ch.push(`NM xác nhận ${F.kg(tot(a.confirm))} kg${a.confirm.note ? ' · ' + esc(a.confirm.note) : ''}`);
        if (b.plate !== a.plate) ch.push(`Xe ${esc(b.plate)} → ${esc(a.plate)}`);
        if (teamsText(b) !== teamsText(a)) ch.push(`Đội ${esc(teamsText(b))} → ${esc(teamsText(a))}`);
      }
      return `<tr><td class="nw small">${F.ts(l.ts)}</td><td class="small">${esc(A.ROLES[l.role] || l.role)}${l.user && l.user !== A.ROLES[l.role] ? ' · ' + esc(l.user) : ''}</td><td class="small">${ch.join('; ') || 'Cập nhật'}</td></tr>`;
    }).join('')}</tbody></table>`;
  }
  function detail(id) {
    const t = DB.get('latex_trips', id);
    if (!t) return '<p>Phiếu không còn.</p>';
    const x = t.confirm;
    const own = ownTrip(t);
    const open = t.status !== 'da_xn' && own;
    return `
      <div class="toolbar">${badge(t)}<span class="mono small">${esc(t.id)}</span></div>
      <div class="grid3">
        <div><div class="eyebrow">Ngày · giờ về</div>${F.date(t.date)} · ${esc(t.time || '—')}</div>
        <div><div class="eyebrow">Lái xe</div>${esc(App.empName(t.driver))}</div>
        <div><div class="eyebrow">Số xe</div><span class="mono">${esc(t.plate)}</span></div>
        <div><div class="eyebrow">KV</div>${esc(kvText(t))}</div>
        <div><div class="eyebrow">Đội</div>${esc(teamsText(t))}</div>
        ${t.note ? `<div><div class="eyebrow">Ghi chú lái xe</div>${esc(t.note)}</div>` : ''}
      </div>
      ${teamTable(t)}
      <table><thead><tr><th>Loại</th><th class="r">Phiếu (kg)</th><th class="r">Nhà máy (kg)</th><th class="r">Chênh</th></tr></thead><tbody>
        ${CF.map(([, l, f]) => `<tr><td>${esc(l)}</td><td class="r">${kgFmt(f(t.p))}</td><td class="r">${x ? kgFmt(f(x)) : '—'}</td><td class="r">${x ? kgFmt(f(x) - f(t.p)) : '—'}</td></tr>`).join('')}
        <tr class="tot"><td>Tổng</td><td class="r">${F.kg(tot(t.p))}</td><td class="r">${x ? F.kg(totC(x)) : '—'}</td><td class="r">${x ? kgFmt(totC(x) - tot(t.p)) : '—'}</td></tr></tbody></table>
      ${t.kc ? `<h4 class="kc-h4">Kết chuyển sang năm sau</h4>${kcTable(t)}<p class="small muted">Lái xe ghi ${F.kg(tot(t.kc.p))} kg · nhà máy nhận ${t.kc.confirm ? F.kg(tot(t.kc.confirm)) + ' kg' : '—'}</p>` : ''}
      ${x ? `<p class="small muted">Nhà máy xác nhận: ${esc(x.by)} · ${F.ts(x.at)}${x.note ? ` · ${esc(x.note)}` : ''}</p>` : '<p class="small muted">Chưa có xác nhận của nhà máy.</p>'}
      <div class="toolbar">
        ${App.can('trip.confirm') ? `<button class="btn primary" data-act="gn-confirm" data-id="${t.id}">${x ? 'Xem / sửa xác nhận' : 'Xác nhận thực nhận'}</button>` : ''}
        ${App.can('trip.edit') && open ? `<button class="btn" data-act="gn-edit" data-id="${t.id}">Sửa phiếu</button>` : ''}
        ${App.can('trip.delete') && open ? `<button class="btn danger" data-act="gn-del" data-id="${t.id}">Xóa phiếu</button>` : ''}
      </div>
      <h4>Lịch sử chỉnh sửa</h4>${history(t.id)}`;
  }
  App.on('click', 'gn-open', el => { App.drawer('Phiếu giao nhận ' + el.dataset.id, detail(el.dataset.id)); });
  App.on('click', 'gn-edit', el => { document.querySelectorAll('.drawer').forEach(d => d.remove()); ui.editId = el.dataset.id; ui.form = true; ui.tab = 'entry'; ui.src = 'lx'; App.render(); window.scrollTo(0, 0); });
  App.on('click', 'gn-del', async el => {
    if (!(await App.confirm(`Xóa phiếu ${esc(el.dataset.id)}? Thao tác không hoàn tác được.`, { danger: true, okLabel: 'Xóa phiếu' }))) return;
    if (await App.run(() => A.deleteTrip(el.dataset.id), 'Đã xóa phiếu')) document.querySelectorAll('.drawer').forEach(d => d.remove());
  });

  /* ---------- 03 · Giao nhận ngày: một bảng đối chiếu kg tại đội / nhà máy nhận / chênh, DRC, quy khô ---------- */
  const pct = x => { if (x == null) return ''; const v = Math.round(x * 100) / 100; return E.fmtNum(v, Math.abs(v % 1) > 1e-9 ? 2 : 0); };
  function dayView() {
    const n = E.daysIn(App.pid), hol = (App.period() || {}).holidays || [];
    const byDay = E.groupBy(DB.all('latex_trips').filter(t => t.period === App.pid && !E.isThuMua(t)), t => +t.date.slice(8));
    if (!ui.gday || ui.gday > n) ui.gday = +(Object.keys(byDay).map(Number).filter(d => byDay[d].some(t => t.confirm)).sort((a, b) => b - a)[0] || 1);
    const date = `${App.pid}-${String(ui.gday).padStart(2, '0')}`;
    const S = E.dayTable(App.D(), date);
    const canE = App.can('drc.edit');
    // 3 cột: mủ nước · tạp/chén + đông khối + dây (một ô DRC cho cả 3 loại) · NL. Loại nào có khối lượng về thì nhập DRC % (ô trống viền đỏ);
    // quy khô = kg nhà máy nhận × DRC
    const QC = E.QK_COLS;
    // Nhà máy nhập quy khô (qkInput, Chư Sê): ô nhập là quy khô (kg) của dòng, DRC tự tính; không có dòng DRC chung cả ngày
    const QKI = !!FAC.qkInput;
    const r2 = x => Math.round(x * 100) / 100;
    const qkIn = (rk, k, label, c) => (canE ? `<input type="number" class="sl-in drc-in qk-in${c.missing ? ' bad' : ''}" min="0" step="0.1" inputmode="decimal" data-act="qk-in" data-rk="${esc(rk)}" data-k="${k}" value="${c.own != null ? r2(c.qk) : ''}" placeholder="${c.missing ? '' : esc(String(r2(c.qk)))}" aria-label="Quy khô ${esc(label)} (kg)">` : `<span class="mono">${Z(c.qk, F.kg)}</span>`);
    const drcIn = (rk, ks, label, v, ph, miss) => (canE ? `<input type="number" class="sl-in drc-in${miss ? ' bad' : ''}${v == null || v === '' ? '' : ' own'}" min="0" max="100" step="0.01" inputmode="decimal" data-act="drc-in" data-rk="${esc(rk)}" data-k="${ks.join(',')}" value="${v == null ? '' : v}" placeholder="${esc(ph)}" aria-label="DRC ${esc(label)} (%)">` : `<span class="mono">${pct(v != null ? v : ph === '' ? null : +ph)}</span>`);
    const sumRows = rows => { const o = { doi: {}, nm: {}, qk: {} }; K.forEach(k => { o.doi[k] = E.sum(rows, r => r.doi[k]); o.nm[k] = E.sum(rows, r => r.nm[k]); o.qk[k] = E.sum(rows, r => r.qk[k]); }); o.qkAll = E.sum(rows, r => r.qkAll); return o; };
    const nmCell = (nm, doi) => `<td class="r"><b>${Z(nm, F.kg)}</b>${nm - doi ? `<div class="small muted">đội ${F.kg(doi)} · <span class="warnc">${nm - doi > 0 ? '+' : ''}${kgFmt(nm - doi)}</span></div>` : ''}</td>`;
    // Dòng đội / tổng ngày: DRC từng cột = bình quân (quy khô ÷ nguyên liệu)
    const totCells = o => QC.map(([, ks]) => { const c = E.qkCol(o, ks), d = `<td class="r b">${c.nm ? pct(c.qk * 100 / c.nm) : ''}</td>`, q = `<td class="r b">${Z(c.qk, F.kg)}</td>`; return nmCell(c.nm, c.doi) + d + q; }).join('') + `<td class="r b">${Z(o.qkAll, F.kg)}</td>`;
    // Như bảng giao nhận giấy: dòng đội (cộng, DRC bình quân), bên dưới là các KV của đội (nhập DRC từng KV)
    const groups = E.groupBy(S.rows, r => r.areas.join('+'));
    const body = Object.keys(groups).sort((a, b) => teamName(a).localeCompare(teamName(b), 'vi', { numeric: true })).map(g => {
      const rows = groups[g].sort((a, b) => regionName(a.region).localeCompare(regionName(b.region), 'vi', { numeric: true }));
      return `<tr class="kcs-l0"><td class="sc">Đội ${esc(g.split('+').map(teamName).join(' + '))}</td>${totCells(sumRows(rows))}</tr>` + rows.map(r => `<tr><td class="sc" style="padding-left:20px">${esc(regionName(r.region))}<div class="muted small">${r.trips.length} phiếu · ${esc(r.drivers.map(App.empName).join(', '))}</div></td>
        ${QC.map(([, ks, label]) => { const c = E.qkCol(r, ks); return QKI ? `${nmCell(c.nm, c.doi)}<td class="r">${c.nm && !c.missing ? pct(c.drc) : ''}</td><td class="r">${c.nm ? qkIn(r.key, ks[0], label, c) : ''}</td>` : `${nmCell(c.nm, c.doi)}<td class="r">${c.nm ? drcIn(r.key, ks, label, c.own, c.drc == null ? '' : String(Math.round(c.drc * 100) / 100), c.missing) : ''}</td><td class="r">${Z(c.qk, F.kg)}</td>`; }).join('')}<td class="r b">${Z(r.qkAll, F.kg)}</td></tr>`).join('');
    }).join('');
    const all = sumRows(S.rows);
    const ncol = 3 * QC.length + 2;
    return `
      <div class="card days-card"><div class="days">${Array.from({ length: n }, (_, i) => {
        const d = i + 1, ls = byDay[d] || [], ok = ls.filter(t => t.confirm).length;
        return `<button class="day ${hol.includes(d) ? 'hol' : ''} ${ls.length ? '' : 'empty'}" aria-pressed="${d === ui.gday}" data-act="gd-day" data-d="${d}"><span class="d">${String(d).padStart(2, '0')}</span><span class="v">${ls.length ? `${ok}/${ls.length} phiếu` : '—'}</span></button>`;
      }).join('')}</div></div>
      ${S.pending ? `<div class="banner warn">${S.pending} phiếu ngày ${F.date(date)} chưa được nhà máy xác nhận, chưa có trong bảng.</div>` : ''}
      ${S.missing ? `<div class="banner warn">${QKI ? 'Còn ô quy khô chưa nhập (viền đỏ): loại mủ nào có khối lượng về đều phải nhập quy khô.' : 'Còn ô DRC chưa nhập (viền đỏ): loại mủ nào có khối lượng về đều phải nhập DRC.'}</div>` : ''}
      <div class="card flush"><div class="card-h"><div><h3>Giao nhận mủ ngày ${F.date(date)}</h3><div class="muted small">Nguyên liệu = kg tươi nhà máy nhận (dưới số là kg tại đội và chênh). ${QKI ? 'Loại mủ nào có khối lượng về đều phải nhập quy khô (kg) theo từng KV của đội; DRC = quy khô ÷ nguyên liệu, tự tính; DRC của đội = bình quân.' : 'Loại mủ nào có khối lượng về đều phải nhập DRC theo từng KV của đội (KV để trống dùng DRC chung cả ngày của loại đó); tạp/chén, đông khối, dây chung một cột, một ô DRC; quy khô = nguyên liệu × DRC; DRC của đội = bình quân.'}</div></div>
        <div class="toolbar"><button class="btn sm" data-act="xlsx" data-kind="tripDay">↓ Xuất Excel</button><button class="btn sm" data-act="xlsx" data-kind="tripDayTotal" data-pid="${date}" title="Tổng ngày theo lái xe: theo phiếu đội, phiếu cân nhà máy, chênh lệch">↓ Tổng ngày lái xe</button>${sheetBtn()}</div></div>
        <div class="scroll tall sticky" data-sk="gn-day"><table class="small-tbl gd"><thead>
          <tr><th class="sc" rowspan="2">Đội / KV</th>${QC.map(([, , label]) => `<th class="c" colspan="3">${esc(label)} (kg)</th>`).join('')}<th class="r" rowspan="2">Tổng quy khô (kg)</th></tr>
          <tr>${QC.map(() => '<th class="r">Nguyên liệu</th><th class="r">DRC %</th><th class="r">Quy khô</th>').join('')}</tr></thead>
          <tbody>${QKI ? '' : `<tr class="drc-def"><td class="sc"><b>DRC chung cả ngày</b><div class="muted small">áp cho dòng chưa nhập DRC của loại đó</div></td>${QC.map(([, ks, label]) => `<td></td><td class="r">${drcIn('*', ks, label, ks.every(k => S.def[k] != null && S.def[k] === S.def[ks[0]]) ? S.def[ks[0]] : null, '', false)}</td><td></td>`).join('')}<td></td></tr>`}
          ${body || `<tr><td colspan="${ncol}"><div class="empty"><b>Ngày này chưa có phiếu nhà máy đã xác nhận</b></div></td></tr>`}</tbody>
          ${S.rows.length ? `<tfoot><tr><td class="sc">Tổng ngày</td>${totCells(all)}</tr></tfoot>` : ''}</table></div></div>
      ${FAC.ketChuyen ? kcDay(date) : ''}`;
  }
  // Kết chuyển trong ngày: tổng hợp từ các phiếu (đội · KV × loại mủ), chỉ xem; quy khô = kg nhà máy nhận kết chuyển × DRC của dòng đội · KV ở bảng trên
  function kcDay(date) {
    const S = E.kcDayTable(App.D(), date); if (!S.rows.length && !S.pending) return '';
    const cols = E.QK_COLS.filter(([, ks]) => S.rows.some(r => E.sum(ks, k => r.nm[k]))), cell = (r, ks) => { const nm = E.sum(ks, k => r.nm[k]), qk = E.sum(ks, k => r.qk[k]), miss = ks.some(k => r.missing.includes(k));
      return `<td class="r">${Z(nm, F.kg)}</td><td class="r">${nm && !miss ? pct(qk * 100 / nm) : nm ? '<span class="warnc">chờ DRC</span>' : ''}</td><td class="r">${Z(qk, F.kg)}</td>`; };
    const tot0 = { nm: {}, qk: {}, missing: [] }; K.forEach(k => { tot0.nm[k] = E.sum(S.rows, r => r.nm[k]); tot0.qk[k] = E.sum(S.rows, r => r.qk[k]); }); S.rows.forEach(r => r.missing.forEach(k => tot0.missing.push(k)));
    return `<div class="card flush kc-card"><div class="card-h"><div><h3>Kết chuyển sang năm sau · ngày ${F.date(date)}</h3><div class="muted small">Tổng hợp từ phần kết chuyển trên các phiếu nhà máy đã xác nhận (chỉ xem; sửa ở phiếu). Quy khô = kg nhà máy nhận kết chuyển × DRC của dòng đội · KV ở bảng trên.</div></div>
      ${S.pending ? `<span class="chip warn">${S.pending} phiếu có kết chuyển chưa xác nhận</span>` : ''}</div>
      ${S.rows.length ? `<div class="scroll"><table class="small-tbl gd"><thead><tr><th class="sc" rowspan="2">Đội / KV</th>${cols.map(([, , label]) => `<th class="c" colspan="3">${esc(label)} (kg)</th>`).join('')}<th class="r" rowspan="2">Tổng quy khô KC</th></tr>
        <tr>${cols.map(() => '<th class="r">Nguyên liệu</th><th class="r">DRC %</th><th class="r">Quy khô</th>').join('')}</tr></thead><tbody>
        ${S.rows.map(r => `<tr><td class="sc">Đội ${esc(r.areas.map(teamName).join(' + '))} · ${esc(regionName(r.region))}<div class="muted small">${r.trips.length} phiếu · ${esc(r.drivers.map(App.empName).join(', '))}</div></td>${cols.map(([, ks]) => cell(r, ks)).join('')}<td class="r b">${Z(r.qkAll, F.kg)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td class="sc">Tổng kết chuyển</td>${cols.map(([, ks]) => cell(tot0, ks)).join('')}<td class="r b">${Z(E.sum(S.rows, r => r.qkAll), F.kg)}</td></tr></tfoot></table></div>` : ''}</div>`;
  }
  App.on('click', 'gd-day', el => { ui.gday = +el.dataset.d; App.render(); });
  App.on('change', 'qk-in', el => {
    const date = `${App.pid}-${String(ui.gday).padStart(2, '0')}`;
    App.run(() => A.saveQk(date, el.dataset.rk, { [el.dataset.k]: String(el.value).replace(',', '.') }));
  });
  App.on('change', 'drc-in', el => {
    const date = `${App.pid}-${String(ui.gday).padStart(2, '0')}`;
    // Ô DRC của cột gộp (tạp/chén, đông khối, dây) ghi cùng một DRC cho cả 3 loại
    const v = String(el.value).replace(',', '.');
    App.run(() => A.saveDrc(date, el.dataset.rk, Object.fromEntries((el.dataset.k || 'n').split(',').map(k => [k, v]))));
  });

  // Lái xe: quy khô từng ngày của mình (phiếu đã xác nhận)
  function myQkDays() {
    const qc = {}, byD = E.groupBy(trips().filter(t => t.confirm), t => t.date);
    const rows = Object.keys(byD).sort().map(d => {
      const qs = byD[d].map(t => E.tripQkTotal(App.D(), t, qc));
      return `<tr><td class="sc">${F.date(d)}<div class="muted small">${byD[d].length} phiếu</div></td><td class="r">${F.kg(E.sum(byD[d], t => tot(t.confirm)))}</td><td class="r">${F.kg(E.sum(qs, q => q.n))}</td><td class="r b">${qs.some(q => q.missing) ? '<span class="warnc small">chờ DRC</span> ' : ''}${F.kg(E.sum(qs, q => q.all))}</td></tr>`;
    }).join('');
    return rows ? `<div class="card flush" style="max-width:980px"><div class="card-h"><div><h3>Quy khô từng ngày</h3><div class="muted small">Theo kg nhà máy nhận và DRC nhà máy nhập</div></div></div>
      <div class="scroll" data-sk="gn-myqk"><table><thead><tr><th class="sc">Ngày</th><th class="r">Nhà máy nhận (kg)</th><th class="r">Quy khô mủ nước</th><th class="r">Tổng quy khô (kg)</th></tr></thead><tbody>${rows}</tbody></table></div></div>` : '';
  }

  /* ---------- Tổng tháng theo lái xe: kg nhà máy nhận và quy khô ---------- */
  // Tổng tháng theo lái xe (như mẫu): Theo phiếu đội — kg tại đội, quy khô = kg tại đội × DRC · Phiếu cân nhà máy · Chênh lệch (nhà máy − đội).
  // Mủ đông = tạp/chén + đông khối + dây + NL. Chỉ cộng phiếu nhà máy đã xác nhận
  function monthView() {
    const S = E.driverMonth(App.D(), App.pid);
    const list = Object.values(S).filter(p => !isDriver() || p.emp === A.ctx.driverEmp).sort((a, b) => App.empName(a.emp).localeCompare(App.empName(b.emp), 'vi'));
    const pending = trips().filter(t => !t.confirm).length, missing = E.sum(list, p => p.missingDoi);
    const tt = k => E.sum(list, p => p[k]);
    const cl = v => `<td class="r${Math.abs(v) > 1e-9 ? ' warnc' : ''}">${Math.abs(v) > 1e-9 ? (v > 0 ? '+' : '') + kgFmt(v) : '<span class="zero">—</span>'}</td>`;
    // Mủ nước theo phiếu đội: Thành Công tách loại 1 / loại 2 (kg từng loại, rồi quy khô từng loại)
    const W = E.TM_WATER;
    const cells = p => `${W.map(([k]) => `<td class="r">${Z(p[k] || 0, /^qk/.test(k) ? F.kg : kgFmt)}</td>`).join('')}<td class="r">${Z(p.doiTap, kgFmt)}</td><td class="r">${Z(p.qkDoiTap, F.kg)}</td><td class="r b">${Z(p.qkDoi, F.kg)}</td>
      <td class="r">${Z(p.nuoc, kgFmt)}</td>${FAC.confirmDb ? `<td class="r">${Z(p.nuocDB || 0, kgFmt)}</td>` : ''}<td class="r">${Z(p.tap, kgFmt)}</td>${cl(p.clNuoc)}${cl(p.clTap)}`;
    const T = Object.fromEntries(W.map(c => c[0]).concat(['doiNuoc', 'qkDoiNuoc', 'doiTap', 'qkDoiTap', 'qkDoi', 'nuoc', 'nuocDB', 'tap', 'clNuoc', 'clTap']).map(k => [k, tt(k)]));
    const table = (l, head, sk, name) => monthTable(l, head, sk, name, cells, T, W);
    return `
      <div class="kpis">${kpi('Tổng quy khô', F.kg(tt('qkDoi')) + ' kg', 'Theo phiếu đội · tháng ' + esc(App.plabel()))}${kpi('Quy khô mủ nước', F.kg(tt('qkDoiNuoc')) + ' kg', 'Mủ nước ' + F.kg(tt('doiNuoc')) + ' kg')}${kpi('Quy khô mủ đông', F.kg(tt('qkDoiTap')) + ' kg', 'Mủ đông ' + F.kg(tt('doiTap')) + ' kg')}${isDriver() ? kpi('Phiếu đã xác nhận', F.n(E.sum(list, p => p.trips)), 'Trong tháng') : kpi('Lái xe', F.n(list.length), F.n(E.sum(list, p => p.trips)) + ' phiếu đã xác nhận')}</div>
      ${pending ? `<div class="banner warn">${pending} phiếu chưa được nhà máy xác nhận, chưa cộng vào bảng này.</div>` : ''}
      ${missing ? `<div class="banner warn">${missing} phiếu còn loại mủ chưa có DRC nên quy khô chưa đủ — lái xe nhập DRC trên phiếu hoặc nhập ở tab Giao nhận ngày.</div>` : ''}
      ${isDriver() ? myQkDays() : ''}
      <div class="card flush"><div class="card-h"><div><h3>${isDriver() ? 'Tổng tháng của tôi' : 'Tổng tháng theo lái xe'}</h3><div class="muted small">Theo phiếu đội: kg tại đội, quy khô = kg tại đội × DRC · Phiếu cân nhà máy: kg nhà máy xác nhận · Chênh lệch = nhà máy − đội · Mủ đông = tạp/chén, đông khối, dây, NL</div></div>
        <div class="toolbar"><button class="btn sm" data-act="xlsx" data-kind="tripMonth" title="${FAC.fgReq ? 'Bảng tổng hợp mủ của lái xe (mẫu in' + (FAC.teamMonth ? '; trang 2 cùng sheet: bảng của các đội sản xuất' : '') + '): sheet tháng, sau đó mỗi ngày một sheet cùng mẫu' : 'Sheet tổng tháng và mỗi ngày một sheet tổng ngày, cùng bố cục'}">↓ Xuất Excel (${FAC.fgReq ? 'mẫu in + ' : ''}tháng + từng ngày)</button>${FAC.fgReq && !isDriver() ? `<button class="btn sm" data-act="xlsx" data-kind="tripYear" data-pid="${App.pid.slice(0, 4)}" title="Bảng tổng hợp mủ của lái xe và của các đội sản xuất cả năm ${App.pid.slice(0, 4)} (cộng các tháng)">↓ Tổng hợp năm ${App.pid.slice(0, 4)}</button>` : ''}</div></div>
        ${table(list, 'Lái xe', 'gn-month', p => `${esc(App.empName(p.emp))}<div class="muted small">${esc(p.emp)} · ${p.trips} phiếu${p.missingDoi ? ` · <span class="warnc">${p.missingDoi} phiếu thiếu DRC</span>` : ''}</div>`)}</div>
      `;
  }
  // Bảng tổng tháng theo lái xe
  function monthTable(list, head, sk, name, cells, T, W) {
    return `<div class="scroll" data-sk="${sk}"><table class="small-tbl tmonth"><thead>
          <tr><th class="sc" rowspan="2">${head}</th><th class="c" colspan="${W.length + 3}">Theo phiếu đội</th><th class="c" colspan="${FAC.confirmDb ? 3 : 2}">Phiếu cân nhà máy</th><th class="c" colspan="2">Chênh lệch</th></tr>
          <tr>${W.map(([, l]) => `<th class="r">${esc(l.charAt(0).toUpperCase() + l.slice(1))}</th>`).join('')}<th class="r">Mủ đông (tạp, đông, dây)</th><th class="r">Quy khô mủ đông (tạp, đông, dây)</th><th class="r">Tổng quy khô</th><th class="r">Mủ nước</th>${FAC.confirmDb ? '<th class="r">Mủ nước tươi ĐB</th>' : ''}<th class="r">Mủ đông</th><th class="r">Mủ nước</th><th class="r">Mủ đông</th></tr></thead>
          <tbody>${list.map(p => `<tr><td class="sc">${name(p)}</td>${cells(p)}</tr>`).join('')
            || `<tr><td colspan="${W.length + 8 + (FAC.confirmDb ? 1 : 0)}"><div class="empty"><b>Chưa có phiếu nhà máy xác nhận trong tháng</b></div></td></tr>`}</tbody>
          ${list.length ? `<tfoot><tr><td class="sc">Tổng</td>${cells(T)}</tr></tfoot>` : ''}</table></div>`;
  }

  /* ---------- Thu mua (Chư Sê, Thành Công): phiếu theo tên hộ, mủ nước + mủ đông tạp, DRC từng loại ---------- */
  const TMK = E.THUMUA_KEYS;
  const tmSlips = () => DB.all('latex_trips').filter(t => E.isThuMua(t) && t.period === App.pid).sort(byNewest);
  const numIn = x => (x == null || x === '' || !+x ? '' : String(+x));
  // DRC tự tính từ kg và quy khô (hiện dưới ô quy khô)
  const tmNum = x => { const s = String(x == null ? '' : x).trim(); return +(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0; };
  const tmDrcTxt = (kg, qk) => { kg = tmNum(kg); qk = tmNum(qk); return kg > 0 && qk > 0 ? `DRC ${E.fmtNum(qk * 100 / kg, 2)}%${qk > kg + 1e-9 ? ' — lớn hơn nguyên liệu' : ''}` : 'DRC tự tính'; };
  function tmForm() {
    const t = ui.tmId ? DB.get('latex_trips', ui.tmId) : null, pid = App.pid, today = new Date().toISOString().slice(0, 10);
    const v = t || { date: today.slice(0, 7) === pid ? today : `${pid}-01`, holder: '', p: {}, drc: {}, note: '' };
    const holders = [...new Set(DB.all('latex_trips').filter(E.isThuMua).map(x => x.holder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    // Nhà máy nhập quy khô (qkInput, Chư Sê): ô quy khô (kg), DRC tự tính = quy khô ÷ kg
    const QKI = !!FAC.qkInput, q0 = t ? E.thuMuaQk(t) : {};
    const qkIn = x => (x ? String(Math.round(x * 1000) / 1000) : '');
    const drcF = k => (QKI
      ? `<div class="field"><label for="tm-qk-${k[0]}">Quy khô ${k[1].toLowerCase()} (kg)</label><input type="text" inputmode="decimal" data-act="tm-calc" id="tm-qk-${k[0]}" value="${esc(qkIn(q0[k[0]]))}" placeholder="Bắt buộc nếu có kg"><div class="muted small" id="tm-drcv-${k[0]}">${tmDrcTxt((v.p || {})[k[0]], q0[k[0]])}</div></div>`
      : `<div class="field"><label for="tm-drc-${k[0]}">DRC ${k[1].toLowerCase()} (%)</label><input type="number" min="0" max="100" step="0.01" inputmode="decimal" id="tm-drc-${k[0]}" value="${esc(numIn((v.drc || {})[k[0]]))}" placeholder="Bắt buộc nếu có kg"></div>`);
    return `
      <div class="toolbar"><button class="btn" data-act="tm-list">← Danh sách phiếu thu mua</button></div>
      <div class="card" style="max-width:720px"><div class="card-h"><div><h3>${t ? 'Sửa phiếu ' + esc(t.id) : 'Phiếu thu mua mới'}</h3><div class="muted small">${QKI ? 'Mủ tiểu điền của đơn vị thu mua: nhập tên hộ, kg và quy khô từng loại. DRC tự tính = quy khô ÷ kg.' : 'Mủ tiểu điền của đơn vị thu mua: nhập tên hộ, kg và DRC từng loại. Quy khô = kg × DRC.'} Các trường có dấu * là bắt buộc.</div></div></div>
        <form id="tm-form" data-act="tm-save" data-id="${esc(t ? t.id : '')}">
          <div class="fields">
            <div class="field"><label for="tm-date">Ngày thu mua *</label><input type="date" id="tm-date" value="${esc(v.date)}" min="${pid}-01" max="${pid}-${E.daysIn(pid)}" required></div>
            <div class="field"><label for="tm-holder">Tên hộ tiểu điền *</label><input type="text" id="tm-holder" list="tm-holders" autocomplete="off" placeholder="Họ tên chủ hộ" value="${esc(v.holder || '')}" required><datalist id="tm-holders">${holders.map(h => `<option value="${esc(h)}">`).join('')}</datalist></div>
            ${TMK.map(([k, l]) => `<div class="field"><label for="tm-${k}">${l} (kg)</label><input type="number" min="0" step="0.1" inputmode="decimal"${QKI ? ' data-act="tm-calc"' : ''} id="tm-${k}" value="${esc(numIn((v.p || {})[k]))}" placeholder="0"></div>
            ${drcF([k, l])}`).join('')}
            <div class="field"><label for="tm-note">Ghi chú</label><input type="text" id="tm-note" placeholder="Nếu có" value="${esc(v.note || '')}"></div>
          </div>
          <div class="toolbar gn-actions" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn" data-act="tm-list">Hủy</button><button type="submit" class="btn primary">${t ? 'Lưu thay đổi' : 'Lưu phiếu'}</button></div>
        </form></div>`;
  }
  function tmView() {
    if (ui.tmId !== null && App.can('tm.edit')) return tmForm();
    const list = tmSlips(), days = E.thuMuaDays(App.D(), App.pid), canE = App.can('tm.edit');
    const sumK = (k, f) => E.sum(days, d => d[k][f]);
    const newBtn = canE ? '<button class="btn primary" data-act="tm-new">＋ Lập phiếu thu mua</button>' : '';
    const q2 = x => E.fmtNum(x, 2);
    const rowsHtml = list.map(t => { const q = E.thuMuaQk(t); return `<tr><td class="nw">${F.dm(t.date)}</td><td>${esc(t.holder)}<div class="muted small mono">${esc(t.id)}</div></td>${TMK.map(([k]) => `<td class="r">${Z(+(t.p || {})[k] || 0, F.kg)}</td><td class="r">${esc(drcTxt((t.drc || {})[k]))}</td><td class="r b">${Z(q[k], q2)}</td>`).join('')}<td>${esc(t.note || '')}</td><td class="nw">${canE ? `<button class="btn sm" data-act="tm-edit" data-id="${t.id}">Sửa</button> <button class="btn sm danger" data-act="tm-del" data-id="${t.id}">Xóa</button>` : ''}</td></tr>`; }).join('');
    return `
      <div class="kpis">${kpi('Số phiếu', F.n(list.length), 'Trong tháng ' + esc(App.plabel()))}${TMK.map(([k, l]) => kpi(l, F.kg(sumK(k, 'kg')) + ' kg', 'Quy khô ' + q2(sumK(k, 'qk')) + ' kg')).join('')}</div>
      <div class="card flush"><div class="card-h"><div><h3>Phiếu thu mua</h3><div class="muted small">Đơn vị thu mua: tên hộ tiểu điền tự nhập, không chọn khu vực / đội. Chỉ mủ nước và mủ đông tạp, DRC từng loại.</div></div>
        <div class="toolbar"><button class="btn sm" data-act="xlsx" data-kind="thuMua" title="Bảng tổng hợp mủ đông tạp, mủ nước theo mẫu in + danh sách phiếu">↓ Bảng tổng hợp thu mua</button><button class="btn sm" data-act="xlsx" data-kind="tmYear" data-pid="${App.pid.slice(0, 4)}" title="Mủ thu mua từng tháng của năm ${App.pid.slice(0, 4)}">↓ Tổng hợp năm ${App.pid.slice(0, 4)}</button>${newBtn}</div></div>
        <div class="scroll"><table><thead><tr><th rowspan="2">Ngày</th><th rowspan="2">Hộ tiểu điền</th>${TMK.map(([, l]) => `<th colspan="3" class="c">${l}</th>`).join('')}<th rowspan="2">Ghi chú</th><th rowspan="2"></th></tr>
          <tr>${TMK.map(() => '<th class="r">Kg</th><th class="r">DRC</th><th class="r">Quy khô</th>').join('')}</tr></thead>
          <tbody>${rowsHtml || `<tr><td colspan="${4 + TMK.length * 3}" class="muted">Chưa có phiếu thu mua${canE ? ' — bấm “＋ Lập phiếu thu mua”' : ''}</td></tr>`}</tbody></table></div></div>
      ${days.length ? `<div class="card flush"><div class="card-h"><div><h3>Tổng hợp theo ngày</h3><div class="muted small">Như bảng in: mỗi ngày nguyên liệu và quy khô (kg) của từng loại</div></div></div>
        <div class="scroll"><table><thead><tr><th rowspan="2">Ngày</th>${TMK.map(([, l]) => `<th colspan="2" class="c">${l}</th>`).join('')}</tr><tr>${TMK.map(() => '<th class="r">Nguyên liệu</th><th class="r">Quy khô</th>').join('')}</tr></thead>
          <tbody>${days.map(d => `<tr><td>${F.date(d.date)}</td>${TMK.map(([k]) => `<td class="r">${Z(d[k].kg, F.kg)}</td><td class="r">${Z(d[k].qk, q2)}</td>`).join('')}</tr>`).join('')}</tbody>
          <tfoot><tr><td class="b">Tổng</td>${TMK.map(([k]) => `<td class="r b">${F.kg(sumK(k, 'kg'))}</td><td class="r b">${q2(sumK(k, 'qk'))}</td>`).join('')}</tr></tfoot></table></div></div>` : ''}`;
  }
  App.on('input', 'tm-calc', el => {
    const f = el.closest('form');
    TMK.forEach(([k]) => { const o = f.querySelector('#tm-drcv-' + k); if (o) o.textContent = tmDrcTxt(f.querySelector('#tm-' + k).value, f.querySelector('#tm-qk-' + k).value); });
  });
  App.on('click', 'tm-new', () => { ui.tmId = ''; App.render(); window.scrollTo(0, 0); });
  App.on('click', 'tm-edit', el => { ui.tmId = el.dataset.id; App.render(); window.scrollTo(0, 0); });
  App.on('click', 'tm-list', () => { ui.tmId = null; App.render(); });
  App.on('click', 'tm-del', async el => {
    const t = DB.get('latex_trips', el.dataset.id);
    if (!t || !(await App.confirm(`Xóa phiếu thu mua ${t.id} của hộ ${t.holder}?`, { okLabel: 'Xóa', danger: true }))) return;
    App.run(() => A.deleteThuMua(t.id), 'Đã xóa phiếu thu mua');
  });
  App.on('submit', 'tm-save', async el => {
    const g = id => el.querySelector('#' + id).value;
    const input = Object.assign({ id: el.dataset.id || undefined, date: g('tm-date'), holder: g('tm-holder'), note: g('tm-note') }, ...TMK.map(([k]) => (FAC.qkInput ? { [k]: g('tm-' + k), ['qk_' + k]: g('tm-qk-' + k) } : { [k]: g('tm-' + k), ['drc_' + k]: g('tm-drc-' + k) })));
    const r = await App.run(() => A.saveThuMua(input), x => `Đã lưu ${x.id} · ${x.holder}`);
    if (r) { ui.tmId = null; App.render(); window.scrollTo(0, 0); }
  });

  App.on('click', 'gn-tab', el => { document.querySelectorAll('.overlay,.drawer').forEach(o => o.remove()); ui.tab = el.dataset.val; ui.editId = ''; ui.form = false; ui.tmId = null; App.render(); });
  App.on('click', 'gn-src', el => { ui.src = el.dataset.val; ui.editId = ''; ui.form = false; ui.tmId = null; App.render(); });
  App.on('change', 'gn-f', el => { ui[el.dataset.k] = el.value; App.render(); });
  App.on('input', 'gn-q', el => { ui.q = el.value; clearTimeout(ui._t); ui._t = setTimeout(() => App.render(), 250); });

  App.register({
    key: 'trips', title: 'Giao nhận mủ', short: 'Giao nhận mủ', roles: ['laixe', 'kho', 'totruong', 'ketoan', 'lanhdao'],
    render() {
      const tab = curTab();
      const body = { entry: () => srcBar() + (srcOf() === 'tm' ? tmView() : ui.form ? entryForm() : entryList()), factory, day: dayView, month: monthView }[tab];
      return App.head('Giao nhận mủ', 'Lái xe nhập phiếu nhận mủ tại các đội, nhà máy kiểm đếm, xác nhận số thực nhận và nhập DRC để ra khối lượng quy khô.')
        + stepBar(tab) + App.moduleIssueBar('trips') + (App.period() ? body() : '');
    },
  });
})();

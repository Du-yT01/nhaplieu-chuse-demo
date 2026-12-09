/* Bộ dựng chung cho các phân hệ chấm công bộ phận (Tổ Đánh Đông, Chế biến, CKCĐ + NT, Chà thùng, Xe nâng, Cán ủ):
   mỗi ngày có các cột cố định (Công ty / Ia Lâu, dây chuyền · loại mủ, hoặc một cột Công), mỗi ô là công của một người.
   Nhập: tích ô theo ngày, hoặc tích cả tháng ở Bảng tháng; công lẻ sửa ngay trong ô. */
(function () {
  'use strict';
  const { E, A, DB, esc, F, Z } = App;
  const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const cg = x => F.n(x, Math.abs(x % 1) > 1e-9 ? 1 : 0);
  const wFmt = w => (w === 1 ? '✓' : cg(w));
  // Kết chuyển sang năm sau (Chư Sê): cột nhập sản lượng tay (Cán ủ) và sản lượng nhập cuối tháng (Xe nâng) có thêm ô kết chuyển
  const KC = () => !!(window.Factories.cur || {}).ketChuyen;

  // cfg: { kind, key, title, headTitle, desc, roles, team() → nhân viên mặc định, teamLabel, colNoun, addLabel, note }
  App.crewModule = cfg => {
    const { kind } = cfg, p = kind;
    const C = E.CREWS[kind], dims = C.dims, keys = dims.map(d => d.k);
    const perm = kind + '.edit';
    // Ăn ca sáng của từng người trong ngày: lưu chung bảng chấm công (tab Ăn ca sáng) — bộ phận đánh dấu ngay khi chấm
    const sangOf = (emp, d) => { const c = (((DB.get('attendance', `${App.pid}|${emp}`) || {}).sang) || [])[d - 1]; return c === 'SP' || c === 'L'; };
    const canSang = () => App.can('sang.edit');
    // Phân hệ noSangTrip (giao nhận vật tư): lái xe ngày đã có phiếu giao nhận mủ thì không được ăn ca sáng
    const tripDay = (emp, d) => !!C.noSangTrip && E.hasTrip(App.D(), emp, dateOf(d));
    // Tích nhanh ăn ca sáng: người có công trong ngày ở phân hệ này (mọi cột), trong phạm vi người được chấm (tổ trưởng nhóm: nhóm mình + người tăng cường)
    const workedOn = d => { const ids = new Set(); recs().filter(s => s.date === dateOf(d)).forEach(s => s.members.forEach(m => { if (+m.w > 0 && (inScope({ id: m.emp }) || m.tc) && !tripDay(m.emp, d)) ids.add(m.emp); })); return ids; };
    const sangAllBtn = (d, label = '✓ người có công') => (canSang() ? `<div class="sang-q"><button class="btn xs" data-act="${p}-sang-all" data-d="${d}" data-v="1" title="Tích ăn ca sáng cho mọi người có công ngày này">${label}</button><button class="btn xs" data-act="${p}-sang-all" data-d="${d}" data-v="0" title="Bỏ tích ăn ca sáng của mọi người ngày này">Bỏ</button></div>` : '');
    const sangBox = (e, d, mobile) => (tripDay(e.id, d) ? '<span class="muted small" title="Ngày này đã có phiếu giao nhận mủ — không được ăn ca sáng">Có GN mủ</span>' : canSang() ? `<label class="${mobile ? 'sang-tog' : ''}" title="Ăn ca sáng"><input type="checkbox" data-act="${p}-sang" data-emp="${e.id}" data-d="${d}"${sangOf(e.id, d) ? ' checked' : ''} aria-label="${esc(e.name)} ăn ca sáng">${mobile ? ' Ăn sáng' : ''}</label>` : (sangOf(e.id, d) ? '✓' : ''));
    // Ngày không làm sản phẩm: chọn mã công khác (+ thời gian, Ô ốm, TS thai sản, P phép…) — lưu ở bảng chấm công như chấm tay
    const canCode = () => App.can(perm) || App.can('attendance.edit');
    const codeOf = (emp, d) => { const c = (((DB.get('attendance', `${App.pid}|${emp}`) || {}).days) || [])[d - 1] || '', x = E.codesOf(App.D())[c]; return c && (!x || x.group !== 'sp') ? c : ''; };
    const codeSel = (e, d, mobile) => {
      const c = codeOf(e.id, d), codes = E.codesOf(App.D()), g = c ? (codes[c] || {}).group || 'x' : '';
      if (!canCode()) return c ? `<b class="mono" title="${esc((codes[c] || {}).label || '')}">${esc(c)}</b>` : '';
      const opts = Object.values(codes).filter(x => x.group !== 'sp').map(x => [x.id, `${x.id} · ${x.label}`]);
      return `<select class="code-sel${g ? ' g-' + g : ''}" data-act="${p}-code" data-emp="${e.id}" data-d="${d}" title="Ngày không làm sản phẩm: lương thời gian, ốm, thai sản, phép…" aria-label="${esc(e.name)} · mã công ngày ${d}">${App.opts([['', mobile ? 'Mã công khác…' : '—']].concat(opts), c)}</select>`;
    };
    const ui = App.ui[cfg.key] = Object.assign({ tab: 'day', day: 1, combo: '' }, App.ui[cfg.key] || {});
    const dateOf = d => `${App.pid}-${String(d).padStart(2, '0')}`;
    const rank = s => dims.map(d => d.opts.findIndex(o => o[0] === s[d.k]));
    const byRank = (a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
    // Phân hệ có cấu hình region: chọn khu vực ở đầu trang, mặc định KV1; chỉ xem / nhập bản ghi của khu vực đó (hiện không phân hệ nào dùng)
    const curKv = () => { const list = DB.all('regions'); if (ui.region && list.some(r => r.id === ui.region)) return ui.region; return (list.find(r => r.id === 'KV01') || list[0] || {}).id || ''; };
    const recs = () => DB.all(C.store).filter(s => !C.region || s.region === curKv());
    const withKv = o => (C.region ? Object.assign(o, { region: o.region || curKv() }) : o);
    const colsOf = date => recs().filter(s => s.date === date).sort(byRank);
    // Phân hệ có nhóm theo tháng: danh sách người = người đã chọn vào nhóm của tháng
    // Tổ trưởng nhóm (Chế biến N1/N2/N3): chỉ thấy và chấm người trong nhóm của mình
    // cfg.groupKind: nhóm lấy ở chỗ khác, không có tab Nhóm tháng riêng (Cán ủ: nhóm tháng của Chế biến; 'team': tổ trong danh mục nhân viên)
    // cfg.groupCol: mỗi nhóm / tổ một cột (Cán ủ, GCN – TP – SVR10-20) — người chỉ chấm được ở cột của mình
    // Người → nhóm / tổ theo E.crewGroupMap; tên dòng tiêu đề nhóm theo cfg.groupLabel (mặc định "Nhóm N1")
    const gmap = () => E.crewGroupMap(App.D(), kind, App.pid) || {};
    const gNoun = cfg.groupKind === 'team' ? 'tổ' : 'nhóm';
    const gLabel = k => (k ? (cfg.groupLabel ? cfg.groupLabel(k) : 'Nhóm ' + k) : 'Chưa xếp ' + gNoun);
    const lg = () => (cfg.memberGroups && A.leaderGroup ? A.leaderGroup(kind) : null);
    const inScope = e => !lg() || gmap()[e.id] === lg();
    const allLbl = () => (lg() ? 'cả ' + gNoun + (cfg.groupLabel ? '' : ' ' + lg()) : cfg.groupCol ? 'cả ' + gNoun : 'cả tổ');
    const team = () => (cfg.memberGroups ? (g => DB.all('employees').filter(e => g[e.id] && (!lg() || g[e.id] === lg())))(gmap()) : cfg.team()).filter(e => e.status === 'dang_lam').sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    const colOk = (s, e) => !cfg.groupCol || gmap()[e.id] === s[cfg.groupCol];
    // Tăng cường: người không thuộc danh sách / nhóm của cột, sang làm trong ngày — lưu cờ tc, chấm được ở mọi cột, công vẫn vào Chấm công của người đó
    const isTc = (emp, col) => !team().some(e => e.id === emp && (!col || colOk(col, e)));
    const mem = (emp, col, w = 1) => Object.assign({ emp, w }, isTc(emp, col) ? { tc: true } : {});
    const homeOf = e => (cfg.memberGroups && gmap()[e.id] ? gLabel(gmap()[e.id]) : (DB.get('teams', e.team) || {}).name || e.team || E.DEPTS[e.dept] || '');
    const tcTag = e => `<span class="chip tc" title="Người tổ khác sang tăng cường">tăng cường${homeOf(e) ? ' · ' + esc(homeOf(e)) : ''}</span>`;
    // Người có công tăng cường trong tháng (bảng tổng hợp)
    const tcMonth = e => recs().some(s => s.period === App.pid && s.members.some(m => m.emp === e.id && m.tc)) || !team().some(b => b.id === e.id);
    // Công của một người trong ngày ở mọi phân hệ chấm công (để biết đã chấm ở tổ khác chưa)
    const dayCongAll = (date, emp) => { const D = App.D(), by = []; let w = 0;
      Object.entries(E.CREWS).forEach(([k, X]) => (D[X.store] || []).filter(x => x.date === date).forEach(x => (x.members || []).forEach(m => {
        if (m.emp === emp && +m.w) { w += +m.w; by.push(`${X.title || k}${E.crewName(k, x) ? ' · ' + E.crewName(k, x) : ''}`); } })));
      return { w: Math.round(w * 1000) / 1000, by }; };
    // Bảng có phân vùng theo chiều đầu (dây chuyền): tiêu đề cột chỉ ghi loại mủ, tên dây chuyền nằm ở hàng phân vùng
    const head = (s, canE) => (allCombos().length === 1 || (dims.length > 1 && dims[0].chip) ? `<div class="b">${(t => (s.virtual ? t : `<button class="lnk" data-act="${p}-edit" data-id="${s.id}" title="Ghi chú, thêm người ngoài danh sách, xóa">${t}</button>`))(allCombos().length === 1 ? 'Công' : esc(E.crewLabel(kind, dims[1].k, s[dims[1].k])))}</div>` : dims.map((d, i) => {
      const v = esc(E.crewLabel(kind, d.k, s[d.k], true));
      if (i === 0) return s.virtual ? `<div class="b">${v}</div>` : `<button class="lnk" data-act="${p}-edit" data-id="${s.id}" title="Ghi chú, thêm người ngoài danh sách, xóa">${v}</button>`;
      return d.chip ? `<div><span class="dd-tag ${esc(s[d.k])}">${v}</span></div>` : `<div class="b small">${v}</div>`;
    }).join(''))
      + (C.autoSl ? (isMonthSl(keyOf(s)) ? monthSlIn(keyOf(s), canE)
        : (v => `<div class="small mono sl-auto" title="${esc(slFrom(keyOf(s)))}">${v ? 'SL ' + F.t(v) + ' t' : '<span class="muted">SL —</span>'}</div>`)((E.crewAutoSl(App.D(), kind, s.date || dateOf(ui.day)) || {})[keyOf(s)])) : '')
      + (C.sl && !C.autoSl && (canE || !s.virtual) ? (canE ? `<input type="number" class="sl-in" min="0" step="0.001" inputmode="decimal" data-act="${p}-sl" data-id="${s.id || ''}" data-combo="${esc(keyOf(s))}" data-date="${s.date || dateOf(ui.day)}" value="${esc(s.sl || '')}" placeholder="SL tấn" title="Sản lượng trong ngày (tấn)" aria-label="Sản lượng ${esc(E.crewName(kind, s))}">` : `<div class="muted small mono">SL ${F.t(+s.sl || 0)} t</div>`)
        + (KC() ? (canE ? `<input type="number" class="sl-in kc-sl${+s.kc ? ' own' : ''}" min="0" step="0.001" inputmode="decimal" data-act="${p}-kc" data-id="${s.id || ''}" data-combo="${esc(keyOf(s))}" data-date="${s.date || dateOf(ui.day)}" value="${esc(s.kc || '')}" placeholder="KC tấn" title="Kết chuyển sang năm sau (tấn) — nhập riêng, không trừ vào sản lượng thường; tính lương riêng ở Bảng lương A1" aria-label="Kết chuyển ${esc(E.crewName(kind, s))}">`
          : (+s.kc ? `<div class="kc-tag mono">KC ${F.t(+s.kc)} t</div>` : '')) : '') : '')
      + (C.autoQk ? (q => `<div class="small mono qk-auto" title="Tự lấy từ Giao nhận mủ (quy khô ngày)">${q && q[keyOf(s)] ? 'QK ' + F.kg(q[keyOf(s)]) + ' kg' : '<span class="muted">QK —</span>'}</div>`)(dayQkCache()) : '')
      + (canE ? `<div><button class="btn xs" data-act="${p}-bulk" data-v="1" data-id="${s.id || ''}" data-combo="${esc(keyOf(s))}" title="Chấm đủ công cho cả danh sách">✓ ${allLbl()}</button></div>` : '');
    // Quy khô của ngày đang xem (Tổ Đánh Đông tự lấy từ Giao nhận mủ)
    const dayQkCache = () => E.crewAutoQk(App.D(), kind, dateOf(ui.day));
    // Mọi cột cố định của một ngày (vd Đánh đông: 3 loại mủ; Chế biến: dây chuyền × loại mủ)
    const allCombos = () => { let cs = [{}]; dims.forEach(d => { cs = cs.flatMap(c => E.crewOpts(kind, d.k, c).map(o => Object.assign({}, c, { [d.k]: o[0] }))); }); return cs; };
    const keyOf = c => keys.map(k => c[k]).join('|');
    const colTitle = c => (allCombos().length === 1 ? 'Công' : E.crewName(kind, c));
    const chipLabel = c => (cfg.chipLabel ? cfg.chipLabel(c) : colTitle(c));
    // Phân vùng cột theo chiều đầu (vd Chế biến: Dây chuyền 2 tấn / 1,5 tấn / Khác): hàng tiêu đề nhóm + viền, nền màu theo nhóm
    // Nguồn sản lượng tự động của cột (cfg.slSource: cột lấy từ nơi khác, vd xúc lật cán ủ lấy từ Cán ủ)
    const isMonthSl = combo => (C.monthSl || []).includes(combo);
    // Ô sản lượng cả tháng ngay dưới tiêu đề cột (nhập cuối tháng; ngày nào cũng hiện cùng một số của tháng)
    const monthSlIn = (combo, canE) => { const v = (E.crewAutoSl(App.D(), kind, App.pid) || {})[combo];
      return canE ? `<input type="number" class="sl-in" min="0" step="0.001" inputmode="decimal" data-act="${p}-msl-month" data-combo="${esc(combo)}" value="${v != null ? esc(v) : ''}" placeholder="SL tháng" title="Sản lượng cả tháng (tấn) — nhập cuối tháng" aria-label="Sản lượng cả tháng ${esc(comboLabel(combo))}">`
        : `<div class="small mono sl-auto" title="Sản lượng cả tháng (nhập cuối tháng)">${v ? 'SL tháng ' + F.t(v) + ' t' : '<span class="muted">SL tháng —</span>'}</div>`; };
    const slFrom = combo => (cfg.slSource && cfg.slSource[combo]) || 'Tự lấy từ phiếu nhập kho thành phẩm của ngày';
    const grouped = dims.length > 1 && dims[0].chip;
    // cfg.zones: tô đậm từng vùng, bỏ đường kẻ ô (Tổ sản xuất Thành Công)
    const zones = grouped && cfg.zones ? ' zones' : '';
    const gOf = c => (grouped ? String(c.split ? c.split('|')[0] : c[dims[0].k]) : '');
    const gCls = (c, i, arr) => (grouped ? ` gcol g-${esc(gOf(c))}${i === 0 || gOf(arr[i - 1]) !== gOf(c) ? ' gstart' : ''}` : '');
    const groupRow = (cols, tail) => {
      if (!grouped) return '';
      const runs = [];
      cols.forEach(c => { const g = gOf(c); if (runs.length && runs[runs.length - 1].g === g) runs[runs.length - 1].n++; else runs.push({ g, n: 1 }); });
      return `<tr class="grp-row"><th class="sc"></th>${runs.map(r => `<th class="grp gstart g-${esc(r.g)}" colspan="${r.n}">${esc(E.crewLabel(kind, dims[0].k, r.g))}</th>`).join('')}${tail ? `<th colspan="${tail}"></th>` : ''}</tr>`;
    };
    // Nhóm người theo tháng (cfg.memberGroups): sắp người theo nhóm, chèn dòng tiêu đề nhóm
    const grpMap = () => (cfg.memberGroups ? gmap() : {});
    // Thứ tự nhóm: theo cột nhóm của phân hệ (Cán ủ, GCN – TP – SVR10-20), nếu không theo danh mục tổ N1, N2…
    const grpOrder = () => (cfg.groupCol ? E.crewOpts(kind, cfg.groupCol).map(o => o[0]) : E.groupOptions(App.D())).concat(['']);
    const byGroup = list => { if (!cfg.memberGroups) return list; const g = grpMap(), o = grpOrder(); return list.slice().sort((a, b) => o.indexOf(g[a.id] || '') - o.indexOf(g[b.id] || '') || a.name.localeCompare(b.name, 'vi')); };
    const withGroups = (list, colspan, rowFn, sub) => {
      if (!cfg.memberGroups) return list.map(rowFn).join('');
      const g = grpMap(); let cur = null, out = '';
      byGroup(list).forEach(e => {
        const k = g[e.id] || '';
        if (k !== cur) { cur = k; const mem = list.filter(x => (g[x.id] || '') === k); out += sub ? sub(k, mem) : `<tr class="grp-h"><td class="sc" colspan="${colspan}">${esc(gLabel(k))} · ${mem.length} người</td></tr>`; }
        out += rowFn(e);
      });
      return out;
    };
    const comboLabel = c => { const v = c.split('|'); return C.sum.map((k, i) => E.crewLabel(kind, k, v[i], true)).join(' · '); };

    /* ---------- theo ngày ---------- */
    function dayView() {
      const n = E.daysIn(App.pid), hol = (App.period() || {}).holidays || [];
      if (ui.day > n) ui.day = 1;
      const byDay = E.groupBy(recs().filter(s => s.period === App.pid), s => +s.date.slice(8));
      const date = dateOf(ui.day);
      const saved = colsOf(date);
      const canE = App.can(perm);
      // Cột cố định, ngày nào cũng như nhau: cột chưa có ai là cột trống, tick người đầu tiên thì lưu
      const list = canE || saved.length ? allCombos().map(c => saved.find(x => keyOf(x) === keyOf(c)) || Object.assign({ virtual: true, members: [] }, c))
        .concat(saved.filter(x => !allCombos().some(c => keyOf(c) === keyOf(x)))) : [];
      const inCol = new Set(list.flatMap(s => s.members.map(m => m.emp)));
      const tcIds = new Set(list.flatMap(s => s.members.filter(m => m.tc).map(m => m.emp)));
      const base = team();
      // Người ngoài danh sách có công trong ngày (tăng cường) xếp riêng cuối bảng
      const extra = DB.all('employees').filter(e => inCol.has(e.id) && !base.some(b => b.id === e.id) && (inScope(e) || tcIds.has(e.id))).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      const people = base.concat(extra);
      const tcP = e => !base.some(b => b.id === e.id);
      const wd = WD[new Date(+App.pid.slice(0, 4), +App.pid.slice(5) - 1, ui.day).getDay()];
      // Điện thoại: chọn một cột (chip), danh sách người bên dưới — chạm cả dòng để chấm
      const mobileGrid = () => {
        if (!list.length) return `<div class="card empty"><b>Ngày này chưa chấm công</b></div>`;
        const ci = Math.min(ui.col || 0, list.length - 1), col = list[ci];
        const chips = list.map((s, i) => `<button data-act="${p}-col" data-i="${i}" aria-pressed="${i === ci}" class="${s.virtual ? 'virtual' : ''}">${esc(chipLabel(s))} · ${s.members.length}</button>`).join('')
;
        const attrs = `data-id="${col.id || ''}" data-combo="${esc(keys.map(k => col[k]).join('|'))}"`;
        const tools = canE ? `<div class="m-tools"><button class="btn sm" data-act="${p}-bulk" data-v="1" ${attrs}>✓ ${allLbl().replace(/^c/, 'C')}</button>${col.virtual ? '' : `<button class="btn sm" data-act="${p}-bulk" data-v="0" ${attrs}>Bỏ hết</button><button class="btn sm" data-act="${p}-edit" data-id="${col.id}" aria-label="Công lẻ, ghi chú">Công lẻ</button>`}${C.autoSl ? (isMonthSl(keyOf(col)) ? `<label class="m-sl">SL tháng${monthSlIn(keyOf(col), true)}tấn</label>` : `<span class="muted small">SL ${F.t((E.crewAutoSl(App.D(), kind, dateOf(ui.day)) || {})[keyOf(col)] || 0)} t · ${esc(slFrom(keyOf(col)).replace(/^Tự lấy /, ''))}</span>`) : ''}${C.sl && !C.autoSl && !col.virtual ? `<label class="m-sl">SL<input type="number" id="${p}-msl" min="0" step="0.001" inputmode="decimal" data-act="${p}-sl" data-id="${col.id}" value="${esc(col.sl || '')}" placeholder="0" aria-label="Sản lượng (tấn)">tấn</label>` : ''}</div>` : '';
        const g = grpMap(); let curG = null;
        const rows = byGroup(base.filter(e => colOk(col, e) || col.members.some(x => x.emp === e.id))).concat(extra).map(e => {
          const m = col.members.find(x => x.emp === e.id);
          const gh = cfg.memberGroups && (g[e.id] || '') !== curG ? (curG = g[e.id] || '', `<div class="m-grp">${esc(gLabel(curG))}</div>`) : '';
          const meta = tcP(e) || tcIds.has(e.id) ? ' ' + tcTag(e) : '';
          return `${gh}<div class="m-row-wrap">${canE ? `<label class="m-row${m ? ' on' : ''}"><input type="checkbox" data-act="${p}-toggle" ${attrs} data-emp="${e.id}"${m ? ' checked' : ''}><span>${esc(e.name)}${meta}</span><b class="mono">${m ? cg(m.w) : ''}</b></label>`
            : `<div class="m-row${m ? ' on' : ''}"><span>${m ? '✓' : ''}</span><span>${esc(e.name)}${meta}</span><b class="mono">${m ? cg(m.w) : ''}</b></div>`}${sangBox(e, ui.day, true)}${m ? '' : codeSel(e, ui.day, true)}</div>`;
        }).join('');
        return `${list.length > 1 ? `<div class="m-cols">${chips}</div>` : ''}${tools}${canSang() ? `<div class="m-tools"><span class="muted small">Ăn ca sáng</span>${sangAllBtn(ui.day, '✓ Cả người có công')}</div>` : ''}<div class="m-people">${rows}</div>`;
      };
      const grid = App.mobile() ? mobileGrid() : list.length ? `<div class="card flush"><div class="scroll tall sticky" data-sk="${p}-day"><table class="cc${grouped ? ' grouped' : ''}${zones}"><thead>${groupRow(list, (C.noTotal ? 0 : 1) + 1)}<tr><th class="sc">Nhân sự</th>
          ${list.map((s, i, a) => `<th class="c${s.virtual ? ' vcol' : ''}${gCls(s, i, a)}" style="min-width:110px">${head(s, canE)}</th>`).join('')}${C.noTotal ? '' : `<th class="r">Tổng ${C.unit}</th>`}<th class="cd-c" title="Ngày không làm sản phẩm: chọn mã công (+ thời gian, Ô ốm, TS thai sản, P phép, N ngừng việc…) — tự vào Chấm công">Chấm công khác</th><th class="c sang-c" title="Đánh dấu người ăn ca sáng hôm nay — tự vào Chấm công › Ăn ca sáng">Ăn ca sáng${sangAllBtn(ui.day)}</th></tr></thead>
          <tbody>${(rowFn => withGroups(base, list.length + (C.noTotal ? 3 : 4), rowFn)
            + (extra.length ? `<tr class="grp-h tc-h"><td class="sc" colspan="${list.length + (C.noTotal ? 3 : 4)}">Tăng cường từ tổ khác · ${extra.length} người</td></tr>` + extra.map(rowFn).join('') : ''))(e => {
            const cells = list.map((s, i, a) => {
              const m = s.members.find(x => x.emp === e.id);
              if (!m && !colOk(s, e) && !tcP(e)) return `<td class="ddc na${gCls(s, i, a)}"></td>`;
              return `<td class="ddc${gCls(s, i, a)}">${canE ? `<span class="wcell"><input type="checkbox" data-act="${p}-toggle" data-id="${s.id || ''}" data-combo="${esc(keyOf(s))}" data-emp="${e.id}"${m ? ' checked' : ''} aria-label="${esc(e.name)} · ${esc(colTitle(s))}">${m ? `<input type="number" class="w-in${Math.abs(+m.w - 1) > 1e-9 ? ' w-part' : ''}" min="0" max="3" step="0.1" inputmode="decimal" data-act="${p}-w" data-id="${s.id}" data-emp="${e.id}" value="${m.w}" title="Công: 1 đủ công, 0,5 nửa công" aria-label="Công ${esc(e.name)}">` : ''}</span>` : (m ? wFmt(m.w) : '')}</td>`;
            }).join('');
            const cnt = E.sum(list, s => (s.members.find(x => x.emp === e.id) || {}).w || 0);
            return `<tr${tcP(e) ? ' class="tc-row"' : ''}><td class="sc">${esc(e.name)}<div class="muted small">${esc(e.id)}${tcP(e) || tcIds.has(e.id) ? ' ' + tcTag(e) : e.team && !cfg.memberGroups ? ' · ' + esc(e.team) : ''}</div></td>${cells}${C.noTotal ? '' : `<td class="r b">${Z(cnt, cg)}</td>`}<td class="c">${cnt ? (codeOf(e.id, ui.day) ? `<span class="flag" title="Có công sản phẩm nhưng còn mã ${esc(codeOf(e.id, ui.day))} — bỏ tích công hoặc bỏ mã">${esc(codeOf(e.id, ui.day))}</span>` : '') : codeSel(e, ui.day)}</td><td class="ddc sang-c">${sangBox(e, ui.day)}</td></tr>`;
          })}</tbody>
          <tfoot><tr><td class="sc">Số người</td>${list.map((s, i, a) => `<td class="c${gCls(s, i, a)}">${s.members.length}</td>`).join('')}${C.noTotal ? '' : '<td></td>'}<td class="c">${Z(people.filter(e => codeOf(e.id, ui.day)).length, F.n)}</td><td class="c">${people.filter(e => sangOf(e.id, ui.day)).length}</td></tr></tfoot></table></div></div>`
        : `<div class="card empty"><b>Ngày này chưa chấm công</b></div>`;
      const nav = `<button class="btn sm" data-act="${p}-day" data-d="${ui.day - 1}"${ui.day > 1 ? '' : ' disabled'} aria-label="Ngày trước">‹</button><button class="btn sm" data-act="${p}-day" data-d="${ui.day + 1}"${ui.day < n ? '' : ' disabled'} aria-label="Ngày sau">›</button>`;
      const prevDay = Object.keys(byDay).map(Number).filter(d => d < ui.day).sort((a, b) => b - a)[0];
      const qkMiss = C.autoQk && (E.crewAutoQk(App.D(), kind, date) || {}).missing ? '<div class="banner warn">Ngày này Giao nhận mủ còn thiếu DRC / quy khô nên quy khô của tổ chưa đủ.</div>' : '';
      const ro = (!A.can(perm) ? `<div class="banner warn">Vai trò “${esc(A.ROLES[A.ctx.role])}” chỉ được xem. Muốn chấm công, chọn vai trò <b>${A.leaderRoles(kind).map(r => esc(A.ROLES[r])).join(' / ')}</b>, <b>Tổ trưởng (mọi tổ)</b> hoặc <b>Văn phòng / kế toán</b> ở thanh trên cùng.</div>` : '')
        + (lg() ? `<div class="banner">Bạn chấm công <b>${esc(cfg.groupLabel ? gLabel(lg()) : 'nhóm ' + lg())}</b> (${team().length} người theo ${cfg.groupKind === 'team' ? 'danh mục nhân viên' : 'nhóm tháng ' + esc(App.plabel())}). Người ${gNoun} khác do tổ trưởng ${gNoun} đó chấm.</div>` : '');
      return ro + qkMiss + `
        <div class="card days-card"><div class="card-h d-only"><h3>Ngày làm việc · ${esc(App.plabel())}</h3><span class="muted small">Số trên mỗi ngày = số người có công</span></div>
          <div class="days">${Array.from({ length: n }, (_, i) => {
            const d = i + 1, ls = byDay[d] || [];
            return `<button class="day ${hol.includes(d) ? 'hol' : ''} ${ls.length ? '' : 'empty'}" aria-pressed="${d === ui.day}" data-act="${p}-day" data-d="${d}"><span class="d">${String(d).padStart(2, '0')}${hol.includes(d) ? ' · lễ' : ''}</span><span class="v">${ls.length ? new Set(ls.flatMap(x => x.members.map(m => m.emp))).size + ' người' : '—'}</span></button>`;
          }).join('')}</div></div>
        <div class="pane-head day-head"><div><h3><span class="m-only">${nav}</span>${wd}, ${F.date(date)}${hol.includes(ui.day) ? ' <span class="chip hol">Lễ</span>' : ''}</h3><p class="small muted m-hide">${saved.length ? `${inCol.size} người có công.` : 'Chưa chấm ngày này.'} Tích ô = 1 công, sửa số cạnh ô nếu công lẻ (0,5…). “✓ cả tổ” chấm nhanh cả danh sách. Người không làm sản phẩm: chọn mã ở cột “Chấm công khác” (+ thời gian, Ô ốm, TS thai sản, P phép…).</p></div>
          <div class="toolbar"><span class="d-only">${nav}</span>${canE && prevDay && !(lg() ? saved.some(s => s.members.some(m => inScope({ id: m.emp }))) : saved.length) ? `<button class="btn primary" data-act="${p}-copy" data-from="${dateOf(prevDay)}">Chép y ngày ${String(prevDay).padStart(2, '0')}</button>` : ''}${canE ? `<button class="btn sm" data-act="${p}-tc" title="Thêm người tổ khác sang làm trong ngày này">+ Tăng cường</button>` : ''}<button class="btn sm d-only" data-act="xlsx" data-kind="${kind}">↓ Xuất Excel</button></div></div>
        ${grid}`;
    }

    /* ---------- bảng tháng: người × ngày, tick thẳng như bảng chấm công giấy ---------- */
    function gridView() {
      const n = E.daysIn(App.pid), hol = (App.period() || {}).holidays || [];
      const canE = App.can(perm);
      const combos = allCombos();
      // Nhiều cột / tổ: thêm "Tất cả" (mặc định) — xem công cả ngày của từng người cộng mọi cột
      const multi = combos.length > 1;
      const gc = ui.gc === 'sang' || (multi && ui.gc === 'all') || combos.some(c => keyOf(c) === ui.gc) ? ui.gc : multi ? 'all' : keyOf(combos[0]);
      const all = gc === 'all';
      const month = recs().filter(s => s.period === App.pid && keyOf(s) === gc);
      const byDate = Object.fromEntries(month.map(s => [s.date, s]));
      const dayRecs = all ? E.groupBy(recs().filter(s => s.period === App.pid), s => s.date) : {};
      // "Tất cả": người chỉ có một cột của mình (chia cột theo nhóm / tổ) thì tích thẳng vào cột đó; còn lại chỉ xem tổng công trong ngày
      const ownCombo = e => { if (!cfg.groupCol) return null; const own = combos.filter(c => colOk(c, e)); return own.length === 1 ? keyOf(own[0]) : null; };
      // Chọn một cột tổ / nhóm (phân hệ chia cột theo tổ / nhóm): chỉ hiện người của tổ / nhóm đó (và người đã có công ở cột này trong tháng)
      const gcCol = cfg.groupCol && !all && gc !== 'sang' ? Object.fromEntries(keys.map((k, i) => [k, gc.split('|')[i]])) : null;
      const inGc = new Set(month.flatMap(s => s.members.map(m => m.emp)));
      const allW = (e, d) => E.sum(dayRecs[dateOf(d)] || [], s => E.sum(s.members.filter(m => m.emp === e.id), m => +m.w || 0));
      const inM = new Set(recs().filter(s => s.period === App.pid).flatMap(s => s.members.map(m => m.emp)));
      const base = team();
      const tcM = new Set(recs().filter(s => s.period === App.pid).flatMap(s => s.members.filter(m => m.tc).map(m => m.emp)));
      const people = base.concat(DB.all('employees').filter(e => inM.has(e.id) && !base.some(b => b.id === e.id) && (inScope(e) || tcM.has(e.id))).sort((a, b) => a.name.localeCompare(b.name, 'vi')))
        .filter(e => !gcCol || colOk(gcCol, e) || inGc.has(e.id));
      const wdOf = d => new Date(+App.pid.slice(0, 4), +App.pid.slice(5) - 1, d).getDay();
      const seg = `<div class="tabs" role="tablist">${multi ? `<button role="tab" aria-selected="${all}" data-act="${p}-gc" data-v="all">Tất cả</button>` : ''}${combos.map(c => `<button role="tab" aria-selected="${keyOf(c) === gc}" data-act="${p}-gc" data-v="${esc(keyOf(c))}">${esc(colTitle(c))}</button>`).join('')}<button role="tab" aria-selected="${gc === 'sang'}" data-act="${p}-gc" data-v="sang">Ăn ca sáng</button></div>`;
      // Mã công khác SP của ngày (chọn ở tab Theo ngày) hiện chữ nhỏ trong ô
      const cdTag = (e, d, m) => { const c = !m && codeOf(e.id, d); return c ? `<div class="wsm cd" title="${esc((E.codesOf(App.D())[c] || {}).label || '')}">${esc(c)}</div>` : ''; };
      const cell = (e, d) => {
        if (gc === 'sang') return `<td class="ddc">${sangBox(e, d)}</td>`;
        if (all) {
          const own = ownCombo(e), w = allW(e, d);
          if (canE && own) {
            const s = (dayRecs[dateOf(d)] || []).find(x => keyOf(x) === own), m = s && s.members.find(x => x.emp === e.id);
            return `<td class="ddc"><input type="checkbox" data-act="${p}-toggle" data-id="${s ? s.id : ''}" data-combo="${esc(own)}" data-date="${dateOf(d)}" data-emp="${e.id}"${m ? ' checked' : ''} aria-label="${esc(e.name)} ngày ${d}">${m && m.w !== 1 ? `<div class="wsm">${cg(m.w)}</div>` : ''}${cdTag(e, d, m)}</td>`;
          }
          const cols = (dayRecs[dateOf(d)] || []).filter(s => s.members.some(m => m.emp === e.id)).map(s => colTitle(s)).join(', ');
          return `<td class="ddc"${cols ? ` title="${esc(cols)}"` : ''}>${w ? wFmt(w) : cdTag(e, d)}</td>`;
        }
        const s = byDate[dateOf(d)], m = s && s.members.find(x => x.emp === e.id);
        if (!m && cfg.groupCol && base.some(b => b.id === e.id) && grpMap()[e.id] !== gc.split('|')[keys.indexOf(cfg.groupCol)]) return '<td class="ddc na"></td>';
        return `<td class="ddc">${canE ? `<input type="checkbox" data-act="${p}-toggle" data-id="${s ? s.id : ''}" data-combo="${esc(gc)}" data-date="${dateOf(d)}" data-emp="${e.id}"${m ? ' checked' : ''} aria-label="${esc(e.name)} ngày ${d}">${m && m.w !== 1 ? `<div class="wsm">${cg(m.w)}</div>` : ''}${cdTag(e, d, m)}` : (m ? wFmt(m.w) : cdTag(e, d))}</td>`;
      };
      const noTot = C.noTotal && gc !== 'sang' && !all;
      const val = (e, d) => { if (gc === 'sang') return sangOf(e.id, d) ? 1 : 0; if (all) return allW(e, d); const s = byDate[dateOf(d)], m = s && s.members.find(x => x.emp === e.id); return m ? +m.w || 0 : 0; };
      const rows = withGroups(people, n + (noTot ? 1 : 2), e => { let c = '', t = 0; for (let d = 1; d <= n; d++) { c += cell(e, d); t += val(e, d); } return `<tr><td class="sc">${esc(e.name)}<div class="muted small">${esc(e.id)}${base.some(b => b.id === e.id) && !tcM.has(e.id) ? '' : ' ' + tcTag(e)}</div></td>${c}${noTot ? '' : `<td class="r b">${Z(t, cg)}</td>`}</tr>`; });
      const ro = !canE ? `<div class="banner warn">Vai trò “${esc(A.ROLES[A.ctx.role])}” chỉ được xem.</div>` : '';
      return ro + `
        <div class="toolbar">${seg}${gc === 'sang' && canSang() ? `<button class="btn sm primary" data-act="${p}-sang-all" data-d="all" data-v="1" title="Mọi ngày trong tháng: tích ăn ca sáng cho người có công ngày đó">✓ Tích cả tháng (ngày có công)</button>` : ''}<span class="grow"></span><span class="muted small">${all ? (cfg.groupCol ? 'Tất cả: mỗi người tích ở cột tổ / nhóm của mình · ' : 'Tất cả: công cả ngày cộng mọi cột (chỉ xem; chấm ở từng cột) · ') : ''}Tích ô = 1 công · số nhỏ dưới ô là công lẻ, chữ nhỏ là mã chấm công khác (sửa ở tab Theo ngày)</span><button class="btn sm" data-act="xlsx" data-kind="${kind}">↓ Xuất Excel</button></div>
        <div class="card flush"><div class="scroll tall sticky" data-sk="${p}-grid"><table class="cc grid-m"><thead><tr><th class="sc">Họ và tên</th>${Array.from({ length: n }, (_, i) => `<th class="${hol.includes(i + 1) ? 'hol' : wdOf(i + 1) === 0 ? 'sun' : ''}">${i + 1}<br><span class="muted">${WD[wdOf(i + 1)]}</span>${gc === 'sang' && canSang() ? `<br><button class="btn xs sang-day" data-act="${p}-sang-all" data-d="${i + 1}" data-v="1" title="Tích ăn ca sáng cho mọi người có công ngày ${i + 1}" aria-label="Tích ăn sáng ngày ${i + 1}">✓</button>` : ''}</th>`).join('')}${noTot ? '' : `<th class="r">${gc === 'sang' ? 'Số ngày' : 'Tổng công'}</th>`}</tr></thead>
          <tbody>${rows || `<tr><td colspan="${n + 2}"><div class="empty"><b>${esc(cfg.teamLabel)} chưa có nhân viên</b></div></td></tr>`}</tbody>
          <tfoot><tr><td class="sc">Số người</td>${Array.from({ length: n }, (_, i) => `<td class="ddc">${Z(people.filter(e => val(e, i + 1)).length, cg)}</td>`).join('')}${noTot ? '' : '<td></td>'}</tr></tfoot></table></div></div>`;
    }

    /* ---------- tổng hợp tháng ---------- */
    function monthView() {
      const n = E.daysIn(App.pid), hol = (App.period() || {}).holidays || [];
      const S = E.crewSummary(App.D(), kind, App.pid, C.region ? curKv() : undefined);
      if (cfg.simpleMonth) return totalsView(S);
      const combo = S.combos.includes(ui.combo) ? ui.combo : '';
      const list = combo ? S.list.filter(s => E.crewKey(kind, s) === combo) : S.list;
      const people = {};
      list.forEach(s => s.members.forEach(m => {
        const x = people[m.emp] = people[m.emp] || { days: {}, total: 0 };
        const d = +s.date.slice(8);
        x.days[d] = (x.days[d] || 0) + (+m.w || 0);
        x.total += +m.w || 0;
      }));
      const emps = Object.keys(S.people).map(id => App.emp(id)).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      const dayHead = Array.from({ length: n }, (_, i) => { const d = new Date(+App.pid.slice(0, 4), +App.pid.slice(5) - 1, i + 1); return `<th class="${hol.includes(i + 1) ? 'hol' : ''}">${i + 1}<br><span class="muted">${WD[d.getDay()]}</span></th>`; }).join('');
      const rows = emps.map(e => {
        const x = people[e.id] || { days: {}, total: 0 };
        const P = S.people[e.id];
        let cells = '';
        for (let d = 1; d <= n; d++) cells += `<td class="ddc">${x.days[d] ? cg(x.days[d]) : ''}</td>`;
        return `<tr><td class="sc">${esc(e.name)}<div class="muted small">${esc(e.id)}${tcMonth(e) ? ' ' + tcTag(e) : ''}</div></td>${cells}<td class="r b">${Z(x.total, cg)}</td>${S.combos.map(c => `<td class="r">${Z(P.by[c] || 0, cg)}</td>`).join('')}</tr>`;
      }).join('');
      const totals = S.combos.map(c => E.sum(Object.values(S.people), x => x.by[c] || 0));
      return monthSlCard(S) + `
        <div class="kpis">${S.combos.map((c, i) => `<div class="kpi"><div class="s">${esc(comboLabel(c))}</div><div class="v">${cg(totals[i])}</div><div class="s">${esc(C.unit)} · ${S.list.filter(s => E.crewKey(kind, s) === c).length} ngày${C.sl ? ` · SL ${F.t(S.sl[c] || 0)} t` : ''}</div></div>`).join('') || `<div class="kpi"><div class="s">Chưa chấm công trong tháng</div><div class="v">0</div></div>`}</div>
        <div class="toolbar"><label class="muted small" for="${p}-combo">Xem theo</label><select id="${p}-combo" data-act="${p}-combo">${App.opts(S.combos.map(c => [c, comboLabel(c)]), combo, 'Mọi loại mủ')}</select>
          <span class="grow"></span><span class="muted small">${emps.length} người · ô = số ${esc(C.unit)} trong ngày</span><button class="btn sm" data-act="xlsx" data-kind="${kind}">↓ Xuất Excel</button></div>
        ${App.mobile() ? `<div class="m-list">${emps.map(e => { const x = people[e.id] || { days: {}, total: 0 }, P = S.people[e.id];
          return `<div class="card"><div class="m-top"><b>${esc(e.name)}</b><b class="mono">${cg(x.total)} ${esc(C.unit)}</b></div><div class="muted small">${Object.keys(x.days).length} ngày làm · ${esc(e.id)}</div>
            <div class="toolbar small" style="margin-top:6px">${S.combos.filter(c => P.by[c]).map(c => `<span class="chip">${esc(comboLabel(c))}: ${cg(P.by[c])}</span>`).join('')}</div></div>`; }).join('') || '<div class="card empty"><b>Chưa chấm công trong tháng</b></div>'}</div>` : `<div class="card flush"><div class="scroll tall sticky" data-sk="${p}-month"><table class="cc"><thead><tr><th class="sc">Họ và tên</th>${dayHead}<th class="r">Tổng ${esc(C.unit)}${combo ? '<br><span class="muted">' + esc(comboLabel(combo)) + '</span>' : ''}</th>${S.combos.map(c => `<th class="r">${esc(comboLabel(c)).replace(' · ', '<br>')}</th>`).join('')}</tr></thead>
          <tbody>${rows || `<tr><td colspan="${n + 2 + S.combos.length}"><div class="empty"><b>Chưa chấm công trong tháng</b></div></td></tr>`}</tbody>
          ${rows ? `<tfoot><tr><td class="sc">Tổng</td>${Array.from({ length: n }, (_, i) => `<td class="ddc">${Z(E.sum(Object.values(people), x => x.days[i + 1] || 0), cg)}</td>`).join('')}<td class="r">${cg(E.sum(Object.values(people), x => x.total))}</td>${totals.map(t => `<td class="r">${cg(t)}</td>`).join('')}</tr></tfoot>` : ''}</table></div></div>`}
        <p class="muted small">${cfg.note}</p>`;
    }

    // Cột nhập sản lượng một lần cuối tháng (C.monthSl, vd lái máy phục vụ xuất hàng)
    function monthSlCard(S) {
      if (!C.monthSl) return '';
      const canE = App.can(perm);
      const cells = C.monthSl.map(c => `<div class="field"><label for="${p}-msl-${esc(c)}">${esc(comboLabel(c))} (tấn)</label>${canE
        ? `<input type="number" id="${p}-msl-${esc(c)}" min="0" step="0.001" inputmode="decimal" data-act="${p}-msl-month" data-combo="${esc(c)}" value="${S.sl[c] != null ? esc(S.sl[c]) : ''}" placeholder="0">`
        : `<b class="mono">${F.t(S.sl[c] || 0)}</b>`}</div>`).join('');
      return `<div class="card"><div class="card-h"><h3>Sản lượng nhập cuối tháng · ${esc(App.plabel())}</h3><span class="muted small">Các cột này không lấy sản lượng theo ngày; nhập tổng tháng một lần</span></div><div class="fields">${cells}</div></div>`;
    }
    App.on('change', `${p}-msl-month`, el => App.run(() => A.saveCrewMonthSl(kind, App.pid, el.dataset.combo, String(el.value).replace(',', '.')), 'Đã lưu sản lượng tháng'));
    // Tổng hợp tháng gọn: mỗi người một dòng, công từng cột (không chia theo ngày); nhiều chiều thì có hàng phân vùng, có sản lượng thì thêm dòng sản lượng
    function totalsView(S) {
      const combos = E.crewCombos(kind);
      const cLabel = c => (grouped ? E.crewLabel(kind, dims[1].k, c.split('|')[1], true) : E.crewLabel(kind, C.sum[0], c, true));
      const emps = Object.keys(S.people).map(id => App.emp(id)).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      const sumC = c => E.sum(Object.values(S.people), x => x.by[c] || 0);
      const sangN = id => (((DB.get('attendance', `${App.pid}|${id}`) || {}).sang) || []).filter(c => c === 'SP' || c === 'L').length;
      return `
        <div class="toolbar"><span class="grow muted small">${emps.length} người${C.region ? ` · khu vực ${esc((DB.get('regions', curKv()) || {}).name || '—')}` : ''} · tháng ${esc(App.plabel())}</span><button class="btn sm" data-act="xlsx" data-kind="${kind}">↓ Xuất Excel</button></div>
        <div class="card flush" style="max-width:${grouped ? 1000 : 720}px"><div class="scroll tall sticky" data-sk="${p}-tot"><table class="${grouped ? 'cc grouped tot' + zones : ''}"><thead>${groupRow(combos, (C.noTotal ? 0 : 1) + 1)}<tr><th class="sc">Họ và tên</th>${combos.map((c, i, a) => `<th class="r${gCls(c, i, a)}">${esc(cLabel(c))}</th>`).join('')}${C.noTotal ? '' : '<th class="r">Tổng công</th>'}<th class="r">Ăn ca sáng</th></tr></thead>
          <tbody>${withGroups(emps, 0, e => { const x = S.people[e.id]; return `<tr><td class="sc">${esc(e.name)}<div class="muted small">${esc(e.id)}${tcMonth(e) ? ' ' + tcTag(e) : ''}</div></td>${combos.map((c, i, a) => `<td class="r${gCls(c, i, a)}">${Z(x.by[c] || 0, cg)}</td>`).join('')}${C.noTotal ? '' : `<td class="r b">${cg(x.total)}</td>`}<td class="r">${Z(sangN(e.id), cg)}</td></tr>`; },
              (k, mem) => `<tr class="grp-h"><td class="sc">${esc(gLabel(k))} · ${mem.length} người</td>${combos.map((c, i, a) => `<td class="r${gCls(c, i, a)}">${Z(E.sum(mem, e => S.people[e.id].by[c] || 0), cg)}</td>`).join('')}${C.noTotal ? '' : `<td class="r">${cg(E.sum(mem, e => S.people[e.id].total))}</td>`}<td class="r">${Z(E.sum(mem, e => sangN(e.id)), cg)}</td></tr>`)
            || `<tr><td colspan="${combos.length + (C.noTotal ? 2 : 3)}"><div class="empty"><b>Chưa chấm công trong tháng</b></div></td></tr>`}</tbody>
          ${emps.length ? `<tfoot>${C.autoQk ? (q => `<tr><td class="sc">Quy khô (kg)<div class="muted small">tự lấy từ Giao nhận mủ</div></td>${combos.map((c, i, a) => `<td class="r${gCls(c, i, a)}">${Z(q[c] || 0, F.kg)}</td>`).join('')}${C.noTotal ? '' : '<td></td>'}<td></td></tr>`)(E.crewAutoQkMonth(App.D(), kind, App.pid)) : ''}${C.sl ? `<tr><td class="sc">Sản lượng (t)</td>${combos.map((c, i, a) => `<td class="r${gCls(c, i, a)}">${Z(S.sl[c] || 0, F.t)}</td>`).join('')}${C.noTotal ? '' : '<td></td>'}<td></td></tr>` : ''}<tr><td class="sc">Tổng công</td>${combos.map((c, i, a) => `<td class="r${gCls(c, i, a)}">${cg(sumC(c))}</td>`).join('')}${C.noTotal ? '' : `<td class="r">${cg(E.sum(Object.values(S.people), x => x.total))}</td>`}<td class="r">${cg(E.sum(emps, e => sangN(e.id)))}</td></tr></tfoot>` : ''}</table></div></div>
        <p class="muted small">${cfg.note}</p>`;
    }

    /* ---------- form một cột ---------- */
    function formBody(s) {
      const canE = App.can(perm);
      const dis = canE ? '' : ' disabled';
      const seg = d => `<div class="tabs" role="radiogroup">${E.crewOpts(kind, d.k, s).map(o => `<button type="button" role="radio" aria-selected="${o[0] === s[d.k]}" data-act="${p}-seg" data-name="${d.k}" data-val="${esc(o[0])}"${dis}>${esc(o[1])}</button>`).join('')}</div>`;
      const mem = new Map(s.members.map(m => [m.emp, m]));
      const base = team().filter(e => colOk(s, e));
      const people = base.concat(s.members.filter(m => !base.some(e => e.id === m.emp) && (inScope({ id: m.emp }) || m.tc)).map(m => App.emp(m.emp)));
      // Thêm người tổ / nhóm khác tăng cường trong ngày
      const others = DB.all('employees').filter(e => e.status === 'dang_lam' && !people.some(x => x.id === e.id));
      return `<form id="${p}-form">
        <div class="fields">
          ${C.region ? `<div class="field"><span class="lbl">Khu vực</span><b style="padding:8px 0">${esc((DB.get('regions', s.region) || {}).name || '—')}</b></div>` : ''}
          <div class="field"><label for="${p}-date">Ngày làm việc *</label><input type="date" id="${p}-date" value="${esc(s.date)}" min="${App.pid}-01" max="${App.pid}-${E.daysIn(App.pid)}"${dis}></div>
          ${C.sl ? `<div class="field"><label for="${p}-sl">Sản lượng trong ngày (tấn)</label><input type="number" min="0" step="0.001" inputmode="decimal" id="${p}-sl" value="${esc(s.sl == null ? '' : s.sl)}" placeholder="0"${dis}></div>` : ''}
          ${dims.filter(d => d.opts.length > 1).map(d => `<div class="field wide"><span class="lbl">${esc(d.label)} *</span>${seg(d)}</div>`).join('')}
        </div>
        <div class="zone" style="margin-top:12px"><div class="zone-h">Nhân sự · <span id="${p}-cnt">${s.members.length}</span> người
          ${canE ? `<span class="grow"></span><button type="button" class="btn sm" data-act="${p}-all" data-v="1">Chọn tất cả</button><button type="button" class="btn sm" data-act="${p}-all" data-v="0">Bỏ chọn</button>` : ''}</div>
          <div class="dd-people">${people.map(e => { const m = mem.get(e.id); return `<div class="dd-person${m ? ' on' : ''}"><label><input type="checkbox" data-crew-emp="${e.id}"${m ? ' checked' : ''}${dis}><span>${esc(e.name)}<div class="muted small">${esc(e.id)}${e.title === 'Tổ trưởng' ? ' · tổ trưởng' : ''}${base.some(b => b.id === e.id) ? '' : ' ' + tcTag(e)}</div></span></label>
            <input type="number" min="0" max="3" step="0.1" data-crew-w="${e.id}" value="${m ? m.w : 1}" title="Công (1 = đủ công, 0,5 = nửa công)" aria-label="Công của ${esc(e.name)}"${dis}></div>`; }).join('') || `<span class="muted small">${esc(cfg.teamLabel)} chưa có nhân viên.</span>`}</div>
          ${canE && others.length ? `<div class="toolbar"><select id="${p}-other" aria-label="Thêm người khác">${App.opts(others.sort((a, b) => a.name.localeCompare(b.name, 'vi')).map(e => [e.id, `${e.name} · ${e.id}${homeOf(e) ? ' · ' + homeOf(e) : ''}`]), '', 'Tăng cường: thêm người tổ khác…')}</select><button type="button" class="btn sm" data-act="${p}-add">Thêm</button></div>` : ''}
        </div>
        <div class="field" style="margin-top:10px"><label for="${p}-note">Ghi chú</label><input type="text" id="${p}-note" value="${esc(s.note || '')}"${dis}></div>
      </form>`;
    }
    function readForm(ov, s) {
      const f = ov.querySelector(`#${p}-form`);
      s.date = f.querySelector(`#${p}-date`).value; s.note = f.querySelector(`#${p}-note`).value;
      if (C.sl) s.sl = f.querySelector(`#${p}-sl`).value;
      keys.forEach(k => { const b = f.querySelector(`[data-name="${k}"][aria-selected=true]`); if (b) s[k] = b.dataset.val; });
      // Giữ cờ tăng cường (và nhóm tổ trưởng đã thêm) của người đã có trong cột
      const was = new Map((s.members || []).map(m => [m.emp, m]));
      s.members = [...f.querySelectorAll('[data-crew-emp]')].filter(c => c.checked).map(c => { const id = c.dataset.crewEmp, o = was.get(id);
        return Object.assign(mem(id, s, f.querySelector(`[data-crew-w="${id}"]`).value), o && o.tc ? { tc: true } : {}, o && o.g ? { g: o.g } : {}); });
      return s;
    }
    async function openForm(s) {
      const st = JSON.parse(JSON.stringify(s));
      const canE = App.can(perm);
      await App.modal({
        title: `${colTitle(s)} · ${F.date(s.date)}`, size: 'wide', body: formBody(st),
        actions: !canE ? [{ label: 'Đóng', value: null }] : (s.id ? [{ label: 'Xóa ' + cfg.colNoun, value: 'del', kind: 'danger' }] : []).concat([{ label: 'Hủy', value: null }, { label: 'Lưu', value: 'save', kind: 'primary' }]),
        onOpen: ov => { ov._crew = st; },
        onAction: async (v, ov) => {
          if (v === 'save') { readForm(ov, st); const r = await App.run(() => A.saveCrew(kind, st), 'Đã lưu chấm công'); if (!r) return false; ui.day = +st.date.slice(8); }
          if (v === 'del') { if (!(await App.confirm(`Xóa ${esc(cfg.colNoun)} này cùng danh sách người làm?`, { danger: true, okLabel: 'Xóa' }))) return false; if (!(await App.run(() => A.deleteCrew(kind, s.id), 'Đã xóa'))) return false; }
        },
      });
    }
    const countSel = f => { f.querySelector(`#${p}-cnt`).textContent = f.querySelectorAll('[data-crew-emp]:checked').length; f.querySelectorAll('.dd-person').forEach(x => x.classList.toggle('on', x.querySelector('[data-crew-emp]').checked)); };
    App.on('click', `${p}-seg`, el => {
      el.parentElement.querySelectorAll(`[data-act="${p}-seg"]`).forEach(b => b.setAttribute('aria-selected', b === el));
      // Đổi một chiều có chiều khác phụ thuộc (vd dây chuyền → loại mủ): vẽ lại lựa chọn
      if (dims.some(d => d.dep === el.dataset.name) || el.dataset.name === cfg.groupCol) {
        const ov = el.closest('.overlay'), st = readForm(ov, ov._crew);
        dims.filter(d => d.dep).forEach(d => { const o = E.crewOpts(kind, d.k, st); if (!o.some(x => x[0] === st[d.k])) st[d.k] = (o[0] || [])[0]; });
        ov.querySelector('.modal-b').innerHTML = formBody(st);
      }
    });
    App.on('click', `${p}-all`, el => { const f = el.closest('form'); f.querySelectorAll('[data-crew-emp]').forEach(c => { c.checked = el.dataset.v === '1'; }); countSel(f); });
    document.addEventListener('change', e => { if (e.target.matches && e.target.matches(`#${p}-form [data-crew-emp]`)) countSel(e.target.closest('form')); });
    App.on('click', `${p}-add`, el => {
      const ov = el.closest('.overlay'), id = ov.querySelector(`#${p}-other`).value;
      if (!id) return;
      const st = readForm(ov, ov._crew);
      st.members.push(mem(id, st));
      ov.querySelector('.modal-b').innerHTML = formBody(st);
    });
    App.on('click', `${p}-new`, () => {
      const date = dateOf(ui.day);
      const used = colsOf(date);
      // Cột chưa dùng đầu tiên trong ngày
      let combos = [{}];
      dims.forEach(d => { combos = combos.flatMap(c => E.crewOpts(kind, d.k, c).map(o => Object.assign({}, c, { [d.k]: o[0] }))); });
      const pick = combos.find(c => !used.some(s => keys.every(k => s[k] === c[k]))) || combos[0];
      // Người làm mặc định: lần chấm gần nhất trước đó của cùng loại mủ, nếu chưa có thì cả danh sách
      const last = recs().filter(s => s.date < date && E.crewKey(kind, s) === E.crewKey(kind, pick)).sort((a, b) => b.date.localeCompare(a.date))[0];
      openForm(withKv({ date, note: '', members: last ? last.members.filter(m => !m.tc).map(m => ({ emp: m.emp, w: m.w })) : team().filter(e => colOk(pick, e)).map(e => ({ emp: e.id, w: 1 })) }, pick));
    });
    App.on('click', `${p}-edit`, el => openForm(DB.get(C.store, el.dataset.id)));
    App.on('change', `${p}-toggle`, async el => {
      if (!el.dataset.id) {
        // Cột dựng sẵn: tick người đầu tiên thì tạo bản ghi
        const v = el.dataset.combo.split('|');
        const input = withKv({ date: el.dataset.date || dateOf(ui.day), members: [] });
        keys.forEach((k, i) => { input[k] = v[i]; });
        input.members = [mem(el.dataset.emp, input)];
        if (!el.checked) return;
        const r = await App.run(() => A.saveCrew(kind, input));
        if (!r) { el.checked = false; return; }
        // Cột vừa lưu: giữ nguyên cột đang xem trên điện thoại
        ui.col = Math.max(0, allCombos().findIndex(c => keyOf(c) === keyOf(r))); App.render();
        return;
      }
      const s = DB.get(C.store, el.dataset.id);
      const members = el.checked ? s.members.concat([mem(el.dataset.emp, s)]) : s.members.filter(m => m.emp !== el.dataset.emp);
      if (!members.length && C.sl && +s.sl > 0) { App.run(() => A.saveCrew(kind, Object.assign({}, s, { members }))); return; }
      if (!members.length) {
        if (await App.confirm(`Bỏ người cuối cùng sẽ xóa ${esc(cfg.colNoun)} này. Xóa?`, { danger: true, okLabel: 'Xóa' })) App.run(() => A.deleteCrew(kind, s.id), 'Đã xóa');
        else el.checked = true;
        return;
      }
      App.run(() => A.saveCrew(kind, Object.assign({}, s, { members })));
    });
    // + Tăng cường: chọn cột, tìm người tổ / nhóm khác, nhập công — thêm vào cột của ngày đang xem
    function tcBody(st) {
      const date = dateOf(ui.day), q = (st.q || '').trim().toLowerCase();
      const col = Object.fromEntries(keys.map((k, i) => [k, st.combo.split('|')[i]]));
      const rec = colsOf(date).find(x => keyOf(x) === st.combo), inIt = new Set(rec ? rec.members.map(m => m.emp) : []);
      const cand = DB.all('employees').filter(e => e.status === 'dang_lam' && !inIt.has(e.id) && isTc(e.id, col)
        && (!q || e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q) || homeOf(e).toLowerCase().includes(q)))
        .sort((a, b) => homeOf(a).localeCompare(homeOf(b), 'vi') || a.name.localeCompare(b.name, 'vi'));
      return `<div class="fields">
          ${allCombos().length > 1 ? `<div class="field wide"><label for="${p}-tc-col">Vào cột</label><select id="${p}-tc-col" data-act="${p}-tc-col">${App.opts(allCombos().map(c => [keyOf(c), colTitle(c)]), st.combo)}</select></div>` : ''}
          <div class="field wide"><label for="${p}-tc-q">Tìm người (tên, mã, tổ)</label><input type="search" id="${p}-tc-q" data-act="${p}-tc-q" value="${esc(st.q || '')}" placeholder="vd Nguyễn, NV012, Chà thùng" autocomplete="off"></div></div>
        <div class="dd-people" style="margin-top:10px;max-height:46vh;overflow:auto">${cand.slice(0, 120).map(e => { const d = dayCongAll(date, e.id), sel = st.sel[e.id];
          return `<div class="dd-person${sel ? ' on' : ''}"><label><input type="checkbox" data-act="${p}-tc-pick" data-emp="${e.id}"${sel ? ' checked' : ''}><span>${esc(e.name)}<div class="muted small">${esc(e.id)}${homeOf(e) ? ' · ' + esc(homeOf(e)) : ''}${d.w ? ` · <span class="warnc" title="${esc(d.by.join('; '))}">đã có ${cg(d.w)} công hôm nay</span>` : ''}</div></span></label>
            <input type="number" min="0" max="3" step="0.1" data-act="${p}-tc-w" data-emp="${e.id}" value="${sel ? sel.w : d.w >= 1 ? 0.5 : Math.round((1 - d.w) * 10) / 10}" title="Công tăng cường (1 = đủ công, 0,5 = nửa công)" aria-label="Công của ${esc(e.name)}"></div>`; }).join('')
          || '<span class="muted small">Không có người phù hợp.</span>'}${cand.length > 120 ? `<div class="muted small">… còn ${cand.length - 120} người, gõ tìm để thu hẹp</div>` : ''}</div>
        <p class="muted small" style="margin-top:8px">Người tăng cường được chấm ở ${esc(cfg.title)} ngày ${F.date(date)}, công cộng vào Chấm công của chính người đó. Nếu người đó đã có công ở tổ khác cùng ngày, nhập phần công làm thêm ở đây (vd 0,5).</p>`;
    }
    App.on('click', `${p}-tc`, async () => {
      const list = allCombos(), st = { combo: keyOf(list[Math.min(ui.col || 0, list.length - 1)] || {}), q: '', sel: {} };
      await App.modal({
        title: `Tăng cường · ${cfg.title} · ${F.date(dateOf(ui.day))}`, size: 'wide', body: tcBody(st),
        actions: [{ label: 'Hủy', value: null }, { label: 'Thêm vào cột', value: 'save', kind: 'primary' }],
        onOpen: ov => { ov._tc = st; },
        onAction: async v => {
          if (v !== 'save') return;
          const add = Object.entries(st.sel);
          if (!add.length) { App.toast('Chọn ít nhất một người', 'warn'); return false; }
          const date = dateOf(ui.day), rec = colsOf(date).find(x => keyOf(x) === st.combo);
          const input = rec ? Object.assign({}, rec) : withKv(Object.assign({ date }, ...keys.map((k, i) => ({ [k]: st.combo.split('|')[i] }))));
          input.members = (rec ? rec.members : []).concat(add.map(([emp, x]) => ({ emp, w: String(x.w).replace(',', '.'), tc: true })));
          const r = await App.run(() => A.saveCrew(kind, input), `Đã thêm ${add.length} người tăng cường`);
          if (!r) return false;
        },
      });
    });
    const tcRedraw = el => { const ov = el.closest('.overlay'), st = ov._tc, pos = el.selectionStart; ov.querySelector('.modal-b').innerHTML = tcBody(st);
      const q = ov.querySelector(`#${p}-tc-q`); if (el.id === `${p}-tc-q` && q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) { /* bỏ qua */ } } };
    App.on('input', `${p}-tc-q`, el => { el.closest('.overlay')._tc.q = el.value; tcRedraw(el); });
    App.on('change', `${p}-tc-col`, el => { const st = el.closest('.overlay')._tc; st.combo = el.value; st.sel = {}; tcRedraw(el); });
    App.on('change', `${p}-tc-pick`, el => { const st = el.closest('.overlay')._tc, w = el.closest('.dd-person').querySelector(`[data-act="${p}-tc-w"]`).value;
      if (el.checked) st.sel[el.dataset.emp] = { w }; else delete st.sel[el.dataset.emp]; el.closest('.dd-person').classList.toggle('on', el.checked); });
    App.on('change', `${p}-tc-w`, el => { const st = el.closest('.overlay')._tc; if (st.sel[el.dataset.emp]) st.sel[el.dataset.emp].w = el.value; });
    App.on('click', `${p}-copy`, el => App.run(() => A.copyCrewDay(kind, el.dataset.from, dateOf(ui.day), C.region ? curKv() : undefined), 'Đã sao chép'));
    App.on('click', `${p}-day`, el => { const d = +el.dataset.d; if (d < 1 || d > E.daysIn(App.pid)) return; ui.day = d; App.render(); });
    App.on('click', `${p}-col`, el => { ui.col = +el.dataset.i; App.render(); });
    // Chọn / bỏ cả danh sách cho cột đang xem (điện thoại)
    App.on('click', `${p}-bulk`, async el => {
      const s = el.dataset.id ? DB.get(C.store, el.dataset.id) : null;
      if (el.dataset.v === '0') {
        if (s && await App.confirm(lg() ? `Bỏ chấm công ${esc(allLbl())} ở ${esc(cfg.colNoun)} ${esc(E.crewName(kind, s))} của ngày này?` : `Bỏ chọn tất cả sẽ xóa ${esc(cfg.colNoun)} ${esc(E.crewName(kind, s))} của ngày này. Tiếp tục?`, { danger: true, okLabel: lg() ? 'Bỏ chấm' : 'Xóa' })) App.run(() => A.deleteCrew(kind, s.id), lg() ? 'Đã bỏ chấm ' + allLbl().replace(/^cả /, '') : 'Đã xóa');
        return;
      }
      const date = dateOf(ui.day);
      const inDay = new Set(colsOf(date).flatMap(x => x.members.map(m => m.emp)));
      const colOf = s || Object.fromEntries(keys.map((k, i) => [k, el.dataset.combo.split('|')[i]]));
      const all = team().concat(DB.all('employees').filter(e => inDay.has(e.id) && !team().some(b => b.id === e.id) && inScope(e))).filter(e => colOk(colOf, e));
      const old = s ? s.members : [];
      const members = old.concat(all.filter(e => !old.some(m => m.emp === e.id)).map(e => mem(e.id, colOf)));
      const input = s ? Object.assign({}, s, { members }) : withKv(Object.assign({ date, members }, ...keys.map((k, i) => ({ [k]: el.dataset.combo.split('|')[i] }))));
      const r = await App.run(() => A.saveCrew(kind, input), `Đã chọn ${members.length} người`);
      if (r && !s) { ui.col = Math.max(0, allCombos().findIndex(c => keyOf(c) === keyOf(r))); App.render(); }
    });
    // Công lẻ sửa ngay trong ô
    App.on('change', `${p}-w`, el => {
      const s = DB.get(C.store, el.dataset.id);
      if (!s) return;
      const w = String(el.value).replace(',', '.');
      if (w === '' || +w === 0) { App.render(); return; }
      App.run(() => A.saveCrew(kind, Object.assign({}, s, { members: s.members.map(m => (m.emp === el.dataset.emp ? Object.assign({}, m, { w }) : m)) })));
    });
    // Sản lượng ngày: cột đã có bản ghi thì sửa; chưa có thì tạo bản ghi chỉ có sản lượng (chấm công sau)
    App.on('change', `${p}-sl`, el => {
      const sl = String(el.value).replace(',', '.'), s = el.dataset.id ? DB.get(C.store, el.dataset.id) : null;
      if (s) return App.run(() => A.saveCrew(kind, Object.assign({}, s, { sl })));
      if (!(+sl > 0)) return;
      const v = el.dataset.combo.split('|'), input = withKv({ date: el.dataset.date, sl, members: [] });
      keys.forEach((k, i) => { input[k] = v[i]; });
      App.run(() => A.saveCrew(kind, input), 'Đã lưu sản lượng');
    });
    // Kết chuyển của cột (Cán ủ): nhập riêng, cột chưa có sản lượng thường cũng nhập được
    App.on('change', `${p}-kc`, el => {
      const kc = String(el.value).replace(',', '.'), s = el.dataset.id ? DB.get(C.store, el.dataset.id) : null;
      if (s) return App.run(() => A.saveCrew(kind, Object.assign({}, s, { kc })), 'Đã lưu kết chuyển');
      if (!(+kc > 0)) return;
      const v = el.dataset.combo.split('|'), input = withKv({ date: el.dataset.date, sl: 0, kc, members: [] });
      keys.forEach((k, i) => { input[k] = v[i]; });
      App.run(() => A.saveCrew(kind, input), 'Đã lưu kết chuyển');
    });
    App.on('click', `${p}-gc`, el => { ui.gc = el.dataset.v; App.render(); });
    App.on('change', `${p}-combo`, el => { ui.combo = el.value; App.render(); });
    App.on('change', `${p}-kv`, el => { ui.region = el.value; ui.col = 0; App.render(); });
    App.on('click', `${p}-sang-all`, async el => {
      const on = el.dataset.v === '1', days = el.dataset.d === 'all' ? Array.from({ length: E.daysIn(App.pid) }, (_, i) => i + 1) : [+el.dataset.d];
      // Tích: người có công ngày đó; bỏ: mọi người đang tích trong danh sách của phân hệ
      const cells = days.flatMap(d => (on ? [...workedOn(d)] : team().map(e => e.id).concat([...workedOn(d)]).filter(id => sangOf(id, d))).filter(id => on ? !sangOf(id, d) : true).map(emp => ({ emp, day: d })));
      if (!cells.length) { App.toast(on ? 'Không có ai cần tích thêm (chưa có công hoặc đã tích hết)' : 'Không có ai đang tích'); return; }
      if (!on && !(await App.confirm(`Bỏ tích ăn ca sáng của ${new Set(cells.map(c => c.emp)).size} người ngày ${days[0]}?`, { okLabel: 'Bỏ tích' }))) return;
      App.run(() => A.setSangMany(App.pid, cells, on), `${on ? 'Đã tích' : 'Đã bỏ'} ăn ca sáng: ${cells.length} ô`);
    });
    App.on('change', `${p}-code`, el => App.run(() => A.setCrewCode(App.pid, kind, el.dataset.emp, +el.dataset.d, el.value), el.value ? `Đã chấm ${el.value}` : 'Đã bỏ mã công'));
    App.on('change', `${p}-sang`, el => App.run(() => A.setAttendance(App.pid, el.dataset.emp, +el.dataset.d, el.checked ? 'SP' : '', 'sang')));
    const kvPicker = () => (C.region && DB.all('regions').filter(r => r.status === 'dang_dung' || r.id === curKv()).length > 1 ? `<label class="muted small" for="${p}-kv">Khu vực</label><select id="${p}-kv" data-act="${p}-kv">${App.opts(DB.all('regions').filter(r => r.status === 'dang_dung' || r.id === curKv()).map(r => [r.id, r.name]), curKv())}</select>` : '');

    /* ---------- nhóm người của tháng: đổi nhóm từng người, áp dụng từ tháng này ---------- */
    function groupView() {
      const canE = App.can(perm) && !lg(), g = grpMap(), opts = E.groupOptions(App.D());
      const own = DB.get('crew_groups', `${kind}|${App.pid}`);
      const members = DB.all('employees').filter(e => g[e.id]);
      const others = DB.all('employees').filter(e => !g[e.id] && e.status === 'dang_lam' && e.dept !== 'LX').sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      const counts = opts.map(o => `${esc(o)}: <b>${members.filter(e => g[e.id] === o).length}</b>`).join(' · ');
      const card = o => { const list = members.filter(e => g[e.id] === o).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
        return `<div class="card flush"><div class="card-h"><h3>Nhóm ${esc(o)} · ${list.length} người</h3></div><div class="scroll"><table><tbody>
          ${list.map(e => `<tr><td class="sc">${esc(e.name)}<div class="muted small">${esc(e.id)}${e.status !== 'dang_lam' ? ' · nghỉ việc' : ''}</div></td><td class="r nw">${canE ? `<select data-act="${p}-grp" data-emp="${e.id}" aria-label="Chuyển nhóm ${esc(e.name)}">${App.opts(opts.map(x => [x, x]), o)}</select> <button class="btn ghost sm" data-act="${p}-grp-out" data-emp="${e.id}" title="Bỏ khỏi nhóm" aria-label="Bỏ ${esc(e.name)} khỏi nhóm">✕</button>` : ''}</td></tr>`).join('') || '<tr><td class="muted small">Chưa có người</td></tr>'}
          </tbody></table></div>
          ${canE ? `<div class="toolbar" style="padding:8px 12px"><select data-act="${p}-grp-pick" data-g="${esc(o)}" aria-label="Thêm người vào nhóm ${esc(o)}">${App.opts(others.map(e => [e.id, `${e.name} · ${e.id}${e.team ? ' · ' + e.team : ''}`]), '', '＋ Thêm người vào nhóm ' + o + '…')}</select></div>` : ''}</div>`; };
      return `<div class="toolbar"><span class="grow muted small">Chọn người vào nhóm đầu tháng ${esc(App.plabel())} · ${counts} · tổng <b>${members.length}</b> người. ${own ? 'Tháng này đã chọn nhóm riêng.' : 'Đang dùng nhóm của tháng trước (hoặc tổ trong danh mục).'} Chỉ người trong nhóm mới có trong danh sách chấm công Chế biến; đổi ở tháng này áp dụng cho các tháng sau, không đổi tháng trước.</span>
          ${canE ? `<label class="btn sm">↑ Nhập từ Excel<input type="file" accept=".xlsx,.xls,.csv" data-act="${p}-grp-file" hidden></label>` : ''}</div>
        ${canE ? '<p class="muted small" style="margin:-4px 0 8px">File Excel 2 cột <b>HỌ VÀ TÊN</b> và <b>NHÓM</b> (như Book1.xlsx) — thay toàn bộ nhóm của tháng.</p>' : ''}
        <div class="grp-cards">${opts.map(card).join('')}</div>`;
    }
    App.on('change', `${p}-grp`, el => App.run(() => A.saveCrewGroups(kind, App.pid, { [el.dataset.emp]: el.value }), 'Đã chuyển nhóm'));
    App.on('click', `${p}-grp-out`, el => App.run(() => A.saveCrewGroups(kind, App.pid, { [el.dataset.emp]: '' }), 'Đã bỏ khỏi nhóm'));
    App.on('change', `${p}-grp-pick`, el => { if (el.value) App.run(() => A.saveCrewGroups(kind, App.pid, { [el.value]: el.dataset.g }), `Đã thêm vào nhóm ${el.dataset.g}`); });
    // Nhập danh sách nhóm đầu tháng từ Excel: tìm dòng tiêu đề có "HỌ VÀ TÊN" và "NHÓM", khớp tên với danh mục nhân viên
    App.on('change', `${p}-grp-file`, async el => {
      const f = el.files[0]; el.value = '';
      if (!f) return;
      try {
        const XL = window.XLSX, wb = XL.read(await f.arrayBuffer(), { type: 'array' });
        const rows = XL.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
        const norm = x => String(x || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
        const hi = rows.findIndex(r => r.some(c => norm(c) === 'họ và tên') && r.some(c => norm(c) === 'nhóm'));
        if (hi < 0) return App.toast('Không thấy dòng tiêu đề có cột "HỌ VÀ TÊN" và "NHÓM"', 'bad');
        const cn = rows[hi].findIndex(c => norm(c) === 'họ và tên'), cg = rows[hi].findIndex(c => norm(c) === 'nhóm');
        const byName = {}; DB.all('employees').forEach(e => { (byName[norm(e.name)] = byName[norm(e.name)] || []).push(e); });
        const opts = E.groupOptions(App.D()), map = {}, miss = [], badG = [];
        rows.slice(hi + 1).forEach(r => {
          const name = String(r[cn] || '').trim(), grp = String(r[cg] || '').trim().toUpperCase();
          if (!name) return;
          const es = (byName[norm(name)] || []).filter(e => e.status === 'dang_lam').concat(byName[norm(name)] || []);
          if (!es.length) { miss.push(name); return; }
          if (!opts.includes(grp)) { badG.push(`${name} (${grp || 'trống'})`); return; }
          map[es[0].id] = grp;
        });
        const n = Object.keys(map).length;
        const warn = (miss.length ? `<p class="warnc">Không có trong danh mục nhân viên (${miss.length}): ${miss.map(esc).join(', ')}. Thêm ở Danh mục › Nhân viên rồi nhập lại.</p>` : '') + (badG.length ? `<p class="warnc">Nhóm không có trong danh mục tổ: ${badG.map(esc).join(', ')}</p>` : '');
        if (!n) return App.toast('File không có người nào khớp danh mục', 'bad');
        if (!(await App.confirm(`Thay toàn bộ nhóm tháng ${esc(App.plabel())} bằng ${n} người trong file (${opts.map(o => `${o}: ${Object.values(map).filter(x => x === o).length}`).join(', ')})?${warn}`, { okLabel: 'Thay nhóm tháng' }))) return;
        App.run(() => A.saveCrewGroups(kind, App.pid, map, { replace: true }), `Đã nhập nhóm tháng: ${n} người`);
      } catch (err) { App.toast('Không đọc được file: ' + err.message, 'bad'); }
    });

    /* ---------- sản lượng theo ngày: mỗi ngày một dòng, ô sản lượng từng cột ---------- */
    function slView() {
      const n = E.daysIn(App.pid), hol = (App.period() || {}).holidays || [], canE = App.can(perm);
      const combos = allCombos(), recsM = recs().filter(s => s.period === App.pid);
      const rec = (d, c) => recsM.find(s => s.date === dateOf(d) && keyOf(s) === keyOf(c));
      const head = combos.map(c => `<th class="r">${combos.length === 1 ? 'Sản lượng' : esc(colTitle(c))} (tấn)</th>`).join('');
      const rows = Array.from({ length: n }, (_, i) => i + 1).map(d => {
        const wd = WD[new Date(+App.pid.slice(0, 4), +App.pid.slice(5) - 1, d).getDay()];
        const cells = combos.map(c => { const s = rec(d, c); return `<td class="r">${canE ? `<input type="number" class="sl-in" min="0" step="0.001" inputmode="decimal" data-act="${p}-sl" data-id="${s ? s.id : ''}" data-combo="${esc(keyOf(c))}" data-date="${dateOf(d)}" value="${s && s.sl ? esc(s.sl) : ''}" placeholder="0" aria-label="Sản lượng ngày ${d} ${esc(colTitle(c))}">` : Z(s ? +s.sl || 0 : 0, F.t)}</td>`; }).join('');
        const people = new Set(recsM.filter(s => s.date === dateOf(d)).flatMap(s => s.members.map(m => m.emp))).size;
        return `<tr><td class="sc${hol.includes(d) ? ' hol' : ''}">${String(d).padStart(2, '0')}/${App.pid.slice(5)} <span class="muted small">${wd}</span></td>${cells}<td class="r">${people || '<span class="zero">—</span>'}</td></tr>`;
      }).join('');
      const totals = combos.map(c => E.sum(recsM.filter(s => keyOf(s) === keyOf(c)), s => +s.sl || 0));
      return `<div class="toolbar"><span class="grow muted small">Nhập sản lượng (tấn) từng ngày; chấm công ở tab Theo ngày hoặc Bảng tháng.</span><button class="btn sm" data-act="xlsx" data-kind="${kind}">↓ Xuất Excel</button></div>
        <div class="card flush" style="max-width:${combos.length > 2 ? 900 : 560}px"><div class="scroll tall sticky" data-sk="${p}-sl"><table><thead><tr><th class="sc">Ngày</th>${head}<th class="r">Số người có công</th></tr></thead>
          <tbody>${rows}</tbody><tfoot><tr><td class="sc">Tổng tháng</td>${totals.map(t => `<td class="r">${F.t(t)}</td>`).join('')}<td></td></tr></tfoot></table></div></div>`;
    }

    // Ghi chú định mức / hệ số / đơn giá: lấy từ Danh mục › Định mức & đơn giá (khai báo một chỗ)
    // cfg.rates: phân hệ chấm chung nhiều tổ, mỗi tổ định mức riêng (Thành Công) → mỗi tổ một dòng
    function rateNote() {
      const mods = cfg.rates || [cfg.key];
      const num = r => (r.type === 'dg' ? F.n(r.value) + ' đ' : E.fmtNum(r.value, (String(r.value).split('.')[1] || '').length));
      const line = mod => {
        const rows = E.rateList(App.D(), mod, App.pid).filter(r => r.value != null), def = E.RATE_DEFAULTS[mod];
        if (!rows.length) return '';
        const part = t => { const rs = rows.filter(r => r.type === t); if (!rs.length) return ''; const one = rs.length === 1 && /^(Định mức|Đơn giá)/.test(rs[0].label);
          return `<b>${E.RATE_TYPES[t]}${t === 'dm' && def.note && mods.length === 1 ? '</b> (' + esc(def.note) + ')<b>' : ''}:</b> ${rs.map(r => (one ? '' : esc(r.label.replace(/ \(đ\)$/, '')) + ' = ') + num(r)).join(' · ')}`; };
        return (mods.length > 1 ? `<b>${esc(def.title)}</b> — ` : '') + ['dm', 'hs', 'dg'].map(part).filter(Boolean).join(' &nbsp;·&nbsp; ');
      };
      const lines = mods.map(line).filter(Boolean);
      if (!lines.length) return '';
      const n0 = mods.length > 1 && E.RATE_DEFAULTS[mods[0]].note;
      return `<div class="note small">${n0 ? `<span class="muted">Định mức ${esc(n0)}</span><br>` : ''}${lines.join('<br>')}${A.can('catalog.edit') ? ' <button class="lnk small" data-act="go-rates">Sửa</button>' : ''}</div>`;
    }
    App.register({
      key: cfg.key, title: cfg.title, short: cfg.short, roles: cfg.roles.concat(A.leaderRoles(kind)),
      render() {
        const tabs = [['day', 'Theo ngày']].concat(cfg.slTab ? [['sl', 'Sản lượng ngày']] : [], [['grid', 'Bảng tháng'], ['month', 'Tổng hợp tháng']], cfg.memberGroups && !cfg.groupKind ? [['grp', 'Nhóm tháng']] : []);
        return App.head(cfg.headTitle, cfg.desc, kvPicker() + App.tabs(cfg.key + '.tab', tabs, ui.tab))
          + rateNote() + App.moduleIssueBar(cfg.key) + (App.period() ? (ui.tab === 'month' ? monthView() : ui.tab === 'grid' ? gridView() : ui.tab === 'sl' && cfg.slTab ? slView() : ui.tab === 'grp' && cfg.memberGroups && !cfg.groupKind ? groupView() : dayView()) : '');
      },
    });
  };
})();

/* Xuất Excel dữ liệu đầu vào của một tháng bằng SheetJS (js/vendor/xlsx.full.min.js; ghi file kèm kiểu ô bằng js/vendor/xlsx-style.min.js). Dùng được cả trên trình duyệt và Node (để test). */
(function (root) {
  'use strict';
  const E = root.Engine;
  const X = () => root.XLSX || (typeof require !== 'undefined' ? require('./vendor/xlsx.full.min.js') : null);
  const idx = (D, store, f) => Object.fromEntries((D[store] || []).map(x => [x.id, f(x)]));

  function tripsAoa(D, pid) {
    const emp = idx(D, 'employees', e => e.name), team = idx(D, 'areas', a => a.name), kv = idx(D, 'regions', r => r.name);
    const K = E.KG_KEYS, L = E.KG_LABEL;
    const aoa = [['Mã phiếu', 'Ngày', 'Giờ về', 'Lái xe', 'Số xe', 'KV', 'Đội'].concat(K.map(k => `Phiếu · ${L[k]} (kg)`), ['Phiếu · Tổng (kg)'],
      K.map(k => `NM · ${L[k]} (kg)`), ['NM · Tổng (kg)', 'Chênh (kg)', 'Trạng thái', 'Ghi chú lái xe', 'Ghi chú nhà máy', 'Người xác nhận'])];
    (D.latex_trips || []).filter(t => t.period === pid && !E.isThuMua(t)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).forEach(t => {
      const c = t.confirm;
      aoa.push([t.id, t.date, t.time, emp[t.driver] || t.driver, t.plate, E.tripRegions(t).map(r => kv[r] || r).join(', '), E.tripTeams(t).map(x => team[x.area] || x.area).join(', ')].concat(K.map(k => +t.p[k] || 0), [E.tripTotal(t.p)],
        K.map(k => (c ? +c[k] || 0 : '')), [c ? E.tripTotal(c) : '', c ? E.tripTotal(c) - E.tripTotal(t.p) : '', E.TRIP_STATUS[t.status], t.note || '', c ? c.note || '' : '', c ? c.by : '']));
    });
    return aoa;
  }
  // Phiếu theo từng KV: một dòng mỗi KV của phiếu (kg tại đội, DRC lái xe nhập, kg nhà máy nhận chia theo tỉ lệ)
  function tripTeamsAoa(D, pid) {
    const emp = idx(D, 'employees', e => e.name), team = idx(D, 'areas', a => a.name), kv = idx(D, 'regions', r => r.name);
    const K = E.KG_KEYS, r3 = x => Math.round(x * 1000) / 1000;
    const aoa = [['Mã phiếu', 'Ngày', 'Lái xe', 'Đội', 'KV'].concat(K.map(k => E.KG_LABEL[k] + ' · tại đội (kg)'), ['Cộng tại đội (kg)'], K.map(k => E.KG_LABEL[k] + ' · DRC lái xe (%)'), K.map(k => E.KG_LABEL[k] + ' · NM nhận (kg)'), ['Trạng thái phiếu'])];
    (D.latex_trips || []).filter(t => t.period === pid && !E.isThuMua(t)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).forEach(t =>
      E.tripLines(t).forEach(l => aoa.push([t.id, t.date, emp[t.driver] || t.driver, E.tripTeams(t).map(x => team[x.area] || x.area).join(', '), kv[l.region] || l.region]
        .concat(K.map(k => l.doi[k]), [E.tripTotal(l.doi)], K.map(k => (l.drc[k] == null ? '' : l.drc[k])), K.map(k => (l.nm ? r3(l.nm[k]) : '')), [E.TRIP_STATUS[t.status]]))));
    return aoa;
  }
  /* Bảng giao nhận mủ theo mẫu Excel của NM Thành Công (dùng cho cả Chư Sê): mỗi dòng một KV của phiếu (ngày, đội, KV, lái xe).
     Nhận tại đội sản xuất: kg tươi từng loại, DRC (lái xe nhập trên phiếu, kế toán nhập ở Giao nhận ngày thì ưu tiên), quy khô = kg tại đội × DRC;
     NL = tổng mủ đông tươi (chén + đông + dây + NL), Phụ Q.khô = quy khô mủ đông, Cộng = quy khô nước + mủ đông.
     Nhận tại nhà máy: mủ nước và tổng mủ đông nhà máy xác nhận cho cả phiếu (Chư Sê xác nhận từng loại → cộng tạp/chén, đông khối, dây, NL), ghi ở dòng đầu của phiếu.
     Mủ nước loại 2: nhà máy bật water2 (Thành Công) thì có số (DRC riêng, cột DRC ghi DRC loại 1); mủ nước đặc biệt chưa tách nên để trống; tạp/chén, đông khối, dây chung một ô DRC (cột DRC sau mủ dây). */
  const TC_HEAD = ['M. nước tươi (kg)', 'M. nước tươi L2 (kg)', 'M. nước tươi ĐB (kg)', 'DRC(%)', 'M. nước L1 Q.khô (kg)', 'M. nước L2 Q.khô (kg)', 'M. nước ĐB Q.khô (kg)',
    'M.chén Tươi (kg)', 'M.đông tươi (kg)', 'M.dây tươi (kg)', 'DRC(%)', 'M.dây Q.khô (kg)', 'M.NL tươi (kg)', 'DRC(%)', 'M.NL Q.khô (kg)', 'NL', 'Phụ Q.khô', 'Cộng Q.khô (kg)', 'M. nước tươi (kg)', 'NL'];
  // Kiểu số từng cột (từ cột E): kg tươi, DRC, quy khô; ô trống để trống
  const TC_FMT = ['kg', 'kg', 'kg', 'drc', 'qk', 'qk', 'qk', 'kg', 'kg', 'kg', 'drc', 'qk', 'kg', 'drc', 'qk', 'kg', 'qk', 'qk', 'kg', 'kg'];
  function tripTcAoa(D, pid) {
    const emp = idx(D, 'employees', e => e.name), team = idx(D, 'areas', a => a.name), kv = idx(D, 'regions', r => r.name), r2 = x => Math.round(x * 100) / 100;
    const teamOf = t => E.tripTeams(t).map(x => team[x.area] || x.area).join(', '), days = {}, rows = [];
    (D.latex_trips || []).filter(t => t.period === pid && !E.isThuMua(t))
      .sort((a, b) => a.date.localeCompare(b.date) || teamOf(a).localeCompare(teamOf(b), 'vi', { numeric: true }) || a.id.localeCompare(b.id))
      .forEach(t => {
        const day = days[t.date] = days[t.date] || E.drcDay(D, t.date);
        E.tripLines(t).forEach((l, i) => {
          const g = k => +l.doi[k] || 0, drc = k => E.lineDrc(l, day, k), qk = k => { const d = drc(k); return d == null ? 0 : g(k) * d / 100; };
          const dTd = ['t', 'dk', 'd'].filter(g).map(drc).find(v => v != null);
          const phu = qk('t') + qk('dk') + qk('d') + qk('nl'), c = i === 0 && t.confirm;
          rows.push([t.date.slice(8), teamOf(t), kv[l.region] || l.region, emp[t.driver] || t.driver,
            g('n'), E.NUOC_KEYS.includes('n2') ? g('n2') : '', '', drc('n') == null ? '' : drc('n'), r2(qk('n')), E.NUOC_KEYS.includes('n2') ? r2(qk('n2')) : '', '',
            g('t'), g('dk'), g('d'), dTd == null ? (drc('d') == null ? '' : drc('d')) : dTd, r2(qk('d')), g('nl'), drc('nl') == null ? '' : drc('nl'), r2(qk('nl')),
            g('t') + g('dk') + g('d') + g('nl'), r2(phu), r2(qk('n') + (E.NUOC_KEYS.includes('n2') ? qk('n2') : 0) + phu),
            c ? E.sum(E.NUOC_KEYS, k => +c[k] || 0) : '', c ? (c.td != null ? +c.td : E.sum(E.TD_KEYS, k => +c[k] || 0)) : '']);
        });
      });
    const SUM = [4, 8, 11, 12, 13, 15, 16, 18, 19, 20, 21, 22, 23];
    const total = Array(24).fill('');
    total[0] = 'Tổng';
    SUM.forEach(j => { total[j] = r2(E.sum(rows, r => +r[j] || 0)); });
    const group = ['', '', '', '', 'Nhận tại đội sản xuất'].concat(Array(17).fill(''), ['Nhận tại nhà máy', '']);
    return [group, ['Ngày', 'Đội sx', 'khu vực', 'tên'].concat(TC_HEAD)].concat(rows, rows.length ? [total] : []);
  }
  function tripTcSheet(D, pid) {
    const XL = X(), aoa = tripTcAoa(D, pid), ws = XL.utils.aoa_to_sheet(aoa);
    // Ngày, Đội sx, khu vực, tên: tiêu đề gộp 2 dòng; nhóm "Nhận tại đội sản xuất" (E–V), "Nhận tại nhà máy" (W–X)
    [0, 1, 2, 3].forEach(c => { ws[XL.utils.encode_cell({ r: 0, c })] = { t: 's', v: aoa[1][c] }; delete ws[XL.utils.encode_cell({ r: 1, c })]; });
    ws['!merges'] = [0, 1, 2, 3].map(c => ({ s: { r: 0, c }, e: { r: 1, c } })).concat([{ s: { r: 0, c: 4 }, e: { r: 0, c: 21 } }, { s: { r: 0, c: 22 }, e: { r: 0, c: 23 } }]);
    const Z = { kg: '#,##0;-#,##0;;', drc: '0.00', qk: '#,##0.00;-#,##0.00;"-"' };
    for (let r = 2; r < aoa.length; r++) TC_FMT.forEach((f, j) => { const cell = ws[XL.utils.encode_cell({ r, c: j + 4 })]; if (cell && cell.t === 'n') cell.z = Z[f]; });
    ws['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 9 }, { wch: 18 }].concat(TC_HEAD.map(() => ({ wch: 11 })));
    if (aoa.length > 3) ws['!autofilter'] = { ref: `A2:X${aoa.length - 1}` };
    return ws;
  }
  // Chấm công theo cột (tổ đánh đông, nhà máy): danh sách từng dòng người × ngày × cột, và bảng tháng người × ngày
  const crewAoa = kind => (D, pid) => {
    const emp = idx(D, 'employees', e => e.name);
    const C = E.CREWS[kind];
    const kv = idx(D, 'regions', r => r.name);
    const aoa = [['Ngày làm việc'].concat(C.region ? ['Khu vực'] : [], C.dims.map(d => d.label), C.sl ? ['Sản lượng (t)'] : [], ['Mã NV', 'Họ và tên', 'Công', 'Ghi chú', 'Tăng cường'])];
    (D[C.store] || []).filter(s => s.period === pid).sort((a, b) => a.date.localeCompare(b.date) || C.dims.reduce((r, d) => r || d.opts.findIndex(o => o[0] === a[d.k]) - d.opts.findIndex(o => o[0] === b[d.k]), 0)).forEach(s =>
      s.members.forEach((m, i) => aoa.push([s.date].concat(C.region ? [kv[s.region] || s.region || ''] : [], C.dims.map(d => E.crewLabel(kind, d.k, s[d.k])), C.sl ? [i ? '' : C.autoSl ? (E.crewAutoSl(D, kind, s.date) || {})[E.crewKey(kind, s)] || 0 : +s.sl || 0] : [], [m.emp, emp[m.emp] || m.emp, m.w, s.note || '', m.tc ? 'Tăng cường' : '']))));
    return aoa;
  };
  // Tổ đánh đông, CKCĐ, chà thùng: tổng công tháng theo từng người, tách theo cột (đánh đông thêm khu vực)
  const crewTotalsAoa = kind => (D, pid) => {
    const emp = idx(D, 'employees', e => e.name), kv = idx(D, 'regions', r => r.name);
    const C = E.CREWS[kind];
    const regions = [...new Set((D[C.store] || []).filter(s => s.period === pid).map(s => s.region))];
    const combos = E.crewCombos(kind);
    const cLabel = c => c.split('|').map((v, i) => E.crewLabel(kind, C.sum[i], v)).join(' · ');
    const sang = id => ((((D.attendance || []).find(a => a.id === `${pid}|${id}`) || {}).sang) || []).filter(c => c === 'SP' || c === 'L').length;
    const aoa = [(C.region ? ['Khu vực'] : []).concat(['Mã NV', 'Họ và tên'], combos.map(cLabel), C.noTotal ? [] : ['Tổng công'], ['Ăn ca sáng'])];
    (C.region ? regions : [undefined]).forEach(r => {
      const S = E.crewSummary(D, kind, pid, r);
      Object.values(S.people).sort((a, b) => (emp[a.emp] || '').localeCompare(emp[b.emp] || '', 'vi')).forEach(p =>
        aoa.push((C.region ? [kv[r] || r || ''] : []).concat([p.emp, emp[p.emp] || p.emp], combos.map(c => p.by[c] || 0), C.noTotal ? [] : [p.total], [sang(p.emp)])));
      if (C.sl) aoa.push((C.region ? [''] : []).concat(['', 'Sản lượng (t)'], combos.map(c => S.sl[c] || 0)));
      if (C.autoQk) { const q = E.crewAutoQkMonth(D, kind, pid); aoa.push((C.region ? [''] : []).concat(['', 'Quy khô (kg)'], combos.map(c => Math.round((q[c] || 0) * 1000) / 1000))); }
    });
    return aoa;
  };
  const crewMonthAoa = kind => (D, pid) => {
    const emp = idx(D, 'employees', e => e.name);
    const C = E.CREWS[kind];
    const S = E.crewSummary(D, kind, pid), n = E.daysIn(pid);
    const label = c => { const v = c.split('|'); return C.sum.map((k, i) => E.crewLabel(kind, k, v[i], true)).join(' · '); };
    const aoa = [['Mã NV', 'Họ và tên'].concat(Array.from({ length: n }, (_, i) => i + 1), ['Tổng ' + C.unit], S.combos.map(label))];
    Object.values(S.people).sort((a, b) => (emp[a.emp] || '').localeCompare(emp[b.emp] || '', 'vi')).forEach(p =>
      aoa.push([p.emp, emp[p.emp] || p.emp].concat(Array.from({ length: n }, (_, i) => p.days[i + 1] || ''), [p.total], S.combos.map(c => p.by[c] || 0))));
    if (C.sl) aoa.push([], ['', 'Sản lượng (t)'].concat(Array.from({ length: n }, () => ''), [E.sum(S.combos, c => S.sl[c] || 0)], S.combos.map(c => S.sl[c] || 0)));
    return aoa;
  };
  // Chấm công tháng (days) hoặc ăn ca sáng (sang): người × ngày + đếm theo nhóm mã
  const attAoa = kind => (D, pid) => {
    const emp = idx(D, 'employees', e => e);
    const codes = E.codesOf(D);
    const n = E.daysIn(pid);
    const groups = Object.keys(E.CODE_GROUPS);
    const work = kind === 'days' ? E.autoWork(D, pid) : {};
    const att = Object.fromEntries((D.attendance || []).filter(a => a.period === pid).map(a => [a.emp, a]));
    const ids = [...new Set(Object.keys(att).concat(Object.keys(work)))].sort();
    const aoa = [['Mã NV', 'Họ và tên', 'Tổ', 'Bộ phận chấm'].concat(Array.from({ length: n }, (_, i) => i + 1), kind === 'days' ? groups.map(g => E.CODE_GROUPS[g]).concat(['Công bộ phận']) : ['Công ca sáng'])];
    ids.forEach(id => {
      const e = emp[id] || {};
      const arr = Array.from({ length: n }, (_, i) => { const m = ((att[id] || {})[kind] || [])[i] || ''; return kind === 'days' ? E.attCode(m, (work[id] || {})[i + 1]) : m; });
      const cong = Object.entries(work[id] || {}).reduce((t, [d, w]) => { const m = ((att[id] || {}).days || [])[d - 1]; return t + (!m || m === 'SP' || m === 'L' ? w.cong : 0); }, 0);
      const tail = kind === 'days' ? groups.map(g => arr.filter(c => c && (codes[c] || {}).group === g).length).concat([Math.round(cong * 1e6) / 1e6]) : [arr.filter(c => c === 'SP' || c === 'L').length];
      aoa.push([id, e.name || id, e.team || '', E.ATT_SOURCES[E.attSource(e)] || ''].concat(kind === 'days' ? arr.map((c, i) => E.attLabel(c, (work[id] || {})[i + 1])) : arr, tail));
    });
    return aoa;
  };

  // Tổng hợp nhập kho tháng: vùng × quy cách × chủng loại, cộng từ phiếu nhập theo ngày (tháng cũ chưa có phiếu ngày thì lấy số tổng đã nhập)
  function form2Aoa(D, pid) {
    const slips = (D.fg_slips || []).filter(s => s.period === pid);
    const fg = (D.finished_goods || []).find(f => f.period === pid) || {};
    const lines = slips.length ? E.slipLines(slips).lines : (fg.lines || []);
    const aoa = [['Vùng', 'Quy cách'].concat(E.FG_PRODUCTS.map(p => E.FG_PRODUCT_LABEL[p] + ' (t)'), ['Cộng (t)'])];
    // Mỗi đơn vị một dòng cộng (luôn có, kể cả tháng không có số), rồi các quy cách có số
    const r6 = x => Math.round(x * 1e6) / 1e6;
    Object.keys(E.FG_ZONES).forEach((z, i) => {
      const zv = E.FG_PRODUCTS.map(p => r6(E.sum(lines.filter(l => l.zone === z && l.product === p), l => l.qty)));
      aoa.push([`${ROMAN[i]}. ${E.FG_ZONES[z]}`, 'Cộng'].concat(zv, [r6(E.sum(zv))]));
      E.FG_PACKS.forEach(pk => {
        const vals = E.FG_PRODUCTS.map(p => E.sum(lines.filter(l => l.zone === z && l.pack === pk.id && l.product === p), l => l.qty));
        if (E.sum(vals)) aoa.push([E.FG_ZONES[z], pk.label].concat(vals, [r6(E.sum(vals))]));
      });
    });
    aoa.push(['Tổng cộng', ''].concat(E.FG_PRODUCTS.map(p => Math.round(E.sum(lines.filter(l => l.product === p), l => l.qty) * 1e6) / 1e6), [Math.round(E.sum(lines, l => l.qty) * 1e6) / 1e6]));
    aoa.push([], [slips.length ? `Tổng hợp từ ${slips.length} phiếu nhập kho ngày` : 'Số tổng tháng nhập tay']);
    return aoa;
  }
  // Giấy đề nghị nhập kho mủ thành phẩm (mẫu in của nhà máy, khai báo ở factories.js › fgReq): vùng × quy cách × chủng loại (tấn),
  // kẻ khung, chữ ký. Cột theo mẫu: SVR3L, SVR5, SVR10, RSS3, Ngoại lệ; hàng rời bánh 33,333kg / 35kg luôn có, quy cách khác khi có số.
  // Sheet mẫu in: rows (mảng hàng, rows.h = chiều cao), merges, st["hàng,cột"] = kiểu ô (font Times New Roman 12 mặc định).
  // Ô trống không khung thì bỏ hẳn (ô có giá trị "" làm Excel cắt chữ của ô bên cạnh)
  function formSheet(rows, merges, st, NC, widths) {
    const XL = X(), ws = XL.utils.aoa_to_sheet(rows.map(x => x.concat(Array(Math.max(0, NC - x.length)).fill(''))));
    const FONT = { name: 'Times New Roman', sz: 12 };
    for (let rr = 0; rr < rows.length; rr++) for (let c = 0; c < NC; c++) {
      const a = XL.utils.encode_cell({ r: rr, c }), s = st[rr + ',' + c] || {};
      if (!s.border && ws[a] && ws[a].v === '') { delete ws[a]; continue; }
      if (!ws[a]) { if (!s.border) continue; ws[a] = { t: 's', v: '' }; }
      if (ws[a].t === 'n' && s.numFmt) ws[a].z = s.numFmt;
      ws[a].s = Object.assign({}, s, { font: Object.assign({}, FONT, s.font || {}) });
    }
    ws['!merges'] = merges;
    ws['!cols'] = widths.map(wch => ({ wch }));
    ws['!rows'] = rows.map((x, i) => ((rows.h || {})[i] ? { hpt: rows.h[i] } : {}));
    ws['!margins'] = { left: 0.4, right: 0.3, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 };
    return ws;
  }
  // Bộ dựng hàng / gộp ô / kiểu ô cho sheet mẫu in
  function formBuilder() {
    const rows = [], merges = [], st = {};
    return {
      rows, merges, st,
      row: (cells = [], h) => { rows.push(cells); if (h) (rows.h = rows.h || {})[rows.length - 1] = h; return rows.length - 1; },
      mg: (r, c1, c2, r2 = r) => merges.push({ s: { r, c: c1 }, e: { r: r2, c: c2 } }),
      sty: (r, c, s) => { const k = r + ',' + c, o = st[k] || {}; st[k] = Object.assign(o, s, s.font && o.font ? { font: Object.assign({}, o.font, s.font) } : {}, s.border && o.border ? { border: Object.assign({}, o.border, s.border) } : {}); },
    };
  }
  const REQ_PRODS = ['SVR3L', 'SVR5', 'SVR10', 'RSS3', 'NL'];
  const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
  // key: tháng YYYY-MM (cả tháng); ngày YYYY-MM-DD (phiếu nhập kho của ngày); opts.ytd: lũy kế năm — từ tháng 01 đến hết tháng key
  function fgReqSheet(D, key, opts = {}) {
    const XL = X(), F = (root.Factories && root.Factories.cur) || {}, R = F.fgReq || {};
    const pid = key.slice(0, 7), day = key.length > 7 ? key.slice(8) : null, ytd = !!opts.ytd;
    const inRange = p => (ytd ? p.slice(0, 4) === pid.slice(0, 4) && p <= pid : p === pid);
    const slips = (D.fg_slips || []).filter(s => inRange(s.period) && (!day || s.date === key));
    // Tháng chưa có phiếu ngày: lấy lưới nhập tay của tháng (bản cũ); lũy kế năm cộng từng tháng theo cùng quy tắc
    const monthLines = p => { const sl = slips.filter(s => s.period === p); return sl.length ? E.slipLines(sl).lines : (((D.finished_goods || []).find(f => f.period === p) || {}).lines || []); };
    const lines = day ? E.slipLines(slips).lines : ytd ? [].concat(...[...new Set((D.periods || []).map(p => p.id).concat(slips.map(s => s.period)))].filter(inRange).sort().map(monthLines)) : monthLines(pid);
    const q = (z, pk, p) => E.sum(lines.filter(l => (!z || l.zone === z) && (!pk || l.pack === pk) && l.product === p), l => l.qty);
    const [y, m] = pid.split('-'), last = day || String(E.daysIn(pid)).padStart(2, '0'), first = day || '01', m0 = ytd ? '01' : m;
    const unit = R.unit || 'Nhà máy Chế biến Cao su ' + (F.name || ''), up = s => (root.Factories ? root.Factories.upper(s) : s.toUpperCase());
    const NC = 9, { rows, merges, st, row, mg, sty } = formBuilder();
    const B = { bold: true }, CEN = { alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
    let r = row(['CÔNG TY TNHH MTV CAO SU CHƯ SÊ', '', '', '', 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM']); mg(r, 0, 3); mg(r, 4, 8); sty(r, 0, CEN); sty(r, 4, Object.assign({ font: B }, CEN));
    r = row([R.short || up('NMCB Cao su ' + (F.name || '')), '', '', '', 'Độc Lập - Tự Do Hạnh Phúc']); mg(r, 0, 3); mg(r, 4, 8);
    sty(r, 0, Object.assign({ font: { bold: true, underline: true } }, CEN)); sty(r, 4, Object.assign({ font: { bold: true, underline: true } }, CEN));
    row();
    r = row(['', '', '', '', `${R.place || F.name || ''}, ngày ${last} tháng ${m} năm ${y}`]); mg(r, 4, 8); sty(r, 4, { font: { italic: true }, alignment: { horizontal: 'right' } });
    row();
    r = row(['GIẤY ĐỀ NGHỊ NHẬP KHO MỦ THÀNH PHẨM'], 24); mg(r, 0, NC - 1); sty(r, 0, Object.assign({ font: { bold: true, sz: 14 } }, CEN));
    if (ytd || day) { r = row([ytd ? `LŨY KẾ NĂM ${y} (THÁNG 01 – ${m}/${y})` : `NGÀY ${day}/${m}/${y}`], 20); mg(r, 0, NC - 1); sty(r, 0, Object.assign({ font: { bold: true, sz: 12 } }, CEN)); }
    row();
    // Dòng chữ dài gộp đến cột cuối (ô trống bên cạnh có giá trị "" sẽ cắt chữ)
    r = row(['', 'Đơn vị:', unit]); sty(r, 1, { font: B }); mg(r, 2, NC - 1);
    r = row(['', 'Thời gian.:', day ? `Từ 00h đến 18h00 ngày ${day} tháng ${m} năm ${y}` : `Từ 00h ngày ${first} tháng ${m0} đến 18h00 ngày ${last} tháng ${m} năm ${y}`]); sty(r, 1, { font: B }); mg(r, 2, NC - 1);
    (R.origin && R.origin.length ? R.origin : ['']).forEach((t, i) => { r = row(['', i ? '' : 'Xuất xứ:', '', t]); sty(r, 1, { font: B }); mg(r, 3, NC - 1); });
    r = row(['', 'Kính gửi:']); sty(r, 1, { font: B, alignment: { horizontal: 'right' } });
    r = row(['', '', '- Tổng Giám đốc Công ty;']); sty(r, 2, { font: B }); mg(r, 2, NC - 1);
    r = row(['', '', '- Các phòng ban chức năng Công ty.']); sty(r, 2, { font: B }); mg(r, 2, NC - 1);
    r = row([day ? `      ${unit} đề nghị Công ty cho nhập kho thành phẩm ngày ${+day}/${+m}/${y} với số lượng như sau:` : `      ${unit} đề nghị Công ty cho nhập kho thành phẩm từ ngày ${+first}/${+m0}/${y} đến ngày ${+last}/${+m}/${y} với số lượng như sau:`], 32);
    mg(r, 0, NC - 1); sty(r, 0, { alignment: { wrapText: true, vertical: 'top' } });
    // Bảng
    const head = row(['Stt', 'Hạng mục', 'Khối lượng, chủng loại sản phẩm ( tấn)', '', '', '', '', '', 'Ghi chú'], 22);
    row(['', ''].concat(REQ_PRODS.map(p => E.FG_PRODUCT_LABEL[p]), ['Cộng', '']), 22);
    mg(head, 0, 0, head + 1); mg(head, 1, 1, head + 1); mg(head, 2, 7); mg(head, 8, 8, head + 1);
    const num = (v, blank) => (blank && Math.abs(v) < 1e-9 ? '' : Math.round(v * 1000) / 1000);
    // Mọi đơn vị của nhà máy (Thành Công: I Công ty, II Thu mua, III Gia công) — tháng không có số vẫn in dòng 0
    const zones = Object.keys(E.FG_ZONES);
    const body = [];
    zones.forEach((z, i) => {
      const vals = REQ_PRODS.map(p => q(z, null, p));
      body.push([row([ROMAN[i], E.FG_ZONES[z]].concat(vals.map(v => num(v)), [num(E.sum(vals)), ''])), true]);
      E.FG_PACKS.filter(pk => ['roi33', 'roi35'].includes(pk.id) || lines.some(l => l.zone === z && l.pack === pk.id)).forEach(pk => {
        const pv = REQ_PRODS.map(p => q(z, pk.id, p));
        body.push([row(['', pk.label].concat(pv.map(v => num(v, true)), [num(E.sum(pv)), ''])), false]);
      });
    });
    const tv = REQ_PRODS.map(p => E.sum(zones, z => q(z, null, p)));
    const tot = row(['Tổng cộng', ''].concat(tv.map(v => num(v)), [num(E.sum(tv)), ''])); mg(tot, 0, 1);
    const BOX = { border: ['top', 'bottom', 'left', 'right'].reduce((o, k) => Object.assign(o, { [k]: { style: 'thin' } }), {}) };
    for (let rr = head; rr <= tot; rr++) for (let c = 0; c < NC; c++) sty(rr, c, BOX);
    [head, head + 1].forEach(rr => { for (let c = 0; c < NC; c++) sty(rr, c, Object.assign({ font: B }, CEN)); });
    const NF = '#,##0.000';
    body.concat([[tot, true]]).forEach(([rr, bold]) => {
      sty(rr, 0, Object.assign({}, CEN, bold ? { font: B } : {})); if (bold) sty(rr, 1, { font: B });
      for (let c = 2; c <= 7; c++) sty(rr, c, { numFmt: NF, font: { bold }, alignment: { horizontal: 'right' } });
    });
    // Chữ ký
    row();
    const sign = R.sign || ['', '', ''];
    // Quản đốc D–E, người đề nghị F–G, thủ kho H–I
    const sig = cells => { const r2 = row(['', '', '', cells[0], '', cells[1], '', cells[2]]); [3, 5, 7].forEach(c => { mg(r2, c, c + 1); sty(r2, c, Object.assign({ font: B }, CEN)); }); return r2; };
    r = row(['P. QLĐT&XD', '', 'P. QLCL', up(unit.replace(/^Nhà máy Chế biến/, 'Nhà máy CB'))]); mg(r, 0, 1); mg(r, 3, 8);
    [0, 2, 3].forEach(c => sty(r, c, Object.assign({ font: B }, CEN)));
    sig(['QUẢN ĐỐC', 'NGƯỜI ĐỀ NGHỊ', 'THỦ KHO NM']);
    row(); row(); row(); row();
    sig(sign.map(x => x || ''));
    row(); row();
    r = row(['', '', 'TỔNG GIÁM ĐỐC']); mg(r, 2, 6); sty(r, 2, Object.assign({ font: B }, CEN));

    return formSheet(rows, merges, st, NC, [5, 25, 10, 10, 10, 10, 10, 11, 10]);
  }
  const fgReqAoa = (D, pid) => X().utils.sheet_to_json(fgReqSheet(D, pid), { header: 1, defval: '' });
  // Thành Công: Bảng chấm công mẫu 01a-LĐTL (TT 133/2016/TT-BTC), mỗi bộ phận một sheet (lái xe: 2 sheet sản phẩm mủ / thời gian vật tư): 31 cột ngày (mã công như sheet Chấm công),
  // quy ra công — 32 công sản phẩm (SP / L: công bộ phận tự chấm, chấm tay SP tính 1), 33 thời gian (+), 34 nghỉ hưởng 100% lương (nhóm nghỉ hưởng lương),
  // 35 ngừng việc (nhóm Ngừng việc, mã N), 36 BHXH; 37 công trong tháng = 32 + 33; 38 công hưởng tiền ăn giữa ca = số ngày tích ăn ca; 39 công bồi dưỡng độc hại = công các ngày đủ 1 công (ngày chỉ có 0,5 công không hưởng)
  function bccSheets(D, pid) {
    const F = (root.Factories && root.Factories.cur) || {}, R = F.fgReq || {}, units = F.units || [];
    const n = E.daysIn(pid), [y, m] = pid.split('-'), codes = E.codesOf(D), work = E.autoWork(D, pid);
    const att = Object.fromEntries((D.attendance || []).filter(a => a.period === pid).map(a => [a.emp, a]));
    const start = pid + '-01', end = `${pid}-${n}`;
    const inMonth = e => att[e.id] || work[e.id] || ((!e.start || e.start <= end) && (!e.end || e.end >= start) && e.status !== 'nghi_viec');
    const NC = 2 + 31 + 9;
    const r2 = x => Math.round(x * 100) / 100;
    // Ngày có từ 1 công trở lên mới hưởng bồi dưỡng độc hại (0,5 công thì không)
    const DH_MIN = 1 - 1e-9;
    // Bộ phận có công thời gian tự động (lái xe chạy vật tư) → 2 bảng: lương sản phẩm (mủ) và lương thời gian.
    // Ngày trùng (vừa có công sản phẩm vừa công thời gian): bảng thời gian không tính ăn giữa ca và bồi dưỡng độc hại
    const hasTg = e => Object.values(work[e.id] || {}).some(c => E.workSplit(c).tg > 0);
    return units.flatMap(u => {
      const emps = (D.employees || []).filter(e => E.attSource(e) === u.id && inMonth(e)).sort((a, b) => a.id.localeCompare(b.id));
      const tgEmps = emps.filter(hasTg);
      // Lái xe: luôn 2 bảng — chở mủ (sản phẩm, ngày có phiếu) và chở vật tư (thời gian), đủ danh sách lái xe
      if (u.id === 'lx') return [one(u, emps, 'sp'), one(u, emps, 'tg')];
      if (!tgEmps.length) return [one(u, emps, 'all')];
      return [one(u, emps, 'sp'), one(u, tgEmps, 'tg')];
    });
    // mode: all = mọi công (như cũ); sp = chỉ công sản phẩm tự động + mã ghi tay; tg = chỉ công thời gian tự động
    function one(u, emps, mode) {
      const { rows, merges, st, row, mg, sty } = formBuilder();
      const B = { bold: true }, CEN = { alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
      let r = row(['CÔNG TY TNHH MTV CAO SU CHƯ SÊ'].concat(Array(31).fill(''), ['Mẫu số 01a-LĐTL'])); mg(r, 0, 12); mg(r, 32, NC - 1); sty(r, 0, { font: { bold: true, sz: 13 } }); sty(r, 32, Object.assign({ font: B }, CEN));
      r = row([`Đơn vị: ${R.short || 'NMCB CAO SU ' + (F.name || '').toUpperCase()}`].concat(Array(31).fill(''), ['(Ban hành theo thông tư 133/2016/TT-BTC'])); mg(r, 0, 12); mg(r, 32, NC - 1); sty(r, 0, { font: { bold: true, sz: 13 } }); sty(r, 32, CEN);
      r = row([`BỘ PHẬN: ${u.name.toUpperCase()}`].concat(Array(31).fill(''), ['ngày 26/8/2016 của Bộ Tài chính)'])); mg(r, 0, 12); mg(r, 32, NC - 1); sty(r, 0, { font: { bold: true, sz: 13 } }); sty(r, 32, CEN);
      const lx = u.id === 'lx';
      r = row([mode === 'sp' ? (lx ? 'BẢNG CHẤM CÔNG LÁI XE CHỞ MỦ (LƯƠNG SẢN PHẨM)' : 'BẢNG CHẤM CÔNG LƯƠNG SẢN PHẨM') : mode === 'tg' ? (lx ? 'BẢNG CHẤM CÔNG LÁI XE CHỞ VẬT TƯ' : 'BẢNG CHẤM CÔNG LƯƠNG THỜI GIAN') : 'BẢNG CHẤM CÔNG'], 22); mg(r, 0, NC - 1); sty(r, 0, Object.assign({ font: { bold: true, sz: 15 } }, CEN));
      r = row([`Tháng ${+m} năm ${y}`]); mg(r, 0, NC - 1); sty(r, 0, Object.assign({ font: { bold: true, sz: 13 } }, CEN));
      // Tiêu đề bảng: hàng 1 nhóm, hàng 2 ngày / tên cột quy ra công (chữ dọc), hàng 3 A, B, 1…40
      const QR = ['Số công hưởng lương sản phẩm', 'Số công hưởng lương thời gian', 'Số công nghỉ việc, ngừng việc hưởng 100% lương', 'Số công nghỉ việc, ngừng việc hưởng ...% lương', 'Số công hưởng BHXH',
        'Số công trong tháng', 'Số công hưởng tiền ăn giữa ca', 'Số công hưởng hàng bồi dưỡng độc hại', 'Ghi chú'];
      const h = row(['STT', 'Họ và tên', 'Ngày trong tháng'].concat(Array(30).fill(''), ['Quy ra công', '', '', '', '', QR[5], QR[6], QR[7], QR[8]]), 22);
      row(['', ''].concat(Array.from({ length: 31 }, (_, i) => i + 1), QR.slice(0, 5)), 130);
      row(['A', 'B'].concat(Array.from({ length: 40 }, (_, i) => i + 1)), 18);
      mg(h, 0, 0, h + 1); mg(h, 1, 1, h + 1); mg(h, 2, 32); mg(h, 33, 37); [38, 39, 40, 41].forEach(c => mg(h, c, c, h + 1));
      const T = { style: 'thin' }, HAIR = { style: 'hair' }, BOX = { border: { top: T, bottom: T, left: T, right: T } };
      for (let rr = h; rr <= h + 2; rr++) for (let c = 0; c < NC; c++) {
        const vert = (rr === h + 1 && c >= 33) || (rr === h && c >= 38);
        sty(rr, c, Object.assign({}, BOX, { font: { bold: rr !== h + 1 || c < 33, sz: vert ? 10 : 12 }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true, textRotation: vert ? 90 : 0 } }));
      }
      // Dòng người
      const first = rows.length, colSum = Array(NC).fill(0);
      emps.forEach((e, i) => {
        const full = work[e.id] || {};
        if (mode === 'tg') {
          // Bảng thời gian: ngày có công thời gian = +; ăn giữa ca, độc hại chỉ tính ngày không trùng công sản phẩm
          const cells = Array.from({ length: 31 }, (_, j) => (j < n && E.workSplit(full[j + 1]).tg > 0 ? '+' : ''));
          let tg = 0, sang = 0, dh = 0;
          cells.forEach((c, j) => { if (!c) return; const x = E.workSplit(full[j + 1]); tg += x.tg; if (!(x.sp > 0)) { sang++; if (x.tg >= DH_MIN) dh += x.tg; } colSum[2 + j]++; });
          const vals = [0, r2(tg), 0, 0, 0, r2(tg), sang, r2(dh)];
          vals.forEach((v, j) => { colSum[33 + j] += v; });
          row([String(i + 1).padStart(2, '0'), e.name].concat(cells, vals.map(v => v || ''), ['']), 20);
          return;
        }
        // Bảng sản phẩm (mode sp): bỏ phần công thời gian tự động
        const w = mode === 'sp' ? Object.fromEntries(Object.entries(full).map(([d, c]) => [d, Object.assign({}, c, { cong: E.workSplit(c).sp })]).filter(([, c]) => c.cong > 0)) : full;
        const a = att[e.id] || {};
        const cells = Array.from({ length: 31 }, (_, j) => (j < n ? E.attCode(((a.days || [])[j]) || '', w[j + 1]) : ''));
        const grp = c => (codes[c] || {}).group;
        // Công từng ngày: SP / L = công bộ phận tự chấm (chấm tay SP tính 1); mã nhóm thời gian = 1
        const dayCong = cells.map((c, j) => (c === 'SP' || c === 'L' ? (w[j + 1] && (!(a.days || [])[j] || ['SP', 'L'].includes(a.days[j])) ? w[j + 1].cong : 1) : grp(c) === 'tg' ? 1 : 0));
        const sp = r2(cells.reduce((t, c, j) => t + (c === 'SP' || c === 'L' ? dayCong[j] : 0), 0));
        const tg = cells.filter(c => grp(c) === 'tg').length, nghi = cells.filter(c => grp(c) === 'nghi').length, ngung = cells.filter(c => grp(c) === 'ngung').length, bhxh = cells.filter(c => grp(c) === 'bhxh').length;
        // Ăn giữa ca: ngày tích ăn ca; bảng sản phẩm (lái xe có 2 bảng) chỉ tính ngày có công sản phẩm — ngày chỉ chở vật tư tính ở bảng vật tư
        const total = r2(sp + tg), sang = (a.sang || []).filter((c, j) => (c === 'SP' || c === 'L') && (mode !== 'sp' || cells[j] === 'SP' || cells[j] === 'L')).length;
        // Bồi dưỡng độc hại: chỉ các ngày đủ 1 công
        const dh = r2(dayCong.reduce((t, x) => t + (x >= DH_MIN ? x : 0), 0));
        const vals = [sp, tg, nghi, ngung, bhxh, total, sang, dh];
        cells.forEach((c, j) => { if (c === 'SP' || c === 'L' || grp(c) === 'tg') colSum[2 + j]++; });
        vals.forEach((v, j) => { colSum[33 + j] += v; });
        row([String(i + 1).padStart(2, '0'), e.name].concat(cells.map((c, j) => E.attLabel(c, w[j + 1])), vals.map(v => v || ''), ['']), 20);
      });
      const tot = row(['Cộng', ''].concat(Array.from({ length: 31 }, (_, j) => (j < n ? colSum[2 + j] : '')), colSum.slice(33, 41).map(r2), ['']), 22); mg(tot, 0, 1);
      for (let rr = first; rr <= tot; rr++) for (let c = 0; c < NC; c++) {
        const isT = rr === tot;
        sty(rr, c, { border: { left: T, right: T, top: rr === first || isT ? T : HAIR, bottom: isT ? T : HAIR }, font: { bold: isT, sz: c >= 2 && c < 33 && !isT ? 8 : 12 },
          alignment: { horizontal: c === 1 && !isT ? 'left' : c >= 33 ? 'right' : 'center', vertical: 'center' }, numFmt: c >= 33 && c <= 40 ? '#,##0.##;-#,##0.##;"-"' : undefined });
      }
      // Ký hiệu chấm công (theo danh mục mã công), lao động bình quân, ký
      const legend = Object.values(codes).map(c => `${c.label}: ${c.id}`);
      const half = Math.ceil(legend.length / 2);
      r = row(['', 'Ký hiệu chấm công:', '- ' + legend.slice(0, half).join(';   - ') + ';']); mg(r, 2, NC - 1); sty(r, 2, { font: { sz: 12 } });
      r = row(['', '', '- ' + legend.slice(half).join(';   - ') + ';']); mg(r, 2, NC - 1); sty(r, 2, { font: { sz: 12 } });
      r = row(['', 'Lao động bq tháng:', emps.length ? r2(emps.length).toFixed(2).replace('.', ',') : '0,00', '', '', 'Người.'].concat(Array(20).fill(''), [`Ngày      tháng      năm ${y}`]));
      sty(r, 1, { font: B }); sty(r, 2, { font: B }); mg(r, 2, 4); mg(r, 26, 36); sty(r, 26, Object.assign({ font: { italic: true, sz: 13 } }, CEN));
      row();
      r = row(['', 'NGƯỜI CHẤM CÔNG'].concat(Array(24).fill(''), ['QUẢN ĐỐC NM'])); mg(r, 1, 6); mg(r, 26, 36); sty(r, 1, Object.assign({ font: { bold: true, sz: 13 } }, CEN)); sty(r, 26, Object.assign({ font: { bold: true, sz: 13 } }, CEN));
      const ws = formSheet(rows, merges, st, NC, [4.5, 22].concat(Array(31).fill(3.6), [6, 5, 6, 6, 5, 7, 6, 6, 6]));
      ws['!margins'] = { left: 0.2, right: 0.2, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 };
      // Tên sheet: tối đa 31 ký tự, bỏ ký tự Excel không nhận
      return [('BCC ' + u.name + (mode === 'sp' ? ' SP' : mode === 'tg' ? (u.id === 'lx' ? ' VT' : ' TG') : '')).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31), ws];
    }
  }
  // Thành Công: Bảng tổng hợp mủ của lái xe tháng (mẫu in): theo phiếu giao nhận — mủ nước L1 / L2 (tươi, quy khô), mủ đông tạp / chén, khối, dây,
  // tổng mủ đông, tổng quy khô; quy khô ngày lễ (mọi ngày lễ của tháng gộp một cột) và ngày thường; thực tế cân (nhà máy xác nhận); chênh lệch mủ tươi; ngày công
  // (số ngày có phiếu đã xác nhận). M.nước tươi ĐB: mủ nước tươi đông bồn nhà máy xác nhận riêng, cộng vào chênh lệch mủ nước.
  // key: tháng (YYYY-MM) = bảng tháng; ngày (YYYY-MM-DD) = bảng của ngày đó, cùng mẫu.
  // Nhà máy bật teamMonth: thêm sheet Bang tong hop doi — bảng tổng hợp mủ của các đội sản xuất tháng, cùng cột, tên đội thay tên lái xe (by = 'team')
  const DRV_COLS = [
    ['doi_n', 'M. nước tươi', 'kg'], ['doi_n2', 'M. nước tươi L2', 'kg'], ['qkDoi_n', 'M. nước L1 Q.khô', 'qk'], ['qkDoi_n2', 'M. nước L2Q.khô', 'qk'],
    ['doi_t', 'Đ.Tạp Tươi', 'kg'], ['qkDoi_t', 'Đ.chén Q.khô', 'qk'], ['doi_dk', 'Đ. Khối tươi', 'kg'], ['qkDoi_dk', 'M.đông Q.khô', 'qk'], ['doi_d', 'Đ.dây tươi', 'kg'], ['qkDoi_d', 'M.dây Q.khô', 'qk'],
    ['doiTap', 'Nguyên Liệu', 'kg'], ['qkDoiTap', 'Quy Khô', 'qk'], ['qkDoi', 'TỔNG QUY KHÔ (KG)', 'qk'],
    ['qkDoiLe', 'Tổng mủ quy khô ngày lễ', 'qk'], ['qkDoiThuong', 'Tổng mủ quy khô ngày thường', 'qk'],
    ['nuoc', 'M. nước tươi', 'kg'], ['nuocDB', 'M. nước tươi ĐB', 'kg'], ['tap', 'MỦ ĐÔNG (KG)', 'kg'],
    ['clNuoc', 'Mủ nước', 'kg'], ['clTap', 'mủ tạp', 'kg'], ['days', 'Ngày công', 'n'],
  ];
  function drvFormSheet(D, key, by) {
    const NC = 2 + DRV_COLS.length, b = formBuilder();
    if (by === 'team') drvFormBlock(b, D, key, 'team', idx(D, 'areas', a => a.name), 'Tên đội sản xuất', 'CÁC ĐỘI SẢN XUẤT');
    else drvFormBlock(b, D, key, null, idx(D, 'employees', e => e.name), 'Họ và tên lái xe', 'LÁI XE');
    const ws = formSheet(b.rows, b.merges, b.st, NC, [4, 22].concat(DRV_COLS.map(([, , f], j) => (j === 12 ? 12 : f === 'n' ? 7 : 10))));
    ws['!margins'] = { left: 0.2, right: 0.2, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 };
    return ws;
  }
  // Một bảng tổng hợp (tiêu đề, bảng 3 hàng tiêu đề, dòng tổng, chữ ký) theo lái xe (by = null) hoặc theo đội (by = 'team')
  function drvFormBlock({ rows, merges, st, row, mg, sty }, D, key, by, names, nameHead, who) {
    const F = (root.Factories && root.Factories.cur) || {}, R = F.fgReq || {};
    // key: YYYY-MM (tháng), YYYY-MM-DD (ngày), YYYY (năm: cộng các tháng)
    const yr = key.length === 4, pid = key.slice(0, 7), day = key.length > 7 ? key.slice(8) : null;
    const S = Object.values(yr ? E.driverYear(D, key, by) : E.driverMonth(D, pid, day ? key : null, by)).sort((a, b) => (names[a.emp] || a.emp).localeCompare(names[b.emp] || b.emp, 'vi', { numeric: true }));
    const [y, m] = yr ? [key, '12'] : pid.split('-'), NC = 2 + DRV_COLS.length;
    const B = { bold: true }, CEN = { alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
    const bc = (r, c, s2) => sty(r, c, Object.assign({ font: B }, CEN, s2 || {}));
    let r = row(['CÔNG TY TNHH MTV CAO SU CHƯ SÊ'].concat(Array(15).fill(''), ['CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM'])); mg(r, 0, 6); mg(r, 16, NC - 1); bc(r, 0, { font: { bold: true, sz: 13 } }); bc(r, 16, { font: { bold: true, sz: 13 } });
    r = row([R.short || 'NMCB CAO SU ' + (F.name || '').toUpperCase()].concat(Array(15).fill(''), ['Độc lập - Tự do - Hạnh phúc'])); mg(r, 0, 6); mg(r, 16, NC - 1); bc(r, 0, { font: { bold: true, sz: 13 } }); bc(r, 16, { font: { bold: true, sz: 13 } });
    r = row(Array(16).fill('').concat([`${R.place || F.name || ''}, ngày ${day || (yr ? 31 : E.daysIn(pid))} tháng ${m} năm ${y}`])); mg(r, 16, NC - 1); sty(r, 16, Object.assign({ font: { italic: true, sz: 13 } }, CEN));
    r = row([day ? `BẢNG TỔNG HỢP MỦ CỦA ${who} NGÀY ${day}/${m}/${y}` : yr ? `BẢNG TỔNG HỢP MỦ CỦA ${who} NĂM ${y}` : `BẢNG TỔNG HỢP MỦ CỦA ${who} THÁNG ${m}/${y}`], 24); mg(r, 0, NC - 1); bc(r, 0, { font: { bold: true, sz: 14 } });
    row();
    // Tiêu đề bảng 3 hàng
    const h = row(['STT', nameHead, 'THEO PHIẾU GIAO NHẬN'].concat(Array(12).fill(''), ['Tổng mủ quy khô ngày lễ', 'Tổng mủ quy khô ngày thường', 'THỰC TẾ CÂN', '', '', 'CHÊNH LỆCH\n(Mủ tươi)', '', 'Ngày công']), 30);
    row(['', '', 'MỦ NƯỚC (KG)', '', '', '', 'MỦ ĐÔNG (KG)', '', '', '', '', '', 'TỔNG MỦ ĐÔNG(KG)', '', 'TỔNG QUY KHÔ (KG)', '', '', 'MỦ NƯỚC (KG)', '', 'MỦ ĐÔNG (KG)', 'Mủ nước', 'mủ tạp', ''], 24);
    // Hàng 3: nhãn từng cột; cột đã gộp dọc từ hàng trên (tổng quy khô, ngày lễ / thường, mủ đông cân, chênh lệch, ngày công) để trống
    row(['', ''].concat(DRV_COLS.map((c, j) => ([12, 13, 14, 17, 18, 19, 20].includes(j) ? '' : c[1]))), 40);
    [0, 1, 15, 16, 22].forEach(c => mg(h, c, c, h + 2)); mg(h, 2, 14); mg(h, 17, 19); mg(h, 20, 21);
    mg(h + 1, 2, 5); mg(h + 1, 6, 11); mg(h + 1, 12, 13); mg(h + 1, 14, 14, h + 2); mg(h + 1, 17, 18); mg(h + 1, 19, 19, h + 2); mg(h + 1, 20, 20, h + 2); mg(h + 1, 21, 21, h + 2);
    const T = { style: 'thin' }, BOX = { border: { top: T, bottom: T, left: T, right: T } };
    for (let rr = h; rr <= h + 2; rr++) for (let c = 0; c < NC; c++) sty(rr, c, Object.assign({}, BOX, CEN, { font: { bold: true, sz: rr === h + 2 ? 10 : 11 } }));
    const FMT = { kg: '#,##0;(#,##0);"-"', qk: '#,##0.00;(#,##0.00);"-"', n: '0' };
    const val = (p, k) => (k ? Math.round((p[k] || 0) * 100) / 100 : '');
    const first = rows.length;
    S.forEach((p, i) => row([String(i + 1).padStart(2, '0'), names[p.emp] || p.emp || '(không có đội)'].concat(DRV_COLS.map(([k]) => val(p, k)))));
    const tot = row(['TỔNG', ''].concat(DRV_COLS.map(([k]) => (k ? Math.round(E.sum(S, p => p[k] || 0) * 100) / 100 : ''))), 20); mg(tot, 0, 1);
    for (let rr = first; rr <= tot; rr++) {
      const isT = rr === tot;
      sty(rr, 0, Object.assign({}, BOX, isT ? CEN : {}, { font: { bold: isT } })); sty(rr, 1, Object.assign({}, BOX, { font: { bold: isT } }));
      DRV_COLS.forEach(([, , f], j) => sty(rr, j + 2, Object.assign({}, BOX, { numFmt: FMT[f], alignment: { horizontal: 'right' }, font: { bold: isT || j === 12 } })));
    }
    row();
    r = row(['', 'LẬP BIỂU'].concat(Array(7).fill(''), ['QUẢN ĐỐC NMCB']).concat(Array(8).fill(''), ['PHÒNG QUẢN LÝ CHẤT LƯỢNG']), 20);
    mg(r, 1, 3); mg(r, 9, 13); mg(r, 18, NC - 1); [1, 9, 18].forEach(c => bc(r, c, { font: { bold: true, sz: 13 } }));
  }
  // Bảng tổng hợp mủ tiểu điền (đơn vị thu mua) theo mẫu in — một loại mủ một sheet, mỗi phiếu một dòng: ngày, tên hộ, nguyên liệu, quy khô (kg), ghi chú
  function thuMuaSheet(D, pid, k) {
    const F = (root.Factories && root.Factories.cur) || {}, R = F.fgReq || {};
    const [y, m] = pid.split('-'), label = E.THUMUA_KEYS.find(x => x[0] === k)[1];
    const slips = (D.latex_trips || []).filter(t => E.isThuMua(t) && t.period === pid && +(t.p || {})[k] > 0).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const unit = R.short || 'NMCB CAO SU ' + (F.name || '').toUpperCase();
    const NC = 6, { rows, merges, st, row, mg, sty } = formBuilder();
    const B = { bold: true }, CEN = { alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
    const bc = (r, c, s2) => sty(r, c, Object.assign({ font: B }, CEN, s2 || {}));
    let r = row(['CÔNG TY TNHH MTV CAO SU CHƯ SÊ', '', 'CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM']); mg(r, 0, 1); mg(r, 2, 5); bc(r, 0, { font: { sz: 11 } }); bc(r, 2, { font: { sz: 13 } });
    r = row([unit, '', 'Độc lập - Tự do - Hạnh phúc']); mg(r, 0, 1); mg(r, 2, 5); bc(r, 0, { font: { sz: 13 } }); bc(r, 2);
    r = row(['', '', `${R.tmPlace || 'Gia Lai'}, ngày ${E.daysIn(pid)} tháng ${m} năm ${y}`]); mg(r, 2, 5); sty(r, 2, Object.assign({ font: { italic: true, sz: 13 } }, CEN));
    r = row([`BẢNG TỔNG HỢP ${label.toUpperCase()}`], 22); mg(r, 0, NC - 1); bc(r, 0, { font: { sz: 15 } });
    r = row([`MỦ TIỂU ĐIỀN TẠI ${unit.replace('NMCB CAO SU', 'NMCB')} THÁNG ${+m}/${y}`], 22); mg(r, 0, NC - 1); bc(r, 0, { font: { sz: 15 } });
    r = row(['', '', '', '', 'ĐVT:Kg']); mg(r, 4, 5); sty(r, 4, { font: { bold: true, italic: true }, alignment: { horizontal: 'right' } });
    const h = row(['Ngày', 'Tên hộ', label, '', 'Ghi chú'], 20);
    row(['', '', 'Nguyên liệu', 'Quy khô', ''], 20);
    mg(h, 0, 0, h + 1); mg(h, 1, 1, h + 1); mg(h, 2, 3); mg(h, 4, 5, h + 1);
    const T2 = { style: 'thin' }, BOX = { border: { top: T2, bottom: T2, left: T2, right: T2 } }, NF = '#,##0.00';
    const first = rows.length, r2 = x => Math.round(x * 100) / 100;
    slips.forEach(t => { const rr = row([`${+t.date.slice(8)}/${+m}/${y}`, t.holder || '', r2(+t.p[k]), r2(E.thuMuaQk(t)[k]), t.note || ''], 18); mg(rr, 4, 5); });
    const tot = row(['Tổng', `${slips.length} phiếu`, r2(E.sum(slips, t => +t.p[k])), r2(E.sum(slips, t => E.thuMuaQk(t)[k])), ''], 20); mg(tot, 4, 5);
    for (let rr = h; rr <= tot; rr++) for (let c = 0; c < NC; c++) {
      const head = rr < first, isT = rr === tot;
      sty(rr, c, Object.assign({}, BOX, head || c === 0 ? CEN : {}, !head && (c === 2 || c === 3) ? { numFmt: NF, alignment: { horizontal: 'right', vertical: 'center' } } : {}, { font: { bold: head || isT } }));
    }
    row(); row();
    r = row(['LẬP BIỂU', '', '', 'QUẢN ĐỐC NHÀ MÁY'], 20); mg(r, 0, 1); mg(r, 3, 5); bc(r, 0, { font: { sz: 13 } }); bc(r, 3, { font: { sz: 13 } });
    row(); row(); row(); row();
    r = row(['P. QUẢN LÝ CHẤT LƯỢNG', '', '', 'PHÒNG QLĐT & XD'], 20); mg(r, 0, 1); mg(r, 3, 5); bc(r, 0, { font: { sz: 13 } }); bc(r, 3, { font: { sz: 13 } });
    return formSheet(rows, merges, st, NC, [12, 26, 16, 16, 14, 10]);
  }
  // Tổng hợp năm mủ thu mua: mỗi tháng một dòng — mủ đông tạp, mủ nước (nguyên liệu, quy khô kg); key = năm (YYYY)
  function thuMuaYearSheet(D, year) {
    const F = (root.Factories && root.Factories.cur) || {}, R = F.fgReq || {}, unit = R.short || 'NMCB CAO SU ' + (F.name || '').toUpperCase();
    const pids = [...new Set((D.latex_trips || []).filter(t => E.isThuMua(t) && String(t.period).startsWith(year + '-')).map(t => t.period))].sort();
    const KS = ['t', 'n'], lbl = k => E.THUMUA_KEYS.find(x => x[0] === k)[1];
    const NC = 1 + 2 * KS.length, { rows, merges, st, row, mg, sty } = formBuilder();
    const B = { bold: true }, CEN = { alignment: { horizontal: 'center', vertical: 'center', wrapText: true } }, r2 = x => Math.round(x * 100) / 100;
    let r = row(['CÔNG TY TNHH MTV CAO SU CHƯ SÊ', '', 'CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM']); mg(r, 0, 1); mg(r, 2, NC - 1); sty(r, 0, Object.assign({ font: B }, CEN)); sty(r, 2, Object.assign({ font: B }, CEN));
    r = row([unit, '', 'Độc lập - Tự do - Hạnh phúc']); mg(r, 0, 1); mg(r, 2, NC - 1); sty(r, 0, Object.assign({ font: B }, CEN)); sty(r, 2, Object.assign({ font: B }, CEN));
    row();
    r = row([`BẢNG TỔNG HỢP MỦ THU MUA (MỦ TIỂU ĐIỀN) NĂM ${year}`], 22); mg(r, 0, NC - 1); sty(r, 0, Object.assign({ font: { bold: true, sz: 15 } }, CEN));
    r = row(Array(NC - 1).fill('').concat(['ĐVT:Kg'])); sty(r, NC - 1, { font: { bold: true, italic: true }, alignment: { horizontal: 'right' } });
    const h = row(['Tháng'].concat(...KS.map(k => [lbl(k), ''])), 20);
    row([''].concat(...KS.map(() => ['Nguyên liệu', 'Quy khô'])), 20);
    mg(h, 0, 0, h + 1); KS.forEach((k, i) => mg(h, 1 + 2 * i, 2 + 2 * i));
    const first = rows.length, tot = {};
    pids.forEach(pid => {
      const days = E.thuMuaDays(D, pid), v = [].concat(...KS.map(k => [E.sum(days, d => d[k].kg), E.sum(days, d => d[k].qk)]));
      v.forEach((x, i) => { tot[i] = (tot[i] || 0) + x; });
      row([`Tháng ${+pid.slice(5)}/${year}`].concat(v.map(r2)), 18);
    });
    const tr = row(['Tổng'].concat(Array.from({ length: 2 * KS.length }, (_, i) => r2(tot[i] || 0))), 20);
    const T2 = { style: 'thin' }, BOX = { border: { top: T2, bottom: T2, left: T2, right: T2 } };
    for (let rr = h; rr <= tr; rr++) for (let c = 0; c < NC; c++) {
      const head = rr < first;
      sty(rr, c, Object.assign({}, BOX, head || c === 0 ? CEN : { numFmt: '#,##0.00', alignment: { horizontal: 'right', vertical: 'center' } }, { font: { bold: head || rr === tr } }));
    }
    return formSheet(rows, merges, st, NC, [18].concat(Array(2 * KS.length).fill(16)));
  }

  const thuMuaAoa = k => (D, pid) => X().utils.sheet_to_json(thuMuaSheet(D, pid, k), { header: 1, defval: '' });
  // Danh sách phiếu thu mua của tháng
  function thuMuaSlipsAoa(D, pid) {
    const aoa = [['Mã phiếu', 'Ngày', 'Hộ tiểu điền'].concat(...E.THUMUA_KEYS.map(([, l]) => [l + ' (kg)', 'DRC ' + l.toLowerCase() + ' (%)', 'Quy khô ' + l.toLowerCase() + ' (kg)']), ['Ghi chú'])];
    (D.latex_trips || []).filter(t => E.isThuMua(t) && t.period === pid).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).forEach(t => {
      const q = E.thuMuaQk(t);
      aoa.push([t.id, t.date, t.holder].concat(...E.THUMUA_KEYS.map(([k]) => [+(t.p || {})[k] || 0, (t.drc || {})[k] || '', Math.round(q[k] * 100) / 100]), [t.note || '']));
    });
    return aoa;
  }
  const drvFormAoa = (D, pid) => X().utils.sheet_to_json(drvFormSheet(D, pid), { header: 1, defval: '' });
  // Thành Công: Biên bản đối chiếu mủ nguyên liệu và mủ thành phẩm (mẫu in của nhà máy; người đối chiếu khai báo ở factories.js › fgReq.bbPeople)
  function bbSheet(D, pid) {
    const F = (root.Factories && root.Factories.cur) || {}, R = F.fgReq || {}, S = E.bbSummary(D, pid);
    const [y, m] = pid.split('-'), NC = 11, COLS = E.BB_COLS, L = E.BB_LINES.length;
    const { rows, merges, st, row, mg, sty } = formBuilder();
    const B = { bold: true }, CEN = { alignment: { horizontal: 'center', vertical: 'center', wrapText: true } }, RED = 'FFC00000', GREEN = 'FF00B050';
    const bc = (r, c, s) => sty(r, c, Object.assign({ font: B }, CEN, s || {}));
    let r = row(['TẬP ĐOÀN CN CAO SU VIỆT NAM', '', '', '', '', '', 'CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM']); mg(r, 0, 4); mg(r, 6, 10); bc(r, 0); bc(r, 6);
    r = row(['CÔNG TY TNHH MTV CAO SU CHƯ SÊ', '', '', '', '', '', 'Độc Lập- Tự Do- Hạnh Phúc']); mg(r, 0, 4); mg(r, 6, 10);
    bc(r, 0, { font: { bold: true, underline: true } }); bc(r, 6, { font: { bold: true, underline: true } });
    row();
    r = row(['BIÊN BẢN ĐỐI CHIẾU'], 20); mg(r, 0, NC - 1); bc(r, 0);
    r = row(['MŨ NGUYÊN LIỆU VÀ MŨ THÀNH PHẨM'], 20); mg(r, 0, NC - 1); bc(r, 0);
    row();
    r = row([`Hôm nay ngày ${E.daysIn(pid)} tháng ${+m} năm ${y}`]); mg(r, 0, 4);
    (R.bbPeople || [['', ''], ['', '']]).forEach(([name, title]) => { r = row([`Ông : ${name}`, '', '', title]); mg(r, 0, 2); mg(r, 3, 6); });
    r = row([`Cùng tiến hành xác định khối lượng mủ nguyên liệu và thành phẩm tháng ${+m} năm ${y} như sau:`]); mg(r, 0, NC - 1);
    // Bảng
    const T = { style: 'thin' }, DOT = { style: 'dotted' };
    const h0 = row([`THÁNG ${+m}/${y}`].concat(Array(NC - 2).fill(''), ['ĐVT: Tấn']), 20); mg(h0, 0, NC - 2);
    const h1 = row(['Chủng loại'].concat(COLS.slice(0, 3).map(c => c[1]), ['SL chế biến', '', ''], COLS.slice(3 + L).map(c => c[1]), ['Ghi chú']), 22);
    const h2 = row(['', '', '', ''].concat(E.BB_LINES.map(l => l[1])), 34);
    [0, 1, 2, 3].concat([7, 8, 9, 10]).forEach(c => mg(h1, c, c, h2)); mg(h1, 4, 6);
    for (let rr = h0; rr <= h2; rr++) for (let c = 0; c < NC; c++) sty(rr, c, Object.assign({ border: { top: T, bottom: T, left: T, right: T } }, CEN, { font: rr === h0 ? {} : {} }));
    const NF = '#,##0.000', NF5 = '#,##0.000##';
    const val = (x, k, rw) => (rw.head || x == null || Math.abs(+x) < 1e-9 || (k === 'cl' && rw.parent === 'DT' && rw.lvl === 3) ? '' : Math.round(x * 1e5) / 1e5);
    const first = rows.length;
    S.rows.forEach(rw => {
      const rr = row([rw.lvl === 0 ? rw.label : rw.label].concat(COLS.map(([k]) => val(rw[k], k, rw)), [rw.note || '']), rw.lvl === 0 ? 18 : undefined);
      const red = rw.lvl <= 2 && rw.id !== 'CTY', green = rw.id === 'CTY', bold = rw.lvl <= 2 || (rw.parent === 'NUOC' && !rw.raw);
      const color = green ? GREEN : red && (rw.lvl < 2 || rw.raw || rw.head) ? RED : null;
      sty(rr, 0, { font: Object.assign({ bold }, color ? { color: { rgb: color } } : {}) });
      COLS.forEach(([k], j) => {
        const c = j + 1, isCl = k === 'cl', valColor = green ? GREEN : rw.id === 'TM' || (isCl && rw.lvl <= 1) ? RED : null;
        sty(rr, c, { numFmt: k === 'chua' ? NF5 : NF, alignment: { horizontal: 'right' }, font: Object.assign({ bold: bold || isCl }, valColor ? { color: { rgb: valColor } } : {}) });
      });
    });
    const tot = row(['TỔNG'].concat(COLS.map(([k]) => val(S.total[k], k, {})), ['']), 20);
    sty(tot, 0, { font: { bold: true, sz: 13 } }); COLS.forEach(([k], j) => sty(tot, j + 1, { numFmt: k === 'chua' ? NF5 : NF, font: B, alignment: { horizontal: 'right' } }));
    // Khung: dọc nét liền; ngang nét chấm giữa các dòng, nét liền trên dòng tổng
    for (let rr = first; rr <= tot; rr++) for (let c = 0; c < NC; c++) sty(rr, c, { border: { left: T, right: T, top: rr === first || rr === tot ? T : DOT, bottom: rr === tot ? T : DOT } });
    row();
    r = row(['', 'Nhà máy chế biến', '', '', '', '', '', 'Phòng QLCL']); mg(r, 1, 3); mg(r, 7, 9); bc(r, 1); bc(r, 7);
    const ws = formSheet(rows, merges, st, NC, [20, 12, 13, 12, 11, 11, 11, 10, 12, 10, 18]);
    ws['!margins'] = { left: 0.3, right: 0.2, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 };
    return ws;
  }
  const bbAoa = (D, pid) => X().utils.sheet_to_json(bbSheet(D, pid), { header: 1, defval: '' });
  // Sản lượng khai thác & chế biến tháng (như bảng Excel của nhà máy)
  function kcsAoa(D, pid) {
    const S = E.fgSummary(D, pid);
    const [y, m] = pid.split('-');
    const v = x => (Math.abs(+x || 0) < 1e-9 ? '-' : Math.round(x * 1000) / 1000);
    const aoa = [['CÔNG TY TNHH MTV CAO SU CHƯ SÊ'], ['NHÀ MÁY CBCS ' + (root.Factories ? root.Factories.upper(root.Factories.cur.name) : 'CHƯ SÊ')], [`SẢN LƯỢNG KHAI THÁC & CHẾ BIẾN NĂM ${y}`], [`Tháng ${m}.${y}`, '', '', '', '', '', '', 'ĐVT: Tấn'],
      ['Chủng loại'].concat(E.FG_SUM_COLS.map(c => c[1]), ['Ghi chú'])];
    S.rows.forEach(r => aoa.push([(r.lvl === 3 ? '    ' : r.lvl === 2 ? '  ' : '') + r.label].concat(E.FG_SUM_COLS.map(([k]) => v(r[k])), [r.note || ''])));
    aoa.push(['TỔNG'].concat(E.FG_SUM_COLS.map(([k]) => v(S.total[k])), ['']));
    return aoa;
  }
  const ST = { dang_lam: 'Đang làm', tam_nghi: 'Tạm nghỉ', nghi_viec: 'Nghỉ việc', dang_dung: 'Đang dùng', sua_chua: 'Sửa chữa', ngung: 'Ngừng dùng' };
  const empAoa = D => [['Mã NV', 'Họ và tên', 'Giới tính', root.Factories ? root.Factories.mstLabel() : 'Mã số thuế', 'Số tài khoản', 'Ngân hàng', 'Bộ phận', 'Tổ', 'Chức danh', 'Trạng thái', 'Ngày bắt đầu', 'Ngày kết thúc']]
    .concat((D.employees || []).slice().sort((a, b) => a.id.localeCompare(b.id)).map(e => [e.id, e.name, E.GENDERS[e.gender] || '', e.mst, e.bankAcc || '', e.bank || '', E.DEPTS[e.dept] || e.dept, ((D.teams || []).find(t => t.id === e.team) || {}).name || e.team, e.title, ST[e.status] || e.status, e.start, e.end]));
  const teamAoa = D => [['Mã tổ', 'Tên tổ', 'Bộ phận', 'Số nhân viên']].concat((D.teams || []).map(t => [t.id, t.name, E.DEPTS[t.dept] || t.dept, (D.employees || []).filter(e => e.team === t.id).length]));
  const driverAoa = D => [['Mã', 'Mã NV', 'Lái xe', 'Xe gợi ý', 'Trạng thái']]
    .concat((D.drivers || []).map(d => [d.id, d.emp, ((D.employees || []).find(e => e.id === d.emp) || {}).name || '', ((D.vehicles || []).find(v => v.id === d.vehicle) || {}).plate || '', ST[d.status] || d.status]));
  const vehicleAoa = D => [['Biển số', 'Loại xe', 'Trạng thái']].concat((D.vehicles || []).map(v => [v.plate, v.type, ST[v.status] || v.status]));
  const regionAoa = D => [['Mã', 'Khu vực', 'Trạng thái']].concat((D.regions || []).map(r => [r.id, r.name, ST[r.status] || r.status]));
  const areaAoa = D => [['Mã', 'Đội', 'Khu vực', 'Trạng thái']].concat((D.areas || []).map(a => [a.id, a.name, ((D.regions || []).find(r => r.id === a.region) || {}).name || '', ST[a.status] || a.status]));
  // Tổng tháng theo lái xe: số nhà máy đã xác nhận
  // Tổng tháng theo lái xe (như mẫu): Theo phiếu đội (kg, quy khô = kg tại đội × DRC) · Phiếu cân nhà máy · Chênh lệch (nhà máy − đội)
  // Mủ nước theo phiếu đội: Thành Công tách loại 1 / loại 2 (E.TM_WATER)
  // Thành Công (confirmDb): phiếu cân nhà máy thêm cột mủ nước tươi đông bồn
  const TM_DB = !!((root.Factories && root.Factories.cur) || {}).confirmDb;
  const TM_COLS = E.TM_WATER.map(c => c[0]).concat(['doiTap', 'qkDoiTap', 'qkDoi', 'nuoc'], TM_DB ? ['nuocDB'] : [], ['tap', 'clNuoc', 'clTap']);
  const TM_DOI = E.TM_WATER.length + 3, TM_NM = TM_DB ? 3 : 2;
  // key: tháng (YYYY-MM) = tổng tháng; ngày (YYYY-MM-DD) = tổng ngày — cùng bố cục
  function tripMonthAoa(D, key) {
    const emp = idx(D, 'employees', e => e.name);
    const S = Object.values(E.driverMonth(D, key.slice(0, 7), key.length > 7 ? key : null)).sort((a, b) => (emp[a.emp] || '').localeCompare(emp[b.emp] || '', 'vi'));
    const r = x => Math.round(x * 1000) / 1000;
    return [['Lái xe', 'Theo phiếu đội'].concat(Array(TM_DOI - 1).fill(''), ['Phiếu cân nhà máy'], Array(TM_NM - 1).fill(''), ['Chênh lệch', '']),
      [''].concat(E.TM_WATER.map(c => c[1]), ['Mủ đông(tạp, đông, dây)', 'Quy khô mủ đông(tạp, đông, dây)', 'Tổng quy khô', 'Mủ nước'], TM_DB ? ['Mủ nước tươi ĐB'] : [], ['Mủ đông', 'Mủ nước', 'Mủ đông'])]
      .concat(S.map(p => [emp[p.emp] || p.emp].concat(TM_COLS.map(k => p[k]))), [['Tổng'].concat(TM_COLS.map(k => r(E.sum(S, p => p[k]))))]);
  }
  function tripMonthSheet(D, key) {
    const XL = X(), aoa = tripMonthAoa(D, key), ws = XL.utils.aoa_to_sheet(aoa);
    const n = TM_COLS.length;
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 1, c: 0 } }, { s: { r: 0, c: 1 }, e: { r: 0, c: TM_DOI } }, { s: { r: 0, c: TM_DOI + 1 }, e: { r: 0, c: TM_DOI + TM_NM } }, { s: { r: 0, c: TM_DOI + TM_NM + 1 }, e: { r: 0, c: TM_DOI + TM_NM + 2 } }];
    for (let r = 2; r < aoa.length; r++) for (let c = 1; c <= n; c++) { const cell = ws[XL.utils.encode_cell({ r, c })]; if (cell && cell.t === 'n') cell.z = '#,##0.0;-#,##0.0;"-"'; }
    ws['!cols'] = [{ wch: 22 }].concat(Array(n).fill({ wch: 14 }));
    return ws;
  }
  // Giao nhận ngày: mỗi dòng ngày × đội × KV — kg tại đội, kg nhà máy nhận, DRC, quy khô theo 3 cột như màn hình (nước · tạp/chén + đông khối + dây · NL)
  function tripDayAoa(D, pid) {
    const team = idx(D, 'areas', a => a.name), kv = idx(D, 'regions', r => r.name), r3 = x => Math.round(x * 1000) / 1000;
    // Cột một loại mủ giữ tên cũ (Nước, Tạp/chén…); cột gộp dùng tên gộp
    const QC = E.QK_COLS.map(([id, ks, l]) => [id, ks, ks.length === 1 ? E.KG_LABEL[ks[0]] : l]);
    const aoa = [['Ngày', 'Đội', 'KV', 'Số phiếu'].concat(...QC.map(([, , l]) => [`${l} · tại đội (kg)`, `${l} · NM nhận (kg)`, `${l} · DRC %`, `${l} · quy khô (kg)`]), ['Tổng quy khô (kg)'])];
    [...new Set((D.latex_trips || []).filter(t => t.period === pid && t.confirm).map(t => t.date))].sort().forEach(date => E.dayTable(D, date).rows.forEach(rw =>
      aoa.push([date, rw.areas.map(a => team[a] || a).join(' + '), kv[rw.region] || rw.region, rw.trips.length].concat(...QC.map(([, ks]) => { const c = E.qkCol(rw, ks); return ks.length === 1 ? [rw.doi[ks[0]], rw.nm[ks[0]], rw.drc[ks[0]] == null ? '' : rw.drc[ks[0]], r3(rw.qk[ks[0]])] : [r3(c.doi), r3(c.nm), c.drc == null ? '' : Math.round(c.drc * 100) / 100, r3(c.qk)]; }), [r3(rw.qkAll)]))));
    return aoa;
  }
  const codeAoa = D => [['Mã công', 'Ý nghĩa', 'Nhóm']].concat(Object.values(E.codesOf(D)).map(c => [c.id, c.label, E.CODE_GROUPS[c.group] || c.group]),
    [[], ['Ngày lễ', 'Tên ngày lễ', 'Hệ số nhân']], ...(D.periods || []).slice().sort((a, b) => a.id.localeCompare(b.id)).map(p => E.holidayList(p).map(h => [`${String(h.day).padStart(2, '0')}/${p.id.slice(5)}/${p.id.slice(0, 4)}`, h.name, h.rate])));
  function slipsAoa(D, pid) {
    const aoa = [['Mã phiếu', 'Ngày', 'Đơn vị', 'Dây chuyền', 'Loại mủ', 'Pallet', 'Số bánh', 'Khối lượng (t)', 'Chất lượng', 'Ghi chú']];
    (D.fg_slips || []).filter(s => s.period === pid).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).forEach(s => s.rows.forEach(r => {
      const def = E.SLIP_ROWS.find(x => x.id === r.row) || {};
      aoa.push([s.id, s.date, E.FG_ZONES[s.zone], E.SLIP_LINES[s.line] || '', def.label || r.row, r.pallet === 'go' ? 'Gỗ' : r.pallet === 'sat' ? 'Sắt' : '', r.banh, r.qty, r.quality, r.note]);
    }));
    return aoa;
  }
  const KINDS = {
    trips: { name: 'Phieu giao nhan', aoa: tripsAoa },
    tripTeams: { name: 'Phieu theo KV', aoa: tripTeamsAoa },
    tripDay: { name: 'Giao nhan ngay', aoa: tripDayAoa },
    tripMonth: { name: 'Tong thang lai xe', aoa: tripMonthAoa, ws: tripMonthSheet },
    // Thành Công: bảng tổng hợp mủ của lái xe theo mẫu in (sheet đầu của file Tổng tháng)
    tmTap: { name: 'Thu mua mu dong tap', aoa: thuMuaAoa('t'), ws: (D, pid) => thuMuaSheet(D, pid, 't'), factory: 'thuMua' },
    tmNuoc: { name: 'Thu mua mu nuoc', aoa: thuMuaAoa('n'), ws: (D, pid) => thuMuaSheet(D, pid, 'n'), factory: 'thuMua' },
    tmSlips: { name: 'Phieu thu mua', aoa: thuMuaSlipsAoa, factory: 'thuMua' },
    // Tổng hợp năm (gọi với năm YYYY thay cho tháng): mủ thu mua theo tháng; mủ lái xe theo lái xe và theo đội (mẫu in)
    tmYear: { name: 'Thu mua nam', aoa: (D, y) => X().utils.sheet_to_json(thuMuaYearSheet(D, y), { header: 1, defval: '' }), ws: thuMuaYearSheet, factory: 'thuMua', byYear: true },
    drvYear: { name: 'Tong hop nam lai xe', aoa: (D, y) => X().utils.sheet_to_json(drvFormSheet(D, y), { header: 1, defval: '' }), ws: (D, y) => drvFormSheet(D, y), factory: 'fgReq', byYear: true },
    drvYearTeam: { name: 'Tong hop nam doi', aoa: (D, y) => X().utils.sheet_to_json(drvFormSheet(D, y, 'team'), { header: 1, defval: '' }), ws: (D, y) => drvFormSheet(D, y, 'team'), factory: 'teamMonth', byYear: true },
    drvForm: { name: 'Bang tong hop lai xe', aoa: drvFormAoa, ws: drvFormSheet, factory: 'fgReq' },
    drvTeam: { name: 'Bang tong hop doi', aoa: (D, pid) => X().utils.sheet_to_json(drvFormSheet(D, pid, 'team'), { header: 1, defval: '' }), ws: (D, pid) => drvFormSheet(D, pid, 'team'), factory: 'teamMonth' },
    // Tổng ngày theo lái xe (cùng bố cục tổng tháng): gọi với ngày YYYY-MM-DD thay cho tháng
    tripDayTotal: { name: 'Tong ngay lai xe', aoa: tripMonthAoa, ws: tripMonthSheet, byDate: true },
    // Nhà máy bật tripSheet (Chư Sê, Thành Công): bảng giao nhận theo mẫu Excel của NM Thành Công
    tripTC: { name: 'Bang giao nhan', aoa: tripTcAoa, ws: tripTcSheet, factory: 'tripSheet' },
    dd: { name: 'To danh dong', aoa: crewAoa('dd') },
    ddMonth: { name: 'Danh dong thang', aoa: crewTotalsAoa('dd') },
    ck: { name: 'CKCD NT', aoa: crewAoa('ck') },
    ckMonth: { name: 'CKCD NT thang', aoa: crewTotalsAoa('ck') },
    nm: { name: 'Che bien', aoa: crewAoa('nm') },
    nmMonth: { name: 'Che bien thang', aoa: crewTotalsAoa('nm') },
    ct: { name: 'Cha thung', aoa: crewAoa('ct') },
    ctMonth: { name: 'Cha thung thang', aoa: crewTotalsAoa('ct') },
    cu: { name: 'Can u', aoa: crewAoa('cu') },
    cuMonth: { name: 'Can u thang', aoa: crewMonthAoa('cu') },
    xe: { name: 'Xe nang', aoa: crewAoa('xe') },
    xeMonth: { name: 'Xe nang thang', aoa: crewMonthAoa('xe') },
    tsc: { name: 'TC To san xuat', aoa: crewAoa('tsc') }, tscMonth: { name: 'TC To san xuat thang', aoa: crewTotalsAoa('tsc') },
    // Thành Công: công giao nhận vật tư của lái xe
    vt: { name: 'Giao nhan vat tu', aoa: crewAoa('vt'), factory: 'fgReq' }, vtMonth: { name: 'Giao nhan vat tu thang', aoa: crewTotalsAoa('vt'), factory: 'fgReq' },
    slips: { name: 'Phieu nhap kho', aoa: slipsAoa },
    // Thành Công: bảng chấm công mẫu 01a-LĐTL, mỗi bộ phận một sheet (đứng đầu file Chấm công)
    bcc: { name: 'BCC', sheets: bccSheets, factory: 'fgReq' },
    attendance: { name: 'Cham cong', aoa: attAoa('days') },
    sang: { name: 'An ca sang', aoa: attAoa('sang') },
    // Thành Công: biên bản đối chiếu mủ nguyên liệu và thành phẩm (mẫu in); Chư Sê: bảng SL khai thác & chế biến
    kcs: E.BB ? { name: 'Bien ban doi chieu', aoa: bbAoa, ws: bbSheet } : { name: 'SL khai thac che bien', aoa: kcsAoa },
    form2: { name: 'Tong hop nhap kho', aoa: form2Aoa },
    // Nhà máy khai báo fgReq (Thành Công): giấy đề nghị nhập kho theo mẫu in
    fgReq: { name: 'Giay de nghi nhap kho', aoa: fgReqAoa, ws: fgReqSheet, factory: 'fgReq' },
    // Thành Công: giấy đề nghị nhập kho từng ngày (mỗi ngày có phiếu một sheet) và lũy kế năm đến hết tháng đang chọn
    fgDays: { name: 'Nhap kho tung ngay', sheets: (D, pid) => { const ds = [...new Set((D.fg_slips || []).filter(s => s.period === pid).map(s => s.date))].sort(); return ds.length ? ds.map(d => ['Ngay ' + d.slice(8) + '-' + d.slice(5, 7), fgReqSheet(D, d)]) : [['Chua co phieu', X().utils.aoa_to_sheet([['Tháng ' + pid.slice(5) + '/' + pid.slice(0, 4) + ' chưa có phiếu nhập kho thành phẩm']])]]; }, factory: 'fgReq', byDate: true },
    fgYtd: { name: 'Luy ke nam', aoa: (D, pid) => X().utils.sheet_to_json(fgReqSheet(D, pid, { ytd: true }), { header: 1, defval: '' }), ws: (D, pid) => fgReqSheet(D, pid, { ytd: true }), factory: 'fgReq', byDate: true },
    employees: { name: 'Nhan vien', aoa: empAoa, common: true },
    teams: { name: 'To', aoa: teamAoa, common: true },
    drivers: { name: 'Lai xe', aoa: driverAoa, common: true },
    vehicles: { name: 'Xe', aoa: vehicleAoa, common: true },
    regions: { name: 'Khu vuc', aoa: regionAoa, common: true },
    areas: { name: 'Doi', aoa: areaAoa, common: true },
    codes: { name: 'Ma cong', aoa: codeAoa, common: true },
  };
  // Nhóm sheet theo từng màn hình; "all" = toàn bộ dữ liệu tháng (không gồm danh mục)
  const GROUP = {
    trips: ['trips', 'tripTeams', 'tripDay', 'tripMonth'], thuMua: ['tmTap', 'tmNuoc', 'tmSlips'], tripMonth: ['drvForm', 'drvTeam', 'tripMonth'], tripYear: ['drvYear', 'drvYearTeam'], ck: ['ck', 'ckMonth'], ct: ['ct', 'ctMonth'], cu: ['cu', 'cuMonth'], xe: ['xe', 'xeMonth'], regionsAreas: ['regions', 'areas'], dd: ['dd', 'ddMonth'], nm: ['nm', 'nmMonth'], tsc: ['tsc', 'tscMonth'], vt: ['vt', 'vtMonth'], attendance: ['bcc', 'attendance', 'sang'], goodsMonth: ['fgReq', 'form2', 'kcs'], fleet: ['drivers', 'vehicles'],
    catalog: ['employees', 'teams', 'drivers', 'vehicles', 'regions', 'areas', 'codes'], all: Object.keys(KINDS).filter(k => !KINDS[k].common && !KINDS[k].byDate && !KINDS[k].byYear && (!KINDS[k].factory || ((root.Factories && root.Factories.cur) || {})[KINDS[k].factory])),
  };
  const GROUP_FILE = { fgDays: 'nhap-kho-tung-ngay', fgYtd: 'nhap-kho-luy-ke-nam', thuMua: 'thu-mua-tieu-dien', tmYear: 'tong-hop-nam-thu-mua', tripYear: 'tong-hop-nam-lai-xe', tripDayTotal: 'tong-ngay-lai-xe', tripTC: 'bang-giao-nhan-mu', tripDay: 'giao-nhan-ngay', tripMonth: 'tong-thang-lai-xe', ct: 'cha-thung', cu: 'can-u', xe: 'xe-nang', ck: 'ckcd-nt', trips: 'phieu-giao-nhan', regionsAreas: 'khu-vuc-doi', dd: 'to-danh-dong', nm: 'che-bien', attendance: 'cham-cong', goodsMonth: 'nhap-kho-thang', fleet: 'lai-xe-va-xe', catalog: 'danh-muc', all: 'nhap-lieu' };
  function workbook(kind, D, pid) {
    const XL = X();
    const wb = XL.utils.book_new();
    const fac = (root.Factories && root.Factories.cur) || {};
    // File tổng tháng lái xe của nhà máy có mẫu in (Thành Công): chỉ mẫu in tháng + mẫu in từng ngày, không có sheet Tong thang lai xe
    const form = kind === 'tripMonth' && fac.fgReq;
    (GROUP[kind] || [kind]).filter(k => (!KINDS[k].factory || fac[KINDS[k].factory]) && !(form && k === 'tripMonth')).forEach(k => {
      // Kind nhiều sheet (bảng chấm công mỗi bộ phận một sheet)
      if (KINDS[k].sheets) { KINDS[k].sheets(D, pid).forEach(([name, w]) => XL.utils.book_append_sheet(wb, w, name)); return; }
      const ws = KINDS[k].ws ? KINDS[k].ws(D, pid) : XL.utils.aoa_to_sheet(KINDS[k].aoa(D, pid));
      if (!ws['!cols']) ws['!cols'] = [{ wch: 14 }, { wch: 24 }].concat(Array(40).fill({ wch: 11 }));
      XL.utils.book_append_sheet(wb, ws, KINDS[k].name);
    });
    // File tổng tháng lái xe: thêm mỗi ngày có phiếu đã xác nhận một sheet tổng ngày (cùng bố cục; có mẫu in thì theo mẫu in);
    // nhà máy bật teamMonth (Thành Công): sau sheet ngày là sheet tổng hợp theo đội của ngày đó (Doi dd-mm)
    if (kind === 'tripMonth') [...new Set((D.latex_trips || []).filter(t => t.period === pid && t.confirm).map(t => t.date))].sort().forEach(date => {
      const tag = date.slice(8) + '-' + date.slice(5, 7);
      XL.utils.book_append_sheet(wb, (form ? drvFormSheet : tripMonthSheet)(D, date), 'Ngay ' + tag);
      if (form && fac.teamMonth) XL.utils.book_append_sheet(wb, drvFormSheet(D, date, 'team'), 'Doi ' + tag);
    });
    return wb;
  }
  function fileName(kind, pid) {
    const base = GROUP_FILE[kind] || KINDS[kind].name.toLowerCase().replace(/\s+/g, '-');
    return KINDS[kind] && KINDS[kind].common || ['fleet', 'catalog', 'regionsAreas'].includes(kind) ? `${base}.xlsx` : `${base}-${pid}.xlsx`;
  }
  // Ghi file bằng xlsx-js-style (cùng lõi SheetJS 0.18.5, ghi được kiểu ô: font, khung, căn lề) nếu đã nạp; không có thì ghi không kiểu
  function download(kind, D, pid) { (root.XLSX_STYLE || X()).writeFile(workbook(kind, D, pid), fileName(kind, pid)); }

  root.Export = { KINDS, workbook, download, fileName };
  if (typeof module !== 'undefined') module.exports = root.Export;
})(typeof window !== 'undefined' ? window : globalThis);

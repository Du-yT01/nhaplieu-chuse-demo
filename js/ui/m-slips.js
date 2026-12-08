/* Nhập kho thành phẩm — nhập theo ngày (phiếu BM 03/CBCS-QT8.0, không ký, không ảnh) và bảng tổng hợp tháng cộng từ phiếu ngày */
(function () {
  'use strict';
  const { E, A, DB, esc, F, Z } = App;
  const ui = App.ui.goods = Object.assign({ tab: 'slips', day: '', zone: '' }, App.ui.goods || {});
  // Đơn vị và loại mủ theo nhà máy (Thành Công có thêm Gia công và SVR5)
  const ZONES = Object.keys(E.SLIP_UNITS);
  const ZCHIP = { cty: '', tm: 'info', ial: 'hol', gc: 'warn' };
  const ZSHORT = E.SLIP_UNITS;
  const PROD_COLS = ['SVR3L', 'SVR5', 'SVR10', 'RSS3', 'NL'].filter(p => E.SLIP_ROWS.some(r => r.product === p));
  const rowDef = id => E.SLIP_ROWS.find(r => r.id === id);
  const slips = () => DB.all('fg_slips').filter(s => s.period === App.pid).sort((a, b) => a.date.localeCompare(b.date) || a.zone.localeCompare(b.zone) || (a.line || '').localeCompare(b.line || ''));
  const slipQty = (s, prod) => E.sum(s.rows || [], r => (!prod || rowDef(r.row).product === prod) ? +r.qty || 0 : 0);
  const slipBanh = s => E.sum(s.rows || [], r => +r.banh || 0);
  // Kết chuyển sang năm sau (Chư Sê): từng dòng loại mủ có số bánh / tấn kết chuyển; trong năm = tổng − kết chuyển
  const KC = () => !!(window.Factories.cur || {}).ketChuyen;
  const slipKc = (s, prod) => E.sum(s.rows || [], r => (!prod || rowDef(r.row).product === prod) ? +r.kcQty || 0 : 0);

  /* ---------- danh sách phiếu ngày ---------- */
  function listView() {
    const all = slips();
    const list = all.filter(s => (!ui.day || +s.date.slice(8) === +ui.day) && (!ui.zone || s.zone === ui.zone));
    const n = E.daysIn(App.pid), hol = (App.period() || {}).holidays || [];
    const canE = App.can('goods.edit');
    const byDay = E.groupBy(all, s => +s.date.slice(8));
    return `
      <div class="toolbar">
        <select data-act="sl-f" data-k="zone" aria-label="Đơn vị">${App.opts(ZONES.map(z => [z, E.SLIP_UNITS[z]]), ui.zone, 'Mọi đơn vị')}</select>
        <span class="grow muted small">${all.length} phiếu · ${F.t(E.sum(all, s => slipQty(s)))} t</span>
        <button class="btn sm" data-act="xlsx" data-kind="slips">↓ Xuất Excel</button>${canE ? '<button class="btn primary" data-act="sl-new">+ Phiếu nhập kho</button>' : ''}</div>
      <div class="card"><div class="days">${Array.from({ length: n }, (_, i) => {
        const d = i + 1, ls = (byDay[d] || []).filter(s => !ui.zone || s.zone === ui.zone);
        return `<button class="day ${hol.includes(d) ? 'hol' : ''} ${ls.length ? '' : 'empty'}" aria-pressed="${+ui.day === d}" data-act="sl-day" data-d="${d}"><span class="d">${String(d).padStart(2, '0')}${ls.length ? ' · ' + ls.length + ' phiếu' : ''}</span><span class="v">${ls.length ? F.t(E.sum(ls, s => slipQty(s))) : '—'}</span></button>`;
      }).join('')}</div>${ui.day ? '<div class="toolbar" style="margin-top:8px"><button class="lnk" data-act="sl-day" data-d="">Xem cả tháng</button></div>' : ''}</div>
      <div class="card flush"><div class="scroll tall sticky" data-sk="slips"><table><thead><tr><th class="sc">Mã phiếu</th><th>Ngày</th><th>TGNK</th><th>Đơn vị</th><th>Dây chuyền</th>
        <th class="r">Số bánh</th>${PROD_COLS.map(p => `<th class="r">${E.FG_PRODUCT_LABEL[p]} (t)</th>`).join('')}<th class="r">Tổng (t)</th>${KC() ? '<th class="r" title="Sản lượng kết chuyển sang năm sau (tính lương ở Bảng lương A1)">Kết chuyển (t)</th>' : ''}</tr></thead><tbody>
        ${list.map(s => `<tr class="click" data-act="sl-open" data-id="${s.id}"><td class="mono small sc">${esc(s.id)}</td><td>${F.dm(s.date)}${hol.includes(+s.date.slice(8)) ? ' <span class="chip hol">Lễ</span>' : ''}</td>
          <td class="small muted">${esc(s.timeFrom || '')}${s.timeTo ? '–' + esc(s.timeTo) : ''}</td><td><span class="chip ${ZCHIP[s.zone]}">${ZSHORT[s.zone]}</span></td><td class="small">${esc(E.SLIP_LINES[s.line] || '—')}</td>
          <td class="r">${F.n(slipBanh(s))}</td>${PROD_COLS.map(p => `<td class="r">${Z(slipQty(s, p), F.t)}</td>`).join('')}<td class="r b">${F.t(slipQty(s))}</td>${KC() ? `<td class="r kc-v">${Z(slipKc(s), F.t)}</td>` : ''}</tr>`).join('')
          || `<tr><td colspan="${7 + PROD_COLS.length + (KC() ? 1 : 0)}"><div class="empty"><b>Chưa có phiếu nhập kho${ui.day ? ' ngày này' : ''}</b>${canE ? 'Bấm “+ Phiếu nhập kho” để nhập theo phiếu giấy BM 03.' : ''}</div></td></tr>`}</tbody>
        ${list.length ? `<tfoot><tr><td class="sc" colspan="5">Tổng · ${list.length} phiếu</td><td class="r">${F.n(E.sum(list, slipBanh))}</td>${PROD_COLS.map(p => `<td class="r">${F.t(E.sum(list, s => slipQty(s, p)))}</td>`).join('')}<td class="r">${F.t(E.sum(list, s => slipQty(s)))}</td>${KC() ? `<td class="r kc-v">${Z(E.sum(list, s => slipKc(s)), F.t)}</td>` : ''}</tr></tfoot>` : ''}
        </table></div></div>`;
  }

  /* ---------- form phiếu (giống phiếu giấy) ---------- */
  function slipBody(s) {
    const ro = !App.can('goods.edit');
    const dis = ro ? ' disabled' : '';
    const byRow = Object.fromEntries((s.rows || []).map(r => [r.row, r]));
    // Cột kết chuyển: hiện sẵn khi phiếu đã có kết chuyển, không thì bấm "＋ Kết chuyển"
    const kc = KC(), kcOn = kc && (s.rows || []).some(r => +r.kcBanh || +r.kcQty);
    const kcHead = kc ? '<th class="r kc-c">Kết chuyển (bánh)</th><th class="r kc-c">Kết chuyển (tấn)</th><th class="r kc-c">Trong năm</th>' : '';
    const form = `<form id="sl-form">
      <div class="toolbar" style="justify-content:space-between"><b>PHIẾU NHẬP KHO THÀNH PHẨM</b><span class="muted small">BM 03/CBCS-QT8.0 ${s.id ? '· <span class="mono">' + esc(s.id) + '</span>' : ''}</span></div>
      <div class="fields">
        <div class="field"><label for="sl-date">Ngày</label><input type="date" id="sl-date" value="${esc(s.date)}" min="${App.pid}-01" max="${App.pid}-${E.daysIn(App.pid)}"${dis}></div>
        <div class="field"><label for="sl-from">TGNK từ</label><input type="time" id="sl-from" value="${esc(s.timeFrom || '')}"${dis}></div>
        <div class="field"><label for="sl-to">đến</label><input type="time" id="sl-to" value="${esc(s.timeTo || '')}"${dis}></div>
        <div class="field"><label for="sl-zone">Đơn vị</label><select id="sl-zone" data-act="sl-zone"${dis}>${App.opts(ZONES.map(z => [z, E.SLIP_UNITS[z]]), s.zone)}</select></div>
        <div class="field"${s.zone === 'cty' ? '' : ' hidden'} id="sl-line-f"><label for="sl-line">Dây chuyền</label><select id="sl-line"${dis}>${App.opts(Object.entries(E.SLIP_LINES), s.line, 'Chọn dây chuyền')}</select></div>
      </div>
      ${kc ? `<div class="toolbar kc-bar"><button type="button" class="btn sm" data-act="sl-kc-toggle" aria-pressed="${kcOn}">${kcOn ? '− Ẩn kết chuyển' : '＋ Kết chuyển'}</button><span class="muted small">Phần sản lượng kết chuyển sang năm sau: nhập số bánh kết chuyển của từng loại mủ, tấn tự quy từ số bánh; phần trong năm = tổng − kết chuyển. Kết chuyển tính riêng ở Bảng lương A1.</span></div>` : ''}
      <div class="scroll"><table class="fg-grid${kcOn ? ' kc-on' : ''}"><thead><tr><th>TT</th><th>Loại mủ</th><th class="r">Số bánh</th><th class="r">Khối lượng (tấn)</th>${kcHead}<th>Chất lượng</th><th>Ghi chú</th></tr></thead><tbody>
      ${E.SLIP_ROWS.map((d, i) => { const r = byRow[d.id] || {};
        return `<tr data-row="${d.id}"><td class="muted">${String(i + 1).padStart(2, '0')}</td><td class="nw">${esc(d.label)}${d.canGo ? ` <select data-f="pallet" aria-label="Loại pallet"${dis}>${App.opts([['sat', 'Sắt'], ['go', 'Gỗ']], r.pallet || 'sat')}</select>` : d.pallet ? ' <span class="muted small">sắt</span>' : ''}</td>
          <td class="r"><input type="number" min="0" step="1" data-f="banh" data-act="sl-banh" value="${r.banh || ''}" style="width:80px" aria-label="${esc(d.label)} số bánh"${dis}></td>
          <td class="r"><input type="number" min="0" step="0.001" data-f="qty" data-act="sl-qty" value="${r.qty || ''}" style="width:96px" aria-label="${esc(d.label)} khối lượng"${dis}><div class="small warnc" data-chk></div></td>
          ${kc ? `<td class="r kc-c"><input type="number" min="0" step="1" data-f="kcBanh" data-act="sl-kcb" value="${r.kcBanh || ''}" style="width:72px" aria-label="${esc(d.label)} số bánh kết chuyển"${dis}></td>
          <td class="r kc-c"><input type="number" min="0" step="0.001" data-f="kcQty" data-act="sl-kcq" value="${r.kcQty || ''}" style="width:88px" aria-label="${esc(d.label)} tấn kết chuyển"${dis}><div class="small warnc" data-kchk></div></td>
          <td class="r kc-c small" data-tn></td>` : ''}
          <td><input type="text" data-f="quality" value="${esc(r.quality || '')}" style="width:76px" aria-label="Chất lượng"${dis}></td>
          <td><input type="text" data-f="note" value="${esc(r.note || '')}" style="width:110px" aria-label="Ghi chú"${dis}></td></tr>`; }).join('')}
      </tbody><tfoot><tr><td></td><td>Tổng</td><td class="r" id="sl-tb">${F.n(slipBanh(s))}</td><td class="r" id="sl-tq">${F.t(slipQty(s))}</td>${kc ? '<td class="r kc-c" id="sl-kb"></td><td class="r kc-c" id="sl-kq"></td><td class="r kc-c small" id="sl-tn"></td>' : ''}<td colspan="2"></td></tr></tfoot></table></div>
      <div class="field"><label for="sl-note">Ghi chú phiếu</label><input type="text" id="sl-note" value="${esc(s.note || '')}"${dis}></div>
    </form>`;
    return form;
  }
  function readSlip(ov, st) {
    const g = s => ov.querySelector(s);
    st.date = g('#sl-date').value; st.timeFrom = g('#sl-from').value; st.timeTo = g('#sl-to').value; st.zone = g('#sl-zone').value; st.line = g('#sl-line').value; st.note = g('#sl-note').value;
    st.rows = [...ov.querySelectorAll('tr[data-row]')].map(tr => { const r = { row: tr.dataset.row }; tr.querySelectorAll('[data-f]').forEach(i => { r[i.dataset.f] = i.value; }); return r; });
    return st;
  }
  function checkRows(ov) {
    let tb = 0, tq = 0, kb = 0, kq = 0;
    ov.querySelectorAll('tr[data-row]').forEach(tr => {
      const d = rowDef(tr.dataset.row);
      const b = +tr.querySelector('[data-f=banh]').value || 0, q = +tr.querySelector('[data-f=qty]').value || 0;
      tb += b; tq += q;
      const exp = b * d.kg / 1000;
      tr.querySelector('[data-chk]').textContent = b && q && Math.abs(exp - q) > d.kg / 1000 + 1e-9 ? `${F.n(b)} bánh × ${F.n(d.kg, d.kg % 1 ? 3 : 0)} kg = ${F.t(exp)} t` : '';
      const ib = tr.querySelector('[data-f=kcBanh]');
      if (ib) {
        const cb = +ib.value || 0, cq = +tr.querySelector('[data-f=kcQty]').value || 0, over = cb > b || cq > q + 1e-9;
        kb += cb; kq += cq;
        tr.querySelector('[data-kchk]').textContent = over ? 'Lớn hơn tổng' : '';
        tr.classList.toggle('kc-row', !!(cb || cq));
        tr.querySelector('[data-tn]').innerHTML = cb || cq ? `${F.n(b - cb)} bánh<div class="muted">${F.t(q - cq)} t</div>` : '';
      }
    });
    if (ov.querySelector('#sl-kb')) { ov.querySelector('#sl-kb').textContent = kb ? F.n(kb) : ''; ov.querySelector('#sl-kq').textContent = kq ? F.t(kq) : ''; ov.querySelector('#sl-tn').innerHTML = kb || kq ? `${F.n(tb - kb)} bánh<div class="muted">${F.t(tq - kq)} t</div>` : ''; }
    ov.querySelector('#sl-tb').textContent = F.n(tb);
    ov.querySelector('#sl-tq').textContent = F.t(tq);
  }
  async function openSlip(s) {
    const st = JSON.parse(JSON.stringify(s));
    const ro = !App.can('goods.edit');
    await App.modal({
      title: s.id ? 'Phiếu nhập kho ' + s.id : 'Phiếu nhập kho mới', size: 'wide', body: slipBody(st),
      actions: ro ? [{ label: 'Đóng', value: null }] : (s.id ? [{ label: 'Xóa phiếu', value: 'del', kind: 'danger' }] : []).concat([{ label: 'Hủy', value: null }, { label: 'Lưu phiếu', value: 'save', kind: 'primary' }]),
      onOpen: ov => { ov._slip = st; checkRows(ov); },
      onAction: async (v, ov) => {
        if (v === 'save') { readSlip(ov, st); const r = await App.run(() => A.saveSlip(st), x => `Đã lưu phiếu ${x.id}`); if (!r) return false; }
        if (v === 'del') { if (!(await App.confirm(`Xóa phiếu ${esc(s.id)}?`, { danger: true, okLabel: 'Xóa' }))) return false; if (!(await App.run(() => A.deleteSlip(s.id), 'Đã xóa phiếu'))) return false; }
      },
    });
  }
  App.on('click', 'sl-new', () => {
    const d = ui.day ? `${App.pid}-${String(ui.day).padStart(2, '0')}` : (new Date().toISOString().slice(0, 7) === App.pid ? new Date().toISOString().slice(0, 10) : `${App.pid}-01`);
    openSlip({ date: d, timeFrom: '07:00', timeTo: '16:30', zone: ui.zone || 'cty', line: 'DC2', rows: [], note: '' });
  });
  App.on('click', 'sl-open', el => openSlip(DB.get('fg_slips', el.dataset.id)));
  App.on('click', 'sl-day', el => { ui.day = el.dataset.d; App.render(); });
  App.on('change', 'sl-f', el => { ui[el.dataset.k] = el.value; App.render(); });
  App.on('change', 'sl-zone', el => { const ov = el.closest('.overlay'); ov.querySelector('#sl-line-f').hidden = el.value !== 'cty'; });
  App.on('input', 'sl-banh', el => {
    const tr = el.closest('tr'), q = tr.querySelector('[data-f=qty]');
    // Khối lượng tự gợi ý từ số bánh cho tới khi người dùng sửa tay
    if (!q.value || q.dataset.auto) { const d = rowDef(tr.dataset.row); q.value = el.value ? String(Math.round(+el.value * d.kg) / 1000) : ''; q.dataset.auto = '1'; }
    checkRows(el.closest('.overlay'));
  });
  App.on('input', 'sl-qty', el => { delete el.dataset.auto; checkRows(el.closest('.overlay')); });
  App.on('click', 'sl-kc-toggle', el => { const t = el.closest('form').querySelector('.fg-grid'), on = !t.classList.contains('kc-on'); t.classList.toggle('kc-on', on); el.setAttribute('aria-pressed', on); el.textContent = on ? '− Ẩn kết chuyển' : '＋ Kết chuyển'; });
  // Tấn kết chuyển tự gợi ý từ số bánh kết chuyển (như khối lượng), sửa tay được
  App.on('input', 'sl-kcb', el => {
    const tr = el.closest('tr'), q = tr.querySelector('[data-f=kcQty]');
    if (!q.value || q.dataset.auto) { const d = rowDef(tr.dataset.row); q.value = el.value ? String(Math.round(+el.value * d.kg) / 1000) : ''; q.dataset.auto = '1'; }
    checkRows(el.closest('.overlay'));
  });
  App.on('input', 'sl-kcq', el => { delete el.dataset.auto; checkRows(el.closest('.overlay')); });
  /* ---------- tổng hợp tháng: cộng các phiếu nhập kho ngày theo đơn vị × quy cách × chủng loại ---------- */
  const PRODS = E.FG_PRODUCTS;
  const ROMAN = ['I', 'II', 'III', 'IV'];
  function monthData(pid) {
    const s = E.slipLines(DB.all('fg_slips').filter(x => x.period === pid));
    const g = {};
    s.lines.forEach(l => { g[`${l.zone}|${l.pack}|${l.product}`] = l.qty; });
    const cell = (z, pk, p) => g[`${z}|${pk}|${p}`] || 0;
    const zone = (z, p) => E.sum(E.FG_PACKS, pk => cell(z, pk.id, p));
    return { cell, zone, vang: s.vang, total: E.sum(s.lines, l => l.qty) };
  }
  App.goodsMonthCard = () => {
    const d = monthData(App.pid), n = slips().length;
    const n3 = x => (Math.abs(x) < 1e-9 ? '<span class="zero">—</span>' : F.t(x));
    let rows = '';
    ZONES.forEach((z, i) => {
      rows += `<tr class="kcs-l0"><td class="sc">${ROMAN[i]}. ${esc(E.FG_ZONES[z])}</td>${PRODS.map(p => `<td class="r">${n3(d.zone(z, p))}</td>`).join('')}<td class="r b">${n3(E.sum(PRODS, p => d.zone(z, p)))}</td></tr>`;
      E.FG_PACKS.forEach(pk => {
        const vals = PRODS.map(p => d.cell(z, pk.id, p));
        if (!E.sum(vals)) return;
        rows += `<tr><td class="sc" style="padding-left:24px">${esc(pk.label)}</td>${vals.map(x => `<td class="r">${n3(x)}</td>`).join('')}<td class="r">${n3(E.sum(vals))}</td></tr>`;
      });
    });
    return `<div class="card flush"><div class="card-h"><div><h3>Tổng hợp nhập kho tháng ${esc(App.plabel())} (tấn)</h3><div class="muted small">Tự cộng từ ${n} phiếu nhập theo ngày${d.vang ? ` · trong đó SVR10 vàng (DC 2 tấn) ${F.t(d.vang)} t` : ''}</div></div>
        <div class="toolbar"><button class="btn sm" data-act="xlsx" data-kind="goodsMonth">↓ Xuất Excel</button>${(window.Factories.cur || {}).fgReq ? `<button class="btn sm" data-act="xlsx" data-kind="fgDays" title="Giấy đề nghị nhập kho mủ thành phẩm từng ngày (mỗi ngày có phiếu một sheet)">↓ Từng ngày</button><button class="btn sm" data-act="xlsx" data-kind="fgYtd" title="Lũy kế từ tháng 01 đến hết tháng ${esc(App.plabel())}">↓ Lũy kế năm</button>` : ''}</div></div>
      ${n ? `<div class="scroll"><table class="kcs small-tbl"><thead><tr><th class="sc">Đơn vị · quy cách</th>${PRODS.map(p => `<th class="r">${E.FG_PRODUCT_LABEL[p]}</th>`).join('')}<th class="r">Cộng</th></tr></thead><tbody>${rows}</tbody>
        <tfoot><tr><td class="sc">Tổng cộng</td>${PRODS.map(p => `<td class="r">${F.t(E.sum(ZONES, z => d.zone(z, p)))}</td>`).join('')}<td class="r">${F.t(d.total)}</td></tr></tfoot></table></div>`
        : '<div class="empty"><b>Tháng này chưa có phiếu nhập theo ngày</b>Nhập ở tab "Nhập theo ngày", bảng này tự cộng lại.</div>'}</div>`;
  };

  App.goodsSlipsView = listView;
})();

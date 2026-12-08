/* Lớp giao diện dùng chung: trạng thái tháng/vai trò, vẽ lại khi dữ liệu đổi, modal, thông báo, xuất file. */
(function (root) {
  'use strict';
  const E = root.Engine, A = root.Actions, DB = root.DB, FAC = root.Factories;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (x, d = 0) => Number(x || 0).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
  const F = {
    n: nf, money: x => nf(Math.round(x || 0)), t: x => nf(x, 3), kg: x => nf(x, 0), cong: x => nf(x, 2), pct: (x, d = 1) => nf(x, d) + '%',
    date: d => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '', dm: d => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '',
    ts: t => t ? `${t.slice(8, 10)}/${t.slice(5, 7)} ${t.slice(11, 16)}` : '',
  };
  const Z = (x, f = F.money) => (Math.abs(+x || 0) < 1e-9 ? '<span class="zero">—</span>' : f(x));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('nhaplieu:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('nhaplieu:' + k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } },
  };

  const App = {
    E, A, DB, esc, F, Z, modules: [], mod: {}, pid: null, cur: null, ui: {}, handlers: { click: {}, change: {}, input: {}, submit: {} },
    _memo: { v: -1 },
  };

  /* ---------- dữ liệu tính sẵn theo phiên bản DB ---------- */
  function memo() { if (App._memo.v !== DB.version) App._memo = { v: DB.version, res: {}, val: {}, D: null }; return App._memo; }
  App.D = () => { const m = memo(); return m.D || (m.D = DB.snapshot()); };
  App.validation = pid => {
    const m = memo(); pid = pid || App.pid;
    if (!m.val[pid]) m.val[pid] = App.period(pid) ? E.validate(App.D(), pid) : [];
    return m.val[pid];
  };
  App.period = pid => DB.get('periods', pid || App.pid);
  App.can = perm => A.can(perm) && !!App.period();
  App.emp = id => DB.get('employees', id) || { id, name: id || '' };
  App.empName = id => App.emp(id).name;
  App.plabel = pid => A.plabel(pid || App.pid);
  App.dis = perm => (App.can(perm) ? '' : ' disabled');

  /* ---------- đăng ký phân hệ, sự kiện ---------- */
  App.register = m => { App.modules.push(m); App.mod[m.key] = m; };
  App.on = (type, act, fn) => { App.handlers[type][act] = fn; };
  function dispatch(type, e) {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const fn = App.handlers[type][act];
    if (!fn) return;
    if (type === 'submit' || (type === 'click' && el.tagName === 'A')) e.preventDefault();
    fn(el, e);
  }
  ['click', 'change', 'input'].forEach(t => document.addEventListener(t, e => dispatch(t, e)));
  document.addEventListener('submit', e => { if (e.target.dataset.act) { e.preventDefault(); dispatch('submit', e); } });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { const o = document.querySelector('.overlay:last-of-type, .drawer'); if (o && o._close) o._close(null); }
  });

  App.run = async (fn, ok) => {
    try {
      const r = await fn();
      if (ok) App.toast(typeof ok === 'function' ? ok(r) : ok);
      return r === undefined ? true : r;
    } catch (e) {
      if (e && e.isAction) {
        App.toast(e.message, 'bad');
        if (e.details && e.details.length) App.showIssues(e.message, e.details);
      } else { console.error(e); App.toast('Lỗi không mong muốn: ' + (e && e.message), 'bad'); }
      return false;
    }
  };

  /* ---------- thông báo, modal, drawer ---------- */
  App.toast = (msg, kind) => {
    const box = document.getElementById('toasts');
    const t = document.createElement('div');
    t.className = 'toast' + (kind ? ' ' + kind : '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), kind === 'bad' ? 5200 : 2400);
  };
  App.modal = ({ title, body, size = '', actions = [{ label: 'Đóng', value: null }], onOpen, onAction }) => new Promise(resolve => {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-h"><h3>${esc(title)}</h3><button class="btn ghost sm" data-mclose aria-label="Đóng">✕</button></div>
      <div class="modal-b">${body}</div>${actions.length ? `<div class="modal-f">${actions.map((a, i) => `<button class="btn ${a.kind || ''}" data-mi="${i}">${esc(a.label)}</button>`).join('')}</div>` : ''}</div>`;
    const close = v => { ov.remove(); resolve(v); };
    ov._close = close;
    ov.addEventListener('click', async e => {
      if (e.target === ov || e.target.closest('[data-mclose]')) return close(null);
      const b = e.target.closest('[data-mi]');
      if (!b) return;
      const a = actions[+b.dataset.mi];
      if (onAction) { b.disabled = true; const keep = await onAction(a.value, ov); b.disabled = false; if (keep === false) return; }
      close(a.value);
    });
    document.body.appendChild(ov);
    if (onOpen) onOpen(ov);
    const f = ov.querySelector('input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea, .modal-f .btn.primary');
    if (f) f.focus();
  });
  App.confirm = (msg, { okLabel = 'Đồng ý', danger = false, title = 'Xác nhận' } = {}) =>
    App.modal({ title, size: 'narrow', body: `<p>${msg}</p>`, actions: [{ label: 'Hủy', value: false }, { label: okLabel, value: true, kind: danger ? 'danger' : 'primary' }] }).then(v => !!v);
  // Hỏi một đoạn văn bản (lý do...). Trả về chuỗi hoặc null nếu hủy.
  App.ask = (title, label, opts = {}) => new Promise(resolve => {
    let txt = null;
    App.modal({
      title, size: 'narrow', body: `<div class="field"><label for="ask-v">${esc(label)}</label><textarea id="ask-v">${esc(opts.value || '')}</textarea></div>`,
      actions: [{ label: 'Hủy', value: null }, { label: opts.okLabel || 'Đồng ý', value: 'ok', kind: opts.danger ? 'danger' : 'primary' }],
      onAction: (v, ov) => { if (v === 'ok') { const t = ov.querySelector('#ask-v').value.trim(); if (opts.required !== false && !t) { App.toast('Cần nhập nội dung', 'bad'); return false; } txt = t; } },
    }).then(v => resolve(v === 'ok' ? txt : null));
  });
  App.drawer = (title, body) => {
    document.querySelectorAll('.drawer').forEach(d => d.remove());
    const d = document.createElement('aside');
    d.className = 'drawer';
    d.setAttribute('aria-label', title);
    d.innerHTML = `<div class="modal-h"><h3>${esc(title)}</h3><button class="btn ghost sm" data-dclose aria-label="Đóng">✕</button></div><div class="modal-b">${body}</div>`;
    d._close = () => d.remove();
    d.addEventListener('click', e => { if (e.target.closest('[data-dclose]')) d.remove(); });
    document.body.appendChild(d);
    return d;
  };
  // Form chuẩn: fields [{k, label, type: text|number|select|date|month|textarea|checkbox, opts, value, hint, wide, disabled, step}]
  App.formModal = ({ title, fields, onSave, onDelete, deleteLabel = 'Xóa', size = '', note = '', readonly = false }) => {
    const input = f => {
      const id = 'fm-' + f.k, dis = (readonly || f.disabled) ? ' disabled' : '';
      if (f.type === 'select') return `<select id="${id}" data-k="${f.k}"${dis}>${App.opts(f.opts, f.value, f.empty)}</select>`;
      if (f.type === 'textarea') return `<textarea id="${id}" data-k="${f.k}"${dis}>${esc(f.value)}</textarea>`;
      if (f.type === 'checkbox') return `<label class="small"><input type="checkbox" id="${id}" data-k="${f.k}"${f.value ? ' checked' : ''}${dis}> ${esc(f.text || '')}</label>`;
      return `<input type="${f.type || 'text'}" id="${id}" data-k="${f.k}" value="${esc(f.value == null ? '' : f.value)}"${f.step ? ` step="${f.step}"` : ''}${f.type === 'number' ? ' inputmode="decimal"' : ''}${dis}>`;
    };
    const body = `${note ? `<div class="note">${note}</div>` : ''}<div class="fields">${fields.map(f => `<div class="field${f.wide ? ' wide' : ''}"><label for="fm-${f.k}">${esc(f.label)}</label>${input(f)}${f.hint ? `<span class="hint">${f.hint}</span>` : ''}</div>`).join('')}</div>`;
    const actions = [{ label: readonly ? 'Đóng' : 'Hủy', value: null }];
    if (onDelete && !readonly) actions.unshift({ label: deleteLabel, value: 'del', kind: 'danger' });
    if (!readonly) actions.push({ label: 'Lưu', value: 'save', kind: 'primary' });
    return App.modal({
      title, body, size, actions,
      onAction: async (v, ov) => {
        if (v === 'save') {
          const vals = {};
          ov.querySelectorAll('[data-k]').forEach(i => { vals[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value; });
          return (await App.run(() => onSave(vals), 'Đã lưu')) ? undefined : false;
        }
        if (v === 'del') {
          if (!(await App.confirm('Xóa bản ghi này? Thao tác không hoàn tác được.', { danger: true, okLabel: 'Xóa' }))) return false;
          return (await App.run(() => onDelete(), 'Đã xóa')) ? undefined : false;
        }
      },
    });
  };
  App.showIssues = (title, list) => App.modal({ title: 'Danh sách kiểm tra', size: 'wide', body: `<p class="b">${esc(title)}</p>${App.issuesHtml(list)}` });
  App.issuesHtml = list => {
    if (!list.length) return '<div class="note ok">Không có lỗi hay cảnh báo.</div>';
    const order = { error: 0, warn: 1, info: 2 };
    return `<div class="issues">${list.slice().sort((a, b) => order[a.level] - order[b.level]).map(i => `<div class="issue ${i.level}"><span class="chip ${i.level === 'error' ? 'bad' : 'warn'}">${i.level === 'error' ? 'Lỗi' : 'Cảnh báo'}</span><span>${esc(i.msg)}</span>${i.module && App.mod[i.module] ? `<button class="lnk" data-act="go" data-key="${i.module}">${esc(App.mod[i.module].short || App.mod[i.module].title)}</button>` : '<span></span>'}</div>`).join('')}</div>`;
  };
  App.download = (name, content, type = 'application/json') => {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  // Đọc ảnh/PDF người dùng chọn hoặc chụp. Ảnh được thu nhỏ (cạnh dài ≤ 1600px, JPEG) để nhẹ khi lưu trong trình duyệt.
  App.readFiles = async (files, max = 1600) => Promise.all([...files].map(f => new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = () => rej(new Error('Không đọc được ' + f.name));
    fr.onload = () => {
      if (!/^image\//.test(f.type) || f.type === 'image/gif') return res({ name: f.name, type: f.type, size: f.size, data: fr.result });
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/jpeg', 0.82);
        res({ name: f.name.replace(/\.\w+$/, '') + '.jpg', type: 'image/jpeg', size: Math.round(data.length * 0.75), data });
      };
      img.onerror = () => res({ name: f.name, type: f.type, size: f.size, data: fr.result });
      img.src = fr.result;
    };
    fr.readAsDataURL(f);
  })));
  // Hiển thị một file đính kèm (ảnh hoặc PDF) trong khung cho sẵn
  App.showAtt = (box, att) => {
    if (!box) return;
    if (!att) { box.innerHTML = '<div class="empty"><b>Chưa có ảnh</b>Chụp hoặc tải ảnh bản giấy để đối chiếu.</div>'; return; }
    if (/^image\//.test(att.type) || /^data:image/.test(att.data)) { box.innerHTML = `<img src="${att.data}" alt="${esc(att.name)}" style="width:100%;border-radius:6px;display:block">`; return; }
    box.innerHTML = '<div class="empty">Đang mở PDF…</div>';
    fetch(att.data).then(r => r.blob()).then(b => {
      const u = URL.createObjectURL(b);
      box.innerHTML = `<iframe src="${u}" title="${esc(att.name)}" style="width:100%;height:70vh;border:0;border-radius:6px;background:#fff"></iframe><div class="toolbar" style="margin-top:6px"><a class="lnk" href="${u}" target="_blank" rel="noopener">Mở ${esc(att.name)} ở thẻ mới</a></div>`;
    });
  };
  // In một trang HTML (khung ẩn) — dùng cho giấy đề nghị nhập kho
  App.printHtml = html => new Promise(resolve => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(f);
    f.onload = () => { setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { App.toast('Trình duyệt chặn in: ' + e.message, 'bad'); } setTimeout(() => { f.remove(); resolve(); }, 1000); }, 200); };
    f.srcdoc = html;
  });
  // key: tháng đang xem; nút có data-pid (vd tổng ngày: YYYY-MM-DD) thì xuất theo khóa đó
  App.exportXlsx = (kind, key) => App.run(() => {
    let D = App.D();
    if (A.ctx.role === 'laixe') D = Object.assign({}, D, { latex_trips: D.latex_trips.filter(t => t.driver === A.ctx.driverEmp) });
    root.Export.download(kind, D, key || App.pid);
  }, 'Đã tạo file Excel');

  /* ---------- tiện ích HTML ---------- */
  App.opts = (list, val, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  App.empOpts = (val, filter = () => true, empty = 'Chọn nhân viên') => App.opts(DB.all('employees').filter(e => filter(e) || e.id === val).sort((a, b) => a.name.localeCompare(b.name, 'vi')).map(e => [e.id, `${e.name} · ${e.id}`]), val, empty);
  App.tabs = (key, list, cur) => `<div class="tabs" role="tablist">${list.map(([k, l]) => `<button role="tab" aria-selected="${k === cur}" data-act="tab" data-key="${key}" data-val="${k}">${esc(l)}</button>`).join('')}</div>`;
  // data-key dạng "phânhệ.trường" → App.ui[phânhệ][trường]
  App.on('click', 'tab', el => {
    const [m, k] = el.dataset.key.split('.');
    if (k) (App.ui[m] = App.ui[m] || {})[k] = el.dataset.val; else App.ui[m] = el.dataset.val;
    App.render();
  });
  App.on('click', 'go', el => { document.querySelectorAll('.overlay,.drawer').forEach(o => o.remove()); App.go(el.dataset.key); });
  App.head = (title, desc, right = '') => `<div class="pane-head"><div><div class="eyebrow">Tháng ${esc(App.plabel())}</div><h2>${esc(title)}</h2>${desc ? `<p class="m-hide">${desc}</p>` : ''}</div><div class="toolbar">${right}</div></div>`
    + (App.period() ? '' : '<div class="banner bad">Chưa chọn tháng.</div>');
  App.issuesFor = key => App.validation().filter(v => v.module === key);
  App.moduleIssueBar = key => {
    if (A.ctx.role === 'laixe') return '';
    const l = App.issuesFor(key);
    if (!l.length) return '';
    const e = l.filter(x => x.level === 'error').length, w = l.length - e;
    return `<div class="banner ${e ? 'bad' : 'warn'}"><span>${e ? `${e} lỗi` : ''}${e && w ? ' · ' : ''}${w ? `${w} cảnh báo` : ''} cần xử lý ở phân hệ này.</span><button class="lnk" data-act="issues-show" data-key="${key}">Xem chi tiết</button></div>`;
  };
  App.on('click', 'issues-show', el => App.showIssues(App.mod[el.dataset.key].title, App.issuesFor(el.dataset.key)));

  /* ---------- khung ---------- */
  App.go = key => { if (!App.visible(App.mod[key])) return; App.cur = key; store.set('mod', key); App.render(); window.scrollTo(0, 0); };
  // Phân hệ ẩn theo nhà máy (Factories: hide, vd Thành Công không có Đánh đông, Chế biến…)
  App.visible = m => !!m && (!m.roles || m.roles.includes(A.ctx.role)) && !((FAC && FAC.cur.hide) || []).includes(m.key);
  // Điện thoại: các phân hệ đổi bảng rộng sang danh sách/thẻ. Đổi khổ màn hình (xoay máy) thì vẽ lại.
  const phoneMQ = window.matchMedia('(max-width: 700px)');
  App.mobile = () => phoneMQ.matches;
  if (phoneMQ.addEventListener) phoneMQ.addEventListener('change', () => App.render());
  function renderTop() {
    const periods = DB.all('periods').sort((a, b) => b.id.localeCompare(a.id));
    const drivers = DB.all('drivers').map(d => [d.emp, App.empName(d.emp)]);
    const role = A.ctx.role, fac = FAC.cur;
    document.getElementById('topbar').innerHTML = `
      <div class="brand"><b class="bl">Nhập liệu sản xuất · ${esc(FAC.full())}</b><b class="bs">${esc(FAC.full())}</b><span>Công ty TNHH MTV Cao su Chư Sê${DB.persistent ? '' : ' · <b class="bad">không lưu được dữ liệu trên trình duyệt này</b>'}</span></div>
      <div class="tb-group"><label for="tb-factory">Nhà máy</label><select id="tb-factory" data-act="factory">${App.opts(FAC.LIST.map(f => [f.id, f.name]), fac.id)}</select></div>
      <div class="tb-group"><label for="tb-period">Tháng</label><select id="tb-period" data-act="period">${App.opts(periods.map(x => [x.id, App.plabel(x.id)]), App.pid)}</select>
        ${A.can('period.create') ? '<button class="btn sm" data-act="period-new" title="Tạo tháng mới">+ Tháng</button>' : ''}</div>
      <div class="tb-group"><label for="tb-role">Vai trò</label><select id="tb-role" data-act="role">${App.opts(Object.entries(A.ROLES), role)}</select>
        ${role === 'laixe' ? `<select id="tb-driver" data-act="driver" aria-label="Lái xe">${App.opts(drivers, A.ctx.driverEmp, 'Chọn lái xe')}</select>` : ''}</div>
      <div class="menu"><button class="btn sm" data-act="menu" aria-haspopup="true" aria-label="Dữ liệu">☰<span class="mt"> Dữ liệu</span></button><div class="menu-pop" id="menu-pop" hidden>
        <button data-act="xlsx-all">Xuất Excel dữ liệu tháng ${esc(App.plabel())}</button><hr>
        <button data-act="backup">Sao lưu dữ liệu (JSON)</button><button data-act="restore">Khôi phục từ file JSON…</button>
        <button data-act="reset">Xóa toàn bộ dữ liệu…</button><hr>
        <button data-act="go" data-key="log">Nhật ký thay đổi</button>
        <button data-act="theme">Đổi giao diện sáng / tối</button></div></div>`;
  }
  function renderRail() {
    const val = App.validation();
    const vis = App.modules.filter(m => !m.hidden && App.visible(m));
    document.getElementById('rail').classList.toggle('single', vis.length < 2);
    document.body.classList.toggle('no-nav', vis.length < 2);
    document.getElementById('rail').innerHTML = App.modules.filter(m => !m.hidden && App.visible(m)).map((m, i) => {
      const l = val.filter(v => v.module === m.key);
      const st = l.some(v => v.level === 'error') ? 'bad' : l.length ? 'warn' : (m.noStatus ? '' : 'ok');
      return `${m.sep ? '<div class="sep"></div>' : ''}<button data-act="go" data-key="${m.key}" aria-current="${m.key === App.cur}"><span class="n">${i + 1}</span><span class="t">${esc(m.title)}</span><span class="ts">${esc(m.short || m.title)}</span><span class="dot ${st}" title="${l.length ? l.length + ' vấn đề' : ''}"></span></button>`;
    }).join('');
  }
  let pending = false;
  App.render = () => {
    if (pending) return;
    pending = true;
    Promise.resolve().then(() => {
      pending = false;
      if (!App.visible(App.mod[App.cur])) App.cur = (App.modules.find(m => App.visible(m)) || {}).key;
      const main = document.getElementById('main');
      const scrolls = {};
      main.querySelectorAll('[data-sk]').forEach(s => { scrolls[s.dataset.sk] = [s.scrollLeft, s.scrollTop]; });
      // Giữ ô đang nhập (theo id) sau khi vẽ lại — ví dụ gõ tìm kiếm hoặc Tab qua các ô đối soát
      const act = document.activeElement && main.contains(document.activeElement) && document.activeElement.id ? document.activeElement : null;
      const focus = act ? { id: act.id, s: act.selectionStart, e: act.selectionEnd } : null;
      renderTop();
      renderRail();
      const m = App.mod[App.cur];
      try { main.innerHTML = `<div class="pane">${m.render()}</div>`; }
      catch (e) { console.error(e); main.innerHTML = `<div class="banner bad">Lỗi hiển thị phân hệ: ${esc(e.message)}</div>`; }
      main.querySelectorAll('[data-sk]').forEach(s => { const v = scrolls[s.dataset.sk]; if (v) { s.scrollLeft = v[0]; s.scrollTop = v[1]; } });
      if (focus) { const el = document.getElementById(focus.id); if (el && main.contains(el)) { el.focus({ preventScroll: true }); try { if (focus.s != null) el.setSelectionRange(focus.s, focus.e); } catch (e) { /* ô số không hỗ trợ chọn */ } } }
      if (m.after) m.after(main);
      // Dải ngày cuộn ngang trên điện thoại: đưa ngày đang chọn vào giữa
      main.querySelectorAll('.days').forEach(box => { const b = box.querySelector('[aria-pressed=true]'); if (b && box.scrollWidth > box.clientWidth) box.scrollLeft = b.offsetLeft - box.offsetLeft - (box.clientWidth - b.offsetWidth) / 2; });
      const cur = document.querySelector('#rail [aria-current=true]'), rail = document.getElementById('rail');
      if (cur && rail.scrollWidth > rail.clientWidth) rail.scrollLeft = cur.offsetLeft - (rail.clientWidth - cur.offsetWidth) / 2;
    });
  };

  App.on('change', 'period', el => { App.pid = el.value; store.set('pid', App.pid); document.querySelectorAll('.drawer').forEach(d => d.remove()); App.render(); });
  // Đổi nhà máy: mỗi nhà máy một CSDL riêng → lưu lựa chọn rồi mở lại ứng dụng
  App.on('change', 'factory', el => {
    if (el.value === FAC.cur.id) return;
    document.getElementById('main').innerHTML = `<div class="empty"><b>Đang mở dữ liệu NM ${esc(FAC.byId(el.value).name)}…</b></div>`;
    FAC.select(el.value); location.reload();
  });
  App.on('change', 'role', el => {
    const r = el.value;
    A.setRole(r, { driverEmp: r === 'laixe' ? (A.ctx.driverEmp || (DB.all('drivers')[0] || {}).emp || '') : A.ctx.driverEmp, user: A.ROLES[r] });
    store.set('role', r); App.render();
  });
  App.on('change', 'driver', el => { A.ctx.driverEmp = el.value; A.ctx.user = App.empName(el.value); DB.setActor({ role: 'laixe', user: A.ctx.user }); store.set('driver', el.value); App.render(); });
  App.on('click', 'menu', () => { const p = document.getElementById('menu-pop'); p.hidden = !p.hidden; });
  document.addEventListener('click', e => { const p = document.getElementById('menu-pop'); if (p && !p.hidden && !e.target.closest('.menu')) p.hidden = true; });
  App.on('click', 'theme', () => {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = cur === 'dark' ? 'light' : 'dark'; store.set('theme', document.documentElement.dataset.theme);
  });
  App.on('click', 'xlsx-all', () => App.exportXlsx('all'));
  App.on('click', 'xlsx', el => App.exportXlsx(el.dataset.kind, el.dataset.pid));
  App.on('click', 'backup', () => App.run(() => { App.download(`nhaplieu-${FAC.cur.id}-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(A.backup(), null, 1)); }, 'Đã tạo file sao lưu'));
  App.on('click', 'restore', () => { if (!A.can('data.admin')) return App.toast('Vai trò hiện tại không được khôi phục dữ liệu', 'bad'); document.getElementById('restore-file').click(); });
  document.getElementById('restore-file').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let obj;
    try { obj = JSON.parse(await f.text()); } catch (err) { return App.toast('File không phải JSON hợp lệ', 'bad'); }
    if (!(await App.confirm(`Khôi phục từ "${esc(f.name)}" sẽ <b>thay toàn bộ</b> dữ liệu hiện có. Tiếp tục?`, { danger: true, okLabel: 'Khôi phục' }))) return;
    await App.run(() => A.restore(obj), 'Đã khôi phục dữ liệu');
    pickPeriod(); App.render();
  });
  App.on('click', 'reset', async () => {
    if (!A.can('data.admin')) return App.toast('Vai trò hiện tại không được đặt lại dữ liệu', 'bad');
    const msg = `Xóa toàn bộ dữ liệu đã nhập của NM ${esc(FAC.cur.name)} (giữ danh sách tổ, khu vực mặc định)?`;
    if (!(await App.confirm(msg, { danger: true, okLabel: 'Đặt lại' }))) return;
    await App.run(() => A.resetDemo(), 'Đã xóa dữ liệu');
    pickPeriod(); App.render();
  });
  App.on('click', 'period-new', async () => {
    const latest = DB.all('periods').map(p => p.id).sort().pop();
    const sug = latest ? E.nextPeriod(latest) : '2026-01';
    await App.modal({
      title: 'Tạo tháng mới', size: 'narrow',
      body: `<div class="fields"><div class="field"><label for="np-id">Tháng</label><input type="month" id="np-id" value="${sug}"></div><div class="field"><label for="np-hol">Ngày lễ trong tháng</label><input type="text" id="np-hol" placeholder="vd 2, 30"></div></div>`,
      actions: [{ label: 'Hủy', value: null }, { label: 'Tạo tháng', value: 'ok', kind: 'primary' }],
      onAction: async (v, ov) => {
        if (v !== 'ok') return;
        const id = ov.querySelector('#np-id').value;
        const hol = ov.querySelector('#np-hol').value.split(/[,\s]+/).filter(Boolean).map(Number);
        const ok = await App.run(() => A.createPeriod(id, hol), `Đã tạo tháng ${A.plabel(id)}`);
        if (!ok) return false;
        App.pid = id; store.set('pid', id);
      },
    });
    App.render();
  });

  function pickPeriod() {
    const ids = DB.all('periods').map(p => p.id).sort();
    if (!ids.includes(App.pid)) App.pid = FAC.cur.demo && ids.includes('2026-09') ? '2026-09' : ids[ids.length - 1];
  }

  App.start = async (opts = {}) => {
    const theme = store.get('theme', null);
    if (theme) document.documentElement.dataset.theme = theme;
    document.title = 'Nhập liệu ' + FAC.full();
    const st = await DB.open(opts.dbName || FAC.cur.db);
    // CSDL trống → nạp danh mục cơ bản (không có dữ liệu mẫu)
    if (st.empty || opts.reset) await DB.load(root.Seed.build(FAC.cur), { silent: true });
    await A.migrate();
    App.pid = store.get('pid', '2026-09');
    pickPeriod();
    const role = store.get('role', 'ketoan');
    A.setRole(A.ROLES[role] ? role : 'ketoan', { driverEmp: store.get('driver', (DB.all('drivers')[0] || {}).emp || ''), user: A.ROLES[role] || '' });
    if (A.ctx.role === 'laixe') A.ctx.user = App.empName(A.ctx.driverEmp);
    App.cur = store.get('mod', 'trips');
    if (!App.mod[App.cur]) App.cur = 'trips';
    DB.onChange(() => App.render());
    App.render();
  };

  root.App = App;
})(window);

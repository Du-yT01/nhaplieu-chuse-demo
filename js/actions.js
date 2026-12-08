/* Lớp nghiệp vụ ghi dữ liệu: kiểm quyền (mô phỏng), khóa tháng đã chốt đối soát, kiểm dữ liệu, ghi DB.
   UI và bộ test đều gọi qua đây — không ghi thẳng DB từ giao diện. */
(function (root) {
  'use strict';
  const E = root.Engine, DB = root.DB;

  // Tổ trưởng theo bộ phận: mỗi tổ trưởng chỉ thấy và chấm công phân hệ của tổ mình; "Tổ trưởng (mọi tổ)" chấm được tất cả
  // Chế biến chia nhóm N1 / N2 / N3 theo tháng: mỗi nhóm một tổ trưởng, chỉ chấm công người trong nhóm của mình (không chấm cả tổ)
  const NM_GROUPS = ['N1', 'N2', 'N3'];
  const CREW_LEADERS = { dd: 'Tổ trưởng Đánh đông', cu: 'Tổ trưởng Cán ủ', ck: 'Tổ trưởng CKCĐ + NT', ct: 'Tổ trưởng Chà thùng', xe: 'Tổ trưởng Xe nâng',
    // NM Thành Công: Tổ sản xuất chia cột theo tổ — tổ trưởng từng tổ ở TEAM_LEADERS
  };
  const GROUP_LEADERS = Object.fromEntries(NM_GROUPS.map(g => ['tt_nm_' + g, 'Tổ trưởng Chế biến ' + g]));
  // Thành Công: Tổ sản xuất chia cột theo tổ, mỗi tổ một tổ trưởng chỉ chấm cột tổ mình
  const TEAM_LEADERS = Object.fromEntries(E.CREWS.tsc.dims[0].opts.map(o => ['tt_tsc_' + o[0], 'Tổ trưởng ' + o[1]]));
  // Vai trò tổ trưởng nhóm / tổ → phân hệ được chấm và nhóm / tổ (cột) của mình
  const LEADER_SCOPE = Object.assign(Object.fromEntries(NM_GROUPS.map(g => ['tt_nm_' + g, { kinds: ['nm', 'cu'], group: g }])),
    Object.fromEntries(E.CREWS.tsc.dims[0].opts.map(o => ['tt_tsc_' + o[0], { kinds: ['tsc'], group: o[0] }])));
  const leaderRole = kind => 'tt_' + kind;
  // Các vai trò tổ trưởng của một phân hệ (Chế biến: tổ trưởng từng nhóm; Cán ủ: tổ trưởng cán ủ và tổ trưởng từng nhóm; Tổ sản xuất Thành Công: tổ trưởng từng tổ)
  const leaderRoles = kind => (kind === 'nm' ? Object.keys(GROUP_LEADERS) : kind === 'cu' ? [leaderRole(kind)].concat(Object.keys(GROUP_LEADERS)) : kind === 'tsc' ? Object.keys(TEAM_LEADERS) : [leaderRole(kind)]);
  const hidden = kind => ((root.Factories && root.Factories.cur.hide) || []).includes(E.CREWS[kind].module);
  const ROLES = Object.assign({ laixe: 'Lái xe', kho: 'Nhà máy / kho', totruong: 'Tổ trưởng (mọi tổ)' },
    // Nhà máy ẩn phân hệ của tổ (vd Thành Công không có Đánh đông, Chế biến…) thì không có vai trò tổ trưởng tương ứng
    Object.fromEntries(Object.entries(CREW_LEADERS).filter(([k]) => !hidden(k)).map(([k, l]) => [leaderRole(k), l])),
    hidden('nm') ? {} : GROUP_LEADERS, hidden('tsc') ? {} : TEAM_LEADERS, { ketoan: 'Văn phòng / kế toán', lanhdao: 'Lãnh đạo' });
  const PERM = {
    // Nhà máy / kho chỉ xác nhận số thực nhận, không nhập, sửa, xóa phiếu gốc của lái xe
    // Nhà máy / kho được tạo phiếu (vd mủ giao thẳng tại nhà máy), chỉ sửa / xóa phiếu do nhà máy / kho tạo — phiếu của lái xe thì chỉ xác nhận
    'trip.create': ['laixe', 'ketoan', 'kho'], 'trip.edit': ['laixe', 'ketoan', 'kho'], 'trip.delete': ['laixe', 'ketoan', 'kho'],
    'trip.confirm': ['kho'], 'trip.reopen': ['kho'], 'drc.edit': ['kho', 'ketoan'], 'tm.edit': ['kho', 'ketoan'], 'luong.edit': ['ketoan', 'lanhdao'],
    'goods.edit': ['kho', 'ketoan'], 'nm.edit': ['totruong', 'ketoan'], 'ck.edit': ['totruong', 'ketoan'], 'dd.edit': ['totruong', 'ketoan'], 'ct.edit': ['totruong', 'ketoan'], 'cu.edit': ['totruong', 'ketoan'], 'xe.edit': ['totruong', 'ketoan'], 'tsc.edit': ['totruong', 'ketoan'], 'vt.edit': ['totruong', 'ketoan', 'kho'], 'attendance.edit': ['totruong', 'ketoan'],
    // Ăn ca sáng: các tổ trưởng đánh dấu ngay trên phân hệ của tổ
    'sang.edit': ['totruong', 'ketoan'].concat(Object.keys(CREW_LEADERS).map(leaderRole), Object.keys(GROUP_LEADERS), Object.keys(TEAM_LEADERS)),
    // Lái xe tự thêm biển số mới vào danh mục xe khi nhập phiếu (chỉ thêm, không sửa / xóa)
    'vehicle.add': ['laixe', 'ketoan', 'kho', 'lanhdao'],
    'catalog.edit': ['ketoan', 'kho', 'lanhdao'], 'codes.edit': ['ketoan', 'kho', 'lanhdao'], 'period.create': ['ketoan'], 'data.admin': ['ketoan', 'lanhdao'],
  };
  Object.keys(CREW_LEADERS).forEach(k => PERM[k + '.edit'].push(leaderRole(k)));
  PERM['nm.edit'].push(...Object.keys(GROUP_LEADERS));
  PERM['cu.edit'].push(...Object.keys(GROUP_LEADERS));
  PERM['tsc.edit'].push(...Object.keys(TEAM_LEADERS));
  const PERM_LABEL = {
    'trip.create': 'nhập phiếu chuyến', 'tm.edit': 'lập phiếu thu mua', 'luong.edit': 'tải số khấu trừ qua lương, dữ liệu lương các tháng trước', 'trip.edit': 'sửa phiếu chuyến', 'trip.delete': 'xóa phiếu chuyến', 'trip.confirm': 'xác nhận khối lượng nhà máy nhận',
    'trip.reopen': 'hủy xác nhận phiếu', 'drc.edit': 'nhập DRC', 'goods.edit': 'nhập kho thành phẩm', 'nm.edit': 'chấm công chế biến', 'ck.edit': 'chấm công CKCĐ + NT', 'dd.edit': 'chấm công tổ đánh đông', 'ct.edit': 'chấm công chà thùng', 'cu.edit': 'chấm công cán ủ', 'xe.edit': 'chấm công xe nâng', 'tsc.edit': 'chấm công tổ sản xuất', 'vt.edit': 'chấm công giao nhận vật tư', 'attendance.edit': 'chấm công',
    'sang.edit': 'đánh dấu ăn ca sáng', 'vehicle.add': 'thêm biển số xe', 'catalog.edit': 'sửa danh mục', 'codes.edit': 'sửa mã công, ngày lễ', 'rates.edit': 'sửa định mức, đơn giá', 'period.create': 'tạo tháng mới', 'data.admin': 'sao lưu, khôi phục, đặt lại dữ liệu',
  };
  const ctx = { role: 'ketoan', driverEmp: '', user: '' };

  class ActionError extends Error { constructor(msg, details) { super(msg); this.details = details; this.isAction = true; } }
  const can = p => (PERM[p] || []).includes(ctx.role);
  // Nhóm / tổ của tổ trưởng nhóm đang đăng nhập (null = không phải tổ trưởng nhóm, hoặc vai trò không thuộc phân hệ kind)
  const leaderGroup = kind => { const s = LEADER_SCOPE[ctx.role]; return s && (!kind || s.kinds.includes(kind)) ? s.group : null; };
  // Tổ trưởng nhóm: hàm kiểm tra người có thuộc nhóm / tổ của mình (Chế biến, Cán ủ theo nhóm tháng; GCN – TP – SVR10-20 theo tổ trong danh mục)
  const groupOf = (kind, pid) => { const g = leaderGroup(kind), map = g && E.crewGroupMap(D(), kind, pid); if (!map) return null; return emp => map[emp] === g; };
  const need = p => { if (!can(p)) throw new ActionError(`Vai trò "${ROLES[ctx.role]}" không được ${PERM_LABEL[p] || p}.`); };
  const now = () => new Date().toISOString();
  const plabel = pid => `T${pid.slice(5)}/${pid.slice(0, 4)}`;
  const uid = prefix => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
  const who = () => ctx.user || ROLES[ctx.role];
  // Nhận cả số từ ô number ("0.15") lẫn kiểu gõ Việt Nam ("1.234,5")
  const num = (x, what) => {
    if (x === '' || x == null) return 0;
    let v;
    if (typeof x !== 'string') v = Number(x);
    else {
      const s = x.trim();
      v = /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : /^-?[\d.]+(,\d+)?$/.test(s) ? Number(s.replace(/\./g, '').replace(',', '.')) : NaN;
    }
    if (!Number.isFinite(v)) throw new ActionError(`${what}: "${x}" không phải số`);
    return v;
  };
  const nonNeg = (x, what) => { const v = num(x, what); if (v < 0) throw new ActionError(`${what} không được âm`); return v; };
  const D = () => DB.snapshot();
  const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

  function period(pid) { const p = DB.get('periods', pid); if (!p) throw new ActionError(`Chưa có tháng ${plabel(pid)}. Tạo tháng trên thanh trên cùng.`); return p; }
  const assertTripsOpen = pid => period(pid);

  /* ---------- phiếu chuyến ---------- */
  function nextTripCode(pid) {
    const pre = `GN-${pid.slice(2, 4)}${pid.slice(5)}-`;
    const used = DB.all('latex_trips').filter(t => t.id.startsWith(pre)).map(t => Number(t.id.slice(pre.length)) || 0);
    return pre + String((used.length ? Math.max(...used) : 0) + 1).padStart(4, '0');
  }
  async function saveTrip(input) {
    const old = input.id ? DB.get('latex_trips', input.id) : null;
    need(old ? 'trip.edit' : 'trip.create');
    if (E.isThuMua(old)) throw new ActionError('Phiếu thu mua sửa ở mục Thu mua');
    const date = String(input.date || '');
    if (!isDate(date)) throw new ActionError('Ngày nhận mủ không hợp lệ');
    const pid = date.slice(0, 7);
    assertTripsOpen(pid);
    if (old && old.period !== pid) throw new ActionError('Không chuyển phiếu sang tháng khác; hãy xóa và tạo lại');
    if (old && ctx.role === 'kho' && old.createdBy !== 'kho') throw new ActionError('Nhà máy / kho chỉ sửa phiếu do nhà máy / kho tạo; phiếu của lái xe thì nhà máy chỉ xác nhận số thực nhận.');
    if (old && old.status === 'da_xn') throw new ActionError(`Phiếu ${old.id} đã được nhà máy xác nhận, lái xe không sửa được. Nhà máy hủy xác nhận trước nếu cần sửa.`);
    if (!DB.get('employees', input.driver)) throw new ActionError('Chưa chọn lái xe');
    if (ctx.role === 'laixe') {
      if (!ctx.driverEmp) throw new ActionError('Chọn lái xe đang đăng nhập (mô phỏng) trên thanh trên cùng');
      if (input.driver !== ctx.driverEmp || (old && old.driver !== ctx.driverEmp)) throw new ActionError('Lái xe chỉ nhập, sửa phiếu của chính mình');
    }
    const time = String(input.time || '').trim();
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new ActionError('Giờ về nhà máy theo dạng 24h, từ 00:00 đến 23:59');
    const plate = String(input.plate || '').trim().toUpperCase();
    if (!plate) throw new ActionError('Chưa nhập số xe');
    // Nhiều KV trên một phiếu (một đội): input.lines [{region, n,t,dk,d,nl}]; cách cũ: input.region + input.p (một KV)
    const lines = (input.lines && input.lines.length ? input.lines : [Object.assign({ region: input.region }, input.p || {})]).map((l, i, arr) => {
      const r = DB.get('regions', l.region);
      if (!r) throw new ActionError(arr.length > 1 ? `Dòng ${i + 1}: chọn KV` : 'Chọn khu vực');
      if (arr.findIndex(x => x.region === l.region) !== i) throw new ActionError(`${r.name} bị chọn hai lần trên phiếu`);
      const kg = Object.fromEntries(E.KG_KEYS.map(k => [k, nonNeg(l[k], `${r.name} · ${E.KG_LABEL[k]}`)]));
      if (arr.length > 1 && !E.tripTotal(kg)) throw new ActionError(`${r.name} chưa có số lượng`);
      // DRC (%) lái xe nhập theo KV × loại mủ (Thành Công); để trống thì kế toán nhập ở Giao nhận ngày
      const drc = {};
      E.KG_KEYS.forEach(k => {
        const v = (l.drc || {})[k];
        if (v === '' || v == null) return;
        const x = nonNeg(v, `${r.name} · DRC ${E.KG_LABEL[k]}`);
        if (x > 100) throw new ActionError(`${r.name} · DRC ${E.KG_LABEL[k]} tối đa 100%`);
        if (!kg[k]) throw new ActionError(`${r.name}: có DRC ${E.KG_LABEL[k]} nhưng chưa có kg`);
        drc[k] = x;
      });
      return Object.assign({ region: r.id }, kg, Object.keys(drc).length ? { drc } : {});
    });
    const kv = DB.get('regions', lines[0].region);
    // Nhiều đội trên một phiếu: chọn danh sách đội, kg nhập tổng cả phiếu (p). Không truyền p thì cộng kg từng đội (cách nhập cũ)
    const seen = new Set();
    const areas = (input.teams || []).map(x => {
      const a = DB.get('areas', x.area);
      if (!a) throw new ActionError('Đội không có trong danh mục');
      // Đội và KV chọn độc lập: mỗi đội có các KV (như bảng giao nhận: Đội → KV1, KV2…)
      if (seen.has(a.id)) throw new ActionError(`Đội "${a.name}" bị chọn hai lần`);
      seen.add(a.id);
      return a;
    });
    if (!areas.length) throw new ActionError('Chọn đội nhận mủ');
    // Mỗi phiếu một đội (nhận ở nhiều đội thì nhập mỗi đội một phiếu) — phiếu cũ nhiều đội vẫn giữ nguyên số liệu
    if (areas.length > 1) throw new ActionError('Mỗi phiếu chỉ chọn một đội. Nhận mủ ở nhiều đội thì nhập mỗi đội một phiếu.');
    let teams, p;
    if (input.lines && input.lines.length) {
      teams = areas.map(a => ({ area: a.id }));
      p = Object.fromEntries(E.KG_KEYS.map(k => [k, E.sum(lines, l => l[k])]));
    } else if (input.p) {
      teams = areas.map(a => ({ area: a.id }));
      p = Object.fromEntries(E.KG_KEYS.map(k => [k, nonNeg(input.p[k], E.KG_LABEL[k])]));
    } else {
      teams = (input.teams || []).map((x, i) => Object.assign({ area: areas[i].id }, Object.fromEntries(E.KG_KEYS.map(k => [k, nonNeg(x[k], `${areas[i].name} · ${E.KG_LABEL[k]}`)]))));
      p = E.sumTeams(teams);
    }
    // Kết chuyển sang năm sau (nhà máy bật ketChuyen): dòng KV × loại mủ (kg tươi) nhập thêm như số giao tại đội, tính riêng (luồng song song)
    let kc = null;
    if (fac().ketChuyen && (input.kcLines || []).length) {
      const kl = input.kcLines.map((l, i, arr) => {
        const r = DB.get('regions', l.region);
        if (!r) throw new ActionError(`Kết chuyển dòng ${i + 1}: chọn KV`);
        if (arr.findIndex(x => x.region === l.region) !== i) throw new ActionError(`Kết chuyển: ${r.name} bị chọn hai lần`);
        return Object.assign({ region: r.id }, Object.fromEntries(E.KG_KEYS.map(k => [k, nonNeg(l[k], `Kết chuyển ${r.name} · ${E.KG_LABEL[k]}`)])));
      }).filter(l => E.tripTotal(l));
      if (kl.length) kc = { lines: kl, p: Object.fromEntries(E.KG_KEYS.map(k => [k, E.sum(kl, l => l[k])])) };
    }
    if (!E.tripTotal(p) && !kc) throw new ActionError('Cần nhập ít nhất một số lượng lớn hơn 0');
    const trip = Object.assign({}, old || {}, {
      id: old ? old.id : nextTripCode(pid), period: pid, date, time, driver: input.driver, plate, region: kv.id, teams, lines: input.lines && input.lines.length ? lines : [Object.assign({ region: kv.id }, p)],
      note: String(input.note || '').trim(), p, confirm: null, status: 'cho_xn', createdBy: old ? old.createdBy : ctx.role,
    });
    ['source', 'area', 'type'].forEach(k => delete trip[k]);
    if (kc) trip.kc = kc; else delete trip.kc;
    await DB.write([{ store: 'latex_trips', value: trip }]);
    await tripSang([old, trip]);
    return trip;
  }
  async function confirmTrip(id, x) {
    need('trip.confirm');
    const t = DB.get('latex_trips', id);
    if (!t) throw new ActionError('Không tìm thấy phiếu');
    assertTripsOpen(t.period);
    let kg;
    if (x.td != null) {
      // Thành Công cân chung tạp/chén, đông khối, dây, NL một phiếu: nhà máy chỉ xác nhận tổng mủ nước và tổng mủ đông;
      // mỗi tổng chia cho các loại theo tỉ lệ kg lái xe ghi (để tính quy khô theo DRC từng loại), lái xe không ghi thì vào loại đầu
      // (mủ nước: loại 1, loại 2 · mủ đông: tạp/chén, đông khối, dây, NL)
      const td = nonNeg(x.td, 'XN · Mủ đông'), n = nonNeg(x.n, 'XN · Mủ nước');
      const split = (total, keys) => { const pS = E.sum(keys, k => +t.p[k] || 0); keys.forEach((k, i) => { kg[k] = pS ? Math.round(total * (+t.p[k] || 0) / pS * 1e6) / 1e6 : i === 0 ? total : 0; }); };
      kg = { td };
      split(n, E.NUOC_KEYS);
      split(td, E.TD_KEYS);
    } else kg = Object.fromEntries(E.KG_KEYS.map(k => [k, nonNeg(x[k], 'XN · ' + E.KG_LABEL[k])]));
    // Mủ nước tươi đông bồn (Thành Công): kg nhà máy cân riêng, lái xe không ghi
    if (x.db != null && x.db !== '') kg.db = nonNeg(x.db, 'XN · Mủ nước tươi đông bồn');
    const c = Object.assign(kg, { note: String(x.note || '').trim(), by: who(), at: now() });
    const nt = Object.assign({}, t, { confirm: c, status: 'da_xn' });
    // Kết chuyển: nhà máy xác nhận thực nhận kết chuyển từng loại; không gửi thì lấy số lái xe ghi
    if (t.kc) nt.kc = Object.assign({}, t.kc, { confirm: Object.fromEntries(E.KG_KEYS.map(k => [k, x.kc && x.kc[k] != null && x.kc[k] !== '' ? nonNeg(x.kc[k], 'XN kết chuyển · ' + E.KG_LABEL[k]) : +t.kc.p[k] || 0])) });
    await DB.write([{ store: 'latex_trips', value: nt }]);
    return nt;
  }
  // DRC (%) của một ngày: row = '*' (chung cả ngày) hoặc khóa dòng bảng Giao nhận ngày (khu vực|đội); để trống = dùng DRC chung
  async function saveDrc(date, row, values) {
    need('drc.edit');
    if (!isDate(date)) throw new ActionError('Ngày không hợp lệ');
    period(date.slice(0, 7));
    const id = `${date}|${row}`, old = DB.get('drc_days', id);
    const drc = Object.assign({}, (old && old.drc) || {});
    Object.entries(values || {}).forEach(([k, v]) => {
      if (!E.KG_KEYS.includes(k)) return;
      if (v === '' || v == null) { delete drc[k]; return; }
      const x = nonNeg(v, 'DRC ' + E.KG_LABEL[k]);
      if (x > 100) throw new ActionError(`DRC ${E.KG_LABEL[k]} tối đa 100%`);
      drc[k] = x;
    });
    if (!Object.keys(drc).length) { if (old) await DB.write([{ store: 'drc_days', del: id }]); return null; }
    const rec = Object.assign({}, old || {}, { id, period: date.slice(0, 7), date, row, drc });
    delete rec.qk;
    await DB.write([{ store: 'drc_days', value: rec }]);
    return rec;
  }
  // Nhà máy nhập quy khô (qkInput, Chư Sê): quy khô (kg) từng loại của một dòng đội · KV → DRC = quy khô ÷ kg nhà máy nhận, lưu như DRC nhập tay
  async function saveQk(date, row, values) {
    need('drc.edit');
    if (!isDate(date)) throw new ActionError('Ngày không hợp lệ');
    const rw = E.dayTable(D(), date).rows.find(r => r.key === row);
    if (!rw) throw new ActionError('Dòng đội · KV không có phiếu nhà máy đã xác nhận ngày này');
    const drc = {};
    Object.entries(values || {}).forEach(([k, v]) => {
      if (!E.KG_KEYS.includes(k)) return;
      if (v === '' || v == null) { drc[k] = ''; return; }
      const q = nonNeg(v, 'Quy khô ' + E.KG_LABEL[k]), nm = +rw.nm[k] || 0;
      if (!nm) throw new ActionError(`Chưa có nguyên liệu ${E.KG_LABEL[k].toLowerCase()} để tính DRC`);
      if (q > nm + 1e-9) throw new ActionError(`Quy khô ${E.KG_LABEL[k].toLowerCase()} (${q} kg) lớn hơn nguyên liệu nhà máy nhận (${Math.round(nm * 100) / 100} kg)`);
      drc[k] = q * 100 / nm;
    });
    return saveDrc(date, row, drc);
  }
  async function reopenTrip(id) {
    need('trip.reopen');
    const t = DB.get('latex_trips', id);
    if (!t) throw new ActionError('Không tìm thấy phiếu');
    assertTripsOpen(t.period);
    if (!t.confirm) throw new ActionError('Phiếu chưa xác nhận');
    await DB.write([{ store: 'latex_trips', value: Object.assign({}, t, { status: 'cho_xn', confirm: null }, t.kc ? { kc: Object.assign({}, t.kc, { confirm: null }) } : {}) }]);
  }
  async function deleteTrip(id) {
    need('trip.delete');
    const t = DB.get('latex_trips', id);
    if (!t) return;
    assertTripsOpen(t.period);
    if (t.status === 'da_xn') throw new ActionError('Chỉ xóa được phiếu chưa xác nhận');
    if (ctx.role === 'laixe' && t.driver !== ctx.driverEmp) throw new ActionError('Lái xe chỉ xóa phiếu của chính mình');
    if (ctx.role === 'kho' && t.createdBy !== 'kho') throw new ActionError('Nhà máy / kho chỉ xóa phiếu do nhà máy / kho tạo');
    await DB.write([{ store: 'latex_trips', del: id }]);
    await tripSang([t]);
  }
  // Phiếu giao nhận mủ thêm / sửa / xóa: lái xe ngày đó có công giao nhận vật tư (noSangTrip) thì tính lại ăn ca sáng
  async function tripSang(trips) {
    for (const t of trips) {
      if (t && t.driver && Object.values(E.CREWS).some(C => C.noSangTrip && DB.all(C.store).some(s => s.date === t.date && (s.members || []).some(m => m.emp === t.driver && +m.w > 0)))) await autoSang(t.date, [t.driver]);
    }
  }

  /* ---------- Thành Công: phiếu thu mua mủ tiểu điền (đơn vị thu mua) ----------
     Tên hộ tiểu điền tự nhập (thay lái xe), không khu vực / đội; chỉ mủ nước và mủ đông tạp, có kg thì bắt buộc DRC. Lưu xong là số nhà máy nhận (không chờ xác nhận).
     Nhà máy nhập quy khô (qkInput, Chư Sê): có kg thì bắt buộc quy khô (input.qk_<loại>), DRC = quy khô ÷ kg (lưu không làm tròn để quy khô giữ đúng số nhập). */
  function nextThuMuaCode(pid) {
    const pre = `TM-${pid.slice(2, 4)}${pid.slice(5)}-`;
    const used = DB.all('latex_trips').filter(t => t.id.startsWith(pre)).map(t => Number(t.id.slice(pre.length)) || 0);
    return pre + String((used.length ? Math.max(...used) : 0) + 1).padStart(4, '0');
  }
  async function saveThuMua(input) {
    need('tm.edit');
    if (!fac().thuMua) throw new ActionError('Nhà máy không có đơn vị thu mua');
    const old = input.id ? DB.get('latex_trips', input.id) : null;
    if (input.id && !E.isThuMua(old)) throw new ActionError('Không tìm thấy phiếu thu mua');
    const date = String(input.date || '');
    if (!isDate(date)) throw new ActionError('Ngày thu mua không hợp lệ');
    const pid = date.slice(0, 7);
    period(pid);
    if (old && old.period !== pid) throw new ActionError('Không chuyển phiếu sang tháng khác; hãy xóa và tạo lại');
    const holder = String(input.holder || '').trim().replace(/\s+/g, ' ');
    if (!holder) throw new ActionError('Nhập tên hộ tiểu điền');
    const p = {}, drc = {};
    E.THUMUA_KEYS.forEach(([k, label]) => {
      p[k] = nonNeg(input[k], label);
      if (!p[k]) return;
      if (fac().qkInput) {
        const q = nonNeg(input['qk_' + k], 'Quy khô ' + label.toLowerCase());
        if (!(q > 0)) throw new ActionError(`Nhập quy khô ${label.toLowerCase()} (kg)`);
        if (q > p[k] + 1e-9) throw new ActionError(`Quy khô ${label.toLowerCase()} (${q} kg) lớn hơn nguyên liệu (${p[k]} kg)`);
        drc[k] = q * 100 / p[k];
        return;
      }
      const d = nonNeg(input['drc_' + k], 'DRC ' + label.toLowerCase());
      if (!(d > 0 && d <= 100)) throw new ActionError(`Nhập DRC ${label.toLowerCase()} (%, lớn hơn 0 và không quá 100)`);
      drc[k] = d;
    });
    if (!p.n && !p.t) throw new ActionError('Cần nhập kg mủ nước hoặc mủ đông tạp');
    const rec = Object.assign({}, old || {}, {
      id: old ? old.id : nextThuMuaCode(pid), src: 'tm', period: pid, date, time: '', driver: '', plate: '', region: '', teams: [],
      holder, p, drc, note: String(input.note || '').trim(), status: 'da_xn', createdBy: old ? old.createdBy : ctx.role,
    });
    await DB.write([{ store: 'latex_trips', value: rec }]);
    return rec;
  }
  async function deleteThuMua(id) {
    need('tm.edit');
    const t = DB.get('latex_trips', id);
    if (!E.isThuMua(t)) return;
    period(t.period);
    await DB.write([{ store: 'latex_trips', del: id }]);
  }

  /* ---------- phân hệ lương: số tải lên từ form Excel, một bản ghi một tháng (id = YYYY-MM) ----------
     luong_khautru: BHXH, truy thu, thu khác, lương khác, giảm trừ thuế TNCN · luong_cu: số tổng các tháng chưa có trên app. value = null: xóa tháng */
  const LUONG_STORES = ['luong_khautru', 'luong_cu'];
  async function saveLuong(store, id, value) {
    need('luong.edit');
    if (!LUONG_STORES.includes(store)) throw new ActionError('Bảng dữ liệu lương không hợp lệ');
    if (!/^\d{4}-\d{2}$/.test(String(id || ''))) throw new ActionError('Tháng không hợp lệ');
    if (!value && !DB.get(store, id)) return;
    await DB.write([value ? { store, value: Object.assign({}, value, { id }) } : { store, del: id }]);
  }

  /* ---------- chấm công theo cột: tổ đánh đông (ca × loại mủ), nhà máy (dây chuyền × loại mủ) ---------- */
  const CREW_PERM = { dd: 'dd.edit', nm: 'nm.edit', ck: 'ck.edit', ct: 'ct.edit', cu: 'cu.edit', xe: 'xe.edit', tsc: 'tsc.edit', vt: 'vt.edit' };
  const orList = list => (list.length > 1 ? list.slice(0, -1).join(', ') + ' hoặc ' + list[list.length - 1] : list.join(''));
  async function saveCrew(kind, input) {
    const C = E.CREWS[kind];
    need(CREW_PERM[kind]);
    const date = String(input.date || '');
    if (!isDate(date)) throw new ActionError('Ngày làm việc không hợp lệ');
    const pid = date.slice(0, 7);
    period(pid);
    const old = input.id ? DB.get(C.store, input.id) : null;
    const rec = { };
    C.dims.forEach(d => {
      const opts = E.crewOpts(kind, d.k, rec);
      if (!opts.some(o => o[0] === input[d.k])) throw new ActionError(`Chọn ${d.label.toLowerCase()}: ${orList(opts.map(o => o[1]))}`);
      rec[d.k] = input[d.k];
    });
    // Phân hệ chấm theo khu vực (nếu có cấu hình region)
    if (C.region) {
      const kv = DB.get('regions', input.region || (DB.get('regions', 'KV01') ? 'KV01' : (DB.all('regions')[0] || {}).id));
      if (!kv) throw new ActionError('Chọn khu vực');
      rec.region = kv.id;
    }
    const keys = C.dims.map(d => d.k).concat(C.region ? ['region'] : []);
    const dup = DB.all(C.store).find(x => x.id !== input.id && x.date === date && keys.every(k => x[k] === rec[k]));
    if (dup) throw new ActionError(`Ngày ${date.slice(8)}/${date.slice(5, 7)} đã có bản ghi ${E.crewName(kind, rec)}. Mở bản ghi đó để sửa.`);
    const seen = new Set();
    let members = (input.members || []).filter(m => m.emp).map(m => {
      const e = DB.get('employees', m.emp);
      if (!e) throw new ActionError(`Mã nhân viên ${m.emp} không có trong danh mục`);
      if (seen.has(m.emp)) throw new ActionError(`${e.name} bị chọn hai lần`);
      seen.add(m.emp);
      const w = nonNeg(m.w == null || m.w === '' ? 1 : m.w, `Công của ${e.name}`);
      if (w > 3) throw new ActionError(`Công của ${e.name} trong một cột tối đa 3`);
      // tc: người tổ / nhóm khác tăng cường trong ngày (không theo danh sách, nhóm của cột); g: nhóm của tổ trưởng đã thêm.
      // Người đã có trong cột thì giữ cờ tăng cường cũ (sửa công lẻ, sản lượng… không làm mất cờ)
      const was = old && (old.members || []).find(x => x.emp === m.emp), tc = m.tc || (was && was.tc), g = m.g || (was && was.g);
      return Object.assign({ emp: m.emp, w }, tc ? { tc: true } : {}, tc && g ? { g } : {});
    });
    // Cột theo nhóm / tổ (Cán ủ theo nhóm tháng; GCN – TP – SVR10-20 theo tổ trong danh mục): chỉ người thuộc nhóm / tổ của cột;
    // tổ trưởng nhóm / tổ chỉ chấm (và nhập sản lượng) cột của mình
    if (C.groupDim) {
      const gm = E.crewGroupMap(D(), kind, pid), col = rec[C.groupDim], g = leaderGroup(kind), byTeam = C.groups === 'team', noun = byTeam ? 'tổ' : 'nhóm';
      const lbl = v => E.crewLabel(kind, C.groupDim, v, true);
      if (g && col !== g) throw new ActionError(`${ROLES[ctx.role]} chỉ chấm công ${byTeam ? 'cột tổ ' + lbl(g) : C.title.toLowerCase() + ' nhóm ' + g}`);
      // Người đã nằm trong cột từ trước mà không thuộc nhóm (dữ liệu cũ, đổi nhóm sau khi chấm) coi như tăng cường, không chặn khi sửa cột
      members = members.map(m => (!m.tc && gm[m.emp] !== col && old && old.members.some(x => x.emp === m.emp) ? Object.assign({}, m, { tc: true }) : m));
      const bad = members.find(m => !m.tc && gm[m.emp] !== col);
      if (bad) {
        const e = DB.get('employees', bad.emp);
        throw new ActionError(`${e.name} ${gm[bad.emp] ? `thuộc ${noun} ${lbl(gm[bad.emp])}` : byTeam ? 'không thuộc tổ nào của ' + C.title : 'chưa xếp nhóm'}${byTeam ? '' : ' tháng ' + plabel(pid)}, không chấm vào cột ${noun} ${lbl(col)}. ${byTeam ? 'Đổi tổ ở Danh mục › Nhân viên nếu cần.' : 'Đổi nhóm ở Chế biến › Nhóm tháng nếu cần.'}`);
      }
    }
    // Tổ trưởng nhóm (Chế biến N1/N2/N3): chỉ chấm người trong nhóm của tháng; người nhóm khác trong cột giữ nguyên như đã lưu
    const mine = C.groupDim ? null : groupOf(kind, pid);
    // Người tăng cường do tổ trưởng nhóm nào thêm thì tổ trưởng đó sửa / bỏ
    if (mine) {
      const g = leaderGroup(kind), keep = (old ? old.members : []).filter(m => !ownedBy(mine, g, m));
      const bad = members.find(m => !m.tc && !mine(m.emp) && !keep.some(k => k.emp === m.emp));
      if (bad) throw new ActionError(`Tổ trưởng ${g} chỉ chấm công người trong nhóm ${g}: ${(DB.get('employees', bad.emp) || {}).name || bad.emp} không thuộc nhóm ${g} tháng ${plabel(pid)}. Người nhóm khác sang làm thì thêm bằng nút Tăng cường.`);
      members = keep.concat(members.filter(m => !keep.some(k => k.emp === m.emp) && (m.tc || mine(m.emp))).map(m => (m.tc ? Object.assign({}, m, { g: m.g || g }) : m)));
    }
    // Thành Công: một người một ngày tối đa congMax công (cộng mọi cột của mọi phân hệ chấm công)
    const cap = fac().congMax;
    if (cap) members.forEach(m => {
      const other = dayCong(date, m.emp, old && old.id);
      if (other + m.w > cap + 1e-9) throw new ActionError(`${DB.get('employees', m.emp).name}: một ngày tối đa ${vn(cap)} công${other ? ` (đã chấm ${vn(other)} công ở cột khác)` : ''}`);
    });
    // Phân hệ có sản lượng (cán ủ, chế biến, xe nâng): được lưu sản lượng ngày trước khi chấm công
    if (!members.length && !(C.sl && nonNeg(input.sl, 'Sản lượng') > 0)) {
      // Cột đã lưu (vd chỉ có sản lượng), nay không còn người và xóa sản lượng: xóa bản ghi của cột
      if (old) { await DB.write([{ store: C.store, del: old.id }]); await autoSang(date, old.members.map(m => m.emp)); return null; }
      throw new ActionError('Chọn ít nhất một người');
    }
    const out = Object.assign({}, old || {}, rec, { id: old ? old.id : uid(kind.toUpperCase()), period: pid, date, members, note: String(input.note || '').trim() });
    // Nhà máy, xe nâng: sản lượng (tấn) của cột trong ngày
    if (C.sl) out.sl = nonNeg(input.sl, 'Sản lượng');
    // Kết chuyển sang năm sau (Chư Sê, cột nhập sản lượng tay như Cán ủ): tấn kết chuyển của cột, không vượt sản lượng; không gửi thì giữ số cũ
    if (C.sl && !C.autoSl && fac().ketChuyen && input.kc !== undefined) {
      const kc = nonNeg(input.kc, 'Sản lượng kết chuyển');
      if (kc > out.sl + 1e-9) throw new ActionError(`Kết chuyển (${vn(kc)} t) lớn hơn sản lượng của cột (${vn(out.sl)} t)`);
      if (kc) out.kc = kc; else delete out.kc;
    }
    if (out.kc && out.kc > (out.sl || 0) + 1e-9) throw new ActionError(`Sản lượng (${vn(out.sl || 0)} t) nhỏ hơn phần kết chuyển đã nhập (${vn(out.kc)} t); sửa kết chuyển trước`);
    await DB.write([{ store: C.store, value: out }]);
    await autoSang(date, members.concat(old ? old.members : []).map(m => m.emp));
    return out;
  }
  // Người trong cột thuộc phần của tổ trưởng nhóm g: người nhóm mình, hoặc người tăng cường do nhóm mình thêm
  const ownedBy = (mine, g, m) => (m.tc ? !m.g || m.g === g : mine(m.emp));
  const fac = () => (root.Factories && root.Factories.cur) || {};
  const vn = x => String(Math.round(x * 1000) / 1000).replace('.', ',');
  // Tổng công của một người trong ngày ở mọi phân hệ chấm công theo cột (bỏ qua bản ghi skipId; noTrip: bỏ phân hệ noSangTrip)
  const dayCong = (date, emp, skipId, noTrip) => Math.round(E.sum(Object.values(E.CREWS).filter(C => !(noTrip && C.noSangTrip)), C => E.sum(DB.all(C.store).filter(s => s.date === date && s.id !== skipId),
    s => E.sum((s.members || []).filter(m => m.emp === emp), m => +m.w || 0))) * 1e6) / 1e6;
  // Thành Công: đủ 1 công trong ngày thì mặc định ăn ca, nửa công thì không — tính lại mỗi lần chấm công người đó (sau đó vẫn bỏ / đánh dấu tay được).
  // Lái xe ngày đã có phiếu giao nhận mủ: công giao nhận vật tư không tính ăn ca sáng
  async function autoSang(date, emps) {
    if (!fac().sangAuto) return;
    const pid = date.slice(0, 7), i = E.dayOf(date) - 1;
    const ops = [...new Set(emps)].map(emp => {
      const rec = attRec(pid, emp), v = dayCong(date, emp, null, E.hasTrip(D(), emp, date)) >= 1 - 1e-9 ? 'SP' : '';
      if (rec.sang[i] === v) return null;
      rec.sang[i] = v;
      return { store: 'attendance', value: rec };
    }).filter(Boolean);
    if (ops.length) await DB.write(ops);
  }
  async function deleteCrew(kind, id) {
    need(CREW_PERM[kind]);
    const C = E.CREWS[kind];
    const s = DB.get(C.store, id);
    if (!s) return;
    // Tổ trưởng nhóm: chỉ bỏ người trong nhóm mình; cột còn người nhóm khác thì giữ lại
    const mine = groupOf(kind, s.period), g = leaderGroup(kind);
    const rest = mine ? s.members.filter(m => !ownedBy(mine, g, m)) : [];
    if (rest.length) await DB.write([{ store: C.store, value: Object.assign({}, s, { members: rest }) }]);
    else await DB.write([{ store: C.store, del: id }]);
    await autoSang(s.date, s.members.map(m => m.emp));
  }
  // Sao chép các cột của một ngày sang ngày khác (ngày đích chưa có bản ghi)
  async function copyCrewDay(kind, fromDate, toDate, region) {
    need(CREW_PERM[kind]);
    const C = E.CREWS[kind];
    if (!isDate(toDate)) throw new ActionError('Ngày đích không hợp lệ');
    period(toDate.slice(0, 7));
    const inKv = s => !C.region || !region || s.region === region;
    const src = DB.all(C.store).filter(s => s.date === fromDate && inKv(s));
    if (!src.length) throw new ActionError('Ngày nguồn chưa có dữ liệu');
    // Tổ trưởng nhóm: chỉ chép người trong nhóm mình, ghép vào cột cùng loại của ngày đích
    const mine = groupOf(kind, toDate.slice(0, 7));
    if (mine) {
      const dst = DB.all(C.store).filter(s => s.date === toDate && inKv(s)), keys = C.dims.map(d => d.k).concat(C.region ? ['region'] : []);
      const g = leaderGroup(kind);
      if (dst.some(s => s.members.some(m => ownedBy(mine, g, m)))) throw new ActionError(`Nhóm ${g} đã có chấm công ngày đích, bỏ chấm trước nếu muốn sao chép`);
      const ops = src.map(s => {
        const own = s.members.filter(m => ownedBy(mine, g, m));
        if (!own.length) return null;
        const t = dst.find(x => keys.every(k => x[k] === s[k]));
        return { store: C.store, value: t ? Object.assign({}, t, { members: t.members.concat(own) }) : Object.assign({}, s, { id: uid(kind.toUpperCase()), date: toDate, period: toDate.slice(0, 7), note: '', members: own }) };
      }).filter(Boolean);
      if (!ops.length) throw new ActionError(`Ngày nguồn chưa có người nhóm ${leaderGroup(kind)}`);
      await DB.write(ops);
      return;
    }
    if (DB.all(C.store).some(s => s.date === toDate && inKv(s))) throw new ActionError('Ngày đích đã có chấm công, xóa trước nếu muốn sao chép');
    await DB.write(src.map(s => ({ store: C.store, value: Object.assign({}, s, { id: uid(kind.toUpperCase()), date: toDate, period: toDate.slice(0, 7), note: '' }) })));
    await autoSang(toDate, src.flatMap(s => s.members.map(m => m.emp)));
  }
  // Nhóm người của tháng (vd Chế biến N1/N2/N3): lưu cả bảng nhóm hiện hành của tháng, áp dụng cho các tháng sau đến khi đổi tiếp
  async function saveCrewGroups(kind, pid, changes, opts2 = {}) {
    need(CREW_PERM[kind]);
    if (leaderGroup('nm')) throw new ActionError('Tổ trưởng nhóm không đổi được người giữa các nhóm. Nhờ Tổ trưởng (mọi tổ) hoặc Văn phòng / kế toán.');
    period(pid);
    const opts = E.groupOptions(D());
    // replace: thay cả danh sách nhóm tháng (vd nhập từ file đầu tháng), người không có trong danh sách thì ra khỏi nhóm
    const map = opts2.replace ? Object.fromEntries(Object.keys(E.monthGroups(D(), kind, pid)).map(emp => [emp, ''])) : E.monthGroups(D(), kind, pid);
    Object.entries(changes || {}).forEach(([emp, g]) => {
      if (!DB.get('employees', emp)) throw new ActionError(`Mã nhân viên ${emp} không có trong danh mục`);
      if (g && !opts.includes(g)) throw new ActionError(`Nhóm "${g}" không có trong danh mục tổ`);
      map[emp] = g || '';
    });
    const rec = { id: `${kind}|${pid}`, kind, period: pid, map };
    await DB.write([{ store: 'crew_groups', value: rec }]);
    return rec;
  }
  // Sản lượng cả tháng của cột nhập cuối tháng (vd Xe nâng · lái máy phục vụ xuất hàng); để trống = xóa
  async function saveCrewMonthSl(kind, pid, combo, value) {
    need(CREW_PERM[kind]);
    period(pid);
    const C = E.CREWS[kind];
    if (!(C.monthSl || []).includes(combo)) throw new ActionError('Cột này không nhập sản lượng cuối tháng');
    const id = `${kind}|${pid}`, old = DB.get('crew_sl', id), sl = Object.assign({}, (old && old.sl) || {});
    if (value === '' || value == null) delete sl[combo]; else sl[combo] = nonNeg(value, 'Sản lượng ' + E.crewName(kind, Object.fromEntries(C.sum.map((k, i) => [k, combo.split('|')[i]]))));
    await DB.write([{ store: 'crew_sl', value: { id, kind, period: pid, sl } }]);
    return sl;
  }
  // Định mức / hệ số / đơn giá của một dòng (Danh mục › Định mức & đơn giá), áp dụng từ tháng from trở đi (mặc định tháng mới nhất);
  // tháng trước giữ số cũ, tháng sau đã có số riêng thì giữ số đó. Để trống = chưa khai báo, "default" = về số mặc định từ tháng from
  async function saveRate(id, value, from) {
    need('catalog.edit');
    const [mod, key] = String(id).split('|'), row = E.rateList(D(), mod).find(r => r.key === key);
    if (!row) throw new ActionError('Dòng định mức không có');
    from = from || (DB.all('periods').map(p => p.id).sort().pop());
    if (!/^\d{4}-\d{2}$/.test(String(from || ''))) throw new ActionError('Chọn tháng áp dụng');
    const rid = `${mod}|${key}|${from}`, ops = DB.get('rates', rid) ? [{ store: 'rates', del: rid }] : [];
    // Số các tháng trước from (sau khi bỏ số đã sửa của chính tháng from)
    const prev = (() => { const s = row.hist.filter(r => r.id !== rid && (r.from || '') < from).pop(); return s ? s.value : row.def; })();
    const v = value === 'default' ? row.def : value === '' || value == null ? null : nonNeg(value, row.label);
    // Trùng số tháng trước thì không cần bản ghi riêng cho tháng from
    if (v !== prev) ops.push({ store: 'rates', value: { id: rid, module: mod, key, from, value: v } });
    if (ops.length) await DB.write(ops);
    return E.rateList(D(), mod, from).find(r => r.key === key);
  }
  const saveDD = input => saveCrew('dd', input);
  const deleteDD = id => deleteCrew('dd', id);
  const copyDDDay = (from, to, region) => copyCrewDay('dd', from, to, region);

  /* ---------- chấm công ---------- */
  function attRec(pid, emp) {
    const n = E.daysIn(pid);
    const id = `${pid}|${emp}`;
    const old = DB.get('attendance', id) || { id, period: pid, emp, days: [], sang: [] };
    const rec = Object.assign({}, old, { days: (old.days || []).slice(), sang: (old.sang || []).slice() });
    while (rec.days.length < n) rec.days.push('');
    while (rec.sang.length < n) rec.sang.push('');
    return rec;
  }
  async function setAttendance(pid, emp, day, code, kind = 'days') {
    need(kind === 'sang' ? 'sang.edit' : 'attendance.edit');
    period(pid);
    if (day < 1 || day > E.daysIn(pid)) throw new ActionError('Ngày ngoài tháng');
    if (code && !E.codesOf(D())[code]) throw new ActionError(`Mã công "${code}" chưa có trong danh mục`);
    const rec = attRec(pid, emp);
    rec[kind][day - 1] = code || '';
    await DB.write([{ store: 'attendance', value: rec }]);
  }
  // Ăn ca sáng tích nhanh: đánh dấu / bỏ nhiều ô (người × ngày) một lần
  async function setSangMany(pid, cells, on) {
    need('sang.edit');
    period(pid);
    const n = E.daysIn(pid), recs = {};
    (cells || []).forEach(({ emp, day }) => {
      if (!(day >= 1 && day <= n) || !DB.get('employees', emp)) return;
      const rec = recs[emp] = recs[emp] || attRec(pid, emp);
      rec.sang[day - 1] = on ? (rec.sang[day - 1] === 'L' ? 'L' : 'SP') : '';
    });
    const ops = Object.values(recs).map(value => ({ store: 'attendance', value }));
    if (ops.length) await DB.write(ops);
    return ops.length;
  }
  // Tổ chấm mã công cho ngày không làm sản phẩm (+ thời gian, Ô, TS, P…) ngay ở phân hệ của tổ — ghi vào bảng chấm công như chấm tay.
  // Công sản phẩm vẫn tích ô ở tổ; người đang có công trong ngày thì phải bỏ tích trước
  async function setCrewCode(pid, kind, emp, day, code) {
    if (!can('attendance.edit')) need(kind + '.edit');
    period(pid);
    if (day < 1 || day > E.daysIn(pid)) throw new ActionError('Ngày ngoài tháng');
    const codes = E.codesOf(D()), c = code && codes[code], e = DB.get('employees', emp);
    if (!e) throw new ActionError('Không có nhân viên này');
    if (code && !c) throw new ActionError(`Mã công "${code}" chưa có trong danh mục`);
    if (c && c.group === 'sp') throw new ActionError('Công sản phẩm chấm bằng cách tích ô ở tổ');
    const inG = groupOf(kind, pid);
    if (inG && !inG(emp)) throw new ActionError(`${e.name} không thuộc tổ / nhóm của bạn`);
    const w = (E.autoWork(D(), pid)[emp] || {})[day];
    if (code && w && w.cong > 0) throw new ActionError(`${e.name} đang có ${w.cong} công ngày ${day} (${w.from.map(k => (E.CREWS[k] || {}).title || E.ATT_SOURCES[k] || k).join(', ')}) — bỏ tích công trước khi chọn mã ${code}`);
    const rec = attRec(pid, emp), cur = rec.days[day - 1];
    // Bỏ mã: không đụng mã công sản phẩm ghi tay ở Chấm công
    if (!code && (codes[cur] || {}).group === 'sp') return;
    rec.days[day - 1] = code || '';
    await DB.write([{ store: 'attendance', value: rec }]);
  }
  async function fillAttendance(pid, emp, code, kind = 'days') {
    need('attendance.edit');
    period(pid);
    const rec = attRec(pid, emp);
    rec[kind] = rec[kind].map(c => c || code);
    await DB.write([{ store: 'attendance', value: rec }]);
  }
  // Điền một mã công cho nhiều người trong một ngày (chỉ ô đang trống)
  async function fillDay(pid, day, emps, code, kind = 'days') {
    need('attendance.edit');
    period(pid);
    if (day < 1 || day > E.daysIn(pid)) throw new ActionError('Ngày ngoài tháng');
    if (!E.codesOf(D())[code]) throw new ActionError(`Mã công "${code}" chưa có trong danh mục`);
    const ops = emps.map(emp => { const rec = attRec(pid, emp); if (!rec[kind][day - 1]) rec[kind][day - 1] = code; return { store: 'attendance', value: rec }; });
    if (ops.length) await DB.write(ops);
  }

  /* ---------- nhập kho: số tổng tháng, phiếu ngày, giấy đề nghị ---------- */
  async function saveFG(pid, values, extra = {}) {
    need('goods.edit');
    period(pid);
    const v = {};
    E.FG_FIELDS.forEach(f => { v[f.key] = nonNeg(values[f.key], f.label); });
    let lines = null, v10vang = 0;
    if (extra.lines) {
      lines = extra.lines.map(l => {
        if (!E.FG_ZONES[l.zone] || !E.FG_PACKS.some(p => p.id === l.pack) || !E.FG_PRODUCTS.includes(l.product)) throw new ActionError('Ô nhập kho không hợp lệ');
        return { zone: l.zone, pack: l.pack, product: l.product, qty: nonNeg(l.qty, `${E.FG_ZONES[l.zone]} · ${E.FG_PRODUCT_LABEL[l.product]}`) };
      }).filter(l => l.qty);
      v10vang = nonNeg(extra.v10vang, 'SVR10 vàng');
      const cty10 = E.sum(lines.filter(l => l.zone === 'cty' && l.product === 'SVR10'), l => l.qty);
      if (v10vang > cty10 + 1e-9) throw new ActionError(`SVR10 vàng (${v10vang} t) lớn hơn tổng SVR10 Công ty (${cty10} t)`);
    }
    const old = DB.get('finished_goods', pid);
    const rec = Object.assign({ id: pid, period: pid }, old || {}, { values: v, note: extra.note != null ? extra.note : (old && old.note) || '' });
    if (extra.lines) Object.assign(rec, { lines, v10vang });
    await DB.write([{ store: 'finished_goods', value: rec }]);
  }
  // Bảng sản lượng khai thác & chế biến tháng: lưu từng ô nhập tay của dòng lá (trống = xóa ô)
  async function saveFGSum(pid, rowId, field, value) {
    need('goods.edit');
    period(pid);
    const row = E.FG_SUM_ROWS.find(r => r.id === rowId);
    if (!row) throw new ActionError('Dòng không hợp lệ');
    const leaf = !E.FG_SUM_ROWS.some(r => r.parent === rowId);
    const fields = E.FG_SUM_INPUT.concat(['note'], leaf && !row.src ? ['cb'] : []);
    if (!fields.includes(field) || (!leaf && field !== 'note')) throw new ActionError('Ô này tự tính, không nhập tay');
    if (field === 'cuTruoc' && !E.FG_CU_ROWS.includes(rowId)) throw new ActionError('Cán ủ tháng trước chuyển sang chỉ nhập ở dòng SVR10 có cán ủ đông tạp (Công ty, Ia Lâu, Thu mua)');
    const old = DB.get('finished_goods', pid) || { id: pid, period: pid, values: {} };
    const kcs = JSON.parse(JSON.stringify(old.kcs || {}));
    const x = kcs[rowId] = kcs[rowId] || {};
    const sv = String(value == null ? '' : value).trim();
    if (field === 'note') x.note = sv;
    else if (sv === '') delete x[field];
    else {
      const what = `${row.label} · ${(E.FG_SUM_COLS.find(c => c[0] === field) || [])[1] || field}`;
      const v = Math.round(nonNeg(sv, what) * 1e6) / 1e6;
      // Bảng tính theo tấn: tồn / chuyển / cán ủ một dòng từ 1.000 tấn trở lên là nhập nhầm kg (12134 thay vì 12,134)
      if (field !== 'kt' && v >= 1000) throw new ActionError(`${what}: ${v.toLocaleString('vi-VN')} tấn quá lớn — bảng tính theo tấn, có phải ${(v / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 3 })} tấn?`);
      x[field] = v;
    }
    if (!Object.keys(x).length) delete kcs[rowId];
    await DB.write([{ store: 'finished_goods', value: Object.assign({}, old, { kcs }) }]);
  }
  // Thành Công: biên bản đối chiếu mủ nguyên liệu và thành phẩm — một ô nhập tay (trống = xóa ô, ô tự tính quay về số tự cộng)
  async function saveBB(pid, rowId, field, value) {
    need('goods.edit');
    period(pid);
    const row = E.BB_ROWS.find(r => r.id === rowId);
    if (!row || row.head) throw new ActionError('Dòng không hợp lệ');
    if (field !== 'note' && !E.bbInputs(row).includes(field)) throw new ActionError('Ô này tự tính, không nhập tay');
    const old = DB.get('finished_goods', pid) || { id: pid, period: pid, values: {} };
    const bb = JSON.parse(JSON.stringify(old.bb || {}));
    const x = bb[rowId] = bb[rowId] || {};
    const sv = String(value == null ? '' : value).trim().replace(',', '.');
    if (field === 'note') x.note = String(value || '').trim();
    else if (sv === '') delete x[field];
    else x[field] = Math.round(nonNeg(sv, `${row.label} · ${(E.BB_COLS.find(c => c[0] === field) || [])[1] || field}`) * 1e6) / 1e6;
    if (!x.note) delete x.note;
    if (!Object.keys(x).length) delete bb[rowId];
    await DB.write([{ store: 'finished_goods', value: Object.assign({}, old, { bb }) }]);
  }
  const MAX_ATT = 3 * 1024 * 1024;
  const checkAtt = list => (list || []).map(a => {
    if (!a || !a.data || !/^data:(image\/|application\/pdf)/.test(a.data)) throw new ActionError('Chỉ đính kèm ảnh hoặc PDF');
    if (a.data.length * 0.75 > MAX_ATT) throw new ActionError(`File ${a.name} lớn hơn 3 MB`);
    return { name: a.name || 'anh', type: a.type || '', size: a.size || 0, data: a.data, at: a.at || now() };
  });
  function nextSlipCode(pid) {
    const pre = `PNK-${pid.slice(2, 4)}${pid.slice(5)}-`;
    const used = DB.all('fg_slips').filter(t => t.id.startsWith(pre)).map(t => Number(t.id.slice(pre.length)) || 0);
    return pre + String((used.length ? Math.max(...used) : 0) + 1).padStart(4, '0');
  }
  async function saveSlip(input) {
    need('goods.edit');
    const date = String(input.date || '');
    if (!isDate(date)) throw new ActionError('Ngày phiếu không hợp lệ');
    const pid = date.slice(0, 7);
    period(pid);
    const old = input.id ? DB.get('fg_slips', input.id) : null;
    if (old && old.period !== pid) throw new ActionError('Không chuyển phiếu sang tháng khác; hãy xóa và tạo lại');
    if (!E.FG_ZONES[input.zone]) throw new ActionError('Chọn đơn vị: ' + Object.values(E.SLIP_UNITS).join(', '));
    if (input.zone === 'cty' && !E.SLIP_LINES[input.line]) throw new ActionError('Phiếu mủ Công ty cần chọn dây chuyền');
    const rows = (input.rows || []).map(r => {
      const def = E.SLIP_ROWS.find(x => x.id === r.row);
      if (!def) throw new ActionError('Dòng loại mủ không hợp lệ');
      const banh = nonNeg(r.banh, `${def.label} · số bánh`), qty = nonNeg(r.qty, `${def.label} · khối lượng`);
      if (banh && !qty) throw new ActionError(`${def.label}: có số bánh nhưng chưa có khối lượng`);
      // Kết chuyển sang năm sau (nhà máy bật ketChuyen): số bánh / tấn kết chuyển không vượt tổng của dòng
      const kc = fac().ketChuyen ? { kcBanh: nonNeg(r.kcBanh, `${def.label} · số bánh kết chuyển`), kcQty: nonNeg(r.kcQty, `${def.label} · tấn kết chuyển`) } : {};
      if (kc.kcBanh > banh) throw new ActionError(`${def.label}: số bánh kết chuyển (${kc.kcBanh}) lớn hơn số bánh của dòng (${banh})`);
      if (kc.kcQty > qty + 1e-9) throw new ActionError(`${def.label}: tấn kết chuyển (${kc.kcQty}) lớn hơn khối lượng của dòng (${qty})`);
      if (kc.kcBanh && !kc.kcQty) throw new ActionError(`${def.label}: có số bánh kết chuyển nhưng chưa có tấn kết chuyển`);
      if (!kc.kcBanh) delete kc.kcBanh; if (!kc.kcQty) delete kc.kcQty;
      return Object.assign({ row: def.id, banh, qty, quality: String(r.quality || '').trim(), note: String(r.note || '').trim(), pallet: def.canGo ? (r.pallet === 'go' ? 'go' : 'sat') : undefined }, kc);
    }).filter(r => r.qty || r.banh);
    if (!rows.length) throw new ActionError('Phiếu chưa có khối lượng loại mủ nào');
    const rec = Object.assign({}, old || {}, {
      id: old ? old.id : nextSlipCode(pid), period: pid, date, timeFrom: input.timeFrom || '', timeTo: input.timeTo || '',
      zone: input.zone, line: input.zone === 'cty' ? input.line : '', rows,
      signers: Object.assign({ quanDoc: '', kcs: '', phoQuanDoc: '', thuKho: '' }, input.signers || {}),
      photos: checkAtt(input.photos != null ? input.photos : (old && old.photos)), note: input.note || '', createdBy: old ? old.createdBy : ctx.role,
    });
    await DB.write([{ store: 'fg_slips', value: rec }]);
    return rec;
  }
  async function deleteSlip(id) {
    need('goods.edit');
    if (!DB.get('fg_slips', id)) return;
    await DB.write([{ store: 'fg_slips', del: id }]);
  }

  /* ---------- danh mục ---------- */
  async function saveEmployee(input) {
    need('catalog.edit');
    const id = String(input.id || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,20}$/.test(id)) throw new ActionError('Mã nhân viên chỉ gồm chữ, số, gạch (2–20 ký tự)');
    if (!String(input.name || '').trim()) throw new ActionError('Nhập họ tên');
    const old = DB.get('employees', id);
    if (input.isNew && old) throw new ActionError(`Mã ${id} đã tồn tại`);
    if (input.mst && DB.all('employees').some(e => e.mst === input.mst && e.id !== id)) throw new ActionError((root.Factories ? root.Factories.mstLabel() : 'Mã số thuế') + ' đã gán cho nhân viên khác');
    if (!E.DEPTS[input.dept]) throw new ActionError('Chọn bộ phận');
    const gender = input.gender || '';
    if (gender && !E.GENDERS[gender]) throw new ActionError('Giới tính: Nam hoặc Nữ');
    const bankAcc = String(input.bankAcc || '').replace(/\s+/g, '');
    if (bankAcc && !/^[0-9A-Za-z.-]{4,30}$/.test(bankAcc)) throw new ActionError('Số tài khoản chỉ gồm chữ số (4–30 ký tự)');
    const rec = Object.assign({}, old || {}, {
      id, name: input.name.trim().replace(/\s+/g, ' '), gender, mst: input.mst || '', bankAcc, bank: String(input.bank || '').trim(), dept: input.dept, team: input.team || '', title: input.title || '',
      status: input.status || 'dang_lam', start: input.start || '', end: input.end || '',
    });
    if (rec.end && rec.start && rec.end < rec.start) throw new ActionError('Ngày kết thúc trước ngày bắt đầu');
    // Số bảo hiểm (form khấu trừ qua lương): Chư Sê hệ số lương, PC trách nhiệm, % thâm niên vượt khung (lưu dạng 0,05); Thành Công mức lương. Để trống = chưa có
    [['hsl', 'Hệ số lương'], ['pctn', 'PC trách nhiệm'], ['tnvk', '% thâm niên vượt khung'], ['luong', 'Mức lương']].forEach(([k, l]) => {
      if (!(k in input)) return;
      const raw = input[k] == null ? '' : String(input[k]).trim();
      if (raw === '') { delete rec[k]; return; }
      const n = Number(raw.replace(',', '.'));
      if (!isFinite(n) || n < 0) throw new ActionError(l + ' phải là số không âm');
      rec[k] = n;
    });
    await DB.write([{ store: 'employees', value: rec }]);
    return rec;
  }
  function refsOfEmployee(id) {
    const n = [];
    if (DB.all('latex_trips').some(t => t.driver === id)) n.push('phiếu chuyến');
    if (DB.all('factory_shifts').some(s => (s.members || []).some(m => m.emp === id))) n.push('chấm công chế biến');
    if (DB.all('dd_shifts').some(s => (s.members || []).some(m => m.emp === id))) n.push('tổ đánh đông');
    if (DB.all('ck_shifts').some(s => (s.members || []).some(m => m.emp === id))) n.push('chấm công CKCĐ + NT');
    if (DB.all('ct_shifts').some(s => (s.members || []).some(m => m.emp === id))) n.push('chấm công chà thùng');
    if (DB.all('cu_shifts').some(s => (s.members || []).some(m => m.emp === id))) n.push('chấm công cán ủ');
    if (DB.all('xe_shifts').some(s => (s.members || []).some(m => m.emp === id))) n.push('chấm công xe nâng');
    if (DB.all('tsc_shifts').some(s => (s.members || []).some(m => m.emp === id))) n.push('chấm công tổ sản xuất');
    if (DB.all('vt_shifts').some(s => (s.members || []).some(m => m.emp === id))) n.push('công giao nhận vật tư');
    if (DB.all('attendance').some(a => a.emp === id)) n.push('chấm công');
    return n;
  }
  async function deleteEmployee(id) {
    need('catalog.edit');
    const refs = refsOfEmployee(id);
    if (refs.length) throw new ActionError(`Nhân viên đã có dữ liệu (${refs.join(', ')}). Chuyển trạng thái "Nghỉ việc" thay vì xóa.`);
    await DB.del('employees', id);
  }
  async function saveVehicle(input) {
    need('catalog.edit');
    const plate = String(input.plate || '').trim().toUpperCase();
    if (!plate) throw new ActionError('Nhập biển số');
    if (DB.all('vehicles').some(v => v.plate === plate && v.id !== input.id)) throw new ActionError('Biển số đã có trong danh mục');
    const rec = { id: input.id || uid('XE'), plate, type: input.type || '', status: input.status || 'dang_dung' };
    await DB.write([{ store: 'vehicles', value: rec }]);
    return rec;
  }
  // Thêm nhanh biển số từ phiếu giao nhận mủ: xe mới ở trạng thái đang dùng
  async function addVehicle(plateIn) {
    need('vehicle.add');
    const plate = String(plateIn || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!plate) throw new ActionError('Nhập biển số');
    if (!/^[0-9A-Z][0-9A-Z.\-]{3,14}$/.test(plate)) throw new ActionError('Biển số không hợp lệ (vd 81C-123.45)');
    const old = DB.all('vehicles').find(v => v.plate === plate);
    if (old) throw new ActionError(old.status === 'dang_dung' ? 'Biển số đã có trong danh mục' : 'Biển số đang "Ngừng dùng" trong danh mục, nhờ văn phòng mở lại');
    const rec = { id: uid('XE'), plate, type: '', status: 'dang_dung', by: ctx.user || ctx.role };
    await DB.write([{ store: 'vehicles', value: rec }]);
    return rec;
  }
  async function deleteVehicle(id) {
    need('catalog.edit');
    const v = DB.get('vehicles', id);
    if (DB.all('latex_trips').some(t => t.plate === v.plate)) throw new ActionError('Xe đã có phiếu chuyến. Chuyển trạng thái "Ngừng dùng" thay vì xóa.');
    if (DB.all('drivers').some(d => d.vehicle === id)) throw new ActionError('Xe đang là xe mặc định của lái xe');
    await DB.del('vehicles', id);
  }
  async function saveDriver(input) {
    need('catalog.edit');
    const e = DB.get('employees', input.emp);
    if (!e) throw new ActionError('Chọn nhân viên');
    if (DB.all('drivers').some(d => d.emp === input.emp && d.id !== input.id)) throw new ActionError(`${e.name} đã có trong danh mục lái xe`);
    const rec = { id: input.id || uid('LX'), emp: input.emp, vehicle: input.vehicle || '', status: input.status || 'dang_lam' };
    await DB.write([{ store: 'drivers', value: rec }]);
    return rec;
  }
  async function deleteDriver(id) {
    need('catalog.edit');
    const d = DB.get('drivers', id);
    if (DB.all('latex_trips').some(t => t.driver === d.emp)) throw new ActionError('Lái xe đã có phiếu chuyến. Chuyển trạng thái thay vì xóa.');
    await DB.del('drivers', id);
  }
  // Khu vực (vd KV1) và Đội (thuộc một khu vực)
  async function saveRegion(input) {
    need('catalog.edit');
    const name = String(input.name || '').trim();
    if (!name) throw new ActionError('Nhập tên khu vực');
    if (DB.all('regions').some(r => r.name.toLowerCase() === name.toLowerCase() && r.id !== input.id)) throw new ActionError('Tên khu vực bị trùng');
    const rec = { id: input.id || uid('KV'), name, status: input.status || 'dang_dung' };
    await DB.write([{ store: 'regions', value: rec }]);
    return rec;
  }
  async function deleteRegion(id) {
    need('catalog.edit');
    if (DB.all('areas').some(a => a.region === id)) throw new ActionError('Khu vực đang có đội. Chuyển đội sang khu vực khác hoặc chuyển trạng thái "Ngừng dùng".');
    if (DB.all('latex_trips').some(t => t.region === id || E.tripRegions(t).includes(id))) throw new ActionError('Khu vực đã có phiếu chuyến. Chuyển trạng thái "Ngừng dùng" thay vì xóa.');
    await DB.del('regions', id);
  }
  async function saveArea(input) {
    need('catalog.edit');
    const name = String(input.name || '').trim();
    if (!name) throw new ActionError('Nhập tên đội');
    if (!DB.get('regions', input.region)) throw new ActionError('Chọn khu vực của đội');
    if (DB.all('areas').some(a => a.region === input.region && a.name.toLowerCase() === name.toLowerCase() && a.id !== input.id)) throw new ActionError('Tên đội bị trùng trong khu vực');
    const old = input.id ? DB.get('areas', input.id) : null;
    if (old && old.region !== input.region && DB.all('latex_trips').some(t => E.tripTeams(t).some(x => x.area === old.id))) throw new ActionError('Đội đã có phiếu chuyến, không chuyển sang khu vực khác được');
    const rec = { id: input.id || uid('DOI'), name, region: input.region, status: input.status || 'dang_dung' };
    await DB.write([{ store: 'areas', value: rec }]);
    return rec;
  }
  async function deleteArea(id) {
    need('catalog.edit');
    if (DB.all('latex_trips').some(t => E.tripTeams(t).some(x => x.area === id))) throw new ActionError('Đội đã có phiếu chuyến. Chuyển trạng thái "Ngừng dùng" thay vì xóa.');
    await DB.del('areas', id);
  }
  // Tổ (DD, N1, CT…): nhân viên thuộc tổ; tổ đánh đông, nhà máy lấy danh sách người theo tổ
  async function saveTeam(input) {
    need('catalog.edit');
    const id = String(input.id || '').trim().toUpperCase();
    if (!/^[A-ZĐ0-9_-]{1,12}$/.test(id)) throw new ActionError('Mã tổ chỉ gồm chữ, số, gạch (1–12 ký tự)');
    if (!String(input.name || '').trim()) throw new ActionError('Nhập tên tổ');
    if (input.isNew && DB.get('teams', id)) throw new ActionError(`Mã tổ ${id} đã có`);
    if (!E.DEPTS[input.dept]) throw new ActionError('Chọn bộ phận');
    const rec = Object.assign({}, DB.get('teams', id) || {}, { id, name: String(input.name).trim(), dept: input.dept });
    await DB.write([{ store: 'teams', value: rec }]);
    return rec;
  }
  async function deleteTeam(id) {
    need('catalog.edit');
    const n = DB.all('employees').filter(e => e.team === id).length;
    if (n) throw new ActionError(`Tổ đang có ${n} nhân viên. Chuyển nhân viên sang tổ khác trước khi xóa.`);
    await DB.del('teams', id);
  }
  async function deleteCode(id) {
    need('codes.edit');
    const used = DB.all('attendance').some(a => (a.days || []).includes(id) || (a.sang || []).includes(id));
    if (used) throw new ActionError(`Mã công "${id}" đã dùng trong bảng chấm công, không xóa được`);
    const ops = [];
    if (!DB.all('attendance_codes').length) E.DEFAULT_CODES.forEach(c => ops.push({ store: 'attendance_codes', value: c }));
    ops.push({ store: 'attendance_codes', del: id });
    await DB.write(ops);
  }
  async function saveCode(input) {
    need('codes.edit');
    const id = String(input.id || '').trim().toUpperCase();
    if (!id || id.length > 4) throw new ActionError('Mã công 1–4 ký tự');
    if (!E.CODE_GROUPS[input.group]) throw new ActionError('Chọn nhóm công');
    const ops = [];
    if (!DB.all('attendance_codes').length) E.DEFAULT_CODES.forEach(c => ops.push({ store: 'attendance_codes', value: c }));
    ops.push({ store: 'attendance_codes', value: { id, label: input.label || id, group: input.group } });
    await DB.write(ops);
  }

  /* ---------- tháng ---------- */
  async function createPeriod(pid, holidays = []) {
    need('period.create');
    if (!/^\d{4}-\d{2}$/.test(pid)) throw new ActionError('Tháng dạng YYYY-MM');
    if (DB.get('periods', pid)) throw new ActionError('Tháng đã có');
    const [y, m] = pid.split('-').map(Number);
    await DB.write([{ store: 'periods', value: { id: pid, year: y, month: m, holidays: holidays.map(Number).filter(d => d >= 1 && d <= E.daysIn(pid)), note: '' } }]);
  }
  async function setHolidays(pid, days) {
    need('codes.edit');
    const p = period(pid);
    const n = E.daysIn(pid);
    const list = [...new Set(days.map(Number).filter(d => d >= 1 && d <= n))].sort((a, b) => a - b);
    const info = Object.fromEntries(Object.entries(p.holidayInfo || {}).filter(([d]) => list.includes(+d)));
    await DB.write([{ store: 'periods', value: Object.assign({}, p, { holidays: list, holidayInfo: info }) }]);
  }
  // Một ngày lễ: ngày, tên, hệ số nhân (oldDay = ngày đang sửa, đổi ngày thì bỏ ngày cũ)
  async function saveHoliday(pid, input) {
    need('codes.edit');
    const p = period(pid), n = E.daysIn(pid);
    const day = Number(input.day), old = input.oldDay != null && input.oldDay !== '' ? Number(input.oldDay) : null;
    if (!Number.isInteger(day) || day < 1 || day > n) throw new ActionError(`Ngày lễ từ 1 đến ${n}`);
    if (day !== old && (p.holidays || []).includes(day)) throw new ActionError(`Ngày ${day} đã là ngày lễ`);
    const rate = input.rate === '' || input.rate == null ? E.HOL_RATE : nonNeg(String(input.rate).replace(',', '.'), 'Hệ số nhân');
    if (!(rate > 0)) throw new ActionError('Hệ số nhân phải lớn hơn 0');
    const info = Object.assign({}, p.holidayInfo || {});
    if (old != null) delete info[old];
    info[day] = { name: String(input.name || '').trim(), rate };
    const list = [...new Set((p.holidays || []).filter(d => d !== old).concat(day))].sort((a, b) => a - b);
    await DB.write([{ store: 'periods', value: Object.assign({}, p, { holidays: list, holidayInfo: info }) }]);
  }
  async function deleteHoliday(pid, day) {
    const p = period(pid);
    await setHolidays(pid, (p.holidays || []).filter(d => d !== Number(day)));
  }

  /* ---------- chuyển dữ liệu cũ ---------- */
  // Tổ đánh đông trước đây chấm theo ca: gộp các ca cùng ngày + loại mủ + mủ thành một cột "mủ về trong tháng" (công lấy lớn nhất)
  async function migrateTrips() {
    const ops = [];
    let kv = DB.all('regions')[0];
    if (!kv) { kv = { id: 'KV01', name: root.Factories ? root.Factories.cur.name : 'Chư Sê', status: 'dang_dung' }; ops.push({ store: 'regions', value: kv }); }
    DB.all('areas').filter(a => !a.region).forEach(a => { const r = Object.assign({}, a, { region: kv.id }); delete r.source; ops.push({ store: 'areas', value: r }); });
    let n = 0;
    DB.all('latex_trips').filter(t => !t.teams).forEach(t => {
      const r = Object.assign({}, t, { region: kv.id, teams: (t.areas || (t.area ? [Object.assign({ area: t.area }, t.p)] : [])).map(x => ({ area: x.area, n: +x.n || 0, t: +x.t || 0, d: +x.d || 0 })) });
      ['source', 'area', 'areas', 'type'].forEach(k => delete r[k]);
      ops.push({ store: 'latex_trips', value: r }); n++;
    });
    if (ops.length) await DB.write(ops, { noAudit: true });
    return n;
  }
  // Gộp các bản ghi chấm công cũ về cột mới: cùng ngày + cùng cột mới thì hợp danh sách người (công lấy lớn nhất), cộng sản lượng
  async function migrateCrew(kind, isOld, newCols) {
    const C = E.CREWS[kind], keys = C.dims.map(d => d.k);
    const old = DB.all(C.store).filter(isOld);
    if (!old.length) return 0;
    const ops = [];
    const rg = x => (C.region ? x.region || '' : '');
    const groups = E.groupBy(old, x => { const c = newCols(x); return x.date + '|' + rg(x) + '|' + keys.map(k => c[k]).join('|'); });
    Object.values(groups).forEach(list => {
      const cols = newCols(list[0]);
      const exist = DB.all(C.store).find(x => !isOld(x) && x.date === list[0].date && rg(x) === rg(list[0]) && keys.every(k => x[k] === cols[k]));
      const mem = new Map(((exist && exist.members) || []).map(m => [m.emp, +m.w || 0]));
      list.forEach(x => (x.members || []).forEach(m => mem.set(m.emp, Math.max(mem.get(m.emp) || 0, +m.w || 0))));
      const rec = Object.assign({}, exist || list[0], cols, { members: [...mem].map(([emp, w]) => ({ emp, w })),
        note: [...new Set([exist && exist.note].concat(list.map(x => x.note)).filter(Boolean))].join('; ') });
      if (C.sl) rec.sl = Math.round(((exist && +exist.sl) || 0) * 1e6 + E.sum(list, x => +x.sl || 0) * 1e6) / 1e6;
      ['ca', 'ky', 'product', 'viec'].concat(C.region ? [] : ['region']).filter(k => !C.dims.some(d => d.k === k)).forEach(k => delete rec[k]);
      ops.push({ store: C.store, value: rec });
      list.filter(x => x.id !== rec.id).forEach(x => ops.push({ store: C.store, del: x.id }));
    });
    await DB.write(ops, { noAudit: true });
    return old.length;
  }
  async function migrateCanu() {
    const old = DB.all('factory_shifts').filter(x => x.line === 'CANU');
    if (!old.length) return 0;
    const ops = [], out = {};
    old.forEach(x => {
      const loai = 'cong';
      const k = x.date + '|' + loai;
      const rec = out[k] = out[k] || Object.assign({}, DB.all('cu_shifts').find(c => c.date === x.date && c.loai === loai) || { id: 'CU' + x.id, period: x.period, date: x.date, loai, sl: 0, members: [], note: '' });
      rec.members = rec.members.map(m => Object.assign({}, m));
      (x.members || []).forEach(m => { const o = rec.members.find(y => y.emp === m.emp); if (o) o.w = Math.max(+o.w || 0, +m.w || 0); else rec.members.push({ emp: m.emp, w: +m.w || 0 }); });
      rec.sl = Math.round(((+rec.sl || 0) + (+x.sl || 0)) * 1e6) / 1e6;
      rec.note = [...new Set([rec.note, x.note].filter(Boolean))].join('; ');
      ops.push({ store: 'factory_shifts', del: x.id });
    });
    Object.values(out).forEach(r => ops.push({ store: 'cu_shifts', value: r }));
    await DB.write(ops, { noAudit: true });
    return old.length;
  }
  // Quy khô tạp/chén, đông khối, dây, NL trước đây nhập thẳng (kg) → đổi ra DRC % của dòng = quy khô ÷ kg nhà máy nhận
  async function migrateRowQk() {
    const ops = [];
    DB.all('drc_days').filter(r => r.qk && Object.keys(r.qk).length).forEach(r => {
      const nm = (E.drcDay(D(), r.date).nm[r.row]) || {}, drc = Object.assign({}, r.drc || {});
      Object.entries(r.qk).forEach(([k, q]) => { if (drc[k] == null && +nm[k] > 0 && Number.isFinite(+q)) drc[k] = Math.round(+q / nm[k] * 10000) / 100; });
      const rec = Object.assign({}, r, { drc }); delete rec.qk;
      ops.push({ store: 'drc_days', value: rec });
    });
    if (ops.length) await DB.write(ops);
    return ops.length;
  }
  // Thành Công: dữ liệu chấm công các bản trước → Tổ sản xuất, mỗi tổ một cột Công. Tổ đánh đông, tổ cán, đánh đông – cán → cột tổ DD;
  // gia công nhiệt, thành phẩm, PX SVR10-20 (riêng hoặc gộp) → cột của tổ; bản ghi không ghi tổ (tổ sản xuất chung cũ, GCN – TP – SVR10-20 một cột)
  // → theo tổ của từng người; Tổ sản xuất chấm theo loại mủ trước đây (đánh đông – cán RSS1-3 / SVR3L-5) → cột Công của tổ.
  // Cùng người, cùng ngày, cùng cột: cộng công, tối đa congMax (1)
  async function migrateTcCrews() {
    const C = E.CREWS.tsc, T = C.dims[0].opts.map(o => o[0]), FIXED = { tgc_shifts: 'GCN', ttp_shifts: 'TP', tsv_shifts: 'S10' }, src = [];
    const col = to => ({ to, loai: 'cong' });
    DB.all(C.store).filter(x => T.includes(x.to) && x.loai !== 'cong').forEach(x => src.push({ store: C.store, rec: x, parts: [Object.assign(col(x.to), { members: x.members || [] })] }));
    E.TC_OLD_STORES.forEach(st => DB.all(st).forEach(x => {
      const to = ['tdd_shifts', 'tcn_shifts', 'tdc_shifts'].includes(st) ? 'DD' : FIXED[st] || (T.includes(x.to) ? x.to : null);
      if (to) { src.push({ store: st, rec: x, parts: [Object.assign(col(to), { members: x.members || [] })] }); return; }
      const by = {};
      (x.members || []).forEach(m => { const t = (DB.get('employees', m.emp) || {}).team, k = T.includes(t) ? t : 'DD'; (by[k] = by[k] || []).push(m); });
      src.push({ store: st, rec: x, parts: Object.entries(by).map(([k, members]) => Object.assign(col(k), { members })) });
    }));
    if (!src.length) return 0;
    const cap = fac().congMax || Infinity, out = {};
    src.forEach(({ rec, parts }) => parts.forEach(p => {
      const key = `${rec.date}|${p.to}|${p.loai}`;
      if (!out[key]) {
        const ex = DB.all(C.store).find(x => x.date === rec.date && x.to === p.to && x.loai === p.loai);
        out[key] = ex ? Object.assign({}, ex, { members: ex.members.map(m => Object.assign({}, m)) }) : { id: `TSC-${rec.id}-${p.to}`, period: rec.date.slice(0, 7), date: rec.date, to: p.to, loai: p.loai, members: [], note: '' };
      }
      const t = out[key];
      p.members.forEach(m => { const o = t.members.find(y => y.emp === m.emp), w = (o ? o.w : 0) + (+m.w || 0); if (o) o.w = Math.min(cap, Math.round(w * 1e6) / 1e6); else t.members.push({ emp: m.emp, w: Math.min(cap, w) }); });
      if (rec.note) t.note = [...new Set([t.note, rec.note].filter(Boolean))].join('; ');
    }));
    await DB.write(src.map(s => ({ store: s.store, del: s.rec.id })).concat(Object.values(out).map(v => ({ store: C.store, value: v }))), { noAudit: true });
    return src.length;
  }
  // NM Chư Sê: bỏ số mẫu T10/2026 đã nạp từ dữ liệu demo (tháng 10 để nhập số thật). Chỉ xóa bản ghi có dấu hiệu của dữ liệu mẫu:
  // phiếu GN-2610-0001…0005 giờ về 15:20 chưa xác nhận; chế biến / cán ủ ghi chú "SL theo file lương T10 · công mẫu"; phiếu nhập kho ghi chú
  // "Theo file lương T10"; chấm công CKCĐ, chà thùng, xe nâng mã CK|CT|XE-2610-001… (bản ghi người dùng nhập có mã khác)
  async function clearDemoT10() {
    if (root.Factories && root.Factories.cur.id !== 'chuse') return 0;
    const P = '2026-10', MARK = 'SL theo file lương T10 · công mẫu';
    const ops = [];
    const del = (store, f) => DB.all(store).filter(x => x.period === P && f(x)).forEach(x => ops.push({ store, del: x.id }));
    del('latex_trips', t => /^GN-2610-000[1-5]$/.test(t.id) && t.time === '15:20' && !t.confirm);
    del('factory_shifts', x => x.note === MARK);
    del('cu_shifts', x => x.note === MARK);
    del('fg_slips', x => /^PNK-2610-\d{4}$/.test(x.id) && x.note === 'Theo file lương T10');
    ['ck_shifts', 'ct_shifts', 'xe_shifts'].forEach(st => del(st, x => /^(CK|CT|XE)-2610-\d{3}$/.test(x.id)));
    if (ops.length) await DB.write(ops, { noAudit: true });
    return ops.filter(o => o.store !== 'meta').length;
  }
  // Bản ghi cán ủ chưa có nhóm: gộp các cột cũ cùng ngày (công lớn nhất, cộng sản lượng) rồi tách theo nhóm tháng; ghép vào cột nhóm đã có cùng ngày
  async function migrateCuGroups() {
    const C = E.CREWS.cu, old = DB.all(C.store).filter(x => !E.CU_GROUPS.includes(x.nhom));
    if (!old.length) return 0;
    const ops = [], snap = D();
    Object.values(E.groupBy(old, x => x.date)).forEach(list => {
      const mem = new Map();
      list.forEach(x => (x.members || []).forEach(m => mem.set(m.emp, Math.max(mem.get(m.emp) || 0, +m.w || 0))));
      const one = Object.assign({}, list[0], { members: [...mem].map(([emp, w]) => ({ emp, w })), sl: Math.round(E.sum(list, x => +x.sl || 0) * 1e6) / 1e6,
        note: [...new Set(list.map(x => x.note).filter(Boolean))].join('; ') });
      E.cuSplit(snap, one).forEach(r => {
        const ex = DB.all(C.store).find(x => x.date === r.date && x.nhom === r.nhom && (x.dv || 'CS') === r.dv);
        if (ex) {
          const ms = ex.members.map(m => Object.assign({}, m));
          r.members.forEach(m => { const o = ms.find(y => y.emp === m.emp); if (o) o.w = Math.max(o.w, m.w); else ms.push(m); });
          ops.push({ store: C.store, value: Object.assign({}, ex, { members: ms, sl: Math.round(((+ex.sl || 0) + (+r.sl || 0)) * 1e6) / 1e6 }) });
        } else ops.push({ store: C.store, value: r });
      });
      list.forEach(x => { if (!ops.some(o => o.value && o.value.id === x.id)) ops.push({ store: C.store, del: x.id }); });
    });
    await DB.write(ops, { noAudit: true });
    return old.length;
  }
  // Mã công mới (LĐ, N) — bổ sung một lần, ghi cờ ở meta để mã đã xóa không quay lại.
  // Tổ "Lái xe vật tư" (LXVT) của bản 240847d tạo nhầm (lái xe vật tư là công vận chuyển vật tư của lái xe chở mủ) → xóa nếu chưa có ai
  async function migrateAdded() {
    const ops = [];
    if (!DB.get('meta', 'added1')) {
      ops.push({ store: 'meta', value: { id: 'added1', at: now() } });
      if (DB.all('attendance_codes').length) E.DEFAULT_CODES.filter(c => E.ADDED_CODES.includes(c.id) && !DB.get('attendance_codes', c.id)).forEach(c => ops.push({ store: 'attendance_codes', value: c }));
    }
    if (DB.get('teams', 'LXVT') && !DB.all('employees').some(e => e.team === 'LXVT')) ops.push({ store: 'teams', del: 'LXVT' });
    // Thành Công: mã CĐ (Chế độ) — chấm ở cột "Chấm công khác" của Giao nhận vật tư, tính Lương chế độ (mục Lương khác của báo cáo lương)
    if (root.Factories && root.Factories.cur.id === 'thanhcong' && !DB.get('meta', 'addedCd') && DB.all('attendance_codes').length) {
      ops.push({ store: 'meta', value: { id: 'addedCd', at: now() } });
      if (!DB.get('attendance_codes', 'CĐ')) ops.push({ store: 'attendance_codes', value: { id: 'CĐ', label: 'Chế độ', group: 'nghi' } });
    }
    // Thành Công: mã CĐM (Chế độ muộn) — ngày chấm CĐM tính vào Lương chế độ của tháng liền sau
    if (root.Factories && root.Factories.cur.id === 'thanhcong' && !DB.get('meta', 'addedCdm') && DB.all('attendance_codes').length) {
      ops.push({ store: 'meta', value: { id: 'addedCdm', at: now() } });
      if (!DB.get('attendance_codes', 'CĐM')) ops.push({ store: 'attendance_codes', value: { id: 'CĐM', label: 'Chế độ muộn', group: 'nghi' } });
    }
    if (ops.length) await DB.write(ops, { noAudit: true });
    return ops.length;
  }
  // Thành Công: số CCDC (lưu ở mst, ghi đè mã số thuế cũ), số tài khoản, ngân hàng theo danh sách nhà máy gửi 17/11/2026 (js/seed-thanhcong.js).
  // Chạy một lần (cờ meta tcCcdc1): khớp theo họ tên; người chưa có trong Danh mục thì thêm mới (tổ, chức danh theo danh sách).
  async function migrateTcCcdc() {
    if (!root.Factories || root.Factories.cur.id !== 'thanhcong' || !root.SEED_TC || DB.get('meta', 'tcCcdc1')) return 0;
    const emps = DB.all('employees');
    if (!emps.length) return 0; // CSDL trống: dữ liệu mẫu (seed) đã có sẵn số mới
    const nm = s => String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi-VN');
    const byName = {}; emps.slice().sort((a, b) => a.id.localeCompare(b.id)).forEach(e => { (byName[nm(e.name)] = byName[nm(e.name)] || []).push(e); });
    let next = Math.max(0, ...emps.map(e => /^NV\d+$/.test(e.id) ? +e.id.slice(2) : 0));
    const ops = [{ store: 'meta', value: { id: 'tcCcdc1', at: now() } }];
    root.SEED_TC.emps.filter(s => s.bankAcc || s.bank).forEach(s => {
      const set = { mst: s.mst || '', bankAcc: s.bankAcc || '', bank: s.bank || '' }, hit = byName[nm(s.name)];
      if (hit) { hit.forEach(e => { if (e.mst !== set.mst || (e.bankAcc || '') !== set.bankAcc || (e.bank || '') !== set.bank) ops.push({ store: 'employees', value: Object.assign({}, e, set) }); }); return; }
      const t = DB.get('teams', s.team) || {};
      ops.push({ store: 'employees', value: Object.assign({ id: 'NV' + String(++next).padStart(3, '0'), name: s.name, gender: '', dept: t.dept || 'CB', team: t.id ? s.team : '', title: s.title || 'Công nhân', status: 'dang_lam', start: '', end: '' }, set) });
    });
    // mã cũ của người khác trùng số CCDC mới thì bỏ trống (tránh hai người cùng mã)
    const mine = new Set(ops.filter(o => o.store === 'employees').map(o => o.value.id)), newCc = new Set(ops.filter(o => o.store === 'employees').map(o => o.value.mst).filter(Boolean));
    emps.filter(e => !mine.has(e.id) && e.mst && newCc.has(e.mst) && !root.SEED_TC.emps.some(s => nm(s.name) === nm(e.name))).forEach(e => ops.push({ store: 'employees', value: Object.assign({}, e, { mst: '' }) }));
    await DB.write(ops);
    return ops.length - 1;
  }
  // Thành Công: Mức lương (đóng BHXH, YT, TN) của nhân viên theo danh sách nhà máy gửi (Book1, js/seed-thanhcong.js emps[].luong).
  // Chạy một lần (cờ meta tcLuong1): khớp theo họ tên, ghi đè mức lương đang có trong Danh mục nhân viên.
  async function migrateTcLuong() {
    if (!root.Factories || root.Factories.cur.id !== 'thanhcong' || !root.SEED_TC || DB.get('meta', 'tcLuong1')) return 0;
    const emps = DB.all('employees');
    if (!emps.length) return 0; // CSDL trống: dữ liệu mẫu (seed) đã có sẵn mức lương
    const nm = s => String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi-VN');
    const L = {}; root.SEED_TC.emps.forEach(s => { if (s.luong != null) L[nm(s.name)] = +s.luong; });
    const ops = [{ store: 'meta', value: { id: 'tcLuong1', at: now() } }];
    emps.forEach(e => { const v = L[nm(e.name)]; if (v != null && +e.luong !== v) ops.push({ store: 'employees', value: Object.assign({}, e, { luong: v }) }); });
    await DB.write(ops);
    return ops.length - 1;
  }
  async function migrate() {
    const nt = await migrateTrips() + await migrateRowQk() + await migrateTcCrews();
    // Bổ sung danh mục (mã công mới, dọn tổ tạo nhầm) — không tính vào số bản ghi chuyển đổi
    await migrateAdded();
    // Thành Công: số CCDC, số tài khoản, ngân hàng của nhân viên (một lần)
    await migrateTcCcdc();
    // Thành Công: mức lương đóng BHXH, YT, TN của nhân viên (một lần)
    await migrateTcLuong();
    // Tổ đánh đông: trước chia theo ca / mủ tháng trước / chủng loại / thu mua → nay chỉ 2 cột mủ Công ty, mủ Ia Lâu
    // Mẫu lương 20/10: đánh đông chuyển sang 2 cột mủ nước / đông tạp — cột Công ty cũ vào mủ nước, Ia Lâu vào đông tạp
    const nd = await migrateCrew('dd', x => 'ca' in x || 'ky' in x || 'product' in x || !E.DD_SOURCES[x.source], x => ({ source: x.source === 'ial' || x.source === 'tap' ? 'tap' : 'nuoc' }));
    // Chế biến: mã loại mủ cũ → dây chuyền 2 tấn (Mủ SVR3L + 10) / 1,5 tấn (Mủ SVR10 khai thác / thu mua); cán ủ cũ tách khỏi DC 1,5 tấn
    const nn = await migrateCrew('nm', x => !!E.NM_LOAI_OLD[x.loai], x => ({ line: E.NM_LOAI_OLD[x.loai][0], loai: E.NM_LOAI_OLD[x.loai][1] }));
    // Cán ủ tách khỏi Nhà máy: cột dây chuyền "Cán ủ" cũ chuyển sang phân hệ Cán ủ (cùng ngày cùng cột thì gộp người, cộng sản lượng)
    let ncu = await migrateCanu();
    // Cán ủ không chia loại thành phẩm mà chia theo nhóm: cột cũ (một cột công hoặc 3 cột loại mủ) → mỗi nhóm N1 / N2 / N3 một cột
    ncu += await migrateCuGroups() + await clearDemoT10();
    // Cán ủ chia thêm 3 đơn vị Chư Sê / Thu mua / Ia Lâu: cột nhóm cũ (chưa có đơn vị) → đơn vị Chư Sê
    ncu += await migrateCrew('cu', x => E.CU_GROUPS.includes(x.nhom) && !x.dv, x => ({ nhom: x.nhom, dv: 'CS' }));
    // CKCĐ + NT, chà thùng, xe nâng: cột cũ (khai thác / thu mua, theo việc) → 3 cột Mủ SVR3L + 10 / Mủ SVR10 / RSS (cùng ngày cùng cột thì gộp người, cộng sản lượng)
    let nc = 0;
    for (const k of ['ck', 'ct']) nc += await migrateCrew(k, x => 'viec' in x || !E.crewOpts(k, 'loai').some(o => o[0] === x.loai), x => ({ loai: E.mu3Of(x.loai) }));
    // Xe nâng: chấm theo 3 vùng — cột cũ chuyển về vùng × thành phẩm (SVR3L + 10 → vùng xe nâng, SVR10 → xúc lật cán ủ)
    nc += await migrateCrew('xe', x => !E.crewOpts('xe', 'loai', x).some(o => o[0] === x.loai), x => { const [viec, loai] = E.xeOf(x.loai); return { viec, loai }; });
    // Khu vực mang tên nhà máy ("Chư Sê", "Thành Công") đổi thành KV1 (giữ đội, phiếu, chấm công đang gắn), thêm KV2…KVn nếu chưa có (Chư Sê 6, Thành Công 8)
    let nkv = 0;
    const fac = root.Factories ? root.Factories.cur : { name: 'Chư Sê', regions: 6 };
    const kvCs = fac.regions && DB.all('regions').find(r => r.name === fac.name);
    if (kvCs) {
      const ops = [{ store: 'regions', value: Object.assign({}, kvCs, { name: 'KV1' }) }];
      for (let i = 2; i <= fac.regions; i++) if (!DB.all('regions').some(r => r.name === 'KV' + i) && !DB.get('regions', 'KV0' + i)) ops.push({ store: 'regions', value: { id: 'KV0' + i, name: 'KV' + i, status: 'dang_dung' } });
      await DB.write(ops);
      nkv = ops.length;
    }
    // NM Chư Sê: tổ Xe nâng (XE): chuyển lái xe nâng còn ở tổ Đánh đông (dữ liệu cũ)
    let nxe = 0;
    if (!root.Factories || root.Factories.cur.id === 'chuse') {
      const ops = [];
      if (!DB.get('teams', 'XE')) ops.push({ store: 'teams', value: { id: 'XE', name: 'Xe nâng + xe múc', dept: 'CB' } });
      DB.all('employees').filter(e => [].includes(e.name.normalize('NFC').trim()) && e.team !== 'XE')
        .forEach(e => ops.push({ store: 'employees', value: Object.assign({}, e, { team: 'XE', dept: 'CB', title: 'Lái xe nâng' }) }));
      if (ops.length) { await DB.write(ops); nxe = ops.length; }
    }
    // Đội cũ "Đội 1…5" → tên đội thật theo số: 1 Ia Glai, 2 Ia Tiêm, 3 Ia Hlốp, 4 Ia Ko, 5 Ia Lâu (chỉ nhà máy không khai báo danh sách đội riêng —
    // Thành Công có "Đội 1", "Đội 5" thật). Tên thật đã có ở đội khác (vd Chư Sê đã có Ia Lâu) thì đội cũ chuyển "Ngừng dùng" (giữ phiếu cũ)
    const REN = ['Ia Glai', 'Ia Tiêm', 'Ia Hlốp', 'Ia Ko', 'Ia Lâu'];
    const numOf = a => { const m = !fac.areas && /^Đội\s*([1-5])$/.exec(String(a.name || '').normalize('NFC').trim()); return m ? +m[1] : 0; };
    const taken = new Set(DB.all('areas').filter(a => !numOf(a)).map(a => a.name.normalize('NFC').trim()));
    const ren = [];
    DB.all('areas').filter(numOf).sort((a, b) => numOf(a) - numOf(b)).forEach(a => {
      const name = REN[numOf(a) - 1];
      if (taken.has(name)) { if (a.status !== 'ngung') ren.push(Object.assign({}, a, { status: 'ngung' })); }
      else { taken.add(name); ren.push(Object.assign({}, a, { name })); }
    });
    if (ren.length) await DB.write(ren.map(a => ({ store: 'areas', value: a })));
    // Nhà máy có danh sách đội riêng (Thành Công): CSDL chưa có đội nào trong danh sách (còn 5 đội mẫu của Chư Sê) → thêm các đội của nhà máy;
    // đội cũ chưa có phiếu thì xóa, đã có phiếu thì chuyển "Ngừng dùng" (giữ phiếu cũ)
    let nar = 0;
    const own = fac.areas, nm = s => String(s || '').normalize('NFC').trim().toLowerCase();
    if (own && !DB.all('areas').some(a => own.some(n => nm(n) === nm(a.name)))) {
      const used = id => DB.all('latex_trips').some(t => E.tripTeams(t).some(x => x.area === id));
      const kv = (DB.get('regions', 'KV01') || DB.all('regions')[0] || {}).id;
      const ops = DB.all('areas').map(a => (used(a.id) ? { store: 'areas', value: Object.assign({}, a, { status: 'ngung' }) } : { store: 'areas', del: a.id }))
        .concat(own.map((name, i) => ({ store: 'areas', value: { id: 'D' + String(i + 1).padStart(2, '0'), name, region: kv, status: 'dang_dung' } })).filter(o => !DB.get('areas', o.value.id)));
      await DB.write(ops);
      nar = ops.length;
    }
    // Đội nhà máy đã bỏ (Thành Công: Đội 1, Đội Kdang11): chưa có phiếu thì xóa, đã có phiếu thì chuyển "Ngừng dùng"
    const drop = (fac.areasDrop || []).map(nm);
    if (drop.length) {
      const used = id => DB.all('latex_trips').some(t => E.tripTeams(t).some(x => x.area === id));
      const ops = DB.all('areas').filter(a => a.status !== 'ngung' && drop.includes(nm(a.name)))
        .map(a => (used(a.id) ? { store: 'areas', value: Object.assign({}, a, { status: 'ngung' }) } : { store: 'areas', del: a.id }));
      if (ops.length) { await DB.write(ops); nar += ops.length; }
    }
    // Định mức Tổ sản xuất cũ (tc_sx, đơn giá chung) → định mức, đơn giá từng tổ (cùng mã dòng); bảng từng tổ đã sửa thì giữ
    const oldR = DB.all('rates').filter(r => r.module === 'tc_sx');
    if (oldR.length) await DB.write(oldR.flatMap(r => (E.TC_SX_SPLIT[r.key] || []).filter(m => !DB.get('rates', `${m}|${r.key}`))
      .map(m => ({ store: 'rates', value: { id: `${m}|${r.key}`, module: m, key: r.key, value: r.value } }))).concat(oldR.map(r => ({ store: 'rates', del: r.id }))));
    // Tổ đánh đông không chia khu vực nữa: bỏ khu vực của bản ghi cũ, cùng ngày cùng cột ở các khu vực thì gộp người (công lớn nhất)
    const ndk = await migrateCrew('dd', x => 'region' in x, x => ({ source: x.source }));
    await loadRealData();
    return nt + nd + nn + ncu + nc + nkv + nxe + ren.length + nar + oldR.length + ndk;
  }

  // Số thật lấy từ app nhập liệu: T10/2026 (js/seed-t10-thucte.js), T11/2026 đang nhập dở (js/seed-t11-thucte.js). Mỗi tháng nạp một lần
  // khi tháng đó của CSDL demo còn trống (chưa có phiếu, chấm công nào); tháng đã có số người dùng nhập thì không nạp
  // (muốn xem số thật: ☰ Dữ liệu → Đặt lại dữ liệu demo). Kỳ T11 chưa có thì tạo; xe, định mức đã có cùng mã thì giữ
  async function loadReal(P, R, flag) {
    const fid = root.Factories ? root.Factories.cur.id : 'chuse', src = R && R[fid];
    if (!src || DB.get('meta', flag)) return 0;
    if (!DB.get('periods', P) && !(src.periods || []).some(x => x.id === P)) return 0;
    const ops = [];
    if (!DB.STORES.some(s => !['meta', 'audit_logs'].includes(s) && DB.all(s).some(x => x.period === P))) {
      Object.entries(src).forEach(([store, list]) => list.forEach(v => {
        const cur = DB.get(store, v.id);
        if (cur && store === 'periods' && !(cur.holidays || []).length && (v.holidays || []).length) ops.push({ store, value: Object.assign({}, cur, { holidays: v.holidays, holidayInfo: v.holidayInfo }) });
        else if (!cur && !ops.some(o => o.store === store && o.value.id === v.id)) ops.push({ store, value: v });
      }));
    }
    ops.push({ store: 'meta', value: { id: flag, at: new Date().toISOString(), n: ops.length } });
    await DB.write(ops, { noAudit: true });
    return ops.length - 1;
  }
  async function loadRealData() {
    return await loadReal('2026-10', root.SEED_T10_REAL, 't10real') + await loadReal('2026-11', root.SEED_T11_REAL, 't11real');
  }

  /* ---------- dữ liệu ---------- */
  const factory = () => (root.Factories ? root.Factories.cur : null);
  async function resetDemo() { need('data.admin'); await DB.load(root.Seed.build(factory())); await loadRealData(); }
  // Bản sao lưu ghi nhà máy; không cho khôi phục bản của nhà máy khác (bản cũ chưa ghi nhà máy là của Chư Sê)
  function backup() { need('data.admin'); const f = factory(); return Object.assign(DB.exportJSON(), f ? { factory: f.id, factoryName: f.name } : {}); }
  async function restore(obj) {
    need('data.admin');
    const f = factory(), of = obj && obj.app === 'nhaplieu-chuse' ? (obj.factory || 'chuse') : null;
    if (f && of && of !== f.id) throw new ActionError(`Bản sao lưu của NM ${(root.Factories.byId(of) || { name: of }).name}, không khôi phục vào NM ${f.name}. Đổi nhà máy ở thanh trên trước.`);
    await DB.importJSON(obj); await migrate();
  }

  root.Actions = {
    ROLES, CREW_LEADERS, GROUP_LEADERS, TEAM_LEADERS, NM_GROUPS, leaderRole, leaderRoles, leaderGroup, PERM, PERM_LABEL, ctx, can, need, ActionError, plabel,
    saveTrip, confirmTrip, reopenTrip, deleteTrip, saveDrc,
    saveThuMua, deleteThuMua, saveLuong, saveQk, saveCrewGroups, saveCrewMonthSl, saveRate, saveCrew, deleteCrew, copyCrewDay, saveDD, deleteDD, copyDDDay, setAttendance, setSangMany, fillAttendance, fillDay,
    saveFG, saveFGSum, saveBB, saveSlip, deleteSlip,
    saveEmployee, deleteEmployee, saveVehicle, addVehicle, deleteVehicle, saveDriver, deleteDriver, saveRegion, deleteRegion, saveArea, deleteArea, saveTeam, deleteTeam, saveCode, deleteCode,
    setCrewCode, createPeriod, setHolidays, saveHoliday, deleteHoliday, resetDemo, backup, restore, migrate,
    setRole(role, extra = {}) { ctx.role = role; Object.assign(ctx, extra); DB.setActor({ role, user: ctx.user }); },
  };
})(typeof window !== 'undefined' ? window : globalThis);

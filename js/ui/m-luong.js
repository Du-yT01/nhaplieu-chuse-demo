/* Phân hệ lương — NM CBCS Chư Sê, NM CBCS Thành Công
   3 tab: Các khoản khấu trừ qua lương · Dữ liệu lương các tháng trước · Báo cáo lương (đăng ký sau cùng → đánh số tiếp sau các phân hệ của app).
   Cần: js/db.js có 2 store luong_khautru, luong_cu; css/luong.css; js/engine.js có các dòng định mức bổ sung (laixe, luong_cs, luong_tc, …). */
(function () {
'use strict';
/* ======================================================================
   PHÂN HỆ LƯƠNG (3 tab): Các khoản khấu trừ qua lương · Dữ liệu lương các tháng trước · Báo cáo lương
   Chạy trong app nhập liệu: đọc dữ liệu bằng App.D() + hàm Engine (E) của app, ghi số tải lên vào 2 store
   luong_khautru, luong_cu. Định mức, đơn giá lấy ở Danh mục › Định mức & đơn giá (E.rateList, theo tháng).
   ====================================================================== */
const AE = window.Engine, AF = window.Factories, ADB = window.DB;
const IS_APP = true;

/* ---------- 1. tiện ích ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const vn = (x, a, b) => (+x || 0).toLocaleString('vi-VN', { minimumFractionDigits: a, maximumFractionDigits: b == null ? a : b });
const fmt = x => Math.round(+x || 0).toLocaleString('vi-VN');
const fc = x => vn(x, 2), f1 = x => vn(x, 1), f3 = x => vn(x, 3), fdm = x => vn(x, 2, 4);
const fM = x => f1((+x || 0) / 1e6);
const pct = x => f1(x) + '%';
const mLbl = m => m.slice(5) + '/' + m.slice(0, 4);
const chg = (a, b) => (b ? (a - b) / b * 100 : null);
const dTxt = p => (p == null ? '<span class="muted">–</span>' : `<span class="${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${f1(Math.abs(p))}%</span>`);
const daysIn = m => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
const sumBy = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const noMark = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
function split(fund, w) { const T = Object.values(w).reduce((a, b) => a + b, 0), o = {}; for (const k in w) o[k] = T ? fund * w[k] / T : 0; return o; }
const toast = (msg, kind) => App.toast(msg, kind);
const pad2 = d => String(d).padStart(2, '0');

/* ---------- 2. cấu hình hiển thị theo nhà máy (bộ phận, mẫu in, nội dung chuyển khoản) ---------- */
const FAC = {
  chuse: {
    id: 'chuse', name: 'Chư Sê', full: 'NM CBCS Chư Sê',
    groups: [{ k: 'LX', name: 'Lái xe chở mủ' }, { k: 'DD', name: 'Tổ đánh đông' }, { k: 'CB', name: 'Chế biến' }, { k: 'CK', name: 'CKCĐ + NT' }, { k: 'CT', name: 'Chà thùng' }, { k: 'XN', name: 'Xe nâng' }],
    ck: 'CTY TNHH MTV CAO SU CHU SE - TT TIEN LUONG, AGC THANG {mm}/{yyyy} - NMCBCS',

    // người ký trên mẫu in (file "LƯƠNG THÁNG 09.10.2026 NMCBCS.xlsx", sheet Lương), điền tên vào đây nếu muốn in tên; ô trống = chỉ có chức danh
    ky: { lapBieu: '', quanDoc: '', ldtl: '', ktLuong: '' },
  },
  thanhcong: {
    // tổ nghiệm thu và người ký trên mẫu in (file lương T9/2026), sửa tại đây khi thay đổi
    nt: [['', 'Quản đốc'], ['', 'Phó Quản đốc']],
    id: 'thanhcong', name: 'Thành Công', full: 'NM CBCS Thành Công',
    groups: [{ k: 'DD', name: 'Tổ đánh đông – cán' }, { k: 'TP', name: 'Tổ thành phẩm' }, { k: 'GCN', name: 'Tổ gia công nhiệt' }, { k: 'S10', name: 'Phân xưởng SVR10-20' }, { k: 'LX', name: 'Lái xe mủ' }],
    ck: 'CTY TNHH MTV CAO SU CHƯ SÊ - TT TIEN LUONG, AGC THANG {mm}/{yyyy} - NM.',
  },
};
const GCOL = { LK: 'var(--c7)', LX: 'var(--c6)', DD: 'var(--c1)', CB: 'var(--c3)', CK: 'var(--c5)', CT: 'var(--c7)', XN: 'var(--c4)', TP: 'var(--c2)', GCN: 'var(--c5)', S10: 'var(--c3)' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const HT_CATS = [['3L', 'SVR3L + 10 Công ty'], ['10', 'SVR10 Công ty'], ['RSS', 'Mủ RSS'], ['KHAC', 'Lái máy'], ['LK', 'Lương khác'], ['PAL', 'Đóng pallet'], ['TM3L', 'Thu mua SVR3L'], ['TM10', 'Thu mua SVR10']];

/* ---------- 3. ngữ cảnh lấy từ app: nhà máy, tháng, nhân viên, ngày lễ ---------- */
const CUR = () => AF.cur.id;
// Tên cột mã định danh theo nhà máy: Chư Sê "Mã số thuế", Thành Công "Số CCDC" (Factories.mstLabel)
const MST_L = f => (AF.mstLabel ? AF.mstLabel(f) : 'Mã số thuế');
// Thành Công: mã chấm công "CĐ" (Chế độ) → Lương chế độ (mục Lương khác); "CĐM" (Chế độ muộn) → tính vào Lương chế độ của tháng liền sau
const CD_CODE = 'CĐ', CDM_CODE = 'CĐM';
const D_ = () => App.D();
const PERIODS = () => (D_().periods || []).map(p => p.id).sort();
const appHasData = m => { const D = D_(); return ['factory_shifts', 'dd_shifts', 'ck_shifts', 'ct_shifts', 'cu_shifts', 'xe_shifts', 'tsc_shifts', 'vt_shifts', 'fg_slips', 'latex_trips']
  .some(s => (D[s] || []).some(x => x.period === m)); };
// MONTHS: các tháng có số trên app (dùng cho biểu đồ, so sánh tháng trước); ALL_MONTHS: mọi tháng đã tạo trên app
let MONTHS = [], ALL_MONTHS = [];
const hasApp = m => MONTHS.includes(m);
// Chư Sê: tháng bắt đầu tính lái xe, đánh đông, cán ủ theo tỷ lệ tính lương, phần còn lại của từng người chuyển tháng sau
const L2_FROM = '2026-10';
const holOf = m => AE.holidayList((D_().periods || []).find(p => p.id === m)).map(h => ({ d: h.day, name: h.name || 'Ngày lễ', r: h.rate }));
const holRate = (m, d) => { const h = holOf(m).find(x => x.d === d); return h ? h.r : 0; };
const holTxt = m => holOf(m).map(h => `${pad2(h.d)}/${m.slice(5)} ${h.name} ×${h.r}`).join(', ');
// Bộ phận của nhân viên trong báo cáo (theo tổ / bộ phận ở Danh mục › Nhân viên); người ngoài các bộ phận này không vào bảng lương công nhân
function groupOf(e, f) {
  if (f === 'chuse') { if (e.dept === 'LX' || e.team === 'LX') return 'LX'; if (e.dept === 'CKCD' || e.team === 'CKCD') return 'CK'; if (e.team === 'DD') return 'DD'; if (e.team === 'CT') return 'CT'; if (e.team === 'XE') return 'XN'; if (e.dept === 'CB') return 'CB'; return null; }
  if (e.team === 'LX' || e.dept === 'LX') return 'LX';
  return ['DD', 'TP', 'GCN', 'S10'].includes(e.team) ? e.team : null;
}
const EMP = {};
function refreshCtx() {
  const D = D_(), f = CUR(), m = App.pid;
  ALL_MONTHS = PERIODS();
  MONTHS = ALL_MONTHS.filter(appHasData);
  const nhom = f === 'chuse' ? (AE.monthGroups(D, 'nm', m) || {}) : {};
  EMP[f] = (D.employees || []).map(e => ({ e, k: groupOf(e, f) })).filter(x => x.k && (x.e.status !== 'nghi_viec' || x.e.end >= m))
    .map(({ e, k }) => ({ id: e.id, name: e.name, gender: e.gender || '', k, title: e.title || (k === 'LX' ? 'Lái xe' : 'Công nhân'), mst: e.mst || '', bankAcc: e.bankAcc || '', bank: e.bank || '', nhom: nhom[e.id] || (['N1', 'N2', 'N3'].includes(e.team) ? e.team : ''),
      dm: Object.fromEntries((DM_BH[f] || []).filter(x => e[x] != null && e[x] !== '').map(x => [x, +e[x]])) }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
/* Phạm vi xem lương theo vai trò: kế toán, lãnh đạo xem cả nhà máy; tổ trưởng, lái xe chỉ xem bộ phận mình (k của FAC[f].groups)
   — chỉ tab Báo cáo lương › Bảng lương và phiếu lương; không có các bảng tổng cả nhà máy, tab khấu trừ, dữ liệu cũ */
const ROLES_ALL = ['ketoan', 'lanhdao'];
const SCOPE = () => {
  const NM = ((window.Actions || {}).NM_GROUPS || []);
  return {
    chuse: Object.assign({ tt_dd: 'DD', tt_ck: 'CK', tt_ct: 'CT', tt_xe: 'XN', tt_cu: 'CB', laixe: 'LX' }, Object.fromEntries(NM.map(g => ['tt_nm_' + g, 'CB']))),
    thanhcong: { tt_tsc_DD: 'DD', tt_tsc_TP: 'TP', tt_tsc_GCN: 'GCN', tt_tsc_S10: 'S10', laixe: 'LX' },
  };
};
// null = xem cả nhà máy; mã bộ phận = chỉ bộ phận đó
const scope = () => { const r = (window.Actions && window.Actions.ctx.role) || ''; return ROLES_ALL.includes(r) ? null : (SCOPE()[CUR()] || {})[r] || '-'; };
const empOf = (f, id) => (EMP[f] || []).find(e => e.id === id);
const gName = (f, k) => (FAC[f].groups.find(g => g.k === k) || {}).name || k;

/* ---------- 4. định mức, đơn giá theo tháng (Danh mục › Định mức & đơn giá của app) ----------
   Số mặc định dự phòng theo file lương T9/2026 khi Danh mục chưa có dòng đó. */
const RATE_FALLBACK = {
  dongdong: { '3L': 0.65, '10': 0.35, RSS: 0.94, dg: 209192 }, canu: { dm: 0.5, dg: 209192 }, ckcd: { '3L': 0.22, '10': 0.4, RSS: 0.26, dg: 209192 }, chathung: { '3L': 0.09, '10': 0.2, dg: 209192 },
  xenang: { PALLET: 0.054, PALLET_GO: 0.34, XUCLAT: 0.12, XUAT: 0.05, CHUYEN: 0.05, dg: 209192 }, nhamay: { '3L': 1.24, '10_KT': 2.75, '10_TM': 2.75, NL: 2.75, RSS_CTT: 2.7, RSS_TL: 1.14, RSS_TP: 1.96, dg: 209192 },
  laixe: { N: 0.8, T: 0.8, R: 0.8, IL_N: 1.2, IL_T: 0.46, IL_R: 1.2, dg: 209192 },
  luong_cs: { AN: 20000, AN_SANG: 15000, BH_BASE: 3700000, BH_RATE: 0.105, CD: 0.005, GTBT: 15500000, GTNPT: 6200000, NC: 26 },
  tc_dd: { DD_RSS: 3.7, DD_3L5: 1.0926829, dg: 211634 }, tc_gcn: { GCN_RSS: 0.78, dg: 211634 }, tc_tp: { TP_RSS: 1.65, TP_3L5: 0.9073171, dg: 211634 }, tc_s10: { S10: 4.1, S10TM: 4.1, dg: 211634 },
  tc_bx: { BX: 0.2, BXTM: 0.2, BX_NAM: 0.6, BX_NU: 0.4, dg: 211634 }, tc_lx: { QK: 1.25, dg: 201052 },
  luong_tc: { AN: 20000, BH_RATE: 0.105, CD: 0.005, GTBT: 15500000, GTNPT: 6200000, NC: 26, TV: 0.85 },
};
function rateOf(mod, key, m) {
  const row = AE.rateList(D_(), mod, m).find(x => x.key === key);
  return row && row.value != null && row.value !== '' ? +row.value : (RATE_FALLBACK[mod] || {})[key];
}
const RT_CACHE = {};
function RT(f, m) {
  const ck = f + '|' + m + '|' + ADB.version; if (RT_CACHE[ck]) return RT_CACHE[ck];
  const r = (mod, key) => rateOf(mod, key, m), o = Object.assign({}, FAC[f]);
  if (f === 'chuse') Object.assign(o, {
    DG: r('nhamay', 'dg'), DG_DD: r('dongdong', 'dg'), DG_CB: r('nhamay', 'dg'), DG_CU: r('canu', 'dg'), DG_CK: r('ckcd', 'dg'), DG_CT: r('chathung', 'dg'), DG_XN: r('xenang', 'dg'), DG_LX: r('laixe', 'dg'),
    AN: r('luong_cs', 'AN'), AN_SANG: r('luong_cs', 'AN_SANG'), BH_BASE: r('luong_cs', 'BH_BASE'), BH_RATE: r('luong_cs', 'BH_RATE'), CD: r('luong_cs', 'CD'), GTBT: r('luong_cs', 'GTBT'), GTNPT: r('luong_cs', 'GTNPT'), NC: r('luong_cs', 'NC'),
    DM: { cb3L: r('nhamay', '3L'), cb10KT: r('nhamay', '10_KT'), cb10TM: r('nhamay', '10_TM'), cbNL: r('nhamay', 'NL'), cbCTT: r('nhamay', 'RSS_CTT'), cbTL: r('nhamay', 'RSS_TL'), cbTP: r('nhamay', 'RSS_TP'),
      cu: r('canu', 'dm'), dd3L: r('dongdong', '3L'), dd10: r('dongdong', '10'), ddRSS: r('dongdong', 'RSS'), ck3L: r('ckcd', '3L'), ck10: r('ckcd', '10'), ckRSS: r('ckcd', 'RSS'), ct3L: r('chathung', '3L'), ct10: r('chathung', '10'),
      xnP: r('xenang', 'PALLET'), xnG: r('xenang', 'PALLET_GO'), xnX: r('xenang', 'XUCLAT'), xnH: r('xenang', 'XUAT'), xnC: r('xenang', 'CHUYEN'), lxN: r('laixe', 'N'), lxT: r('laixe', 'T'), lxR: r('laixe', 'R'), ilN: r('laixe', 'IL_N'), ilT: r('laixe', 'IL_T'), ilR: r('laixe', 'IL_R') } });
  else Object.assign(o, {
    DG: r('tc_dd', 'dg'), DG_DD: r('tc_dd', 'dg'), DG_GCN: r('tc_gcn', 'dg'), DG_TP: r('tc_tp', 'dg'), DG_S10: r('tc_s10', 'dg'), DG_BX: r('tc_bx', 'dg'), DG_LXC: r('tc_lx', 'dg'), LX_CONG: r('tc_lx', 'QK'),
    NC: r('luong_tc', 'NC'), TV: r('luong_tc', 'TV'), AN: r('luong_tc', 'AN'), BH_RATE: r('luong_tc', 'BH_RATE'), CD: r('luong_tc', 'CD'), GTBT: r('luong_tc', 'GTBT'), GTNPT: r('luong_tc', 'GTNPT'),
    DM: { rss_dd: r('tc_dd', 'DD_RSS'), s3_dd: r('tc_dd', 'DD_3L5'), rss_gcn: r('tc_gcn', 'GCN_RSS'), rss_tp: r('tc_tp', 'TP_RSS'), s3_tp: r('tc_tp', 'TP_3L5'), s10: r('tc_s10', 'S10'), s10tm: r('tc_s10', 'S10TM'),
      bx: r('tc_bx', 'BX'), bxtm: r('tc_bx', 'BXTM'), bxM: r('tc_bx', 'BX_NAM'), bxF: r('tc_bx', 'BX_NU') } });
  o.DG_VC = (o.DG_LXC || 0) * (o.LX_CONG || 0); // lái xe Thành Công: đ/tấn quy khô = công/tấn × đơn giá công
  return (RT_CACHE[ck] = o);
}

/* ---------- 5. khấu trừ qua lương và dữ liệu cũ: lưu ở store luong_khautru, luong_cu (id = tháng) ---------- */
let THV = 0;
const TH = {}, OLD = {};
function loadStores() {
  const f = CUR();
  TH[f] = Object.fromEntries(ADB.all('luong_khautru').map(r => [r.id, r]));
  OLD[f] = Object.fromEntries(ADB.all('luong_cu').map(r => [r.id, r]));
}
// Ghi qua lệnh Actions.saveLuong (kiểm quyền; bản PWA đưa vào hàng đợi đồng bộ lên máy chủ) — chỉ các tháng có thay đổi
async function syncStore(store, map) {
  const have = new Map(ADB.all(store).map(r => [r.id, r])), same = (a, b) => !!b && JSON.stringify(a) === JSON.stringify(Object.assign({}, b, { id: undefined }));
  for (const [id, v] of Object.entries(map || {})) if (!same(Object.assign({}, v, { id: undefined }), have.get(id))) await window.Actions.saveLuong(store, id, v);
  for (const id of have.keys()) if (!map || !map[id]) await window.Actions.saveLuong(store, id, null);
}
const thSave = () => { THV++; syncStore('luong_khautru', TH[CUR()]).then(() => App.render(), e => toast('Không lưu được: ' + e.message, 'bad')); };
const oldSave = () => { THV++; syncStore('luong_cu', OLD[CUR()]).then(() => App.render(), e => toast('Không lưu được: ' + e.message, 'bad')); };
function thBH(f, r, m) {
  const F = RT(f, m);
  if (f === 'chuse') return Math.round(((+r.hsl || 0) + (+r.pckv || 0) + (+r.pctn || 0) + (+r.hsl || 0) * (+r.tnvk || 0)) * F.BH_BASE * F.BH_RATE);
  return Math.round((+r.luong || 0) * F.BH_RATE);
}
// Thuế TNCN theo tab "thuế" file lương Thành Công T9/2026 (biểu lũy tiến 5 bậc); chỉ tính cho người có ô Giảm trừ bản thân trên form
const pitTax = tn => Math.round(tn <= 1e7 ? tn * 0.05 : tn <= 3e7 ? tn * 0.1 - 5e5 : tn <= 6e7 ? tn * 0.2 - 3.5e6 : tn <= 1e8 ? tn * 0.3 - 9.5e6 : tn * 0.35 - 1.45e7);
function pitOf(F, t, tongTT, bh, truy, anca, pckv) {
  if (t.gtbt == null || t.gtbt === '') return { on: false, thue: 0, tn: 0 };
  const gtbt = +t.gtbt || 0, npt = +t.npt || 0, gnpt = npt * F.GTNPT, uh = +t.uh || 0;
  const tn = Math.max(0, Math.round(tongTT - bh - truy - anca - uh - gtbt - pckv - gnpt));
  return { on: true, tn, thue: tn > 0 ? pitTax(tn) : 0, tongTT, bh, truy, anca, uh, gtbt, pckv, npt, gnpt };
}
const TH_NONE = { src: 'none', rows: {} };
// Số bảo hiểm nhập ở Danh mục › Nhân viên: Chư Sê hệ số lương, PC trách nhiệm, % thâm niên vượt khung (PC khu vực cố định 0,15); Thành Công mức lương
const DM_BH = { chuse: ['hsl', 'pctn', 'tnvk'], thanhcong: ['luong'] }, PCKV_CS = 0.15;
// Các cột bảo hiểm của một người theo Danh mục + BHXH tự tính (giá trị, không phải công thức). Chư Sê: PC khu vực luôn 0,15;
// BHXH chỉ tính khi người đó có số ở Danh mục
function dmVals(f, e, m) {
  const d = e.dm || {}, v = f === 'chuse' ? Object.assign({ pckv: PCKV_CS }, d) : Object.assign({}, d);
  if (Object.keys(d).length) v.bh = thBH(f, v, m);
  return v;
}
const DM_CACHE = {};
function thDm(f, m) {
  const k = f + '|' + m + '|' + ADB.version; if (DM_CACHE[k]) return DM_CACHE[k];
  const rows = {}; (EMP[f] || []).forEach(e => { const v = dmVals(f, e, m); if (Object.keys(v).length) rows[e.id] = Object.assign({ truy: 0, khac: 0, note: '' }, v); });
  // chưa ai có số bảo hiểm ở Danh mục: vẫn hiện PC khu vực (Chư Sê) nhưng giữ trạng thái "chưa có thông tin bảo hiểm"
  const any = (EMP[f] || []).some(e => Object.keys(e.dm || {}).length);
  return (DM_CACHE[k] = Object.keys(rows).length ? { src: any ? 'dm' : 'none', rows } : TH_NONE);
}
const thGet = (f, m) => (TH[f] && TH[f][m]) || thDm(f, m);

if (!document.getElementById('pl-dr')) document.body.insertAdjacentHTML('beforeend', `<div class="pl-dr" id="pl-dr" aria-hidden="true">
  <div class="bd" data-close></div>
  <div class="pn" role="dialog" aria-modal="true" aria-labelledby="pl-dr-name">
    <div class="top">
      <button class="btn sm" type="button" data-nav="-1" aria-label="Người trước">‹ Trước</button>
      <button class="btn sm" type="button" data-nav="1" aria-label="Người sau">Sau ›</button>
      <span class="grow"></span>
      <button class="btn sm" type="button" id="pl-slip-print">In phiếu</button>
      <button class="btn sm" type="button" data-close>Đóng</button>
    </div>
    <div class="body" id="pl-dr-body"></div>
  </div>
</div>` + '<div class="pl-tip" id="pl-tip"></div>');
/* ---------- 6. dữ liệu đầu vào từ app ---------- */
const SLIPDEF = () => Object.fromEntries(AE.SLIP_ROWS.map(r => [r.id, r]));
const Z0 = () => ({ s3: 0, s5: 0, s10d2: 0, k10: 0, nlc: 0, rss: 0, tm3: 0, tm5: 0, tm10: 0, nlt: 0, palS: 0, palG: 0 });
// Thành phẩm nhập kho theo ngày (tấn), theo phiếu nhập kho fg_slips; bỏ đơn vị Gia công
function prodDays(D, m) {
  const out = {}, def = SLIPDEF();
  (D.fg_slips || []).filter(s => s.period === m && s.zone !== 'gc').forEach(s => (s.rows || []).forEach(r => {
    const d = def[r.row]; if (!d) return; const q = +r.qty || 0, z = s.zone, p = d.product, o = out[s.date] = out[s.date] || Z0();
    if (p === 'SVR3L') { if (z === 'tm') o.tm3 += q; else o.s3 += q; }
    else if (p === 'SVR5') { if (z === 'tm') o.tm5 += q; else o.s5 += q; }
    else if (p === 'SVR10') { if (z === 'tm') o.tm10 += q; else if (z === 'cty' && s.line === 'DC2') o.s10d2 += q; else o.k10 += q; }
    else if (p === 'NL') { if (z === 'tm') o.nlt += q; else o.nlc += q; }
    else if (p === 'RSS3') o.rss += q;
    // hàng pallet mọi đơn vị (Công ty, thu mua, Ia Lâu — như bảng Tổng hợp nhập kho tháng): pallet gỗ / pallet sắt; hàng rời không tính
    if (d.pallet) { if (r.pallet === 'go' || d.pack === 'go35') o.palG += q; else o.palS += q; }
  }));
  return out;
}
const byDate = (D, store, m) => { const o = {}; (D[store] || []).filter(s => s.period === m).forEach(s => { (o[s.date] = o[s.date] || []).push(s); }); return o; };
const dvName = dv => ((AE.CU_DV || []).find(x => x[0] === dv) || [dv, dv])[1];
const mergeMembers = list => { const w = {}; list.forEach(s => (s.members || []).forEach(x => { if (+x.w) w[x.emp] = (w[x.emp] || 0) + (+x.w); })); return w; };
// Quy khô theo phiếu đội (tấn) của từng phiếu giao nhận đã xác nhận: { trip, driver, n, t, ial } — lấy đúng số của Giao nhận mủ:
// mỗi phiếu tính cùng toàn bộ phiếu trong ngày (quy khô nhập tay của dòng đội · KV chia theo kg nhà máy nhận của mọi phiếu cùng dòng),
// không tính phiếu đứng một mình (một mình thì phiếu nhận trọn quy khô của cả dòng → cộng lặp khi dòng có nhiều chuyến)
const TRIP_ME = '\u0000trip';
function tripQkList(D, m) {
  const areas = Object.fromEntries((D.areas || []).map(a => [a.id, a.name || ''])), out = [];
  const dayTrips = {}; (D.latex_trips || []).filter(t => t.period === m).forEach(t => { (dayTrips[t.date] = dayTrips[t.date] || []).push(t); });
  (D.latex_trips || []).filter(t => t.period === m && t.confirm && t.driver && !(AE.isThuMua && AE.isThuMua(t))).forEach(t => {
    // phiếu đang xét đổi tạm lái xe thành TRIP_ME để tách riêng số của phiếu, các phiếu khác trong ngày giữ nguyên làm bối cảnh chia quy khô
    const trips = dayTrips[t.date].map(x => (x === t ? Object.assign({}, t, { driver: TRIP_ME }) : x));
    const dm = AE.driverMonth(Object.assign({}, D, { latex_trips: trips }), m, t.date)[TRIP_ME] || {};
    const area = ((t.teams || [])[0] || {}).area || '';
    // dy: phần dây + NL trong đông tạp (tỷ lệ tính lương nhóm Dây)
    out.push({ date: t.date, driver: t.driver, n: (dm.qkDoiNuoc || 0) / 1000, t: (dm.qkDoiTap || 0) / 1000, dy: ((dm.qkDoi_d || 0) + (dm.qkDoi_nl || 0)) / 1000, ial: /ia\s*lâu/i.test(areas[area] || '') });
  });
  return out;
}
// Công làm việc từng ngày (Chấm công tự động của app) và ăn ca
function workOf(D, m) {
  const auto = AE.autoWork(D, m), att = Object.fromEntries((D.attendance || []).filter(a => a.period === m).map(a => [a.emp, a]));
  return { auto, att };
}

/* ---------- 7. TÍNH LƯƠNG — NM CHƯ SÊ ----------
   Mỗi cột chấm công (dây chuyền × loại mủ ở Chế biến; 3 cột ở Đánh đông, CKCĐ + NT, Chà thùng; nhóm × đơn vị ở Cán ủ; vùng ở Xe nâng, xúc lật cán ủ theo tấn Cán ủ):
   quỹ ngày = sản lượng của cột × định mức → chia cho người chấm ở cột đó theo công (ngày lễ cũng chia theo công; nhân hệ số lễ).
   Sản lượng: thành phẩm nhập kho theo ngày (Chế biến, CKCĐ + NT, Chà thùng, xe nâng pallet), quy khô ngày của Tổ Đánh Đông, số nhập tay của Cán ủ (cả xúc lật cán ủ),
   lái máy xuất hàng nhập cuối tháng (Xe nâng), chuyển pallet lên kho (Nhập kho › tháng). Lái xe: quy khô theo phiếu đội từng xe. */
/* Làm tròn về đồng từ trên xuống (như Excel: mỗi dòng ROUND rồi mới cộng), để mọi bảng cộng lên bằng nhau:
   tiền mỗi dòng phân toán (ngày thường / ngày lễ riêng) = quỹ của dòng làm tròn → các vị trí của dòng làm tròn, phần lệch dồn cho vị trí đầu tiên
   → phần của từng người trong dòng (theo nhóm mủ, phần cán ủ) làm tròn, phần lệch dồn vào người đầu tiên (theo thứ tự danh sách) có tiền ở dòng, cộng đúng bằng tiền dòng; Lương sản phẩm, lương ngày lễ, Bảng hạch toán, phiếu lương tính lại từ các phần này.
   Dòng còn quỹ chưa chia (không có người chấm công) thì phần của người làm tròn theo tổng của chính họ.
   Ngày lễ như Excel: tiền dòng = ROUND(công × đơn giá) × hệ số lễ (làm tròn trước khi nhân hệ số). */
// items: [[key, value]] theo thứ tự danh sách → { key: số nguyên }, tổng = target: từng phần làm tròn về đồng,
// phần lệch dồn vào phần đầu tiên có tiền (như Thành Công: người đầu tiên theo thứ tự danh sách)
const allocInt = (items, target) => { const out = {}; let s = 0; items.forEach(([k, v]) => { out[k] = Math.round(v); s += out[k]; });
  const first = items.find(([, v]) => Math.abs(v) > 1e-9) || items[0]; if (first) out[first[0]] += target - s; return out; };
function roundCS(L, P, HR) { // HR: hệ số lễ của tháng (một hệ số), 1 nếu không có / nhiều hệ số
  const lines = new Set(Object.keys(L).map(k => k.split('#')[0])), at = {}; // at[dòng|n/l] = [[người|nhóm mủ|cán ủ, tiền]]
  Object.entries(P).forEach(([id, p]) => Object.entries(p.at).forEach(([k, v]) => { const [ln, cat, q, cu] = k.split('|'); lines.add(ln); (at[ln + '|' + q] = at[ln + '|' + q] || []).push([`${id}|${cat}|${cu}`, v]); }));
  const NEW = {};
  ['n', 'l'].forEach(q => { const f = q === 'n' ? 'tt' : 'tl', rnd = x => (q === 'l' && HR > 1 ? Math.round(x / HR) * HR : Math.round(x)), GR = [], miss = [];
    lines.forEach(ln => { const pk = Object.keys(L).filter(k => k.startsWith(ln + '#')), items = at[ln + '|' + q] || [];
      const fund = sumBy(pk, k => L[k][f]), S = sumBy(items, x => x[1]), ok = pk.length && items.length && Math.abs(S - fund) < 1;
      // dòng có nhiều nhóm mủ (vd Vận chuyển: mủ nước, đông tạp, RSS) làm tròn riêng từng nhóm như các dòng của Bảng tính lương sản phẩm (Excel), tiền dòng = cộng các nhóm
      const cats = {}; items.forEach(x => { const c = x[0].split('|')[1]; (cats[c] = cats[c] || []).push(x); });
      const multi = ok && Object.keys(cats).length > 1, cg = multi ? Object.values(cats).map(xs => ({ ln, items: xs, tgt: rnd(sumBy(xs, x => x[1])) })) : [];
      const T = multi ? sumBy(cg, x => x.tgt) : rnd(fund), pos = allocInt(pk.map(k => [k, L[k][f]]), T); pk.forEach(k => { L[k][f] = pos[k]; });
      if (!items.length) return;
      if (multi) GR.push(...cg); else if (ok) GR.push({ ln, items, tgt: T }); else miss.push({ ln, S, T: pk.length ? T : null }); });
    // các dòng mà phần chia theo người lệch quỹ của dòng (vd SVR3L / SVR10 2 tấn chia khác nhau giữa các dòng) nhưng cộng chung thì khớp quỹ: làm tròn chung theo tổng quỹ
    const mS = sumBy(miss, x => x.S), mT = sumBy(miss, x => x.T || 0), mt = {};
    if (miss.length && miss.every(x => x.T != null) && Math.abs(mS - mT) < 1) Object.assign(mt, allocInt(miss.map(x => [x.ln, x.S]), mT)); else miss.forEach(x => { mt[x.ln] = Math.round(x.S); });
    miss.forEach(x => GR.push({ ln: x.ln, items: at[x.ln + '|' + q], tgt: mt[x.ln] }));
    GR.forEach(({ ln, items, tgt }) => { const a = allocInt(items, tgt);
      Object.entries(a).forEach(([k, v]) => { const [id, cat, cu] = k.split('|'); (NEW[id] = NEW[id] || []).push({ ln, q, cat, cu: cu === '1', v }); }); }); });
  Object.entries(NEW).forEach(([id, list]) => { const p = P[id], z = o => { o.v = 0; };
    ['n', 'l'].forEach(q => { Object.values(p.ht[q]).forEach(z); Object.values(p.htCu[q]).forEach(z); });
    Object.values(p.ln).forEach(L1 => { L1.v = 0; L1.lv = 0; ['n', 'l'].forEach(q => Object.values(L1.ht[q]).forEach(z)); });
    p.sp = 0; p.le = 0;
    list.forEach(({ ln, q, cat, cu, v }) => { const g = (h, k) => (h[k] = h[k] || { c: 0, v: 0 }); g(p.ht[q], cat).v += v; if (cu) g(p.htCu[q], cat).v += v;
      const L1 = p.ln[ln]; if (q === 'l') L1.lv += v; else L1.v += v; g(L1.ht[q], cat).v += v; if (q === 'l') p.le += v; else p.sp += v; });
    // phiếu lương: các khoản ngày thường / ngày lễ làm tròn, cộng đúng bằng lương sản phẩm / lương ngày lễ
    ['n', 'l'].forEach(q => { const ks = Object.keys(p.parts).filter(k => !!p.parts[k].hol === (q === 'l')); if (!ks.length) return;
      const a = allocInt(ks.map(k => [k, p.parts[k].v]), q === 'l' ? p.le : p.sp); ks.forEach(k => { p.parts[k].v = a[k]; }); }); });
}
function computeCS(m) {
  const D = D_(), F = RT('chuse', m), DM = F.DM, E_ = EMP.chuse || [], ids = new Set(E_.map(e => e.id)), D2 = daysIn(m);
  const GDG = { LX: F.DG_LX, DD: F.DG_DD, CB: F.DG_CB, CU: F.DG_CU, CK: F.DG_CK, CT: F.DG_CT, XN: F.DG_XN };
  const HTC = { s3: '3L', s10d2: '3L', k: '10', rss: 'RSS', tm3: 'TM3L', tm10: 'TM10', nl: 'TM10', pal: 'PAL', palg: 'PAL', xh: 'KHAC', ch: 'KHAC' };
  const P = {}; E_.forEach(e => { P[e.id] = { e, spc: 0, sp: 0, lec: 0, le: 0, parts: {}, qN: 0, qT: 0, qR: 0, qlN: 0, qlT: 0, qlR: 0, ht: { n: {}, l: {} }, htCu: { n: {}, l: {} }, ln: {}, at: {} }; });
  const L = {}; // bảng phân toán theo quỹ (sản lượng × định mức): L[dòng] = { t, lt, ltr }, L[dòng#vị trí] = { t, lt, ltr, ct, cl, tt, tl }
  const addPos = (line, pos, d, t, dm, dg) => { if (!t || !dm) return; const r = holRate(m, d), o = L[line + '#' + pos] = L[line + '#' + pos] || { t: 0, lt: 0, ltr: 0, ct: 0, cl: 0, tt: 0, tl: 0, dm }; if (r) { o.lt += t; o.ltr += t * r; o.cl += t * dm; o.tl += t * dm * dg * r; } else { o.t += t; o.ct += t * dm; o.tt += t * dm * dg; } };
  const addLine = (line, d, t) => { if (!t) return; const r = holRate(m, d), o = L[line] = L[line] || { t: 0, lt: 0, ltr: 0 }; if (r) { o.lt += t; o.ltr += t * r; } else o.t += t; };
  // job 'cu': phần cán ủ ghi thêm vào htCu để Bảng hạch toán đưa về Tổ Chế biến khi người làm thuộc tổ khác
  const htAdd = (id, d, dg, vec, frac, job) => { const r = holRate(m, d), p = P[id]; if (!p) return; for (const key in vec) { const c = vec[key] * frac; if (!c) continue;
    const [ln, cat0] = key.split('|'), cat = cat0 || HTC[ln], v = c * dg * (r || 1), h = p.ht[r ? 'l' : 'n'], o = h[cat] = h[cat] || { c: 0, v: 0 }; o.c += c; o.v += v;
    const ak = `${ln}|${cat}|${r ? 'l' : 'n'}|${job === 'cu' ? 1 : 0}`; p.at[ak] = (p.at[ak] || 0) + v;
    if (job === 'cu') { const hc = p.htCu[r ? 'l' : 'n'], oc = hc[cat] = hc[cat] || { c: 0, v: 0 }; oc.c += c; oc.v += v; }
    const L1 = p.ln[ln] = p.ln[ln] || { c: 0, v: 0, lc: 0, lv: 0, ht: { n: {}, l: {} } }; if (r) { L1.lc += c; L1.lv += v; } else { L1.c += c; L1.v += v; }
    const o2 = L1.ht[r ? 'l' : 'n'][cat] = L1.ht[r ? 'l' : 'n'][cat] || { c: 0, v: 0 }; o2.c += c; o2.v += v; } };
  const credit = (id, c, d, dg) => { const r = holRate(m, d), p = P[id]; if (!p) return; if (r) { p.lec += c; p.le += c * dg * r; } else { p.spc += c; p.sp += c * dg; } };
  const part = (id, key, label, c, v, hol, fx) => { const p = P[id]; if (!p) return; const o = p.parts[key] = p.parts[key] || { label, c: 0, v: 0, hol, fx }; o.c += c; o.v += v; };
  const unpaid = [];
  // chia quỹ (vec: công theo dòng phân toán) cho người chấm ở cột: ngày thường và ngày lễ đều theo công
  const give = (w, d, vec, dg, key, label, fx, where) => {
    const f = sumBy(Object.values(vec), x => x), r = holRate(m, d); if (!f) return;
    const ws = Object.fromEntries(Object.entries(w).filter(([id, x]) => x > 0 && P[id]));
    if (!Object.keys(ws).length) { unpaid.push(`${pad2(d)}/${m.slice(5)} ${where}`); return; }
    // Ngày lễ: mọi vị trí chia theo công của từng người (làm bao nhiêu tính bấy nhiêu), × hệ số lễ
    if (r) { Object.entries(split(f, ws)).forEach(([id, c]) => { credit(id, c, d, dg); htAdd(id, d, dg, vec, c / f, key); part(id, key + 'L', label + ' ngày lễ', c, c * dg * r, true, `Quỹ ngày lễ chia theo công, × ${r}`); }); return; }    Object.entries(split(f, ws)).forEach(([id, c]) => { credit(id, c, d, GDG[key.toUpperCase()] ? dg : dg); htAdd(id, d, dg, vec, c / f, key); part(id, key, label, c, c * dg, false, fx); });
  };
  const PD = prodDays(D, m), sh = { nm: byDate(D, 'factory_shifts', m), dd: byDate(D, 'dd_shifts', m), ck: byDate(D, 'ck_shifts', m), ct: byDate(D, 'ct_shifts', m), xe: byDate(D, 'xe_shifts', m) };
  const cu = {}; (D.cu_shifts || []).filter(s => s.period === m).forEach(s => AE.cuSplit(D, s).forEach(x => { (cu[x.date] = cu[x.date] || []).push(x); }));
  const FS = Object.fromEntries(AE.fgSummary(D, m).rows.map(x => [x.id, x])), cuWarn = [];
  /* Lái xe, đánh đông, cán ủ, xe xúc lật cán ủ (từ tháng L2_FROM): sản lượng của từng người trong tháng × tỷ lệ tính lương = phần tính lương tháng này,
     phần còn lại của chính người đó (CO, theo loại mủ) chuyển sang tháng sau, tháng sau cộng vào lương (Bảng lương chuyển).
     Tỷ lệ lái xe, đánh đông = SL quy khô tính lương ÷ SL khai thác quy khô theo KCS của nhóm (Sản lượng khai thác & chế biến): Mủ nước, Đông tạp Chư Sê, Ia Lâu, Dây;
     cán ủ, xúc lật = tỷ lệ cán ủ tính lương của đơn vị ((SL chế biến − cán ủ tháng trước chuyển sang) ÷ cán ủ trong tháng). Giới hạn 0–100%. */
  const L2 = m >= L2_FROM, cl01 = x => Math.min(1, Math.max(0, x));
  /* Tỷ lệ tính lương giữ nhóm cũ: mủ dây Chư Sê tính chung nhóm Dây + NL (không tính cùng đông tạp Chư Sê). Bảng Sản lượng gộp dây vào dòng Đông tạp Chư Sê
     (SL khai thác quy khô theo KCS) thì báo cáo lương tự chuyển quy khô dây (Giao nhận mủ, không gồm Ia Lâu) sang dòng Dây; dòng nào nhập tay SL khai thác thì giữ số nhập tay */
  const KTD = (() => { const src = (AE.FG_KT_SRC || {}).CS_10, o = { DT_CS: 0, DAY: 0 }; if (!src || !(src[1] || []).includes('d')) return o;
    const kcs = ((D.finished_goods || []).find(f => f.period === m) || {}).kcs || {}, hand = id => { const v = (kcs[id] || {}).kt; return !(v === '' || v == null); };
    const ARN0 = Object.fromEntries((D.areas || []).map(a => [a.id, String(a.name || '').normalize('NFC').trim()]));
    let d = 0; Object.values(AE.driverMonth(D, m, null, 'team')).forEach(p => { if (!/^ia\s*l[aâ]u$/i.test(ARN0[p.emp] || '')) d += +p.qkDoi_d || 0; });
    d = Math.round(d) / 1000; if (!(d > 0) || hand('CS_10')) return o; o.DT_CS = -d; if (!hand('DAY_NL')) o.DAY = d; return o; })();
  const ktG = id => Math.max(0, (+(FS[id] || {}).kt || 0) + (KTD[id] || 0));
  const rG = id => { const x = FS[id] || {}, kt = ktG(id); return L2 && kt > 0 ? cl01((+x.ktLuong || 0) / kt) : 1; };
  const RR = { N: rG('NUOC'), T: rG('DT_CS'), I: rG('DT_IL'), Y: rG('DAY') };
  const CU_ROW = { CS: 'CS_10', IAL: 'IL_10', TM: 'TM_10' }, rCu = dv => { const x = FS[CU_ROW[dv] || 'CS_10'] || {}; return L2 && x.cuTyle != null ? cl01(x.cuTyle / 100) : 1; };
  const CO = {}, coAdd = (id, key, t) => { if (!(t > 1e-12) || !P[id]) return; const o = CO[id] = CO[id] || {}; o[key] = (o[key] || 0) + t; };
  // Phần của từng người trong sản lượng cột (như give): theo công, cả ngày lễ
  const shareOf = (w, d) => { const ws = Object.entries(w).filter(([id, x]) => x > 0 && P[id]); if (!ws.length) return []; const T = sumBy(ws, ([, x]) => x); return ws.map(([id, x]) => [id, x / T]); };
  // Quy khô ngày của Tổ Đánh Đông (bảng Giao nhận ngày) tách theo nhóm: n mủ nước, t tạp/chén + đông khối Chư Sê, y dây + NL Chư Sê, i đông tạp Ia Lâu
  const ARN = Object.fromEntries((D.areas || []).map(a => [a.id, a.name || '']));
  const ddQk = date => { const o = { n: 0, t: 0, y: 0, i: 0 }; AE.dayTable(D, date).rows.forEach(r => { const q = r.qk || {}, il = (r.areas || []).some(a => /ia\s*lâu/i.test(ARN[a] || ''));
    o.n += ((+q.n || 0) + (+q.n2 || 0)) / 1000; const tt = ((+q.t || 0) + (+q.dk || 0)) / 1000, yy = ((+q.d || 0) + (+q.nl || 0)) / 1000; if (il) o.i += tt + yy; else { o.t += tt; o.y += yy; } }); return o; };
  const pctR = x => f1(x * 100) + '%';
  const trips = tripQkList(D, m), tripDay = {}; trips.forEach(t => { (tripDay[t.date] = tripDay[t.date] || []).push(t); });
  /* Ngày lễ làm bao nhiêu tính đủ bấy nhiêu (không nhân tỷ lệ); phần tính lương cả tháng (sản lượng tháng × tỷ lệ) giữ nguyên, ngày thường bù lại:
     tỷ lệ ngày thường = (sản lượng tháng × tỷ lệ − sản lượng ngày lễ) ÷ (sản lượng tháng − sản lượng ngày lễ), tính riêng từng đầu lương, từng nhóm */
  const rDay = (q, h, rr) => (q - h > 1e-12 ? cl01((q * rr - h) / (q - h)) : 1);
  const acc = () => ({ q: 0, h: 0 }), put = (o, d, v) => { o.q += v; if (holRate(m, d)) o.h += v; };
  const DQ = {}, dS = { n: acc(), t: acc(), y: acc(), i: acc() }, lS = { n: acc(), t: acc(), y: acc(), i: acc() }, cS = { CS: acc(), IAL: acc(), TM: acc() }, xS = { CS: acc(), IAL: acc(), TM: acc() }, XLD = {};
  for (let d = 1; d <= D2; d++) { const date = `${m}-${pad2(d)}`, q = DQ[date] = ddQk(date); ['n', 't', 'y', 'i'].forEach(k => put(dS[k], d, q[k]));
    (tripDay[date] || []).forEach(x => { put(lS.n, d, x.n); if (x.ial) put(lS.i, d, x.t); else { put(lS.t, d, x.t - x.dy); put(lS.y, d, x.dy); } });
    (cu[date] || []).forEach(s => put(cS[s.dv || 'CS'] || cS.CS, d, +s.sl || 0));
    // Xe xúc lật cán ủ: sản lượng ngày của vùng xúc lật ở phân hệ Xe nâng, chia theo đơn vị như cán ủ trong ngày (tỷ lệ tính lương của đơn vị cán ủ)
    const xl = +(AE.crewAutoSl(D, 'xe', date) || {})['XUCLAT|X_10'] || 0, cuDv = {}; (cu[date] || []).forEach(s => { const k = cS[s.dv] ? s.dv : 'CS'; cuDv[k] = (cuDv[k] || 0) + (+s.sl || 0); });
    const cuA = sumBy(Object.values(cuDv), x => x); XLD[date] = cuA ? Object.fromEntries(Object.entries(cuDv).map(([k, v]) => [k, xl * v / cuA])) : (xl ? { CS: xl } : {});
    Object.entries(XLD[date]).forEach(([k, v]) => put(xS[k], d, v)); }
  /* Lái xe: sản lượng làm tròn đến kg như số hiện trên app (SL khai thác của bảng Sản lượng, tổng quy khô phiếu lái xe cả tháng, ngày lễ) khi tính tỷ lệ,
     để phần tính lương cả tháng = SL tháng (kg) × SL tính lương ÷ SL khai thác (kg) đúng như số hiện, không lẻ gam do quy khô từng phiếu */
  const kg = x => Math.round(x * 1000) / 1000, rGk = id => { const x = FS[id] || {}, kt = kg(ktG(id)); return L2 && kt > 0 ? cl01((+x.ktLuong || 0) / kt) : 1; };
  const RKL = { n: rGk('NUOC'), t: rGk('DT_CS'), y: rGk('DAY'), i: rGk('DT_IL') };
  const RK0 = { n: RR.N, t: RR.T, y: RR.Y, i: RR.I }, mk = (S, RK = RK0, Q = x => x) => { const o = Object.fromEntries(Object.entries(S).map(([k, x]) => [k, x.q - x.h > 1e-12 ? cl01((Q(x.q) * (RK[k] != null ? RK[k] : rCu(k)) - Q(x.h)) / (x.q - x.h)) : 1]));
    // Mủ đông Chư Sê (đông tạp ↔ dây + NL): ngày lễ của một nhóm vượt phần tính lương cả tháng của nhóm đó thì phần vượt trừ vào ngày thường của nhóm kia
    // (như Excel: ngày thường = phần tính lương cả tháng của mủ đông SVR10 − toàn bộ ngày lễ)
    if (S.t && S.y) { const pay = k => Q(S[k].q) * RK[k] - Q(S[k].h), pt = pay('t'), py = pay('y');
      if (py < -1e-12 && S.t.q - S.t.h > 1e-12) o.t = cl01((pt + py) / (S.t.q - S.t.h));
      if (pt < -1e-12 && S.y.q - S.y.h > 1e-12) o.y = cl01((py + pt) / (S.y.q - S.y.h)); }
    return o; };
  const RDD = mk(dS), RLX = mk(lS, RKL, kg), RCD = mk(cS), RXL = mk(xS);
  // tỷ lệ của ngày d: ngày lễ 1, ngày thường theo bảng tỷ lệ ngày thường của đầu lương
  const rOn = (tab, k, d) => (holRate(m, d) ? 1 : tab[k]);
  for (let d = 1; d <= D2; d++) {
    const date = `${m}-${pad2(d)}`, T = PD[date] || Z0(), r = holRate(m, d);
    // dòng phân toán theo sản phẩm (sản lượng) và quỹ từng vị trí
    const line = { s3: T.s3, s10d2: T.s10d2, k: T.k10 + T.nlc, rss: T.rss, tm3: T.tm3, tm10: T.tm10, nl: T.nlt, pal: T.palS, palg: T.palG };
    Object.entries(line).forEach(([k, t]) => addLine(k, d, t));
    // Đánh đông: quy khô ngày của phân hệ Tổ Đánh Đông (Giao nhận mủ, kg nhà máy nhận × DRC) × tỷ lệ tính lương; mủ nước chia SVR3L / SVR10 DC 2 tấn theo thành phẩm trong ngày
    const QD = DQ[date], dr = k => rOn(RDD, k, d), ddN = QD.n * dr('n'), ddT = QD.t * dr('t') + QD.i * dr('i') + QD.y * dr('y'), n3 = T.s3 + T.s10d2;
    const DDN = { s3: n3 ? ddN * T.s3 / n3 : ddN, s10d2: n3 ? ddN * T.s10d2 / n3 : 0 };
    [['s3', T.s3], ['s10d2', T.s10d2]].forEach(([k, t]) => { addPos(k, 'CB', d, t, DM.cb3L, GDG.CB); addPos(k, 'DD', d, DDN[k], DM.dd3L, GDG.DD); addPos(k, 'CK', d, t, DM.ck3L, GDG.CK); addPos(k, 'CT', d, t, DM.ct3L, GDG.CT); });
    addPos('k', 'CB', d, T.k10, DM.cb10KT, GDG.CB); addPos('k', 'CBNL', d, T.nlc, DM.cbNL, GDG.CB); addPos('k', 'DD', d, ddT, DM.dd10, GDG.DD); addPos('k', 'CK', d, T.k10 + T.nlc, DM.ck10, GDG.CK); addPos('k', 'CT', d, T.k10 + T.nlc, DM.ct10, GDG.CT);
    addPos('rss', 'CTT', d, T.rss, DM.cbCTT, GDG.CB); addPos('rss', 'TL', d, T.rss, DM.cbTL, GDG.CB); addPos('rss', 'TPR', d, T.rss, DM.cbTP, GDG.CB); addPos('rss', 'DD', d, T.rss, DM.ddRSS, GDG.DD); addPos('rss', 'CK', d, T.rss, DM.ckRSS, GDG.CK);
    addPos('tm3', 'CB', d, T.tm3, DM.cb3L, GDG.CB); addPos('tm3', 'CK', d, T.tm3, DM.ck3L, GDG.CK); addPos('tm3', 'CT', d, T.tm3, DM.ct3L, GDG.CT);
    addPos('tm10', 'CB', d, T.tm10, DM.cb10TM, GDG.CB); addPos('tm10', 'CK', d, T.tm10, DM.ck10, GDG.CK); addPos('tm10', 'CT', d, T.tm10, DM.ct10, GDG.CT);
    addPos('nl', 'CB', d, T.nlt, DM.cbNL, GDG.CB); addPos('nl', 'CK', d, T.nlt, DM.ck10, GDG.CK); addPos('nl', 'CT', d, T.nlt, DM.ct10, GDG.CT);
    addPos('pal', 'XN', d, T.palS, DM.xnP, GDG.XN); addPos('palg', 'XN', d, T.palG, DM.xnG, GDG.XN);
    // Chế biến: từng cột dây chuyền × loại mủ
    const nmCol = {}; (sh.nm[date] || []).forEach(s => { (nmCol[s.loai] = nmCol[s.loai] || []).push(s); });
    const CBV = { '3L': { s3: T.s3 * DM.cb3L, s10d2: T.s10d2 * DM.cb3L, tm3: T.tm3 * DM.cb3L }, '10_KT': { k: T.k10 * DM.cb10KT }, '10_TM': { tm10: T.tm10 * DM.cb10TM },
      NL: { k: T.nlc * DM.cbNL, nl: T.nlt * DM.cbNL }, RSS: { rss: T.rss * (DM.cbCTT + DM.cbTL + DM.cbTP) } };
    Object.entries(CBV).forEach(([loai, vec]) => give(mergeMembers(nmCol[loai] || []), d, vec, GDG.CB, 'cb', 'Chế biến', `Cột ${loai}: tấn thành phẩm × định mức chế biến, chia theo công người chấm ở cột`, 'Chế biến · ' + loai));
    // Đánh đông: 3 cột — mủ nước, đông tạp theo quy khô ngày của Tổ Đánh Đông; RSS chưa có nguồn quy khô nên theo thành phẩm
    const ddCol = {}; (sh.dd[date] || []).forEach(s => { (ddCol[s.source] = ddCol[s.source] || []).push(s); });
    give(mergeMembers(ddCol.nuoc || []), d, { s3: DDN.s3 * DM.dd3L, s10d2: DDN.s10d2 * DM.dd3L }, GDG.DD, 'dd', 'Đánh đông', `Mủ SVR3L + 10: tấn quy khô mủ nước trong ngày × tỷ lệ tính lương ${r ? '100% (ngày lễ tính đủ)' : pctR(dr('n')) + ' (ngày thường, tỷ lệ tháng ' + pctR(RR.N) + ')'} × định mức, chia theo công`, 'Đánh đông · SVR3L + 10');
    give(mergeMembers(ddCol.tap || []), d, { k: ddT * DM.dd10 }, GDG.DD, 'dd', 'Đánh đông', `Mủ SVR10: tấn quy khô ${r ? 'trong ngày lễ tính đủ' : `đông tạp Chư Sê × ${pctR(dr('t'))}, dây × ${pctR(dr('y'))}, Ia Lâu × ${pctR(dr('i'))}`} × định mức, chia theo công`, 'Đánh đông · SVR10');
    shareOf(mergeMembers(ddCol.nuoc || []), d).forEach(([id, f]) => coAdd(id, 'ddN', QD.n * (1 - dr('n')) * f));
    shareOf(mergeMembers(ddCol.tap || []), d).forEach(([id, f]) => coAdd(id, 'ddT', (QD.t * (1 - dr('t')) + QD.i * (1 - dr('i')) + QD.y * (1 - dr('y'))) * f));
    give(mergeMembers(ddCol.rss || []), d, { rss: T.rss * DM.ddRSS }, GDG.DD, 'dd', 'Đánh đông', 'RSS: tấn thành phẩm × định mức, chia theo công', 'Đánh đông · RSS');
    // CKCĐ + NT, Chà thùng: 3 cột
    [['ck', 'CK', DM.ck3L, DM.ck10, DM.ckRSS, 'CKCĐ + NT'], ['ct', 'CT', DM.ct3L, DM.ct10, 0, 'Chà thùng']].forEach(([kind, g, d3, d10, dR, nm]) => {
      const col = {}; (sh[kind][date] || []).forEach(s => { (col[s.loai] = col[s.loai] || []).push(s); });
      give(mergeMembers(col['3L'] || []), d, { s3: T.s3 * d3, s10d2: T.s10d2 * d3, tm3: T.tm3 * d3 }, GDG[g], kind, nm, 'Mủ SVR3L + 10: tấn × định mức, chia theo công', nm + ' · SVR3L + 10');
      give(mergeMembers(col['10'] || []), d, { k: (T.k10 + T.nlc) * d10, tm10: T.tm10 * d10, nl: T.nlt * d10 }, GDG[g], kind, nm, 'Mủ SVR10: tấn × định mức, chia theo công', nm + ' · SVR10');
      if (dR) give(mergeMembers(col.RSS || []), d, { rss: T.rss * dR }, GDG[g], kind, nm, 'RSS: tấn × định mức, chia theo công', nm + ' · RSS');
    });
    // Cán ủ: mỗi nhóm × đơn vị, sản lượng nhập tay của nhóm
    (cu[date] || []).forEach(s => { const dv = s.dv || 'CS', y = rOn(RCD, dv, d), t0 = +s.sl || 0, t = t0 * y, ln = dv === 'TM' ? 'tm10' : 'k'; addPos(ln, 'CU', d, t, DM.cu, GDG.CU);
      give(mergeMembers([s]), d, { [ln]: t * DM.cu }, GDG.CU, 'cu', 'Cán ủ (nhóm ' + s.nhom + ')', `Tấn cán ủ ${dvName(dv)} của nhóm ${s.nhom} × tỷ lệ tính lương ${r ? '100% (ngày lễ tính đủ)' : pctR(y) + ' (ngày thường, tỷ lệ tháng ' + pctR(rCu(dv)) + ')'} × ${fdm(DM.cu)}, chia theo công trong nhóm`, 'Cán ủ · ' + s.nhom);
      shareOf(mergeMembers([s]), d).forEach(([id, f]) => coAdd(id, 'cu' + dv, t0 * (1 - y) * f)); });
    // Xe nâng · vùng pallet (pallet sắt, pallet gỗ)
    const xeP = (sh.xe[date] || []).filter(s => s.viec === 'PALLET');
    give(mergeMembers(xeP), d, { pal: T.palS * DM.xnP, palg: T.palG * DM.xnG }, GDG.XN, 'xn', 'Xe nâng · pallet', 'Tấn hàng pallet × hệ số (sắt / gỗ), chia theo công', 'Xe nâng · pallet');
    // Xe nâng · vùng xúc lật cán ủ (như cán ủ): sản lượng ngày ở phân hệ Xe nâng theo đơn vị × tỷ lệ tính lương của đơn vị (ngày lễ tính đủ), chia theo công người chấm vùng xúc lật;
    // phần còn lại của từng người chuyển tháng sau. Dòng phân toán: Chư Sê, Ia Lâu → SVR10 Công ty; Thu mua → SVR10 thu mua
    const xeX = (sh.xe[date] || []).filter(s => s.viec === 'XUCLAT'), wX = mergeMembers(xeX), xv = { k: 0, tm10: 0 };
    Object.entries(XLD[date] || {}).forEach(([dv, t0]) => { const y = rOn(RXL, dv, d), ln = dv === 'TM' ? 'tm10' : 'k'; xv[ln] += t0 * y;
      shareOf(wX, d).forEach(([id, f]) => coAdd(id, 'xl' + dv, t0 * (1 - y) * f)); });
    addPos('k', 'XL', d, xv.k, DM.xnX, GDG.XN); addPos('tm10', 'XL', d, xv.tm10, DM.xnX, GDG.XN);
    give(wX, d, { k: xv.k * DM.xnX, tm10: xv.tm10 * DM.xnX }, GDG.XN, 'xl', 'Xe nâng · xúc lật cán ủ', `Tấn xúc lật (vùng xúc lật, phân hệ Xe nâng) × tỷ lệ tính lương ${r ? '100% (ngày lễ tính đủ)' : `Chư Sê ${pctR(RXL.CS)}, Ia Lâu ${pctR(RXL.IAL)}, Thu mua ${pctR(RXL.TM)} (ngày thường)`} × định mức xúc lật, chia theo công người chấm vùng xúc lật`, 'Xe nâng · xúc lật cán ủ');
    // Lái xe: quy khô từng xe (phiếu đội) × tỷ lệ tính lương (mủ nước; đông tạp Chư Sê, dây; Ia Lâu); mủ nước làm RSS chia theo phần mủ nước từng xe
    const tl = tripDay[date] || [], qN = sumBy(tl, x => x.n);
    tl.forEach(x => { const p = P[x.driver]; if (!p) return; const rs0 = qN ? Math.min(x.n, T.rss * x.n / qN) : 0, sv0 = x.n - rs0, rN = rOn(RLX, 'n', d), rT = rOn(RLX, x.ial ? 'i' : 't', d), rY = rOn(RLX, x.ial ? 'i' : 'y', d), tt0 = x.t - x.dy;
      const sv = sv0 * rN, rs = rs0 * rN, tq = tt0 * rT + x.dy * rY;
      const dN = x.ial ? DM.ilN : DM.lxN, dT = x.ial ? DM.ilT : DM.lxT, dR = x.ial ? DM.ilR : DM.lxR, c = sv * dN + rs * dR + tq * dT;
      credit(x.driver, c, d, GDG.LX); const LN = x.ial ? 'ilN' : 'lx', LT = x.ial ? 'ilT' : 'lx'; htAdd(x.driver, d, GDG.LX, { [LN + '|3L']: sv * dN, [LT + '|10']: tq * dT, [LN + '|RSS']: rs * dR }, 1);
      if (r) { p.lxlc = (p.lxlc || 0) + c; p.lxlv = (p.lxlv || 0) + c * GDG.LX * r; } else { p.lxc = (p.lxc || 0) + c; p.lxv = (p.lxv || 0) + c * GDG.LX; }
      if (x.ial) { addPos('ilN', 'LX', d, sv, dN, GDG.LX); addPos('ilN', 'LXR', d, rs, dR, GDG.LX); addPos('ilT', 'LX', d, tq, dT, GDG.LX); addLine('ilN', d, sv + rs); addLine('ilT', d, tq); }
      else { addPos('lx', 'LXN', d, sv, dN, GDG.LX); addPos('lx', 'LXR', d, rs, dR, GDG.LX); addPos('lx', 'LXT', d, tq, dT, GDG.LX); addLine('lx', d, sv + rs + tq); }
      const K = x.ial ? 'il' : 'lx'; coAdd(x.driver, K + 'N', sv0 - sv); coAdd(x.driver, K + 'R', rs0 - rs); coAdd(x.driver, K + 'T', tt0 + x.dy - tq);
      if (r) { p.qlN += sv; p.qlR += rs; p.qlT += tq; } else { p.qN += sv; p.qR += rs; p.qT += tq; } });
  }
  // Phân toán đánh đông mủ nước (như file lương): SVR10 dây chuyền 2 tấn = thành phẩm SVR10 DC 2 tấn cả tháng, tính ngày thường; còn lại, cả ngày lễ, vào SVR3L
  if (L['s3#DD'] || L['s10d2#DD']) {
    const z = () => ({ t: 0, lt: 0, ltr: 0, ct: 0, cl: 0, tt: 0, tl: 0, dm: DM.dd3L }), a = L['s3#DD'] = L['s3#DD'] || z(), b = L['s10d2#DD'] = L['s10d2#DD'] || z(), s10 = L.s10d2 || { t: 0, lt: 0 };
    const all = a.t + b.t; b.t = Math.min(all, s10.t + s10.lt); a.t = all - b.t;
    ['lt', 'ltr', 'cl', 'tl'].forEach(k => { a[k] += b[k]; b[k] = 0; });
    [a, b].forEach(o => { o.ct = o.t * DM.dd3L; o.tt = o.ct * GDG.DD; });
    if (!b.t) delete L['s10d2#DD'];
  }
  // Cán ủ tháng trước chuyển sang (Sản lượng khai thác & chế biến, theo đơn vị) × định mức, đơn giá tháng này: chia cho người cán ủ (theo đơn vị) /
  // người chấm vùng xúc lật của tháng trước theo công tháng trước; cộng vào lương tháng này như các đầu lương khác, Bảng lương chuyển tách riêng phần này
  const pm = AE.prevPeriod(m), CH = {}, chSrc = [], chWarn = [];
  const chGive = (w, vec, dg, key, src) => {
    const f = sumBy(Object.values(vec), x => x), ws = Object.fromEntries(Object.entries(w).filter(([, x]) => x > 0)), T = sumBy(Object.values(ws), x => x); src.n = Object.keys(ws).length; src.c = f; src.v = f * dg;
    if (!f) return; if (!T) { const msg = `${src.label} tháng ${mLbl(pm)} chuyển sang: ${f3(src.t)} t nhưng tháng ${mLbl(pm)} không có người chấm công`; chWarn.push(msg); unpaid.push(msg); return; }
    Object.entries(ws).forEach(([id, x]) => { const c = f * x / T;
      if (!P[id]) { const msg = `${src.label} tháng ${mLbl(pm)} chuyển sang: ${id} có công tháng ${mLbl(pm)} nhưng không có trong danh sách lương tháng này`; chWarn.push(msg); unpaid.push(msg); return; }
      credit(id, c, 0, dg); htAdd(id, 0, dg, vec, x / T, key); part(id, key + 'C', src.head + ' · tháng ' + mLbl(pm) + ' chuyển sang', c, c * dg, false, `Sản lượng tháng ${mLbl(pm)} chuyển sang × định mức tháng này, chia theo công tháng ${mLbl(pm)}`);
      const o = CH[id] = CH[id] || { id }, q = o[key] = o[key] || { t: 0, w: 0, c: 0, v: 0 }; q.t += src.t * x / T; q.w += x; q.c += c; q.v += c * dg; });
  };
  // Phần tháng trước chuyển sang chỉ có ở đánh đông, lái xe, cán ủ, xe xúc lật cán ủ (chế biến, CKCĐ + NT, chà thùng, xe nâng pallet, lái máy không có).
  // Tháng đầu L2_FROM (logic 1: tháng trước chưa có phần chuyển của từng người): đánh đông lấy "Sản lượng tháng trước chuyển sang" của từng dòng sản phẩm
  // (Sản lượng khai thác & chế biến), chia cho người chấm cột tương ứng tháng trước theo công; cán ủ lấy "Cán ủ tháng trước chuyển sang". Từ tháng sau: phần chuyển của từng người (PER)
  const prevL2 = pm >= L2_FROM && hasApp(pm);
  const ddPm = {}; (D.dd_shifts || []).filter(s => s.period === pm).forEach(s => { (ddPm[s.source] = ddPm[s.source] || []).push(s); });
  const TP_ROW = prevL2 ? {} : { N_3L: ['s3', 'nuoc', DM.dd3L], N_10: ['s10d2', 'nuoc', DM.dd3L], N_RSS: ['rss', 'rss', DM.ddRSS],
    CS_10: ['k', 'tap', DM.dd10], IL_10: ['k', 'tap', DM.dd10], CS_NL: ['k', 'tap', DM.dd10], IL_NL: ['k', 'tap', DM.dd10], DAY_NL: ['k', 'tap', DM.dd10] };
  const rowName = id => { const x = FS[id] || {}, g = FS[x.parent] || {}; return (g.lvl >= 2 ? g.label + ' · ' : '') + x.label; };
  Object.entries(TP_ROW).forEach(([id, [ln, col, dm]]) => { const t = Math.max(0, +(FS[id] || {}).truoc || 0); if (t <= 1e-9 || !dm) return; addPos(ln, 'DDC', 0, t, dm, GDG.DD);
    const src = { key: 'dd', head: 'Đánh đông', label: `Đánh đông · ${rowName(id)}`, t, dm, dg: GDG.DD }; chSrc.push(src); chGive(mergeMembers(ddPm[col] || []), { [ln]: t * dm }, GDG.DD, 'dd', src); });
  // Lái xe tháng đầu (logic 1, như đánh đông): "Sản lượng tháng trước chuyển sang" của từng dòng sản phẩm, chia cho lái xe tháng trước theo quy khô phiếu đội
  // tháng trước của loại mủ tương ứng (mủ nước, đông tạp Chư Sê gồm dây, đông tạp Ia Lâu)
  if (!prevL2) {
    const wL = { n: {}, t: {}, i: {} }; tripQkList(D, pm).forEach(x => { const add = (o, v) => { if (v > 0) o[x.driver] = (o[x.driver] || 0) + v; };
      if (x.ial) add(wL.i, x.t); else add(wL.t, x.t); add(wL.n, x.n); });
    const LX_ROW = { N_3L: ['n', 'lx', '3L', DM.lxN], N_10: ['n', 'lx', '3L', DM.lxN], N_RSS: ['n', 'lx', 'RSS', DM.lxR],
      CS_10: ['t', 'lx', '10', DM.lxT], CS_NL: ['t', 'lx', '10', DM.lxT], DAY_NL: ['t', 'lx', '10', DM.lxT], IL_10: ['i', 'ilT', '10', DM.ilT], IL_NL: ['i', 'ilT', '10', DM.ilT] };
    Object.entries(LX_ROW).forEach(([id, [w, ln, cat, dm]]) => { const t = Math.max(0, +(FS[id] || {}).truoc || 0); if (t <= 1e-9 || !dm) return; addPos(ln, 'LXC', 0, t, dm, GDG.LX); addLine(ln, 0, t);
      const src = { key: 'lx', head: 'Lái xe', label: `Lái xe · ${rowName(id)}`, t, dm, dg: GDG.LX }; chSrc.push(src); chGive(wL[w], { [ln + '|' + cat]: t * dm }, GDG.LX, 'lx', src); });
  }
  // Cán ủ tháng đầu (logic 1): cán ủ tháng trước chuyển sang của đơn vị chia về từng nhóm theo sản lượng ca cán ủ tháng trước của nhóm (như bảng Excel),
  // trong nhóm chia cho người cán ủ đơn vị đó theo công; ca tháng trước không có sản lượng thì chia chung cả đơn vị
  if (!prevL2) { const cuPm = (D.cu_shifts || []).filter(s => s.period === pm);
    Object.entries(CU_ROW).forEach(([dv, id]) => { const t = Math.max(0, +(FS[id] || {}).cuTruoc || 0), ln = dv === 'TM' ? 'tm10' : 'k'; if (t <= 1e-9) return; addPos(ln, 'CUC', 0, t, DM.cu, GDG.CU);
      const sd = cuPm.filter(s => (s.dv || 'CS') === dv), byN = {}; sd.forEach(s => { (byN[s.nhom || ''] = byN[s.nhom || ''] || []).push(s); });
      const slN = Object.fromEntries(Object.entries(byN).map(([n, ss]) => [n, sumBy(ss, s => +s.sl || 0)])), slT = sumBy(Object.values(slN), x => x);
      const parts = slT > 1e-9 ? Object.keys(byN).sort().filter(n => slN[n] > 1e-9).map(n => [n, t * slN[n] / slT, byN[n]]) : [['', t, sd]];
      parts.forEach(([n, tn, ss]) => { const src = { key: 'cu', dv, head: 'Cán ủ', label: 'Cán ủ ' + dvName(dv) + (n ? ' · nhóm ' + n : ''), t: tn, dm: DM.cu, dg: GDG.CU }; chSrc.push(src); chGive(mergeMembers(ss), { [ln]: tn * DM.cu }, GDG.CU, 'cu', src); }); });
    // Xe xúc lật cán ủ tháng đầu: cán ủ tháng trước chuyển sang (cả 3 đơn vị), chia cho người chấm vùng xúc lật tháng trước theo công
    const xlPm = mergeMembers((D.xe_shifts || []).filter(s => s.period === pm && s.viec === 'XUCLAT'));
    Object.entries(CU_ROW).forEach(([dv, id]) => { const t = Math.max(0, +(FS[id] || {}).cuTruoc || 0), ln = dv === 'TM' ? 'tm10' : 'k'; if (t <= 1e-9) return; addPos(ln, 'XLC', 0, t, DM.xnX, GDG.XN);
      const src = { key: 'xl', dv, head: 'Xe xúc lật cán ủ', label: 'Xe xúc lật cán ủ ' + dvName(dv), t, dm: DM.xnX, dg: GDG.XN }; chSrc.push(src); chGive(xlPm, { [ln]: t * DM.xnX }, GDG.XN, 'xl', src); }); }
  // Từ tháng sau L2_FROM: phần chưa tính lương tháng trước của chính từng người (lái xe, đánh đông, cán ủ) × định mức, đơn giá tháng này
  // [đầu lương, dòng phân toán, vị trí, nhóm hạch toán, định mức, đơn giá, nhãn, cộng vào sản lượng dòng]
  const PER = { ddN: ['dd', 's3', 'DDC', '3L', DM.dd3L, GDG.DD, 'Đánh đông · mủ nước'], ddT: ['dd', 'k', 'DDC', '10', DM.dd10, GDG.DD, 'Đánh đông · đông tạp'],
    cuCS: ['cu', 'k', 'CUC', '10', DM.cu, GDG.CU, 'Cán ủ Chư Sê'], cuIAL: ['cu', 'k', 'CUC', '10', DM.cu, GDG.CU, 'Cán ủ Ia Lâu'], cuTM: ['cu', 'tm10', 'CUC', 'TM10', DM.cu, GDG.CU, 'Cán ủ Thu mua'],
    xlCS: ['xl', 'k', 'XLC', '10', DM.xnX, GDG.XN, 'Xe xúc lật cán ủ Chư Sê'], xlIAL: ['xl', 'k', 'XLC', '10', DM.xnX, GDG.XN, 'Xe xúc lật cán ủ Ia Lâu'], xlTM: ['xl', 'tm10', 'XLC', 'TM10', DM.xnX, GDG.XN, 'Xe xúc lật cán ủ Thu mua'],
    lxN: ['lx', 'lx', 'LXC', '3L', DM.lxN, GDG.LX, 'Lái xe · mủ nước', 1], lxR: ['lx', 'lx', 'LXC', 'RSS', DM.lxR, GDG.LX, 'Lái xe · mủ RSS', 1], lxT: ['lx', 'lx', 'LXC', '10', DM.lxT, GDG.LX, 'Lái xe · đông tạp', 1],
    ilN: ['lx', 'ilN', 'LXC', '3L', DM.ilN, GDG.LX, 'Lái xe · mủ nước Ia Lâu', 1], ilR: ['lx', 'ilN', 'LXC', 'RSS', DM.ilR, GDG.LX, 'Lái xe · mủ RSS Ia Lâu', 1], ilT: ['lx', 'ilT', 'LXC', '10', DM.ilT, GDG.LX, 'Lái xe · đông tạp Ia Lâu', 1] };
  // Tổng phần chuyển sang theo đúng cột "Sản lượng tháng trước chuyển sang" (cán ủ: "Cán ủ tháng trước chuyển sang") của bảng Sản lượng khai thác & chế biến
  // (đã gồm chênh lệch CB/KT tháng trước); chia cho từng người theo tỷ lệ phần chưa tính lương của người đó tháng trước. Cột trống / 0 thì giữ phần của từng người.
  // [các đầu chuyển, cột, các dòng của bảng Sản lượng]
  const PER_ROW = [[['ddN'], 'truoc', ['NUOC']], [['lxN', 'lxR'], 'truoc', ['NUOC']], [['ilN', 'ilR'], 'truoc', ['IL_3L']],
    [['ddT'], 'truoc', ['DT', 'DAY']], [['lxT'], 'truoc', ['DT_CS', 'DAY']], [['ilT'], 'truoc', ['DT_IL']],
    [['cuCS'], 'cuTruoc', ['CS_10']], [['cuIAL'], 'cuTruoc', ['IL_10']], [['cuTM'], 'cuTruoc', ['TM_10']], [['xlCS'], 'cuTruoc', ['CS_10']], [['xlIAL'], 'cuTruoc', ['IL_10']], [['xlTM'], 'cuTruoc', ['TM_10']]];
  if (prevL2) { const prev = calc('chuse', pm).carryOut || {}, srcs = {}, SC = {};
    PER_ROW.forEach(([ks, col, ids]) => { const tg = sumBy(ids, id => Math.max(0, +(FS[id] || {})[col] || 0)), own = sumBy(Object.values(prev), o => sumBy(ks, k => +o[k] || 0));
      if (tg <= 1e-9) return; if (own > 1e-12) { ks.forEach(k => { SC[k] = tg / own; }); return; }
      const msg = `${(PER[ks[0]] || [])[6]} tháng ${mLbl(pm)} chuyển sang: bảng Sản lượng có ${f3(tg)} t nhưng tháng ${mLbl(pm)} không ai có phần chưa tính lương để chia`; chWarn.push(msg); unpaid.push(msg); });
    Object.entries(prev).forEach(([id, o]) => Object.entries(o).forEach(([k, t0]) => { const [h, ln, pos, cat, dm, dg, label, isLine] = PER[k] || [], sc = SC[k] != null ? SC[k] : 1, t = t0 * sc; if (!h || !dm || !(t > 1e-12)) return;
      const s = srcs[k] = srcs[k] || { key: h, head: label, label, t: 0, dm, dg, n: 0, c: 0, v: 0 }; s.t += t; s.c += t * dm; s.v += t * dm * dg; s.n++;
      addPos(ln, pos, 0, t, dm, dg); if (isLine) addLine(ln, 0, t);
      if (!P[id]) { const msg = `${label} tháng ${mLbl(pm)} chuyển sang: ${id} không có trong danh sách lương tháng này`; chWarn.push(msg); unpaid.push(msg); return; }
      const c = t * dm; credit(id, c, 0, dg); htAdd(id, 0, dg, { [ln + '|' + cat]: c }, 1, h);
      part(id, h + 'C', label + ' · tháng ' + mLbl(pm) + ' chuyển sang', c, c * dg, false, `${f3(t)} t sản lượng tháng ${mLbl(pm)} chuyển sang` + (Math.abs(sc - 1) > 1e-9 ? ` (phần chưa tính lương của người này ${f3(t0)} t, chia theo cột Tháng trước chuyển sang của bảng Sản lượng)` : ` (phần chưa tính lương của người này tháng ${mLbl(pm)})`) + ` × ${fdm(dm)}`);
      const o2 = CH[id] = CH[id] || { id }, q = o2[h] = o2[h] || { t: 0, w: 0, c: 0, v: 0 }; q.t += t; q.c += c; q.v += c * dg; }));
    chSrc.push(...Object.values(srcs)); }
  const CH_KEYS = ['cb', 'dd', 'ck', 'ct', 'cu', 'xl', 'lx'], z0 = { t: 0, w: 0, c: 0, v: 0 };
  // Phần chuyển sang tháng sau (tấn theo loại mủ) — tổng để xem trên Bảng lương chuyển
  const nextT = {}; Object.values(CO).forEach(o => Object.entries(o).forEach(([k, t]) => { nextT[k] = (nextT[k] || 0) + t; }));
  const luongChuyen = { pm, src: chSrc, warn: chWarn, rate: L2 ? { N: RR.N, T: RR.T, I: RR.I, Y: RR.Y, CS: rCu('CS'), IAL: rCu('IAL'), TM: rCu('TM') } : null, next: Object.entries(nextT).map(([k, t]) => ({ k, label: (PER[k] || [])[6] || k, t })),
    heads: { cb: 'Chế biến', dd: 'Đánh đông', ck: 'CKCĐ + NT', ct: 'Chà thùng', cu: 'Cán ủ', xl: 'Xe xúc lật cán ủ', lx: 'Lái xe' },
    rows: Object.values(CH).map(o => { const e = P[o.id].e, r = { id: o.id, k: e.k, name: e.name, mst: e.mst, title: e.title, c: 0, v: 0 };
      CH_KEYS.forEach(k => { r[k] = o[k] || z0; r.c += r[k].c; r.v += r[k].v; }); return r; }) };
  // Lái máy xuất hàng (nhập cuối tháng ở Xe nâng) + chuyển pallet lên kho Công ty (Nhập kho › tháng): người chấm ở vùng Lái máy phục vụ xuất hàng, theo công cả tháng
  const csl = ((D.crew_sl || []).find(x => x.id === `xe|${m}`) || {}).sl || {}, fgm = ((D.finished_goods || []).find(x => x.id === m) || {}).values || {};
  const xuat = (+csl['XUAT|H_3L'] || 0) + (+csl['XUAT|H_10'] || 0) || (+fgm.LAI_MAY || 0), chuyen = +fgm.CHUYEN_PALLET || 0;
  addLine('xh', 0, xuat); addPos('xh', 'XN', 0, xuat, DM.xnH, GDG.XN); addLine('ch', 0, chuyen); addPos('ch', 'XN', 0, chuyen, DM.xnC, GDG.XN);
  const wX = mergeMembers((D.xe_shifts || []).filter(s => s.period === m && s.viec === 'XUAT')), fX = xuat * DM.xnH + chuyen * DM.xnC;
  if (fX) { const ws = Object.fromEntries(Object.entries(wX).filter(([id]) => P[id])); if (!Object.keys(ws).length) unpaid.push('Lái máy xuất hàng, chuyển pallet: chưa có người chấm công ở vùng Lái máy phục vụ xuất hàng');
    Object.entries(split(fX, ws)).forEach(([id, c]) => { P[id].spc += c; P[id].sp += c * GDG.XN; htAdd(id, 0, GDG.XN, { xh: xuat * DM.xnH, ch: chuyen * DM.xnC }, c / fX); part(id, 'lm', 'Lái máy xuất hàng, chuyển pallet', c, c * GDG.XN, false, `(${f3(xuat)} t × ${fdm(DM.xnH)} + ${f3(chuyen)} t × ${fdm(DM.xnC)}) chia theo công ở vùng lái máy`); }); }
  (EMP.chuse || []).filter(e => e.k === 'LX').forEach(e => { const p = P[e.id];
    p.parts.lx = { label: 'Vận chuyển mủ ngày thường', c: p.lxc || 0, v: p.lxv || 0, fx: `${f3(p.qN)} t mủ nước + ${f3(p.qR)} t mủ RSS + ${f3(p.qT)} t đông tạp (quy khô theo phiếu đội × tỷ lệ tính lương) × định mức` };
    if (p.lxlc) p.parts.lxL = { label: 'Vận chuyển mủ ngày lễ', c: p.lxlc, v: p.lxlv, hol: true, fx: `${f3(p.qlN + p.qlR + p.qlT)} t quy khô ngày lễ × định mức × hệ số lễ` }; });
  roundCS(L, P, (rs => (rs.length === 1 && +rs[0] > 0 ? +rs[0] : 1))([...new Set(holOf(m).map(h => h.r))]));
  // ăn ca, khấu trừ, thuế
  // hệ số lễ của tháng (các ngày lễ cùng hệ số thì lấy hệ số đó; khác nhau hoặc không có ngày lễ thì 1) — đổi tiền Lương khác ngày lễ ra công
  const HRL = (rs => (rs.length === 1 && +rs[0] > 0 ? +rs[0] : 1))([...new Set(holOf(m).map(h => h.r))]);
  const th = thGet('chuse', m), W = workOf(D, m);
  const rows = E_.map(e => {
    const p = P[e.id], t = th.rows[e.id] || {}, lk = +t.lk || 0, lkc = F.DG ? lk / F.DG : 0, lkl = +t.lkl || 0, lklc = F.DG ? lkl / F.DG / HRL : 0;
    // Lương khác ngày lễ (form Các khoản khấu trừ): số tiền nhập tay đã gồm hệ số lễ; công = tiền ÷ đơn giá ÷ hệ số lễ (công lễ chưa nhân hệ số, như Excel)
    if (lk || lkl) { const hn = lk ? { LK: { c: lkc, v: lk } } : {}, hl = lkl ? { LK: { c: lklc, v: lkl } } : {};
      p.ln.lk = { c: lkc, v: lk, lc: lklc, lv: lkl, ht: { n: hn, l: hl } }; if (lk) p.ht.n.LK = hn.LK; if (lkl) p.ht.l.LK = hl.LK;
      if (lk) p.parts.lk = { label: 'Lương khác', c: lkc, v: lk, fx: `${t.lknd || 'Nhập trên form tháng'}; công = ${fmt(lk)} ÷ ${fmt(F.DG)}` };
      if (lkl) p.parts.lkL = { label: 'Lương khác ngày lễ', c: lklc, v: lkl, hol: true, fx: `${t.lknd || 'Nhập trên form tháng'}; công = ${fmt(lkl)} ÷ ${fmt(F.DG)}${HRL !== 1 ? ` ÷ hệ số lễ ${HRL}` : ''}` }; }
    const au = W.auto[e.id] || {}, at = W.att[e.id] || {}, days = new Set(Object.keys(au).map(Number));
    (at.days || []).forEach((c, i) => { if (c === 'SP') days.add(i + 1); });
    const ng = days.size, ns = (at.sang || []).filter(Boolean).length, cc = sumBy(Object.values(au), x => x.cong);
    const tong = p.sp + p.le + lk + lkl, tg = ng * F.AN, ts = ns * F.AN_SANG, tt = tong + tg + ts;
    const bh = +t.bh || 0, truy = +t.truy || 0, khac = (+t.khac || 0) + (+t.uh || 0), cd = Math.round(Math.max(0, tong - bh - truy) * F.CD), ung = tg;
    const tx = pitOf(F, t, tt, bh, truy, tg + ts, (+t.pckv || 0) * F.BH_BASE), thue = tx.thue, nhan = tt - cd - truy - ung - bh - khac - thue;
    return { id: e.id, k: e.k, e, name: e.name, title: e.title, mst: e.mst, nhom: e.nhom, cc, spc: p.spc, sp: p.sp, lec: p.lec, le: p.le, lkc, lk, lklc, lkl, tong, ng, tg, ns, ts, tt, cd, truy, ung, bh, khac, thue, tx, nhan,
      ht: p.ht, htCu: p.htCu, ln: p.ln, TL: tong, LE: p.le + lkl, CQD: p.spc + p.lec, AN: ng, THU: cd + truy + bh + khac + thue, NHAN: nhan, parts: Object.values(p.parts).filter(x => Math.abs(x.v) > 0.5), th: t };
  });
  // Bảng phân toán theo mẫu Chư Sê
  const PN = { CB: 'Chế biến', CBNL: 'Chế biến · ngoại lệ', CTT: 'Cán tạo tờ', TL: 'Trực lò', TPR: 'Thành phẩm RSS', DD: 'Đánh đông', CK: 'CKCĐ + NT', CT: 'Chà thùng', CBC: 'Chế biến · tháng trước chuyển sang', DDC: 'Đánh đông · tháng trước chuyển sang', CKC: 'CKCĐ + NT · tháng trước chuyển sang', CTC: 'Chà thùng · tháng trước chuyển sang', CU: 'Cán ủ', CUC: 'Cán ủ tháng trước chuyển sang', XN: 'Xe nâng', XL: 'Xe xúc lật cán ủ', XLC: 'Xe xúc lật cán ủ tháng trước chuyển sang', LXC: 'Lái xe · tháng trước chuyển sang', LXN: 'Mủ nước', LXR: 'Mủ RSS', LXT: 'Mủ đông tạp', LX: 'Lái xe' };
  const posOf = ln => Object.keys(L).filter(k => k.startsWith(ln + '#')).map(k => Object.assign({ pos: k.split('#')[1] }, L[k]));
  const B = k => { const ps = posOf(k), b = L[k] || { t: 0, lt: 0 }; return { t: b.t, lt: b.lt, ct: sumBy(ps, x => x.ct), cl: sumBy(ps, x => x.cl), tt: sumBy(ps, x => x.tt), tl: sumBy(ps, x => x.tl) }; };
  // định mức của dòng = tổng định mức các vị trí của dòng, không cộng vị trí "tháng trước chuyển sang" (trùng định mức vị trí gốc);
  // dòng lái xe: các vị trí là loại mủ (cùng một khâu) nên lấy bình quân theo sản lượng trong tháng
  const CARRY_POS = new Set(['CBC', 'DDC', 'CKC', 'CTC', 'CUC', 'XLC', 'LXC']), LX_LN = new Set(['lx', 'ilN', 'ilT']);
  // dòng chỉ có phần chuyển sang (tháng không phát sinh): lấy định mức của phần chuyển sang
  const dmOf = k => { const all = posOf(k), own = all.filter(x => !CARRY_POS.has(x.pos)), ps = own.length ? own : all; if (!ps.length) return null;
    if (!LX_LN.has(k)) return sumBy(own.length ? ps : ps.filter((x, i) => ps.findIndex(y => y.pos === x.pos) === i), x => x.dm) || null;
    const t = sumBy(ps, x => x.t + x.lt); return t ? sumBy(ps, x => x.ct + x.cl) / t : null; };
  const R_ = (stt, name, k) => { const o = B(k); return { kind: 'r', key: k, stt, name, ...o, dm: dmOf(k) }; };
  const posRows = k => { const ps = posOf(k); return ps.length > 1 || k === 'rss' ? ps.map(x => ({ kind: 'pos', key: k, name: PN[x.pos] || x.pos, dm: x.dm, t: x.t, lt: x.lt, ct: x.ct, cl: x.cl, tt: x.tt, tl: x.tl })) : []; };
  const withPos = list => list.flatMap(x => [x, ...posRows(x.key)]);
  const G_ = (stt, name, rs) => ({ kind: 'g', stt, name, t: 0, lt: 0, ct: sumBy(rs, x => x.ct), cl: sumBy(rs, x => x.cl), tt: sumBy(rs, x => x.tt), tl: sumBy(rs, x => x.tl), dm: null });
  const I = [R_('01', 'Chế biến mủ SVR3L', 's3'), R_('02', 'Chế biến mủ SVR10 (dây chuyền 2 tấn)', 's10d2'), R_('03', 'Chế biến mủ SVR10 (dây chuyền 1,5 tấn)', 'k'), R_('04', 'Chế biến mủ RSS', 'rss'),
    R_('05', 'Vận chuyển mủ Chư Sê', 'lx'), R_('06', 'Vận chuyển mủ Ia Lâu (SVR3L)', 'ilN'), R_('07', 'Vận chuyển mủ Ia Lâu (SVR10 + NL)', 'ilT')];
  const II = [R_('01', 'Chế biến mủ SVR3L', 'tm3'), R_('02', 'Chế biến mủ SVR10', 'tm10'), R_('03', 'Chế biến mủ ngoại lệ', 'nl')];
  const III = [R_('01', 'Xe nâng · pallet sắt', 'pal'), R_('02', 'Xe nâng · pallet gỗ', 'palg'), R_('03', 'Lái máy phục vụ xuất hàng (nhập cuối tháng)', 'xh'), R_('04', 'Chuyển pallet lên kho Công ty (nhập cuối tháng)', 'ch')];
  const LKr = [{ kind: 'r', key: 'lk', stt: '01', name: 'Lương khác (nhập theo người)', dvt: 'đ', dm: null, t: 0, lt: 0, ct: sumBy(rows, x => x.lkc), cl: sumBy(rows, x => x.lklc), tt: sumBy(rows, x => x.lk), tl: sumBy(rows, x => x.lkl) }];
  const all = I.concat(II, III, LKr), an = sumBy(rows, x => x.tg + x.ts);
  const A = { kind: 'sec', stt: 'A', name: 'Tiền lương chế biến', ct: sumBy(all, x => x.ct), cl: sumBy(all, x => x.cl), tt: sumBy(all, x => x.tt), tl: sumBy(all, x => x.tl) };
  const pt = [A, G_('I', 'Chế biến mủ Công ty', I), ...withPos(I), G_('II', 'Chế biến mủ thu mua', II), ...withPos(II), G_('III', 'Lái xe nâng', III), ...III, G_('IV', 'Lương khác', LKr), ...LKr,
    { kind: 'sec', stt: 'B', name: 'Tiền ăn ca', ct: 0, cl: 0, tt: an, tl: 0, onlyTotal: true }];
  return { rows, pt, ptTotal: A.tt + A.tl, ptAn: an, unpaid, cuWarn, chuyen: luongChuyen, carryOut: CO };
}

/* ---------- 8. TÍNH LƯƠNG — NM THÀNH CÔNG ----------
   Tổ sản xuất (một cột Công mỗi tổ): quỹ tổ = tấn thành phẩm × định mức (đơn giá riêng từng tổ); mỗi ngày quỹ ngày chia theo công của người có công ngày đó (như BCC tổ của file lương), ngày lễ nhân hệ số lễ.
   Đánh đông – cán, Gia công nhiệt, PX SVR10-20 (TC_MONTH): ngày thường gộp quỹ cả tháng, chia theo tổng công ngày thường; ngày lễ vẫn chia riêng theo công ngày lễ.
   Tiền từng người từng dòng công việc làm tròn về đồng, phần lệch làm tròn dồn vào người đầu tiên của tổ.
   Bốc xếp: mỗi ngày tổng quy khô lái xe chở (phiếu đội) × định mức, thu mua theo phiếu thu mua; chia cho người PX SVR10-20 có công theo hệ số nam / nữ.
   Lái xe: quy khô phiếu đội × công/tấn × đơn giá; vận chuyển vật tư = mức lương (thử việc × tỷ lệ) ÷ ngày công chuẩn × công (Giao nhận vật tư). */
const TC_MONTH = new Set(['DD', 'GCN', 'S10']); // tổ chia quỹ ngày thường theo tháng (tổng công tháng); Thành phẩm chia theo từng ngày
const TC_S10_LE = 2.5; // định mức ngày lễ của CHẾ BIẾN MỦ TẠI PX SVR10-20 và PX SVR10-20 TM (ngày thường giữ định mức Danh mục)
function computeTC(m) {
  const D = D_(), F = RT('thanhcong', m), TC_DM = F.DM, E_ = EMP.thanhcong || [], D2 = daysIn(m);
  const DGT = { DD: F.DG_DD, GCN: F.DG_GCN, TP: F.DG_TP, S10: F.DG_S10 };
  // dmL: định mức riêng ngày lễ (nếu có), không có thì dùng định mức ngày thường
  const L = {}; const addL = (k, dm, d, t, dg, dmL) => { if (!t) return; const o = L[k] = L[k] || { dm, t: 0, lt: 0, cl: 0, tl: 0, ct: 0, tt: 0 }, r = holRate(m, d); if (r) { const x = dmL != null ? dmL : dm; o.ldm = x; o.lt += t; o.cl += t * x; o.tl += t * x * dg * r; } else { o.t += t; o.ct += t * dm; o.tt += t * dm * dg; } };
  const P = {}; E_.forEach(e => { P[e.id] = { e, H: 0, K: 0, cc: 0, bxT: 0, bxN: 0, an: 0, sc: 0, st: 0, lc: 0, lt: 0, bc: 0, bt: 0, blc: 0, blt: 0, vc: 0, vt: 0, qt: 0, ql: 0, ltT: 0, dT: 0, dL: 0, ln: {} }; });
  const lnAdd = (id, line, c, v, hol) => { const p = P[id]; if (!p) return; const L1 = p.ln[line] = p.ln[line] || { c: 0, v: 0, lc: 0, lv: 0 }; if (hol) { L1.lc += c; L1.lv += v; } else { L1.c += c; L1.v += v; } };
  const PD = prodDays(D, m), tsc = byDate(D, 'tsc_shifts', m), vt = byDate(D, 'vt_shifts', m), trips = tripQkList(D, m), tripDay = {};
  trips.forEach(t => { (tripDay[t.date] = tripDay[t.date] || []).push(t); });
  const tmDay = Object.fromEntries((AE.thuMuaDays ? AE.thuMuaDays(D, m) : []).map(x => [x.date, ((x.t || {}).qk || 0) / 1000]));
  const fund = { DD: 0, GCN: 0, S10: 0, TP: 0 }, fundL = { DD: {}, GCN: {}, S10: {}, TP: {} }, Hs = { DD: {}, GCN: {}, S10: {}, TP: {} }, unpaid = [];
  for (let d = 1; d <= D2; d++) {
    const date = `${m}-${pad2(d)}`, r = holRate(m, d), T = PD[date] || Z0();
    const rss = T.rss, s35 = T.s3 + T.s5 + T.tm3 + T.tm5, s10ct = T.s10d2 + T.k10 + T.nlc, s10tm = T.tm10 + T.nlt;
    addL('rss_dd', TC_DM.rss_dd, d, rss, DGT.DD); addL('rss_gcn', TC_DM.rss_gcn, d, rss, DGT.GCN); addL('rss_tp', TC_DM.rss_tp, d, rss, DGT.TP);
    addL('s3_dd', TC_DM.s3_dd, d, s35, DGT.DD); addL('s3_tp', TC_DM.s3_tp, d, s35, DGT.TP); addL('s10_ct', TC_DM.s10, d, s10ct, DGT.S10, TC_S10_LE); addL('s10_tm', TC_DM.s10tm, d, s10tm, DGT.S10, TC_S10_LE);
    const dm10 = r ? TC_S10_LE : TC_DM.s10, dm10tm = r ? TC_S10_LE : TC_DM.s10tm; // PX SVR10-20 (cả TM): ngày lễ định mức 2,5
    // công từng tổ trong ngày (Tổ sản xuất)
    const w = { DD: {}, GCN: {}, TP: {}, S10: {} };
    (tsc[date] || []).forEach(s => (s.members || []).forEach(x => { const to = s.to; if (w[to] && P[x.emp] && +x.w) w[to][x.emp] = (w[to][x.emp] || 0) + (+x.w); }));
    Object.entries(w).forEach(([to, ws]) => Object.entries(ws).forEach(([id, x]) => { const p = P[id]; p.cc += x; if (r) p.K += x; else { p.H += x; Hs[to][id] = (Hs[to][id] || 0) + x; } }));
    const comp = { DD: { rss_dd: rss * TC_DM.rss_dd, s3_dd: s35 * TC_DM.s3_dd }, GCN: { rss_gcn: rss * TC_DM.rss_gcn }, S10: { s10_ct: s10ct * dm10, s10_tm: s10tm * dm10tm }, TP: { rss_tp: rss * TC_DM.rss_tp, s3_tp: s35 * TC_DM.s3_tp } };
    const f = {}; for (const k in comp) f[k] = sumBy(Object.values(comp[k]), x => x);
    if (r) ['DD', 'GCN', 'S10', 'TP'].forEach(k => { if (f[k] && !Object.keys(w[k]).length) unpaid.push(`${pad2(d)}/${m.slice(5)} ${gName('thanhcong', k)} (ngày lễ)`);
      Object.entries(split(f[k], w[k])).forEach(([id, c]) => { const p = P[id]; p.lc += c; p.lt += c * DGT[k] * r; for (const ln in comp[k]) if (f[k]) lnAdd(id, ln, c * comp[k][ln] / f[k], c * comp[k][ln] / f[k] * DGT[k] * r, true); }); });
    // ngày thường: quỹ từng ngày chia theo công của chính ngày đó (như BCC tổ của file lương); ngày tổ không có sản lượng (0/0) thì phần chia vào dòng = 0
    // Đánh đông – cán, Gia công nhiệt, PX SVR10-20: chỉ cộng dồn quỹ tháng, chia một lần sau vòng ngày theo tổng công ngày thường
    else ['DD', 'GCN', 'S10', 'TP'].forEach(k => { fund[k] += f[k]; for (const ln in comp[k]) fundL[k][ln] = (fundL[k][ln] || 0) + comp[k][ln];
      if (TC_MONTH.has(k)) return;
      if (f[k] && !Object.keys(w[k]).length) unpaid.push(`${pad2(d)}/${m.slice(5)} ${gName('thanhcong', k)}: có sản lượng nhưng chưa có công ở Tổ sản xuất`);
      Object.entries(split(f[k], w[k])).forEach(([id, c]) => { const p = P[id]; p.sc += c; p.st += c * DGT[k]; if (f[k]) for (const ln in comp[k]) lnAdd(id, ln, c * comp[k][ln] / f[k], c * comp[k][ln] / f[k] * DGT[k], false); }); });
    // lái xe, bốc xếp: bốc xếp chỉ tính quy khô mủ đông tạp — phiếu lái xe → dòng bx, phiếu Thu mua → dòng bx_tm
    const tl = tripDay[date] || [], qTot = sumBy(tl, x => x.t), qTM = tmDay[date] || 0;
    addL('bx', TC_DM.bx, d, qTot, F.DG_BX); addL('bx_tm', TC_DM.bxtm, d, qTM, F.DG_BX);
    tl.forEach(x => { const p = P[x.driver]; if (!p) return; const q = x.n + x.t; addL('lx', F.LX_CONG, d, q, F.DG_LXC); lnAdd(x.driver, 'lx', q * F.LX_CONG, q * F.DG_VC * (r || 1), !!r); if (r) { p.ql += q; p.ltT += q * F.DG_VC * r; } else { p.qt += q; } });
    new Set(tl.map(x => x.driver)).forEach(id => { const p = P[id]; if (p) { p.an++; if (r) p.dL++; else p.dT++; } });
    const wb = {}; Object.keys(w.S10).forEach(id => { wb[id] = P[id].e.gender === 'nu' ? TC_DM.bxF : TC_DM.bxM; });
    if ((qTot || qTM) && !Object.keys(wb).length) unpaid.push(`${pad2(d)}/${m.slice(5)} Bốc xếp (không có người PX SVR10-20 chấm công)`);
    [['bx', qTot, TC_DM.bx], ['bx_tm', qTM, TC_DM.bxtm]].forEach(([ln, q, dm]) => Object.entries(split(q, wb)).forEach(([id, t]) => { const p = P[id], c = t * dm, v = c * F.DG_BX * (r || 1); p.bxT += t; p.bxN++; if (r) { p.blc += c; p.blt += v; } else { p.bc += c; p.bt += v; } lnAdd(id, ln, c, v, !!r); }));
    // vận chuyển vật tư
    (vt[date] || []).forEach(s => (s.members || []).forEach(x => { const p = P[x.emp]; if (p && +x.w) { p.vc += +x.w; if (!tl.some(y => y.driver === x.emp)) p.an++; } }));
  }
  // Đánh đông – cán, Gia công nhiệt, PX SVR10-20 ngày thường: quỹ cả tháng (tấn × định mức các ngày thường) chia theo tổng công ngày thường của từng người
  // (ngày tổ làm mà không ra thành phẩm — vd cán ủ — vẫn được tính công); ngày lễ đã chia riêng theo công ngày lễ ở trên
  TC_MONTH.forEach(k => {
    if (fund[k] && !Object.keys(Hs[k]).length) unpaid.push(`${gName('thanhcong', k)}: có sản lượng ngày thường nhưng cả tháng chưa có công ở Tổ sản xuất`);
    Object.entries(split(fund[k], Hs[k])).forEach(([id, c]) => { const p = P[id]; p.sc += c; p.st += c * DGT[k]; if (fund[k]) for (const ln in fundL[k]) lnAdd(id, ln, c * fundL[k][ln] / fund[k], c * fundL[k][ln] / fund[k] * DGT[k], false); });
  });
  // Làm tròn đồng: tiền từng người ở từng dòng công việc (ngày thường, ngày lễ riêng) làm tròn về đồng; phần lệch giữa tổng quỹ (làm tròn) và
  // tổng đã làm tròn của từng người dồn vào người đầu tiên của tổ (theo thứ tự danh sách) có tiền ở dòng đó → tổng từng cột khớp đúng quỹ
  const LN_TO = { rss_dd: 'DD', s3_dd: 'DD', rss_gcn: 'GCN', s10_ct: 'S10', s10_tm: 'S10', bx: 'S10', bx_tm: 'S10', rss_tp: 'TP', s3_tp: 'TP', lx: 'LX' };
  Object.entries(LN_TO).forEach(([ln, to]) => ['v', 'lv'].forEach(fv => {
    const has = E_.filter(e => P[e.id].ln[ln] && Math.abs(P[e.id].ln[ln][fv]) > 1e-9); if (!has.length) return;
    const tot = sumBy(has, e => P[e.id].ln[ln][fv]); let s = 0;
    has.forEach(e => { const L1 = P[e.id].ln[ln]; L1[fv] = Math.round(L1[fv]); s += L1[fv]; });
    const first = has.find(e => e.k === to) || has[0]; P[first.id].ln[ln][fv] += Math.round(tot) - s;
  }));
  const lnSum = (p, keys, fv) => keys.reduce((a, k) => a + ((p.ln[k] || {})[fv] || 0), 0), LN_CB = ['rss_dd', 's3_dd', 'rss_gcn', 's10_ct', 's10_tm', 'rss_tp', 's3_tp'];
  E_.forEach(e => { const p = P[e.id]; if (e.k === 'LX') return; p.st = lnSum(p, LN_CB, 'v'); p.lt = lnSum(p, LN_CB, 'lv'); p.bt = lnSum(p, ['bx', 'bx_tm'], 'v'); p.blt = lnSum(p, ['bx', 'bx_tm'], 'lv'); });
  Object.values(L).forEach(o => { o.tt = Math.round(o.tt); o.tl = Math.round(o.tl); });
  // hệ số tổ bình quân tháng (quỹ ÷ tổng công) — chỉ để hiển thị; Thành phẩm chia theo từng ngày ở trên
  const hsT = {}; ['DD', 'GCN', 'S10', 'TP'].forEach(k => { const tot = sumBy(Object.values(Hs[k]), x => x); hsT[k] = tot ? fund[k] / tot : 0; });
  const th = thGet('thanhcong', m), W = workOf(D, m); let vtSum = 0;
  // Lương chế độ: ngày có mã CĐ (Chế độ) ở Chấm công — chọn ở cột "Chấm công khác" của Giao nhận vật tư (hoặc Chấm công) — tính như vận chuyển vật tư:
  // mức lương (thử việc × tỷ lệ) ÷ ngày công chuẩn × số ngày CĐ, ngày lễ không nhân hệ số (ăn ca không tính ở đây mà theo tab Ăn ca sáng)
  Object.entries(W.att).forEach(([id, a]) => { const p = P[id]; if (!p) return;
    (a.days || []).forEach((code, i) => { if (code !== CD_CODE) return; const date = `${m}-${pad2(i + 1)}`; p.cdc = (p.cdc || 0) + 1;
      if (p.e.k === 'LX' && !(tripDay[date] || []).some(y => y.driver === id) && !(vt[date] || []).some(s => (s.members || []).some(x => x.emp === id && +x.w))) p.an++; }); });
  // Chế độ muộn: ngày mã CĐM ở Chấm công tháng trước → gộp vào Lương chế độ tháng này; mức lương, thử việc theo form của tháng chấm (tháng trước);
  // không cộng vào tổng công, không tính ăn ca
  const pmT = AE.prevPeriod(m), thP = thGet('thanhcong', pmT), CDM = {};
  (D.attendance || []).filter(a => a.period === pmT).forEach(a => { const n = (a.days || []).filter(c => c === CDM_CODE).length; if (n) CDM[a.emp] = (CDM[a.emp] || 0) + n; });
  const rows = E_.map(e => {
    const p = P[e.id], t = th.rows[e.id] || {}, luong = +t.luong || 0, tv = !!t.tv, at0 = W.att[e.id] || {};
    let r;
    if (e.k === 'LX') {
      const vtv = Math.round(luong * (tv ? F.TV : 1) / F.NC * p.vc); vtSum += vtv; if (p.vc) p.ln.vt = { c: p.vc, v: vtv, lc: 0, lv: 0 };
      r = { so: p.dT, cc: p.dT + p.dL + p.vc, sc: p.qt * F.LX_CONG, st: (p.ln.lx || {}).v || 0, lc: p.ql * F.LX_CONG, lt: (p.ln.lx || {}).lv || 0, bc: 0, bt: 0, blc: 0, blt: 0, vc: p.vc, vt: vtv };
      r.parts = [{ label: 'Vận chuyển mủ ngày thường', c: r.sc, v: r.st, fx: `${f3(p.qt)} t quy khô theo phiếu đội × ${fdm(F.LX_CONG)} công/t × ${fmt(F.DG_LXC)} đ` },
        { label: 'Vận chuyển mủ ngày lễ', c: r.lc, v: r.lt, hol: true, fx: `${f3(p.ql)} t quy khô ngày lễ × hệ số lễ` },
        { label: 'Vận chuyển vật tư' + (tv ? ' (thử việc)' : ''), c: r.vc, v: r.vt, fx: luong ? `${fmt(luong)}${tv ? ` × ${pct(F.TV * 100)}` : ''} ÷ ${F.NC} × ${f1(p.vc)} công` : `${f1(p.vc)} công; chưa có mức lương (tải ở tab Các khoản khấu trừ qua lương)` }];
    } else {
      r = { so: p.H, cc: p.cc, sc: p.sc, st: p.st, lc: p.lc, lt: p.lt, bc: p.bc, bt: p.bt, blc: p.blc, blt: p.blt, vc: 0, vt: 0 };
      r.hs = hsT[e.k];
      r.parts = [{ label: 'Lương chế biến ngày thường', c: r.sc, v: r.st, fx: `${f1(p.H)} công; ${TC_MONTH.has(e.k) ? 'quỹ ngày thường cả tháng chia theo tổng công ngày thường' : 'quỹ từng ngày chia theo công của ngày đó'} = ${fc(r.sc)} công quy đổi × ${fmt(DGT[e.k])} (hệ số bình quân tổ ${fdm(hsT[e.k] || 0)})` }, { label: 'Lương chế biến ngày lễ', c: r.lc, v: r.lt, hol: true, fx: p.K ? `${f1(p.K)} công ngày lễ, chia quỹ ngày lễ theo công` : '' }];
      if (e.k === 'S10') r.parts.push({ label: 'Bốc xếp mủ', c: r.bc + r.blc, v: r.bt + r.blt, fx: `${p.bxN} lượt; tấn quy khô mủ đông tạp (phiếu lái xe + thu mua) × hệ số ${e.gender === 'nu' ? 'nữ' : 'nam'} ÷ tổng hệ số người có công = ${f3(p.bxT)} t × ${fdm(TC_DM.bx)} công/t` });
    }
    const cdoc = p.cdc || 0, cdov = cdoc ? Math.round(luong * (tv ? F.TV : 1) / F.NC * cdoc) : 0;
    const cm = CDM[e.id] || 0, tP = thP.rows[e.id] || {}, luongP = +tP.luong || 0, tvP = !!tP.tv, cmv = cm ? Math.round(luongP * (tvP ? F.TV : 1) / F.NC * cm) : 0;
    r.cdoc = cdoc + cm; r.cdov = cdov + cmv; r.cdmc = cm; r.cc += cdoc;
    if (cdoc || cm) p.ln.cdo = { c: cdoc + cm, v: cdov + cmv, lc: 0, lv: 0 };
    if (cm) r.parts.push({ label: 'Lương chế độ muộn' + (tvP ? ' (thử việc)' : ''), c: cm, v: cmv, fx: `${f1(cm)} ngày chế độ muộn (CĐM) tháng ${mLbl(pmT)}; ` + (luongP ? `${fmt(luongP)}${tvP ? ` × ${pct(F.TV * 100)}` : ''} ÷ ${F.NC} × ${f1(cm)} (mức lương tháng ${mLbl(pmT)}); không cộng vào tổng công` : `chưa có mức lương tháng ${mLbl(pmT)} (tải ở tab Các khoản khấu trừ qua lương)`) });
    if (cdoc) { r.parts.push({ label: 'Lương chế độ' + (tv ? ' (thử việc)' : ''), c: cdoc, v: cdov, fx: luong ? `${fmt(luong)}${tv ? ` × ${pct(F.TV * 100)}` : ''} ÷ ${F.NC} × ${f1(cdoc)} ngày chế độ (CĐ)` : `${f1(cdoc)} ngày chế độ (CĐ); chưa có mức lương (tải ở tab Các khoản khấu trừ qua lương)` }); }
    const lk = +t.lk || 0; if (lk) { p.ln.lk = { c: lk / F.DG, v: lk, lc: 0, lv: 0 }; r.parts.push({ label: 'Lương khác', c: lk / F.DG, v: lk, fx: `${t.lknd || 'Nhập trên form tháng'}; công = ${fmt(lk)} ÷ ${fmt(F.DG)}` }); }
    // Ăn ca: số ngày được tích ở Chấm công › Ăn ca sáng (mọi bộ phận, kể cả lái xe)
    const an = (at0.sang || []).filter(Boolean).length;
    const tc = r.sc + r.lc + r.bc + r.blc + r.vc + cdoc, tt = r.st + r.lt + r.bt + r.blt + r.vt + r.cdov + lk, at = an * F.AN, tong = tt + at;
    const truy = +t.truy || 0, khac = (+t.khac || 0) + (+t.uh || 0);
    const ded = b => { const cd = Math.round(Math.max(0, tong - at - b) * F.CD), tx = pitOf(F, t, tong, b, truy, at, +t.pckvt || 0); return { bh: b, cd, tx, thue: tx.thue, thu: b + truy + cd + tx.thue + khac }; };
    // BHXH, YT, TN = 0 khi trong tháng không có lương, hoặc trừ xong thực nhận bị âm
    let K = ded(+t.bh || 0); if (K.bh && (tt <= 0 || tong - K.thu < 0)) K = ded(0);
    const { bh, cd, tx, thue, thu } = K;
    return Object.assign(r, { id: e.id, k: e.k, e, name: e.name, title: e.title + (tv ? ' (thử việc)' : ''), mst: e.mst, luong, lk, tc, tt, an, at, tong, bh, truy, cd, khac, thue, tx, thu, nhan: tong - thu,
      ln: p.ln, TL: tt, LE: r.lt + r.blt, CQD: tc, AN: an, THU: thu, NHAN: tong - thu, parts: r.parts.filter(x => Math.abs(x.v) > 0.5), th: t });
  });
  const B = k => { const o = L[k] || { dm: 0, t: 0, lt: 0, cl: 0, tl: 0, ct: 0, tt: 0 }; return Object.assign({}, o); };
  const lx = B('lx'); lx.tt = Math.round(lx.t * F.DG_VC); lx.tl = sumBy(rows.filter(x => x.k === 'LX'), x => x.lt); lx.dmLbl = fdm(F.LX_CONG);
  const pt = [
    ['g', 'I', 'CHẾ BIẾN MỦ RSS1-3', ['rss_dd', 'rss_gcn', 'rss_tp']], ['r', '01', 'Khối lượng khâu Đánh đông + cán', 'rss_dd'], ['r', '02', 'Khối lượng gia công nhiệt', 'rss_gcn'], ['r', '03', 'Khối lượng khâu thành phẩm', 'rss_tp'],
    ['g', 'II', 'CHẾ BIẾN MỦ SVR3L-5', ['s3_dd', 's3_tp']], ['r', '01', 'Khối lượng khâu Đánh đông + cán', 's3_dd'], ['r', '02', 'Khối lượng khâu thành phẩm', 's3_tp'],
    ['g', 'III', 'CHẾ BIẾN MỦ TẠI PX SVR10-20', ['s10_ct']], ['r', '01', 'Khối lượng mủ thành phẩm', 's10_ct'],
    ['g', 'IV', 'CHẾ BIẾN MỦ TẠI PX SVR10-20 TM', ['s10_tm']], ['r', '01', 'Khối lượng mủ thành phẩm', 's10_tm'],
    ['g', 'V', 'BỐC XẾP MỦ ĐÔNG TẠP', ['bx', 'bx_tm']], ['r', '01', 'Bốc xếp mủ đông, tạp xuống xe', 'bx'], ['r', '02', 'Bốc xếp mủ đông, tạp xuống xe TM', 'bx_tm'],
    ['g', 'VI', 'LƯƠNG LÁI XE MỦ', ['lx']], ['r', '01', 'Khối lượng vận chuyển mủ nguyên liệu QK', 'lx'],
    ['g', 'VII', 'LƯƠNG KHÁC', ['lk', 'cdo']], ['r', '01', 'Lương khác (nhập theo người)', 'lk'], ['r', '02', 'Lương chế độ', 'cdo'],
  ].map(x => { const [kind, stt, name, key] = x, LKO = { dm: null, dvt: 'đ', t: 0, lt: 0, ct: sumBy(rows, y => y.lk) / F.DG, cl: 0, tt: sumBy(rows, y => y.lk), tl: 0 },
      CDO = { dm: null, dvt: 'công', t: 0, lt: 0, ct: sumBy(rows, y => y.cdoc || 0), cl: 0, tt: sumBy(rows, y => y.cdov || 0), tl: 0 }, Bk = k => (k === 'lx' ? lx : k === 'lk' ? LKO : k === 'cdo' ? CDO : B(k));
    if (kind === 'g') { const s = key.map(Bk); return { kind, stt, name, dm: null, t: 0, lt: 0, ct: sumBy(s, y => y.ct), cl: sumBy(s, y => y.cl), tt: sumBy(s, y => y.tt), tl: sumBy(s, y => y.tl) }; }
    return { kind: 'r', key, stt, name, ...Bk(key) }; });
  return { rows, pt, ptTotal: sumBy(pt.filter(x => x.kind === 'g'), x => x.tt + x.tl), vtTotal: vtSum, unpaid };
}
const HTC_DUMMY = 0;
const CACHE = {};
const calc = (f, m) => { if (!hasApp(m)) return { rows: [], pt: [], ptTotal: 0, ptAn: 0, vtTotal: 0, unpaid: [] }; const k = f + '|' + m + '|' + THV + '|' + ADB.version; return CACHE[k] || (CACHE[k] = f === 'chuse' ? computeCS(m) : computeTC(m)); };

/* ============ 8. BÁO CÁO LƯƠNG ============ */
function tip(e, h) { const t = $('#pl-tip'); t.innerHTML = h; t.style.display = 'block'; t.style.left = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8) + 'px'; t.style.top = Math.min(e.clientY + 14, innerHeight - t.offsetHeight - 8) + 'px'; }
function untip() { const t = $('#pl-tip'); if (t) t.style.display = 'none'; }
function bindTips(box) { box.querySelectorAll('[data-tip]').forEach(el => { el.addEventListener('mousemove', e => tip(e, el.dataset.tip)); el.addEventListener('mouseleave', untip); }); }
function niceTop(mx, steps = 5) { const step = Math.pow(10, Math.floor(Math.log10(mx / steps))); const n = [1, 2, 2.5, 5, 10].map(x => x * step).find(x => mx / x <= steps) || step * 10; return { top: Math.ceil(mx / n) * n, n }; }
const int0 = x => fmt(x);
const COLS = {
  chuse: [['spc', fc], ['sp', fmt], ['lec', fc, 1], ['le', fmt, 1], ['lkc', fc], ['lk', fmt], ['lklc', fc, 1], ['lkl', fmt, 1], ['tong', fmt], ['ng', int0], ['tg', fmt], ['ns', int0], ['ts', fmt], ['tt', fmt], ['cd', fmt], ['truy', fmt], ['ung', fmt], ['bh', fmt], ['thue', fmt], ['khac', fmt], ['nhan', fmt]],
  thanhcong: [['luong', fmt], ['sc', fc], ['st', fmt], ['lc', fc, 1], ['lt', fmt, 1], ['bc', fc], ['bt', fmt], ['blc', fc, 1], ['blt', fmt, 1], ['vc', f1], ['vt', fmt], ['lk', fmt], ['cdoc', f1], ['cdov', fmt], ['tc', fc], ['tt', fmt], ['an', int0], ['at', fmt], ['tong', fmt], ['bh', fmt], ['truy', fmt], ['cd', fmt], ['thue', fmt], ['khac', fmt], ['thu', fmt], ['nhan', fmt]],
};
const SUMK = ['TL', 'LE', 'CQD', 'AN', 'THU', 'NHAN'];
const groupsShown = () => FAC[S.f].groups.map(g => g.k).filter(k => !S.g || S.g === k);
// Lương khác trình bày như một bộ phận riêng trên biểu đồ: tách khỏi tổ của người nhận
const chartGroups = () => groupsShown().concat(['LK']);
// Thành Công: Lương khác gồm Khác (tải lên) và Lương chế độ
const grpTL = (rows, k) => (k === 'LK' ? sumBy(rows, x => (x.lk || 0) + (x.lkl || 0) + (x.cdov || 0)) : sumBy(rows.filter(x => x.k === k), x => x.TL - (x.lk || 0) - (x.lkl || 0) - (x.cdov || 0)));
const grpN = (rows, k) => (k === 'LK' ? rows.filter(x => x.lk || x.lkl || x.cdov).length : rows.filter(x => x.k === k).length);
const gLabel = k => (k === 'LK' ? 'Lương khác' : gName(S.f, k));
/* Bộ lọc công việc (một ô, 2 tầng: nhóm › công việc, giống Bảng phân toán): áp cho cả báo cáo.
   Khi lọc, mỗi người chỉ còn phần lương của các dòng công việc được chọn; ăn ca, khấu trừ, số nhận để trống. */
const jobKeys = () => (S.job ? S.job.split(',') : null);
function jobView(r, keys) {
  let c = 0, v = 0, lc = 0, lv = 0; const hs = { n: {}, l: {} }, part = {};
  keys.forEach(k => { const L = r.ln && r.ln[k]; if (!L) return; c += L.c; v += L.v; lc += L.lc; lv += L.lv; part[k] = L;
    if (L.ht) ['n', 'l'].forEach(p => { for (const cat in L.ht[p]) { const o = hs[p][cat] = hs[p][cat] || { c: 0, v: 0 }; o.c += L.ht[p][cat].c; o.v += L.ht[p][cat].v; } }); });
  if (Math.abs(v + lv) < 0.5 && Math.abs(c + lc) < 1e-6) return null;
  const z = { ng: 0, tg: 0, ns: 0, ts: 0, tt: 0, cd: 0, truy: 0, ung: 0, bh: 0, khac: 0, thue: 0, nhan: 0, an: 0, at: 0, tong: 0, thu: 0, luong: 0, so: 0 };
  const o = Object.assign({}, r, z, { _job: true, NHAN0: r.NHAN, ht: hs, TL: v + lv, LE: lv, CQD: c + lc, AN: 0, THU: 0, NHAN: 0 });
  const lkv = part.lk ? part.lk.v : 0;
  o.lk = lkv; o.lkc = part.lk ? part.lk.c : 0; o.lkl = part.lk ? part.lk.lv || 0 : 0; o.lklc = part.lk ? part.lk.lc || 0 : 0;
  if (S.f === 'chuse') Object.assign(o, { spc: c - (part.lk ? part.lk.c : 0), sp: v - lkv, lec: lc - o.lklc, le: lv - o.lkl, tong: v + lv });
  else { const sum = (ks, f) => sumBy(ks.filter(k => part[k]), k => part[k][f]), cb = Object.keys(part).filter(k => k !== 'bx' && k !== 'vt' && k !== 'lk' && k !== 'cdo');
    Object.assign(o, { sc: sum(cb, 'c'), st: sum(cb, 'v'), lc: sum(cb, 'lc'), lt: sum(cb, 'lv'), bc: sum(['bx'], 'c'), bt: sum(['bx'], 'v'), blc: sum(['bx'], 'lc'), blt: sum(['bx'], 'lv'), vc: sum(['vt'], 'c'), vt: sum(['vt'], 'v'), cdoc: sum(['cdo'], 'c'), cdov: sum(['cdo'], 'v'), tc: c + lc - (part.cdo ? r.cdmc || 0 : 0), tt: v + lv }); }
  return o;
}
const baseRows = m => { const q = noMark(S.q), keys = jobKeys(); let rows = calc(S.f, m).rows.filter(r => (!S.g || r.k === S.g) && (!q || noMark(r.name + ' ' + r.mst + ' ' + r.id).includes(q)));
  if (keys) rows = rows.map(r => jobView(r, keys)).filter(Boolean); return rows; };
// danh sách chọn công việc lấy theo cấu trúc Bảng phân toán của nhà máy
function jobOptions() {
  const pt = calc(S.f, hasApp(S.m) ? S.m : MONTHS[MONTHS.length - 1]).pt, out = []; let g = null, g2 = null;
  const leafs = (from, stopKinds) => { const ks = []; for (let i = from + 1; i < pt.length && !stopKinds.includes(pt[i].kind); i++) if (pt[i].key && (pt[i].kind === 'r' || pt[i].kind === 'sub')) ks.push(pt[i].key); return ks; };
  pt.forEach((o, i) => {
    if (o.kind === 'g') { g = out.length; out.push({ v: leafs(i, ['g', 'sec']).join(','), l: `${o.stt}. ${o.name}`, lv: 1 }); }
    else if (o.kind === 'g2') out.push({ v: leafs(i, ['g', 'g2', 'sec', 'r']).join(','), l: `${o.stt} ${o.name}`, lv: 2 });
    else if ((o.kind === 'r' || o.kind === 'sub') && o.key && g != null) out.push({ v: o.key, l: o.kind === 'sub' ? `· ${o.name}` : `${o.stt} ${o.name}`, lv: o.kind === 'sub' ? 3 : 2 });
  });
  return out.filter(x => x.v);
}
const sumR = (rows, keys) => { const o = {}; keys.forEach(k => { o[k] = sumBy(rows, r => r[k]); }); return o; };
const prevM = () => { const i = MONTHS.indexOf(S.m); return i > 0 ? MONTHS[i - 1] : null; };
const holShort = m => (holOf(m).length ? 'Ngày lễ: ' + holOf(m).map(h => `${String(h.d).padStart(2, '0')}/${m.slice(5)} ×${h.r}`).join(', ') : '');
const holInfo = m => holOf(m).length ? 'Ngày lễ: ' + holOf(m).map(h => `<b style="color:var(--hol)">${String(h.d).padStart(2, '0')}/${m.slice(5)} ${esc(h.name)} ×${h.r}</b>`).join(', ') : 'Tháng không có ngày lễ';

function luongHTML() {
  if ((S.view === 'ht' && S.f !== 'chuse') || (S.view === 'th' && S.f === 'chuse') || (S.view === 'chuyen' && S.f !== 'chuse')) S.view = 'luong';
  if (S.job && !jobOptions().some(o => o.v === S.job)) S.job = null;
  const sc = scope();
  if (sc) { S.g = sc; S.view = 'luong'; } else if (!hasApp(S.m)) S.view = 'lk';
  const F = FAC[S.f], th = thGet(S.f, S.m);
  const thBanner = th.src === 'file'
    ? `<div class="banner"><span>Bảo hiểm và các khoản thu hộ tháng ${mLbl(S.m)} lấy từ file <b>${esc(th.file)}</b>, cập nhật ${esc(new Date(th.at).toLocaleString('vi-VN'))}.</span><button class="lnk" data-tab="thuho">Xem ở tab Các khoản khấu trừ qua lương</button></div>`
    : th.src === 'dm' ? `<div class="banner"><span>Tháng ${mLbl(S.m)} chưa tải file khấu trừ: BHXH đang tính theo số bảo hiểm ở Danh mục › Nhân viên; truy thu, thu khác, thuế TNCN bằng 0.</span><button class="lnk" data-tab="thuho">Xem ở tab Các khoản khấu trừ qua lương</button></div>`
    : th.src === 'mau' ? `<div class="banner warn"><span>Bảo hiểm và các khoản thu hộ tháng ${mLbl(S.m)} đang là số mẫu để xem thử.</span><button class="lnk" data-tab="thuho">Cập nhật ở tab Các khoản khấu trừ qua lương</button></div>`
    : `<div class="banner warn"><span>Chưa có thông tin bảo hiểm tháng ${mLbl(S.m)}: BHXH, truy thu, thu khác đang tính bằng 0${S.f === 'thanhcong' ? ', lương vận chuyển vật tư chưa ra tiền vì chưa có mức lương' : ''}.</span><button class="lnk" data-tab="thuho">Tải form ở tab Các khoản khấu trừ qua lương</button></div>`;
  return `
  <div class="pane-head"><div><h2>Báo cáo lương công nhân${typeof IS_APP === 'undefined' ? ' <span class="chip warn" title="Số sản lượng, chấm công sinh mẫu theo công thức đã chốt">Dữ liệu mẫu</span>' : ''}</h2>
    <p>${esc(F.full)}${sc ? ' · ' + esc(gName(S.f, sc)) : ''}, tháng ${mLbl(S.m)}. ${sc ? 'Chỉ xem lương của bộ phận mình. ' : ''}Bấm vào biểu đồ để chọn tháng hoặc bộ phận, bấm tên người trong bảng lương để xem phiếu lương và tài khoản nhận tiền.</p></div>
    <div class="toolbar"><span class="small muted">Bộ phận</span>${ddHTML('grp')}
      <span class="small muted">Công việc</span>${ddHTML('job')}
      <input id="pl-q" type="search" placeholder="Tìm họ tên, mã NV, ${esc(S.f === 'chuse' ? 'mã số thuế' : MST_L(S.f))}" aria-label="Tìm người" value="${esc(S.q)}" style="width:230px"></div></div>
  ${sc ? (hasApp(S.m) ? '' : `<div class="banner warn"><span>Tháng ${mLbl(S.m)} chưa có số trên app.</span></div>`) : hasApp(S.m) ? thBanner : `<div class="banner warn"><span>Tháng ${mLbl(S.m)} chưa có số trên app, chỉ xem được Bảng lũy kế (lấy từ dữ liệu cũ đã đẩy lên).</span><button class="lnk" data-tab="cu">Đẩy dữ liệu cũ</button></div>`}
  ${!sc && (calc(S.f, S.m).unpaid || []).length ? `<div class="banner warn"><span>Có quỹ lương chưa chia được vì cột chấm công không có người (${calc(S.f, S.m).unpaid.length} chỗ): ${esc(calc(S.f, S.m).unpaid.slice(0, 6).join('; '))}${calc(S.f, S.m).unpaid.length > 6 ? '…' : ''}</span></div>` : ''}
  ${!sc && hasApp(S.m) && (calc(S.f, S.m).cuWarn || []).length ? `<div class="banner warn"><span>Tồn cán ủ cần kiểm tra ở Sản lượng khai thác &amp; chế biến: ${esc(calc(S.f, S.m).cuWarn.join('; '))}</span></div>` : ''}
  <div id="pl-jobb"></div>
  <div class="pl-kpis" id="pl-kpis"></div>
  <div class="pl-row">
    <section class="pl-card"><div class="pl-card-h"><h3 id="pl-tr-h">Biến động tổng tiền lương</h3><span class="pl-seg2" id="pl-tr-mode"><button data-tm="m" aria-pressed="${S.tm !== 'lk'}">Theo tháng</button><button data-tm="lk" aria-pressed="${S.tm === 'lk'}">Lũy kế</button></span></div><div class="sub" id="pl-tr-sub"></div>
      <div class="pl-cb"><div class="pl-legend" id="pl-legend"></div><div id="pl-trend"></div></div></section>
    <section class="pl-card"><h3>Cơ cấu tổng tiền lương theo bộ phận</h3><div class="sub">Tháng ${mLbl(S.m)}, bấm phần để lọc theo bộ phận</div>
      <div class="pl-cb"><div class="pl-donut"><div id="pl-donut"></div><div class="pl-dl" id="pl-dl"></div></div></div></section>
  </div>
  <section class="pl-sheet">
    <div class="pl-sheet-h">
      ${sc ? '<div class="tabs" role="tablist" aria-label="Chọn bảng"><button role="tab" data-view="luong" aria-selected="true">Bảng lương</button></div>' : `<div class="tabs" role="tablist" aria-label="Chọn bảng"><button role="tab" data-view="luong" aria-selected="${S.view === 'luong'}">Bảng lương</button>${S.f === 'chuse' ? `<button role="tab" data-view="chuyen" aria-selected="${S.view === 'chuyen'}">Bảng lương chuyển</button>` : ''}<button role="tab" data-view="pt" aria-selected="${S.view === 'pt'}">${S.f === 'chuse' ? 'Bảng phân toán' : 'Bảng nghiệm thu'}</button>${S.f === 'chuse' ? `<button role="tab" data-view="ht" aria-selected="${S.view === 'ht'}">Bảng hạch toán</button>` : `<button role="tab" data-view="th" aria-selected="${S.view === 'th'}">Bảng tổng hợp</button>`}<button role="tab" data-view="bq" aria-selected="${S.view === 'bq'}">Lương bình quân</button><button role="tab" data-view="ck" aria-selected="${S.view === 'ck'}">Bảng chuyển khoản</button><button role="tab" data-view="lk" aria-selected="${S.view === 'lk'}">Bảng lũy kế</button></div>`}
      <span id="pl-sub"></span><span class="grow"></span><span id="pl-t-title" hidden></span><span class="small muted" id="pl-t-info"></span>
      <button class="lnk" id="pl-toggle" type="button">Thu gọn tất cả</button><button class="btn sm" id="pl-print" type="button">In phiếu</button><button class="btn sm primary" id="pl-xlsx" type="button">↓ Xuất Excel</button>
    </div>
    <div class="p-only" id="pl-phead"></div><div class="pl-sw"><div class="pl-scroll" data-sk="pl"><table class="pl-t" id="pl-t"></table></div></div><div class="p-only" id="pl-pfoot"></div>
  </section>
  <p class="pl-note" id="pl-note"></p>`;
}
function luongAfter() {
  renderKpis(); renderTrend(); renderDonut(); renderTable();
  $('#pl-tr-mode').addEventListener('click', e => { const b = e.target.closest('[data-tm]'); if (!b) return; S.tm = b.dataset.tm; document.querySelectorAll('[data-tm]').forEach(x => x.setAttribute('aria-pressed', x === b)); untip(); renderTrend(); });
  let qt; $('#pl-q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { S.q = e.target.value; renderKpis(); renderTrend(); renderDonut(); renderTable(); }, 200); });
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { S.view = scope() ? 'luong' : b.dataset.view; document.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-selected', x === b)); renderTable(); }));
  $('#pl-sub').addEventListener('click', e => { const b = e.target.closest('[data-htp]'); if (b) { S.htp = b.dataset.htp; renderTable(); } });
  $('#pl-t').addEventListener('click', e => { const pk = e.target.closest('[data-pk]'), pg = e.target.closest('[data-pg]');
    if (pk) { const k = pk.dataset.pk; S.ptOpen.has(k) ? S.ptOpen.delete(k) : S.ptOpen.add(k); renderTable(); return; }
    if (pg) { const k = pg.dataset.pg; S.ptCol.has(k) ? S.ptCol.delete(k) : S.ptCol.add(k); renderTable(); return; } });
  $('#pl-t').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-pk],[data-pg]')) { e.preventDefault(); e.target.click(); } });
  $('#pl-t').addEventListener('click', e => { const n = e.target.closest('.nm'); if (n) { openSlip(n.dataset.id); return; } const g = e.target.closest('[data-g]'); if (!g) return; const k = g.dataset.g; S.col.has(k) ? S.col.delete(k) : S.col.add(k); renderTable(); });
  $('#pl-t').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-g],.nm')) { e.preventDefault(); e.target.click(); } });
  document.querySelector('.pl-scroll').addEventListener('scroll', e => { const sc = e.target; sc.parentNode.classList.toggle('more', sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 2); });
  $('#pl-toggle').addEventListener('click', e => { if (S.view !== 'pt') return; e.stopImmediatePropagation(); const A = S.ptAll || { groups: [], prods: [] };
    const allOpen = A.groups.every(g => !S.ptCol.has(g)) && A.prods.every(k => S.ptOpen.has(k));
    if (allOpen) { S.ptOpen.clear(); A.groups.forEach(g => S.ptCol.add(g)); } else { S.ptCol.clear(); A.prods.forEach(k => S.ptOpen.add(k)); } renderTable(); });
  $('#pl-toggle').addEventListener('click', () => { if (S.col.size >= groupsShown().length) S.col.clear(); else groupsShown().forEach(k => S.col.add(k)); renderTable(); });
  $('#pl-xlsx').addEventListener('click', exportTable);
  const tbl = () => [$('#pl-t')];
  $('#pl-print').addEventListener('click', () => { if (S.view === 'pt') { printAs('pl-print-table', null, tbl); return; } const keep = new Set(S.col); printAs('pl-print-table', () => { S.col.clear(); renderTable(); }, tbl); S.col = keep; renderTable(); });
}
function setGroup(k) { const sc = scope(); S.g = sc || k; ddSync('grp'); renderKpis(); renderTrend(); renderDonut(); renderTable(); }

/* Ô chọn có tìm kiếm (Bộ phận) và cây thu gọn / mở rộng (Công việc) */
const DD = {
  grp: { ph: 'Tìm bộ phận…', items: () => (scope() ? [] : [{ v: '', l: 'Tất cả bộ phận', lv: 1 }]).concat(FAC[S.f].groups.filter(g => !scope() || g.k === scope()).map(g => ({ v: g.k, l: g.name, lv: 1 }))), val: () => S.g || '', set: v => setGroup(v) },
  job: { ph: 'Tìm công việc…', tree: true, items: () => [{ v: '', l: 'Tất cả công việc', lv: 1 }].concat(jobOptions()), val: () => S.job || '',
    set: v => { S.job = v || null; untip(); renderKpis(); renderTrend(); renderDonut(); renderTable(); } },
};
const ddExp = {}; // nhóm đang mở rộng trong cây công việc, theo nhà máy
const ddItems = k => { const it = DD[k].items(), last = {}; it.forEach((x, i) => { x.i = i; x.par = x.lv > 1 ? last[x.lv - 1] : null; last[x.lv] = i; x.kids = false; if (x.par != null) it[x.par].kids = true; }); return it; };
const ddLabel = k => { const it = ddItems(k), x = it.find(o => o.v === DD[k].val()); return !x ? '' : x.lv === 3 && x.par != null ? `${it[x.par].l} ${x.l}` : x.l; };
const ddHTML = k => `<div class="dd" id="dd-${k}"><button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="dd-v">${esc(ddLabel(k))}</span><span class="dd-car" aria-hidden="true">▾</span></button>
  <div class="dd-pop" hidden><div class="dd-top"><input class="dd-q" type="search" placeholder="${DD[k].ph}" aria-label="${DD[k].ph}">${DD[k].tree ? '<button type="button" class="lnk small" data-dd-all="1">Mở rộng tất cả</button>' : ''}</div><div class="dd-list" role="listbox"></div></div></div>`;
function ddSync(k) { const el = document.getElementById('dd-' + k); if (el) el.querySelector('.dd-v').textContent = ddLabel(k); }
function ddRender(k) {
  const el = document.getElementById('dd-' + k), q = noMark(el.querySelector('.dd-q').value), it = ddItems(k), cur = DD[k].val(), ex = ddExp[S.f] = ddExp[S.f] || new Set();
  // mở sẵn nhóm chứa mục đang chọn
  if (DD[k].tree && cur) { let x = it.find(o => o.v === cur); while (x && x.par != null) { ex.add(it[x.par].v); x = it[x.par]; } }
  const hit = new Set(); if (q) it.forEach(x => { if (noMark(x.l).includes(q)) { hit.add(x.i); let p = x.par; while (p != null) { hit.add(p); p = it[p].par; } } });
  const vis = x => { if (q) { if (hit.has(x.i)) return true; let p = x.par; while (p != null) { if (hit.has(p) && noMark(it[p].l).includes(q)) return true; p = it[p].par; } return false; }
    let p = x.par; while (p != null) { if (!ex.has(it[p].v)) return false; p = it[p].par; } return true; };
  const rows = it.filter(vis);
  el.querySelector('.dd-list').innerHTML = rows.length ? rows.map(x => { const open = q ? true : ex.has(x.v);
    return `<div class="dd-it lv${x.lv}${x.v === cur ? ' on' : ''}" role="option" aria-selected="${x.v === cur}" data-v="${esc(x.v)}">${DD[k].tree ? (x.kids ? `<button type="button" class="dd-tg" data-tg="${esc(x.v)}" aria-label="${open ? 'Thu gọn' : 'Mở rộng'}" aria-expanded="${open}">${open ? '▾' : '▸'}</button>` : '<span class="dd-tg sp"></span>') : ''}<span class="dd-l">${esc(x.l)}</span></div>`; }).join('')
    : '<div class="dd-empty">Không tìm thấy</div>';
  const all = el.querySelector('[data-dd-all]'); if (all) { const groups = it.filter(x => x.kids); all.textContent = groups.every(x => ex.has(x.v)) ? 'Thu gọn tất cả' : 'Mở rộng tất cả'; all.hidden = !!q; }
}
function ddOpen(k, on) {
  document.querySelectorAll('.dd').forEach(d => { if (d.id !== 'dd-' + k || !on) { d.querySelector('.dd-pop').hidden = true; d.querySelector('.dd-btn').setAttribute('aria-expanded', 'false'); } });
  if (!on) return; const el = document.getElementById('dd-' + k); el.querySelector('.dd-pop').hidden = false; el.querySelector('.dd-btn').setAttribute('aria-expanded', 'true');
  const qi = el.querySelector('.dd-q'); qi.value = ''; ddRender(k); qi.focus();
}
document.addEventListener('click', e => {
  const d = e.target.closest('.dd'); if (!d) { ddOpen(null, false); return; }
  const k = d.id.slice(3);
  if (e.target.closest('.dd-btn')) { ddOpen(k, d.querySelector('.dd-pop').hidden); return; }
  const tg = e.target.closest('[data-tg]'); if (tg) { const ex = ddExp[S.f]; ex.has(tg.dataset.tg) ? ex.delete(tg.dataset.tg) : ex.add(tg.dataset.tg); ddRender(k); return; }
  if (e.target.closest('[data-dd-all]')) { const ex = ddExp[S.f], g = ddItems(k).filter(x => x.kids); if (g.every(x => ex.has(x.v))) ex.clear(); else g.forEach(x => ex.add(x.v)); ddRender(k); return; }
  const it = e.target.closest('.dd-it'); if (it) { DD[k].set(it.dataset.v); ddSync(k); ddOpen(k, false); }
});
document.addEventListener('input', e => { if (e.target.classList.contains('dd-q')) ddRender(e.target.closest('.dd').id.slice(3)); });
document.addEventListener('keydown', e => {
  const d = e.target.closest && e.target.closest('.dd'); if (!d) return; const k = d.id.slice(3);
  if (e.key === 'Escape') { ddOpen(k, false); d.querySelector('.dd-btn').focus(); }
  if (e.key === 'Enter' && e.target.classList.contains('dd-q')) { e.preventDefault(); const q = noMark(e.target.value), x = q ? ddItems(k).find(o => noMark(o.l).includes(q)) : null; if (x) { DD[k].set(x.v); ddSync(k); ddOpen(k, false); } }
});

/* KPI */
function renderKpis() {
  const r = baseRows(S.m), t = sumR(r, SUMK), pm = prevM(), pr = pm ? baseRows(pm) : null, pt = pr ? sumR(pr, SUMK) : null;
  const avg = r.length ? t.TL / r.length : 0, pavg = pr && pr.length ? pt.TL / pr.length : null, vs = pm ? ` so với ${mLbl(pm)}` : '';
  const K = [
    ['main', 'Số tiền được nhận', fmt(t.NHAN), pt ? dTxt(chg(t.NHAN, pt.NHAN)) + vs : ''],
    ['', 'Tổng tiền lương', fmt(t.TL), pt ? dTxt(chg(t.TL, pt.TL)) + vs : ''],
    ['', 'Lương ngày lễ', fmt(t.LE), holOf(S.m).length ? (t.TL ? pct(t.LE / t.TL * 100) + ' tổng tiền lương' : '–') : 'Tháng không có ngày lễ'],
    ['', 'Bình quân mỗi người', fmt(avg), pavg ? dTxt(chg(avg, pavg)) + vs : ''],
    ['', 'Công quy đổi', fc(t.CQD), fmt(t.AN) + ' công ăn ca'],
    ['', 'Các khoản khấu trừ qua lương', fmt(t.THU), S.f === 'chuse' ? 'BHXH, truy thu, ĐPCĐ, khác' : 'BHXH, truy thu, ĐPCĐ, khác'],
    ['', 'Số người', fmt(r.length), groupsShown().length + ' bộ phận'],
  ];
  if (jobKeys()) {
    const lb = ddLabel('job');
    $('#pl-jobb').innerHTML = `<div class="banner"><span>Đang lọc công việc <b>${esc(lb)}</b>: số liệu chỉ gồm phần lương của công việc này; ăn ca, khấu trừ và số nhận để trống.</span><button class="lnk" id="pl-job-x">Bỏ lọc</button></div>`;
    $('#pl-job-x').onclick = () => { S.job = null; ddSync('job'); $('#pl-jobb').innerHTML = ''; renderKpis(); renderTrend(); renderDonut(); renderTable(); };
    K.splice(0, K.length,
      ['main', 'Tiền lương công việc', fmt(t.TL), pt ? dTxt(chg(t.TL, pt.TL)) + vs : ''],
      ['', 'Lương ngày lễ', fmt(t.LE), holOf(S.m).length ? (t.TL ? pct(t.LE / t.TL * 100) + ' tiền lương công việc' : '–') : 'Tháng không có ngày lễ'],
      ['', 'Bình quân mỗi người', fmt(avg), pavg ? dTxt(chg(avg, pavg)) + vs : ''],
      ['', 'Công quy đổi', fc(t.CQD), ''],
      ['', 'Số người có làm', fmt(r.length), new Set(r.map(x => x.k)).size + ' bộ phận']);
  } else $('#pl-jobb').innerHTML = '';
  $('#pl-kpis').innerHTML = K.map(([c, k, v, d]) => `<div class="pl-kpi ${c}"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('');
}
/* Xu hướng */
function renderTrend() {
  const box = $('#pl-trend'); if (!box) return;
  if (!MONTHS.length) { box.innerHTML = '<div class="empty">Chưa có tháng nào có số trên app</div>'; $('#pl-legend').innerHTML = ''; return; }
  const W = Math.max(box.clientWidth, 320), H = 290, pl = 46, pr = 10, pt = 26, pb = 34, gs = chartGroups();
  const lk = S.tm === 'lk';
  let data = MONTHS.map(m => { const r = baseRows(m); const v = gs.map(k => grpTL(r, k)); const tot = v.reduce((a, b) => a + b, 0); return { m, v, tot, avg: r.length ? tot / r.length : 0 }; });
  // lũy kế trong năm: cộng dồn từ tháng đầu năm có số liệu tới từng tháng
  if (lk) { let acc = null, accAvg = 0, yr = ''; data = data.map(d => { if (d.m.slice(0, 4) !== yr) { yr = d.m.slice(0, 4); acc = gs.map(() => 0); accAvg = 0; } acc = acc.map((x, j) => x + d.v[j]); accAvg += d.avg; return { m: d.m, v: acc.slice(), tot: acc.reduce((a, b) => a + b, 0), avg: accAvg }; }); }
  $('#pl-tr-sub').textContent = lk ? 'Cột: tổng tiền lương cộng dồn từ đầu năm, xếp chồng theo bộ phận. Đường phía trên: bình quân mỗi người cộng dồn (triệu đ)' : 'Cột: tổng tiền lương xếp chồng theo bộ phận. Đường phía trên: bình quân mỗi người (triệu đ)';
  const A = niceTop(Math.max(...data.map(d => d.tot), 1) * 1.38), y = v => pt + (H - pt - pb) * (1 - v / A.top);
  const hi = Math.max(...data.map(d => d.avg), 1), lo = Math.min(...data.map(d => d.avg)), band = (H - pt - pb) * 0.2, y2 = v => pt + 4 + band * (1 - (v - lo) / ((hi - lo) || 1));
  const bw = (W - pl - pr) / data.length, barW = Math.min(52, bw * 0.56);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Tổng tiền lương theo tháng">`;
  for (let v = 0; v <= A.top + 1e-6; v += A.n) s += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--sunk)"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${fM(v)}</text>`;
  s += `<text x="${pl - 6}" y="10" text-anchor="end" font-size="10.5" fill="var(--muted)">triệu đ</text>`;
  data.forEach((d, i) => {
    const cx = pl + bw * i + bw / 2, sel = d.m === S.m, hol = holOf(d.m).length;
    const tt = `<b>${lk ? 'Lũy kế đến' : 'Tháng'} ${mLbl(d.m)}</b>: ${fmt(d.tot)} đ<br>` + gs.map((k, j) => `${esc(gLabel(k))}: ${fmt(d.v[j])} (${pct(d.tot ? d.v[j] / d.tot * 100 : 0)})`).join('<br>') + `<br>Bình quân/người${lk ? ' lũy kế' : ''}: ${fmt(d.avg)} đ`;
    s += `<g class="hit" data-m="${d.m}" data-tip="${esc(tt)}"><rect x="${pl + bw * i + 2}" y="${pt - 18}" width="${bw - 4}" height="${H - pt - pb + 18}" rx="4" fill="${sel ? 'var(--accent-soft)' : 'transparent'}"/>`;
    let acc = 0; d.v.forEach((v, j) => { if (!v) return; s += `<rect x="${cx - barW / 2}" y="${y(acc + v)}" width="${barW}" height="${Math.max(0, y(acc) - y(acc + v))}" fill="${GCOL[gs[j]]}"/>`; acc += v; });
    s += `<text x="${cx}" y="${y(d.tot) - 6}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fg)">${fM(d.tot)}</text><text x="${cx}" y="${H - 16}" text-anchor="middle" font-size="12" fill="${sel ? 'var(--fg)' : 'var(--muted)'}" font-weight="${sel ? 700 : 400}">${mLbl(d.m)}</text>`;
    if (hol) s += `<text x="${cx}" y="${H - 2}" text-anchor="middle" font-size="10" fill="var(--hol)">có ngày lễ</text>`;
    s += '</g>';
  });
  const pts = data.map((d, i) => [pl + bw * i + bw / 2, y2(d.avg)]);
  s += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="var(--fg)" stroke-width="2" pointer-events="none"/>`;
  pts.forEach((p, i) => { s += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--surface)" stroke="var(--fg)" stroke-width="2" pointer-events="none"/><text x="${p[0]}" y="${p[1] - 8}" text-anchor="middle" font-size="11" fill="var(--muted)" pointer-events="none">${fM(data[i].avg)}</text>`; });
  box.innerHTML = s + '</svg>'; bindTips(box);
  box.querySelectorAll('[data-m]').forEach(el => el.addEventListener('click', () => setMonth(el.dataset.m)));
  $('#pl-legend').innerHTML = gs.filter((k, j) => data.some(d => d.v[j])).map(k => `<span style="--c:${GCOL[k]}">${esc(gLabel(k))}</span>`).join('') + `<span class="line" style="--c:var(--fg)">Bình quân/người${lk ? ' lũy kế' : ''}</span>`;
}
/* Cơ cấu */
function arc(cx, cy, r, ri, a0, a1) { const L = a1 - a0 > Math.PI ? 1 : 0, p = (a, rr) => [cx + rr * Math.sin(a), cy - rr * Math.cos(a)]; const [x0, y0] = p(a0, r), [x1, y1] = p(a1, r), [x2, y2] = p(a1, ri), [x3, y3] = p(a0, ri); return `M${x0} ${y0}A${r} ${r} 0 ${L} 1 ${x1} ${y1}L${x2} ${y2}A${ri} ${ri} 0 ${L} 0 ${x3} ${y3}Z`; }
function renderDonut() {
  const r = baseRows(S.m), pm = prevM(), pr = pm ? baseRows(pm) : [];
  const gs = chartGroups().map(k => ({ k, n: grpN(r, k), v: grpTL(r, k), pv: grpTL(pr, k) })).filter(x => x.n && x.v);
  const T = gs.reduce((s, x) => s + x.v, 0) || 1;
  let s = '<svg viewBox="0 0 200 200" role="img" aria-label="Cơ cấu tổng tiền lương theo bộ phận">', a = 0;
  gs.forEach(x => { const b = a + x.v / T * Math.PI * 2; s += `<path class="hit" data-gk="${x.k}" d="${arc(100, 100, 92, 58, a, Math.min(b, a + Math.PI * 2 - 1e-4))}" fill="${GCOL[x.k]}" stroke="var(--surface)" stroke-width="2" data-tip="${esc(`<b>${gLabel(x.k)}</b>: ${fmt(x.v)} đ (${pct(x.v / T * 100)})<br>${x.n} người`)}"/>`; a = b; });
  s += `<text x="100" y="94" text-anchor="middle" font-size="12" fill="var(--muted)">Tổng tiền lương</text><text x="100" y="114" text-anchor="middle" font-size="19" font-weight="700" fill="var(--fg)">${fM(T)} tr</text></svg>`;
  $('#pl-donut').innerHTML = s; bindTips($('#pl-donut'));
  $('#pl-donut').querySelectorAll('[data-gk]').forEach(el => el.addEventListener('click', () => { untip(); if (el.dataset.gk === 'LK') { S.job = S.job === 'lk' ? null : 'lk'; ddSync('job'); renderKpis(); renderTrend(); renderDonut(); renderTable(); return; } setGroup(S.g === el.dataset.gk ? '' : el.dataset.gk); }));
  $('#pl-dl').innerHTML = gs.map(x => `<div style="--c:${GCOL[x.k]}"><i></i><span>${esc(gLabel(x.k))} <span class="muted">(${x.n} người)</span></span><span class="p">${pct(x.v / T * 100)}</span><span class="d" title="So với tháng trước">${pm ? dTxt(chg(x.v, x.pv)) : ''}</span></div>`).join('');
}

/* Bảng lương */
let ORDER = [];
function headLuong() {
  const mm = S.m.slice(5), yy = S.m.slice(0, 4);
  if (S.f === 'chuse') return `<thead>
<tr><th class="s1" rowspan="3">STT</th><th class="s2" rowspan="3">Họ và tên</th><th rowspan="3">Mã số thuế</th>
<th colspan="2" rowspan="2">Lương sản phẩm</th><th colspan="2" rowspan="2" class="hh">Lương làm ngày lễ</th><th colspan="2" rowspan="2">Lương khác</th><th colspan="2" rowspan="2" class="hh">Lương khác ngày lễ</th><th rowspan="3">Tổng lương</th>
<th colspan="4">Tiền ăn ca</th><th rowspan="3">Tổng thanh toán</th><th colspan="6">Khấu trừ</th><th rowspan="3">Tiền lương<br>còn nhận</th><th rowspan="3" class="ky">Ký nhận</th></tr>
<tr><th colspan="2">Giữa ca</th><th colspan="2">Ăn sáng</th><th rowspan="2">ĐPCĐ</th><th rowspan="2">Truy thu BH</th><th rowspan="2">Ứng ăn ca</th><th rowspan="2">BHXH, YT, TN</th><th rowspan="2">Thuế TNCN</th><th rowspan="2">Khác</th></tr>
<tr><th>Công</th><th>Tiền</th><th class="hh">Công</th><th class="hh">Tiền</th><th>Công</th><th>Tiền</th><th class="hh">Công</th><th class="hh">Tiền</th><th>Công</th><th>Tiền</th><th>Công</th><th>Tiền</th></tr></thead>`;
  return `<thead>
<tr><th class="s1" rowspan="3">STT</th><th class="s2" rowspan="3">Họ và tên</th><th rowspan="3">Chức vụ</th><th rowspan="3">${esc(MST_L(S.f))}</th><th rowspan="3">Mức lương</th>
<th colspan="4">Lương chế biến / vận chuyển mủ</th>
<th colspan="4">Lương bốc xếp mủ</th><th colspan="2" rowspan="2">Vận chuyển vật tư</th><th colspan="3">Lương khác</th>
<th colspan="2" rowspan="2">Tổng tiền lương</th><th colspan="2" rowspan="2">Tiền ăn ca</th><th rowspan="3">Tổng cộng</th>
<th colspan="6" rowspan="2">Các khoản thu qua lương</th><th rowspan="3">Thực nhận</th></tr>
<tr><th colspan="2">Ngày thường</th><th colspan="2" class="hh">Ngày lễ</th><th colspan="2">Ngày thường</th><th colspan="2" class="hh">Ngày lễ</th><th rowspan="2">Khác<br>(tải lên)</th><th colspan="2">Lương chế độ</th></tr>
<tr><th>Công</th><th>Tiền</th><th class="hh">Công</th><th class="hh">Tiền</th><th>Công</th><th>Tiền</th><th class="hh">Công</th><th class="hh">Tiền</th>
<th>Công</th><th>Tiền</th><th>Công</th><th>Tiền</th><th>Công</th><th>Tiền</th><th>Số công</th><th>Tiền</th><th>BHXH</th><th>Truy thu</th><th>ĐPCĐ</th><th>Thuế TNCN</th><th>Khác</th><th>Cộng</th></tr></thead>`;
}
function renderLuong() {
  const r = baseRows(S.m), cols = COLS[S.f], keys = cols.map(c => c[0]), F = FAC[S.f], cs = S.f === 'chuse';
  $('#pl-t-title').textContent = `Bảng thanh toán tiền lương tháng ${mLbl(S.m)}`;
  $('#pl-t-info').innerHTML = holShort(S.m); $('#pl-sub').innerHTML = '';
  const cells = o => cols.map(([k, f, h]) => { const v = o[k]; return `<td class="n${k === 'nhan' ? ' pay' : ''}${h && v ? ' hol' : ''}">${Math.abs(v) > 1e-9 ? f(v) : ''}</td>`; }).join('') + (cs ? '<td class="ky"></td>' : '');
  const pre = cs ? 1 : 2;
  let body = '', stt = 0; ORDER = [];
  F.groups.forEach((g, gi) => {
    const rr = r.filter(x => x.k === g.k); if (!rr.length) return;
    const open = !S.col.has(g.k), sr = sumR(rr, keys); if (!cs) sr.luong = 0;
    body += `<tr class="g"><td class="s1">${ROMAN[gi]}</td><td class="s2" data-g="${g.k}" tabindex="0" aria-expanded="${open}"><span class="tg">${open ? '−' : '+'}</span>${esc(g.name)} <span class="muted" style="font-weight:400">(${rr.length})</span></td>${'<td></td>'.repeat(pre)}${cells(sr)}</tr>`;
    rr.forEach(x => { stt++; ORDER.push(x.id); if (open) body += `<tr class="p"><td class="s1">${stt}</td><td class="s2"><a class="nm" data-id="${x.id}" tabindex="0">${esc(x.name)}</a></td>${cs ? '' : `<td>${esc(x.title)}</td>`}<td class="mono small">${esc(x.mst)}</td>${cells(x)}</tr>`; });
  });
  const tot = sumR(r, keys); if (!cs) tot.luong = 0;
  body += `<tr class="tot"><td class="s1"></td><td class="s2">TỔNG CỘNG</td>${'<td></td>'.repeat(pre)}${cells(tot)}</tr>`;
  $('#pl-t').innerHTML = r.length ? headLuong() + '<tbody>' + body + '</tbody>' : '<tbody><tr><td class="empty">Không có người nào khớp bộ lọc.</td></tr></tbody>';
  $('#pl-note').innerHTML = cs
    ? 'Chế biến (gồm CB mủ RSS 7,0): mỗi ngày chia quỹ theo công người có mặt; cán ủ chia theo nhóm N1/N2/N3. Đánh đông, CKCĐ + NT, chà thùng, xe nâng: quỹ tổ chia theo công cả tháng. Lái xe: quy khô từng người chở × định mức (Ia Lâu 1,2 / 0,46; mủ RSS 0,8 / 1,2). Ngày lễ: tấn ngày lễ × định mức × đơn giá × hệ số lễ, chia theo công ngày lễ của từng người; công lễ chưa nhân hệ số. ĐPCĐ = (Tổng lương − BHXH − Truy thu) × 0,5%. Ứng tiền ăn ca = tiền ăn giữa ca.'
    : 'Lái xe: cột Lương chế biến là lương vận chuyển mủ. Số CCDC lấy theo Danh mục nhân viên. Đánh đông – cán, gia công nhiệt, thành phẩm, PX SVR10-20: công quy đổi = số công chấm × hệ số tổ (hệ số = công khoán của tổ ÷ tổng công chấm), thành tiền = công quy đổi × 211.634. Thành phẩm: quỹ từng ngày chia theo công ngày đó; Đánh đông – cán, gia công nhiệt, PX SVR10-20: quỹ ngày thường cả tháng chia theo tổng công ngày thường; ngày lễ chia riêng theo công ngày lễ. Tiền từng người làm tròn về đồng, phần lệch làm tròn của mỗi dòng công việc dồn vào người đầu tiên của tổ. PX SVR10-20 (cả TM) ngày lễ định mức 2,5. Lái xe: tấn quy khô theo phiếu đội × 251.315 (ngày lễ nhân hệ số), cột công = tấn × 1,25. Bốc xếp: mỗi ngày tổng quy khô lái xe chở × 0,2 công/tấn, chia cho người PX SVR10-20 có công trong ngày theo nam 0,6 · nữ 0,4. Vận chuyển vật tư = mức lương (thử việc × 85%) ÷ 26 × công. Lương khác: Khác (tải lên) theo form Các khoản khấu trừ; Lương chế độ = mức lương (thử việc × 85%) ÷ 26 × số ngày mã CĐ (Chế độ) ở Chấm công; cộng thêm ngày mã CĐM (Chế độ muộn) của tháng trước, tính theo mức lương, thử việc của tháng trước, không cộng vào tổng công. Ăn ca = số ngày được tích ở Chấm công › Ăn ca sáng (mọi bộ phận, kể cả lái xe). ĐPCĐ = (Tổng cộng − Ăn ca − BHXH) × 0,5%.';
}
/* Bảng phân toán (trước là phiếu nghiệm thu) */
function renderPt() {
  const c = calc(S.f, S.m), F = RT(S.f, S.m), hol = holOf(S.m);
  $('#pl-t-title').textContent = S.f === 'chuse' ? `Bảng phân toán tiền lương sản phẩm tháng ${mLbl(S.m)}` : `Bảng nghiệm thu khối lượng, tiền lương tháng ${mLbl(S.m)}`;
  const totPay = sumBy(c.rows, r => r.TL) - (c.vtTotal || 0), diff = c.ptTotal - totPay + (S.f === 'chuse' ? (c.ptAn || 0) - sumBy(c.rows, r => r.tg + r.ts) : 0);
  // bộ lọc công việc (ô chọn trên đầu báo cáo): giữ dòng nhóm có chứa công việc được chọn và các dòng đó
  const keys = jobKeys(), filtered = !!keys, sel = new Set(keys || []);
  const shown = !filtered ? c.pt : c.pt.filter((o, i) => {
    if (o.kind === 'r' || o.kind === 'sub' || o.kind === 'pos') return sel.has(o.key);
    if (o.kind === 'g' || o.kind === 'g2') { for (let j = i + 1; j < c.pt.length && !['g', 'sec'].includes(c.pt[j].kind) && !(o.kind === 'g2' && ['g2', 'r'].includes(c.pt[j].kind)); j++) if (sel.has(c.pt[j].key)) return true; return false; }
    return false; });
  $('#pl-sub').innerHTML = '';
  const fr = baseRows(S.m), fdiff = sumBy(c.pt.filter(o => sel.has(o.key)), o => o.tt + o.tl) - sumBy(fr, r => r.TL);
  $('#pl-t-info').innerHTML = (filtered ? Math.abs(fdiff) < 1 && !S.g && !S.q : Math.abs(diff) < 1) ? '<span class="okc" title="Tổng phân toán bằng tổng tiền lương của bảng lương">✓ Khớp bảng lương</span>' : filtered ? '' : ((c.unpaid || []).length && diff > 0 ? `<span class="warnc" title="Quỹ theo sản lượng × định mức nhưng cột chấm công không có người">Còn ${fmt(diff)} đ quỹ chưa chia</span>` : `<span class="bad">Lệch bảng lương ${fmt(diff)} đ</span>`);
  const dmTxt = o => o.dmLbl != null ? o.dmLbl : (o.dm ? fdm(o.dm) : '');
  const row = o => {
    const dvt = o.dvt || 'Tấn';
    if (o.kind === 'pos') return `<tr class="p pos"><td class="s1"></td><td class="s2 sub">· ${esc(o.name)}</td><td style="text-align:center">${dvt}</td><td class="n">${o.t ? f3(o.t) : ''}</td><td class="n">${fdm(o.dm)}</td><td class="n">${o.ct ? fc(o.ct) : ''}</td><td class="n">${o.tt ? fmt(o.tt) : ''}</td><td class="n hol">${o.lt ? f3(o.lt) : ''}</td><td class="n hol">${o.lt ? fdm(o.dm) : ''}</td><td class="n hol">${o.cl ? fc(o.cl) : ''}</td><td class="n hol">${o.tl ? fmt(o.tl) : ''}</td><td class="n">${o.tt + o.tl ? fmt(o.tt + o.tl) : ''}</td></tr>`;
    if (o.kind === 'sec') return `<tr class="g sec"><td class="s1">${o.stt}</td><td class="s2">${esc(o.name)}</td><td></td><td></td><td></td><td class="n">${o.ct ? fc(o.ct) : ''}</td><td class="n">${o.onlyTotal ? '' : fmt(o.tt)}</td><td></td><td></td><td class="n hol">${o.cl ? fc(o.cl) : ''}</td><td class="n hol">${o.tl ? fmt(o.tl) : ''}</td><td class="n pay">${fmt(o.tt + o.tl)}</td></tr>`;
    if (o.kind === 'w') return `<tr class="p"><td class="s1">${o.stt}</td><td class="s2">${esc(o.name)}<span class="pl-wt">${esc(o.wt)}</span></td><td style="text-align:center">Tấn</td>${'<td></td>'.repeat(9)}</tr>`;
    const cls = o.kind === 'g' ? 'g' : o.kind === 'g2' ? 'g2' : 'p', sub = o.kind === 'sub';
    const pk = o.kind === 'r' && hasPos.has(o.key), tg = o.kind === 'g' ? `<span class="tg">${S.ptCol.has(o.stt) ? '▸' : '▾'}</span>` : pk ? `<span class="tg">${S.ptOpen.has(o.key) ? '▾' : '▸'}</span>` : '';
    const act = o.kind === 'g' ? ` data-pg="${esc(o.stt)}" tabindex="0" aria-expanded="${!S.ptCol.has(o.stt)}"` : pk ? ` data-pk="${esc(o.key)}" tabindex="0" aria-expanded="${S.ptOpen.has(o.key)}"` : '';
    return `<tr class="${cls}"><td class="s1">${o.stt}</td><td class="s2${sub ? ' sub' : ''}${pk ? ' pk' : ''}"${act}>${tg}${esc(o.name)}${o.wt ? `<span class="pl-wt">${esc(o.wt)}</span>` : ''}</td><td style="text-align:center">${o.kind === 'g' ? '' : dvt}</td>
      <td class="n">${o.t ? f3(o.t) : ''}</td><td class="n">${dmTxt(o)}</td><td class="n">${o.ct ? fc(o.ct) : ''}</td><td class="n">${o.tt ? fmt(o.tt) : ''}</td>
      <td class="n hol">${o.lt ? f3(o.lt) : ''}</td><td class="n hol">${o.lt ? (o.ldm != null ? fdm(o.ldm) : dmTxt(o)) : ''}</td><td class="n hol">${o.cl ? fc(o.cl) : ''}</td><td class="n hol">${o.tl ? fmt(o.tl) : ''}</td><td class="n pay">${o.tt + o.tl ? fmt(o.tt + o.tl) : ''}</td></tr>`;
  };
  // thu gọn / mở rộng: dòng sản phẩm mặc định thu gọn (bấm để xem từng tổ), nhóm lớn mở; in, xuất Excel theo đúng phần đang hiện
  const hasPos = new Set(shown.filter(x => x.kind === 'pos').map(x => x.key));
  let colG = false; const visible = shown.filter(o => { if (o.kind === 'g') { colG = S.ptCol.has(o.stt); return true; } if (o.kind === 'sec') { colG = false; return true; } if (colG) return false; return o.kind !== 'pos' || S.ptOpen.has(o.key); });
  S.ptAll = { groups: shown.filter(x => x.kind === 'g').map(x => x.stt), prods: [...hasPos] };
  const G = filtered ? shown.filter(x => (x.kind === 'r' || x.kind === 'sub')) : c.pt.filter(x => x.kind === (S.f === 'chuse' ? 'sec' : 'g')), an = filtered ? 0 : (c.ptAn || 0);
  $('#pl-t').innerHTML = `<thead>
<tr><th class="s1" rowspan="2">STT</th><th class="s2" rowspan="2" style="min-width:300px">Công việc</th><th rowspan="2">ĐVT</th><th colspan="4">Ngày thường</th><th colspan="4" class="hh">Ngày lễ</th><th rowspan="2">Tổng tiền lương</th></tr>
<tr><th>Sản lượng</th><th>Định mức</th><th>Công</th><th>Tiền</th><th class="hh">Sản lượng</th><th class="hh">Định mức</th><th class="hh">Công</th><th class="hh">Tiền</th></tr>
</thead><tbody>${visible.map(row).join('')}<tr class="tot"><td class="s1"></td><td class="s2">CỘNG</td><td></td><td></td><td></td><td class="n">${fc(sumBy(G, x => x.ct))}</td><td class="n">${fmt(sumBy(G, x => (x.onlyTotal ? 0 : x.tt)))}</td><td></td><td></td><td class="n">${fc(sumBy(G, x => x.cl))}</td><td class="n">${fmt(sumBy(G, x => x.tl))}</td><td class="n">${fmt(filtered ? sumBy(G, x => x.tt + x.tl) : c.ptTotal + an)}</td></tr></tbody>`;
  $('#pl-note').innerHTML = S.f === 'chuse'
    ? `Định mức theo sheet "Tính theo định mức" file lương T9/2026, khai báo ở Danh mục. Định mức mỗi dòng = tổng các vị trí (bấm ▸ để xem): SVR3L ${fdm(F.DM.cb3L + F.DM.dd3L + F.DM.ck3L + F.DM.ct3L)} = chế biến ${fdm(F.DM.cb3L)} + đánh đông ${fdm(F.DM.dd3L)} + CKCĐ ${fdm(F.DM.ck3L)} + chà thùng ${fdm(F.DM.ct3L)}; SVR10 dây chuyền 1,5 tấn ${fdm(F.DM.cb10KT + F.DM.cu + F.DM.dd10 + F.DM.ck10 + F.DM.ct10)} = chế biến ra lò ${fdm(F.DM.cb10KT)} + cán ủ ${fdm(F.DM.cu)} + đánh đông ${fdm(F.DM.dd10)} + CKCĐ ${fdm(F.DM.ck10)} + chà thùng ${fdm(F.DM.ct10)}; thu mua SVR10 không có đánh đông, phần xuống mủ thu mua của đánh đông tính riêng dòng II.04 theo sản lượng ghi nhận trên app; ngoại lệ thu mua ${fdm(F.DM.cbNL + F.DM.ck10 + F.DM.ct10)}. Tiền = công × đơn giá (${fmt(F.DG)} đ), ngày lễ nhân hệ số lễ. A khớp cột Tổng lương, CỘNG khớp Tổng thanh toán của bảng lương (B = tiền ăn giữa ca + hỗ trợ tiền ăn sáng).`

    : `Thành tiền = sản lượng × định mức × ${fmt(F.DG)}; ngày lễ nhân thêm hệ số lễ. Lái xe: tấn quy khô × ${fmt(F.DG_VC)}, cột công = tấn × ${fdm(F.LX_CONG)}. SVR3L và SVR5 gộp một dòng. Bốc xếp TM: số tấn đông, tạp thu mua theo ngày, chia như dòng 01 (người PX SVR10-20 có công, nam 0,6 · nữ 0,4); vị trí lấy số trên app sẽ bổ sung. Lương vận chuyển vật tư / thử việc không qua nghiệm thu, xem ở Bảng tổng hợp; vì vậy tổng nghiệm thu được đối chiếu với tổng tiền lương trừ phần vận chuyển vật tư.`;
}
/* Bảng chuyển khoản lương (mẫu ngân hàng của từng nhà máy): số tiền = số còn nhận / thực nhận trên bảng lương */
function renderCk() {
  const r = baseRows(S.m), F = FAC[S.f], cs = S.f === 'chuse', mm = S.m.slice(5), yy = S.m.slice(0, 4);
  const nd = F.ck.replace('{mm}', mm).replace('{yyyy}', yy);
  $('#pl-t-title').textContent = `Bảng chuyển khoản tiền lương, ăn giữa ca tháng ${mLbl(S.m)}`; $('#pl-sub').innerHTML = '';
  ORDER = r.map(x => x.id);
  const amt = x => (x._job ? x.NHAN0 : x.NHAN); r.forEach(x => { x.CK = amt(x); });
  const pay = r.filter(x => x.CK > 0), ok = pay.filter(x => x.e.bankAcc), miss = pay.filter(x => !x.e.bankAcc);
  const nm = x => `<a class="nm" data-id="${x.id}" tabindex="0">${esc(x.name)}</a>`;
  const acc = x => `<td class="mono txt">${esc(x.e.bankAcc || '')}</td>`;
  let head, body, foot;
  if (cs) {
    head = `<thead><tr><th class="s1">STT</th><th>Số tài khoản thẻ</th><th class="s2" style="position:static">Họ tên</th><th style="min-width:150px">Tiền lương, ăn giữa ca<br>tháng ${mm}/${yy}</th><th>Tổng cộng</th><th>Nội dung</th><th>Ngân hàng thụ hưởng<br>(chi nhánh)</th></tr></thead>`;
    body = ok.map((x, i) => `<tr class="p"><td class="s1">${i + 1}</td>${acc(x)}<td>${nm(x)}</td><td class="n">${fmt(x.CK)}</td><td class="n pay">${fmt(x.CK)}</td><td class="small">${esc(nd)}</td><td>${esc(x.e.bank)}</td></tr>`).join('');
    foot = `<tr class="tot"><td class="s1"></td><td></td><td>Tổng</td><td class="n">${fmt(sumBy(ok, x => x.CK))}</td><td class="n">${fmt(sumBy(ok, x => x.CK))}</td><td></td><td></td></tr>`;
  } else {
    head = `<thead><tr><th class="s1">STT</th><th class="s2">Họ tên</th><th>Chức vụ</th><th>Tiền lương</th><th>Nội dung</th><th>Số tài khoản thẻ</th><th>Tại ngân hàng</th></tr></thead>`;
    body = ok.map((x, i) => `<tr class="p"><td class="s1 txt">${String(i + 1).padStart(2, '0')}</td><td class="s2">${nm(x)}</td><td>${esc(x.e.title)}</td><td class="n pay">${fmt(x.CK)}</td><td class="small">${esc(nd)}</td>${acc(x)}<td>${esc(x.e.bank)}</td></tr>`).join('');
    foot = `<tr class="tot"><td class="s1"></td><td class="s2">Tổng cộng</td><td></td><td class="n">${fmt(sumBy(ok, x => x.CK))}</td><td></td><td></td><td></td></tr>`;
  }
  const missRows = miss.length ? `<tr class="g miss"><td class="s1"></td><td colspan="6">Chưa có số tài khoản, không đưa vào file chuyển khoản (${miss.length} người · ${fmt(sumBy(miss, x => x.CK))} đ)</td></tr>` +
    miss.map(x => `<tr class="p wn"><td class="s1"></td>${cs ? `<td class="muted">—</td><td>${nm(x)}</td><td class="n">${fmt(x.CK)}</td><td class="n">${fmt(x.CK)}</td><td class="small muted">Bổ sung ở Danh mục › Nhân viên</td><td></td>` : `<td class="s2">${nm(x)}</td><td>${esc(x.e.title)}</td><td class="n">${fmt(x.CK)}</td><td class="small muted">Bổ sung ở Danh mục › Nhân viên</td><td class="muted">—</td><td></td>`}</tr>`).join('') : '';
  $('#pl-t').innerHTML = pay.length ? head + '<tbody>' + body + foot + missRows + '</tbody>' : '<tbody><tr><td class="empty">Không có người nào khớp bộ lọc.</td></tr></tbody>';
  $('#pl-t-info').innerHTML = `${ok.length} người` + (miss.length ? ` · <span class="warnc">${miss.length} người chưa có tài khoản</span>` : '');
  $('#pl-note').innerHTML = (jobKeys() ? 'Đang lọc công việc: bảng chỉ gồm người có làm công việc đó, số tiền chuyển vẫn là toàn bộ số nhận của người đó. ' : '') + `Số tiền chuyển = ${cs ? 'Tiền lương còn nhận' : 'Số tiền thực nhận'} trên bảng lương (đã trừ bảo hiểm, truy thu, ĐPCĐ${cs ? ', ứng tiền ăn ca' : ''} và khoản khác). Số tài khoản, ngân hàng lấy ở Danh mục › Nhân viên; nội dung chuyển khoản theo mẫu "${esc(nd)}". Người có số nhận bằng 0 hoặc âm không đưa vào bảng.${cs ? ' Cột Tổng cộng hiện bằng cột tiền lương vì app chưa có khoản chuyển khác cộng thêm.' : ''}`;
}

/* Bảng tổng hợp (Thành Công) theo mẫu: mỗi đầu mục = phần lương của từng người ở các dòng nghiệm thu tương ứng.
   Tiền ăn ca và các khoản thu hộ của một người chia cho các đầu mục theo tỷ lệ tiền lương của người đó ở từng đầu mục, nên tổng khớp bảng lương. */
function renderTh() {
  const q = noMark(S.q), sel = jobKeys();
  const people = calc(S.f, S.m).rows.filter(r => (!S.g || r.k === S.g) && (!q || noMark(r.name + ' ' + r.mst + ' ' + r.id).includes(q)));
  $('#pl-t-title').textContent = `Bảng tổng hợp tiền lương tháng ${mLbl(S.m)}`; $('#pl-sub').innerHTML = '';
  const items = [['g', 'III', 'Lương vận chuyển'], ['r', '01', 'Lương vận chuyển vật tư / thử việc', ['vt']], ['r', '03', 'Lương vận chuyển mủ', ['lx']],
    ['g', 'IV', 'Lương công nhân trực tiếp'], ['r', '01', 'Lương chế biến mủ RSS', ['rss_dd', 'rss_gcn', 'rss_tp']], ['r', '02', 'Lương chế biến mủ SVR3L-5', ['s3_dd', 's3_tp']],
    ['r', '03', 'Lương chế biến mủ SVR10-20', ['s10_ct']], ['r', '04', 'Lương chế biến mủ SVR10-20 TM', ['s10_tm']], ['r', '05', 'Bốc xếp mủ đông tạp', ['bx']], ['r', '06', 'Bốc xếp mủ đông tạp TM', ['bx_tm']],
    ['g', 'V', 'Lương khác'], ['r', '01', 'Lương khác (nhập theo người)', ['lk']], ['r', '02', 'Lương chế độ', ['cdo']]];
  const F0 = () => ({ c: 0, v: 0, pc: 0, ac: 0, at: 0, bh: 0, truy: 0, cd: 0, thue: 0, khac: 0 });
  const rows = []; let g = null;
  items.forEach(([kind, stt, name, keys]) => { const o = Object.assign({ kind, stt, name, keys: keys ? (sel ? keys.filter(k => sel.includes(k)) : keys) : null }, F0()); if (kind === 'g') { g = o; o.kids = []; } else g.kids.push(o); rows.push(o); });
  const leaf = rows.filter(x => x.kind === 'r');
  // Lương khác, Lương chế độ: người hưởng thêm khoản này đã nộp bảo hiểm ở đầu lương chính (công nhân trực tiếp, vận chuyển…) → dòng Lương khác chỉ thu ĐPCĐ;
  // tiền ăn ca, BHXH, truy thu, thu khác, thuế TNCN của người đó chia cho các đầu lương còn lại (người chỉ có lương khác thì vẫn để ở Lương khác)
  const LK_KEYS = ['lk', 'cdo'];
  leaf.forEach((o, i) => { o.lk = (items.filter(x => x[0] === 'r')[i][3] || []).every(k => LK_KEYS.includes(k)); });
  people.forEach(p => {
    const all = Object.keys(p.ln || {}), val = k => p.ln[k].v + p.ln[k].lv, tot = sumBy(all, val); if (!tot) return;
    const totX = sumBy(all.filter(k => !LK_KEYS.includes(k)), val);
    leaf.forEach(o => { const ks = o.keys.filter(k => p.ln[k]); if (!ks.length) return;
      const c = sumBy(ks, k => p.ln[k].c + p.ln[k].lc), v = sumBy(ks, val), sh = v / tot, sx = totX > 1e-9 ? (o.lk ? 0 : v / totX) : sh;
      o.c += c; o.v += v; o.ac += p.an * sx; o.at += p.at * sx; o.cd += p.cd * sh; o.bh += p.bh * sx; o.truy += p.truy * sx; o.thue += (p.thue || 0) * sx; o.khac += p.khac * sx; });
  });
  rows.filter(x => x.kind === 'g').forEach(x => x.kids.forEach(k => Object.keys(F0()).forEach(f => { x[f] += k[f]; })));
  const tot = F0(); rows.filter(x => x.kind === 'g').forEach(x => Object.keys(F0()).forEach(f => { tot[f] += x[f]; }));
  const N = (v, f = fmt, a = '') => `<td class="n"${a}>${Math.abs(v) > 1e-9 ? f(v) : ''}</td>`;
  const left = o => { const tl = o.v + o.pc; return N(o.c, fc) + N(o.v) + `<td class="n pay">${tl ? fmt(tl) : ''}</td>`; };
  // Tiền ăn ca, tổng cộng, các khoản khấu trừ, số được nhận: theo cả hạng mục (như mẫu), các dòng chi tiết gộp một ô cùng số của hạng mục
  const right = (o, a = '') => { const tc = o.v + o.pc + o.at, thu = o.bh + o.truy + o.cd + o.thue + o.khac;
    return N(o.ac, f1, a) + N(o.at, fmt, a) + N(tc, fmt, a) + N(o.bh, fmt, a) + N(o.truy, fmt, a) + N(o.cd, fmt, a) + N(o.thue, fmt, a) + N(thu, fmt, a) + `<td class="n pay"${a}>${tc ? fmt(tc - thu) : ''}</td>`; };
  let gc = null;
  const body = rows.map(x => { const rs = x.kind === 'r' && gc && gc.kids[0] !== x ? ' rs' : '';
    let r = `<tr class="${x.kind === 'g' ? 'g' : 'p'}${rs}"><td class="s1">${x.stt}</td><td class="s2">${esc(x.name)}</td>${left(x)}`;
    if (x.kind === 'g') { gc = x; r += right(x); } else if (gc.kids[0] === x) r += right(gc, ` rowspan="${gc.kids.length}" style="vertical-align:middle"`);
    return r + '</tr>'; }).join('');
  $('#pl-t').innerHTML = `<thead><tr><th class="s1" rowspan="2">STT</th><th class="s2" rowspan="2" style="min-width:260px">Tên đơn vị</th><th colspan="2">Lương</th><th rowspan="2">Tổng tiền<br>lương</th><th colspan="2">Tiền ăn ca</th><th rowspan="2">Tổng cộng</th><th colspan="5">Các khoản khấu trừ qua lương</th><th rowspan="2">Số tiền<br>được nhận</th></tr>
<tr><th>Công</th><th>T.Tiền</th><th>Công</th><th>T.Tiền</th><th>BHXH, YT, TN</th><th>Truy thu<br>BHXH, YT, TN</th><th>ĐPCĐ</th><th>Thuế TNCN</th><th>Cộng</th></tr></thead>
<tbody>${body}<tr class="tot"><td class="s1"></td><td class="s2">TỔNG CỘNG</td>${left(tot)}${right(tot)}</tr></tbody>`;
  const ref = sel ? null : { tl: sumBy(people, x => x.TL), nhan: sumBy(people, x => x.NHAN) }, ok = !ref || (Math.abs(tot.v - ref.tl) < 1 && Math.abs(tot.v + tot.at - (tot.bh + tot.truy + tot.cd + tot.thue + tot.khac) - ref.nhan) < 1);
  $('#pl-t-info').innerHTML = sel ? '' : ok ? '<span class="okc" title="Tổng lương và số được nhận bằng bảng lương">✓ Khớp bảng lương</span>' : '<span class="bad">Lệch bảng lương</span>';
  $('#pl-note').innerHTML = `Lương = phần công, tiền của các dòng tương ứng trên Bảng nghiệm thu (gộp ngày thường và ngày lễ); vận chuyển vật tư / thử việc lấy từ phân hệ Vận chuyển vật tư. Tiền ăn ca và ĐPCĐ của mỗi người được chia cho các đầu mục theo tỷ lệ tiền lương của người đó ở từng đầu mục (ví dụ người đánh đông – cán có lương ở cả RSS và SVR3L-5), nên cột công ăn ca có số lẻ. Tiền ăn ca, tổng cộng, các khoản khấu trừ và số được nhận trình bày theo cả hạng mục. Lương khác, Lương chế độ không chia tiền ăn ca và chỉ thu ĐPCĐ: người hưởng thêm các khoản này đã nộp BHXH, YT, TN ở đầu lương chính nên tiền ăn ca, BHXH, truy thu, thuế TNCN, thu khác của họ tính hết vào các đầu lương còn lại. BHXH, YT, TN = 0 với người trong tháng không có lương hoặc trừ xong bị âm. Cột Cộng khấu trừ gồm cả thu khác nếu có.`;
}

/* Bảng hạch toán (Chư Sê, theo sheet Hạch toán ld): công, tiền từng người theo nhóm mủ; ngày thường và ngày lễ */
function renderHt() {
  const r = baseRows(S.m), hol = holOf(S.m), F = FAC[S.f];
  if (S.htp === 'l' && !hol.length) S.htp = 'n';
  const p = S.htp || 'n', isL = p === 'l';
  $('#pl-t-title').textContent = `Bảng hạch toán lương sản phẩm tháng ${mLbl(S.m)}${isL ? ' · ngày lễ' : ''}`;
  const cats = HT_CATS, val = (x, k, f) => ((x.ht[p][k] || {})[f] || 0);
  const tot = rows => { const o = {}; cats.forEach(([k]) => { o[k] = { c: sumBy(rows, x => val(x, k, 'c')), v: sumBy(rows, x => val(x, k, 'v')) }; }); o.T = { c: sumBy(cats, ([k]) => o[k].c), v: sumBy(cats, ([k]) => o[k].v) }; return o; };
  const one = x => { const o = {}; cats.forEach(([k]) => { o[k] = { c: val(x, k, 'c'), v: val(x, k, 'v') }; }); o.T = { c: sumBy(cats, ([k]) => o[k].c), v: sumBy(cats, ([k]) => o[k].v) }; return o; };
  const cells = o => cats.concat([['T']]).map(([k]) => `<td class="n${isL ? ' hol' : ''}">${o[k].c ? fc(o[k].c) : ''}</td><td class="n${k === 'T' ? ' pay' : ''}${isL ? ' hol' : ''}">${o[k].v ? fmt(o[k].v) : ''}</td>`).join('');
  // Chư Sê: cán ủ thuộc Tổ Chế biến — người tổ khác có công cán ủ thì phần cán ủ tách thành một dòng ở Tổ Chế biến (chỉ bảng này; lọc công việc thì giữ nguyên)
  const hasCu = x => S.f === 'chuse' && x.k !== 'CB' && !x._job && x.htCu && ['n', 'l'].some(q => Object.keys(x.htCu[q]).length);
  const minus = (a, b) => { const o = {}; ['n', 'l'].forEach(q => { o[q] = {}; for (const k in a[q]) { const s = b[q][k] || { c: 0, v: 0 }; const c = a[q][k].c - s.c, v = a[q][k].v - s.v; if (Math.abs(v) >= 0.5 || Math.abs(c) >= 1e-6) o[q][k] = { c, v }; } }); return o; };
  const moved = r.filter(hasCu).map(x => Object.assign({}, x, { ht: x.htCu, _cu: true })), vr = r.map(x => (hasCu(x) ? Object.assign({}, x, { ht: minus(x.ht, x.htCu) }) : x));
  let body = '', stt = 0; ORDER = [];
  F.groups.forEach((g, gi) => {
    const rr = vr.filter(x => x.k === g.k).concat(g.k === 'CB' ? moved : []); if (!rr.length) return;
    const open = !S.col.has(g.k);
    body += `<tr class="g"><td class="s1">${ROMAN[gi]}</td><td class="s2" data-g="${g.k}" tabindex="0" aria-expanded="${open}"><span class="tg">${open ? '−' : '+'}</span>${esc(g.name)} <span class="muted" style="font-weight:400">(${rr.length})</span></td>${cells(tot(rr))}</tr>`;
    rr.forEach(x => { stt++; if (!ORDER.includes(x.id)) ORDER.push(x.id); if (open) body += `<tr class="p"><td class="s1">${stt}</td><td class="s2"><a class="nm" data-id="${x.id}" tabindex="0">${esc(x.name)}</a>${x._cu ? ` <span class="muted small">cán ủ · ${esc(gName(S.f, x.k))}</span>` : x.nhom ? ` <span class="muted small">${x.nhom}</span>` : ''}</td>${cells(one(x))}</tr>`; });
  });
  const T = tot(vr.concat(moved)), pay = sumBy(r, x => (isL ? x.le + (x.lkl || 0) : x.sp + (x.lk || 0))), diff = T.T.v - pay;
  $('#pl-t').innerHTML = r.length ? `<thead>
<tr><th class="s1" rowspan="2">STT</th><th class="s2" rowspan="2">Họ và tên</th>${cats.map(([, l]) => `<th colspan="2"${isL ? ' class="hh"' : ''}>${esc(l)}</th>`).join('')}<th colspan="2">Tổng cộng</th></tr>
<tr>${cats.concat([['T']]).map(() => '<th>Công</th><th>Tiền</th>').join('')}</tr></thead><tbody>${body}<tr class="tot"><td class="s1"></td><td class="s2">TỔNG CỘNG</td>${cells(T)}</tr></tbody>`
    : '<tbody><tr><td class="empty">Không có người nào khớp bộ lọc.</td></tr></tbody>';
  $('#pl-sub').innerHTML = hol.length ? `<span class="pl-seg2"><button data-htp="n" aria-pressed="${!isL}">Ngày thường</button><button data-htp="l" aria-pressed="${isL}">Ngày lễ</button></span>` : '';
  $('#pl-t-info').innerHTML = Math.abs(diff) < 1 ? '<span class="okc" title="Tổng hạch toán bằng cột lương của bảng lương">✓ Khớp bảng lương</span>' : `<span class="bad">Lệch bảng lương ${fmt(diff)} đ</span>`;
  $('#pl-note').innerHTML = `Mỗi ô = phần công, tiền của người đó trong từng nhóm mủ, cộng từ các phân hệ người đó làm (chế biến, cán ủ, đánh đông, CKCĐ + NT, chà thùng, xe nâng, lái xe). Cột SVR10 Công ty gồm cả Ia Lâu, ngoại lệ, cán ủ. Cán ủ tính vào Tổ Chế biến: người tổ khác có công cán ủ thì phần cán ủ hiện thành một dòng riêng ở Tổ Chế biến. Cột công là công quy đổi = tấn × định mức; tiền = công × đơn giá phân hệ${isL ? ' × hệ số lễ' : ''}. Tổng cộng của từng người bằng cột ${isL ? '"Lương làm ngày lễ" + "Lương khác ngày lễ"' : '"Lương sản phẩm" + "Lương khác"'} trên bảng lương; lương khác nằm ở cột "Lương khác"${isL ? ' (ngày lễ: "Lương khác ngày lễ")' : ''} (công = tiền nhập trên form ÷ đơn giá của tháng trong Danh mục).`;
}
/* Lương bình quân (Thành Công): Quỹ lương = tổng tiền lương của bộ phận; Lao động bình quân = tổng số công chấm ÷ ngày công chuẩn (Danh mục, như "Lao động bình quân tháng" trên bảng chấm công Excel); Tiền lương bình quân = Quỹ ÷ Lao động bình quân */
/* Bảng lương chuyển (Chư Sê): lương tính từ sản lượng tháng trước chuyển sang — chỉ đánh đông, lái xe, cán ủ, xe xúc lật cán ủ: tháng đầu theo bảng sản lượng, từ tháng sau theo phần chưa tính lương của từng người; không có ăn ca, khấu trừ, thu hộ */
function renderChuyen() {
  const ch = calc(S.f, S.m).chuyen || { src: [], warn: [], rows: [], heads: {} }, q = noMark(S.q), F = FAC[S.f];
  const rr = ch.rows.filter(r => (!S.g || r.k === S.g) && (!q || noMark(r.name + ' ' + r.mst + ' ' + r.id).includes(q)));
  const hk = Object.keys(ch.heads).filter(k => ch.rows.some(r => r[k] && r[k].v));
  $('#pl-t-title').textContent = `Bảng lương chuyển tháng ${mLbl(S.m)} (sản lượng tháng ${ch.pm ? mLbl(ch.pm) : ''} chuyển sang)`;
  $('#pl-sub').innerHTML = ''; $('#pl-t-info').innerHTML = '';
  const cells = o => hk.map(k => `<td class="n">${o[k].c ? fc(o[k].c) : ''}</td><td class="n">${o[k].v ? fmt(o[k].v) : ''}</td>`).join('') + `<td class="n">${o.c ? fc(o.c) : ''}</td><td class="n pay">${o.v ? fmt(o.v) : ''}</td>`;
  const sum = list => { const o = { c: sumBy(list, r => r.c), v: sumBy(list, r => r.v) }; hk.forEach(k => { o[k] = { c: sumBy(list, r => r[k].c), v: sumBy(list, r => r[k].v) }; }); return o; };
  let body = '', stt = 0; ORDER = [];
  F.groups.forEach((g, gi) => { const gr = rr.filter(x => x.k === g.k).sort((a, b) => a.id.localeCompare(b.id)); if (!gr.length) return;
    const open = !S.col.has(g.k);
    body += `<tr class="g"><td class="s1">${ROMAN[gi]}</td><td class="s2" data-g="${g.k}" tabindex="0" aria-expanded="${open}"><span class="tg">${open ? '−' : '+'}</span>${esc(g.name)} <span class="muted" style="font-weight:400">(${gr.length})</span></td><td></td>${cells(sum(gr))}</tr>`;
    gr.forEach(x => { stt++; if (open) body += `<tr class="p"><td class="s1">${stt}</td><td class="s2">${esc(x.name)}</td><td class="mono small">${esc(x.mst)}</td>${cells(x)}</tr>`; }); });
  body += `<tr class="tot"><td class="s1"></td><td class="s2">TỔNG CỘNG</td><td></td>${cells(sum(rr))}</tr>`;
  $('#pl-t').innerHTML = rr.length ? `<thead><tr><th class="s1" rowspan="2">STT</th><th class="s2" rowspan="2" style="min-width:220px">Họ và tên</th><th rowspan="2">${esc(MST_L(S.f))}</th>${hk.map(k => `<th colspan="2">${esc(ch.heads[k])}</th>`).join('')}<th rowspan="2">Tổng công</th><th rowspan="2">Tổng tiền lương</th></tr>
<tr>${hk.map(() => '<th>Công</th><th>Tiền</th>').join('')}</tr></thead><tbody>${body}</tbody>`
    : `<tbody><tr><td class="empty">${ch.src.length ? 'Không có người nào khớp bộ lọc.' : `Tháng ${mLbl(S.m)} không có sản lượng tháng trước chuyển sang (Sản lượng khai thác &amp; chế biến).`}</td></tr></tbody>`;
  const srcTxt = ch.src.map(x => `${esc(x.label)}: ${f3(x.t)} t × ${fdm(x.dm)} = ${fmt(x.v)} đ (${x.n || 0} người)`).join('; ');
  const pc = x => f1(x * 100) + '%', rt = ch.rate, nx = (ch.next || []).filter(x => x.t > 1e-9);
  $('#pl-note').innerHTML = `Lương tính từ sản lượng tháng ${mLbl(ch.pm)} chuyển sang tháng ${mLbl(S.m)}; định mức, đơn giá tháng ${mLbl(S.m)}. `
    + (S.m > L2_FROM ? `Lái xe, đánh đông, cán ủ, xe xúc lật cán ủ: phần sản lượng tháng ${mLbl(ch.pm)} của chính từng người chưa tính lương (ngoài tỷ lệ tính lương tháng ${mLbl(ch.pm)}). `
      : `Đánh đông, cán ủ, xe xúc lật cán ủ: "Sản lượng tháng trước chuyển sang" / "Cán ủ tháng trước chuyển sang" ở Sản lượng khai thác &amp; chế biến, chia cho người chấm cột tương ứng tháng ${mLbl(ch.pm)} theo công; lái xe: "Sản lượng tháng trước chuyển sang", chia cho lái xe tháng ${mLbl(ch.pm)} theo quy khô phiếu đội của loại mủ. `)
    + `Chỉ đánh đông, lái xe, cán ủ, xe xúc lật cán ủ có phần này. Phần này đã cộng trong Bảng lương, Bảng phân toán (dòng · … tháng trước chuyển sang), Bảng hạch toán; bảng này tách riêng để xem. `
    + (srcTxt ? srcTxt + '. ' : '')
    + (rt ? `Tỷ lệ tính lương tháng ${mLbl(S.m)} (SL quy khô tính lương ÷ SL khai thác quy khô theo KCS): mủ nước ${pc(rt.N)}, đông tạp Chư Sê ${pc(rt.T)}, Ia Lâu ${pc(rt.I)}, dây ${pc(rt.Y)}; cán ủ Chư Sê ${pc(rt.CS)}, Ia Lâu ${pc(rt.IAL)}, Thu mua ${pc(rt.TM)}. `
      + (nx.length ? `Chuyển sang tháng sau (cộng vào lương tháng sau của từng người): ${nx.map(x => `${esc(x.label)} ${f3(x.t)} t`).join('; ')}. ` : '') : '')
    + (ch.warn.length ? ` <span class="warnc">${esc(ch.warn.join('; '))}</span>` : '');
}
function renderBq() {
  // Thành Công: lao động bình quân = tổng công ÷ số ngày dương lịch của tháng, làm tròn số nguyên; Chư Sê: tổng công ÷ ngày công chuẩn (chưa có trong Danh mục: 26)
  const r = baseRows(S.m), F = RT(S.f, S.m), tc = S.f === 'thanhcong', NC = tc ? daysIn(S.m) : (F.NC || 26);
  $('#pl-t-title').textContent = `Bảng tiền lương bình quân tháng ${mLbl(S.m)}`; $('#pl-sub').innerHTML = '';
  const one = ks => { const rr = r.filter(x => ks.includes(x.k)); const q = sumBy(rr, x => x.TL), cc = sumBy(rr, x => x.cc || 0), ld = tc ? Math.round(cc / NC) : cc / NC; return { q, cc, ld, n: rr.length, bq: ld ? q / ld : 0 }; };
  const def = S.f === 'chuse'
    ? FAC.chuse.groups.map((g, i) => ['g', String(i + 1), g.name, [g.k]])
    : [['g', '1', 'PX RSS + SVR3L-5', ['DD', 'GCN', 'TP']], ['s', '-', 'Đánh đông + cán', ['DD']], ['s', '-', 'Gia công nhiệt', ['GCN']], ['s', '-', 'Thành phẩm', ['TP']], ['g', '2', 'PX SVR 10-20', ['S10']], ['g', '3', 'Lái xe', ['LX']]];
  const rows = def.map(([kind, stt, name, ks]) => Object.assign({ kind, stt, name }, one(ks)));
  const tot = one(FAC[S.f].groups.map(g => g.k));
  const cells = o => `<td class="n">${o.q ? fmt(o.q) : ''}</td><td class="n" title="${fc(o.cc)} công ÷ ${NC}${tc ? ` = ${f1(o.cc / NC)}, làm tròn ${o.ld}` : ''}">${o.ld ? (tc ? o.ld : f1(o.ld)) : ''}</td><td class="n pay">${o.bq ? fmt(o.bq) : ''}</td>`;
  $('#pl-t').innerHTML = `<thead><tr><th class="s1">Stt</th><th class="s2" style="min-width:240px">Bộ phận</th><th>Quỹ lương</th><th>Lao động<br>bình quân</th><th>Tiền lương<br>bình quân</th></tr></thead>
<tbody>${rows.map(o => `<tr class="${o.kind === 'g' ? 'g' : 'p'}"><td class="s1">${o.stt}</td><td class="s2${o.kind === 's' ? ' sub' : ''}">${esc(o.name)}</td>${cells(o)}</tr>`).join('')}<tr class="tot"><td class="s1"></td><td class="s2">Tổng cộng</td>${cells(tot)}</tr></tbody>`;
  $('#pl-t-info').innerHTML = tc ? `Số ngày trong tháng ${NC}` : `Ngày công chuẩn ${NC}`;
  $('#pl-note').innerHTML = tc ? `Quỹ lương = tổng tiền lương tháng của bộ phận (như cột Tổng tiền lương trên bảng lương). Lao động bình quân = tổng số công của bộ phận (công ngày thường, ngày lễ chưa nhân hệ số, ngày chế độ CĐ; lái xe: số ngày có phiếu giao nhận và công chạy vật tư) ÷ ${NC} ngày trong tháng, làm tròn số nguyên (từ 0,5 làm tròn lên); dòng nhóm, dòng tổng cộng chia tổng công của cả nhóm rồi mới làm tròn. Tiền lương bình quân = Quỹ lương ÷ Lao động bình quân đã làm tròn.`
    : `Quỹ lương = tổng tiền lương tháng của bộ phận (như cột Tổng tiền lương trên bảng lương). Lao động bình quân = tổng số công chấm của bộ phận ÷ ${NC} ngày công chuẩn (Danh mục), theo cách tính "Lao động bình quân tháng" trên bảng chấm công Excel; lái xe tính số ngày có phiếu giao nhận và ngày chạy vật tư. Tiền lương bình quân = Quỹ lương ÷ Lao động bình quân.`;
}

/* Khung in theo mẫu Excel của từng nhà máy: tiêu đề, thành phần, chữ ký */
function printFrame() {
  const h = $('#pl-phead'), f = $('#pl-pfoot'); if (!h) return;
  const F = FAC[S.f], mm = S.m.slice(5), yy = S.m.slice(0, 4), last = daysIn(S.m);
  const two = (l, r) => `<div class="pf-top"><div class="pf-l">${l}</div><div class="pf-r">${r}</div></div>`;
  const qh = '<b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br><u>Độc lập - Tự do - Hạnh phúc</u>';
  const cty = '<b>CÔNG TY TNHH MTV CAO SU CHƯ SÊ</b><br><b>NMCB CAO SU THÀNH CÔNG</b>';
  const pdate = (place = 'Gia Lai') => `<div class="pf-date">${place}, ngày ...... tháng ...... năm ${yy}</div>`;
  const sig = (list, date, place) => `${date ? pdate(place) : ''}<div class="pf-sig" style="grid-template-columns:repeat(${list.length},1fr)">${list.map(x => `<div><b>${esc(x[0])}</b>${x[1] ? `<span class="pf-name">${esc(x[1])}</span>` : ''}</div>`).join('')}</div>`;
  const SIG7 = [['NHÂN VIÊN NM'], ['QUẢN ĐỐC NHÀ MÁY'], ['LĐTL'], ['PHÒNG TC - LĐ - TL'], ['KẾ TOÁN LƯƠNG'], ['KẾ TOÁN TRƯỞNG'], ['TỔNG GIÁM ĐỐC']];
  let head = '', foot = '';
  if (S.f === 'chuse') {
    // Theo file "LƯƠNG THÁNG … NMCBCS.xlsx": sheet Lương (mẫu 01-LĐTL), PT lương, Hạch toán ld, Lương ck
    const C = F.ky || {}, csCty = '<b>CÔNG TY TNHH MTV CAO SU CHƯ SÊ</b><br><b>NHÀ MÁY CHẾ BIẾN CAO SU</b>';
    const mau01 = 'Mẫu số: 01 - LĐTL<br><i>(Kèm theo Thông tư số 99/2025/TT-BTC<br>ngày 27/10/2025 của Bộ trưởng Bộ Tài chính)</i>';
    const LB = ['LẬP BIỂU', C.lapBieu], QD = ['QUẢN ĐỐC NHÀ MÁY', C.quanDoc];
    const SIGCS = [LB, QD, ['LAO ĐỘNG TL', C.ldtl], ['PHÒNG TC - LĐTL'], ['KẾ TOÁN LƯƠNG', C.ktLuong], ['KẾ TOÁN TRƯỞNG'], ['TỔNG GIÁM ĐỐC']];
    const title = (t, sub) => `<h2 class="pf-title">${t}</h2>${sub ? `<div class="pf-sub">${sub}</div>` : ''}`;
    if (S.view === 'luong') { head = two(csCty, mau01) + title('BẢNG THANH TOÁN TIỀN LƯƠNG', `THÁNG ${mm} NĂM ${yy}`); foot = sig(SIGCS, true, 'Chư Sê'); }
    else if (S.view === 'chuyen') { const pm = AE.prevPeriod(S.m); head = two(csCty, mau01) + title('BẢNG THANH TOÁN TIỀN LƯƠNG CHUYỂN', `THÁNG ${mm} NĂM ${yy}<br>(Sản lượng tháng ${mLbl(pm)} chuyển sang)`); foot = sig(SIGCS, true, 'Chư Sê'); }
    else if (S.view === 'pt') { head = two(csCty, qh) + pdate('Chư Sê') + title(`BẢNG PHÂN TOÁN TIỀN LƯƠNG SẢN PHẨM THÁNG ${mm}/${yy}`); foot = sig([LB, ['QUẢN ĐỐC NM', C.quanDoc], ['PHÒNG TC - LĐTL'], ['PHÒNG TCKT'], ['TỔNG GIÁM ĐỐC']], false); }
    else if (S.view === 'ht') { head = two(csCty, '') + title('HẠCH TOÁN LAO ĐỘNG' + (/ngày lễ/.test($('#pl-t-title').textContent) ? ' · NGÀY LỄ' : ''), `THÁNG ${mm} NĂM ${yy}`); foot = sig([QD, LB], true); }
    else if (S.view === 'bq') { head = two(csCty, qh) + title(`BẢNG TIỀN LƯƠNG BÌNH QUÂN THÁNG ${mm} NĂM ${yy}`); foot = sig(SIGCS, true, 'Chư Sê'); }
    else if (S.view === 'lk') { head = two(csCty, qh) + title(`BẢNG LŨY KẾ TIỀN LƯƠNG NĂM ${yy}`); foot = sig(SIGCS, true, 'Chư Sê'); }
    else if (S.view === 'ck') { head = two(csCty, qh) + title(`BẢNG THANH TOÁN TIỀN LƯƠNG + ĂN CA THÁNG ${mm}/${yy}`, `Đơn vị: NHÀ MÁY CBCS (Kèm theo ủy nhiệm chi ngày ...... tháng ...... năm ${yy})`); foot = sig([LB, QD, ['KẾ TOÁN TRƯỞNG'], ['CHỦ TÀI KHOẢN']], true); }
  } else if (S.view === 'luong') {
    head = two('<b>NMCB CAO SU THÀNH CÔNG</b><br>BỘ PHẬN: PHÂN XƯỞNG RSS, SVR3L-5, SVR10-20 VÀ LÁI XE', qh) + `<h2 class="pf-title">BẢNG TÍNH LƯƠNG CÔNG NHÂN TRỰC TIẾP VÀ LÁI XE</h2><div class="pf-sub">THÁNG ${mm} NĂM ${yy}</div>`;
    foot = sig(SIG7, true);
  } else if (S.view === 'pt') {
    head = two(cty, 'Mẫu số: 05-LĐTL<br><i>(Ban hành theo thông tư số: 200/2014/TT-BTC<br>Ngày 22/12/2014 của BTC)</i>') +
      `<h2 class="pf-title">PHIẾU NGHIỆM THU SẢN PHẨM HOẶC CÔNG VIỆC HOÀN THÀNH</h2><div class="pf-sub">BỘ PHẬN: 03 PHÂN XƯỞNG SẢN XUẤT<br>Tháng ${mm} năm ${yy}</div>
      <div class="pf-intro">Căn cứ kế hoạch, văn bản chủ trương đã được Tổng giám đốc phê duyệt<br>Hôm nay, ngày ${last} tháng ${mm} năm ${yy} tại Nhà máy chế biến cao su Thành Công:
      <table class="pf-mem">${F.nt.map(([n, cv]) => `<tr><td>- Ông: ${esc(n)}</td><td>Chức vụ: ${esc(cv)}</td></tr>`).join('')}</table>Tiến hành nghiệm thu sản phẩm hoặc công việc hoàn thành</div>`;
    foot = `<div class="pf-sub" style="margin-top:14px"><b>TỔ NGHIỆM THU NHÀ MÁY CHẾ BIẾN CAO SU THÀNH CÔNG</b></div>` + sig([['ĐẠI DIỆN CÔNG NHÂN'], ['PHÓ QUẢN ĐỐC', F.nt[1][0]], ['QUẢN ĐỐC', F.nt[0][0]]], false);
  } else if (S.view === 'th') {
    head = two(cty, qh) + `<h2 class="pf-title">BẢNG TỔNG HỢP LƯƠNG THÁNG ${mm} NĂM ${yy}</h2>`;
    foot = sig(SIG7, true);
  } else if (S.view === 'lk') {
    head = two(cty, qh) + `<h2 class="pf-title">BẢNG LŨY KẾ TIỀN LƯƠNG NĂM ${yy}</h2>`;
    foot = sig(SIG7, true);
  } else if (S.view === 'bq') {
    head = two(cty, qh) + `<h2 class="pf-title">BẢNG TIỀN LƯƠNG BÌNH QUÂN THÁNG ${mm} NĂM ${yy}</h2>`;
    foot = sig(SIG7, true);
  } else if (S.view === 'ck') {
    head = two('<b>CÔNG TY TNHH MTV CAO SU CHƯ SÊ</b><br><b>NHÀ MÁY CHẾ BIẾN CAO SU THÀNH CÔNG</b>', qh) + `<h2 class="pf-title">BẢNG THANH TOÁN TIỀN LƯƠNG VÀ ĂN GIỮA CA THÁNG ${+mm}/${yy}</h2><div class="pf-sub">Đơn vị: NMCB Cao Su Thành Công</div>`;
    foot = sig([['LẬP BIỂU'], ['QUẢN ĐỐC NMCB'], ['KẾ TOÁN TRƯỞNG'], ['CHỦ TÀI KHOẢN']], true);
  }
  h.innerHTML = head; f.innerHTML = foot; document.body.classList.toggle('pl-has-frame', !!head);
}

/* Bảng lũy kế: dòng = đầu mục (Chư Sê theo Bảng phân toán, Thành Công theo Bảng tổng hợp), cột = Tháng 1 … Tháng 12 của năm, cuối là Tổng cộng.
   Ô = tổng tiền lương của đầu mục trong tháng (ngày thường + ngày lễ). Tháng có trên app lấy số app, tháng cũ lấy dữ liệu đã đẩy lên. */
const TC_LK_KEYS = { 'III.01': ['vt'], 'III.03': ['lx'], 'IV.01': ['rss_dd', 'rss_gcn', 'rss_tp'], 'IV.02': ['s3_dd', 's3_tp'], 'IV.03': ['s10_ct'], 'IV.04': ['s10_tm'], 'IV.05': ['bx'], 'IV.06': ['bx_tm'], 'V.01': ['lk'], 'V.02': ['cdo'] };
function monthLines(f, m) {
  const out = {};
  if (hasApp(m)) {
    const c = calc(f, m);
    if (f === 'chuse') { let g = ''; c.pt.forEach(o => { if (o.kind === 'g') g = o.stt; else if (o.kind === 'r') out[g + '.' + o.stt] = o.tt + o.tl; }); out.B = c.ptAn || 0; }
    else Object.entries(TC_LK_KEYS).forEach(([code, ks]) => { out[code] = sumBy(c.rows, r => sumBy(ks, k => (r.ln && r.ln[k] ? r.ln[k].v + r.ln[k].lv : 0))); });
    return { src: 'app', v: out };
  }
  const o = oldGet(f, m); if (!o) return { src: 'none', v: out };
  Object.entries(o.rows).forEach(([code, v]) => { out[code] = code === 'B' || f === 'thanhcong' ? (+v.v || 0) : oldTotal(f, v); }); // Thành Công: chỉ lấy lương, không gồm tiền ăn ca
  return { src: 'old', v: out };
}
function renderLk() {
  const cs = S.f === 'chuse', yy = S.m.slice(0, 4), months = Array.from({ length: 12 }, (_, i) => `${yy}-${String(i + 1).padStart(2, '0')}`);
  $('#pl-t-title').textContent = `Bảng lũy kế tiền lương năm ${yy}`; $('#pl-sub').innerHTML = '';
  const data = months.map(m => (ALL_MONTHS.includes(m) ? monthLines(S.f, m) : { src: 'na', v: {} }));
  const rows = oldRows(S.f).filter(o => !(o.k === 'g' && o.code === 'A'));
  const sumRow = codes => data.map(d => sumBy(codes, k => d.v[k] || 0));
  const kids = {}; let g = null; rows.forEach(o => { if (o.k === 'g') { g = o.code; kids[g] = []; } else if (o.k === 'r' && g) kids[g].push(o.code); });
  const leaf = rows.filter(o => o.k !== 'g').map(o => o.code);
  const cell = (v, d) => `<td class="n">${d.src === 'na' || d.src === 'none' ? '' : v ? fmt(v) : ''}</td>`;
  const line = (cls, stt, name, vals) => `<tr class="${cls}"><td class="s1">${stt}</td><td class="s2">${esc(name)}</td>${vals.map((v, i) => cell(v, data[i])).join('')}<td class="n pay">${fmt(sumBy(vals, x => x))}</td></tr>`;
  const body = rows.map(o => o.k === 'g' ? line('g', o.code, o.name, sumRow(kids[o.code] || [])) : line('p', o.k === 'b' ? 'B' : o.code.split('.')[1], o.name, sumRow([o.code]))).join('');
  const head = `<thead><tr><th class="s1">STT</th><th class="s2" style="min-width:260px">Nội dung</th>${months.map((m, i) => `<th style="min-width:92px"${data[i].src === 'old' ? ' title="Dữ liệu cũ đã đẩy lên"' : data[i].src === 'none' ? ' title="Chưa có số"' : ''}>Tháng ${i + 1}${data[i].src === 'old' ? '<br><span style="font-weight:400;font-size:10.5px">(dữ liệu cũ)</span>' : ''}</th>`).join('')}<th>Tổng cộng</th></tr></thead>`;
  $('#pl-t').innerHTML = head + `<tbody>${body}<tr class="tot"><td class="s1"></td><td class="s2">TỔNG CỘNG</td>${sumRow(leaf).map((v, i) => cell(v, data[i])).join('')}<td class="n">${fmt(sumBy(sumRow(leaf), x => x))}</td></tr></tbody>`;
  const miss = data.filter((d, i) => d.src === 'none').length;
  $('#pl-t-info').innerHTML = miss ? `<span class="warnc">${miss} tháng chưa có số</span> · <button class="lnk" data-tab="cu">Đẩy dữ liệu cũ</button>` : '';
  $('#pl-note').innerHTML = (cs ? 'Dòng theo Bảng phân toán; mỗi ô là tổng tiền lương (ngày thường + ngày lễ) của dòng đó trong tháng, dòng B là tiền ăn ca. ' : 'Dòng theo Bảng tổng hợp; mỗi ô là tổng tiền lương (ngày thường + ngày lễ) của đầu mục trong tháng. ')
    + 'Tháng có trên app lấy số app; tháng 01–09/2026 chưa có trên app lấy dữ liệu cũ đã đẩy lên ở tab Dữ liệu lương các tháng trước (tiêu đề cột ghi "dữ liệu cũ"); ô trống là tháng chưa có số. Bảng lũy kế không chịu ảnh hưởng của bộ lọc Bộ phận / Công việc.';
}

function renderTable() {
  $('#pl-toggle').hidden = S.view === 'ck' || S.view === 'th' || S.view === 'bq' || S.view === 'lk';
  ({ luong: renderLuong, chuyen: renderChuyen, pt: renderPt, ht: renderHt, ck: renderCk, th: renderTh, bq: renderBq, lk: renderLk })[S.view]();
  printFrame();
  const t = $('#pl-t'), tr = t.querySelectorAll('thead tr');
  let h = 0; ['--h1', '--h2', '--h3'].forEach((v, i) => { if (tr[i]) h += tr[i].getBoundingClientRect().height; t.style.setProperty(v, h + 'px'); });
  if (S.view === 'pt') { const A = S.ptAll || { groups: [], prods: [] }; $('#pl-toggle').textContent = A.groups.every(g => !S.ptCol.has(g)) && A.prods.every(k => S.ptOpen.has(k)) ? 'Thu gọn tất cả' : 'Mở rộng tất cả'; }
  else $('#pl-toggle').textContent = S.col.size >= groupsShown().length ? 'Mở rộng tất cả' : 'Thu gọn tất cả';
  const sc = document.querySelector('.pl-scroll'), more = sc.scrollWidth > sc.clientWidth + 2;
  sc.parentNode.classList.toggle('more', more && sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 2);
}

/* Xuất Excel bảng đang xem (Bảng lương / Bảng phân toán / Bảng hạch toán): đủ mọi tổ, đúng bộ lọc, số giữ dạng số */
function exportTable() {
  const X = (window.XLSX_STYLE || window.XLSX); if (!X) { toast('Không tải được thư viện Excel', 'bad'); return; }
  const keep = new Set(S.col); S.col.clear(); renderTable();
  const t = $('#pl-t').cloneNode(true), title = $('#pl-t-title').textContent;
  S.col = keep; renderTable();
  t.querySelectorAll('br').forEach(x => x.replaceWith(' '));
  t.querySelectorAll('.tg, .pl-wt, .tabs, button').forEach(x => x.remove());
  if (S.view === 'ck') t.querySelectorAll('tr.wn, tr.miss').forEach(x => x.remove()); // file chuyển khoản chỉ gồm người có tài khoản
  t.querySelectorAll('a').forEach(a => a.replaceWith(document.createTextNode(a.textContent)));
  t.querySelectorAll('td, th').forEach(c => {
    const s = c.textContent.replace(/\s+/g, ' ').trim(); c.textContent = s;
    if (c.tagName === 'TD' && !c.classList.contains('txt') && /^−?-?[\d.]+(,\d+)?$/.test(s) && !(/^0\d/.test(s))) {
      const neg = /^[−-]/.test(s), dec = (s.split(',')[1] || '').length, v = +s.replace(/^[−-]/, '').replace(/\./g, '').replace(',', '.');
      if (!isNaN(v)) { c.setAttribute('data-t', 'n'); c.setAttribute('data-v', String(neg ? -v : v)); c.setAttribute('data-z', dec ? '#,##0.' + '0'.repeat(dec) : '#,##0'); }
    } else { c.setAttribute('data-t', 's'); }
  });
  const F = FAC[S.f], head = [['CÔNG TY TNHH MTV CAO SU CHƯ SÊ'], [F.full.toLocaleUpperCase('vi-VN')], [title.toLocaleUpperCase('vi-VN')], []];
  // bảng HTML → ô Excel (giữ ô gộp rowspan/colspan, số là số)
  const ws = X.utils.aoa_to_sheet(head), merges = [], busy = {}; let maxC = 0;
  [...t.querySelectorAll('tr')].forEach((tr, ri) => {
    const r = 4 + ri; let c = 0;
    [...tr.children].forEach(td => {
      while (busy[r + ',' + c]) c++;
      const rs = +td.getAttribute('rowspan') || 1, cs = +td.getAttribute('colspan') || 1, num = td.getAttribute('data-t') === 'n';
      const cell = num ? { t: 'n', v: +td.getAttribute('data-v'), z: td.getAttribute('data-z') } : { t: 's', v: td.textContent };
      ws[X.utils.encode_cell({ r, c })] = cell;
      for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) busy[(r + i) + ',' + (c + j)] = 1;
      if (rs > 1 || cs > 1) merges.push({ s: { r, c }, e: { r: r + rs - 1, c: c + cs - 1 } });
      c += cs; maxC = Math.max(maxC, c);
    });
  });
  ws['!merges'] = merges; ws['!ref'] = X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 3 + t.querySelectorAll('tr').length, c: maxC - 1 } });
  const rg = X.utils.decode_range(ws['!ref']), nh = t.querySelectorAll('thead tr').length, rows = [...t.querySelectorAll('tr')];
  const bd = { style: 'thin', color: { rgb: '7F7F7F' } }, B = { top: bd, bottom: bd, left: bd, right: bd }, font = o => ({ name: 'Times New Roman', sz: 11, ...o });
  for (let r = 4; r <= rg.e.r; r++) {
    const tr = rows[r - 4], isH = r - 4 < nh, cls = tr ? tr.className : '';
    for (let c = 0; c <= rg.e.c; c++) {
      const ref = X.utils.encode_cell({ r, c }); const cell = ws[ref] || (ws[ref] = { t: 's', v: '' });
      cell.s = { border: B, font: font({ bold: isH || /\b(g|g2|tot)\b/.test(cls) }), alignment: isH ? { horizontal: 'center', vertical: 'center', wrapText: true } : { vertical: 'center' } };
      if (isH) cell.s.fill = { fgColor: { rgb: 'E2EFDA' } }; else if (/\btot\b/.test(cls)) cell.s.fill = { fgColor: { rgb: 'D5E8DE' } }; else if (/\bg\b/.test(cls)) cell.s.fill = { fgColor: { rgb: 'EEF5F1' } };
      if (cell.z) cell.s.numFmt = cell.z;
    }
  }
  [0, 1].forEach(r => { const c = ws[X.utils.encode_cell({ r, c: 0 })]; if (c) c.s = { font: font({ bold: true }) }; });
  const tc = ws.A3; if (tc) tc.s = { font: font({ bold: true, sz: 14 }) };
  ws['!rows'] = []; for (let i = 0; i < nh; i++) ws['!rows'][4 + i] = { hpt: 30 };
  ws['!cols'] = Array.from({ length: rg.e.c + 1 }, (_, i) => ({ wch: i === 0 ? 6 : i === 1 ? 28 : 13 }));
  const wb = X.utils.book_new(), kind = { luong: 'bang-luong', pt: 'bang-phan-toan', ht: 'bang-hach-toan' + (S.htp === 'l' ? '-ngay-le' : ''), ck: 'bang-chuyen-khoan', th: 'bang-tong-hop', bq: 'luong-binh-quan', lk: 'bang-luy-ke' }[S.view].replace('bang-phan-toan', S.f === 'chuse' ? 'bang-phan-toan' : 'bang-nghiem-thu');
  X.utils.book_append_sheet(wb, ws, kind.slice(0, 31));
  const name = `${kind}-${S.f === 'chuse' ? 'chu-se' : 'thanh-cong'}-${S.m.slice(5)}-${S.m.slice(0, 4)}.xlsx`;
  X.writeFile(wb, name); toast('Đã xuất ' + name);
}

/* Phiếu lương từng người + tài khoản nhận tiền */
function openSlip(id) {
  const rows = calc(S.f, S.m).rows, x = rows.find(r => r.id === id); if (!x) { closeSlip(); return; }
  S.slip = id; const F = RT(S.f, S.m), e = x.e, cs = S.f === 'chuse';
  const peers = rows.filter(r => r.k === x.k), gavg = sumBy(peers, r => r.TL) / peers.length;
  const rank = peers.slice().sort((a, b) => b.TL - a.TL).findIndex(r => r.id === id) + 1;
  const hist = MONTHS.map(m => ({ m, r: calc(S.f, m).rows.find(r => r.id === id) })), pv = hist[MONTHS.indexOf(S.m) - 1];
  const pmax = Math.max(...x.parts.map(p => p.v), 1);
  const W = 500, H = 120, bw = W / hist.length, hm = Math.max(...hist.map(q => (q.r ? q.r.NHAN : 0)), 1);
  let spark = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Số tiền được nhận 6 tháng">`;
  hist.forEach((q, i) => { const v = q.r ? q.r.NHAN : 0, bh = (H - 34) * v / hm, cx = bw * i + bw / 2, sel = q.m === S.m;
    spark += `<rect x="${cx - 16}" y="${H - 20 - bh}" width="32" height="${bh}" rx="2" fill="${sel ? 'var(--accent)' : 'var(--c4)'}"/><text x="${cx}" y="${H - 24 - bh}" text-anchor="middle" font-size="11" fill="var(--fg)">${fM(v)}</text><text x="${cx}" y="${H - 5}" text-anchor="middle" font-size="11" fill="${sel ? 'var(--fg)' : 'var(--muted)'}" font-weight="${sel ? 700 : 400}">${q.m.slice(5)}/${q.m.slice(2, 4)}</text>`; });
  spark += '</svg>';
  const t = x.th || {};
  const bank = e.bankAcc
    ? `<div class="pl-bank"><span class="k">Số tài khoản</span><span class="acc" id="pl-acc">${esc(e.bankAcc.replace(/(\d{4})(?=\d)/g, '$1 '))}</span><button class="btn sm" type="button" id="pl-copy" data-acc="${esc(e.bankAcc)}">Sao chép</button>
       <span class="k">Ngân hàng</span><span style="grid-column:2/4">${esc(e.bank)}</span><span class="k">Chủ tài khoản</span><span style="grid-column:2/4">${esc(e.name.toLocaleUpperCase('vi-VN'))}</span></div>`
    : `<div class="pl-bank miss"><b>Chưa có tài khoản nhận lương.</b> Bổ sung số tài khoản và ngân hàng ở Danh mục › Nhân viên của app.</div>`;
  const ded = cs ? `
   <tr><td>Tổng lương</td><td class="n">${fmt(x.tong)}</td></tr>
   <tr><td>Tiền ăn giữa ca<div class="fx">${x.ng} ngày × ${fmt(F.AN)}</div></td><td class="n">${fmt(x.tg)}</td></tr>
   ${x.ts ? `<tr><td>Hỗ trợ tiền ăn sáng<div class="fx">${x.ns} ngày × ${fmt(F.AN_SANG)}</div></td><td class="n">${fmt(x.ts)}</td></tr>` : ''}
   <tr class="tot"><td>Tổng cộng số tiền thanh toán</td><td class="n">${fmt(x.tt)}</td></tr>
   <tr class="m"><td>BHXH, YT, TN<div class="fx">${t.hsl ? `(${fdm(t.hsl)} + ${fdm(t.pckv)} + ${fdm(t.pctn)} + ${fdm(t.hsl)} × ${pct((+t.tnvk || 0) * 100)}) × ${fmt(F.BH_BASE)} × ${pct(F.BH_RATE * 100)}` : 'Chưa có thông tin bảo hiểm, bỏ qua'}</div></td><td class="n">${x.bh ? "−" + fmt(x.bh) : "0"}</td></tr>
   ${x.truy ? `<tr class="m"><td>Truy thu BH</td><td class="n">−${fmt(x.truy)}</td></tr>` : ''}
   <tr class="m"><td>Đoàn phí công đoàn<div class="fx">(${fmt(x.tong)} − ${fmt(x.bh)} − ${fmt(x.truy)}) × 0,5%</div></td><td class="n">−${fmt(x.cd)}</td></tr>
   <tr class="m"><td>Ứng tiền ăn ca<div class="fx">Bằng tiền ăn giữa ca</div></td><td class="n">−${fmt(x.ung)}</td></tr>
   ${x.tx && x.tx.on ? `<tr class="m"><td>Thuế TNCN<div class="fx">Thu nhập tính thuế ${fmt(x.tx.tn)} = ${fmt(x.tx.tongTT)} − BHXH ${fmt(x.tx.bh)} − truy thu ${fmt(x.tx.truy)} − ăn ca ${fmt(x.tx.anca)}${x.tx.uh ? ' − ủng hộ ' + fmt(x.tx.uh) : ''} − bản thân ${fmt(x.tx.gtbt)}${x.tx.pckv ? ' − PC khu vực ' + fmt(x.tx.pckv) : ''}${x.tx.npt ? ` − ${x.tx.npt} người phụ thuộc × ${fmt(F.GTNPT)}` : ''}; thuế theo biểu lũy tiến</div></td><td class="n">${x.thue ? '−' + fmt(x.thue) : '0'}</td></tr>` : ''}
   ${x.khac ? `<tr class="m"><td>Khoản khác${t.note ? `<div class="fx">${esc(t.note)}</div>` : ''}</td><td class="n">−${fmt(x.khac)}</td></tr>` : ''}
   <tr class="tot"><td>Tiền lương còn nhận</td><td class="n">${fmt(x.nhan)}</td></tr>` : `
   <tr><td>Tổng tiền lương</td><td class="n">${fmt(x.tt)}</td></tr>
   <tr><td>Tiền ăn ca<div class="fx">${x.an} ${S.f === 'thanhcong' ? 'ngày tích ở Chấm công › Ăn ca sáng' : x.k === 'LX' ? 'ngày có phiếu giao nhận hoặc chạy vật tư' : 'ngày đủ 1 công'} × ${fmt(F.AN)}</div></td><td class="n">${fmt(x.at)}</td></tr>
   <tr class="tot"><td>Tổng cộng</td><td class="n">${fmt(x.tong)}</td></tr>
   <tr class="m"><td>BHXH, YT, TN<div class="fx">${x.bh ? (t.tv ? 'Thử việc, theo số trong file thu hộ' : `${fmt(x.luong)} × 10,5%`) : (t.tv ? 'Thử việc, không có thông tin bảo hiểm, bỏ qua' : 'Chưa có thông tin bảo hiểm, bỏ qua')}</div></td><td class="n">${x.bh ? "−" + fmt(x.bh) : "0"}</td></tr>
   ${x.truy ? `<tr class="m"><td>Truy thu BHXH, YT, TN</td><td class="n">−${fmt(x.truy)}</td></tr>` : ''}
   <tr class="m"><td>Đoàn phí công đoàn<div class="fx">(${fmt(x.tong)} − ${fmt(x.at)} − ${fmt(x.bh)}) × 0,5%</div></td><td class="n">−${fmt(x.cd)}</td></tr>
   ${x.tx && x.tx.on ? `<tr class="m"><td>Thuế TNCN<div class="fx">Thu nhập tính thuế ${fmt(x.tx.tn)} = ${fmt(x.tx.tongTT)} − BHXH ${fmt(x.tx.bh)} − truy thu ${fmt(x.tx.truy)} − ăn ca ${fmt(x.tx.anca)}${x.tx.uh ? ' − ủng hộ ' + fmt(x.tx.uh) : ''} − bản thân ${fmt(x.tx.gtbt)}${x.tx.pckv ? ' − PC khu vực ' + fmt(x.tx.pckv) : ''}${x.tx.npt ? ` − ${x.tx.npt} người phụ thuộc × ${fmt(F.GTNPT)}` : ''}; thuế theo biểu lũy tiến</div></td><td class="n">${x.thue ? '−' + fmt(x.thue) : '0'}</td></tr>` : ''}
   ${x.khac ? `<tr class="m"><td>Thu khác${t.note ? `<div class="fx">${esc(t.note)}</div>` : ''}</td><td class="n">−${fmt(x.khac)}</td></tr>` : ''}
   <tr class="tot"><td>Số tiền được nhận</td><td class="n">${fmt(x.nhan)}</td></tr>`;
  $('#pl-dr-body').innerHTML = `
  <h4 id="pl-dr-name">${esc(x.name)}</h4>
  <div class="meta">${esc(x.title)}, ${esc(gName(S.f, x.k))}${x.nhom ? ' nhóm ' + x.nhom : ''}. Mã ${esc(e.id)}, ${S.f === 'chuse' ? 'MST' : esc(MST_L(S.f))} ${esc(x.mst)}. Phiếu lương tháng ${mLbl(S.m)}</div>
  <div class="hero"><div class="main"><div class="k">${cs ? 'Tiền lương còn nhận' : 'Số tiền được nhận'}</div><div class="v">${fmt(x.NHAN)}</div></div>
    <div><div class="k">Tổng tiền lương</div><div class="v">${fmt(x.TL)}</div></div>
    <div><div class="k">So với bình quân bộ phận</div><div class="v">${x.TL >= gavg ? '+' : ''}${pct(chg(x.TL, gavg))}</div></div></div>
  <h5 style="margin-top:4px">Tài khoản nhận lương</h5>${bank}
  <div class="muted" style="font-size:12.5px;margin-top:8px">Xếp thứ ${rank}/${peers.length} trong ${esc(gName(S.f, x.k).toLowerCase())} về tổng tiền lương${pv && pv.r ? `. Số tiền nhận ${x.NHAN >= pv.r.NHAN ? 'tăng' : 'giảm'} ${pct(Math.abs(chg(x.NHAN, pv.r.NHAN)))} so với tháng trước` : ''}.</div>
  <h5>Tiền lương theo khoản</h5>
  <table><thead><tr><th>Khoản</th><th class="n">Công</th><th class="n">Tiền</th></tr></thead><tbody>
  ${x.parts.map(p => `<tr><td${p.hol ? ' style="color:var(--hol)"' : ''}>${esc(p.label)}<div class="fx">${esc(p.fx || '')}</div><div class="bar"><i style="width:${p.v / pmax * 100}%;background:${GCOL[x.k]}"></i></div></td><td class="n">${fc(p.c)}</td><td class="n">${fmt(p.v)}</td></tr>`).join('')}
  <tr class="tot"><td>Tổng tiền lương</td><td class="n">${fc(x.CQD)}</td><td class="n">${fmt(x.TL)}</td></tr></tbody></table>
  <h5>Từ tổng tiền lương đến số tiền nhận</h5><table><tbody>${ded}</tbody></table>
  <h5>Số tiền nhận 6 tháng gần nhất (triệu đồng)</h5>${spark}`;
  const d = $('#pl-dr'); d.classList.add('open'); d.setAttribute('aria-hidden', 'false');
  const i = ORDER.indexOf(id); d.querySelector('[data-nav="-1"]').disabled = i <= 0; d.querySelector('[data-nav="1"]').disabled = i < 0 || i >= ORDER.length - 1;
}
function closeSlip() { const d = $('#pl-dr'); if (!d) return; d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); S.slip = null; }
/* In: cột nào trống ở mọi dòng số liệu (thân bảng + dòng tổng, chỉ tính dòng đang hiện) thì ẩn khi in; ô tiêu đề gộp bớt colspan tương ứng,
   ô tiêu đề chỉ nằm trên cột ẩn thì ẩn theo. Ô trống = không có chữ hoặc chỉ "—" / "-". Ô số liệu gộp nhiều cột (dòng tên nhóm) không xét;
   cột có tiêu đề "ký" (Ký nhận) giữ nguyên. Trả về hàm khôi phục. */
function hideEmptyCols(t) {
  if (!t) return () => {};
  const rows = [...t.rows], grid = [], cellsAt = new Map(); // grid[r][c] = ô chiếm vị trí; cellsAt: ô → [cột đầu, số cột]
  rows.forEach((tr, r) => { grid[r] = grid[r] || []; let c = 0;
    [...tr.cells].forEach(td => { while (grid[r][c]) c++; const cs = td.colSpan || 1, rs = td.rowSpan || 1; cellsAt.set(td, [c, cs]);
      for (let i = 0; i < rs; i++) { grid[r + i] = grid[r + i] || []; for (let j = 0; j < cs; j++) grid[r + i][c + j] = td; } c += cs; }); });
  const nCol = Math.max(0, ...grid.map(g => g.length)), blank = td => /^[\s—–-]*$/.test(td.textContent);
  const data = rows.filter(tr => tr.parentNode.tagName !== 'THEAD' && tr.getClientRects().length);
  // cột ký nhận / chữ ký luôn trống (ký tay trên giấy) → giữ lại
  const sign = c => rows.some(tr => tr.parentNode.tagName === 'THEAD' && [...tr.cells].some(td => { const [c0, cs] = cellsAt.get(td); return c0 <= c && c < c0 + cs && /ký/i.test(td.textContent); }));
  const hide = new Set(); for (let c = 0; c < nCol; c++) { if (sign(c)) continue; let any = false, seen = false;
    data.forEach(tr => [...tr.cells].forEach(td => { const [c0, cs] = cellsAt.get(td); if (cs === 1 && c0 === c) { seen = true; if (!blank(td)) any = true; } }));
    if (seen && !any) hide.add(c); }
  if (!hide.size) return () => {};
  const undo = [];
  cellsAt.forEach(([c0, cs], td) => { let h = 0; for (let j = 0; j < cs; j++) if (hide.has(c0 + j)) h++; if (!h) return;
    if (h === cs) { const d = td.style.display; td.style.display = 'none'; undo.push(() => { td.style.display = d; }); }
    else { td.colSpan = cs - h; undo.push(() => { td.colSpan = cs; }); } });
  return () => undo.forEach(f => f());
}
function printAs(cls, prep, root) { document.body.classList.add(cls); prep && prep(); const back = [...((root && root()) || [])].map(hideEmptyCols); window.print(); back.forEach(f => f()); document.body.classList.remove(cls); }
$('#pl-dr').addEventListener('click', e => {
  if (e.target.closest('[data-close]')) closeSlip();
  const nv = e.target.closest('[data-nav]'); if (nv) { const i = ORDER.indexOf(S.slip) + (+nv.dataset.nav); if (ORDER[i]) openSlip(ORDER[i]); }
  const cp = e.target.closest('#pl-copy'); if (cp) { const v = cp.dataset.acc; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('Đã sao chép số tài khoản'), () => { const r = document.createRange(); r.selectNodeContents($('#pl-acc')); getSelection().removeAllRanges(); getSelection().addRange(r); toast('Đã chọn số tài khoản, nhấn Ctrl+C để sao chép'); }); }
});
$('#pl-slip-print').addEventListener('click', () => printAs('pl-print-slip', null, () => document.querySelectorAll('#pl-dr table')));
document.addEventListener('keydown', e => { if (!S.slip) return; if (e.key === 'Escape') closeSlip(); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const i = ORDER.indexOf(S.slip) + (e.key === 'ArrowRight' ? 1 : -1); if (ORDER[i]) openSlip(ORDER[i]); } });
let rsz; addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { if (S.tab === 'luong') { renderTrend(); renderTable(); } }, 150); });

/* ============ 9. CÁC KHOẢN THU HỘ: tải form theo nhà máy → điền trên Excel → tải lên → kiểm tra → cập nhật ============ */
// Thuế TNCN (theo tab "thuế" file lương Thành Công T9/2026): các cột cấu thành, app tự tính Thu nhập tính thuế và Thuế TNCN
// Lương khác: cộng vào tổng lương, trình bày như một đầu mục lương riêng (bảng phân toán / nghiệm thu / tổng hợp)
const LKF = [{ k: 'lk', h: 'Lương khác (cộng vào lương)', s: 'Lương khác', t: 'money', inp: 1, w: 14, m: ['luong khac'] },
  { k: 'lknd', h: 'Nội dung lương khác', s: 'Nội dung lương khác', t: 'text', inp: 1, w: 26, m: ['noi dung luong khac'] }];
// Chư Sê: Lương khác ngày lễ — cộng vào lương, tính ở cột Lương khác ngày lễ (Bảng lương) và cột ngày lễ của Lương khác (Bảng phân toán); form cũ chưa có cột này vẫn tải lên được
const LKL = { k: 'lkl', h: 'Lương khác ngày lễ (cộng vào lương)', s: 'Lương khác ngày lễ', t: 'money', inp: 1, opt: 1, w: 14, m: ['luong khac ngay le'] };
const TAXF = {
  uh: { k: 'uh', h: 'Ủng hộ từ thiện', s: 'Ủng hộ', t: 'money', inp: 1, w: 12, m: ['ung ho'] },
  gtbt: { k: 'gtbt', h: 'Giảm trừ bản thân (để trống = không tính thuế)', s: 'Giảm trừ bản thân', t: 'money', inp: 1, w: 15, m: ['giam tru ban than', 'ban than'] },
  npt: { k: 'npt', h: 'Số người phụ thuộc', s: 'Người phụ thuộc', t: 'num', z: '0', inp: 1, w: 10, m: ['nguoi phu thuoc', 'phu thuoc'] },
};
const TH_FIELDS = {
  // Theo sheet BH của file lương Chư Sê: (Hệ số lương + PC khu vực + PC trách nhiệm + HSL × % thâm niên vượt khung) × 3.700.000 × 10,5%
  chuse: [
    { k: 'hsl', h: 'Hệ số lương', s: 'Hệ số lương', t: 'num', z: '0.00', inp: 1, w: 9, m: ['he so luong'] },
    { k: 'pckv', h: 'PC khu vực', t: 'num', z: '0.00', inp: 1, w: 9, m: ['pc khu vuc', 'phu cap khu vuc'] },
    { k: 'pctn', h: 'PC trách nhiệm', t: 'num', z: '0.00', inp: 1, w: 10, m: ['pc trach nhiem', 'phu cap trach nhiem'] },
    { k: 'tnvk', h: '% thâm niên vượt khung', s: '% TNVK', t: 'pct', z: '0%', inp: 1, w: 11, m: ['tham nien'] },
    { k: 'bh', h: 'BHXH, YT, TN tháng', s: 'BHXH', t: 'money', inp: 1, w: 13, m: ['bhxh'] },
    { k: 'truy', h: 'Truy thu BH', s: 'Truy thu', t: 'money', inp: 1, w: 12, m: ['truy thu'] },
    { k: 'khac', h: 'Khoản thu khác', s: 'Thu khác', t: 'money', inp: 1, w: 12, m: ['thu khac', 'khoan khac'] },
    LKF[0], LKL, LKF[1], TAXF.uh, TAXF.gtbt, TAXF.npt,
    { k: 'note', h: 'Ghi chú', t: 'text', inp: 1, w: 24, m: ['ghi chu'] },
  ],
  // Theo sheet CN trưc tiep có ăn / LX của file lương Thành Công: BHXH = mức lương × 10,5%; thử việc dùng cho lương vận chuyển vật tư × 85%
  thanhcong: [
    { k: 'luong', h: 'Mức lương bao gồm phụ cấp, chênh lệch, bảo lưu', s: 'Mức lương', t: 'money', inp: 1, w: 16, m: ['muc luong'] },
    { k: 'tv', h: 'Thử việc (ghi x)', s: 'Thử việc', t: 'flag', inp: 1, w: 9, m: ['thu viec'] },
    { k: 'bh', h: 'BHXH, YT, TN', s: 'BHXH', t: 'money', inp: 1, w: 13, m: ['bhxh'] },
    { k: 'truy', h: 'Truy thu BHXH, YT, TN', s: 'Truy thu', t: 'money', inp: 1, w: 13, m: ['truy thu'] },
    { k: 'khac', h: 'Khoản thu khác', s: 'Thu khác', t: 'money', inp: 1, w: 12, m: ['thu khac', 'khoan khac'] },
    { k: 'pckvt', h: 'Phụ cấp khu vực (miễn thuế)', s: 'PC khu vực', t: 'money', inp: 1, w: 13, m: ['phu cap khu vuc'] },
    ...LKF, TAXF.uh, TAXF.gtbt, TAXF.npt,
    { k: 'note', h: 'Ghi chú', t: 'text', inp: 1, w: 24, m: ['ghi chu'] },
  ],
};
// Cột cố định của form thu hộ; cột mã định danh theo nhà máy (Thành Công "Số CCDC")
const TH_FIX = f => [{ k: 'stt', h: 'STT', w: 5 }, { k: 'id', h: 'Mã NV', w: 9 }, { k: 'name', h: 'Họ và tên', w: 24 }, { k: 'mst', h: MST_L(f), w: 13 }, { k: 'dept', h: 'Bộ phận', w: 18 }];
const colL = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
const mdongOf = (r, m) => ((+r.hsl || 0) + (+r.pckv || 0) + (+r.pctn || 0) + (+r.hsl || 0) * (+r.tnvk || 0)) * RT('chuse', m).BH_BASE;

function buildForm(f, m, prefill) {
  const X = (window.XLSX_STYLE || window.XLSX), F = RT(f, m), fields = TH_FIELDS[f], cols = TH_FIX(f).concat(fields), N = cols.length, cs = f === 'chuse';
  const bd = { style: 'thin', color: { rgb: '000000' } }, B = { top: bd, bottom: bd, left: bd, right: bd };
  const font = (o = {}) => ({ name: 'Times New Roman', sz: 11, ...o });
  const st = { t: { font: font({ bold: true, sz: 14 }), alignment: { horizontal: 'center' } }, b: { font: font({ bold: true }) }, n: { font: font() }, i: { font: font({ italic: true, color: { rgb: '595959' } }), alignment: { wrapText: true, vertical: 'top' } },
    h: { font: font({ bold: true }), alignment: { horizontal: 'center', vertical: 'center', wrapText: true }, border: B, fill: { fgColor: { rgb: 'E2EFDA' } } },
    no: { font: font({ italic: true, sz: 9 }), alignment: { horizontal: 'center' }, border: B },
    g: { font: font({ bold: true }), border: B, fill: { fgColor: { rgb: 'F2F2F2' } } }, c: { font: font(), border: B }, in: { font: font(), border: B, fill: { fgColor: { rgb: 'FFF2CC' } } }, tot: { font: font({ bold: true }), border: B, fill: { fgColor: { rgb: 'E2EFDA' } } } };
  const ws = {}, merges = []; let R = 0;
  const put = (r, c, v, s, z, fm) => { const ref = colL(c) + (r + 1), cell = { v: v == null ? '' : v, t: typeof v === 'number' ? 'n' : 's', s }; if (fm) { cell.f = fm; cell.t = 'n'; if (v == null || v === '') cell.v = 0; } if (z) { cell.z = z; cell.s = Object.assign({}, s, { numFmt: z }); } if (v === '' && !fm) cell.t = 's'; ws[ref] = cell; };
  const line = (txt, s, merge = true) => { put(R, 0, txt, s); for (let c = 1; c < N; c++) put(R, c, '', s); if (merge) merges.push({ s: { r: R, c: 0 }, e: { r: R, c: N - 1 } }); R++; };
  put(R, 0, 'CÔNG TY TNHH MTV CAO SU CHƯ SÊ', st.b); merges.push({ s: { r: R, c: 0 }, e: { r: R, c: 4 } }); R++;
  put(R, 0, ('Nhà máy chế biến cao su ' + F.name).toLocaleUpperCase('vi-VN'), st.b); merges.push({ s: { r: R, c: 0 }, e: { r: R, c: 4 } }); R++; R++;
  line('CÁC KHOẢN KHẤU TRỪ QUA LƯƠNG', st.t);
  line('Tháng ' + mLbl(m), { font: font({ bold: true }), alignment: { horizontal: 'center' } });
  line('Điền vào các ô nền vàng (file không có công thức, cần thì tự viết thêm). Giữ nguyên cột Mã NV và tiêu đề cột; không thêm, xóa hay đổi tên cột. Lưu file rồi tải lên ở tab Các khoản khấu trừ qua lương của app, chọn đúng tháng.', st.i);
  ws['!rows'] = []; ws['!rows'][R - 1] = { hpt: 32 };
  R++;
  cols.forEach((c, i) => put(R, i, c.h, st.h)); ws['!rows'][R] = { hpt: 46 }; R++;
  cols.forEach((c, i) => put(R, i, i < 5 ? '' : `(${i - 4})`, st.no)); R++;
  const cur = thGet(f, m), ix = k => cols.findIndex(c => c.k === k);
  let stt = 0;
  F.groups.forEach((g, gi) => {
    put(R, 0, ROMAN[gi], st.g); put(R, 1, '', st.g); put(R, 2, g.name, st.g); for (let c = 3; c < N; c++) put(R, c, '', st.g); R++;
    EMP[f].filter(e => e.k === g.k).forEach(e => {
      stt++; const v = Object.assign({}, prefill ? (cur.rows[e.id] || {}) : {}, dmVals(f, e, m)); if (cs) v.pckv = PCKV_CS; // PC khu vực 0,15 cho mọi người
      put(R, 0, stt, st.c); put(R, 1, e.id, st.c); put(R, 2, e.name, st.c); put(R, 3, e.mst, st.c); put(R, 4, g.name, st.c);
      fields.forEach(fd => {
        const c = ix(fd.k);
        const val = fd.k === 'gtbt' ? (v.gtbt != null && v.gtbt !== '' ? v.gtbt : F.GTBT) : v[fd.k];
        if (fd.t === 'flag') return put(R, c, val ? 'x' : '', Object.assign({}, st.in, { alignment: { horizontal: 'center' } }));
        if (fd.t === 'text') return put(R, c, val || '', st.in);
        put(R, c, val ? +val : (fd.t === 'money' ? null : null), st.in, fd.z || '#,##0');
      });
      R++;
    });
  });
  R += 1;
  const sign = [[1, 'Người lập biểu'], [Math.max(5, N - 3), 'Kế toán trưởng']];
  sign.forEach(([c, t]) => { put(R, c, t, { font: font({ bold: true }), alignment: { horizontal: 'center' } }); put(R + 1, c, '(Ký, ghi rõ họ tên)', { font: font({ italic: true }), alignment: { horizontal: 'center' } }); });
  R += 2;
  ws['!ref'] = 'A1:' + colL(N - 1) + R; ws['!merges'] = merges; ws['!cols'] = cols.map(c => ({ wch: c.w }));
  const guide = X.utils.aoa_to_sheet([
    ['Hướng dẫn điền form khấu trừ qua lương – ' + F.full + ' – tháng ' + mLbl(m)], [''],
    ['1. Mỗi dòng là một người theo danh mục nhân viên của app (cột Mã NV). Không đổi Mã NV; người không có trong danh sách thì thêm ở Danh mục › Nhân viên trước rồi tải lại form.'],
    ['2. File không có công thức. Các cột bảo hiểm (' + (cs ? 'Hệ số lương, PC trách nhiệm, % thâm niên vượt khung' : 'Mức lương') + ') điền sẵn theo Danh mục › Nhân viên lúc tải form' + (cs ? ', PC khu vực điền sẵn ' + fdm(PCKV_CS) + ' cho mọi người' : '') + '; cột BHXH, YT, TN điền sẵn số tiền đã tính. Sửa số trong file thì app dùng số trong file cho tháng này (Danh mục không đổi).'],
    ...(cs ? [['3. Hệ số lương, PC khu vực, PC trách nhiệm, % thâm niên vượt khung (ví dụ 5%) để đối chiếu; nếu để trống cột BHXH mà có hệ số thì app tự tính = (HSL + PCKV + PCTN + HSL × %TNVK) × ' + fmt(F.BH_BASE) + ' × ' + pct(F.BH_RATE * 100) + ' và báo cảnh báo.']]
      : [['3. Mức lương bao gồm phụ cấp, chênh lệch, bảo lưu dùng cho lương vận chuyển vật tư; người thử việc ghi x (lương vận chuyển vật tư tính ' + pct(F.TV * 100) + '). BHXH = mức lương × ' + pct(F.BH_RATE * 100) + ' cho mọi người, kể cả thử việc; để trống cột BHXH mà có mức lương thì app tự tính và báo cảnh báo.']]),
    ['4. Truy thu và Khoản thu khác ghi số tiền (đồng); lý do ghi ở cột Ghi chú.'],
    ['5. Mỗi tháng một file. Tải lên ở tab Các khoản khấu trừ qua lương, chọn tháng; lần tải sau ghi đè toàn bộ số của tháng đó.'],
    ['6b. Lương khác: số tiền cộng thêm vào lương của người đó (ví dụ bổ sung công, việc ngoài định mức), ghi nội dung ở cột bên cạnh. Khoản này tính vào tổng lương, ĐPCĐ và thuế TNCN.'],
    ...(cs ? [['6c. Lương khác ngày lễ: số tiền lương khác làm ngày lễ (đã nhân hệ số lễ), cộng vào lương như Lương khác; hiện ở cột Lương khác ngày lễ trên Bảng lương và cột ngày lễ của dòng Lương khác trên Bảng phân toán.']] : []),
    ['7. Thuế TNCN: app tự tính. Thu nhập tính thuế = tổng số tiền thanh toán − BHXH − truy thu − tiền ăn ca − ủng hộ − giảm trừ bản thân − phụ cấp khu vực − số người phụ thuộc × ' + fmt(F.GTNPT) + '; thuế theo biểu lũy tiến 5 bậc. Cột Giảm trừ bản thân điền sẵn ' + fmt(F.GTBT) + ', xóa trống nếu người đó không tính thuế.'],
    ['6. Người có trong danh mục nhưng không có trong file, hoặc để trống thông tin bảo hiểm, sẽ không bị trừ bảo hiểm (bỏ qua).'],
]); guide['!cols'] = [{ wch: 120 }];
  const meta = X.utils.aoa_to_sheet([['factory', f], ['month', m], ['form', 'thu-ho-v1']]);
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Thu ho'); X.utils.book_append_sheet(wb, guide, 'Huong dan'); X.utils.book_append_sheet(wb, meta, '_meta');
  wb.Workbook = { Sheets: [{ Hidden: 0 }, { Hidden: 0 }, { Hidden: 1 }] };
  return wb;
}
function downloadForm() {
  if (!(window.XLSX_STYLE || window.XLSX)) { toast('Không tải được thư viện Excel', 'bad'); return; }
  const pre = $('#th-pre') ? $('#th-pre').checked : true;
  const wb = buildForm(S.f, S.m, pre), name = `form-khau-tru-${S.f === 'chuse' ? 'chu-se' : 'thanh-cong'}-${S.m.slice(5)}-${S.m.slice(0, 4)}.xlsx`;
  (window.XLSX_STYLE || window.XLSX).writeFile(wb, name); toast('Đã tải ' + name);
}

/* Đọc file đã điền */
function numOf(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v;
  let s = String(v).trim().replace(/\s|đ/g, ''); if (!s) return null;
  const pc = s.endsWith('%'); if (pc) s = s.slice(0, -1);
  if (/,\d{1,3}$/.test(s) && !/,\d{3}$/.test(s.replace(/\./g, ''))) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); else s = s.replace(/,/g, '');
  const n = Number(s); return isNaN(n) ? NaN : (pc ? n / 100 : n);
}
function parseForm(buf, fileName) {
  const X = (window.XLSX_STYLE || window.XLSX), f = S.f, F = FAC[f], fields = TH_FIELDS[f], out = { file: fileName, f, m: S.m, rows: [], missing: [], fatal: '', warn: [] };
  let wb; try { wb = X.read(buf, { type: 'array' }); } catch (e) { out.fatal = 'Không đọc được file. Hãy lưu lại dưới dạng Excel (.xlsx) rồi tải lên.'; return out; }
  const meta = wb.Sheets._meta ? Object.fromEntries(X.utils.sheet_to_json(wb.Sheets._meta, { header: 1 }).map(r => [r[0], r[1]])) : {};
  if (meta.factory && meta.factory !== f) { out.fatal = `File này là form của ${FAC[meta.factory] ? FAC[meta.factory].full : meta.factory}, nhà máy đang chọn là ${F.full}. Đổi nhà máy ở thanh trên rồi tải lại.`; return out; }
  if (!meta.factory) out.warn.push('File không có thông tin nhà máy (không phải form tải từ app). App vẫn đọc theo tiêu đề cột.');
  if (meta.month && meta.month !== S.m) out.warn.push(`File này là form tháng ${mLbl(meta.month)}, nhưng đang chọn tháng ${mLbl(S.m)}. Nếu cập nhật, số sẽ ghi vào tháng ${mLbl(S.m)}. Muốn ghi vào tháng ${mLbl(meta.month)} thì bấm Bỏ file, đổi tháng ở thanh trên rồi tải lại.`);
  const ws = wb.Sheets['Thu ho'] || wb.Sheets[wb.SheetNames[0]];
  const aoa = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
  const hr = aoa.findIndex(r => r && r.some(c => noMark(c) === 'ma nv'));
  if (hr < 0) { out.fatal = 'Không tìm thấy dòng tiêu đề có cột "Mã NV". Dùng form tải từ app và giữ nguyên tiêu đề cột.'; return out; }
  const head = aoa[hr].map(noMark), col = {};
  const order = [['id', ['ma nv']], ['name', ['ho va ten']], ['truy', ['truy thu']], ...fields.filter(x => x.k !== 'truy').map(x => [x.k, x.m])];
  head.forEach((h, i) => { if (!h) return; const hit = order.find(([k, ms]) => col[k] == null && ms.some(s => h.includes(s))); if (hit) col[hit[0]] = i; });
  const need = fields.filter(x => x.inp && !x.opt && x.k !== 'note').map(x => x.k).filter(k => col[k] == null);
  if (need.length) { out.fatal = 'Thiếu cột: ' + need.map(k => fields.find(x => x.k === k).h).join(', ') + '. Dùng form tải từ app của ' + F.full + '.'; return out; }
  const seen = new Set(), ids = new Set(EMP[f].map(e => e.id));
  for (let i = hr + 1; i < aoa.length; i++) {
    const r = aoa[i]; if (!r) continue;
    const id = String(r[col.id] == null ? '' : r[col.id]).trim();
    if (!id || !/^[A-Za-z]{1,4}\d+$/.test(id)) continue; // dòng nhóm, tổng, chữ ký
    const row = { line: i + 1, id, name: String(r[col.name] || '').trim(), v: {}, errs: [], warns: [] };
    const e = EMP[f].find(x => x.id === id);
    if (!ids.has(id)) row.errs.push('Mã NV không có trong danh mục ' + F.full);
    else if (row.name && noMark(row.name) !== noMark(e.name)) row.warns.push('Họ tên khác danh mục: ' + e.name);
    if (seen.has(id)) row.errs.push('Mã NV bị lặp, chỉ lấy dòng đầu'); seen.add(id);
    fields.forEach(fd => {
      if (col[fd.k] == null) return; const raw = r[col[fd.k]];
      if (fd.t === 'text') { row.v[fd.k] = raw == null ? '' : String(raw).trim(); return; }
      if (fd.t === 'flag') { const s = noMark(raw); row.v[fd.k] = !!s && !['0', 'khong', 'k'].includes(s); if (s && !['x', 'co', '1', 'true', 'tv', '0', 'khong', 'k'].includes(s)) row.warns.push(`Cột Thử việc ghi "${raw}", hiểu là thử việc`); return; }
      let n = numOf(raw);
      if (Number.isNaN(n)) { row.errs.push(`${fd.h}: "${raw}" không phải số`); n = null; }
      if (n != null && n < 0) { row.errs.push(`${fd.h} âm`); n = null; }
      if (fd.t === 'pct' && n != null && n > 1) n = n / 100;
      if (fd.k === 'hsl' && n != null && n > 12) row.warns.push('Hệ số lương ' + n + ' lớn bất thường');
      row.v[fd.k] = n;
    });
    // BHXH: lấy số trong file; ô công thức chưa có giá trị thì tự tính
    const calcBh = thBH(f, row.v, S.m), hasIn = f === 'chuse' ? row.v.hsl != null : row.v.luong != null;
    if (row.v.bh == null) { row.v.bh = hasIn ? calcBh : 0; if (hasIn && calcBh) row.warns.push(`Để trống BHXH, app tự tính ${fmt(calcBh)} theo Danh mục`); }
    else if (hasIn && Math.abs(row.v.bh - calcBh) > 1) row.warns.push(`BHXH ${fmt(row.v.bh)} khác công thức (${fmt(calcBh)}), giữ số trong file`);
    if (!hasIn && !row.v.bh) row.warns.push(f === 'chuse' ? 'Không có thông tin bảo hiểm, bỏ qua' : 'Không có mức lương: bỏ qua bảo hiểm, lương vận chuyển vật tư = 0');
    if (f === 'thanhcong' && e && e.k === 'LX' && row.v.luong == null) row.warns.push('Lái xe cần mức lương để tính vận chuyển vật tư');
    out.rows.push(row);
  }
  if (!out.rows.length) { out.fatal = 'Không có dòng nào có Mã NV hợp lệ dưới dòng tiêu đề.'; return out; }
  const got = new Set(out.rows.map(r => r.id)); out.missing = EMP[f].filter(e => !got.has(e.id)).map(e => e.id);
  return out;
}
function applyUpload() {
  const u = S.up; if (!u || u.fatal) return;
  const rows = {}, used = new Set();
  u.rows.forEach(r => { if (r.errs.length || used.has(r.id)) return; used.add(r.id); rows[r.id] = Object.assign({ truy: 0, khac: 0, note: '' }, r.v); });
  EMP[u.f].forEach(e => { if (!rows[e.id]) rows[e.id] = { bh: 0, truy: 0, khac: 0, note: '' }; });
  TH[u.f] = TH[u.f] || {}; const prev = TH[u.f][S.m]; TH[u.f][S.m] = { src: 'file', file: u.file, at: Date.now(), count: (prev && prev.src === 'file' ? (prev.count || 1) : 0) + 1, rows }; thSave();
  toast(`Đã cập nhật thu hộ tháng ${mLbl(S.m)} cho ${used.size} người`); S.up = null; render();
}

function thuHoHTML() {
  const F = FAC[S.f], fields = TH_FIELDS[S.f], cur = thGet(S.f, S.m), cs = S.f === 'chuse', u = S.up && S.up.f === S.f && S.up.m === S.m ? S.up : null;
  const stage = u ? 3 : cur.src === 'file' ? 4 : 1;
  const steps = [['1', 'Tải form của tháng', 'Mẫu riêng của ' + F.full + ', có sẵn danh sách người'], ['2', 'Điền trên Excel', 'Nhập vào các ô nền vàng'], ['3', 'Tải file lên và kiểm tra', 'Tháng theo ô Tháng ở thanh trên; app báo lỗi từng dòng'], ['4', 'Cập nhật vào báo cáo lương', 'Mỗi tháng một file, lần sau ghi đè lần trước']];
  const chips = TH_FIX(S.f).slice(1).map(c => `<span class="chip">${esc(c.h)}</span>`).join('') + fields.map(c => `<span class="chip${c.inp ? ' fill' : ''}" title="${c.inp ? 'Ô nhập' : 'Tự tính bằng công thức'}">${esc(c.h)}</span>`).join('');
  let check = '';
  if (u) {
    const bad = u.rows.filter(r => r.errs.length), wn = u.rows.filter(r => !r.errs.length && r.warns.length), ok = u.rows.length - bad.length;
    const show = fields;
    const val = (fd, v) => v == null || v === '' ? '' : fd.t === 'flag' ? (v ? 'x' : '') : fd.t === 'text' ? esc(v) : fd.t === 'pct' ? pct(v * 100) : fd.t === 'num' ? fdm(v) : fmt(v);
    check = `<section class="card">
      <div class="card-h"><h3>Kiểm tra file ${esc(u.file)}</h3><div class="toolbar"><button class="btn" data-th="cancel">Bỏ file</button><button class="btn primary" data-th="apply"${u.fatal || !ok ? ' disabled' : ''}>${cur.src === 'file' ? 'Ghi đè' : 'Cập nhật vào'} tháng ${mLbl(S.m)}</button></div></div>
      ${u.fatal ? `<div class="banner bad">${esc(u.fatal)}</div>` : `
      ${cur.src === 'file' ? `<div class="banner warn" style="margin-bottom:8px">Tháng ${mLbl(S.m)} đã có file <b>${esc(cur.file)}</b> (tải ${esc(new Date(cur.at).toLocaleString('vi-VN'))}). Bấm Ghi đè thì toàn bộ số của tháng này được thay bằng file mới.</div>` : ''}
      ${u.warn.map(w => `<div class="banner warn" style="margin-bottom:8px">${esc(w)}</div>`).join('')}
      <div class="kpis" style="margin-bottom:10px">
        <div class="kpi"><div class="s">Dòng đọc được</div><div class="v">${u.rows.length}</div></div>
        <div class="kpi"><div class="s">Hợp lệ</div><div class="v okc">${ok}</div></div>
        <div class="kpi"><div class="s">Lỗi, sẽ bỏ qua</div><div class="v${bad.length ? ' bad' : ''}">${bad.length}</div></div>
        <div class="kpi"><div class="s">Cảnh báo</div><div class="v${wn.length ? ' warnc' : ''}">${wn.length}</div></div>
        <div class="kpi"><div class="s">Tổng BHXH, YT, TN</div><div class="v">${fmt(sumBy(u.rows.filter(r => !r.errs.length), r => r.v.bh))}</div></div>
        <div class="kpi"><div class="s">Người không có trong file</div><div class="v${u.missing.length ? ' warnc' : ''}">${u.missing.length}</div><div class="s">${u.missing.length ? 'Tính thu hộ = 0' : 'Đủ danh sách'}</div></div>
      </div>
      <div class="scroll tall"><table class="th-t sticky"><thead><tr><th>Dòng</th><th class="sc">Mã NV</th><th>Họ và tên</th>${show.map(c => `<th class="${c.t === 'text' ? '' : 'r'}">${esc(c.s || c.h)}</th>`).join('')}<th>Kiểm tra</th></tr></thead><tbody>
      ${u.rows.slice().sort((a, b) => (b.errs.length - a.errs.length) || (b.warns.length - a.warns.length) || a.line - b.line).map(r => `<tr class="${r.errs.length ? 'bad' : r.warns.length ? 'wn' : ''}"><td class="mono small">${r.line}</td><td class="mono sc">${esc(r.id)}</td><td>${esc(r.name)}</td>${show.map(c => `<td class="${c.t === 'text' ? '' : 'r'}">${val(c, r.v[c.k])}</td>`).join('')}<td class="msg ${r.errs.length ? 'err' : r.warns.length ? 'warn' : ''}">${r.errs.length || r.warns.length ? esc(r.errs.concat(r.warns).join('; ')) : '<span class="okc">Hợp lệ</span>'}</td></tr>`).join('')}
      </tbody></table></div>`}
    </section>`;
  }
  const q = noMark(S.thq || ''), list = EMP[S.f].filter(e => !q || noMark(e.name + ' ' + e.id + ' ' + e.mst).includes(q));
  const showC = fields;
  const cell = (fd, v, e) => { if (fd.k === 'mdong') return `<td class="r">${fmt(mdongOf(v, S.m))}</td>`; const x = v[fd.k]; if (fd.t === 'text') return `<td class="small">${esc(x || '')}</td>`; if (fd.t === 'flag') return `<td class="r">${x ? '<span class="chip warn">Thử việc</span>' : ''}</td>`; if (fd.t === 'pct') return `<td class="r">${x ? pct(x * 100) : ''}</td>`; if (fd.t === 'num') return `<td class="r">${x ? fdm(x) : ''}</td>`; return `<td class="r">${x ? fmt(x) : ''}</td>`; };
  // thuế TNCN tự tính từ bảng lương của tháng (tổng số tiền thanh toán) và các cột trên form
  const PR = {}; calc(S.f, S.m).rows.forEach(r => { PR[r.id] = r; });
  let body = '';
  F.groups.forEach((g, gi) => { const rr = list.filter(e => e.k === g.k); if (!rr.length) return;
    body += `<tr class="grp-top"><td class="b" colspan="${6 + showC.length}">${ROMAN[gi]}. ${esc(g.name)} <span class="muted">(${rr.length})</span></td></tr>`;
    rr.forEach(e => { const v = cur.rows[e.id] || {}, p = PR[e.id] || {}, tx = p.tx || {}; body += `<tr><td class="mono sc">${esc(e.id)}</td><td>${esc(e.name)}</td><td class="mono small">${esc(e.mst)}</td><td class="small">${esc(e.title)}</td>${showC.map(fd => cell(fd, v, e)).join('')}<td class="r">${tx.on ? fmt(tx.tn) : '<span class="muted">không tính</span>'}</td><td class="r b">${p.thue ? fmt(p.thue) : ''}</td></tr>`; }); });
  const all = list.map(e => cur.rows[e.id] || {});
  const foot = `<tr><td colspan="4">Tổng cộng (${list.length} người)</td>${showC.map(fd => fd.t === 'money' ? `<td class="r">${fmt(sumBy(all, v => fd.k === 'mdong' ? mdongOf(v, S.m) : v[fd.k]))}</td>` : '<td></td>').join('')}<td class="r">${fmt(sumBy(list, e => (PR[e.id] && PR[e.id].tx && PR[e.id].tx.tn) || 0))}</td><td class="r">${fmt(sumBy(list, e => (PR[e.id] && PR[e.id].thue) || 0))}</td></tr>`;
  const tot = { bh: sumBy(Object.values(cur.rows), v => v.bh), truy: sumBy(Object.values(cur.rows), v => v.truy), khac: sumBy(Object.values(cur.rows), v => v.khac), n: Object.values(cur.rows).filter(v => v.bh > 0).length, thue: sumBy(Object.values(PR), r => r.thue || 0), nt: Object.values(PR).filter(r => r.thue > 0).length };
  return `
  <div class="pane-head"><div><h2>Các khoản khấu trừ qua lương</h2>
    <p>Lương khác (cộng thêm vào lương), bảo hiểm (BHXH, YT, TN), truy thu, các khoản thu khác và thuế TNCN của từng người, dùng cho cột khấu trừ / thu hộ của Báo cáo lương. Thuế TNCN tự tính từ tổng số tiền thanh toán trên bảng lương và các cột giảm trừ trên form. Mỗi nhà máy một mẫu form riêng theo file lương của nhà máy đó; đổi nhà máy ở thanh trên.</p></div>
    <div class="toolbar"><button class="btn" data-tab="luong">Xem Báo cáo lương</button></div></div>
  <div class="th-steps">${steps.map((s, i) => `<div class="th-step${i + 1 === stage ? ' on' : ''}"><span class="gn-ico">${s[0]}</span><div><b>${esc(s[1])}</b><small>${esc(s[2])}</small></div></div>`).join('')}</div>
  <div class="grid2 th-pair">
    <section class="card"><div class="card-h"><h3>Tải form tháng ${mLbl(S.m)} · ${esc(F.full)}</h3></div>
      <p class="small muted" style="margin-bottom:10px">${cs ? `Theo sheet BH của file lương Chư Sê: BHXH = (Hệ số lương + PC khu vực + PC trách nhiệm + Hệ số lương × % thâm niên vượt khung) × ${fmt(RT(S.f, S.m).BH_BASE)} × ${pct(RT(S.f, S.m).BH_RATE * 100)} (mức cơ sở và tỷ lệ theo Danh mục › Định mức & đơn giá).` : `Theo sheet CN trực tiếp có ăn và LX của file lương Thành Công: BHXH = Mức lương × ${pct(RT(S.f, S.m).BH_RATE * 100)} cho mọi người, kể cả thử việc. Mức lương và cột thử việc còn dùng để tính lương vận chuyển vật tư của lái xe.`} ${cs ? 'Hệ số lương, PC trách nhiệm, % thâm niên vượt khung' : 'Mức lương'} lấy theo Danh mục › Nhân viên mới nhất mỗi lần tải form${cs ? ', PC khu vực ' + fdm(PCKV_CS) + ' cho mọi người' : ''}; cột BHXH điền sẵn số tiền đã tính. Form có sẵn ${EMP[S.f].length} người theo danh mục, chia theo bộ phận. Người không có thông tin bảo hiểm thì để trống, báo cáo sẽ bỏ qua.</p>
      <div class="th-cols" style="margin-bottom:12px">${chips}</div>
      <p class="small muted" style="margin-bottom:10px">File chỉ có giá trị, không có công thức; cần tính thì người dùng tự viết công thức trong file.</p>
      <div class="toolbar"><label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="th-pre" checked> Điền sẵn số đang có của tháng ${mLbl(S.m)}</label><span class="grow"></span><button class="btn primary" data-th="dl">↓ Tải form Excel</button></div>
    </section>
    <section class="card th-up"><div class="card-h"><h3>Tải file đã điền lên</h3><span class="small muted">Đổi tháng ở ô Tháng trên thanh trên cùng</span></div>
      <label class="th-drop" id="th-drop" for="th-file"><span class="chip info" style="font-size:13px">Tháng ${mLbl(S.m)} · ${esc(F.full)}</span><b>Kéo thả file .xlsx vào đây hoặc bấm để chọn file</b><span class="small muted">Mỗi tháng một file. Số chỉ cập nhật sau khi bấm Cập nhật ở bước kiểm tra${cur.src === 'file' ? '; file mới sẽ ghi đè toàn bộ lần tải trước' : ''}.</span></label>
      <table class="th-t" style="margin-top:12px"><thead><tr><th>Tháng</th><th>Trạng thái</th><th class="r">Số lần tải</th><th>Lần tải gần nhất</th></tr></thead><tbody>
        <tr><td class="b">${mLbl(S.m)}</td><td>${cur.src === 'file' ? '<span class="chip ok">Đã tải file</span>' : cur.src === 'mau' ? '<span class="chip warn">Số mẫu</span>' : '<span class="chip">Chưa có file</span>'}</td><td class="r mono">${cur.src === 'file' ? (cur.count || 1) : 0}</td>
          <td>${cur.src === 'file' ? `${esc(new Date(cur.at).toLocaleString('vi-VN'))}<div class="small muted">${esc(cur.file)}</div>` : '<span class="muted">—</span>'}</td></tr>
      </tbody></table>
      <input type="file" id="th-file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>
    </section>
  </div>
  ${check}
  <section class="card flush">
    <div class="card-h"><div><h3>Số đang dùng cho Báo cáo lương tháng ${mLbl(S.m)}</h3>
      <div class="th-src small" style="margin-top:4px">${cur.src === 'file' ? `<span class="chip ok">Tải lên từ file</span><span class="muted">${esc(cur.file)}, ${esc(new Date(cur.at).toLocaleString('vi-VN'))}</span><button class="lnk" data-th="reset">Xóa số đã tải lên</button>`
        : cur.src === 'dm' ? '<span class="chip info">Lấy từ Danh mục › Nhân viên</span><span class="muted">Chưa tải file tháng này: cột bảo hiểm và BHXH theo Danh mục; tải file lên thì dùng số trong file</span>'
        : cur.src === 'mau' ? '<span class="chip warn">Số mẫu để xem thử</span><button class="lnk" data-th="reset">Xóa số mẫu</button>'
        : '<span class="chip">Chưa có</span><span class="muted">Chưa tải form tháng này</span>'}</div></div>
      <input type="search" id="th-q" placeholder="Tìm họ tên, mã NV, ${S.f === 'chuse' ? 'MST' : esc(MST_L(S.f))}" value="${esc(S.thq || '')}" aria-label="Tìm người" style="width:220px"></div>
    <div style="padding:0 14px 12px"><div class="kpis">
      <div class="kpi"><div class="s">Số người đóng BH</div><div class="v">${tot.n}/${EMP[S.f].length}</div></div>
      <div class="kpi"><div class="s">BHXH, YT, TN</div><div class="v">${fmt(tot.bh)}</div></div>
      <div class="kpi"><div class="s">Truy thu</div><div class="v">${fmt(tot.truy)}</div></div>
      <div class="kpi"><div class="s">Thuế TNCN (tự tính)</div><div class="v">${fmt(tot.thue)}</div><div class="s">${tot.nt} người phải nộp</div></div><div class="kpi"><div class="s">Khoản thu khác</div><div class="v">${fmt(tot.khac)}</div></div></div></div>
    <div class="scroll tall" data-sk="th"><table class="th-t sticky th-grid"><thead><tr><th class="sc">Mã NV</th><th>Họ và tên</th><th>${esc(MST_L(S.f))}</th><th>Chức vụ</th>${showC.map(c => `<th class="${c.t === 'text' ? '' : 'r'}">${esc(c.s || c.h)}</th>`).join('')}<th class="r">Thu nhập tính thuế</th><th class="r">Thuế TNCN</th></tr></thead>
      <tbody>${body || `<tr><td colspan="${6 + showC.length}" class="empty">Không có người nào khớp.</td></tr>`}</tbody><tfoot>${foot}</tfoot></table></div>
  </section>`;
}
function thuHoAfter() {
  const fi = $('#th-file'), dz = $('#th-drop');
  const read = file => { if (!file) return; if (!/\.xlsx?$/i.test(file.name)) { toast('Chỉ nhận file Excel .xlsx', 'bad'); return; } const r = new FileReader(); r.onload = () => { S.up = parseForm(new Uint8Array(r.result), file.name); render(); }; r.readAsArrayBuffer(file); };
  fi.addEventListener('change', () => { read(fi.files[0]); fi.value = ''; });
  ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.remove('drag'); }));
  dz.addEventListener('drop', e => read(e.dataTransfer.files[0]));
  let qt; $('#th-q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { S.thq = e.target.value; render(); const i = $('#th-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); });
  document.querySelectorAll('[data-th]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.th;
    if (a === 'dl') downloadForm();
    if (a === 'cancel') { S.up = null; render(); }
    if (a === 'apply') applyUpload();
    if (a === 'reset' && confirm(`Xóa số thu hộ của tháng ${mLbl(S.m)}? Các khoản khấu trừ qua lương sẽ tính bằng 0.`)) { delete TH[S.f][S.m]; thSave(); render(); toast('Đã xóa số thu hộ tháng ' + mLbl(S.m)); }
    if (a === 'demo') { TH[S.f] = TH[S.f] || {}; TH[S.f][S.m] = thDemo(S.f, S.m); thSave(); render(); toast('Đã nạp số mẫu tháng ' + mLbl(S.m)); }
  }));
}

/* ============ 10. DỮ LIỆU LƯƠNG CÁC THÁNG TRƯỚC: đẩy số tổng của các tháng chưa có trên app (01/2026 – 09/2026) ============
   Chư Sê: form theo Bảng phân toán (mỗi dòng: Sản lượng, Định mức, Công, Tiền của ngày thường và ngày lễ; B: tiền ăn ca). Tổng tiền lương tự tính.
   Thành Công: form theo Bảng tổng hợp (mỗi đầu mục: Lương công, thành tiền; Tiền ăn ca công, thành tiền). Tổng cộng tự tính.
   Mỗi tháng một file, lần tải sau ghi đè lần trước; tháng đã có số trên app thì không cho đẩy. Số đã đẩy dùng cho Bảng lũy kế. */
const OLD_RANGE = ['2026-01', '2026-09'];
const oldGet = (f, m) => (OLD[f] && OLD[f][m]) || null;
const oldAllowed = m => m >= OLD_RANGE[0] && m <= OLD_RANGE[1] && !hasApp(m);
// dòng của form, lấy theo cấu trúc bảng của tháng mới nhất trên app
function oldRows(f) {
  if (f === 'thanhcong') return [['g', 'III', 'Lương vận chuyển'], ['r', 'III.01', 'Lương vận chuyển vật tư / thử việc'], ['r', 'III.03', 'Lương vận chuyển mủ'],
    ['g', 'IV', 'Lương công nhân trực tiếp'], ['r', 'IV.01', 'Lương chế biến mủ RSS'], ['r', 'IV.02', 'Lương chế biến mủ SVR3L-5'], ['r', 'IV.03', 'Lương chế biến mủ SVR10-20'],
    ['r', 'IV.04', 'Lương chế biến mủ SVR10-20 TM'], ['r', 'IV.05', 'Bốc xếp mủ đông tạp'], ['r', 'IV.06', 'Bốc xếp mủ đông tạp TM'], ['g', 'V', 'Lương khác'], ['r', 'V.01', 'Lương khác'], ['r', 'V.02', 'Lương chế độ']]
    .map(([k, code, name]) => ({ k, code, name }));
  return [['g', 'A', 'Tiền lương chế biến'], ['g', 'I', 'Chế biến mủ Công ty'], ['r', 'I.01', 'Chế biến mủ SVR3L'], ['r', 'I.02', 'Chế biến mủ SVR10 (dây chuyền 2 tấn)'], ['r', 'I.03', 'Chế biến mủ SVR10 (dây chuyền 1,5 tấn)'],
    ['r', 'I.04', 'Chế biến mủ RSS'], ['r', 'I.05', 'Vận chuyển mủ Chư Sê'], ['r', 'I.06', 'Vận chuyển mủ Ia Lâu (SVR3L)'], ['r', 'I.07', 'Vận chuyển mủ Ia Lâu (SVR10 + NL)'],
    ['g', 'II', 'Chế biến mủ thu mua'], ['r', 'II.01', 'Chế biến mủ SVR3L'], ['r', 'II.02', 'Chế biến mủ SVR10'], ['r', 'II.03', 'Chế biến mủ ngoại lệ'],
    ['g', 'III', 'Lái xe nâng'], ['r', 'III.01', 'Xe nâng · pallet sắt'], ['r', 'III.02', 'Xe nâng · pallet gỗ'], ['r', 'III.03', 'Lái máy phục vụ xuất hàng'], ['r', 'III.04', 'Chuyển pallet lên kho Công ty'],
    ['g', 'IV', 'Lương khác'], ['r', 'IV.01', 'Lương khác'], ['b', 'B', 'Tiền ăn ca']].map(([k, code, name]) => ({ k, code, name }));
}
const OLD_COLS = {
  chuse: [['t', 'Ngày thường · Sản lượng', '#,##0.000'], ['dm', 'Ngày thường · Định mức', '0.000'], ['c', 'Ngày thường · Công', '#,##0.00'], ['v', 'Ngày thường · Tiền', '#,##0'],
    ['lt', 'Ngày lễ · Sản lượng', '#,##0.000'], ['ldm', 'Ngày lễ · Định mức', '0.000'], ['lc', 'Ngày lễ · Công', '#,##0.00'], ['lv', 'Ngày lễ · Tiền', '#,##0']],
  thanhcong: [['c', 'Lương · Công', '#,##0.00'], ['v', 'Lương · Thành tiền', '#,##0'], ['ac', 'Tiền ăn ca · Công', '#,##0.00'], ['av', 'Tiền ăn ca · Thành tiền', '#,##0']],
};
const oldTotal = (f, o) => (f === 'chuse' ? (+o.v || 0) + (+o.lv || 0) : (+o.v || 0) + (+o.av || 0));

function buildOldForm(f, m) {
  const X = (window.XLSX_STYLE || window.XLSX), F = FAC[f], cols = OLD_COLS[f], rows = oldRows(f), cur = oldGet(f, m), N = 3 + cols.length + 1;
  const bd = { style: 'thin', color: { rgb: '000000' } }, B = { top: bd, bottom: bd, left: bd, right: bd }, font = (o = {}) => ({ name: 'Times New Roman', sz: 11, ...o });
  const st = { t: { font: font({ bold: true, sz: 14 }), alignment: { horizontal: 'center' } }, b: { font: font({ bold: true }) }, i: { font: font({ italic: true, color: { rgb: '595959' } }), alignment: { wrapText: true, vertical: 'top' } },
    h: { font: font({ bold: true }), alignment: { horizontal: 'center', vertical: 'center', wrapText: true }, border: B, fill: { fgColor: { rgb: 'E2EFDA' } } }, g: { font: font({ bold: true }), border: B, fill: { fgColor: { rgb: 'F2F2F2' } } },
    c: { font: font(), border: B }, in: { font: font(), border: B, fill: { fgColor: { rgb: 'FFF2CC' } } }, off: { font: font(), border: B, fill: { fgColor: { rgb: 'D9D9D9' } } } };
  const ws = {}, merges = []; let R = 0;
  const put = (r, c, v, s, z) => { const cell = { v: v == null ? '' : v, t: typeof v === 'number' ? 'n' : 's', s }; if (z) { cell.z = z; cell.s = Object.assign({}, s, { numFmt: z }); } ws[colL(c) + (r + 1)] = cell; };
  const line = (txt, s) => { put(R, 0, txt, s); for (let c = 1; c < N; c++) put(R, c, '', s); merges.push({ s: { r: R, c: 0 }, e: { r: R, c: N - 1 } }); R++; };
  put(R, 0, 'CÔNG TY TNHH MTV CAO SU CHƯ SÊ', st.b); R++; put(R, 0, ('Nhà máy chế biến cao su ' + F.name).toLocaleUpperCase('vi-VN'), st.b); R += 2;
  line(f === 'chuse' ? 'BẢNG PHÂN TOÁN TIỀN LƯƠNG SẢN PHẨM (DỮ LIỆU CŨ)' : 'BẢNG TỔNG HỢP LƯƠNG (DỮ LIỆU CŨ)', st.t);
  line('Tháng ' + mLbl(m), { font: font({ bold: true }), alignment: { horizontal: 'center' } });
  line('Điền vào các ô nền vàng, ô xám bỏ trống. Giữ nguyên cột Mã dòng và tiêu đề cột. Cột tổng do app tự tính khi tải lên. File không có công thức.', st.i); R++;
  const hdr = ['Mã dòng', 'Nội dung', 'ĐVT'].concat(cols.map(c => c[1]), [f === 'chuse' ? 'Tổng tiền lương (app tự tính)' : 'Tổng cộng (app tự tính)']);
  hdr.forEach((h, i) => put(R, i, h, st.h)); ws['!rows'] = []; ws['!rows'][R] = { hpt: 44 }; R++;
  rows.forEach(o => {
    if (o.k === 'g') { put(R, 0, o.code, st.g); put(R, 1, o.name, st.g); for (let c = 2; c < N; c++) put(R, c, '', st.g); R++; return; }
    const v = (cur && cur.rows[o.code]) || {};
    put(R, 0, o.code, st.c); put(R, 1, o.name, st.c); put(R, 2, o.k === 'b' ? 'đ' : (f === 'chuse' ? 'Tấn' : ''), st.c);
    cols.forEach(([k, , z], i) => { const off = o.k === 'b' && k !== 'v'; put(R, 3 + i, off || v[k] == null ? null : +v[k], off ? st.off : st.in, z); });
    put(R, N - 1, '', st.off); R++;
  });
  R += 1; ws['!ref'] = 'A1:' + colL(N - 1) + R; ws['!merges'] = merges; ws['!cols'] = [{ wch: 9 }, { wch: 46 }, { wch: 6 }].concat(cols.map(() => ({ wch: 14 })), [{ wch: 16 }]);
  const meta = X.utils.aoa_to_sheet([['factory', f], ['month', m], ['form', 'du-lieu-cu-v1']]);
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Du lieu cu'); X.utils.book_append_sheet(wb, meta, '_meta'); wb.Workbook = { Sheets: [{ Hidden: 0 }, { Hidden: 1 }] };
  return wb;
}
function parseOldForm(buf, fileName) {
  const X = (window.XLSX_STYLE || window.XLSX), f = S.f, F = FAC[f], cols = OLD_COLS[f], out = { file: fileName, f, m: S.m, rows: [], fatal: '', warn: [] };
  let wb; try { wb = X.read(buf, { type: 'array' }); } catch (e) { out.fatal = 'Không đọc được file. Hãy lưu lại dưới dạng Excel (.xlsx) rồi tải lên.'; return out; }
  const meta = wb.Sheets._meta ? Object.fromEntries(X.utils.sheet_to_json(wb.Sheets._meta, { header: 1 }).map(r => [r[0], r[1]])) : {};
  if (meta.form && meta.form !== 'du-lieu-cu-v1') { out.fatal = 'Đây không phải form dữ liệu lương cũ. Tải form ở tab này rồi điền lại.'; return out; }
  if (meta.factory && meta.factory !== f) { out.fatal = `File này là form của ${FAC[meta.factory] ? FAC[meta.factory].full : meta.factory}, nhà máy đang chọn là ${F.full}.`; return out; }
  if (meta.month && meta.month !== S.m) out.warn.push(`File là form tháng ${mLbl(meta.month)}, số sẽ ghi vào tháng đang chọn ${mLbl(S.m)}.`);
  const ws = wb.Sheets['Du lieu cu'] || wb.Sheets[wb.SheetNames[0]], aoa = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
  const hr = aoa.findIndex(r => r && r.some(c => noMark(c) === 'ma dong'));
  if (hr < 0) { out.fatal = 'Không tìm thấy dòng tiêu đề có cột "Mã dòng".'; return out; }
  const head = aoa[hr].map(noMark), ci = {}; cols.forEach(([k, h]) => { ci[k] = head.indexOf(noMark(h)); });
  const miss = cols.filter(([k]) => ci[k] < 0).map(c => c[1]); if (miss.length) { out.fatal = 'Thiếu cột: ' + miss.join(', '); return out; }
  const def = Object.fromEntries(oldRows(f).filter(o => o.k !== 'g').map(o => [o.code, o]));
  for (let i = hr + 1; i < aoa.length; i++) {
    const r = aoa[i]; if (!r) continue; const code = String(r[0] == null ? '' : r[0]).trim(); if (!def[code]) continue;
    const row = { line: i + 1, code, name: def[code].name, v: {}, errs: [], warns: [] };
    cols.forEach(([k, h]) => { let n = numOf(r[ci[k]]); if (Number.isNaN(n)) { row.errs.push(`${h}: "${r[ci[k]]}" không phải số`); n = null; } if (n != null && n < 0) { row.errs.push(`${h} âm`); n = null; }
      if (def[code].k === 'b' && k !== 'v' && n) { row.warns.push(`Dòng ăn ca chỉ nhận cột tiền, bỏ qua ${h}`); n = null; } row.v[k] = n; });
    if (f === 'chuse') [['t', 'dm', 'c', 'Ngày thường'], ['lt', 'ldm', 'lc', 'Ngày lễ']].forEach(([t, dm, c, lb]) => { const v = row.v; if (v[t] != null && v[dm] != null && v[c] != null && Math.abs(v[t] * v[dm] - v[c]) > 0.05) row.warns.push(`${lb}: Công ${fc(v[c])} khác Sản lượng × Định mức = ${fc(v[t] * v[dm])}`); });
    if (cols.every(([k]) => row.v[k] == null)) continue;
    out.rows.push(row);
  }
  if (!out.rows.length) out.fatal = 'File chưa có số ở dòng nào.';
  return out;
}
function applyOld() {
  const u = S.cup; if (!u || u.fatal || !oldAllowed(S.m)) return;
  const rows = {}; u.rows.forEach(r => { if (!r.errs.length) rows[r.code] = r.v; });
  OLD[u.f] = OLD[u.f] || {}; const prev = OLD[u.f][S.m];
  OLD[u.f][S.m] = { src: 'file', file: u.file, at: Date.now(), count: (prev ? prev.count || 1 : 0) + 1, rows }; oldSave();
  toast(`Đã cập nhật dữ liệu cũ tháng ${mLbl(S.m)} (${Object.keys(rows).length} dòng)`); S.cup = null; render();
}
// số tổng của một tháng cho Bảng lũy kế: tháng có trên app lấy từ app, tháng cũ lấy từ số đã đẩy lên
function monthSum(f, m) {
  if (hasApp(m)) { const c = calc(f, m), rr = c.rows;
    if (f === 'chuse') { const A = c.pt.find(x => x.kind === 'sec' && x.stt === 'A') || {}; return { src: 'app', c: A.ct || 0, v: A.tt || 0, lc: A.cl || 0, lv: A.tl || 0, an: c.ptAn || 0 }; }
    return { src: 'app', c: sumBy(rr, x => x.CQD), v: sumBy(rr, x => x.TL), ac: sumBy(rr, x => x.an), av: sumBy(rr, x => x.at) }; }
  const o = oldGet(f, m); if (!o) return { src: 'none' };
  const rs = Object.entries(o.rows), lines = rs.filter(([k]) => k !== 'B').map(([, v]) => v), b = (o.rows.B || {});
  if (f === 'chuse') return { src: 'old', c: sumBy(lines, v => v.c), v: sumBy(lines, v => v.v), lc: sumBy(lines, v => v.lc), lv: sumBy(lines, v => v.lv), an: +b.v || 0 };
  return { src: 'old', c: sumBy(lines, v => v.c), v: sumBy(lines, v => v.v), ac: sumBy(lines, v => v.ac), av: sumBy(lines, v => v.av) };
}

function cuHTML() {
  const F = FAC[S.f], cs = S.f === 'chuse', cur = oldGet(S.f, S.m), ok = oldAllowed(S.m), u = S.cup && S.cup.f === S.f && S.cup.m === S.m ? S.cup : null, cols = OLD_COLS[S.f];
  const why = hasApp(S.m) ? `Tháng ${mLbl(S.m)} đã có số trên app nên không đẩy dữ liệu cũ. Chọn tháng từ ${mLbl(OLD_RANGE[0])} chưa có số trên app ở thanh trên.` : `Chỉ đẩy dữ liệu cũ cho các tháng ${mLbl(OLD_RANGE[0])} – ${mLbl(OLD_RANGE[1])} chưa có số trên app.`;
  const val = (k, v) => (v == null ? '' : k === 't' || k === 'lt' ? f3(v) : k === 'dm' || k === 'ldm' ? fdm(v) : k === 'c' || k === 'lc' || k === 'ac' ? fc(v) : fmt(v));
  let check = '';
  if (u) {
    const bad = u.rows.filter(r => r.errs.length), wn = u.rows.filter(r => !r.errs.length && r.warns.length);
    check = `<section class="card"><div class="card-h"><h3>Kiểm tra file ${esc(u.file)}</h3><div class="toolbar"><button class="btn" data-cu="cancel">Bỏ file</button><button class="btn primary" data-cu="apply"${u.fatal || !ok ? ' disabled' : ''}>${cur ? 'Ghi đè' : 'Cập nhật vào'} tháng ${mLbl(S.m)}</button></div></div>
      ${u.fatal ? `<div class="banner bad">${esc(u.fatal)}</div>` : `${u.warn.map(w => `<div class="banner warn" style="margin-bottom:8px">${esc(w)}</div>`).join('')}
      ${cur ? `<div class="banner warn" style="margin-bottom:8px">Tháng ${mLbl(S.m)} đã có file <b>${esc(cur.file)}</b>. Bấm Ghi đè thì toàn bộ số của tháng này được thay bằng file mới.</div>` : ''}
      <div class="kpis" style="margin-bottom:10px"><div class="kpi"><div class="s">Dòng có số</div><div class="v">${u.rows.length}</div></div><div class="kpi"><div class="s">Lỗi, sẽ bỏ qua</div><div class="v${bad.length ? ' bad' : ''}">${bad.length}</div></div><div class="kpi"><div class="s">Cảnh báo</div><div class="v${wn.length ? ' warnc' : ''}">${wn.length}</div></div><div class="kpi"><div class="s">${cs ? 'Tổng tiền lương' : 'Tổng cộng'}</div><div class="v">${fmt(sumBy(u.rows.filter(r => !r.errs.length && r.code !== 'B'), r => oldTotal(S.f, r.v)) + (cs ? 0 : 0))}</div></div></div>
      <div class="scroll tall"><table class="th-t sticky"><thead><tr><th>Mã</th><th>Nội dung</th>${cols.map(c => `<th class="r">${esc(c[1])}</th>`).join('')}<th class="r">Tổng</th><th>Kiểm tra</th></tr></thead><tbody>
      ${u.rows.map(r => `<tr class="${r.errs.length ? 'bad' : r.warns.length ? 'wn' : ''}"><td class="mono">${esc(r.code)}</td><td>${esc(r.name)}</td>${cols.map(([k]) => `<td class="r">${val(k, r.v[k])}</td>`).join('')}<td class="r b">${fmt(oldTotal(S.f, r.v))}</td><td class="msg ${r.errs.length ? 'err' : r.warns.length ? 'warn' : ''}">${r.errs.length || r.warns.length ? esc(r.errs.concat(r.warns).join('; ')) : '<span class="okc">Hợp lệ</span>'}</td></tr>`).join('')}
      </tbody></table></div>`}</section>`;
  }
  const rows = oldRows(S.f);
  const tbody = rows.map(o => { if (o.k === 'g') return `<tr class="grp-top"><td class="b">${esc(o.code)}</td><td class="b" colspan="${cols.length + 2}">${esc(o.name)}</td></tr>`;
    const v = (cur && cur.rows[o.code]) || {}; return `<tr><td class="mono small">${esc(o.code)}</td><td>${esc(o.name)}</td>${cols.map(([k]) => `<td class="r">${val(k, v[k])}</td>`).join('')}<td class="r b">${cur ? fmt(oldTotal(S.f, v)) : ''}</td></tr>`; }).join('');
  const ms = monthSum(S.f, S.m);
  return `
  <div class="pane-head"><div><h2>Dữ liệu lương các tháng trước</h2>
    <p>Đẩy số tổng của các tháng chưa có trên app (${mLbl(OLD_RANGE[0])} – ${mLbl(OLD_RANGE[1])}) để Bảng lũy kế có đủ các tháng. ${cs ? 'Form theo Bảng phân toán: mỗi dòng điền Sản lượng, Định mức, Công, Tiền của ngày thường và ngày lễ; dòng B điền tiền ăn ca.' : 'Form theo Bảng tổng hợp: mỗi đầu mục điền Lương (công, thành tiền) và Tiền ăn ca (công, thành tiền).'} Cột tổng app tự tính.</p></div>
    <div class="toolbar"><button class="btn" data-tab="luong">Xem Báo cáo lương</button></div></div>
  ${ok ? '' : `<div class="banner warn">${esc(why)}</div>`}
  <div class="grid2 th-pair">
    <section class="card"><div class="card-h"><h3>Tải form tháng ${mLbl(S.m)} · ${esc(F.full)}</h3></div>
      <div class="th-cols" style="margin-bottom:12px"><span class="chip">Mã dòng</span><span class="chip">Nội dung</span>${cols.map(c => `<span class="chip fill">${esc(c[1])}</span>`).join('')}<span class="chip">${cs ? 'Tổng tiền lương' : 'Tổng cộng'} · app tự tính</span></div>
      <p class="small muted" style="margin-bottom:10px">File chỉ có giá trị, không có công thức. Mỗi tháng một file, lần tải sau ghi đè toàn bộ lần trước.</p>
      <div class="toolbar"><span class="grow"></span><button class="btn primary" data-cu="dl"${ok ? '' : ' disabled'}>↓ Tải form Excel</button></div></section>
    <section class="card th-up"><div class="card-h"><h3>Tải file đã điền lên</h3><span class="small muted">Đổi tháng ở ô Tháng trên thanh trên cùng</span></div>
      <label class="th-drop" id="cu-drop" for="cu-file"${ok ? '' : ' style="opacity:.5;pointer-events:none"'}><span class="chip info" style="font-size:13px">Tháng ${mLbl(S.m)} · ${esc(F.full)}</span><b>Kéo thả file .xlsx vào đây hoặc bấm để chọn file</b><span class="small muted">Số chỉ cập nhật sau khi bấm Cập nhật ở bước kiểm tra${cur ? '; file mới sẽ ghi đè toàn bộ lần tải trước' : ''}.</span></label>
      <input type="file" id="cu-file" accept=".xlsx,.xls" hidden>
      <table class="th-t" style="margin-top:12px"><thead><tr><th>Tháng</th><th>Trạng thái</th><th class="r">Số lần tải</th><th>Lần tải gần nhất</th></tr></thead><tbody>
        <tr><td class="b">${mLbl(S.m)}</td><td>${hasApp(S.m) ? '<span class="chip ok">Đã có trên app</span>' : cur ? '<span class="chip ok">Đã tải file</span>' : '<span class="chip">Chưa có file</span>'}</td><td class="r mono">${cur ? cur.count || 1 : 0}</td><td>${cur ? `${esc(new Date(cur.at).toLocaleString('vi-VN'))}<div class="small muted">${esc(cur.file)}</div>` : '<span class="muted">—</span>'}</td></tr>
      </tbody></table></section>
  </div>
  ${check}
  <section class="card flush"><div class="card-h"><div><h3>Số đang lưu tháng ${mLbl(S.m)}</h3>
    <div class="th-src small" style="margin-top:4px">${hasApp(S.m) ? '<span class="chip ok">Lấy từ app</span><span class="muted">Tháng này dùng số của app, xem chi tiết ở Báo cáo lương</span>' : cur ? `<span class="chip ok">Tải lên từ file</span><span class="muted">${esc(cur.file)}</span><button class="lnk" data-cu="reset">Xóa số đã tải lên</button>` : '<span class="chip">Chưa có</span>'}</div></div></div>
    ${ms.src !== 'none' ? `<div style="padding:0 14px 12px"><div class="kpis">${cs ? `<div class="kpi"><div class="s">Ngày thường · công</div><div class="v">${fc(ms.c)}</div></div><div class="kpi"><div class="s">Ngày thường · tiền</div><div class="v">${fmt(ms.v)}</div></div><div class="kpi"><div class="s">Ngày lễ · tiền</div><div class="v">${fmt(ms.lv)}</div></div><div class="kpi"><div class="s">Tổng tiền lương</div><div class="v">${fmt(ms.v + ms.lv)}</div></div>`
      : `<div class="kpi"><div class="s">Lương · công</div><div class="v">${fc(ms.c)}</div></div><div class="kpi"><div class="s">Lương · thành tiền</div><div class="v">${fmt(ms.v)}</div></div><div class="kpi"><div class="s">Tiền ăn ca</div><div class="v">${fmt(ms.av)}</div></div><div class="kpi"><div class="s">Tổng cộng</div><div class="v">${fmt(ms.v + ms.av)}</div></div>`}</div></div>` : ''}
    ${hasApp(S.m) ? '' : `<div class="scroll tall"><table class="th-t sticky"><thead><tr><th>Mã</th><th>Nội dung</th>${cols.map(c => `<th class="r">${esc(c[1])}</th>`).join('')}<th class="r">${cs ? 'Tổng tiền lương' : 'Tổng cộng'}</th></tr></thead><tbody>${tbody}</tbody></table></div>`}
  </section>`;
}
function cuAfter() {
  const fi = $('#cu-file'), dz = $('#cu-drop');
  const read = file => { if (!file || !oldAllowed(S.m)) return; if (!/\.xlsx?$/i.test(file.name)) { toast('Chỉ nhận file Excel .xlsx', 'bad'); return; } const r = new FileReader(); r.onload = () => { S.cup = parseOldForm(new Uint8Array(r.result), file.name); render(); }; r.readAsArrayBuffer(file); };
  fi.addEventListener('change', () => { read(fi.files[0]); fi.value = ''; });
  ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.remove('drag'); }));
  dz.addEventListener('drop', e => read(e.dataTransfer.files[0]));
  document.querySelectorAll('[data-cu]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.cu;
    if (a === 'dl' && oldAllowed(S.m)) { const name = `du-lieu-luong-cu-${S.f === 'chuse' ? 'chu-se' : 'thanh-cong'}-${S.m.slice(5)}-${S.m.slice(0, 4)}.xlsx`; (window.XLSX_STYLE || window.XLSX).writeFile(buildOldForm(S.f, S.m), name); toast('Đã tải ' + name); }
    if (a === 'cancel') { S.cup = null; render(); }
    if (a === 'apply') applyOld();
    if (a === 'reset' && confirm(`Xóa dữ liệu cũ đã tải lên của tháng ${mLbl(S.m)}?`)) { delete OLD[S.f][S.m]; oldSave(); render(); toast('Đã xóa dữ liệu cũ tháng ' + mLbl(S.m)); }
  }));
}

/* ---------- 11. gắn vào app: 3 phân hệ, đăng ký sau cùng nên đánh số tiếp sau các phân hệ đang có ---------- */
const S = { ptOpen: new Set(), ptCol: new Set(), get f() { return CUR(); }, get m() { return App.pid; }, tab: 'luong', g: '', q: '', view: 'luong', col: new Set(), slip: null, up: null, cup: null, job: null, htp: 'n', tm: 'm', thq: '' };
const render = () => App.render();
const KEYS = { thuho: 'luong_kt', cu: 'luong_cu', luong: 'luong_bc' };
function go(tab) { closeSlip(); App.cur = KEYS[tab] || tab; App.render(); window.scrollTo(0, 0); }
function setMonth(m) { if (!ALL_MONTHS.includes(m)) return; App.pid = m; S.up = null; S.cup = null; App.render(); }
document.addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t && KEYS[t.dataset.tab]) go(t.dataset.tab); });
const ROLES = ROLES_ALL, ROLES_BC = ROLES_ALL.concat(...Object.values(SCOPE()).map(Object.keys));
const wrap = (tab, html) => { S.tab = tab; refreshCtx(); loadStores(); try { return `<div class="pl-root">${html()}</div>`; } catch (e) { console.error(e); return `<div class="banner bad">Lỗi hiển thị phân hệ lương: ${esc(e.message)}</div>`; } };
App.register({ key: 'luong_kt', title: 'Các khoản khấu trừ qua lương', short: 'Khấu trừ', roles: ROLES, noStatus: true, render() { return wrap('thuho', thuHoHTML); }, after() { thuHoAfter(); } });
App.register({ key: 'luong_cu', title: 'Dữ liệu lương các tháng trước', short: 'Dữ liệu cũ', roles: ROLES, noStatus: true, render() { return wrap('cu', cuHTML); }, after() { cuAfter(); } });
App.register({ key: 'luong_bc', title: 'Báo cáo lương', short: 'Lương', roles: [...new Set(ROLES_BC)], noStatus: true, render() { return wrap('luong', luongHTML); }, after() { luongAfter(); if (S.slip) openSlip(S.slip); } });

})();

/* Lớp lưu trữ: IndexedDB + bộ đệm trong bộ nhớ để đọc đồng bộ.
   Mọi thay đổi đi qua DB.put/DB.del → ghi IndexedDB và nhật ký audit_logs. */
(function (root) {
  'use strict';
  const STORES = [
    'meta', 'attendance_codes', 'teams', 'employees', 'vehicles', 'drivers', 'regions', 'areas', 'periods',
    'latex_trips', 'qk_days', 'drc_days', 'factory_shifts', 'dd_shifts', 'ck_shifts', 'ct_shifts', 'cu_shifts', 'xe_shifts', 'tdd_shifts', 'tcn_shifts', 'tgc_shifts', 'ttp_shifts', 'tsv_shifts', 'tsx_shifts', 'tdc_shifts', 'tgt_shifts', 'tsc_shifts', 'vt_shifts', 'crew_groups', 'crew_sl', 'rates', 'fg_slips', 'finished_goods', 'attendance', 'audit_logs',
    // phân hệ lương: số khấu trừ qua lương / lương khác / thuế TNCN và dữ liệu lương các tháng trước tải lên từ form Excel (id = tháng)
    'luong_khautru', 'luong_cu',
  ];
  const VERSION = 18;
  let idb = null, name = 'nhaplieu-chuse', persistent = true;
  const cache = {};
  let version = 0;
  const listeners = [];
  let actor = { role: 'system', user: '' };

  function req2p(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  function txDone(tx) { return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); }

  // Mở kết nối. Safari / trình duyệt nhúng trên iPhone hay tự đóng kết nối khi app chạy nền
  // ("The database connection is closing") → đánh dấu mất kết nối để lần ghi sau tự mở lại.
  function connect() {
    return new Promise((res, rej) => {
      const r = root.indexedDB.open(name, VERSION);
      r.onupgradeneeded = () => { const db = r.result; STORES.forEach(s => { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' }); }); };
      r.onsuccess = () => {
        const db = r.result;
        db.onclose = () => { if (idb === db) idb = null; };
        db.onversionchange = () => { db.close(); if (idb === db) idb = null; };
        res(db);
      };
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('blocked'));
    });
  }
  // Ghi một giao dịch; kết nối đã bị đóng thì mở lại và ghi lại một lần (ghi put/delete nên lặp lại không sai dữ liệu)
  async function runTx(stores, fill) {
    for (let i = 0; ; i++) {
      try {
        if (!idb) idb = await connect();
        const tx = idb.transaction(stores, 'readwrite');
        fill(tx);
        await txDone(tx);
        return;
      } catch (e) {
        if (i >= 2) throw e;
        try { if (idb) idb.close(); } catch (_) { /* đã đóng */ }
        idb = null;
      }
    }
  }

  async function open(dbName) {
    name = dbName || name;
    STORES.forEach(s => { cache[s] = new Map(); });
    try {
      if (!root.indexedDB) throw new Error('no idb');
      idb = await connect();
      const tx = idb.transaction(STORES, 'readonly');
      await Promise.all(STORES.map(async s => { (await req2p(tx.objectStore(s).getAll())).forEach(x => cache[s].set(x.id, x)); }));
      persistent = true;
    } catch (e) {
      idb = null; persistent = false;
    }
    version++;
    return { persistent, empty: !cache.meta.get('seed') };
  }
  function close() { if (idb) idb.close(); idb = null; persistent = false; }

  const clone = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const all = s => Array.from(cache[s].values());
  const get = (s, id) => cache[s].get(id);
  function snapshot() { const D = {}; STORES.forEach(s => { D[s] = all(s); }); return D; }

  let auditSeq = 0;
  function auditRec(store, id, action, before, after) {
    const ts = new Date().toISOString();
    return { id: `${ts}-${(++auditSeq).toString(36)}-${Math.random().toString(36).slice(2, 6)}`, ts, role: actor.role, user: actor.user, store, key: id, action, before: before || null, after: after || null };
  }

  async function write(ops, opts = {}) {
    // ops: [{store, value} | {store, del: id}]
    const audits = [];
    ops.forEach(o => {
      if (o.del != null) {
        const before = cache[o.store].get(o.del);
        cache[o.store].delete(o.del);
        if (!opts.noAudit && o.store !== 'audit_logs') audits.push(auditRec(o.store, o.del, 'delete', clone(before), null));
      } else {
        const v = clone(o.value);
        const before = cache[o.store].get(v.id);
        cache[o.store].set(v.id, v);
        if (!opts.noAudit && o.store !== 'audit_logs') audits.push(auditRec(o.store, v.id, before ? 'update' : 'create', clone(before), v));
      }
    });
    audits.forEach(a => cache.audit_logs.set(a.id, a));
    version++;
    if (persistent) {
      const stores = [...new Set(ops.map(o => o.store).concat(audits.length ? ['audit_logs'] : []))];
      const vals = ops.map(o => (o.del != null ? null : clone(cache[o.store].get(o.value.id))));
      await runTx(stores, tx => {
        ops.forEach((o, i) => { const st = tx.objectStore(o.store); if (o.del != null) st.delete(o.del); else st.put(vals[i]); });
        audits.forEach(a => tx.objectStore('audit_logs').put(a));
      });
    }
    listeners.forEach(f => f());
  }
  const put = (store, value, opts) => write([{ store, value }], opts);
  const del = (store, id, opts) => write([{ store, del: id }], opts);

  async function clearAll() {
    STORES.forEach(s => cache[s].clear());
    if (persistent) await runTx(STORES, tx => STORES.forEach(s => tx.objectStore(s).clear()));
    version++;
  }
  async function load(data, opts = {}) {
    // data: { store: [records] } — ghi đè toàn bộ
    await clearAll();
    const ops = [];
    STORES.forEach(s => (data[s] || []).forEach(v => ops.push({ store: s, value: v })));
    ops.forEach(o => cache[o.store].set(o.value.id, clone(o.value)));
    if (persistent) await runTx(STORES, tx => ops.forEach(o => tx.objectStore(o.store).put(clone(o.value))));
    version++;
    if (!opts.silent) listeners.forEach(f => f());
  }
  function exportJSON() {
    return { app: 'nhaplieu-chuse', format: 1, exportedAt: new Date().toISOString(), data: snapshot() };
  }
  async function importJSON(obj) {
    if (!obj || obj.app !== 'nhaplieu-chuse' || !obj.data) throw new Error('File không phải bản sao lưu của ứng dụng này');
    const bad = Object.keys(obj.data).filter(k => !STORES.includes(k));
    if (bad.length) throw new Error('Bản sao lưu có bảng lạ: ' + bad.join(', '));
    await load(obj.data);
  }
  async function deleteDatabase(dbName) {
    close();
    if (!root.indexedDB) return;
    await new Promise(res => { const r = root.indexedDB.deleteDatabase(dbName || name); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  }

  root.DB = {
    STORES, open, close, all, get, put, del, write, load, clearAll, snapshot, exportJSON, importJSON, deleteDatabase,
    onChange: f => listeners.push(f), setActor: a => { actor = a; },
    get version() { return version; }, get persistent() { return persistent; }, get name() { return name; },
  };
})(typeof window !== 'undefined' ? window : globalThis);

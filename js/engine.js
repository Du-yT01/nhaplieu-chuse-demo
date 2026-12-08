/* Lớp nghiệp vụ thuần — không đụng DOM hay IndexedDB. Ứng dụng chỉ thu thập dữ liệu đầu vào, KHÔNG tính lương.
   Đầu vào: D = { tên store: [bản ghi] }. */
(function (root) {
  'use strict';

  // Nhà máy đang chọn: Thành Công bật các quy tắc riêng (khai báo trong js/factories.js)
  const FAC = (root.Factories && root.Factories.cur) || {};
  // Giới tính nhân viên (Danh mục › Nhân viên)
  const GENDERS = { nam: 'Nam', nu: 'Nữ' };
  const DEPTS = { CKCD: 'Công nhân CKCĐTN', CB: 'Công nhân chế biến', LX: 'Công nhân lái xe mủ', QL: 'Gián tiếp, phụ trợ' };

  /* ---------- giao nhận mủ ---------- */
  const TRIP_STATUS = { cho_xn: 'Chờ nhà máy', da_xn: 'Đã xác nhận' };
  // 5 loại mủ nguyên liệu như biên bản giao nhận: nước, tạp/chén, đông khối, dây, NL (ngoại lệ) — mỗi loại DRC khác nhau
  // Thành Công (water2): mủ nước tách loại 1 (n — số mủ nước cũ là loại 1) và loại 2 (n2), mỗi loại DRC riêng
  const W2 = !!FAC.water2;
  const KG_KEYS = W2 ? ['n', 'n2', 't', 'dk', 'd', 'nl'] : ['n', 't', 'dk', 'd', 'nl'];
  const KG_LABEL = { n: W2 ? 'Nước loại 1' : 'Nước', n2: 'Nước loại 2', t: 'Tạp/chén', dk: 'Đông khối', d: 'Dây', nl: 'NL' };
  const TD_KEYS = ['t', 'dk', 'd', 'nl'];
  // Các loại mủ nước (cộng lại khi nói "mủ nước")
  const NUOC_KEYS = KG_KEYS.filter(k => !TD_KEYS.includes(k));

  /* ---------- chấm công theo cột: các bộ phận ----------
     Mỗi bản ghi = một ngày × một cột (các chiều trong dims) × danh sách người kèm công.
     opts: [giá trị, nhãn, (chiều phụ thuộc), (nhãn ngắn)]
     Cột theo mẫu "LƯƠNG NHÀ MÁY CHẾ BIẾN CAO SU.xlsx" (20/10/2026): mỗi bộ phận một sheet, mỗi ngày các cột loại mủ × khai thác / thu mua. */
  // Tổ đánh đông, CKCĐ + NT, chà thùng, xe nâng, cán ủ: cùng 3 cột loại mủ — Mủ SVR3L + 10, Mủ SVR10, RSS
  const MU3 = [['3L', 'Mủ SVR3L + 10'], ['10', 'Mủ SVR10'], ['RSS', 'RSS']];
  // Mã cột cũ (khai thác / thu mua, theo việc…) → 3 cột mới
  const mu3Of = code => (/RSS/i.test(code || '') ? 'RSS' : /(^|_)(3L|nuoc|ngay)($|_)/.test(code || '') || ['nuoc', 'cty', 'ngay'].includes(code) ? '3L' : '10');
  const DD_SOURCES = { nuoc: 'Mủ SVR3L + 10', tap: 'Mủ SVR10', rss: 'RSS' };
  // Chế biến (trước là "Nhà máy"): 3 dây chuyền — 2 tấn (Mủ SVR3L + 10), 1,5 tấn (Mủ SVR10 khai thác / thu mua, Ngoại lệ), Khác (RSS).
  // Mỗi cột nhập công từng người và sản lượng ngày; cán ủ ở phân hệ riêng
  const NM_LINES = [['DC2', 'Dây chuyền 2 tấn', null, 'DC 2 tấn'], ['DC15', 'Dây chuyền 1,5 tấn', null, 'DC 1,5 tấn'], ['KHAC', 'Khác', null, 'Khác']];
  const NM_LOAI = [
    ['3L', 'Mủ SVR3L + 10', 'DC2', 'SVR3L + 10'],
    ['10_KT', 'Mủ SVR10 khai thác', 'DC15', 'SVR10 khai thác'], ['10_TM', 'Mủ SVR10 thu mua', 'DC15', 'SVR10 thu mua'], ['NL', 'Ngoại lệ', 'DC15', 'Ngoại lệ'],
    ['RSS', 'RSS', 'KHAC', 'RSS'],
  ];
  // Mã loại mủ cũ → [dây chuyền, loại mới] (dữ liệu nhập trước khi đổi danh sách); cán ủ cũ → dây chuyền CANU rồi chuyển sang phân hệ Cán ủ
  const NM_LOAI_OLD = {
    '3L_KT': ['DC2', '3L'], '3L_TM': ['DC2', '3L'], KHAC: ['KHAC', 'RSS'],
    '3L_CTY': ['DC2', '3L'], '10_NUOC': ['DC2', '3L'], '10_CTY': ['DC2', '3L'], '3L_GC': ['DC2', '3L'], '10_GC': ['DC2', '3L'],
    '15_3L_CTY': ['DC15', '10_KT'], '15_3L_TM': ['DC15', '10_TM'], '15_CTY': ['DC15', '10_KT'], '15_IAL': ['DC15', '10_KT'], '15_TM': ['DC15', '10_TM'], '15_RALO': ['DC15', '10_TM'],
    RL_CTY: ['DC15', '10_KT'], RL_IAL: ['DC15', '10_KT'], RL_TM: ['DC15', '10_TM'],
    '15_CANU': ['CANU', 'CANU_10'], CU_CTY: ['CANU', 'CANU_10'], CU_IAL: ['CANU', 'CANU_10'], CU_TM: ['CANU', 'CANU_10'], CANU_KT: ['CANU', 'CANU_10'], CANU_TM: ['CANU', 'CANU_10'],
  };
  // Nhóm làm việc chế biến (tổ N1, N2, N3 trong danh mục) — Cán ủ chia cột theo các nhóm này
  const CU_GROUPS = ['N1', 'N2', 'N3'];
  // Cán ủ: mỗi nhóm chấm công riêng cho 3 đơn vị nguyên liệu — Chư Sê (khai thác), Thu mua, Ia Lâu; dữ liệu trước đây (chưa chia đơn vị) vào Chư Sê
  const CU_DV = [['CS', 'Chư Sê'], ['TM', 'Thu mua'], ['IAL', 'Ia Lâu']];
  const CREWS = {
    dd: {
      store: 'dd_shifts', module: 'dongdong', title: 'Tổ đánh đông', unit: 'công', noTotal: true, autoQk: true,
      dims: [{ k: 'source', label: 'Mủ', opts: Object.entries(DD_SOURCES).map(([k, l]) => [k, l]), chip: true }],
      sum: ['source'],
    },
    // Công nhân CKCĐ + NT (cơ khí – cấp điện – nước thải)
    ck: {
      store: 'ck_shifts', module: 'ckcd', title: 'CKCĐ + NT', unit: 'công', sl: true, autoSl: true,
      dims: [{ k: 'loai', label: 'Loại mủ', opts: MU3 }],
      sum: ['loai'],
    },
    nm: {
      store: 'factory_shifts', module: 'nhamay', title: 'Chế biến', unit: 'công', sl: true, autoSl: true, noTotal: true,
      dims: [{ k: 'line', label: 'Dây chuyền', opts: NM_LINES, chip: true }, { k: 'loai', label: 'Loại mủ', opts: NM_LOAI, dep: 'line' }],
      sum: ['line', 'loai'],
    },
    // Chà thùng (vệ sinh thùng): không nhập sản lượng ở đây
    ct: {
      store: 'ct_shifts', module: 'chathung', title: 'Chà thùng', unit: 'công', sl: true, autoSl: true,
      dims: [{ k: 'loai', label: 'Loại mủ', opts: MU3 }],
      sum: ['loai'],
    },
    // Cán ủ (sheet CÁN Ủ): mỗi ngày mỗi nhóm N1 / N2 / N3 ba cột đơn vị Chư Sê / Thu mua / Ia Lâu, nhóm nào chấm công và nhập sản lượng (tấn) của cột nhóm đó;
    // người thuộc nhóm theo nhóm tháng của Chế biến (groups: 'nm' — cột NHÓM của sheet CÁN Ủ trùng nhóm Chế biến), chỉ chấm vào cột nhóm mình
    cu: {
      store: 'cu_shifts', module: 'canu', title: 'Cán ủ', unit: 'công', sl: true, groups: 'nm', groupDim: 'nhom',
      dims: [{ k: 'nhom', label: 'Nhóm', opts: CU_GROUPS.map(g => [g, 'Nhóm ' + g, null, g]), chip: true },
        { k: 'dv', label: 'Đơn vị', dep: 'nhom', opts: CU_GROUPS.flatMap(g => CU_DV.map(([v, l]) => [v, l, g, l])) }],
      sum: ['nhom', 'dv'],
    },
    // Xe nâng: 3 vùng (việc) × thành phẩm, sản lượng (tấn) nhập theo ngày
    // monthSl: cột nhập sản lượng một lần cuối tháng (lái máy phục vụ xuất hàng), không lấy theo ngày
    xe: {
      store: 'xe_shifts', module: 'xenang', title: 'Xe nâng', unit: 'công', sl: true, autoSl: true, monthSl: ['XUAT|H_3L', 'XUAT|H_10'],
      dims: [
        { k: 'viec', label: 'Vùng', chip: true, opts: [['PALLET', 'Xe nâng', null, 'Xe nâng'], ['XUCLAT', 'Xe xúc lật cán ủ', null, 'Xúc lật cán ủ'], ['XUAT', 'Lái máy phục vụ xuất hàng', null, 'Xuất hàng']] },
        { k: 'loai', label: 'Thành phẩm', dep: 'viec', opts: [
          ['P_3L', 'Mủ SVR3L + 10', 'PALLET'], ['X_10', 'Mủ SVR10', 'XUCLAT'], ['H_3L', 'Mủ SVR3L + 10', 'XUAT'], ['H_10', 'Mủ SVR10', 'XUAT'],
        ] },
      ],
      sum: ['viec', 'loai'],
    },
    // NM Thành Công — Tổ sản xuất: đánh đông – cán, gia công nhiệt, thành phẩm, PX SVR10-20 chấm chung một phân hệ, mỗi tổ một cột Công
    // (hàng phân vùng theo tổ, không chia loại mủ). Người thuộc tổ theo danh mục nhân viên (groups: 'team'), chỉ chấm ở cột tổ mình; mỗi tổ một tổ trưởng
    tsc: { store: 'tsc_shifts', module: 'tc_sx', title: 'Tổ sản xuất', unit: 'công', groups: 'team', groupDim: 'to',
      dims: [
        { k: 'to', label: 'Tổ', chip: true, opts: [['DD', 'Đánh đông – cán', null, 'Đánh đông – cán'], ['GCN', 'Gia công nhiệt', null, 'Gia công nhiệt'], ['TP', 'Thành phẩm', null, 'Thành phẩm'], ['S10', 'PX SVR10-20', null, 'PX SVR10-20']] },
        { k: 'loai', label: 'Cột', dep: 'to', opts: ['DD', 'GCN', 'TP', 'S10'].map(t => ['cong', 'Công', t]) },
      ],
      sum: ['to', 'loai'] },
    // NM Thành Công — Giao nhận vật tư: lái xe chở mủ ngày chạy vật tư (không có phiếu giao nhận) — một cột Công, vào Chấm công của lái xe
    // (bảng lương: cột "Lương vận chuyển vật tư · Công")
    // time: công thời gian (+), không phải công sản phẩm; noSangTrip: ngày lái xe đã có phiếu giao nhận mủ thì công vật tư không được ăn ca sáng
    vt: { store: 'vt_shifts', module: 'tc_vt', title: 'Giao nhận vật tư', unit: 'công', time: true, noSangTrip: true,
      dims: [{ k: 'loai', label: 'Cột', opts: [['cong', 'Công']] }], sum: ['loai'] },
  };
  // Dữ liệu chấm công Thành Công các bản trước → Tổ sản xuất (khi mở ứng dụng): tổ đánh đông (tdd), tổ cán (tcn), đánh đông – cán (tdc) → cột Công tổ DD;
  // gia công nhiệt (tgc), thành phẩm (ttp), PX SVR10-20 (tsv), GCN – TP – SVR10-20 (tgt) → cột Công của tổ; Tổ sản xuất chung cũ (tsx) → theo tổ của từng người
  const TC_OLD_STORES = ['tdd_shifts', 'tcn_shifts', 'tsx_shifts', 'tgc_shifts', 'ttp_shifts', 'tsv_shifts', 'tdc_shifts', 'tgt_shifts'];
  // Cột xe nâng cũ (theo việc trước đây, hoặc 3 cột loại mủ) → [vùng, thành phẩm]
  const xeOf = code => ({ P_3L: ['PALLET', 'P_3L'], P_10: ['PALLET', 'P_3L'], X_KT: ['XUCLAT', 'X_10'], X_TM: ['XUCLAT', 'X_10'], X_10: ['XUCLAT', 'X_10'], H_3L: ['XUAT', 'H_3L'], H_10: ['XUAT', 'H_10'], '3L': ['PALLET', 'P_3L'], '10': ['XUCLAT', 'X_10'] }[code] || ['XUAT', 'H_10']);
  // Lựa chọn của một chiều (lọc theo chiều phụ thuộc nếu có)
  const crewOpts = (kind, k, rec = {}) => { const d = CREWS[kind].dims.find(x => x.k === k); return d.opts.filter(o => !d.dep || o[2] === rec[d.dep]); };
  // Mọi cột theo thứ tự danh mục, khóa "giá trị chiều 1|giá trị chiều 2" (như crewKey theo C.sum)
  const crewCombos = kind => { const C = CREWS[kind]; let cs = [[]]; C.sum.forEach(k => { const d = C.dims.find(x => x.k === k); cs = cs.flatMap(pre => d.opts.filter(o => !d.dep || o[2] === pre[C.sum.indexOf(d.dep)]).map(o => pre.concat(o[0]))); }); return cs.map(a => a.join('|')); };
  const crewLabel = (kind, k, v, short) => { const o = CREWS[kind].dims.find(x => x.k === k).opts.find(x => x[0] === v); return o ? (short && o[3]) || o[1] : v; };
  const crewKey = (kind, s, dims = CREWS[kind].sum) => dims.map(k => s[k]).join('|');
  const crewName = (kind, s, dims = CREWS[kind].dims.map(d => d.k)) => dims.map(k => crewLabel(kind, k, s[k], true)).join(' · ');

  /* ---------- nhập kho thành phẩm ---------- */
  // Sản lượng tháng nhập tay ngoài lưới quy cách (tấn)
  const FG_FIELDS = [
    { key: 'LAI_MAY', label: 'Mủ qua lái máy', group: 'pack' },
    { key: 'CHUYEN_PALLET', label: 'Chuyển pallet lên kho Cty', group: 'pack' },
    { key: 'LE_SVR3L', label: 'SVR3L', group: 'le' },
    { key: 'LE_V10_NUOC', label: 'SVR10 từ mủ nước', group: 'le' },
    { key: 'LE_V10_TM', label: 'SVR10 thu mua', group: 'le' },
    { key: 'LE_MU_NUOC', label: 'Mủ nước (xuống, vận chuyển)', group: 'le' },
    { key: 'LE_DONG_TAP', label: 'Đông tạp + dây', group: 'le' },
    { key: 'LE_CANU_TM', label: 'Thu mua qua cán ủ', group: 'le' },
  ];
  // Lưới giấy đề nghị nhập kho: vùng × quy cách đóng gói × chủng loại (tấn)
  // Thành Công nhập thêm mủ gia công (đơn vị Gia công trên phiếu ngày) và bành RSS3 111,11kg; không có hàng pallet sắt
  const FG_TC = FAC.fg === 'tc';
  // Thành Công không có mủ Ia Lâu
  const FG_ZONES = FG_TC ? { cty: 'Mủ Công ty', tm: 'Mủ thu mua chế biến', gc: 'Mủ gia công' } : { cty: 'Mủ Công ty', tm: 'Mủ thu mua chế biến', ial: 'Mủ Ia Lâu' };
  const FG_PACKS = [
    { id: 'roi33', label: 'Hàng rời bánh 33,333kg' }, { id: 'roi35', label: 'Hàng rời bánh 35kg' },
    { id: 'sat33', label: 'Hàng pallet sắt bánh 33,333kg', sat: true }, { id: 'go35', label: 'Hàng pallet bánh 35kg', go: true },
    { id: 'sat35', label: 'Hàng pallet sắt bánh 35kg', sat: true }, { id: 'roi111', label: 'Hàng rời bành 111,11kg' },
  ].filter(p => (FG_TC ? !p.sat : p.id !== 'roi111'));
  const FG_PRODUCTS = ['SVR3L', 'SVR5', 'SVR10', 'NL', 'RSS3'];
  const FG_PRODUCT_LABEL = { SVR3L: 'SVR3L', SVR5: 'SVR5', SVR10: 'SVR10', NL: 'Ngoại lệ', RSS3: 'RSS3' };
  // 10 dòng trên Phiếu nhập kho thành phẩm (BM 03/CBCS-QT8.0). P = pallet; pallet bánh 35kg chọn sắt hoặc gỗ.
  // kg/bánh lấy giá trị đúng: 33,333kg = 1/30 tấn (100/3), 111,11kg = 1/9 tấn — 638 bánh × 100/3 = 21,267 t (lấy 33,333 ra 21,266)
  const SLIP_ROWS = [
    { id: '3L_33', label: 'SVR3L (33,333kg)', product: 'SVR3L', pack: 'roi33', kg: 100 / 3 },
    { id: '3L_35', label: 'SVR3L (35kg)', product: 'SVR3L', pack: 'roi35', kg: 35 },
    { id: '3L_P33', label: 'SVR3L (P33,333kg)', product: 'SVR3L', pack: 'sat33', kg: 100 / 3, pallet: true },
    { id: '3L_P35', label: 'SVR3L (P35kg)', product: 'SVR3L', pack: 'sat35', kg: 35, pallet: true, canGo: true },
    { id: 'RSS_33', label: 'RSS (33,333kg)', product: 'RSS3', pack: 'roi33', kg: 100 / 3 },
    { id: 'RSS_35', label: 'RSS (35kg)', product: 'RSS3', pack: 'roi35', kg: 35 },
    { id: '10_33', label: 'SVR10 (33,333kg)', product: 'SVR10', pack: 'roi33', kg: 100 / 3 },
    { id: '10_35', label: 'SVR10 (35kg)', product: 'SVR10', pack: 'roi35', kg: 35 },
    { id: '10_P35', label: 'SVR10 (P35kg)', product: 'SVR10', pack: 'sat35', kg: 35, pallet: true, canGo: true },
    { id: 'NL', label: 'Ngoại lệ', product: 'NL', pack: 'roi35', kg: 35 },
  ];
  // Phiếu nhập kho Thành Công: thêm SVR5, RSS ghi rõ RSS3 và thêm bành 111,11kg; bỏ hàng pallet sắt (hàng pallet 35kg chỉ còn pallet gỗ)
  if (FG_TC) SLIP_ROWS.splice(0, SLIP_ROWS.length,
    { id: '3L_33', label: 'SVR3L (33,333kg)', product: 'SVR3L', pack: 'roi33', kg: 100 / 3 },
    { id: '3L_35', label: 'SVR3L (35kg)', product: 'SVR3L', pack: 'roi35', kg: 35 },
    { id: '3L_G35', label: 'SVR3L (pallet gỗ 35kg)', product: 'SVR3L', pack: 'go35', kg: 35 },
    { id: '5_33', label: 'SVR5 (33,333kg)', product: 'SVR5', pack: 'roi33', kg: 100 / 3 },
    { id: '5_35', label: 'SVR5 (35kg)', product: 'SVR5', pack: 'roi35', kg: 35 },
    { id: 'RSS_33', label: 'RSS3 (33,333kg)', product: 'RSS3', pack: 'roi33', kg: 100 / 3 },
    { id: 'RSS_35', label: 'RSS3 (35kg)', product: 'RSS3', pack: 'roi35', kg: 35 },
    { id: 'RSS_111', label: 'RSS3 (bành 111,11kg)', product: 'RSS3', pack: 'roi111', kg: 1000 / 9 },
    { id: '10_33', label: 'SVR10 (33,333kg)', product: 'SVR10', pack: 'roi33', kg: 100 / 3 },
    { id: '10_35', label: 'SVR10 (35kg)', product: 'SVR10', pack: 'roi35', kg: 35 },
    { id: '10_G35', label: 'SVR10 (pallet gỗ 35kg)', product: 'SVR10', pack: 'go35', kg: 35 },
    { id: 'NL', label: 'Ngoại lệ', product: 'NL', pack: 'roi35', kg: 35 });
  const SLIP_LINES = { DC2: 'Dây chuyền 2 tấn · mủ nước', DC15: 'Dây chuyền 1,5 tấn · đông tạp', RSS: 'Dây chuyền mủ tờ (RSS)' };
  // Đơn vị trên phiếu nhập kho (BM 03): mủ Công ty mang tên nhà máy đang chọn (Chư Sê / Thành Công), Ia Lâu, Thu mua
  const FAC_NAME = root.Factories ? root.Factories.cur.name : 'Chư Sê';
  const SLIP_UNITS = FG_TC ? { cty: FAC_NAME, tm: 'Thu mua', gc: 'Gia công' } : { cty: FAC_NAME, tm: 'Thu mua', ial: 'Ia Lâu' };

  /* ---------- Sản lượng khai thác & chế biến tháng (bảng tổng hợp của nhà máy) ----------
     Dòng lá: SL chế biến tự cộng từ phiếu nhập kho ngày (src) hoặc nhập tay nếu không có dòng phiếu tương ứng.
     Nhập tay: tháng trước chuyển sang (mặc định = chưa chế biến chuyển của tháng trước), SL khai thác quy khô theo KCS,
     mủ nước cán ủ SVR10, mủ đông tạp chuyển ngoại lệ, chưa chế biến chuyển, ghi chú.
     Chênh lệch CB/KT = SL chế biến + chưa chế biến − tháng trước − khai thác ± cán ủ ± chuyển ngoại lệ
     (mủ nước chuyển cán ủ đi: +; đông tạp nhận cán ủ: −, chuyển ngoại lệ đi: +; dây / ngoại lệ nhận: −).
     Tồn cán ủ — 3 đơn vị, mỗi đơn vị một dòng SVR10 (thành phẩm cán ra lò): Công ty = SVR10 dây chuyền 2 tấn (dòng mủ nước), Ia Lâu, Thu mua.
     Mủ nước cán ủ SVR10 (cán ủ trong tháng) tự cộng sản lượng phân hệ Cán ủ của đơn vị (nhập tay thì dùng số nhập);
     cán ủ tính lương = thành phẩm SVR10 trong kỳ (SL chế biến của dòng); tỷ lệ tính lương (cuTyle, không hiện trên bảng — dùng cho phân hệ lương)
     = (SL chế biến − cán ủ tháng trước chuyển sang) ÷ cán ủ trong tháng — phần còn lại (tháng trước chuyển sang) trả theo công tháng trước, cộng lại đủ SL chế biến;
     cán ủ chưa chế biến chuyển = tháng trước chuyển sang + cán ủ trong tháng − SL chế biến. Tháng trước chuyển sang nhập tay tháng đầu, để trống thì lấy của tháng trước.
     Ví dụ T10: tồn T9 21,004 + cán ủ 105,413 − SVR10 nhập kho 99,4 = 27,017 chuyển T11; tính lương 78,396 / 105,413 = 74,37%. */
  const FG_SUM_COLS = [
    ['truoc', 'Sản lượng tháng trước chuyển sang'], ['cb', 'SL chế biến'], ['kt', 'SL khai thác quy khô theo KCS'], ['ktLuong', 'SL quy khô tính lương'],
    ['cuTruoc', 'Cán ủ tháng trước chuyển sang'], ['canu', 'Cán ủ'], ['cuLuong', 'Cán ủ tính lương'], ['cuChua', 'Cán ủ chưa chế biến chuyển'], ['cnl', 'Mủ đông tạp chuyển ngoại lệ'], ['chua', 'Chưa chế biến chuyển'], ['cl', 'Chênh lệch CB/KT'],
  ];
  const FG_SUM_INPUT = ['truoc', 'kt', 'cuTruoc', 'canu', 'cnl', 'chua'];
  /* Quy khô (như cán ủ): SL quy khô tính lương = SL chế biến − tháng trước chuyển sang;
     chưa chế biến chuyển sang tháng sau tự tính (mọi loại, theo nhà máy) = tồn đầu kỳ (tháng trước chuyển sang) + nhập trong kỳ (quy khô) − SL chế biến (thành phẩm nhập kho);
     để trống thì dùng số này, nhập tay thì dùng số nhập. Cán ủ (chỉ đông tạp): số cán ủ trong tháng không quá quy khô của dòng (cuOver: cảnh báo). */
  // Dòng có tồn cán ủ → đơn vị cán ủ (CU_DV): SVR10 đông tạp của Công ty, Ia Lâu, Thu mua
  const FG_CU_DV = { CS_10: 'CS', IL_10: 'IAL', TM_10: 'TM' };
  const FG_CU_ROWS = Object.keys(FG_CU_DV);
  // Chư Sê: SL khai thác quy khô theo KCS tự cộng quy khô cả tháng (kg → tấn), nhập tay thì dùng số nhập.
  // Giao nhận mủ (= Tổng tháng lái xe: kg tại đội × DRC, phiếu đã xác nhận): mủ nước → SVR3L; tạp/chén + đông khối → SVR10 đông tạp Công ty; dây + NL → ngoại lệ của Dây · Thu mua: mủ nước → SVR3L, mủ đông tạp → SVR10
  const FG_KT_SRC = FG_TC ? {} : { N_3L: ['gn', ['n']], CS_10: ['gn', ['t', 'dk']], DAY_NL: ['gn', ['d', 'nl']], TM_3L: ['tm', ['n']], TM_10: ['tm', ['t']] };
  const FG_KT_ROWS = Object.keys(FG_KT_SRC);
  // Ngoại lệ (tận thu) nhận mủ đông tạp chuyển sang từ dòng SVR10 cùng nhóm; Dây (Chư Sê) nhận, nhập tay
  const FG_NL_GIVER = { CS_NL: 'CS_10', IL_NL: 'IL_10', TM_NL: 'TM_10', GC_NL: 'GC_10' };
  // Dấu chuyển ngoại lệ: bên chuyển đi (đông tạp) +, bên nhận (ngoại lệ, dây) −
  const cnlSign = r => (FG_NL_GIVER[r.id] || r.grp === 'day' ? -1 : r.grp === 'dt' ? 1 : 0);
  // [id, nhãn, cấp, cha, nhóm nguyên liệu (nuoc | dt | day), nguồn phiếu ngày (đơn vị|sản phẩm|dây chuyền)]
  const FG_SUM_ROWS = [
    ['CTY', 'I. CÔNG TY', 0, null], ['NUOC', '1. Mủ nước', 1, 'CTY', 'nuoc'],
    ['N_3L', 'SVR3L', 3, 'NUOC', 'nuoc', 'cty|SVR3L'], ['N_10', 'SVR10', 3, 'NUOC', 'nuoc', 'cty|SVR10|DC2'], ['N_RSS', 'RSS3', 3, 'NUOC', 'nuoc', 'cty|RSS3'],
    ['DT', '2. Đông tạp', 1, 'CTY', 'dt'], ['DT_CS', FAC_NAME, 2, 'DT', 'dt'],
    ['CS_10', 'SVR10', 3, 'DT_CS', 'dt', 'cty|SVR10|DC15'], ['CS_KL', 'SVR10 (kim loại)', 3, 'DT_CS', 'dt'], ['CS_NL', 'Ngoại lệ (tận thu)', 3, 'DT_CS', 'dt'],
    ['DT_IL', 'Ia Lâu', 2, 'DT', 'dt'], ['IL_10', 'SVR10', 3, 'DT_IL', 'dt', 'ial|SVR10'], ['IL_NL', 'Ngoại lệ', 3, 'DT_IL', 'dt', 'ial|NL'],
    ['DAY', '3. Dây', 1, 'CTY', 'day'], ['DAY_NL', 'Ngoại lệ', 3, 'DAY', 'day', 'cty|NL'],
    ['TM', 'II. THU MUA', 0, null], ['TM_3L', 'SVR3L', 3, 'TM', 'nuoc', 'tm|SVR3L'], ['TM_DT', 'Đông tạp', 2, 'TM', 'dt'],
    ['TM_10', 'SVR10', 3, 'TM_DT', 'dt', 'tm|SVR10'], ['TM_KL', 'SVR10 (kim loại)', 3, 'TM_DT', 'dt'], ['TM_NL', 'Ngoại lệ (tận thu)', 3, 'TM_DT', 'dt', 'tm|NL'],
    ['GC', 'V. GIA CÔNG', 0, null], ['GC_NUOC', '1. Mủ nước', 3, 'GC', 'nuoc'], ['GC_DT', '2. Đông tạp', 3, 'GC', 'dt'], ['GC_HH', 'Huy Hùng', 3, 'GC', 'dt'],
  ].map(([id, label, lvl, parent, grp, src]) => ({ id, label, lvl, parent, grp, src }));
  // Thành Công: dòng SVR5 (mủ nước Công ty, thu mua); gia công cùng dạng thu mua, tự cộng từ phiếu ngày đơn vị Gia công.
  // Bỏ SVR10 mủ nước, nhóm Ia Lâu, nhóm Dây: SVR10 Công ty mọi dây chuyền vào đông tạp, ngoại lệ Công ty vào "Ngoại lệ (tận thu)" của đông tạp
  if (FG_TC) {
    ['N_10', 'DT_IL', 'IL_10', 'IL_NL', 'DAY', 'DAY_NL'].forEach(id => FG_SUM_ROWS.splice(FG_SUM_ROWS.findIndex(r => r.id === id), 1));
    FG_SUM_ROWS.find(r => r.id === 'CS_NL').src = 'cty|NL';
    const after = (id, row) => FG_SUM_ROWS.splice(FG_SUM_ROWS.findIndex(r => r.id === id) + 1, 0, row);
    after('N_3L', { id: 'N_5', label: 'SVR5', lvl: 3, parent: 'NUOC', grp: 'nuoc', src: 'cty|SVR5' });
    after('TM_3L', { id: 'TM_5', label: 'SVR5', lvl: 3, parent: 'TM', grp: 'nuoc', src: 'tm|SVR5' });
    // V. Gia công thể hiện như II. Thu mua: SVR3L, SVR5, Đông tạp (SVR10, SVR10 kim loại, Ngoại lệ tận thu) — tự cộng từ phiếu ngày đơn vị Gia công
    ['GC_NUOC', 'GC_DT', 'GC_HH'].forEach(id => FG_SUM_ROWS.splice(FG_SUM_ROWS.findIndex(r => r.id === id), 1));
    FG_SUM_ROWS.push(...[['GC_3L', 'SVR3L', 3, 'GC', 'nuoc', 'gc|SVR3L'], ['GC_5', 'SVR5', 3, 'GC', 'nuoc', 'gc|SVR5'], ['GC_DT', 'Đông tạp', 2, 'GC', 'dt'],
      ['GC_10', 'SVR10', 3, 'GC_DT', 'dt', 'gc|SVR10'], ['GC_KL', 'SVR10 (kim loại)', 3, 'GC_DT', 'dt'], ['GC_NL', 'Ngoại lệ (tận thu)', 3, 'GC_DT', 'dt', 'gc|NL']]
      .map(([id, label, lvl, parent, grp, src]) => ({ id, label, lvl, parent, grp, src })));
  }
  // Dòng phiếu ngày → dòng lá của bảng tổng hợp (SVR10 Chư Sê tách theo dây chuyền: 2 tấn = mủ nước, còn lại = đông tạp)
  function slipLeaf(zone, product, line) {
    if (zone === 'cty' && product === 'SVR10') return line === 'DC2' && !FG_TC ? 'N_10' : 'CS_10';
    const r = FG_SUM_ROWS.find(x => x.src && x.src.split('|').slice(0, 2).join('|') === `${zone}|${product}`);
    return r ? r.id : null;
  }
  function fgSummary(D, pid) {
    const fg = (D.finished_goods || []).find(f => f.period === pid) || {};
    const prev = (D.finished_goods || []).find(f => f.period === prevPeriod(pid)) || {};
    const inp = fg.kcs || {}, prevInp = prev.kcs || {};
    // Sản lượng cán ủ trong tháng theo đơn vị (phân hệ Cán ủ; bản ghi cũ chưa chia đơn vị là Chư Sê)
    const cuMonth = {};
    (D.cu_shifts || []).filter(s => s.period === pid).forEach(s => { const k = s.dv || 'CS'; cuMonth[k] = (cuMonth[k] || 0) + (+s.sl || 0); });
    // Quy khô cả tháng (kg) theo loại: Giao nhận mủ (như Tổng tháng lái xe — theo phiếu đội) và Thu mua
    const ktQk = { gn: {}, tm: {} };
    if (FG_KT_ROWS.length) {
      const dm = Object.values(driverMonth(D, pid));
      KG_KEYS.forEach(k => { ktQk.gn[k] = sum(dm, p => +p['qkDoi_' + k] || 0); });
      thuMuaDays(D, pid).forEach(d => THUMUA_KEYS.forEach(([k]) => { ktQk.tm[k] = (ktQk.tm[k] || 0) + d[k].qk; }));
    }
    const ktAuto = id => { const s = FG_KT_SRC[id]; return s ? r3(sum(s[1], k => ktQk[s[0]][k] || 0) / 1000) : 0; };
    // Cán ủ chưa chế biến chuyển của tháng trước (tháng trước có dữ liệu mới tính)
    let prevRows = null;
    const prevRow = id => {
      if (!prevRows) { const pp = prevPeriod(pid), has = s => (D[s] || []).some(x => x.period === pp); prevRows = prev.id || has('fg_slips') || has('cu_shifts') || has('latex_trips') ? Object.fromEntries(fgSummary(D, pp).rows.map(x => [x.id, x])) : {}; }
      return prevRows[id] || {};
    };
    const cuPrev = id => prevRow(id).cuChua || 0;
    const fromSlips = {}, unmapped = {};
    (D.fg_slips || []).filter(s => s.period === pid).forEach(s => (s.rows || []).forEach(r => {
      const def = SLIP_ROWS.find(x => x.id === r.row);
      const q = +r.qty || 0;
      if (!def || !q) return;
      const leaf = slipLeaf(s.zone, def.product, s.line);
      if (leaf) fromSlips[leaf] = (fromSlips[leaf] || 0) + q;
      else { const k = `${SLIP_UNITS[s.zone] || s.zone} · ${def.label}`; unmapped[k] = (unmapped[k] || 0) + q; }
    }));
    const kids = id => FG_SUM_ROWS.filter(r => r.parent === id);
    const leavesOf = id => kids(id).flatMap(k => (kids(k.id).length ? leavesOf(k.id) : [k]));
    const TRANSFER = [['canu', l => l.grp === 'nuoc'], ['cnl', l => cnlSign(l) > 0]];
    const transferSum = (leaves, k, giver) => { const g = leaves.filter(giver); return r3(sum(g.length ? g : leaves, l => out[l.id][k])); };
    const isLeaf = r => !kids(r.id).length;
    const cuRate = leaves => { const L = leaves.filter(l => FG_CU_DV[l.id]), c = sum(L, l => out[l.id].canu); return c ? r3(sum(L, l => out[l.id].cuLuong - out[l.id].cuTruoc) * 100 / c) : null; };
    const out = {};
    const calc = r => {
      if (out[r.id]) return out[r.id];
      let v;
      if (isLeaf(r)) {
        const x = inp[r.id] || {}, px = prevInp[r.id] || {};
        const num = k => (x[k] === '' || x[k] == null ? null : +x[k]);
        const auto = !!r.src;
        v = { cb: auto ? r3(fromSlips[r.id] || 0) : (num('cb') || 0), cbAuto: auto, note: x.note || '' };
        FG_SUM_INPUT.forEach(k => { v[k] = num(k) || 0; });
        // Tháng trước chuyển sang: mặc định lấy "chưa chế biến chuyển" của tháng trước
        const pc = prevRow(r.id).chua != null ? +prevRow(r.id).chua : +px.chua || 0;
        v.truocAuto = num('truoc') === null && pc > 1e-9;
        if (v.truocAuto) v.truoc = pc;
        // SL khai thác quy khô theo KCS: để trống thì tự cộng quy khô của tháng
        v.ktAuto = num('kt') === null && ktAuto(r.id) > 0;
        if (v.ktAuto) v.kt = ktAuto(r.id);
        // Tồn cán ủ: dòng SVR10 của 3 đơn vị
        if (FG_CU_DV[r.id]) {
          v.cuTruocAuto = num('cuTruoc') === null && Math.abs(cuPrev(r.id)) > 1e-9;
          if (v.cuTruocAuto) v.cuTruoc = cuPrev(r.id);
          const cm = r3(cuMonth[FG_CU_DV[r.id]] || 0);
          v.canuAuto = num('canu') === null && cm > 0;
          if (v.canuAuto) v.canu = cm;
          const has = v.cuTruoc || v.canu;
          v.cuLuong = has ? r3(v.cb) : 0;
          v.cuTyle = v.canu ? r3((v.cb - v.cuTruoc) * 100 / v.canu) : null;
          v.cuChua = has ? r3(v.cuTruoc + v.canu - v.cb) : 0;
          v.cuOver = v.canu > v.kt + 1e-9;
        } else { v.cuTruoc = 0; v.cuChua = 0; v.cuLuong = 0; v.cuTyle = null; }
        const sCanu = r.grp === 'nuoc' ? 1 : r.grp === 'dt' ? -1 : 0, sCnl = cnlSign(r);
        // Mủ đông tạp chuyển ngoại lệ: dòng ngoại lệ (tận thu) để trống thì nhận đúng phần ra thành phẩm chưa có nguyên liệu
        // (chưa chế biến chuyển của ngoại lệ = 0); dòng SVR10 đông tạp cùng nhóm để trống thì chuyển đi bằng tổng phần đó
        if (num('cnl') === null) {
          if (FG_NL_GIVER[r.id]) v.cnl = Math.max(0, r3(v.cb - v.truoc - v.kt));
          else { const rc = FG_SUM_ROWS.filter(x => FG_NL_GIVER[x.id] === r.id); if (rc.length) v.cnl = r3(sum(rc, x => calc(x).cnl)); }
          v.cnlAuto = v.cnl > 1e-9;
        }
        const hasQk = v.truoc || v.kt || v.cb || v.cnl;
        v.ktLuong = hasQk ? r3(v.cb - v.truoc) : 0;
        v.chuaAuto = num('chua') === null && !!hasQk;
        if (v.chuaAuto) v.chua = r3(v.truoc + v.kt - v.cb - sCnl * v.cnl);
        v.cl = r3(v.cb + v.chua - v.truoc - v.kt + sCanu * v.canu + sCnl * v.cnl);
      } else {
        const ks = kids(r.id).map(calc);
        v = { note: (inp[r.id] || {}).note || '' };
        FG_SUM_COLS.forEach(([k]) => { v[k] = r3(sum(ks, x => x[k])); });
        // Cán ủ / chuyển ngoại lệ là chuyển nội bộ: ở dòng nhóm chỉ tính một lần, theo bên chuyển đi (mủ nước / đông tạp)
        TRANSFER.forEach(([k, giver]) => { v[k] = transferSum(leavesOf(r.id), k, giver); });
        v.cuTyle = cuRate(leavesOf(r.id));
      }
      out[r.id] = v;
      return v;
    };
    FG_SUM_ROWS.forEach(calc);
    const tops = FG_SUM_ROWS.filter(r => r.lvl === 0).map(r => out[r.id]);
    const total = {};
    FG_SUM_COLS.forEach(([k]) => { total[k] = r3(sum(tops, x => x[k])); });
    TRANSFER.forEach(([k, giver]) => { total[k] = transferSum(FG_SUM_ROWS.filter(r => !kids(r.id).length), k, giver); });
    total.cuTyle = cuRate(FG_SUM_ROWS.filter(isLeaf));
    return { rows: FG_SUM_ROWS.map(r => Object.assign({}, r, out[r.id], { leaf: isLeaf(r) })), total, unmapped, hasInput: !!Object.keys(inp).length };
  }
  const r3 = x => Math.round(x * 1e6) / 1e6;
  // Cộng các phiếu ngày thành lưới tháng (vùng × quy cách × chủng loại) + SVR10 vàng = SVR10 Công ty trên dây chuyền 2 tấn
  function slipLines(slips) {
    const acc = {};
    let vang = 0;
    slips.forEach(s => (s.rows || []).forEach(r => {
      const def = SLIP_ROWS.find(x => x.id === r.row);
      const q = +r.qty || 0;
      if (!def || !q) return;
      const pack = def.canGo && r.pallet === 'go' ? 'go35' : def.pack;
      const k = `${s.zone}|${pack}|${def.product}`;
      acc[k] = (acc[k] || 0) + q;
      if (s.zone === 'cty' && s.line === 'DC2' && def.product === 'SVR10') vang += q;
    }));
    return { lines: Object.entries(acc).map(([k, qty]) => { const [zone, pack, product] = k.split('|'); return { zone, pack, product, qty: r3(qty) }; }), vang: r3(vang) };
  }

  /* ---------- chấm công ---------- */
  // Ký hiệu chấm công theo mẫu 01a-LĐTL: SP, +, Ô, CÔ, TS, T, P, H, NB, KL, N, LĐ (thêm L, NL, TL, CN dùng ở nhà máy)
  const DEFAULT_CODES = [
    { id: 'SP', label: 'Lương sản phẩm', group: 'sp' }, { id: 'L', label: 'Làm ngày lễ', group: 'sp' },
    { id: '+', label: 'Lương thời gian', group: 'tg' },
    { id: 'P', label: 'Nghỉ phép', group: 'nghi' }, { id: 'NL', label: 'Nghỉ lễ', group: 'nghi' },
    { id: 'TL', label: 'Nghỉ tết/lễ hưởng lương', group: 'nghi' }, { id: 'NB', label: 'Nghỉ bù', group: 'nghi' },
    { id: 'H', label: 'Hội nghị, học tập', group: 'nghi' }, { id: 'LĐ', label: 'Lao động nghĩa vụ', group: 'nghi' },
    { id: 'Ô', label: 'Ốm, điều dưỡng', group: 'bhxh' }, { id: 'CÔ', label: 'Con ốm', group: 'bhxh' },
    { id: 'TS', label: 'Thai sản', group: 'bhxh' }, { id: 'T', label: 'Tai nạn', group: 'bhxh' },
    { id: 'N', label: 'Ngừng việc', group: 'ngung' },
    { id: 'KL', label: 'Nghỉ không lương', group: 'khong' }, { id: 'CN', label: 'Chủ nhật / nghỉ tuần', group: 'khong' },
  ];
  // Mã thêm sau khi đã có danh mục mã công trong CSDL (Actions.migrate bổ sung một lần)
  const ADDED_CODES = ['LĐ', 'N'];
  /* ---------- chấm công tổng hợp từ các bộ phận ----------
     Mỗi bộ phận tự chấm ở phân hệ của mình; sheet Chấm công tự lấy: ngày có công ở bộ phận = SP.
     Mã ghi tay trên sheet Chấm công (P, Ô, CN…) được ưu tiên; bộ phận chưa có phân hệ riêng thì chấm trực tiếp. */
  // Bộ phận chấm công. Nhà máy có danh sách bộ phận riêng (Factories: units, vd Thành Công) thì dùng danh sách đó:
  // người thuộc tổ không có trong bộ phận nào (vd quản lý) không hiện ở chấm công
  const UNITS = (root.Factories && root.Factories.cur.units) || null;
  const ATT_SOURCES = UNITS ? Object.fromEntries(UNITS.map(u => [u.id, u.name]))
    : { dd: 'Tổ Đánh Đông', nm: 'Chế biến', ck: 'CKCĐ + NT', ct: 'Chà thùng', cu: 'Cán ủ', xe: 'Xe nâng', lx: 'Lái xe', tay: 'Chấm trực tiếp' };
  const attSource = e => (UNITS ? (UNITS.find(u => u.teams.includes(e.team)) || {}).id || null
    : e.team === 'DD' ? 'dd' : e.team === 'CT' ? 'ct' : e.team === 'XE' ? 'xe' : e.dept === 'LX' ? 'lx' : e.dept === 'CKCD' ? 'ck' : e.dept === 'CB' ? 'nm' : 'tay');
  // Bộ phận tự tổng hợp công từ phân hệ riêng (còn lại chấm trực tiếp ở phân hệ Chấm công); nhà máy có units: bộ phận khai báo crews
  const attAuto = s => s === 'lx' || (UNITS ? !!(UNITS.find(u => u.id === s) || {}).crews : s in CREWS);
  // emp → ngày → { cong, from: ['dd' | 'nm' | 'ck' | 'ct' | 'xe' | 'tsc' | 'vt' | 'lx'], by: { nguồn: công } }
  function autoWork(D, pid) {
    const out = {};
    const add = (emp, day, w, src) => {
      const x = out[emp] = out[emp] || {};
      const c = x[day] = x[day] || { cong: 0, from: [], by: {} };
      c.cong = Math.round((c.cong + w) * 1e6) / 1e6;
      c.by[src] = Math.round(((c.by[src] || 0) + w) * 1e6) / 1e6;
      if (!c.from.includes(src)) c.from.push(src);
    };
    Object.entries(CREWS).forEach(([kind, C]) => (D[C.store] || []).filter(s => s.period === pid).forEach(s => (s.members || []).forEach(m => { if (+m.w) add(m.emp, dayOf(s.date), +m.w, kind); })));
    // Lái xe: ngày có phiếu giao nhận = 1 công
    (D.latex_trips || []).filter(t => t.period === pid && t.driver).forEach(t => { const c = (out[t.driver] || {})[dayOf(t.date)]; if (!c || !c.from.includes('lx')) add(t.driver, dayOf(t.date), 1, 'lx'); });
    return out;
  }
  // Lái xe có phiếu giao nhận mủ ngày date
  const hasTrip = (D, emp, date) => (D.latex_trips || []).some(t => t.driver === emp && t.date === date);
  // Nguồn công thời gian (phân hệ khai báo time, vd giao nhận vật tư của lái xe Thành Công)
  const isTimeSrc = src => !!(CREWS[src] || {}).time;
  // Tách công tự động của một ngày: sp = công sản phẩm, tg = công thời gian
  const workSplit = auto => { const o = { sp: 0, tg: 0 }; if (auto) Object.entries(auto.by || {}).forEach(([k, w]) => { o[isTimeSrc(k) ? 'tg' : 'sp'] += w; }); if (auto && !auto.by) o.sp = auto.cong; return o; };
  // Mã công hiệu lực của một ngày: mã ghi tay, nếu trống mà có công ở bộ phận thì SP (chỉ có công thời gian thì +)
  const attCode = (manual, auto) => manual || (auto && auto.cong > 0 ? (workSplit(auto).sp > 0 ? 'SP' : '+') : '');
  // Chữ hiện ở ô chấm công (màn hình, Excel): ngày công sản phẩm dưới 1 công ghi "1/2 SP" (0,5 công) hoặc "<số> SP"; mã khác giữ nguyên.
  // Chỉ để hiển thị — cộng công vẫn theo mã (attCode) và số công của bộ phận
  const attLabel = (code, auto) => {
    const c = auto ? +auto.cong || 0 : 0;
    if (code !== 'SP' || !(c > 0) || c >= 1 - 1e-9) return code;
    return Math.abs(c - 0.5) < 1e-9 ? '1/2 SP' : String(Math.round(c * 100) / 100).replace('.', ',') + ' SP';
  };
  const CODE_GROUPS = { sp: 'Công sản phẩm', tg: 'Công thời gian', nghi: 'Nghỉ hưởng lương', bhxh: 'Nghỉ hưởng BHXH', ngung: 'Ngừng việc', khong: 'Không tính công' };

  /* ---------- định mức, hệ số, đơn giá (khai báo một chỗ: Danh mục › Định mức & đơn giá) ----------
     Mỗi phân hệ chấm công một danh sách dòng [mã, nhãn, loại (dm định mức · hs hệ số · dg đơn giá), giá trị mặc định];
     số đã sửa lưu ở store rates (id "<phân hệ>|<mã>"), để trống = chưa khai báo. Ứng dụng không tính lương — chỉ ghi chú cho kế toán. */
  const RATE_TYPES = { dm: 'Định mức', hs: 'Hệ số', dg: 'Đơn giá' };
  const DG = 209192, TC_DG = 211634, TC_NOTE = 'công/tấn, phiếu nghiệm thu T9/2026';
  const RATE_DEFAULTS = {
    dongdong: { title: 'Tổ Đánh Đông', rows: [['3L', 'Mủ SVR3L + 10', 'dm', 0.65], ['10', 'Mủ SVR10', 'dm', 0.35], ['RSS', 'RSS', 'dm', 0.94], ['dg', 'Đơn giá (đ)', 'dg', DG]] },
    canu: { title: 'Cán ủ', rows: [['dm', 'Định mức', 'dm', 0.5], ['dg', 'Đơn giá (đ)', 'dg', DG]] },
    ckcd: { title: 'CKCĐ + NT', rows: [['3L', 'Mủ SVR3L + 10', 'dm', 0.22], ['10', 'Mủ SVR10', 'dm', 0.4], ['RSS', 'RSS', 'dm', 0.26], ['dg', 'Đơn giá (đ)', 'dg', DG]] },
    chathung: { title: 'Chà thùng', rows: [['3L', 'Mủ SVR3L + 10', 'dm', 0.09], ['10', 'Mủ SVR10', 'dm', 0.2], ['dg', 'Đơn giá (đ)', 'dg', DG]] },
    xenang: { title: 'Xe nâng', rows: [['PALLET', 'Xe nâng · pallet sắt', 'hs', 0.054], ['PALLET_GO', 'Xe nâng · pallet gỗ', 'hs', 0.34], ['XUCLAT', 'Xe xúc lật cán ủ', 'hs', 0.12], ['XUAT', 'Lái máy phục vụ xuất hàng', 'hs', 0.05], ['CHUYEN', 'Chuyển pallet lên kho Công ty', 'hs', 0.05], ['dg', 'Đơn giá (đ)', 'dg', DG]] },
    nhamay: { title: 'Chế biến', rows: [['3L', 'Dây chuyền 2 tấn · Mủ SVR3L + 10', 'dm', 1.24], ['10_KT', 'Dây chuyền 1,5 tấn · Mủ SVR10 khai thác (ra lò)', 'dm', 2.75], ['10_TM', 'Dây chuyền 1,5 tấn · Mủ SVR10 thu mua (ra lò)', 'dm', 2.75],
      ['NL', 'Dây chuyền 1,5 tấn · Ngoại lệ', 'dm', 2.75], ['RSS_CTT', 'Khác · RSS · Cán tạo tờ', 'dm', 2.7], ['RSS_TL', 'Khác · RSS · Trực lò', 'dm', 1.14], ['RSS_TP', 'Khác · RSS · Thành phẩm', 'dm', 1.96], ['dg', 'Đơn giá (đ)', 'dg', DG]] },
    // Lái xe chở mủ Chư Sê (phân hệ lương): công/tấn quy khô theo phiếu đội; đội Ia Lâu định mức riêng
    laixe: { fac: 'chuse', title: 'Lái xe chở mủ', rows: [['N', 'Mủ nước', 'dm', 0.8], ['T', 'Mủ đông tạp', 'dm', 0.8], ['R', 'Mủ nước làm RSS', 'dm', 0.8], ['IL_N', 'Ia Lâu · mủ nước', 'dm', 1.2], ['IL_T', 'Ia Lâu · mủ đông tạp, NL', 'dm', 0.46], ['IL_R', 'Ia Lâu · mủ nước làm RSS', 'dm', 1.2], ['dg', 'Đơn giá (đ)', 'dg', DG]] },
    // Phân hệ lương — ăn ca, bảo hiểm, công đoàn, giảm trừ thuế TNCN, ngày công chuẩn (tỷ lệ ghi số thập phân, vd 0,105)
    luong_cs: { fac: 'chuse', title: 'Lương: ăn ca, bảo hiểm, công đoàn, thuế', rows: [['AN', 'Tiền ăn giữa ca (đ/ngày)', 'dg', 20000], ['AN_SANG', 'Tiền ăn ca sáng (đ/ngày)', 'dg', 15000], ['BH_BASE', 'Mức lương cơ sở đóng BH (đ)', 'dg', 3700000], ['BH_RATE', 'Tỷ lệ NLĐ đóng BHXH, YT, TN', 'hs', 0.105], ['CD', 'Tỷ lệ đoàn phí công đoàn', 'hs', 0.005], ['GTBT', 'Giảm trừ bản thân (đ)', 'dg', 15500000], ['GTNPT', 'Giảm trừ mỗi người phụ thuộc (đ)', 'dg', 6200000], ['NC', 'Ngày công chuẩn', 'hs', 26]] },
    // Thành Công (fac): mỗi tổ định mức, đơn giá riêng — công/tấn và đơn giá đ/công theo phiếu nghiệm thu sản phẩm T9/2026
    tc_dd: { fac: 'thanhcong', title: 'Tổ đánh đông – cán', note: TC_NOTE, rows: [['DD_RSS', 'Mủ RSS1-3', 'dm', 3.7], ['DD_3L5', 'Mủ SVR3L-5', 'dm', 1.0926829], ['dg', 'Đơn giá (đ)', 'dg', TC_DG]] },
    tc_gcn: { fac: 'thanhcong', title: 'Tổ gia công nhiệt', note: TC_NOTE, rows: [['GCN_RSS', 'Mủ RSS1-3', 'dm', 0.78], ['dg', 'Đơn giá (đ)', 'dg', TC_DG]] },
    tc_tp: { fac: 'thanhcong', title: 'Tổ thành phẩm', note: TC_NOTE, rows: [['TP_RSS', 'Mủ RSS1-3', 'dm', 1.65], ['TP_3L5', 'Mủ SVR3L-5', 'dm', 0.9073171], ['dg', 'Đơn giá (đ)', 'dg', TC_DG]] },
    tc_s10: { fac: 'thanhcong', title: 'PX SVR10-20', note: TC_NOTE, rows: [['S10', 'Mủ SVR10-20', 'dm', 4.1], ['S10TM', 'Mủ SVR10-20 thu mua', 'dm', 4.1], ['dg', 'Đơn giá (đ)', 'dg', TC_DG]] },
    tc_bx: { fac: 'thanhcong', title: 'Bốc xếp mủ đông tạp', note: TC_NOTE, rows: [['BX', 'Bốc xếp mủ đông, tạp xuống xe', 'dm', 0.2], ['BXTM', 'Bốc xếp mủ đông, tạp xuống xe thu mua', 'dm', 0.2], ['BX_NAM', 'Hệ số chia bốc xếp · nam', 'hs', 0.6], ['BX_NU', 'Hệ số chia bốc xếp · nữ', 'hs', 0.4], ['dg', 'Đơn giá (đ)', 'dg', TC_DG]] },
    tc_lx: { fac: 'thanhcong', title: 'Lái xe mủ', note: 'công/tấn mủ nguyên liệu quy khô, phiếu nghiệm thu T9/2026', rows: [['QK', 'Vận chuyển mủ nguyên liệu quy khô', 'dm', 1.25], ['dg', 'Đơn giá (đ)', 'dg', 201052]] },
    luong_tc: { fac: 'thanhcong', title: 'Lương: ăn ca, bảo hiểm, công đoàn, thuế', rows: [['AN', 'Tiền ăn ca (đ/ngày)', 'dg', 20000], ['BH_RATE', 'Tỷ lệ NLĐ đóng BHXH, YT, TN', 'hs', 0.105], ['CD', 'Tỷ lệ đoàn phí công đoàn', 'hs', 0.005], ['GTBT', 'Giảm trừ bản thân (đ)', 'dg', 15500000], ['GTNPT', 'Giảm trừ mỗi người phụ thuộc (đ)', 'dg', 6200000], ['NC', 'Ngày công chuẩn (vận chuyển vật tư)', 'hs', 26], ['TV', 'Tỷ lệ lương thử việc', 'hs', 0.85]] },
  };
  // Phân hệ có định mức của nhà máy đang chọn (bỏ phân hệ nhà máy ẩn, phân hệ riêng của nhà máy khác)
  const rateModules = () => Object.keys(RATE_DEFAULTS).filter(m => !(FAC.hide || []).includes(m) && (!RATE_DEFAULTS[m].fac || RATE_DEFAULTS[m].fac === FAC.id));
  // Bảng định mức Tổ sản xuất cũ của Thành Công (tc_sx, một đơn giá chung) → bảng từng tổ (cùng mã dòng; đơn giá chung áp cho cả 4 tổ)
  const TC_SX_SPLIT = { DD_RSS: ['tc_dd'], DD_3L5: ['tc_dd'], GCN_RSS: ['tc_gcn'], TP_RSS: ['tc_tp'], TP_3L5: ['tc_tp'], S10: ['tc_s10'], S10TM: ['tc_s10'], dg: ['tc_dd', 'tc_gcn', 'tc_tp', 'tc_s10'] };
  // Số đã sửa áp dụng từ tháng: bản ghi rates { module, key, from: 'YYYY-MM', value } (id "<phân hệ>|<mã>|<tháng>"); bản ghi cũ không có from = áp dụng từ đầu.
  // Số của tháng pid = bản ghi có from lớn nhất ≤ pid; không có thì số mặc định. Không truyền pid = số mới nhất.
  // hist: các lần sửa theo tháng (from tăng dần) — tháng trước giữ số cũ
  function rateList(D, mod, pid) {
    const def = RATE_DEFAULTS[mod];
    if (!def) return [];
    const saved = (D.rates || []).filter(r => r.module === mod).sort((a, b) => (a.from || '').localeCompare(b.from || ''));
    return def.rows.map(([key, label, type, v]) => {
      const hist = saved.filter(r => r.key === key), s = hist.filter(r => !pid || (r.from || '') <= pid).pop();
      return { id: `${mod}|${key}`, module: mod, key, label, type, def: v, value: s ? s.value : v, edited: !!s && s.value !== v, from: s ? s.from || '' : null, hist };
    });
  }

  const sum = (a, f = x => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
  const groupBy = (a, f) => a.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
  const pad = n => String(n).padStart(2, '0');
  const daysIn = pid => { const [y, m] = pid.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const prevPeriod = pid => { const [y, m] = pid.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };
  const nextPeriod = pid => { const [y, m] = pid.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; };
  const dayOf = date => Number(String(date).slice(8, 10));
  const round1 = x => Math.round((Number(x) || 0) * 10) / 10;
  function codesOf(D) {
    const list = (D.attendance_codes && D.attendance_codes.length) ? D.attendance_codes : DEFAULT_CODES;
    return Object.fromEntries(list.map(c => [c.id, c]));
  }
  // Ngày lễ của tháng: [{ day, name, rate }] — rate là hệ số nhân công ngày lễ (mặc định 3 = 300%, Bộ luật Lao động); tháng cũ chỉ có mảng holidays
  const HOL_RATE = 3;
  const holidayList = p => ((p && p.holidays) || []).map(d => { const h = ((p.holidayInfo || {})[d]) || {}; return { day: d, name: h.name || '', rate: h.rate != null ? h.rate : HOL_RATE }; });

  /* ---------- phiếu chuyến ---------- */
  const kgOf = src => Object.fromEntries(KG_KEYS.map(k => [k, src ? +src[k] || 0 : 0]));
  const tripKg = (t, factory = true) => kgOf(factory ? t.confirm : t.p);
  const tripTotal = kg => (kg ? sum(KG_KEYS, k => +kg[k] || 0) : 0);

  /* ---------- Thành Công: phiếu thu mua mủ tiểu điền (đơn vị thu mua) ----------
     Lưu chung store latex_trips, đánh dấu src 'tm': không lái xe, không khu vực / đội, không bước nhà máy xác nhận; tên hộ tiểu điền nhập tay (holder).
     Chỉ 2 loại: mủ nước (p.n) và mủ đông tạp (p.t), mỗi loại một DRC % (drc.n, drc.t); quy khô = kg × DRC. */
  const isThuMua = t => !!t && t.src === 'tm';
  const THUMUA_KEYS = [['n', 'Mủ nước'], ['t', 'Mủ đông tạp']];
  const thuMuaQk = t => Object.fromEntries(THUMUA_KEYS.map(([k]) => [k, (+(t.p || {})[k] || 0) * (+(t.drc || {})[k] || 0) / 100]));
  // Tổng theo ngày của tháng: [{ date, n: { kg, qk }, t: { kg, qk }, slips: [...] }] tăng dần theo ngày
  function thuMuaDays(D, pid) {
    const out = {};
    (D.latex_trips || []).filter(t => isThuMua(t) && t.period === pid).forEach(t => {
      const d = out[t.date] = out[t.date] || Object.assign({ date: t.date, slips: [] }, ...THUMUA_KEYS.map(([k]) => ({ [k]: { kg: 0, qk: 0 } })));
      const q = thuMuaQk(t);
      THUMUA_KEYS.forEach(([k]) => { d[k].kg += +(t.p || {})[k] || 0; d[k].qk += q[k]; });
      d.slips.push(t);
    });
    return Object.values(out).sort((a, b) => a.date.localeCompare(b.date));
  }

  // Một phiếu nhận mủ ở nhiều đội: phiếu mới chỉ ghi danh sách đội và kg tổng; phiếu cũ có kg từng đội thì phiếu = tổng các đội
  const tripTeams = t => (t.teams || []);
  const sumTeams = teams => Object.fromEntries(KG_KEYS.map(k => [k, sum(teams, x => +x[k] || 0)]));

  /* ---------- DRC & quy khô (bảng Giao nhận ngày, như bảng giao nhận giấy) ----------
     Mỗi dòng của bảng = một ngày × khu vực × đội. Cả 5 loại (nước, tạp/chén, đông khối, dây, NL): loại nào có khối lượng về thì bắt buộc
     nhập DRC %, quy khô = kg nhà máy nhận × DRC (DRC ưu tiên: riêng của dòng → của khu vực "<ngày>|kv:<khu vực>" → chung cả ngày "<ngày>|*"). */
  // Dòng KV của phiếu: phiếu mới có t.lines [{region, n,t,dk,d,nl}] (một đội, nhiều KV); phiếu cũ = một dòng (t.region, t.p).
  // Kg nhà máy nhận (xác nhận tổng cả xe) chia cho từng KV theo tỉ lệ kg lái xe ghi; loại lái xe không ghi mà nhà máy có thì vào KV đầu.
  const tripLines = t => {
    const area = tripTeams(t).map(x => x.area).sort().join('+');
    const src = t.lines && t.lines.length ? t.lines : [Object.assign({ region: t.region }, t.p)];
    const p = kgOf(t.p), c = t.confirm ? kgOf(t.confirm) : null;
    return src.map((l, i) => {
      const doi = kgOf(l);
      const nm = c ? Object.fromEntries(KG_KEYS.map(k => [k, p[k] ? c[k] * doi[k] / p[k] : i === 0 ? c[k] : 0])) : null;
      return { region: l.region, area, key: `${l.region || ''}|${area}`, doi, nm, drc: l.drc || {} };
    });
  };
  const tripRegions = t => [...new Set(tripLines(t).map(l => l.region))];
  const drcRowKey = t => tripLines(t)[0].key;
  function drcDay(D, date) {
    const recs = (D.drc_days || []).filter(r => r.date === date);
    const def = (recs.find(r => r.row === '*') || {}).drc || {};
    const rows = Object.fromEntries(recs.filter(r => r.row !== '*').map(r => [r.row, r.drc || {}]));
    const val = x => (x === '' || x == null || !Number.isFinite(+x) ? null : +x);
    const kvOf = rk => 'kv:' + String(rk).split('|')[0];
    const kv = (region, k) => val((rows['kv:' + region] || {})[k]);
    const eff = (rk, k) => { const own = val((rows[rk] || {})[k]); if (own != null) return own; const v = val((rows[kvOf(rk)] || {})[k]); return v != null ? v : val(def[k]); };
    // kg nhà máy nhận của từng dòng (để chia quy khô nhập tay cho từng phiếu)
    const nm = {};
    (D.latex_trips || []).filter(t => t.date === date && t.confirm).forEach(t => tripLines(t).forEach(l => { const x = nm[l.key] = nm[l.key] || kgOf(); KG_KEYS.forEach(k => { x[k] += l.nm[k]; }); }));
    return { def, rows, eff, kv, own: (rk, k) => val((rows[rk] || {})[k]), nm };
  }
  // Quy khô (kg) của một phiếu đã xác nhận theo từng loại; loại có kg mà chưa có DRC / quy khô thì ghi vào missing.
  // DRC ưu tiên: kế toán nhập riêng dòng → lái xe nhập trên phiếu (KV × loại mủ, Thành Công) → của khu vực → chung cả ngày
  const lineDrc = (l, day, k) => {
    const own = day.own(l.key, k);
    if (own != null) return own;
    const x = (l.drc || {})[k];
    return x === '' || x == null || !Number.isFinite(+x) ? day.eff(l.key, k) : +x;
  };
  function lineQk(l, day) {
    const c = l.nm || kgOf(), qk = {}, missing = [];
    KG_KEYS.forEach(k => {
      qk[k] = 0;
      if (!c[k]) return;
      const r = lineDrc(l, day, k);
      if (r != null) qk[k] = c[k] * r / 100; else missing.push(k);
    });
    return { qk, missing };
  }
  function tripQk(t, day) {
    const qk = kgOf(), missing = [];
    if (t.confirm) tripLines(t).forEach(l => { const q = lineQk(l, day); KG_KEYS.forEach(k => { qk[k] += q.qk[k]; }); q.missing.forEach(k => { if (!missing.includes(k)) missing.push(k); }); });
    return { qk, missing };
  }
  // Bảng giao nhận một ngày: dòng theo khu vực × đội; kg tại đội (phiếu lái xe), kg nhà máy nhận, DRC mủ nước, quy khô
  function dayTable(D, date) {
    const day = drcDay(D, date), list = (D.latex_trips || []).filter(t => t.date === date && !isThuMua(t));
    const rows = {};
    list.filter(t => t.confirm).forEach(t => tripLines(t).forEach(l => {
      const r = rows[l.key] = rows[l.key] || { key: l.key, region: l.region, areas: tripTeams(t).map(x => x.area).sort(), trips: [], drivers: [], doi: kgOf(), nm: kgOf(), qk: kgOf(), missing: [] };
      const q = lineQk(l, day);
      if (!r.trips.includes(t.id)) r.trips.push(t.id); if (!r.drivers.includes(t.driver)) r.drivers.push(t.driver);
      KG_KEYS.forEach(k => { r.doi[k] += l.doi[k]; r.nm[k] += l.nm[k]; r.qk[k] += q.qk[k]; });
      q.missing.forEach(k => { if (!r.missing.includes(k)) r.missing.push(k); });
    }));
    // DRC hiển thị của dòng: bình quân theo quy khô (gồm DRC lái xe nhập trên phiếu); chưa đủ thì DRC khu vực / chung cả ngày
    const out = Object.values(rows).map(r => Object.assign(r, { drc: Object.fromEntries(KG_KEYS.map(k => [k, r.nm[k] && !r.missing.includes(k) ? r.qk[k] * 100 / r.nm[k] : day.eff(r.key, k)])), own: Object.fromEntries(KG_KEYS.map(k => [k, day.own(r.key, k)])),
      qkTD: sum(TD_KEYS, k => r.qk[k]), qkAll: sum(KG_KEYS, k => r.qk[k]) }));
    return { rows: out, def: day.def, kv: day.kv, pending: list.filter(t => !t.confirm).length, missing: out.some(r => r.missing.length) };
  }

  /* Kết chuyển sang năm sau (nhà máy bật ketChuyen): luồng song song với số giao nhận thường — lái xe nhập thêm trên phiếu các dòng KV × loại mủ (kg tươi)
     kết chuyển (t.kc.lines, tổng t.kc.p), nhà máy xác nhận thực nhận kết chuyển (t.kc.confirm) khi xác nhận phiếu; không cộng vào số thường.
     Quy khô kết chuyển = kg nhà máy nhận kết chuyển × DRC của dòng đội · KV cùng ngày (bảng Giao nhận ngày). */
  const kcLines = t => {
    if (!t.kc || !(t.kc.lines || []).length) return [];
    const area = tripTeams(t).map(x => x.area).sort().join('+'), p = kgOf(t.kc.p), c = t.confirm ? kgOf(t.kc.confirm || t.kc.p) : null;
    return t.kc.lines.map((l, i) => { const doi = kgOf(l);
      return { region: l.region, area, key: `${l.region || ''}|${area}`, doi, nm: c ? Object.fromEntries(KG_KEYS.map(k => [k, p[k] ? c[k] * doi[k] / p[k] : i === 0 ? c[k] : 0])) : null }; });
  };
  function kcDayTable(D, date) {
    const day = drcDay(D, date), base = Object.fromEntries(dayTable(D, date).rows.map(r => [r.key, r])), rows = {};
    (D.latex_trips || []).filter(t => t.date === date && !isThuMua(t) && t.confirm && t.kc).forEach(t => kcLines(t).forEach(l => {
      const r = rows[l.key] = rows[l.key] || { key: l.key, region: l.region, areas: tripTeams(t).map(x => x.area).sort(), trips: [], drivers: [], doi: kgOf(), nm: kgOf(), qk: kgOf(), drc: {}, missing: [] };
      if (!r.trips.includes(t.id)) r.trips.push(t.id); if (!r.drivers.includes(t.driver)) r.drivers.push(t.driver);
      KG_KEYS.forEach(k => { r.doi[k] += l.doi[k]; r.nm[k] += l.nm[k]; });
    }));
    const out = Object.values(rows).map(r => { KG_KEYS.forEach(k => { if (!r.nm[k]) return; const b = base[r.key], d = b && b.nm[k] && !b.missing.includes(k) ? b.drc[k] : day.eff(r.key, k);
      if (d == null) r.missing.push(k); else { r.drc[k] = d; r.qk[k] = r.nm[k] * d / 100; } }); r.qkAll = sum(KG_KEYS, k => r.qk[k]); return r; });
    return { rows: out, pending: (D.latex_trips || []).filter(t => t.date === date && !isThuMua(t) && !t.confirm && t.kc).length };
  }

  // Cột của bảng Giao nhận ngày. Nhà máy bật qkMerge (Thành Công): tạp/chén, đông khối, dây gộp một cột với một ô DRC (lưu cùng DRC cho cả 3 loại),
  // mủ nước, NL giữ riêng; nhà máy không bật (Chư Sê): mỗi loại mủ một cột
  const colLabel = k => 'Mủ ' + (k === 'nl' ? 'NL' : KG_LABEL[k].toLowerCase());
  const QK_COLS = FAC.qkMerge ? NUOC_KEYS.map(k => [k, [k], colLabel(k)]).concat([['tdd', ['t', 'dk', 'd'], 'Mủ tạp/chén, đông khối, dây'], ['nl', ['nl'], 'Mủ NL']])
    : KG_KEYS.map(k => [k, [k], colLabel(k)]);
  // Một cột gộp của dòng bảng ngày: kg, quy khô, DRC bình quân, DRC đã nhập (chỉ khi các loại có kg cùng một số), còn thiếu DRC
  function qkCol(rw, keys) {
    const nm = sum(keys, k => rw.nm[k]), doi = sum(keys, k => rw.doi[k]), qk = sum(keys, k => rw.qk[k]), missing = keys.some(k => (rw.missing || []).includes(k));
    const has = keys.filter(k => rw.nm[k]), owns = has.map(k => (rw.own || {})[k]);
    const own = owns.length && owns.every(v => v != null && v === owns[0]) ? owns[0] : null;
    const drc = nm && !missing ? qk * 100 / nm : (rw.drc || {})[(has[0] || keys[0])];
    return { nm, doi, qk, drc: drc == null ? null : drc, own, missing };
  }

  // Quy khô (kg) của một phiếu: null nếu chưa xác nhận; missing = còn loại chưa có DRC
  function tripQkTotal(D, t, cache = {}) {
    if (!t.confirm) return null;
    const q = tripQk(t, cache[t.date] = cache[t.date] || drcDay(D, t.date));
    return { n: sum(NUOC_KEYS, k => q.qk[k]), td: sum(TD_KEYS, k => q.qk[k]), all: sum(KG_KEYS, k => q.qk[k]), missing: q.missing.length > 0 };
  }

  /* ---------- nhóm người theo tháng (Chế biến: N1, N2, N3…) ----------
     Nhóm của tháng quyết định ai thuộc Chế biến tháng đó (chọn người vào nhóm đầu tháng). Mặc định = tổ N… của nhân viên trong danh mục;
     tháng nào đổi thì lưu bản ghi "<kind>|<tháng>", các tháng sau dùng lại cho tới khi đổi tiếp. */
  // Nhóm chế biến = các tổ "N…" trong danh mục (N1, N2, N3; thêm N4 ở Danh mục › Tổ)
  const groupOptions = D => (D.teams || []).filter(t => /^N\d/.test(t.id)).map(t => t.id).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  function monthGroups(D, kind, pid) {
    const opts = groupOptions(D), out = {};
    (D.employees || []).forEach(e => { if (opts.includes(e.team)) out[e.id] = e.team; });
    const rec = (D.crew_groups || []).filter(r => r.kind === kind && r.period <= pid).sort((a, b) => b.period.localeCompare(a.period))[0];
    if (rec) Object.entries(rec.map || {}).forEach(([emp, g]) => { if (g) out[emp] = g; else delete out[emp]; });
    return out;
  }
  // Người → nhóm / tổ của phân hệ chấm theo nhóm: Chế biến, Cán ủ theo nhóm tháng của Chế biến; phân hệ groups: 'team' theo tổ trong danh mục
  // (chỉ các tổ là cột của phân hệ). null = phân hệ không chia nhóm
  function crewGroupMap(D, kind, pid) {
    const C = CREWS[kind], gk = kind === 'nm' ? 'nm' : C.groups;
    if (!gk) return null;
    if (gk !== 'team') return monthGroups(D, gk, pid);
    const cols = C.dims.find(d => d.k === C.groupDim).opts.map(o => o[0]);
    return Object.fromEntries((D.employees || []).filter(e => cols.includes(e.team)).map(e => [e.id, e.team]));
  }
  // Cán ủ trước đây một cột công cả ngày → mỗi nhóm một cột: người theo nhóm tháng của Chế biến, sản lượng chia theo tỉ lệ công từng nhóm.
  // Người chưa xếp nhóm vào nhóm đông công nhất của ngày đó (không có ai thì nhóm đầu)
  function cuSplit(D, s) {
    const C = CREWS.cu, g = monthGroups(D, C.groups, s.period || String(s.date).slice(0, 7)), by = {};
    (s.members || []).forEach(m => { const k = CU_GROUPS.includes(g[m.emp]) ? g[m.emp] : ''; (by[k] = by[k] || []).push(m); });
    const w = k => sum(by[k] || [], m => +m.w || 0);
    const top = CU_GROUPS.slice().sort((a, b) => w(b) - w(a))[0];
    if (by['']) { by[top] = (by[top] || []).concat(by['']); delete by['']; }
    const total = sum(Object.keys(by), w), keys = Object.keys(by).length ? CU_GROUPS.filter(k => by[k]) : [top];
    let left = +s.sl || 0;
    return keys.map((k, i) => {
      const r = Object.assign({}, s, { id: i ? `${s.id}-${k}` : s.id, nhom: k, dv: s.dv || 'CS', members: by[k] || [] });
      delete r.loai;
      // Nhóm cuối nhận phần còn lại để tổng sản lượng giữ đúng sau khi làm tròn
      if ('sl' in s) { r.sl = i === keys.length - 1 ? Math.round(left * 1e6) / 1e6 : total ? Math.round((+s.sl || 0) * w(k) / total * 1e6) / 1e6 : 0; left -= r.sl; }
      return r;
    });
  }

  /* ---------- quy khô nguyên liệu theo ngày → Tổ Đánh Đông ----------
     Nguyên liệu lái xe chở về trong ngày tổ đánh đông xử lý luôn trong ngày đó: sản lượng của tổ = quy khô của bảng Giao nhận ngày.
     Mủ nước → cột Mủ SVR3L + 10; tạp/chén, đông khối, dây, NL → cột Mủ SVR10; RSS chưa có nguồn quy khô. */
  function dayQk(D, date) {
    const T = dayTable(D, date);
    return { n: sum(T.rows, r => sum(NUOC_KEYS, k => r.qk[k])), td: sum(T.rows, r => sum(TD_KEYS, k => r.qk[k])), missing: T.missing };
  }
  // Quy khô (kg) theo cột của phân hệ chấm công (hiện chỉ Tổ Đánh Đông): { combo: kg }
  function crewAutoQk(D, kind, date) {
    if (!CREWS[kind].autoQk) return null;
    const q = dayQk(D, date);
    return { nuoc: q.n, tap: q.td, rss: 0, missing: q.missing };
  }
  /* ---------- sản lượng Chế biến tự lấy từ phiếu nhập kho thành phẩm theo ngày ----------
     SVR3L (mọi đơn vị), SVR10 Công ty DC 2 tấn → DC 2 tấn · Mủ SVR3L + 10; SVR10 Công ty DC 1,5 tấn, Ia Lâu → SVR10 khai thác;
     SVR10 thu mua → SVR10 thu mua; ngoại lệ → Ngoại lệ; RSS → Khác · RSS. */
  function slipCombo(zone, line, product) {
    if (product === 'SVR3L') return 'DC2|3L';
    if (product === 'SVR10') return zone === 'cty' && line === 'DC2' ? 'DC2|3L' : zone === 'tm' ? 'DC15|10_TM' : 'DC15|10_KT';
    if (product === 'NL') return 'DC15|NL';
    if (product === 'RSS3') return 'KHAC|RSS';
    return null;
  }
  // Nhóm thành phẩm của dòng phiếu: '3L' (SVR3L, SVR10 Công ty DC 2 tấn) · '10' (SVR10 khác + ngoại lệ) · 'RSS'
  const slipGroup = (zone, line, product) => (product === 'RSS3' ? 'RSS' : slipCombo(zone, line, product) === 'DC2|3L' ? '3L' : product === 'SVR10' || product === 'NL' ? '10' : null);
  // Cột nhận sản lượng của một dòng phiếu theo từng phân hệ (một dòng có thể vào nhiều cột của các việc khác nhau)
  function slipTargets(kind, zone, line, def) {
    const g = slipGroup(zone, line, def.product);
    if (kind === 'nm') { const k = slipCombo(zone, line, def.product); return k ? [k] : []; }
    if (kind === 'ck' || kind === 'ct') return g ? [g] : [];
    // Xe nâng: vùng xe nâng = hàng pallet SVR3L + 10 (xúc lật cán ủ lấy từ sản lượng Cán ủ; lái máy xuất hàng nhập cuối tháng — xem crewAutoSl)
    if (kind === 'xe') return g === '3L' && def.pallet ? ['PALLET|P_3L'] : [];
    return [];
  }
  function crewAutoSl(D, kind, dateOrPid) {
    if (!CREWS[kind].autoSl) return null;
    const out = {};
    (D.fg_slips || []).filter(s => (dateOrPid.length > 7 ? s.date === dateOrPid : s.period === dateOrPid)).forEach(s => (s.rows || []).forEach(r => {
      const def = SLIP_ROWS.find(x => x.id === r.row);
      if (def) slipTargets(kind, s.zone, s.line, def).forEach(k => { out[k] = Math.round(((out[k] || 0) + (+r.qty || 0)) * 1e6) / 1e6; });
    }));
    // Xe nâng · xe xúc lật cán ủ: sản lượng = sản lượng Cán ủ nhập trong ngày / tháng (cộng các nhóm N1, N2, N3)
    if (kind === 'xe') {
      const cu = (D[CREWS.cu.store] || []).filter(s => (dateOrPid.length > 7 ? s.date === dateOrPid : s.period === dateOrPid));
      if (cu.length) out['XUCLAT|X_10'] = Math.round(sum(cu, s => +s.sl || 0) * 1e6) / 1e6;
    }
    // Cột nhập sản lượng cuối tháng (monthSl): chỉ có số khi xem cả tháng, lấy từ bản ghi "<phân hệ>|<tháng>" của store crew_sl
    if (CREWS[kind].monthSl && dateOrPid.length === 7) {
      const rec = (D.crew_sl || []).find(r => r.id === `${kind}|${dateOrPid}`);
      CREWS[kind].monthSl.forEach(k => { const v = rec && rec.sl && rec.sl[k]; if (v != null && v !== '') out[k] = +v; });
    }
    return out;
  }
  function crewAutoQkMonth(D, kind, pid) {
    if (!CREWS[kind].autoQk) return null;
    const out = { nuoc: 0, tap: 0, rss: 0 };
    [...new Set((D.latex_trips || []).filter(t => t.period === pid && t.confirm).map(t => t.date))].forEach(d => { const q = crewAutoQk(D, kind, d); out.nuoc += q.nuoc; out.tap += q.tap; });
    return out;
  }

  /* ---------- tổng tháng theo lái xe ----------
     Chỉ tính phiếu nhà máy đã xác nhận, theo số nhà máy nhận: NL mủ nước = nước; NL mủ tạp, đông, dây, NL = 4 loại còn lại.
     Quy khô = kg nhà máy nhận × DRC của dòng phiếu trong bảng Giao nhận ngày. */
  // Bảng Tổng tháng (theo mẫu): theo phiếu đội — kg tại đội (doiNuoc, doiTap) và quy khô = kg tại đội × DRC (qkDoiNuoc, qkDoiTap, qkDoi);
  // phiếu cân nhà máy — nuoc, tap (số nhà máy xác nhận); chênh lệch = nhà máy − đội. Mủ đông = tạp/chén + đông khối + dây + NL.
  // qkNuoc, qkTap, qk: quy khô theo kg nhà máy nhận (tổ Đánh Đông dùng). date: chỉ cộng một ngày (tổng ngày)
  // by = 'team': cộng theo đội sản xuất của phiếu (mỗi phiếu một đội) thay cho lái xe — p.emp khi đó là mã đội
  // Cột mủ nước "theo phiếu đội" của bảng Tổng tháng: Thành Công (water2) tách loại 1 / loại 2 — kg từng loại rồi quy khô từng loại
  const TM_WATER = NUOC_KEYS.length > 1
    ? NUOC_KEYS.map((k, i) => ['doi_' + k, 'Mủ nước l' + (i + 1)]).concat(NUOC_KEYS.map((k, i) => ['qkDoi_' + k, 'quy khô mủ nước l' + (i + 1)]))
    : [['doiNuoc', 'Mủ nước'], ['qkDoiNuoc', 'quy khô mủ nước']];
  function driverMonth(D, pid, date, by) {
    const out = {}, days = {}, hol = ((D.periods || []).find(x => x.id === pid) || {}).holidays || [];
    (D.latex_trips || []).filter(t => t.period === pid && t.confirm && (!date || t.date === date)).forEach(t => {
      const day = days[t.date] = days[t.date] || drcDay(D, t.date), c = tripKg(t), q = tripQk(t, day);
      const g = by === 'team' ? (tripTeams(t)[0] || {}).area || '' : t.driver;
      const p = out[g] = out[g] || { emp: g, trips: 0, nuoc: 0, tap: 0, qkNuoc: 0, qkTap: 0, missing: 0, doiNuoc: 0, doiTap: 0, qkDoiNuoc: 0, qkDoiTap: 0, missingDoi: 0 };
      p.trips++; p.nuoc += sum(NUOC_KEYS, k => c[k]); p.tap += sum(TD_KEYS, k => c[k]);
      // nuocDB: mủ nước tươi đông bồn nhà máy cân riêng (Thành Công) — vào chênh lệch mủ nước
      p.nuocDB = (p.nuocDB || 0) + (+t.confirm.db || 0);
      (p.dates = p.dates || new Set()).add(t.date);
      const le = hol.includes(dayOf(t.date));
      p.qkNuoc += sum(NUOC_KEYS, k => q.qk[k]); p.qkTap += sum(TD_KEYS, k => q.qk[k]);
      if (q.missing.length) p.missing++;
      let miss = false;
      tripLines(t).forEach(l => KG_KEYS.forEach(k => {
        const kg = l.doi[k];
        if (!kg) return;
        const d = lineDrc(l, day, k);
        const w = NUOC_KEYS.includes(k);
        // doi_<loại>, qkDoi_<loại>: kg tại đội và quy khô từng loại mủ; qkDoiLe: quy khô các ngày lễ của tháng (gộp một số)
        p['doi_' + k] = (p['doi_' + k] || 0) + kg;
        if (w) p.doiNuoc += kg; else p.doiTap += kg;
        if (d == null) { miss = true; return; }
        const q2 = kg * d / 100;
        p['qkDoi_' + k] = (p['qkDoi_' + k] || 0) + q2;
        if (w) p.qkDoiNuoc += q2; else p.qkDoiTap += q2;
        if (le) p.qkDoiLe = (p.qkDoiLe || 0) + q2;
      }));
      if (miss) p.missingDoi++;
    });
    const r = x => Math.round(x * 1000) / 1000;
    Object.values(out).forEach(p => {
      ['nuoc', 'tap', 'qkNuoc', 'qkTap', 'doiNuoc', 'doiTap', 'qkDoiNuoc', 'qkDoiTap', 'qkDoiLe'].concat(...KG_KEYS.map(k => ['doi_' + k, 'qkDoi_' + k])).forEach(k => { p[k] = r(p[k] || 0); });
      p.days = p.dates.size; delete p.dates;
      p.qk = r(p.qkNuoc + p.qkTap); p.qkDoi = r(p.qkDoiNuoc + p.qkDoiTap); p.qkDoiThuong = r(p.qkDoi - p.qkDoiLe);
      p.nuocDB = r(p.nuocDB || 0);
      p.clNuoc = r(p.nuoc + p.nuocDB - p.doiNuoc); p.clTap = r(p.tap - p.doiTap);
    });
    return out;
  }

  // Tổng năm (YYYY): cộng driverMonth các tháng có phiếu của năm — theo lái xe, hoặc theo đội (by = 'team')
  function driverYear(D, year, by) {
    const out = {};
    [...new Set((D.latex_trips || []).filter(t => String(t.period).startsWith(year + '-')).map(t => t.period))].sort().forEach(pid => Object.values(driverMonth(D, pid, null, by)).forEach(p => {
      const o = out[p.emp] = out[p.emp] || { emp: p.emp };
      Object.entries(p).forEach(([k, v]) => { if (typeof v === 'number') o[k] = Math.round(((o[k] || 0) + v) * 1000) / 1000; });
    }));
    return out;
  }

  /* ---------- Thành Công: Biên bản đối chiếu mủ nguyên liệu và mủ thành phẩm (tab Tổng hợp tháng, thay bảng SL khai thác & chế biến) ----------
     Đơn vị tấn. Nguyên liệu (kt) và quy khô (qk) của mủ nước loại 1 / 2, mủ đông, chén, dây: tự cộng từ Giao nhận mủ (số nhà máy xác nhận × DRC), sửa được.
     SL chế biến theo 3 dây chuyền: tự cộng từ phiếu nhập kho ngày (SVR3L, SVR5 → DC SVR 3L; SVR10, ngoại lệ → DC SVR 10; RSS3 → DC RSS);
     đông tạp: số dây chuyền SVR 10 nhập phân bổ cho mủ đông / chén / dây (không nhập thì lấy tổng theo phiếu ở dòng nhóm).
     Chênh lệch CB/KT = SL chế biến + chưa chế biến chuyển tháng sau − tháng trước chuyển sang − quy khô, + cán ủ ở mủ nước (chuyển đi), − cán ủ ở đông tạp (nhận vào);
     tính theo thành phẩm mủ nước (SVR5 gộp vào SVR3L như biên bản), theo nhóm đông tạp, theo dòng thu mua / gia công. Lưu ở finished_goods.bb. */
  const BB = FG_TC;
  const BB_LINES = [['c3L', 'Dây chuyền SVR 3L'], ['c10', 'Dây chuyền SVR 10'], ['cRSS', 'Dây chuyền RSS']];
  const BB_LINE_OF = { SVR3L: 'c3L', SVR5: 'c3L', SVR10: 'c10', NL: 'c10', RSS3: 'cRSS' };
  const BB_COLS = [['truoc', 'SL tháng trước chuyển sang'], ['kt', 'SL khai thác nguyên liệu'], ['qk', 'SL quy khô']].concat(BB_LINES, [['canu', 'Mủ nước Cán ủ SVR10'], ['chua', 'Chưa chế biến chuyển tháng sau'], ['cl', 'Chênh lệch CB/KT']]);
  // raw: loại mủ nguyên liệu (Giao nhận mủ); prod: thành phẩm (đơn vị trên phiếu nhập kho); opt: chỉ hiện khi có số; clTo: chênh lệch gộp vào dòng khác
  const BB_ROWS = [
    { id: 'CTY', label: 'I. CÔNG TY', lvl: 0 },
    { id: 'NUOC', label: '1. Mủ nước', lvl: 1, parent: 'CTY' },
    { id: 'L1', label: 'Loại 1', lvl: 2, parent: 'NUOC', raw: 'n' }, { id: 'L2', label: 'Loại 2', lvl: 2, parent: 'NUOC', raw: 'n2' },
    { id: 'TD', label: 'Trong đó', lvl: 2, parent: 'NUOC', head: true },
    { id: 'N_3L', label: 'SVR3L', lvl: 3, parent: 'NUOC', zone: 'cty', prod: ['SVR3L'] }, { id: 'N_5', label: 'SVR5', lvl: 3, parent: 'NUOC', zone: 'cty', prod: ['SVR5'], clTo: 'N_3L' },
    { id: 'N_RSS', label: 'RSS3', lvl: 3, parent: 'NUOC', zone: 'cty', prod: ['RSS3'] },
    { id: 'DT', label: '2. Đông tạp', lvl: 1, parent: 'CTY', zone: 'cty', prod: ['SVR10', 'NL'] },
    { id: 'DT_D', label: 'Mủ đông', lvl: 3, parent: 'DT', raw: 'dk' }, { id: 'DT_C', label: 'Mủ chén', lvl: 3, parent: 'DT', raw: 't' },
    { id: 'DT_DAY', label: 'Mủ dây', lvl: 3, parent: 'DT', raw: 'd' }, { id: 'DT_NL', label: 'Mủ NL', lvl: 3, parent: 'DT', raw: 'nl', opt: true },
    { id: 'TM', label: 'II. THU MUA', lvl: 0 },
    { id: 'TM_3L', label: 'SVR3L', lvl: 3, parent: 'TM', zone: 'tm', prod: ['SVR3L'], opt: true }, { id: 'TM_5', label: 'SVR5', lvl: 3, parent: 'TM', zone: 'tm', prod: ['SVR5'], opt: true },
    { id: 'TM_10', label: 'SVR 10', lvl: 3, parent: 'TM', zone: 'tm', prod: ['SVR10', 'NL'] }, { id: 'TM_RSS', label: 'RSS3', lvl: 3, parent: 'TM', zone: 'tm', prod: ['RSS3'], opt: true },
    { id: 'GC', label: 'III. GIA CÔNG', lvl: 0 },
    { id: 'GC_3L', label: 'SVR3L', lvl: 3, parent: 'GC', zone: 'gc', prod: ['SVR3L'], opt: true }, { id: 'GC_5', label: 'SVR5', lvl: 3, parent: 'GC', zone: 'gc', prod: ['SVR5'], opt: true },
    { id: 'GC_10', label: 'SVR 10', lvl: 3, parent: 'GC', zone: 'gc', prod: ['SVR10', 'NL'] }, { id: 'GC_RSS', label: 'RSS3', lvl: 3, parent: 'GC', zone: 'gc', prod: ['RSS3'], opt: true },
  ];
  const BB_TM_RAW = { TM_10: 't', TM_3L: 'n' };
  // Ô nhập tay của một dòng (ngoài ghi chú)
  const bbInputs = r => (r.raw ? (r.parent === 'DT' ? ['kt', 'qk', 'truoc', 'chua', 'c10'] : ['kt', 'qk'])
    : r.prod && r.lvl === 3 ? ['truoc', 'kt', 'qk', 'chua'].concat(r.parent === 'NUOC' ? ['canu'] : []) : []);
  // Nguyên liệu tháng theo loại mủ (tấn): số nhà máy xác nhận, quy khô theo DRC của bảng Giao nhận ngày
  function bbRaw(D, pid) {
    const kt = kgOf(), qk = kgOf(), days = {};
    (D.latex_trips || []).filter(t => t.period === pid && t.confirm && !isThuMua(t)).forEach(t => {
      const day = days[t.date] = days[t.date] || drcDay(D, t.date), c = tripKg(t), q = tripQk(t, day);
      KG_KEYS.forEach(k => { kt[k] += c[k] / 1000; qk[k] += q.qk[k] / 1000; });
    });
    return { kt, qk };
  }
  function bbSummary(D, pid) {
    const fg = (D.finished_goods || []).find(f => f.period === pid) || {}, prev = (D.finished_goods || []).find(f => f.period === prevPeriod(pid)) || {};
    const inp = fg.bb || {}, prevInp = prev.bb || {}, raw = bbRaw(D, pid);
    // Nguyên liệu thu mua (Giao nhận mủ › Thu mua, tấn): mủ đông tạp → dòng SVR 10 thu mua, mủ nước → dòng SVR3L thu mua; nhập tay thì dùng số nhập
    const tmRaw = { n: { kt: 0, qk: 0 }, t: { kt: 0, qk: 0 } };
    thuMuaDays(D, pid).forEach(d => THUMUA_KEYS.forEach(([k]) => { tmRaw[k].kt += d[k].kg / 1000; tmRaw[k].qk += d[k].qk / 1000; }));
    const slip = {};
    (D.fg_slips || []).filter(s => s.period === pid).forEach(s => (s.rows || []).forEach(r => {
      const def = SLIP_ROWS.find(x => x.id === r.row);
      if (def && +r.qty) slip[`${s.zone}|${def.product}`] = (slip[`${s.zone}|${def.product}`] || 0) + +r.qty;
    }));
    const num = (x, k) => (x[k] === '' || x[k] == null ? null : +x[k]);
    const LN = BB_LINES.map(([k]) => k);
    const out = {};
    // Dòng nhập (thành phẩm, loại nguyên liệu)
    BB_ROWS.filter(r => r.raw || (r.prod && r.lvl === 3)).forEach(r => {
      const x = inp[r.id] || {}, v = { note: x.note || '', auto: {} };
      LN.forEach(k => { v[k] = 0; });
      ['truoc', 'kt', 'qk', 'canu', 'chua'].forEach(k => { v[k] = num(x, k) || 0; });
      if (r.raw) ['kt', 'qk'].forEach(k => { if (num(x, k) === null) { v[k] = r3(raw[k][r.raw]); v.auto[k] = true; } });
      if (r.raw && num(x, 'c10') !== null) v.c10 = num(x, 'c10');
      const tk = BB_TM_RAW[r.id];
      if (tk) ['kt', 'qk'].forEach(k => { if (num(x, k) === null && tmRaw[tk][k]) { v[k] = r3(tmRaw[tk][k]); v.auto[k] = true; } });
      if (r.prod) {
        r.prod.forEach(p => { v[BB_LINE_OF[p]] += slip[`${r.zone}|${p}`] || 0; });
        LN.forEach(k => { v[k] = r3(v[k]); if (v[k]) v.auto[k] = true; });
      }
      // Tháng trước chuyển sang: để trống = chưa chế biến chuyển của tháng trước
      if (bbInputs(r).includes('truoc') && num(x, 'truoc') === null && +(prevInp[r.id] || {}).chua > 0) { v.truoc = +prevInp[r.id].chua; v.auto.truoc = true; }
      v.cb = r3(sum(LN, k => v[k]));
      v.has = !!inp[r.id] || ['truoc', 'kt', 'qk', 'chua'].concat(LN).some(k => Math.abs(v[k]) > 1e-9);
      out[r.id] = v;
    });
    const kids = id => BB_ROWS.filter(r => r.parent === id && !r.head);
    const add = (rows, keys) => Object.fromEntries(keys.map(k => [k, r3(sum(rows, r => r[k] || 0))]));
    const SUMK = ['truoc', 'kt', 'qk', 'chua', 'canu'].concat(LN, ['cb']);
    const clOf = (v, canu) => r3(v.cb + v.chua - v.truoc - v.qk + canu);
    // Thành phẩm: chênh lệch từng dòng (SVR5 gộp vào SVR3L)
    BB_ROWS.filter(r => r.prod && r.lvl === 3).forEach(r => {
      const v = out[r.id];
      if (r.clTo) { v.cl = null; return; }
      const g = add([v].concat(BB_ROWS.filter(x => x.clTo === r.id).map(x => out[x.id])), SUMK);
      v.cl = clOf(g, r.parent === 'NUOC' ? g.canu : 0);
    });
    // Mủ nước: nguyên liệu / quy khô theo loại 1 + 2, còn lại cộng thành phẩm
    const prods = id => kids(id).filter(r => r.prod).map(r => out[r.id]);
    const N = add(prods('NUOC'), SUMK), nr = kids('NUOC').filter(r => r.raw).map(r => out[r.id]);
    Object.assign(N, add(nr, ['kt', 'qk']), { cl: r3(sum(prods('NUOC'), v => v.cl || 0)), note: (inp.NUOC || {}).note || '' });
    N.qkProd = r3(sum(prods('NUOC'), v => v.qk)); N.ktProd = r3(sum(prods('NUOC'), v => v.kt));
    // Chưa chia nguyên liệu / quy khô cho từng thành phẩm mủ nước: chênh lệch tính ở dòng Mủ nước theo quy khô loại 1 + 2,
    // dòng thành phẩm để trống (không thì chênh lệch = cả SL chế biến vì quy khô thành phẩm bằng 0)
    if (!N.qkProd && !N.ktProd) { prods('NUOC').forEach(v => { v.cl = null; }); N.cl = clOf(N, N.canu); }
    out.NUOC = N;
    // Đông tạp: theo loại mủ; dây chuyền SVR 10 = phân bổ cho từng loại, chưa phân bổ thì lấy theo phiếu
    const dr = kids('DT').map(r => out[r.id]), T = add(dr, SUMK), dtSlip = r3(sum(BB_ROWS.find(r => r.id === 'DT').prod, p => slip[`cty|${p}`] || 0));
    T.slipC10 = dtSlip; T.split = dr.some(v => v.c10);
    if (!T.split) { T.c10 = dtSlip; T.cb = r3(sum(LN, k => T[k])); }
    T.canu = 0; T.cl = clOf(T, -N.canu); T.note = (inp.DT || {}).note || '';
    out.DT = T;
    const grp = (id, parts) => { const g = add(parts, SUMK); g.cl = r3(sum(parts, v => v.cl || 0)); g.note = (inp[id] || {}).note || ''; return g; };
    out.CTY = grp('CTY', [N, T]); out.CTY.canu = N.canu;
    ['TM', 'GC'].forEach(id => { out[id] = grp(id, kids(id).map(r => out[r.id])); });
    const total = grp('', [out.CTY, out.TM, out.GC]); total.canu = N.canu;
    const shown = r => !r.opt || (r.parent ? out[r.id].has : kids(r.id).some(k => out[k.id].has)) || (r.raw && (raw.kt[r.raw] || raw.qk[r.raw]));
    const rows = BB_ROWS.filter(r => shown(r) && (!r.parent || shown(BB_ROWS.find(p => p.id === r.parent))))
      .map(r => Object.assign({}, r, r.head ? {} : out[r.id], { inputs: bbInputs(r) }));
    const warn = [];
    if (Math.abs(N.qkProd - N.qk) > 0.0005 && N.qkProd) warn.push(`Quy khô mủ nước theo thành phẩm (${N.qkProd}) khác tổng loại 1 + 2 (${N.qk})`);
    if (T.split && Math.abs(sum(dr, v => v.c10) - dtSlip) > 0.0005) warn.push(`Đông tạp: dây chuyền SVR 10 phân bổ ${r3(sum(dr, v => v.c10))} t, theo phiếu nhập kho ${dtSlip} t`);
    return { rows, total, warn, raw };
  }

  /* ---------- tổng hợp chấm công theo cột ---------- */
  function crewSummary(D, kind, pid, region) {
    const C = CREWS[kind];
    const list = (D[C.store] || []).filter(s => s.period === pid && (!C.region || !region || s.region === region));
    const people = {};
    const combos = new Set();
    const sl = {};
    list.forEach(s => { const k = crewKey(kind, s); sl[k] = (sl[k] || 0) + (+s.sl || 0); combos.add(k); });
    list.forEach(s => (s.members || []).forEach(m => {
      const p = people[m.emp] = people[m.emp] || { emp: m.emp, days: {}, by: {}, total: 0, shifts: 0 };
      const w = +m.w || 0;
      const d = dayOf(s.date);
      const k = crewKey(kind, s);
      p.days[d] = (p.days[d] || 0) + w;
      p.by[k] = (p.by[k] || 0) + w;
      p.total += w;
      p.shifts++;
      combos.add(k);
    }));
    // Thứ tự cột tổng hợp theo thứ tự lựa chọn của từng chiều
    let order = [[]];
    C.sum.forEach(k => { const d = C.dims.find(x => x.k === k); order = order.flatMap(pre => d.opts.filter(o => !d.dep || o[2] === pre[C.sum.indexOf(d.dep)]).map(o => pre.concat(o[0]))); });
    const r6 = x => Math.round(x * 1e6) / 1e6;
    // Sản lượng tự lấy từ phiếu nhập kho (Chế biến): thay số nhập tay trên bản ghi chấm công
    if (C.autoSl) { Object.keys(sl).forEach(k => { delete sl[k]; }); Object.assign(sl, crewAutoSl(D, kind, pid)); }
    // Cột nhập sản lượng cuối tháng: có sản lượng thì hiện cột ở tổng hợp dù chưa có ai chấm công
    (C.monthSl || []).forEach(k => { if (sl[k]) combos.add(k); });
    Object.values(people).forEach(p => { p.total = r6(p.total); Object.keys(p.days).forEach(d => { p.days[d] = r6(p.days[d]); }); Object.keys(p.by).forEach(k => { p.by[k] = r6(p.by[k]); }); });
    Object.keys(sl).forEach(k => { sl[k] = r6(sl[k]); });
    return { list, people, sl, combos: order.map(a => a.join('|')).filter(c => combos.has(c)) };
  }
  const ddSummary = (D, pid) => crewSummary(D, 'dd', pid);
  const ddKey = s => crewKey('dd', s);

  /* ---------- kiểm tra dữ liệu đầu vào ---------- */
  function validate(D, pid) {
    const out = [];
    const emp = Object.fromEntries((D.employees || []).map(e => [e.id, e]));
    const name = id => (emp[id] || {}).name || id;
    const dm = date => `${String(date).slice(8, 10)}/${String(date).slice(5, 7)}`;

    // Giao nhận mủ
    const trips = (D.latex_trips || []).filter(t => t.period === pid && !isThuMua(t));
    const pending = trips.filter(t => t.status !== 'da_xn');
    if (pending.length) out.push({ level: 'warn', code: 'trip_pending', module: 'trips', msg: `${pending.length} phiếu chuyến chưa được nhà máy xác nhận` });
    const miss = trips.filter(t => !t.plate || !tripTeams(t).length || !t.driver || !t.region);
    if (miss.length) out.push({ level: 'warn', code: 'trip_info', module: 'trips', msg: `${miss.length} phiếu thiếu số xe, lái xe, khu vực hoặc đội` });
    const noDrc = [...new Set(trips.filter(t => t.confirm).map(t => t.date))].filter(d => dayTable(D, d).missing).sort();
    if (noDrc.length) out.push({ level: 'warn', code: 'drc_missing', module: 'trips', msg: `${noDrc.length} ngày có mủ nhà máy đã nhận nhưng chưa nhập đủ DRC (chưa ra quy khô): ngày ${noDrc.slice(0, 8).map(d => d.slice(8)).join(', ')}${noDrc.length > 8 ? '…' : ''}` });

    // Nhập kho thành phẩm: cán ủ trong tháng không quá quy khô của dòng
    if ((D.finished_goods || []).some(f => f.period === pid) || (D.fg_slips || []).some(s => s.period === pid) || (D.cu_shifts || []).some(s => s.period === pid)) {
      const over = fgSummary(D, pid).rows.filter(r => r.cuOver);
      if (over.length) out.push({ level: 'warn', code: 'cu_over', module: 'goods', msg: `Cán ủ lớn hơn SL khai thác quy khô ở: ${over.map(r => (FG_SUM_ROWS.find(x => x.id === r.parent) || {}).label + ' · ' + r.label).join(', ')}` });
    }

    // Tổ đánh đông, nhà máy
    const crews = [];
    Object.entries(CREWS).forEach(([kind, C]) => {
      const list = (D[C.store] || []).filter(s => s.period === pid);
      crews.push(...list);
      const seen = {};
      list.forEach(s => {
        const k = `${s.date}|${C.region ? s.region + '|' : ''}${crewKey(kind, s, C.dims.map(d => d.k))}`;
        if (seen[k]) out.push({ level: 'warn', code: kind + '_dup', module: C.module, msg: `Ngày ${dm(s.date)}: hai bản ghi cùng ${crewName(kind, s)}` });
        seen[k] = 1;
        if (!(s.members || []).length && !(C.sl && +s.sl > 0)) out.push({ level: 'warn', code: kind + '_empty', module: C.module, msg: `Ngày ${dm(s.date)} ${crewName(kind, s)}: chưa có người` });
        (s.members || []).forEach(m => { if (!emp[m.emp]) out.push({ level: 'error', code: kind + '_emp', module: C.module, msg: `Mã nhân viên ${m.emp} không có trong danh mục` }); });
      });
    });

    // Chấm công ↔ phân công
    const codes = codesOf(D);
    const att = Object.fromEntries((D.attendance || []).filter(a => a.period === pid).map(a => [a.emp, a]));
    // Bộ phận đã chấm công nhưng sheet Chấm công ghi tay mã nghỉ (P, Ô…) cùng ngày
    const noSP = [];
    const work = autoWork(D, pid);
    Object.entries(work).forEach(([empId, days]) => Object.keys(days).forEach(d => {
      const c = ((att[empId] || {}).days || [])[d - 1];
      if (c && c !== 'SP' && c !== 'L') noSP.push(`${name(empId)} ngày ${pad(d)} (${c})`);
    }));
    const uniq = [...new Set(noSP)];
    if (uniq.length) out.push({ level: 'warn', code: 'shift_no_sp', module: 'attendance', msg: `${uniq.length} lượt bộ phận đã chấm công nhưng sheet Chấm công ghi mã nghỉ: ${uniq.slice(0, 6).join('; ')}${uniq.length > 6 ? '…' : ''}` });
    (D.attendance || []).filter(a => a.period === pid).forEach(a => {
      const bad = a.days.filter(c => c && !codes[c]);
      if (bad.length) out.push({ level: 'warn', code: 'att_code', module: 'attendance', msg: `${name(a.emp)}: mã công không có trong danh mục (${[...new Set(bad)].join(', ')})` });
    });

    return out;
  }

  function fmtNum(x, d = 0) { return Number(x || 0).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }); }

  const Engine = {
    DEPTS, TRIP_STATUS, KG_KEYS, KG_LABEL, TD_KEYS, NUOC_KEYS, DD_SOURCES, MU3, TC_OLD_STORES, mu3Of, xeOf, NM_LINES, NM_LOAI, NM_LOAI_OLD, CREWS, crewOpts, crewCombos, crewLabel, crewKey, crewName, crewSummary,
    FG_FIELDS, FG_ZONES, FG_PACKS, FG_PRODUCTS, FG_PRODUCT_LABEL, SLIP_ROWS, SLIP_LINES, SLIP_UNITS, slipLines, FG_SUM_COLS, FG_SUM_INPUT, FG_CU_ROWS, FG_CU_DV, FG_NL_GIVER, FG_KT_SRC, FG_KT_ROWS, FG_SUM_ROWS, slipLeaf, fgSummary, BB, BB_COLS, BB_LINES, BB_ROWS, bbInputs, bbSummary, GENDERS, DEFAULT_CODES, ADDED_CODES, CODE_GROUPS,
    tripKg, tripTotal, tripTeams, isThuMua, THUMUA_KEYS, thuMuaQk, thuMuaDays, sumTeams, ddSummary, ddKey, validate, driverMonth, driverYear, TM_WATER, tripLines, kcLines, kcDayTable, tripRegions, drcRowKey, drcDay, lineDrc, tripQk, tripQkTotal, dayTable, QK_COLS, qkCol, dayQk, groupOptions, monthGroups, crewGroupMap, CU_GROUPS, CU_DV, cuSplit, slipCombo, slipGroup, crewAutoSl, crewAutoQk, crewAutoQkMonth,
    RATE_TYPES, RATE_DEFAULTS, TC_SX_SPLIT, rateModules, rateList, HOL_RATE, holidayList, codesOf, ATT_SOURCES, attSource, attAuto, autoWork, attCode, attLabel, isTimeSrc, workSplit, hasTrip, prevPeriod, nextPeriod, daysIn, dayOf, round1, sum, groupBy, fmtNum,
  };
  root.Engine = Engine;
  if (typeof module !== 'undefined') module.exports = Engine;
})(typeof window !== 'undefined' ? window : globalThis);

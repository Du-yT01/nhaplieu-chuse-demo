/* Nhập kho thành phẩm — tab Tổng hợp tháng: bảng "Sản lượng khai thác & chế biến" như bản Excel của nhà máy.
   SL chế biến tự cộng từ phiếu nhập kho ngày; các cột khác nhập tay ở dòng chi tiết, dòng nhóm tự cộng. */
(function () {
  'use strict';
  const { E, A, esc, F } = App;
  // Tấn: tối đa 3 số lẻ, không ghi số 0 thừa (21,004 · 99,4 · 105)
  const n3 = x => (+x || 0).toLocaleString('vi-VN', { maximumFractionDigits: 3 });
  const t3 = x => (Math.abs(+x || 0) < 1e-9 ? '-' : n3(x));
  const CU_TIP = { ktLuong: 'SL chế biến − tháng trước chuyển sang', canu: 'Tự cộng sản lượng phân hệ Cán ủ của đơn vị trong tháng', cuLuong: 'Thành phẩm SVR10 trong kỳ (SL chế biến của dòng)', cuChua: 'Cán ủ tháng trước chuyển sang + cán ủ trong tháng − SL chế biến' };
  const COLS = E.FG_SUM_COLS;

  function cell(r, k, canE) {
    // Cột tồn cán ủ chỉ ở dòng SVR10 đông tạp có cán ủ (Công ty, Ia Lâu, Thu mua)
    if (r.leaf && ['cuTruoc', 'cuLuong', 'cuChua'].includes(k) && !E.FG_CU_ROWS.includes(r.id)) return '<td></td>';
    const editable = r.leaf && canE && (E.FG_SUM_INPUT.includes(k) || (k === 'cb' && !r.cbAuto));
    // Ô tự lấy từ tháng trước (chữ xám, để trống thì dùng số này)
    const fromPrev = (k === 'truoc' && r.truocAuto) || (k === 'cuTruoc' && r.cuTruocAuto) || (k === 'canu' && r.canuAuto) || (k === 'kt' && r.ktAuto) || (k === 'cnl' && r.cnlAuto) || (k === 'chua' && r.chuaAuto);
    if (!editable) {
      const auto = k === 'truoc' && r.truocAuto ? ' title="Tự lấy từ “chưa chế biến chuyển” của tháng trước"' : k === 'cuTruoc' && r.cuTruocAuto ? ' title="Tự lấy từ “cán ủ chưa chế biến chuyển” của tháng trước"' : CU_TIP[k] && k !== 'canu' ? ` title="${CU_TIP[k]}"` : k === 'cb' && r.cbAuto && r.leaf ? ' title="Tự cộng từ phiếu nhập kho ngày"' : '';
      return `<td class="r${k === 'cl' || k === 'cuChua' ? ' b' : ''}${(k === 'cuChua' || k === 'cuLuong' || k === 'ktLuong') && r[k] < -1e-9 ? ' warnc' : ''}${fromPrev || (k === 'cb' && r.cbAuto && r.leaf) ? ' muted' : ''}"${auto}>${t3(r[k])}</td>`;
    }
    const v = fromPrev ? '' : (Math.abs(+r[k] || 0) < 1e-9 ? '' : r[k]);
    const over = k === 'canu' && r.cuOver;
    const ph = fromPrev ? n3(r[k]) : '';
    // Ô kiểu chữ: gõ 21,004 hay 21.004 đều là 21,004 tấn (ô kiểu số của trình duyệt tiếng Việt hiểu dấu chấm là dấu nghìn)
    return `<td class="r"><input type="text" inputmode="decimal"${over ? ' class="sl-in bad" style="margin:0"' : ''} id="kcs-${r.id}-${k}" data-act="kcs-set" data-row="${r.id}" data-f="${k}" value="${esc(v === '' ? '' : (+v).toLocaleString('vi-VN', { maximumFractionDigits: 3, useGrouping: false }))}" placeholder="${esc(ph)}"${over ? ` title="Cán ủ (${n3(r.canu)}) lớn hơn SL khai thác quy khô (${n3(r.kt)}) của dòng"` : ph ? ` title="Để trống: ${k === 'kt' ? 'tự cộng quy khô cả tháng (Giao nhận mủ / Thu mua)' : k === 'chua' ? 'tự tính = tồn đầu kỳ + nhập trong kỳ (quy khô) − SL chế biến' : k === 'canu' ? 'tự cộng sản lượng phân hệ Cán ủ' : k === 'cnl' ? (E.FG_NL_GIVER[r.id] ? 'tự lấy = SL chế biến ngoại lệ chưa có nguyên liệu (chưa chế biến chuyển = 0)' : 'tự lấy = tổng chuyển sang ngoại lệ (tận thu) cùng nhóm, trừ vào chưa chế biến chuyển') : 'tự lấy của tháng trước'}"` : ''} style="width:96px" aria-label="${esc(r.label)} · ${esc(COLS.find(c => c[0] === k)[1])}"></td>`;
  }

  // Thành Công: Biên bản đối chiếu mủ nguyên liệu và mủ thành phẩm (như mẫu in của nhà máy)
  function bbView() {
    const S = E.bbSummary(App.D(), App.pid), canE = App.can('goods.edit');
    const [y, m] = App.pid.split('-');
    const TIP = { kt: 'Tự cộng từ Giao nhận mủ (số nhà máy xác nhận)', qk: 'Tự cộng từ Giao nhận mủ (kg nhà máy nhận × DRC)', truoc: 'Tự lấy “chưa chế biến chuyển” của tháng trước', c3L: 'Tự cộng từ phiếu nhập kho ngày', c10: 'Tự cộng từ phiếu nhập kho ngày', cRSS: 'Tự cộng từ phiếu nhập kho ngày' };
    const td = (r, k) => {
      if (r.head) return '<td></td>';
      const v = r[k], auto = r.auto && r.auto[k];
      if (canE && r.inputs.includes(k)) {
        const ph = auto ? E.fmtNum(v, 3) : '';
        return `<td class="r"><input type="number" min="0" step="0.001" inputmode="decimal" data-act="bb-set" data-row="${r.id}" data-f="${k}" value="${auto || Math.abs(+v || 0) < 1e-9 ? '' : esc(v)}" placeholder="${esc(ph)}"${auto ? ` title="${esc(TIP[k] || '')} — để trống dùng số này"` : ''} style="width:100px" aria-label="${esc(r.label)} · ${esc(E.BB_COLS.find(c => c[0] === k)[1])}"></td>`;
      }
      if (k === 'cl' && (v == null || (r.lvl === 3 && r.parent === 'DT'))) return '<td></td>';
      return `<td class="r${k === 'cl' ? ' b' : ''}${auto ? ' muted' : ''}"${auto && TIP[k] ? ` title="${esc(TIP[k])}"` : ''}>${t3(v)}</td>`;
    };
    const rows = S.rows.map(r => `<tr class="${r.lvl === 0 ? 'kcs-l0' : r.lvl === 1 ? 'kcs-l1' : r.lvl === 2 && !r.raw ? 'kcs-l2' : ''}"><td class="sc" style="padding-left:${8 + (r.lvl === 3 ? 24 : r.lvl * 8)}px">${esc(r.label)}</td>${E.BB_COLS.map(([k]) => td(r, k)).join('')}
      <td>${r.head ? '' : canE ? `<input type="text" data-act="bb-set" data-row="${r.id}" data-f="note" value="${esc(r.note || '')}" style="width:120px" aria-label="${esc(r.label)} · ghi chú">` : esc(r.note || '')}</td></tr>`).join('');
    const L = E.BB_LINES.length;
    return `
      <div class="toolbar"><div class="grow"><b>BIÊN BẢN ĐỐI CHIẾU MỦ NGUYÊN LIỆU VÀ MỦ THÀNH PHẨM</b><div class="muted small">Tháng ${esc(+m)}/${esc(y)} · ĐVT: tấn</div></div>
        <button class="btn sm" data-act="xlsx" data-kind="kcs">↓ Xuất Excel (mẫu in)</button></div>
      ${S.warn.map(w => `<div class="banner warn">${esc(w)}</div>`).join('')}
      <div class="card flush"><div class="scroll tall sticky" data-sk="kcs"><table class="kcs small-tbl"><thead>
        <tr><th class="sc" rowspan="2">Chủng loại</th>${E.BB_COLS.slice(0, 3).map(([, l]) => `<th class="r" rowspan="2">${esc(l)}</th>`).join('')}<th class="c" colspan="${L}">SL chế biến</th>${E.BB_COLS.slice(3 + L).map(([, l]) => `<th class="r" rowspan="2">${esc(l)}</th>`).join('')}<th rowspan="2">Ghi chú</th></tr>
        <tr>${E.BB_LINES.map(([, l]) => `<th class="r">${esc(l)}</th>`).join('')}</tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td class="sc">TỔNG</td>${E.BB_COLS.map(([k]) => `<td class="r">${t3(S.total[k])}</td>`).join('')}<td></td></tr></tfoot></table></div></div>
      <p class="muted small">Chữ xám là số tự tính, ô để trống thì dùng số này:
        <br>• Nguyên liệu và quy khô của mủ nước loại 1 / 2, mủ đông, chén, dây: tự cộng từ Giao nhận mủ (nhà máy xác nhận × DRC).
        <br>• SL chế biến: tự cộng từ phiếu nhập kho ngày. SVR3L, SVR5 vào dây chuyền SVR 3L; SVR10, ngoại lệ vào SVR 10; RSS3 vào RSS. Đông tạp nhập phân bổ dây chuyền SVR 10 cho mủ đông, chén, dây (không nhập thì dòng nhóm lấy theo phiếu: ${esc(F.t(S.rows.find(r => r.id === 'DT').slipC10 || 0))} t).
        <br>• Tháng trước chuyển sang: để trống thì lấy “chưa chế biến chuyển” của tháng trước.
        <br>• Chênh lệch CB/KT = SL chế biến + chưa chế biến − tháng trước − quy khô; cộng cán ủ ở mủ nước, trừ ở đông tạp. SVR5 tính chung với SVR3L.</p>`;
  }
  App.on('change', 'bb-set', el => App.run(() => A.saveBB(App.pid, el.dataset.row, el.dataset.f, el.value)));

  App.goodsSummaryView = () => {
    if (E.BB) return bbView();
    const S = E.fgSummary(App.D(), App.pid);
    const canE = App.can('goods.edit');
    const [y, m] = App.pid.split('-');
    const rows = S.rows.map(r => {
      const cls = r.lvl === 0 ? 'kcs-l0' : r.lvl === 1 ? 'kcs-l1' : r.lvl === 2 ? 'kcs-l2' : '';
      return `<tr class="${cls}"><td class="sc" style="padding-left:${8 + (r.lvl === 3 ? 24 : r.lvl * 8)}px">${esc(r.label)}</td>${COLS.map(([k]) => cell(r, k, canE)).join('')}
        <td>${canE ? `<input type="text" id="kcs-${r.id}-note" data-act="kcs-set" data-row="${r.id}" data-f="note" value="${esc(r.note)}" style="width:140px" aria-label="${esc(r.label)} · ghi chú">` : esc(r.note)}</td></tr>`;
    }).join('');
    const um = Object.entries(S.unmapped);
    return `
      <div class="toolbar"><div class="grow"><b>SẢN LƯỢNG KHAI THÁC & CHẾ BIẾN NĂM ${esc(y)}</b><div class="muted small">Tháng ${esc(m)}.${esc(y)} · ĐVT: tấn</div></div>
        <button class="btn sm" data-act="xlsx" data-kind="kcs">↓ Xuất Excel</button></div>
      ${um.length ? `<div class="banner warn">Có số trên phiếu nhập kho ngày chưa thuộc dòng nào của bảng: ${um.map(([k, q]) => `${esc(k)} ${F.t(q)} t`).join('; ')}.</div>` : ''}
      <div class="card flush"><div class="scroll tall sticky" data-sk="kcs"><table class="kcs small-tbl"><thead><tr><th class="sc">Chủng loại</th>${COLS.map(([, l]) => `<th class="r">${esc(l)}</th>`).join('')}<th>Ghi chú</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td class="sc">TỔNG</td>${COLS.map(([k]) => `<td class="r">${t3(S.total[k])}</td>`).join('')}<td></td></tr></tfoot></table></div></div>
      <p class="muted small">SL chế biến (chữ xám) tự cộng từ phiếu nhập kho ngày: ${App.E.FG_SUM_ROWS.some(r => r.id === 'N_10') ? `SVR10 ${App.esc(App.E.SLIP_UNITS.cty)} dây chuyền 2 tấn tính vào mủ nước, dây chuyền 1,5 tấn tính vào đông tạp; ngoại lệ ${App.esc(App.E.SLIP_UNITS.cty)} tính vào dây.` : `SVR10 ${App.esc(App.E.SLIP_UNITS.cty)} tính vào đông tạp; ngoại lệ ${App.esc(App.E.SLIP_UNITS.cty)} tính vào ngoại lệ (tận thu).`} Dòng không có phiếu ngày (SVR10 kim loại, gia công…) nhập tay.${App.E.FG_KT_ROWS.length ? ' SL khai thác quy khô theo KCS (chữ xám) tự cộng quy khô cả tháng: Giao nhận mủ (bằng Tổng tháng lái xe) — mủ nước vào SVR3L, tạp/chén + đông khối vào SVR10 đông tạp Công ty, dây + NL vào ngoại lệ của Dây; Thu mua — mủ nước vào SVR3L, mủ đông tạp vào SVR10; nhập tay thì dùng số nhập.' : ''}
        “Tháng trước chuyển sang” để trống thì tự lấy “chưa chế biến chuyển” của tháng trước. Tồn cán ủ — dòng SVR10 đông tạp của Công ty, Ia Lâu, Thu mua: mủ nước cán ủ SVR10 tự cộng sản lượng phân hệ Cán ủ của đơn vị; cán ủ tính lương = thành phẩm SVR10 trong kỳ; cán ủ chưa chế biến chuyển = tháng trước chuyển sang + cán ủ trong tháng − SL chế biến. Cán ủ tháng trước chuyển sang để trống thì lấy của tháng trước (tháng 10/2026 nhập số ban đầu). SL quy khô tính lương = SL chế biến − tháng trước chuyển sang. Chưa chế biến chuyển sang tháng sau (mọi loại) để trống thì tự tính = tồn đầu kỳ (tháng trước chuyển sang) + nhập trong kỳ (quy khô) − SL chế biến (thành phẩm nhập kho); tháng sau tự lấy làm tháng trước chuyển sang. Cán ủ (chỉ đông tạp) không được lớn hơn SL khai thác quy khô của dòng — lớn hơn thì ô hiện đỏ. Chênh lệch CB/KT = SL chế biến + chưa chế biến − tháng trước − khai thác, cộng cán ủ ở mủ nước (chuyển đi) và trừ ở đông tạp (nhận vào). Mủ đông tạp chuyển ngoại lệ để trống thì tự lấy: ngoại lệ (tận thu) nhận đúng phần ra thành phẩm chưa có nguyên liệu (chưa chế biến chuyển = 0), SVR10 đông tạp cùng nhóm chuyển đi bằng số đó (chưa chế biến chuyển giảm tương ứng).</p>`;
  };
  App.on('change', 'kcs-set', el => App.run(() => A.saveFGSum(App.pid, el.dataset.row, el.dataset.f, el.value)));
})();

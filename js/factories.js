/* Danh sách nhà máy. Mỗi nhà máy một cơ sở dữ liệu IndexedDB riêng (danh mục, phiếu, chấm công không dùng chung);
   cùng quy trình nên dùng chung các phân hệ. Nhà máy đang chọn lưu trên trình duyệt, đổi nhà máy thì mở lại ứng dụng. */
(function (root) {
  'use strict';
  const LIST = [
    // demo: true → CSDL trống thì nạp dữ liệu mẫu (Chư Sê: Excel T08–T10/2026; Thành Công: bảng lương T09/2026); còn lại chỉ nạp danh mục cơ bản
    // Chư Sê không có các tổ chấm theo 2 loại mủ RSS1-3 / SVR3L-5 của Thành Công
    // regions: số khu vực KV1…KVn của nhà máy
    // qkMerge: Giao nhận ngày gộp tạp/chén, đông khối, dây một cột, một ô DRC (Thành Công); không bật thì mỗi loại mủ một cột
    // qkInput: Giao nhận ngày nhập quy khô (kg) từng loại mủ của từng dòng đội · KV, app tự tính DRC = quy khô ÷ nguyên liệu (Chư Sê)
    // tripSheet: Giao nhận mủ có nút xuất bảng giao nhận theo mẫu Excel (ngày × đội × KV × lái xe)
    // thuMua: Giao nhận mủ có phiếu Thu mua (như Thành Công)
    // ketChuyen: sản lượng kết chuyển sang năm sau (tính riêng, ghi nhận ở Bảng lương A1) — nhập ở phiếu Nhập kho (từng loại mủ), Giao nhận ngày (quy khô ngày, dùng chung
    //   cho Đánh đông và Lái xe), Cán ủ (tấn từng cột); Xe nâng pallet và xúc lật cán ủ tự theo Nhập kho / Cán ủ, lái máy xuất hàng không kết chuyển; phần trong năm = tổng − kết chuyển
    { id: 'chuse', name: 'Chư Sê', db: 'nhaplieu-chuse-demo', demo: true, regions: 6, qkInput: true, tripSheet: true, thuMua: true, ketChuyen: true, hide: ['tc_sx', 'tc_vt'] },
  ];
  // Bản thử (demo): chỉ NM Chư Sê, CSDL riêng trên trình duyệt người xem
  const KEY = 'nhaplieu:factory';
  const byId = id => LIST.find(f => f.id === id);
  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  // Trang kiểm thử đặt cố định window.NHAPLIEU_FACTORY trước khi nạp file này (không đổi lựa chọn đã lưu)
  let cur = byId(root.NHAPLIEU_FACTORY) || byId(load()) || LIST[0];

  const Factories = {
    LIST, byId,
    get cur() { return cur; },
    // Đặt nhà máy đang chọn (không mở lại CSDL — gọi App.start / tải lại trang sau đó)
    select(id) {
      const f = byId(id);
      if (!f) throw new Error('Không có nhà máy ' + id);
      cur = f;
      try { localStorage.setItem(KEY, JSON.stringify(id)); } catch (e) { /* bỏ qua */ }
      return f;
    },
    full: (f = cur) => 'NM CBCS ' + f.name,
    // Tên cột mã định danh (lưu ở employees.mst): "Mã số thuế" hoặc tên riêng của nhà máy (Thành Công: "Số CCDC"); nhận nhà máy hoặc mã nhà máy
    mstLabel: (f = cur) => ((typeof f === 'string' ? byId(f) : f) || {}).mstLabel || 'Mã số thuế',
    upper: s => s.toLocaleUpperCase('vi-VN'),
  };
  root.Factories = Factories;
})(typeof window !== 'undefined' ? window : globalThis);

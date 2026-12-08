# Nhập liệu nhà máy — bản thử (NM Chư Sê)

Bản thử để xem và bấm thử các phần thay đổi, **không chứa dữ liệu thật**. Chỉ có NM Chư Sê.

- Dữ liệu chỉ lưu trong trình duyệt của người xem (IndexedDB), không gửi đi đâu. Mỗi người thử trên máy mình, không thấy dữ liệu của người khác.
- Lần đầu mở, app chỉ có danh mục cơ bản (tổ, khu vực KV1–KV6, đội nhận mủ, tháng hiện tại) và **3 lái xe, 3 xe mẫu với tên, biển số giả** để thử nhập phiếu.
- Muốn làm lại từ đầu: nút **Dữ liệu** (góc phải trên) › Xóa toàn bộ dữ liệu.

## Thử phần Kết chuyển sang năm sau trên phiếu Giao nhận mủ

1. **Lái xe nhập phiếu:** chọn *Vai trò* = **Lái xe** trên thanh trên cùng › Giao nhận mủ › **＋ Nhập phiếu mới**.
   Chọn đội, nhập kg từng loại mủ theo KV như bình thường. Nếu có kết chuyển, bấm **＋ Kết chuyển** ở khối *Kết chuyển sang năm sau*
   rồi nhập kg tươi theo KV × loại mủ (giống bảng nhập thường). Lưu phiếu.
2. **Nhà máy xác nhận:** đổi *Vai trò* = **Nhà máy / kho** › tab *Nhà máy xác nhận* › **Xác nhận**. Hộp xác nhận có thêm phần
   *Kết chuyển* với ô **XN kết chuyển** từng loại mủ (mặc định bằng số lái xe ghi, sửa nếu thực nhận khác).
3. **Giao nhận ngày:** đổi *Vai trò* = **Văn phòng / kế toán** › tab *Giao nhận ngày* › chọn ngày. Nhập quy khô của dòng đội · KV ở bảng trên
   (như bình thường); bảng **Kết chuyển sang năm sau** bên dưới tự tính quy khô kết chuyển = kg nhà máy nhận kết chuyển × DRC của cùng dòng đội · KV.

Kết chuyển là luồng riêng: không cộng vào số giao nhận thường, quy khô thường và lương hiện tại không đổi.

## Chạy trên máy

Mở `index.html` qua một máy chủ tĩnh bất kỳ, ví dụ `python -m http.server 8080` rồi vào http://127.0.0.1:8080/.

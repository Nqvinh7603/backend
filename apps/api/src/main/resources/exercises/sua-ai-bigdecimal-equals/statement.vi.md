Mỗi dòng stdin là một hoá đơn `invoiceId due paid`: số phải trả và số khách đã trả, dạng thập phân (ví dụ `250000`, `99.90`). Hai bên ghi số theo cách khác nhau, nên cùng một số tiền có thể có số chữ số thập phân khác nhau.

Với mỗi hoá đơn, in `invoiceId MATCH` khi trả đủ, `invoiceId UNDERPAID <thiếu>` khi trả thiếu, `invoiceId OVERPAID <thừa>` khi trả thừa (số tiền in 2 chữ số thập phân). Dòng cuối là `matched <số hoá đơn khớp>/<tổng số hoá đơn>`.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

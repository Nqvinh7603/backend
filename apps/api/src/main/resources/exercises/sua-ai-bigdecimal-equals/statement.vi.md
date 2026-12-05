Kế toán đối soát 2.000 hoá đơn mỗi ngày; hai bên ghi cùng một số tiền với số chữ số thập phân khác nhau (`100` và `100.00`).

**Yêu cầu**

So số phải trả với số đã trả của từng hoá đơn.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng là `invoiceId due paid`, hai số tiền dạng thập phân (ví dụ `250000`, `99.90`).
- Đầu ra: `invoiceId MATCH` khi trả đủ, `invoiceId UNDERPAID <thiếu>` khi trả thiếu, `invoiceId OVERPAID <thừa>` khi trả thừa; số tiền in 2 chữ số thập phân.
- Dòng cuối: `matched <số hoá đơn khớp>/<tổng số hoá đơn>`.

**Giới hạn**

- Số tiền không âm; cùng một số tiền có thể có số chữ số thập phân khác nhau.

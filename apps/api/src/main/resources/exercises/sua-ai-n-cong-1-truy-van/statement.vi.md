Báo cáo in mỗi đơn hàng kèm tên khách. Dữ liệu đọc qua hai repository giả lập; mỗi lần gọi một phương thức của repository là một truy vấn:

- `OrderRepository.findAll()`: mọi đơn, theo mã đơn tăng dần;
- `CustomerRepository.findById(id)` và `CustomerRepository.findAllById(ids)`: một khách / nhiều khách theo mã.

Stdin có các dòng `customer ID NAME` và `order ID CUSTOMER_ID AMOUNT` (mỗi đơn có khách tồn tại; tối đa 1000 dòng). Harness nạp dữ liệu rồi gọi `invoiceLines`, in từng dòng nó trả về, rồi in `query budget ok` nếu báo cáo dùng tối đa 2 truy vấn, ngược lại `query budget exceeded: N`.

Mỗi dòng báo cáo là `ORDER_ID NAME AMOUNT`, theo thứ tự của `findAll()`. Báo cáo phải dùng tối đa 2 truy vấn, dù có bao nhiêu đơn.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Chỉ cần sửa `invoiceLines`; harness (hai repository, `main`) giữ nguyên.

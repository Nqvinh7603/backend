Báo cáo hoá đơn in tới 1000 đơn hàng kèm tên khách, và chỉ được dùng tối đa 2 truy vấn dù có bao nhiêu đơn.

**Yêu cầu**

Mỗi lần gọi một phương thức repository là một truy vấn: `OrderRepository.findAll()` (mọi đơn, theo mã tăng dần), `CustomerRepository.findById(id)`, `CustomerRepository.findAllById(ids)`.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra. Chỉ sửa `invoiceLines`; harness (hai repository, `main`) giữ nguyên.

**Đầu vào / Đầu ra**

- Đầu vào: các dòng `customer ID NAME` và `order ID CUSTOMER_ID AMOUNT`.
- Đầu ra: mỗi đơn một dòng `ORDER_ID NAME AMOUNT`, theo thứ tự của `findAll()`.
- Dòng cuối (harness in): `query budget ok` nếu dùng tối đa 2 truy vấn, ngược lại `query budget exceeded: N`.

**Giới hạn**

- Tối đa 1000 dòng; khách của mỗi đơn đều tồn tại.

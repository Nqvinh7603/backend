Hệ thống gửi email nhắc thanh toán hoá đơn. Stdin có các dòng:

- `customer ID NAME`: một khách hàng (mọi dòng `customer` đứng trước các dòng `invoice`);
- `invoice INV ID`: hoá đơn `INV` của khách `ID`.

Với mỗi hoá đơn, theo thứ tự vào, in `INV NAME`. Khách có thể đã bị xoá khỏi danh sách: khi đó in `INV deleted`. Tối đa 1000 dòng.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

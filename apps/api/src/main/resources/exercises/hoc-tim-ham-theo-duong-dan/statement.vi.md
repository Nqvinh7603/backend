Spring giữ một bảng các mẫu như `/api/expenses/{id}`. Mỗi request tới, nó tìm mẫu khớp với đường dẫn rồi lấy giá trị của `id` đưa cho hàm của bạn.

**Yêu cầu**

Viết hàm `match(pattern, path)`. Đường dẫn khớp với mẫu thì trả về tên và giá trị của biến, không khớp thì trả về `404`.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là mẫu, có đúng một biến đặt trong `{ }`. Mỗi dòng sau là một đường dẫn, đọc tới khi hết.
- Đầu ra: mỗi đường dẫn một dòng, `id = 7` hoặc `404`.
- Khớp nghĩa là: số phần giữa các dấu `/` bằng nhau, phần cố định giống hệt (có phân biệt chữ hoa, chữ thường), còn biến nhận bất kỳ giá trị nào.

**Giới hạn**

- 1 đến 20 đường dẫn; mỗi đường dẫn bắt đầu bằng `/`, không kết thúc bằng `/`, không có phần nào trống.

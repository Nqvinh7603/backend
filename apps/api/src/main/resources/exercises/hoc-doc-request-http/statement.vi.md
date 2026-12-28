Server nhận một request là nhận một dãy dòng chữ. Trước khi làm gì khác, nó phải đọc ra người gọi muốn gì.

**Yêu cầu**

In ra method, đường dẫn, và giá trị của một header cho trước.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là tên header cần tìm. Từ dòng thứ hai là request: dòng đầu dạng `GET /hello HTTP/1.1`, rồi các dòng header `Tên: giá trị`, rồi có thể có một dòng trống và body.
- Đầu ra: ba dòng, lần lượt là method, đường dẫn (giữ cả phần sau dấu `?` nếu có), và giá trị header đã bỏ khoảng trắng hai đầu.
- Tên header không phân biệt chữ hoa, chữ thường.
- Không có header đó thì dòng thứ ba in `-`.

**Giới hạn**

- Tối đa 30 dòng; mỗi header chỉ xuất hiện một lần.

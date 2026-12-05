Cache LRU trước một dịch vụ chậm giữ tối đa N cặp khoá–giá trị, N tới 1000.

**Yêu cầu**

Khi thêm khoá mới lúc cache đầy, bỏ khoá **lâu nhất chưa được dùng**. `get` hay `put` một khoá đều tính là dùng khoá đó.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là N; mỗi dòng sau là một lệnh.
- `put K V`: đặt giá trị V cho khoá K (khoá đã có thì cập nhật).
- `get K`: in V, hoặc `miss` nếu khoá không có.
- `keys`: in `keys` rồi các khoá trong cache, từ lâu nhất chưa dùng tới vừa dùng nhất, cách nhau một dấu cách.

**Giới hạn**

- 1 ≤ N ≤ 1000; tối đa 10.000 lệnh.

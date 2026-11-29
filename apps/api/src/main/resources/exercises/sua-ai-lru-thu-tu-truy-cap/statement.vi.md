Cache LRU giữ tối đa N cặp khoá–giá trị. Khi thêm một khoá mới lúc cache đã đầy, cache bỏ khoá **lâu nhất chưa được dùng**. `get` hay `put` một khoá đều tính là dùng khoá đó.

Dòng đầu stdin là N (1 ≤ N ≤ 1000). Mỗi dòng sau là một lệnh (tối đa 10.000 lệnh):

- `put K V`: đặt giá trị V cho khoá K (khoá đã có thì cập nhật);
- `get K`: in V, hoặc `miss` nếu khoá không có trong cache;
- `keys`: in `keys` rồi các khoá trong cache, từ lâu nhất chưa dùng tới vừa dùng nhất, cách nhau một dấu cách.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

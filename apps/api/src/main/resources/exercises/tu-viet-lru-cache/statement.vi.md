Dịch vụ sản phẩm giữ tối đa 15.000 mục trong bộ nhớ. Khi đầy, mục **lâu nhất chưa dùng** bị bỏ.

**Yêu cầu**

Viết `LruCache` bằng `HashMap` và danh sách liên kết đôi, `get` và `put` đều O(1). Đây là bài tự viết: đừng dùng `LinkedHashMap`.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là sức chứa C. Mỗi dòng sau một lệnh.
- `get KEY`: in giá trị, hoặc `miss`. Đọc trúng tính là vừa dùng.
- `put KEY VALUE`: thêm mới hoặc ghi đè, không in gì. Cả hai đều tính là vừa dùng. Chỉ khi thêm khoá mới vào cache đã đầy thì mới bỏ mục lâu nhất chưa dùng.
- `size`: in `size N`, N là số mục đang giữ.

**Giới hạn**

- 1 ≤ C ≤ 15.000; tối đa 40.000 lệnh, phải xong trong 2 giây.

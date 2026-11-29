Ứng dụng giữ danh sách khách VIP trong một `HashSet<Customer>`. Mỗi khách có mã `id` cố định và số điện thoại có thể đổi. Mỗi dòng stdin là một lệnh (tối đa 1000 lệnh):

- `customer ID PHONE`: tạo khách mới (mã không trùng);
- `phone ID PHONE`: khách đổi số điện thoại;
- `vip ID`: đưa khách vào danh sách VIP (đã là VIP thì không đổi gì);
- `check ID`: in `ID vip` hoặc `ID regular`;
- `count`: in `vips N`, số khách VIP khác nhau.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

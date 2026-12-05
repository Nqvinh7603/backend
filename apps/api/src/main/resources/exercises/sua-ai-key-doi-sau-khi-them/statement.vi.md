Ứng dụng giữ danh sách khách VIP trong một `HashSet<Customer>`; mỗi khách có mã cố định và số điện thoại có thể đổi.

**Yêu cầu**

Xử lý các lệnh; khách đã vào VIP vẫn là VIP sau khi đổi số điện thoại.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng một lệnh.
- `customer ID PHONE`: tạo khách mới (mã không trùng).
- `phone ID PHONE`: khách đổi số điện thoại.
- `vip ID`: đưa khách vào VIP (đã là VIP thì không đổi gì).
- `check ID`: in `ID vip` hoặc `ID regular`.
- `count`: in `vips N`, số khách VIP khác nhau.

**Giới hạn**

- Tối đa 1000 lệnh.

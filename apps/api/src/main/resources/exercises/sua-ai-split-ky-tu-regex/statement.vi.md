Hệ thống nhận file sao kê từ hơn 20 ngân hàng, mỗi ngân hàng dùng một ký tự phân cách riêng.

**Yêu cầu**

Cộng tổng tiền theo tài khoản, dùng đúng ký tự phân cách ở dòng đầu.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là ký tự phân cách; mỗi dòng sau là `tài khoản<phân cách>số tiền`, số tiền nguyên (có thể âm).
- Đầu ra: mỗi tài khoản một dòng `tài khoản tổng`, theo thứ tự chữ cái của tài khoản.

**Giới hạn**

- Ký tự phân cách là đúng một ký tự, không phải chữ, số hay khoảng trắng.
- Tối đa 1000 dòng; |số tiền| ≤ 10^12.

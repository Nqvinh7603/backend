Thêm luồng quên mật khẩu: người dùng nhập email, nhận mã 6 số, rồi đặt mật khẩu mới bằng mã đó.

**Thay đổi**
- `POST /api/auth/password/forgot`: tạo mã 6 số hạn 30 phút, lưu vào `password_reset_token` và gửi qua email. Email chưa đăng ký thì trả 404 để người dùng biết mình gõ nhầm.
- `POST /api/auth/password/reset`: tìm mã, hash mật khẩu mới bằng `PasswordEncoder` rồi cập nhật user trong một transaction.
- Mã 6 số thay cho link dài để người dùng gõ tay trên điện thoại dễ hơn.

**Kiểm thử**
- Unit test: email có tồn tại thì gửi đúng 1 mail; email lạ trả `false`.
- Đặt lại bằng mã đúng thì đăng nhập được bằng mật khẩu mới; mã sai ném `InvalidResetTokenException`.

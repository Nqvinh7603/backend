**Request changes.** Mã đặt lại đoán được hoặc tính trước được, và đã phát ra là dùng mãi, nên tài khoản nào cũng có thể bị chiếm qua luồng này.

**Chặn merge**
- `PasswordResetService.java:15` và `:35` sinh mã bằng `java.util.Random` với 1.000.000 giá trị; không giới hạn số lần thử thì dò hết trong khoảng một giờ, còn `:36` lưu mã dạng plain text.
- `PasswordResetService.java:43` nhận mọi mã đã lưu mà không kiểm `expiresAt`, `:47` đổi mật khẩu nhưng không xoá mã, nên mã dùng lại được mãi mãi.

**Nên sửa**
- `AuthController.java:30` trả 202 cho email đã đăng ký và 404 cho email lạ, ai cũng dò được email nào có tài khoản.

**Điểm tốt**
- Mật khẩu mới được hash bằng `PasswordEncoder` có sẵn, `ResetPasswordRequest` được validate bằng `@Valid`.
- `resetPassword` nằm trong một transaction, nên việc đổi mật khẩu và xử lý mã có thể làm nguyên tử.

**Test nên thêm**
- Đặt lại bằng mã có `expiresAt` đã qua, và bằng mã đã dùng một lần: cả hai phải thất bại.
- `forgotPassword` trả cùng status và body cho email có thật và email lạ.

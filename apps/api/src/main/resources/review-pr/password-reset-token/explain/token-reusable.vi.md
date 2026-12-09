# Mã không bao giờ hết hạn và dùng lại được

`requestReset` lưu hạn 30 phút, nhưng `resetPassword` chỉ kiểm mã có tồn tại: không so `expiresAt` với hiện tại, cũng không xoá mã. Email đặt lại nằm trong hộp thư dùng chung, bị forward hay nằm trong kho lưu trữ mail vài tháng sau vẫn đổi được mật khẩu, kể cả khi chủ tài khoản đã dùng nó. Mã còn tích tụ dần, mỗi lần bấm "quên mật khẩu" lại thêm một mã hợp lệ cho kẻ tấn công đoán.

Sửa: trong `resetPassword`, từ chối mã có `expiresAt` đã qua, và xoá mã (hoặc đánh dấu đã dùng) trong cùng transaction đổi mật khẩu. Xoá luôn các mã khác còn tồn của user, và thu hồi các phiên đăng nhập để kẻ đã vào được tài khoản bị đẩy ra.

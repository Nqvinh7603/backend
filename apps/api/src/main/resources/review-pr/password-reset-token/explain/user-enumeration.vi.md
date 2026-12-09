# Response cho ai cũng biết email nào có tài khoản

Email đã đăng ký nhận `202`, email lạ nhận `404`. Một script thử danh sách 100.000 email bị lộ là biết chính xác ai có tài khoản ở đây, rồi nhắm vào họ bằng credential stuffing hay phishing ("chúng tôi thấy có yêu cầu đặt lại mật khẩu cho tài khoản của bạn"). Với dịch vụ nhạy cảm, riêng việc có tài khoản đã là thông tin riêng tư.

Sửa: luôn trả cùng `202` với cùng nội dung, ví dụ "Nếu email đã đăng ký, chúng tôi đã gửi link đặt lại". Cho hai nhánh chạy lâu như nhau: gửi mail bất đồng bộ (hoặc qua hàng đợi sau khi commit) để email có thật không chậm hơn email lạ một cách đo được. Giới hạn tần suất endpoint theo IP và theo email.

# Retry không giới hạn, không backoff

`while (true)` không có số lần tối đa, không có thời gian chờ. Ở đây, cùng với lỗi retry trong transaction, một xung đột thành hàng trăm câu UPDATE thất bại. Kể cả khi đã đưa retry ra ngoài, 1.000 người tranh một dòng voucher và retry ngay lập tức sẽ lại đụng nhau ở vòng sau: số query nhân lên đúng lúc tải cao nhất, và request xui thử hàng trăm lần sau khi client đã bỏ cuộc.

Sửa: giới hạn số lần (3–5), chờ theo exponential backoff có jitter (20 ms, 40 ms, 80 ms cộng phần ngẫu nhiên), hết lượt thì trả 409 hoặc 503 để client thử lại sau. `@Retryable` của Spring Framework 7 hỗ trợ giới hạn số lần, delay, multiplier và jitter, đặt ở bean bên ngoài transaction.

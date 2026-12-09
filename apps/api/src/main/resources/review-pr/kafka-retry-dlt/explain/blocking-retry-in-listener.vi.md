# Sleep trong listener chặn vòng poll và gây rebalance

Listener chạy trên thread của consumer, và `poll()` chỉ được gọi lại khi listener trả về. Một record lỗi ngủ 1 + 2 + 4 + 8 + 16 = 31 s, cộng thêm sáu lần timeout của API. Khi API hoá đơn điện tử sập, record nào cũng lỗi như nhau: khoảng mười record sau, consumer đã 5 phút không poll (`max.poll.interval.ms`), bị đá khỏi group và partition của nó chuyển sang pod khác. Pod đó đọc lại từ offset đã commit gần nhất, gặp đúng sự cố đó, ngủ và cũng bị đá ra. Cả group dành thời gian sự cố để rebalance và mọi partition đứng yên.

Sửa: không chờ trên thread của consumer. Dùng retry không chặn (`@RetryableTopic` với exponential backoff bắt đầu 1 s): record lỗi sang delay topic, partition chính vẫn chạy tiếp. Retry chặn qua `DefaultErrorHandler` chỉ ổn khi tổng thời gian chờ nhỏ hơn nhiều so với `max.poll.interval.ms`.

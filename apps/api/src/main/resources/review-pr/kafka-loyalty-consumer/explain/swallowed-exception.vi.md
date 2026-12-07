# Mọi lỗi bị nuốt, message coi như đã xong

`catch (Exception e)` rồi `log.warn` biến mọi lỗi thành "xử lý xong": DB chết 30 giây thì mọi event trong 30 giây đó bị bỏ, khách mất điểm, không retry, không DLQ, không cảnh báo, chỉ còn một dòng warn không có stack trace. Lỗi tạm thời (timeout, deadlock) và lỗi vĩnh viễn (JSON hỏng) bị xử lý như nhau.

Kể cả bỏ `catch`, exception ném trong task của `executor.submit` cũng chỉ nằm trong `Future` không ai đọc. Muốn retry thì exception phải ra tới listener container.

Sửa: để exception thoát khỏi listener (đã xử lý đồng bộ). Cấu hình `DefaultErrorHandler` với backoff (3 lần, chờ 1, 2, 4 giây, tối đa 10 giây) và `DeadLetterPublishingRecoverer` gửi sang `order.paid.DLT`; lỗi không thể thử lại (JSON hỏng) đánh dấu not-retryable để vào DLT ngay. Đo số message vào DLT và cảnh báo.

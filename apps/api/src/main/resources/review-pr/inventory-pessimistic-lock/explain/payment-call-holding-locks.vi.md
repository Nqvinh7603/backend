# Gọi thanh toán trong lúc đang giữ lock các dòng stock

`paymentClient.authorize` là lệnh gọi HTTP nằm trong method `@Transactional`, sau khi mọi row SKU đã bị lock. Nhà cung cấp thanh toán mất 3 giây thì mọi checkout khác có chung SKU phải chờ lock 3 giây, mỗi request giữ một connection DB trong lúc chờ. Một SKU hot với Hikari pool 10 connection là pool cạn trong vài giây, cả service ngừng trả lời. Commit lỗi sau khi authorize thành công thì tiền của khách bị giữ cho một đơn không tồn tại.

Sửa: giữ transaction thật ngắn. Giữ hàng trong một transaction rồi commit, gọi thanh toán khi không mở transaction nào, sau đó xác nhận đơn (hoặc trả hàng) trong một transaction ngắn thứ hai. Một job dọn các lần giữ hàng không được xác nhận.

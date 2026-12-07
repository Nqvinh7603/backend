# Cộng điểm không chống xử lý trùng

Kafka giao ít nhất một lần (at-least-once): consumer xử lý xong nhưng chưa kịp commit thì rebalance hay restart sẽ đọc lại record; producer retry cũng có thể ghi trùng event. `addPoints(customerId, amount)` không nhận id của event hay đơn, nên mỗi lần lặp lại cộng điểm thêm một lần. Rebalance giữa giờ cao điểm là hàng trăm khách được cộng điểm hai lần.

Sửa: truyền `eventId` (hoặc `orderId`) xuống, ghi vào bảng `processed_event` có khoá chính là id đó trong cùng transaction với việc cộng điểm. Insert trùng khoá thì bỏ qua. Cách khác: bảng sổ điểm có `unique (order_id)` và tính số dư từ sổ.

Chi trả cho merchant giờ chạy tự động mỗi 5 phút. Service chạy 3 replica nên `synchronized` cũ trên `payOut` không còn ngăn hai pod cùng trả cho một merchant; PR này thay nó bằng lock Redis dùng chung cho cả cluster.

**Thay đổi**
- `RedisLock`: mutex nhỏ trên Redis, dùng lại được. Mỗi lần giữ lock có token ngẫu nhiên và lease, pod chết giữa chừng không giữ lock mãi.
- `PayoutService.payOut`: bọc việc chi trả trong `withLock("payout:<merchantId>")`; merchant đang được pod khác trả thì trả về `SKIPPED`.
- `PayoutScheduler`: mỗi 5 phút trả cho mọi merchant còn số dư; một merchant lỗi không làm dừng cả lượt chạy.

**Kiểm thử**
- Chạy 3 instance local chung một Redis với 200 merchant: mỗi merchant được trả đúng một lần, các pod còn lại log `SKIPPED`.
- Kill một pod giữa lượt chạy: lock của nó hết hạn sau lease, lượt sau xử lý tiếp merchant đó.

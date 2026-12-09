**Request changes**: cơ chế idempotency chỉ đúng khi request tuần tự, còn đúng trường hợp nó cần xử lý (retry khi request đầu chưa xong) thì vẫn charge hai lần.

**Chặn merge**
- `PaymentService.java:42` và `V14__idempotency_record.sql:8`: tra key rồi mới lưu ở cuối, index không unique; retry đồng thời charge hai lần và lưu hai record.

**Nên sửa**
- `PaymentService.java:31`, `IdempotencyRecordRepository.java:8`: key tra trên toàn hệ thống, không gắn `user_id`; user này nhận được response thanh toán của user khác.
- `PaymentService.java:34`: gặp lại key thì replay mà không so body; cùng key với số tiền khác nhận 201 của lần cũ.
- `PaymentService.java:29`: `@Transactional` giữ connection DB suốt lời gọi cổng thanh toán; cổng chậm là cạn pool.

**Điểm tốt**
- Lưu nguyên response JSON để replay đúng như lần đầu, và cột key có độ dài khớp giới hạn 64 ký tự của header.

**Test nên thêm**
- Hai request cùng key chạy song song (`CountDownLatch`, gateway mock chậm 2 giây): gateway chỉ được gọi một lần, request thứ hai nhận 409 hoặc response đã lưu.
- Cùng key, khác số tiền: nhận 422.

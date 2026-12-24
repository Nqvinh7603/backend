# Redis lỗi là trang sản phẩm lỗi theo

Cache chỉ để tăng tốc, nhưng ở đây mọi lời gọi Redis nằm thẳng trên đường đọc: Redis chậm hay sập thì `get` ném `RedisConnectionFailureException` (hoặc treo tới hết timeout) và trang sản phẩm trả 500, dù Postgres vẫn chạy tốt. Lỗi ở bước `set` sau khi đã đọc DB xong cũng làm hỏng một response lẽ ra trả được. Entry cache hỏng cũng vậy: `fromJson` ném `IllegalStateException` thay vì bỏ entry đó và đọc lại từ DB.

Sửa: cache phải fail-open. Bọc đọc và ghi Redis trong try/catch, lỗi thì log, đếm metric và đi thẳng DB; đặt timeout ngắn (ví dụ `spring.data.redis.timeout: 200ms`) và circuit breaker để khi Redis sập không request nào chờ đủ timeout. Khi cache tắt, DB phải chịu được tải: giới hạn đồng thời ở nhánh miss.

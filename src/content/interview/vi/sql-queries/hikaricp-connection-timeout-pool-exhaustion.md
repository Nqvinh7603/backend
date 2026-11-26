---
title: "Lỗi \"Connection is not available, request timed out after 30000ms\" nghĩa là gì, bạn xử lý thế nào?"
level: mid
access: pro
order: 1140
tags: [connection-pool, hikaricp, troubleshooting]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-pool-sizing]
---

## Trả lời ngắn

Pool đã hết connection rảnh và thread chờ hết `connectionTimeout` (mặc định 30 giây) mà không ai trả. Gần như luôn do connection bị giữ quá lâu chứ không phải pool quá nhỏ: transaction dài, gọi HTTP/Kafka bên trong `@Transactional`, connection leak, hoặc DB đang chậm. Xem `active`/`idle`/`waiting` trong thông báo, metric `hikaricp.connections.usage`, rồi rút ngắn thời gian giữ connection.

## Giải thích sâu

### Gọi ngoài trong transaction

```java
@Transactional
public void checkout(Order o) {
    repo.save(o);
    paymentClient.charge(o);   // 800 ms giữ connection không làm gì
}
```

Thời gian giữ connection tăng theo latency của bên kia. Theo Little's Law, 10 connection mỗi cái giữ 1 s chỉ phục vụ được 10 req/s. Thí nghiệm: thêm 50 ms giữ connection làm 200 task chậm từ 55 ms lên 1.100 ms; với timeout 500 ms thì một nửa lỗi. Sửa: gọi ngoài trước (hoặc sau, qua outbox), chỉ mở transaction ngắn để ghi. Thêm `spring.jpa.open-in-view=false`, vì OSIV giữ connection suốt request.

### Pool không tự hồi phục sau sự cố DB

DB đã ổn mà `pending` vẫn cao thường do:

- Hàng đợi tồn đọng và retry dồn dập giữ tải cao.
- Connection chết lặng sau NAT/firewall, mỗi lần mượn phải chờ timeout TCP mới phát hiện.
- Leak giữ connection mãi.

Chẩn đoán: `usage` p99, log `leakDetectionThreshold`, `pg_stat_activity` tìm `idle in transaction`. Xử lý: giảm/giãn retry (backoff + jitter, circuit breaker), `connectionTimeout` ngắn để xả hàng đợi nhanh, `maxLifetime` ngắn hơn timeout mạng, `idle_in_transaction_session_timeout` phía PostgreSQL.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Có tăng pool lên 100 không?" — chỉ khi có người chờ **và** DB còn dư CPU/IO; nếu không chỉ đẩy nghẽn xuống DB.
- Ý Senior: `connectionTimeout` 30 s quá dài cho API; 1–3 s để fail fast và trả 503 thay vì treo thread.
- Đặt `statement_timeout`/query timeout để một query tệ không chiếm connection vô hạn.
- **Hiểu lầm thường gặp:** lỗi timeout pool nghĩa là DB chết — thường DB vẫn sống, ứng dụng mới là bên giữ connection.

---
title: "`maxLifetime` và `keepalive` của HikariCP giải quyết gì? Khác lỗi \"connection is not available\" thế nào?"
level: senior
access: pro_only
order: 640
subtopic: connection-pool
tier: extended
tags: [hikaricp, connection-pool, stale-connection, max-lifetime]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-connection-timeout-pool-exhaustion, hikaricp-pool-sizing, stale-tcp-connections-after-db-failover]
quiz:
  question: "Đêm qua DB restart, sáng nay app vẫn chạy. Thỉnh thoảng gặp `SQLException: connection closed`. Pool Hikari chưa báo timeout 30s. Nguyên nhân hợp lý nhất?"
  options:
    - "`maximumPoolSize` quá nhỏ nên thread chờ connection mới"
    - "Connection trong pool đã chết nhưng chưa bị loại; cần `maxLifetime`/`keepalive` và validation"
    - "Thiếu `@Transactional` nên connection không được trả về pool"
    - "Hikari không hỗ trợ PostgreSQL sau failover"
  answer: 1
  why: "Socket TCP có thể chết im sau failover mà pool vẫn giữ object JDBC. `maxLifetime` xoay connection định kỳ; `keepalive`/`connectionTestQuery` phát hiện sớm. Timeout 30s là chờ slot rảnh, khác lỗi dùng connection chết."
  wrong:
    - "Pool nhỏ thì thread phải chờ và gặp timeout 30s, mà lỗi đó chưa xuất hiện. Ở đây lỗi là dùng phải connection đã đóng."
    - "Không trả connection thì pool phải cạn và báo timeout, ở đây không có. Lỗi đến từ connection mở trước lúc DB restart."
    - "HikariCP chạy tốt với PostgreSQL. Nó chỉ cần được cấu hình để loại các connection mở từ trước lúc restart."
---

## Trả lời ngắn

**Not available** = pool cạn; **connection closed** = socket chết trong pool. Xoay bằng **`maxLifetime`** và **`keepalive`**.

```mermaid
flowchart TD
  E["Pool cạn<br/>chờ 30s"] --- S["Socket chết<br/>maxLifetime"]
```

**3 ý phải nói:**

1. Hai lớp lỗi: **cạn pool** vs **connection hỏng**.
2. `maxLifetime` < timeout kill phía DB/firewall (thường ~30 phút → đặt ~25–29 phút).
3. Sizing pool vẫn theo Little; xoay connection không thay giảm thời gian giữ.

## 1. Cấu hình gợi ý?

Giống nước trong bình: dù không ai uống, vài ngày vẫn đổi nước (`maxLifetime`), không chờ khách phàn nàn mới đổi.

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10
  max-lifetime: 1740000      # < idle timeout DB/LB
  idle-timeout: 600000
  keepalive-time: 120000     # HikariCP 4.0+
  connection-timeout: 30000
```

Chi tiết timeout khi pool cạn: [connection is not available](https://steelreed.com/interview/sql-queries/hikaricp-connection-timeout-pool-exhaustion/). Công thức kích thước: [pool sizing](https://steelreed.com/interview/sql-queries/hikaricp-pool-sizing/).

## 2. Khi nào cần validation?

- Failover, mạng flaky: rút `max-lifetime` tạm (vài phút) hoặc bật `keepalive`.
- `connectionTestQuery` / JDBC4 `isValid()`: Hikari dùng khi **checkout** nếu connection đã idle quá 500 ms.
- Không nhầm với **leak detection**: log khi giữ quá `leakDetectionThreshold`.

## 3. Phỏng vấn hay đối chiếu?

| Triệu chứng | Hướng xử lý |
|---|---|
| Spike đồng thời, thread block 30s | Rút transaction, bớt giữ connection |
| Lẻ tẻ sau maintenance | `maxLifetime`, `keepalive`, kiểm failover |
| Connection tăng mãi trên DB | Leak detection, đóng stream/ResultSet |

## Câu hỏi nối tiếp

- **PgBouncer transaction mode?** App giữ connection tới PgBouncer, còn PgBouncer cho mượn server connection theo từng transaction. Đặt `maxLifetime` dưới `client_idle_timeout` nếu có bật (mặc định tắt).
- **Tăng `maxLifetime` lên vài giờ?** Dễ trúng connection chết im sau LB idle timeout.
- **Bẫy:** "Tăng `maximumPoolSize` hết lỗi connection closed." Pool lớn không sửa socket chết; có thể che leak thật.
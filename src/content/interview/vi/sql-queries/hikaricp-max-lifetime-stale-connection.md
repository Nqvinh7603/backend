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
  why: "Socket TCP có thể đứt mà không báo lỗi sau failover mà pool vẫn giữ object JDBC. `maxLifetime` xoay connection định kỳ; `keepalive`/`connectionTestQuery` phát hiện sớm. Timeout 30s là chờ slot rảnh, khác lỗi dùng connection chết."
  wrong:
    - "Pool nhỏ thì thread phải chờ và gặp timeout 30s, mà lỗi đó chưa xuất hiện. Ở đây lỗi là dùng phải connection đã đóng."
    - "Không trả connection thì pool phải cạn và báo timeout, ở đây không có. Lỗi đến từ connection mở trước lúc DB restart."
    - "HikariCP chạy tốt với PostgreSQL. Nó chỉ cần được cấu hình để loại các connection mở từ trước lúc restart."
---

## Trả lời ngắn

`connection is not available` là pool cạn. `connection closed` là dùng phải connection đã chết. `maxLifetime` thay connection theo tuổi, `keepalive` kiểm connection đang rảnh.

```mermaid
flowchart TD
  E["Pool cạn<br/>chờ 30s"] --- S["Socket chết<br/>maxLifetime"]
```

**3 ý phải nói:**

1. Pool cạn và connection chết là hai lỗi.
2. `maxLifetime` thấp hơn giới hạn của DB, firewall.
3. Xoay connection không chữa được pool cạn.

## 1. Phân biệt `connection closed` với timeout 30 giây

Database restart lúc nửa đêm, các connection mở trước đó đều đứt. Pool vẫn giữ object JDBC của chúng, và thread nào dùng trúng sẽ nhận `SQLException: connection closed`. Lỗi này đến lẻ tẻ, thường sau bảo trì hoặc failover.

Pool cạn thì khác: mọi connection đều đang bận, thread đứng chờ đủ 30 giây rồi báo [connection is not available](https://steelreed.com/interview/sql-queries/hikaricp-connection-timeout-pool-exhaustion/). Lỗi đến dồn dập lúc tải cao, và cách chữa là rút ngắn transaction, tìm leak, rồi mới xem lại [kích thước pool](https://steelreed.com/interview/sql-queries/hikaricp-pool-sizing/).

## 2. Đặt `max-lifetime` và `keepalive-time`

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10
  max-lifetime: 1740000      # 29 phút, < giới hạn tuổi connection của DB/hạ tầng
  keepalive-time: 120000     # 2 phút, < idle timeout của LB/firewall
  connection-timeout: 30000
```

Ví dụ trên giả định hạ tầng cắt connection sau 30 phút, nên pool tự thay ở phút 29. Connection đang được mượn thì chờ trả về mới bị thay. `keepalive-time` lo trường hợp firewall cắt connection nằm im: cứ khoảng 2 phút pool kiểm connection rảnh một lần, hỏng thì bỏ.

## 3. HikariCP kiểm connection lúc cho mượn

Connection đã nghỉ quá 500 ms thì HikariCP gọi `isValid()` trước khi giao, nên phần lớn connection chết bị loại ở bước này. Vẫn lọt connection vừa dùng xong hoặc đứt giữa câu SQL, vì vậy thao tác idempotent nên có retry. Mạng chập chờn thì tạm giảm `max-lifetime` còn vài phút.

## Câu hỏi nối tiếp

- **PgBouncer transaction mode thì sao?** App giữ connection tới PgBouncer, còn PgBouncer cho mượn server connection theo từng transaction. Nếu bật `client_idle_timeout` (mặc định tắt), đặt `keepalive-time` thấp hơn nó.
- **Tăng `maxLifetime` lên vài giờ được không?** Không nên, connection dễ vượt giới hạn của hạ tầng và bị cắt.
- **Bẫy:** Tăng `maximumPoolSize` để chữa `connection closed` thì pool chỉ có thêm connection có thể chết, lỗi vẫn còn.

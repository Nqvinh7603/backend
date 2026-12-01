---
title: "Lỗi \"Connection is not available, request timed out after 30000ms\" nghĩa là gì, bạn xử lý thế nào?"
level: mid
access: pro
order: 620
subtopic: connection-pool
tags: [connection-pool, hikaricp, troubleshooting]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-pool-sizing]
quiz:
  question: "HikariCP báo `Connection is not available, request timed out after 30000ms`. Nguyên nhân thường gặp nhất là gì?"
  options:
    - "Connection bị giữ quá lâu: transaction dài, gọi HTTP trong `@Transactional`, leak"
    - "Pool quá nhỏ, cứ tăng `maximumPoolSize` lên vài trăm là hết"
    - "Database từ chối đăng nhập vì sai mật khẩu và thử lại suốt 30 giây"
    - "`connectionTimeout` quá ngắn, nên tăng lên vài phút cho an toàn"
  answer: 0
  why: "Theo Little's Law, thời gian giữ connection quyết định throughput, nên pool cạn hầu như luôn do giữ lâu. Tăng pool chỉ đẩy tải sang DB và che bug; tăng `connectionTimeout` chỉ làm thread treo lâu hơn."
---

## Trả lời ngắn

Pool **hết connection rảnh**, thread chờ hết `connectionTimeout` (mặc định 30 giây) mà không ai trả. Gần như luôn do connection **bị giữ quá lâu**, không phải pool quá nhỏ: transaction dài, gọi HTTP/Kafka trong `@Transactional`, connection leak, hoặc DB đang chậm.

```mermaid
flowchart TD
  H["Connection bị giữ lâu<br/>transaction dài, leak"] --> P["Pool cạn<br/>active = max, idle = 0"]
  R["Request mới"] --> P
  P --> W["Chờ connectionTimeout<br/>mặc định 30 giây"]
  W --> X["Lỗi timeout,<br/>waiting tăng"]
```

**3 ý phải nói:**

1. Timeout pool là do **connection bị giữ lâu**, hiếm khi do pool nhỏ; Little's Law: **thời gian giữ quyết định throughput**.
2. **Không gọi mạng trong `@Transactional`**, tắt **OSIV**, bật `leakDetectionThreshold` để bắt chỗ quên trả.
3. **`connectionTimeout` ngắn**, có **timeout phía DB**, retry có **backoff** để hệ tự hồi phục.

## 1. Đọc lỗi thế nào?

Thông báo lỗi ghi `active`, `idle`, `waiting`. `active` = max, `idle` = 0, `waiting` cao là **pool cạn**. Xem tiếp metric:

- **`hikaricp.connections.usage`**: mỗi lần mượn giữ bao lâu.
- **`hikaricp.connections.pending`**: bao nhiêu thread đang chờ.
- **`pg_stat_activity`**: tìm phiên `idle in transaction`.

## 2. Nguyên nhân hay gặp nhất là gì?

Gọi bên ngoài **trong** transaction:

```java
@Transactional
public void checkout(Order o) {
    repo.save(o);
    paymentClient.charge(o);   // 800 ms giữ connection mà không dùng
}
```

Theo **Little's Law** (số đang xử lý = tốc độ đến × thời gian ở lại), 10 connection mỗi cái giữ 1 giây chỉ phục vụ được **10 request/giây**.

**Sửa**: gọi ngoài trước (hoặc sau, qua outbox), chỉ mở transaction ngắn để ghi. Đặt `spring.jpa.open-in-view=false` vì OSIV giữ connection suốt request.

## 3. Vì sao DB ổn rồi mà pool vẫn nghẽn?

- **Hàng đợi tồn và retry dồn dập** giữ tải cao.
- **Connection chết lặng** sau NAT/firewall: mỗi lần mượn phải chờ timeout TCP mới biết.
- **Leak** giữ connection mãi.

## 4. Xử lý thế nào?

| Biện pháp | Tác dụng |
|---|---|
| Retry có backoff + jitter, circuit breaker | Không dội thêm tải |
| `connectionTimeout` 1–3 s | Fail fast, trả 503 thay vì treo thread |
| `maxLifetime` < timeout mạng | Không đưa ra connection chết |
| `statement_timeout`, `idle_in_transaction_session_timeout` | Một truy vấn tệ không chiếm connection mãi |
| `leakDetectionThreshold` | Log chỗ code quên trả |

## Câu hỏi nối tiếp

- **Có nên tăng pool lên 100?** Chỉ khi có người chờ **và** DB còn dư CPU/IO; nếu không chỉ đẩy nghẽn xuống DB.
- **Vì sao 30 s là quá dài?** API nên fail fast trong 1–3 s; chờ 30 s làm cạn thread của cả server.
- **Bẫy:** "Timeout pool nghĩa là DB chết." Thường DB vẫn sống; ứng dụng mới là bên giữ connection.

::::deep[Số liệu từ một thí nghiệm]
Thêm 50 ms giữ connection mỗi task làm 200 task chạy đồng thời chậm từ khoảng 55 ms lên khoảng 1.100 ms; với `connectionTimeout` 500 ms thì khoảng một nửa số task lỗi. Thời gian chờ tăng theo hàng đợi chứ không tuyến tính, nên một lời gọi ngoài chậm hơn một chút có thể làm cả API sập.
::::

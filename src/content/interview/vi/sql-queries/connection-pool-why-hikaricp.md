---
title: "Vì sao ứng dụng cần connection pool, và maxLifetime/keepaliveTime của HikariCP để làm gì?"
level: junior
access: pro
order: 1030
tags: [connection-pool, hikaricp]
posts: [connection-pool-hikaricp]
related: [hikaricp-connection-timeout-pool-exhaustion, hikaricp-pool-sizing]
---

## Trả lời ngắn

Mở một connection DB đắt: TCP handshake, TLS, xác thực, và ở PostgreSQL còn fork một process phía server; mượn connection có sẵn từ pool gần như miễn phí. Pool còn là chốt giới hạn số connection tới DB, để khi tải tăng thì ứng dụng xếp hàng thay vì làm sập database. `maxLifetime` thay connection trước khi DB hay thiết bị mạng đóng nó; `keepaliveTime` định kỳ chạm connection rảnh để nó không bị coi là chết.

## Giải thích sâu

### Chi phí

Đo trên loopback, mở mới khoảng 1 ms, mượn từ pool khoảng 0,05 ms; qua mạng thật có TLS thì mở mới thường 10–50 ms. Với 1.000 request/giây, mở connection mỗi request đốt CPU cả hai phía và dễ chạm `max_connections`.

### Vòng đời trong HikariCP

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10        # mặc định 10
  connection-timeout: 3000     # chờ mượn tối đa (mặc định 30000 ms)
  max-lifetime: 1740000        # 29 phút < wait_timeout/firewall idle
  keepalive-time: 120000       # ping connection rảnh mỗi 2 phút
```

- `maxLifetime` phải ngắn hơn vài giây so với **mọi** giới hạn trên đường đi: MySQL `wait_timeout`, idle timeout của firewall, NAT, load balancer. Nếu không, pool đưa ra connection đã bị cắt lặng lẽ và request đầu tiên lỗi. HikariCP trừ ngẫu nhiên tới 25% để các connection không cùng hết tuổi một lúc.
- `keepaliveTime` (phải nhỏ hơn `maxLifetime`) gửi kiểm tra nhẹ lên connection rảnh, giữ NAT/firewall không xoá mapping.
- Connection đang được mượn không bao giờ bị đóng giữa chừng; nó được thay khi trả về.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Pool bao nhiêu là đủ?" — nhỏ hơn bạn nghĩ; xem câu về sizing.
- Ý Senior: pool là back-pressure; `connectionTimeout` ngắn (vài trăm ms tới vài giây) giúp fail fast thay vì treo thread 30 giây.
- Bật `leakDetectionThreshold` ở môi trường test để bắt code quên đóng connection.
- **Hiểu lầm thường gặp:** pool to hơn thì nhanh hơn — vượt quá số core DB có thể xử lý song song chỉ làm tăng tranh chấp.

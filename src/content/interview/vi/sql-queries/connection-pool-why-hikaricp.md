---
title: "Vì sao ứng dụng cần connection pool, và maxLifetime/keepaliveTime của HikariCP để làm gì?"
level: mid
access: pro_only
order: 610
subtopic: connection-pool
tags: [connection-pool, hikaricp]
posts: [connection-pool-hikaricp]
related: [hikaricp-connection-timeout-pool-exhaustion, hikaricp-pool-sizing]
quiz:
  question: "Firewall giữa app và DB cắt connection rảnh sau 10 phút. Nên đặt `maxLifetime` của HikariCP thế nào?"
  options:
    - "Đặt 0 để connection sống mãi, pool sẽ tự mở lại khi bị cắt"
    - "Dài hơn 10 phút, để pool ít phải mở connection mới"
    - "Không cần quan tâm, `connectionTimeout` đã xử lý connection chết"
    - "Ngắn hơn 10 phút, để pool tự thay connection trước khi bị cắt"
  answer: 3
  why: "`maxLifetime` phải ngắn hơn mọi timeout trên đường đi (firewall, proxy, DB) để pool chủ động đóng connection trước. Đặt dài hơn thì pool có thể đưa ra connection đã bị cắt ngầm và request gặp lỗi."
  wrong:
    - "Firewall cắt ngầm nên pool không hay biết. Connection chết vẫn nằm trong pool tới khi một request mượn phải."
    - "Connection rảnh sẽ bị firewall cắt trước khi pool kịp thay, đúng tình huống đang muốn tránh."
    - "`connectionTimeout` chỉ là thời gian chờ mượn connection từ pool, không phát hiện connection đã chết."
---

## Trả lời ngắn

Mở connection DB **rất tốn** (TCP, TLS, đăng nhập); mượn từ **pool** gần như miễn phí. Pool còn **giới hạn số connection**: tải tăng thì app xếp hàng, DB không sập.

```mermaid
flowchart TD
  T["Thread cần DB"] -->|"mượn"| P["Pool HikariCP"]
  P -->|"còn rảnh"| C["Connection có sẵn"]
  P -->|"hết"| W["Xếp hàng tới<br/>connectionTimeout"]
  C -->|"trả lại"| P
```



**3 ý phải nói:**

1. Mượn từ pool rẻ, pool bảo vệ DB.
2. `maxLifetime` ngắn hơn mọi timeout trên đường.
3. `connectionTimeout` ngắn để báo lỗi nhanh.

## 1. Pool giống cái gì?

Ngân hàng có sẵn 10 quầy: khách tới vào quầy trống, hết quầy thì xếp hàng, chứ không xây quầy mới cho mỗi khách.

| Thao tác | Thời gian |
|---|---|
| Mượn từ pool | ~0,05 ms |
| Mở mới qua mạng có TLS | 10–50 ms |

## 2. Cấu hình HikariCP nào quan trọng?

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10      # mặc định 10
  connection-timeout: 3000   # chờ mượn tối đa 3 giây (mặc định 30 giây)
  max-lifetime: 1740000      # 29 phút, ngắn hơn giới hạn của DB/firewall
  keepalive-time: 120000     # kiểm connection rảnh mỗi 2 phút
```

## 3. `maxLifetime` để làm gì?

Firewall, NAT, MySQL `wait_timeout` có thể **lặng lẽ cắt** connection rảnh. Pool phải tự thay connection **trước** lúc đó, nên đặt ngắn hơn giới hạn nhỏ nhất trên đường vài giây. Connection đang được mượn không bị đóng giữa chừng.

## Câu hỏi nối tiếp

- **Pool bao nhiêu là đủ?** Nhỏ hơn bạn nghĩ; theo số việc DB xử lý song song được.
- **Bắt code quên trả connection?** Bật `leakDetectionThreshold` ở môi trường test.
- **Bẫy:** "Pool to hơn thì nhanh hơn." Vượt sức song song của DB chỉ tăng contention.

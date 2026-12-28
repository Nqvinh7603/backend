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

Mở connection DB phải qua TCP, TLS, đăng nhập nên chậm; mượn từ pool thì rất nhanh. Pool còn giới hạn số connection, nên tải tăng thì DB không quá tải.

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

## 1. Pool tránh việc mở connection mới cho mỗi request

Không có pool, app bắt tay TCP, bắt tay TLS rồi đăng nhập trước khi gửi được câu SQL đầu tiên. Qua mạng, phần này thường mất 10–50 ms, trong khi mượn connection có sẵn chỉ khoảng 0,05 ms.

Pool mặc định của HikariCP có tối đa 10 connection. Thread thứ 11 phải chờ tới lượt. Chạy 5 instance thì DB nhận nhiều nhất 50 connection.

## 2. Bốn thông số HikariCP nên đặt rõ

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10      # mặc định 10
  connection-timeout: 3000   # chờ mượn tối đa 3 giây (mặc định 30 giây)
  max-lifetime: 1740000      # 29 phút, ngắn hơn giới hạn của DB/firewall
  keepalive-time: 120000     # kiểm connection rảnh mỗi 2 phút
```

`connection-timeout` chỉ là thời gian chờ mượn. Nó không phát hiện được connection đã chết.

## 3. `maxLifetime` phải ngắn hơn timeout của firewall

Firewall, NAT hay `wait_timeout` của MySQL có thể cắt connection rảnh mà pool không hay biết. Request nào mượn trúng connection đó sẽ gặp lỗi.

`maxLifetime` cho pool tự thay connection trước lúc ấy, nên đặt ngắn hơn giới hạn nhỏ nhất trên đường. Firewall cắt sau 10 phút thì 29 phút ở trên là quá dài, 9 phút mới hợp. Connection đang được mượn không bị đóng giữa chừng, pool đợi nó được trả về.

`keepaliveTime` thì định kỳ kiểm tra connection rảnh. Việc này loại connection chết và giữ cho đường truyền không bị coi là rảnh.

## Câu hỏi nối tiếp

- **Pool bao nhiêu là đủ?** Thường nhỏ hơn bạn nghĩ, theo số việc DB xử lý song song được.
- **Làm sao bắt code quên trả connection?** Bật `leakDetectionThreshold` ở môi trường test.
- **Bẫy:** Tăng pool lên vài trăm để chạy nhanh hơn thường cho kết quả ngược lại: DB phải chia CPU và lock cho nhiều truy vấn cùng lúc, câu nào cũng chậm đi.

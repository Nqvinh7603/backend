---
title: "Vì sao ứng dụng cần connection pool, và maxLifetime/keepaliveTime của HikariCP để làm gì?"
level: mid
access: pro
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
---

## Trả lời ngắn

Mở một connection DB **đắt** (TCP, TLS, xác thực, PostgreSQL còn tạo một process); mượn connection có sẵn từ **pool** gần như miễn phí. Pool còn là **chốt giới hạn** số connection: tải tăng thì ứng dụng xếp hàng thay vì làm sập database.

```mermaid
flowchart TD
  T["Thread cần DB"] -->|"mượn"| P["Pool HikariCP"]
  P -->|"còn rảnh"| C["Connection có sẵn"]
  P -->|"hết"| W["Xếp hàng tới<br/>connectionTimeout"]
  C -->|"trả lại"| P
```

**3 ý phải nói:**

1. Mở connection **đắt**, mượn từ pool gần như miễn phí; pool **giới hạn số connection** để bảo vệ DB (back-pressure).
2. **`maxLifetime` ngắn hơn mọi timeout** trên đường đi; **`keepaliveTime` < `maxLifetime`** giữ connection rảnh còn sống.
3. **`connectionTimeout` ngắn** để fail fast thay vì treo thread.

## 1. Mở mới tốn bao nhiêu?

| Thao tác | Thời gian điển hình |
|---|---|
| Mở mới qua loopback | ~1 ms |
| Mượn từ pool | ~0,05 ms |
| Mở mới qua mạng thật có TLS | 10–50 ms |

Ở 1.000 request/giây, mở connection mỗi request **đốt CPU cả hai phía** và dễ chạm `max_connections`.

## 2. Cấu hình HikariCP nào quan trọng?

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10      # mặc định 10
  connection-timeout: 3000   # chờ mượn tối đa (mặc định 30000 ms)
  max-lifetime: 1740000      # 29 phút, ngắn hơn giới hạn của DB/firewall
  keepalive-time: 120000     # chạm connection rảnh mỗi 2 phút
```

## 3. `maxLifetime` và `keepaliveTime` để làm gì?

- **`maxLifetime`**: thay connection trước khi DB hoặc thiết bị mạng (MySQL `wait_timeout`, firewall, NAT, load balancer) **lặng lẽ cắt** nó. Đặt ngắn hơn vài giây so với giới hạn nhỏ nhất trên đường đi.
- **`keepaliveTime`**: phải nhỏ hơn `maxLifetime`; gửi kiểm tra nhẹ lên connection rảnh để NAT/firewall không xoá nó.
- Connection **đang được mượn không bị đóng giữa chừng**; nó được thay khi trả về pool.

## 4. Vì sao pool cũng là back-pressure?

Pool có giới hạn nên khi DB chậm, request **chờ ở pool** chứ không dồn thêm connection vào DB. `connectionTimeout` ngắn (vài trăm ms tới vài giây) giúp **fail fast** thay vì treo thread 30 giây.

## Câu hỏi nối tiếp

- **Pool bao nhiêu là đủ?** Nhỏ hơn bạn nghĩ; bám theo số core DB xử lý song song được.
- **Bắt code quên trả connection thế nào?** Bật `leakDetectionThreshold` ở môi trường test.
- **Hình dung pool thế nào cho dễ?** Ngân hàng có sẵn 10 quầy và giao dịch viên; khách tới thì vào quầy trống, hết quầy thì xếp hàng, chứ không xây quầy mới cho mỗi khách.
- **`minimumIdle` nên đặt bao nhiêu?** HikariCP khuyên để bằng `maximumPoolSize` (pool cố định): tải tăng đột ngột không phải chờ mở connection mới.
- **Bẫy:** "Pool to hơn thì nhanh hơn." Vượt quá sức song song của DB chỉ làm tăng tranh chấp.

::::deep[Vì sao connection không hết tuổi cùng lúc]
HikariCP trừ ngẫu nhiên một chút (vài phần trăm) vào `maxLifetime` của từng connection, để cả pool không cùng bị thay một lúc. Khi connection hết tuổi mà đang rảnh, nó bị đóng và pool tạo connection mới ở nền; nếu đang được mượn, nó được đánh dấu và đóng ngay khi trả về. Vì vậy request đầu tiên sau giờ rảnh dài không bị lỗi "connection reset" nếu `maxLifetime` đặt đúng.
::::

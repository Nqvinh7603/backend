---
title: "DB failover xong nhưng service Java vẫn lỗi vài phút, hoặc query đầu tiên sau một đêm rảnh treo 15 phút — vì sao?"
level: senior
access: max
order: 440
subtopic: failure-handling
tags: [tcp, connection-pool, dns, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [tcp-time-wait-connection-reset, what-happens-when-calling-https-url, server-overload-502-503-504]
quiz:
  question: "Sau một đêm không có traffic, query đầu tiên lấy từ connection pool treo khoảng 15 phút rồi mới lỗi. Nguyên nhân khả dĩ nhất?"
  options:
    - "NAT/firewall đã xoá connection idle mà không gửi RST; TCP retransmit tới khi bỏ cuộc"
    - "DB tự khoá bảng suốt đêm vì không có ai dùng"
    - "JVM cache DNS nên connection trỏ tới IP của primary cũ"
    - "HikariCP mặc định chờ 15 phút trước khi cấp connection"
  answer: 0
  why: "Gói gửi lên connection đã bị thiết bị giữa đường xoá sẽ bị drop âm thầm; Linux retransmit tới `tcp_retries2` (~15 phút) mới báo lỗi. Cache DNS là nguyên nhân của ca failover, không phải ca idle."
  wrong:
    - "DB không khoá bảng vì rảnh. Lock gắn với transaction đang chạy, mà cả đêm không có transaction nào."
    - "Đúng là JVM cache DNS, nhưng đó là nguyên nhân của ca failover. Ở đây IP của DB không đổi."
    - "HikariCP mặc định chờ cấp connection tối đa 30 giây. Cái treo là query gửi trên một connection đã chết."
---

## Trả lời ngắn

Cả hai đều do pool còn giữ connection hỏng. Sau failover, connection cũ vẫn nối tới database cũ. Sau đêm rảnh, firewall hoặc NAT đã xoá connection mà không báo app.

```mermaid
flowchart TD
  P["connection trong pool"] -->|"DB failover"| F["vẫn trỏ primary cũ"]
  P -->|"idle cả đêm"| N["NAT/LB xoá state<br/>không gửi RST"]
  N --> R["TCP retransmit ~15 phút"]
  F --> E["lỗi ghi, read-only"]
  R --> X["sửa: timeout, maxLifetime,<br/>keepalive, evict pool"]
  E --> X
```

**3 ý phải nói:**

1. Failover: pool và cache DNS giữ IP cũ.
2. Sau đêm rảnh: TCP gửi lại khoảng 15 phút.
3. Đặt socket timeout, `maxLifetime` ngắn.

## 1. Sau failover, pool vẫn giữ connection tới primary cũ

Failover trỏ tên host của DB sang IP mới, nhưng connection đã mở vẫn nối tới máy cũ. Máy cũ chết thì query đang chạy treo tới khi chạm timeout. Máy cũ thành replica chỉ đọc thì connection vẫn sống, pool không loại, và mọi lệnh ghi đều lỗi.

JVM còn cache DNS mặc định 30 giây (`networkaddress.cache.ttl`), nên connection mới cũng có thể đi nhầm trong lúc đó.

## 2. Firewall bỏ gói không báo, TCP gửi lại 15 phút

Nhiều firewall xoá connection rảnh quá lâu rồi bỏ gói mà không gửi RST. Linux cứ gửi lại khoảng 15 phút (`tcp_retries2`) mới báo lỗi. AWS NAT Gateway cũng xoá sau 350 giây nhưng có trả RST, nên app lỗi ngay.

HikariCP kiểm tra connection rảnh trước khi cho mượn, tối đa 5 giây, nên kiểu treo này hay gặp ở pool không kiểm tra khi mượn.

## 3. `max-lifetime` ngắn và `socketTimeout` giới hạn thời gian lỗi

```yaml
spring.datasource.hikari:
  max-lifetime: 300000      # 5 phút, ngắn hơn idle timeout trên đường đi
  keepalive-time: 60000     # ping connection rảnh mỗi 60 giây
  connection-timeout: 3000
```

`max-lifetime` 5 phút buộc pool bỏ connection tới primary cũ trong khoảng đó. Thêm `socketTimeout` vào URL JDBC, dài hơn query chậm nhất, để query không chờ vô hạn. PostgreSQL tính bằng giây, MySQL tính bằng mili giây.

## Câu hỏi nối tiếp

- **Bỏ hết connection cũ ngay khi failover thế nào?** Gọi `softEvictConnections()` của HikariCP, hoặc đặt RDS Proxy ở giữa.
- **Chứng minh nguyên nhân bằng gì?** `tcpdump` cho thấy một gói được gửi lại nhiều lần mà không có trả lời.
- **Bẫy:** DB failover mất 30 giây, app có thể lỗi lâu hơn nhiều. `maxLifetime` mặc định 30 phút, nên lỗi ghi có thể kéo dài gần chừng đó.

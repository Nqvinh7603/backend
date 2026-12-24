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
    - "HikariCP cấp connection idle ngay lập tức. Cái treo là query gửi trên một connection đã chết."
---

## Trả lời ngắn

Đều là **connection chết nằm trong pool**: sau failover vẫn trỏ **database cũ**; sau đêm rảnh, **NAT/firewall đã xoá** mà không báo cho app.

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
2. Sau đêm rảnh: TCP gửi lại ~15 phút.
3. Socket timeout, `maxLifetime` ngắn.

## 1. Vì sao failover xong app vẫn lỗi?

Giống chuyển nhà mà danh bạ vẫn ghi số cũ: gọi mãi không ai nghe.

- **JVM cache DNS**: tên host đã trỏ sang IP mới nhưng JVM còn nhớ IP cũ (mặc định 30 giây; chỉnh bằng `networkaddress.cache.ttl`).
- **Pool giữ connection cũ**, chỉ phát hiện lỗi khi chạm timeout.
- **Database cũ có thể thành chỉ-đọc**: lỗi ghi kéo dài.

## 2. Vì sao treo 15 phút sau một đêm rảnh?

NAT, load balancer, firewall **xoá connection im lặng quá lâu** (AWS NAT khoảng 350 giây) mà không gửi gói báo. App gửi lên connection đó, gói bị bỏ, TCP **gửi lại nhiều lần** tới khoảng **15 phút** mới bỏ cuộc.

## 3. Cấu hình HikariCP ra sao?

```yaml
spring.datasource.hikari:
  max-lifetime: 300000      # 5 phút, ngắn hơn idle timeout trên đường đi
  keepalive-time: 60000     # ping connection rảnh mỗi 60 giây
  connection-timeout: 3000
```

Thêm `socketTimeout` trên URL JDBC để không chờ vô hạn.

## Câu hỏi nối tiếp

- **Failover thì xoá pool thế nào?** HikariCP `softEvictConnections()`, hoặc dùng proxy như RDS Proxy.
- **Chứng minh nguyên nhân?** `tcpdump` thấy gói gửi lại mà không có trả lời.
- **Bẫy:** "DB failover 30 giây thì app cũng hồi phục sau 30 giây." Thiếu timeout đúng, app lỗi lâu hơn nhiều.

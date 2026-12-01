---
title: "DB failover xong nhưng service Java vẫn lỗi vài phút, hoặc query đầu tiên sau một đêm rảnh treo 15 phút — vì sao?"
level: senior
access: pro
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
---

## Trả lời ngắn

Cả hai là **connection chết mà không ai biết** trong pool: sau failover nó vẫn trỏ **primary cũ**; sau một đêm rảnh, **NAT/firewall/LB đã xoá connection idle** mà không gửi RST.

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

1. Failover: **JVM cache DNS** (đặt `networkaddress.cache.ttl` ~5–30s), pool giữ connection cũ, primary cũ có thể thành **read-only**.
2. Sau idle: gói bị drop, TCP retransmit tới khi bỏ cuộc, **~15 phút** với `tcp_retries2=15` mặc định của Linux.
3. Sửa: **socket timeout**, **`maxLifetime`** nhỏ hơn idle timeout trên đường đi, **`keepalive-time`**, **evict cả pool** khi failover.

## 1. Vì sao failover xong app vẫn lỗi?

- DNS endpoint (RDS, Aurora) đổi sang IP primary mới, nhưng **JVM cache DNS** (`networkaddress.cache.ttl`, nên đặt ~5–30s).
- **Pool vẫn giữ connection cũ**; mỗi connection chỉ phát hiện lỗi khi chạm socket timeout.
- **Primary cũ có thể thành read-only**: lỗi ghi `read-only transaction` kéo dài.

**Chữa**: socket timeout trên driver, `maxLifetime` vừa phải, **evict cả pool** khi gặp lỗi kiểu failover (HikariCP `softEvictConnections()`), hoặc driver hiểu cluster (AWS JDBC Wrapper) / proxy (RDS Proxy, ProxySQL).

## 2. Vì sao treo 15 phút sau một đêm rảnh?

- **Idle timeout trên đường đi**: AWS NAT Gateway 350s, NLB 350s, firewall doanh nghiệp thường 30–60 phút. Không có RST nên client không biết.
- **Không có socket timeout**: thread chờ suốt quá trình retransmit.

**Điều tra**: `tcpdump` thấy retransmit không có ACK; so thời gian rảnh với idle timeout của NAT/LB; `ss -ti` xem `retrans`.

## 3. Cấu hình HikariCP + MySQL ra sao?

```yaml
spring.datasource.hikari:
  max-lifetime: 300000        # 5 phút, nhỏ hơn idle timeout trên đường đi
  keepalive-time: 60000       # ping connection idle mỗi 60s
  connection-timeout: 3000
spring.datasource.url: jdbc:mysql://db:3306/app?connectTimeout=3000&socketTimeout=30000
```

Không kiểm soát được pool thì đặt **TCP keepalive ở OS** ngắn hơn idle timeout.

## Câu hỏi nối tiếp

- **Tiếp cận thế nào?** Khoanh vùng theo thời điểm (sau failover, sau idle), rồi chứng minh bằng packet capture thay vì đoán.
- **Biết app phục hồi mất bao lâu?** Viết runbook failover và diễn tập (chaos test) để đo thời gian phục hồi thật của ứng dụng, không chỉ của DB.
- **`socketTimeout` đặt bao nhiêu?** Lớn hơn query chậm nhất hợp lệ, hoặc dùng statement timeout phía DB cho từng query.
- **Bẫy:** "DB failover 30 giây thì app cũng phục hồi sau 30 giây." Không có timeout và eviction đúng, app có thể lỗi lâu hơn nhiều.

---
title: "DB failover xong nhưng service Java vẫn lỗi vài phút, hoặc query đầu tiên sau một đêm rảnh treo 15 phút — vì sao?"
level: senior
access: pro
order: 430
subtopic: failure-handling
tags: [tcp, connection-pool, dns, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [tcp-time-wait-connection-reset, what-happens-when-calling-https-url, server-overload-502-503-504]
---

## Trả lời ngắn

Cả hai đều là **connection "chết mà không ai biết"** trong pool. Sau failover, connection cũ vẫn trỏ tới **primary cũ** (đã chết hoặc thành read-only), và JVM có thể còn **cache DNS** trỏ IP cũ. Sau một đêm, **NAT/firewall/LB đã xoá connection idle** khỏi bảng trạng thái mà không gửi RST; gói gửi đi bị drop, TCP retransmit tới khi bỏ cuộc: khoảng **15 phút** với `tcp_retries2=15` mặc định của Linux.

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

## Tóm tắt

- Thủ phạm: connection chết lặng lẽ trong pool.
- Failover: DNS cache, connection cũ, primary cũ read-only.
- Sau idle: NAT/LB xoá state, TCP retransmit ~15 phút.
- Sửa: socket timeout, `maxLifetime`, `keepalive-time`, evict pool.

## Câu hỏi nối tiếp

- **Tiếp cận thế nào?** Khoanh vùng theo thời điểm (sau failover, sau idle), rồi chứng minh bằng packet capture thay vì đoán.
- **Biết app phục hồi mất bao lâu?** Viết runbook failover và diễn tập (chaos test) để đo thời gian phục hồi thật của ứng dụng, không chỉ của DB.
- **`socketTimeout` đặt bao nhiêu?** Lớn hơn query chậm nhất hợp lệ, hoặc dùng statement timeout phía DB cho từng query.
- **Bẫy:** "DB failover 30 giây thì app cũng phục hồi sau 30 giây." Không có timeout và eviction đúng, app có thể lỗi lâu hơn nhiều.

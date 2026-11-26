---
title: "DB failover xong nhưng service Java vẫn lỗi vài phút, hoặc query đầu tiên sau một đêm rảnh treo 15 phút — vì sao?"
level: senior
access: pro
order: 220
tags: [tcp, connection-pool, dns, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [tcp-time-wait-connection-reset, what-happens-when-calling-https-url, server-overload-502-503-504]
---

## Trả lời ngắn

Cả hai đều là connection "chết mà không ai biết" trong pool. Sau failover, connection cũ vẫn trỏ tới primary cũ (đã chết hoặc thành read-only) và JVM có thể còn cache DNS trỏ IP cũ. Sau một đêm, NAT/firewall/LB đã xoá connection idle khỏi bảng trạng thái mà không gửi RST; gói gửi đi bị drop, TCP retransmit tới khi bỏ cuộc — khoảng 15 phút với `tcp_retries2=15` mặc định của Linux.

## Giải thích sâu

### Failover
- DNS endpoint (RDS, Aurora) đổi sang IP primary mới, nhưng: JVM cache DNS (`networkaddress.cache.ttl`, nên đặt ~5–30s), pool vẫn giữ connection cũ, và mỗi connection chỉ phát hiện lỗi khi chạm socket timeout.
- Primary cũ có thể vẫn nhận connection nhưng ở chế độ read-only → lỗi ghi `read-only transaction` kéo dài.
- Chữa: socket timeout trên driver, `maxLifetime` vừa phải, evict toàn bộ pool khi gặp lỗi kiểu failover (HikariCP `softEvictConnections()`), hoặc dùng driver hiểu cluster (AWS JDBC Wrapper) / proxy (RDS Proxy, ProxySQL).

### Treo 15 phút sau thời gian rảnh
- Idle timeout trên đường đi: AWS NAT Gateway 350s, NLB 350s, firewall doanh nghiệp thường 30–60 phút. Không có RST nên client không biết.
- Không có socket timeout → thread chờ suốt quá trình retransmit.
- Điều tra: `tcpdump` thấy retransmit không có ACK; so khoảng thời gian rảnh với idle timeout của NAT/LB; `ss -ti` xem `retrans`.

### Cấu hình HikariCP + MySQL
```yaml
spring.datasource.hikari:
  max-lifetime: 300000        # 5 phút, nhỏ hơn idle timeout trên đường đi
  keepalive-time: 60000       # ping connection idle mỗi 60s
  connection-timeout: 3000
spring.datasource.url: jdbc:mysql://db:3306/app?connectTimeout=3000&socketTimeout=30000
```
Kết hợp TCP keepalive ở OS ngắn hơn idle timeout nếu không kiểm soát được pool.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu cách tiếp cận: khoanh vùng theo thời điểm (sau failover, sau idle), rồi chứng minh bằng packet capture thay vì đoán.
- Senior: viết runbook failover và diễn tập (chaos test) để đo thời gian phục hồi thật của ứng dụng, không chỉ của DB.
- `socketTimeout` phải lớn hơn query chậm nhất hợp lệ, hoặc dùng `statement timeout` phía DB cho từng query.
- **Hiểu lầm thường gặp:** DB failover 30 giây thì ứng dụng cũng phục hồi sau 30 giây. Không có timeout và eviction đúng, ứng dụng có thể lỗi lâu hơn nhiều.

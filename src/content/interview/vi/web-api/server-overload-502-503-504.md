---
title: "Service Spring Boot quá tải: request xếp hàng ở đâu, và vì sao client lúc thấy connect timeout, lúc thấy 502, 503 hay 504?"
level: senior
access: pro
order: 230
tags: [performance, tomcat, load-balancer, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [timeout-budget-sync-service-calls, l4-vs-l7-load-balancer, stale-tcp-connections-after-db-failover]
---

## Trả lời ngắn

Request xếp hàng qua nhiều tầng: accept queue của kernel (backlog), hàng đợi connection của Tomcat (`max-connections`, `accept-count`), thread pool (`threads.max`), rồi tới pool tài nguyên phía sau như HikariCP. Tầng nào đầy sẽ sinh triệu chứng khác: backlog đầy → connect timeout; app chậm quá timeout của LB → 504; LB không có backend khoẻ hoặc app chủ động từ chối → 503; backend đóng/reset connection hoặc trả rác → 502.

## Giải thích sâu

### Các hàng đợi trong Tomcat (Spring Boot 3 và 4)
| Tầng | Cấu hình | Mặc định | Khi đầy |
|---|---|---|---|
| Thread xử lý | `server.tomcat.threads.max` | 200 | Connection chờ thread |
| Connection đang giữ | `server.tomcat.max-connections` | 8192 | Không accept thêm |
| Backlog OS | `server.tomcat.accept-count` | 100 | SYN bị bỏ → connect timeout |
| DB pool | `hikari.maximum-pool-size` | 10 | Thread chờ `connection-timeout` 30s |

Thường nút cổ chai là DB pool 10 connection: 200 thread tranh nhau, thread chờ lâu, latency tăng vọt, rồi lan ra các tầng trên.

### Mã lỗi từ đâu
- **Connect timeout**: client tới thẳng app, backlog đầy, SYN bị drop.
- **504 Gateway Timeout**: LB/proxy đã gửi request nhưng app không trả lời trong timeout của LB (vd 60s).
- **503 Service Unavailable**: LB không còn target khoẻ (health check fail vì health endpoint cũng bị xếp hàng), hoặc app load shedding chủ động.
- **502 Bad Gateway**: app crash/OOM, connection bị reset, keep-alive của app đóng trước LB.

### Xử lý
- Fail fast thay vì xếp hàng lâu: giới hạn hàng đợi, `connection-timeout` của Hikari ngắn (1–3s), trả `503` + `Retry-After` sớm.
- Health check liveness nhẹ, tách khỏi thread pool chính (management port riêng) để instance quá tải không bị restart dây chuyền.
- Đo: `tomcat.threads.busy`, `hikaricp.connections.pending`, latency p99; scale theo saturation chứ không chỉ CPU.

## Mẹo trả lời / Câu hỏi nối tiếp

- Little's Law: số request đồng thời = throughput × latency; latency tăng gấp 10 thì cần gấp 10 lần concurrency cho cùng throughput.
- Senior: tăng `threads.max` hay pool size thường làm tệ hơn — đẩy thêm tải vào DB đang nghẽn.
- Virtual threads bỏ giới hạn thread nhưng nút cổ chai dời xuống DB pool; vẫn cần giới hạn đồng thời.
- **Hiểu lầm thường gặp:** 504 nghĩa là LB lỗi. Nó thường có nghĩa là backend quá chậm; xem latency của app trước khi đổ cho hạ tầng.

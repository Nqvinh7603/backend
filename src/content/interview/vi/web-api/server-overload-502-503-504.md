---
title: "Service Spring Boot quá tải: request xếp hàng ở đâu, và vì sao client lúc thấy connect timeout, lúc thấy 502, 503 hay 504?"
level: senior
access: pro
order: 450
subtopic: failure-handling
tags: [performance, tomcat, load-balancer, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [timeout-budget-sync-service-calls, l4-vs-l7-load-balancer, stale-tcp-connections-after-db-failover]
quiz:
  question: "App Spring Boot sau load balancer xử lý một request quá lâu, vượt timeout của LB. Client thấy gì?"
  options:
    - "`502 Bad Gateway`"
    - "`503 Service Unavailable`"
    - "Connect timeout ngay từ phía client"
    - "`504 Gateway Timeout`"
  answer: 3
  why: "LB đã gửi request đi nhưng chờ app quá timeout nên trả `504`. `502` là khi connection tới app bị đóng hoặc reset; `503` là hết target khoẻ hoặc load shedding; connect timeout là khi backlog đầy."
---

## Trả lời ngắn

Request **xếp hàng qua nhiều tầng**: backlog kernel → connection Tomcat → thread pool → DB pool (HikariCP). Tầng nào đầy sinh triệu chứng khác: **connect timeout**, **504**, **503** hay **502**.

```mermaid
flowchart TD
  K["backlog kernel"] -->|"đầy"| E1["connect timeout"]
  K --> T["Tomcat thread<br/>chờ HikariCP"]
  T -->|"chậm quá timeout LB"| E2["504"]
  T -->|"từ chối, health fail"| E3["503"]
  T -->|"crash, reset"| E4["502"]
```

**3 ý phải nói:**

1. Backlog đầy → **connect timeout**; app chậm quá timeout LB → **504**; hết target khoẻ hoặc load shedding → **503**; connection bị đóng/reset → **502**.
2. Nút cổ chai hay gặp là **DB pool 10 connection** cho **200 thread** Tomcat.
3. **Fail fast** trả `503` + `Retry-After`, **health check tách riêng**, đo độ bão hoà (`threads.busy`, `connections.pending`, p99).

## 1. Các hàng đợi trong Tomcat (Spring Boot 3 và 4)?

| Tầng | Cấu hình | Mặc định | Khi đầy |
|---|---|---|---|
| Thread xử lý | `server.tomcat.threads.max` | 200 | Connection chờ thread |
| Connection đang giữ | `server.tomcat.max-connections` | 8192 | Không accept thêm |
| Backlog OS | `server.tomcat.accept-count` | 100 | SYN bị bỏ → connect timeout |
| DB pool | `hikari.maximum-pool-size` | 10 | Thread chờ `connection-timeout` 30s |

Nút cổ chai hay gặp là **DB pool 10 connection**: 200 thread tranh nhau, latency tăng vọt, rồi lan lên các tầng trên.

## 2. Mỗi mã lỗi từ đâu ra?

- **Connect timeout**: client tới thẳng app, backlog đầy, SYN bị drop.
- **504 Gateway Timeout**: LB đã gửi request nhưng app không trả lời trong timeout của LB (ví dụ 60s).
- **503 Service Unavailable**: LB hết target khoẻ (health check fail vì health endpoint cũng xếp hàng), hoặc app chủ động load shedding (cắt bớt tải).
- **502 Bad Gateway**: app crash/OOM, connection bị reset, keep-alive của app đóng trước LB.

## 3. Xử lý thế nào?

- **Fail fast** thay vì xếp hàng lâu: giới hạn hàng đợi, Hikari `connection-timeout` ngắn (1–3s), trả `503` + `Retry-After` sớm.
- **Health check nhẹ**, tách khỏi thread pool chính (management port riêng), để instance quá tải không bị restart dây chuyền.
- **Đo**: `tomcat.threads.busy`, `hikaricp.connections.pending`, latency p99; scale theo độ bão hoà, không chỉ CPU.

## Câu hỏi nối tiếp

- **Định luật Little nói gì?** Đồng thời = throughput × latency; latency tăng 10 lần thì cần 10 lần concurrency cho cùng throughput.
- **Tăng `threads.max` hay pool size được không?** Thường tệ hơn: đẩy thêm tải vào DB đang nghẽn.
- **Virtual threads giải quyết được?** Bỏ giới hạn thread nhưng nút cổ chai dời xuống DB pool; vẫn cần giới hạn đồng thời.
- **Bẫy:** "504 nghĩa là LB lỗi." Thường là backend quá chậm; xem latency của app trước khi đổ cho hạ tầng.

---
title: "Service Spring Boot quá tải: request xếp hàng ở đâu, và vì sao client lúc thấy connect timeout, lúc thấy 502, 503 hay 504?"
level: senior
access: max
order: 450
subtopic: failure-handling
tier: core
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
  wrong:
    - "`502` là khi connection tới app bị đóng, reset hoặc app trả response hỏng. Ở đây app vẫn sống, chỉ chậm."
    - "`503` là khi không còn target khoẻ hoặc app chủ động từ chối tải. Ở đây request đã được nhận và đang xử lý."
    - "Connect timeout là không mở nổi kết nối TCP. Ở đây kết nối đã mở và request đã gửi, chỉ response về trễ."
---

## Trả lời ngắn

Request **xếp hàng qua nhiều tầng**: hàng chờ OS → Tomcat → thread → pool DB. Tầng nào đầy sinh lỗi khác: **connect timeout**, **504**, **503**, **502**.

```mermaid
flowchart TD
  K["backlog kernel"] -->|"đầy"| E1["connect timeout"]
  K --> T["Tomcat thread<br/>chờ HikariCP"]
  T -->|"chậm quá timeout LB"| E2["504"]
  T -->|"từ chối, health fail"| E3["503"]
  T -->|"crash, reset"| E4["502"]
```




**3 ý phải nói:**

1. App chậm quá timeout LB → 504.
2. Bottleneck hay gặp là pool DB.
3. Fail fast, trả `503` sớm.

## 1. Request xếp hàng ở đâu?

Giống quán ăn đông khách: hàng ngoài cửa (backlog), bàn trong quán (kết nối), nhân viên phục vụ (thread), và bếp (pool DB). Bếp chậm thì mọi thứ phía trước tắc theo.

| Tầng | Cấu hình | Mặc định |
|---|---|---|
| Thread xử lý | `server.tomcat.threads.max` | 200 |
| Hàng chờ OS | `server.tomcat.accept-count` | 100 |
| Pool DB | `hikari.maximum-pool-size` | 10 |

200 thread tranh 10 connection DB là bottleneck hay gặp nhất.

## 2. Mỗi mã lỗi từ đâu ra?

- **Connect timeout**: hàng chờ OS đầy, gói SYN bị bỏ.
- **504**: LB đã gửi đi nhưng app trả lời quá chậm.
- **503**: LB hết máy khoẻ, hoặc app chủ động từ chối bớt.
- **502**: app sập hoặc kết nối bị đóng giữa chừng.

## 3. Xử lý thế nào?

- **Fail fast**: timeout chờ connection DB ngắn (1–3 giây), trả `503` + `Retry-After` sớm.
- **Health check nhẹ**, tách riêng để máy quá tải không bị restart dây chuyền.
- **Đo** `tomcat.threads.busy`, `hikaricp.connections.pending`, độ trễ p99.

## Câu hỏi nối tiếp

- **Tăng thread hay pool size được không?** Thường tệ hơn: đẩy thêm tải vào DB đang nghẽn.
- **Virtual thread có giải quyết?** Không; bottleneck dời xuống pool DB.
- **Bẫy:** "504 nghĩa là load balancer lỗi." Thường là app quá chậm.

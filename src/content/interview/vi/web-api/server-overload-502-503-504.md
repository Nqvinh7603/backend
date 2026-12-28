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

Request chờ ở OS, thread Tomcat rồi pool DB. App chậm quá timeout LB ra `504`, từ chối tải ra `503`, đứt kết nối ra `502`, hàng chờ OS đầy ra connect timeout.

```mermaid
flowchart TD
  K["backlog kernel"] -->|"đầy"| E1["connect timeout"]
  K --> T["Tomcat thread<br/>chờ HikariCP"]
  T -->|"chậm quá timeout LB"| E2["504"]
  T -->|"từ chối, health fail"| E3["503"]
  T -->|"crash, reset"| E4["502"]
```

**3 ý phải nói:**

1. App chậm quá timeout LB thì ra `504`.
2. Bottleneck hay gặp là pool DB.
3. Fail fast, trả `503` sớm.

## 1. 200 thread Tomcat tranh nhau 10 connection DB

Khi một câu SQL chậm đi, mười request đầu giữ hết mười connection của HikariCP. Các request sau có thread nhưng đứng chờ connection, tới khi cả 200 thread đều bận. Từ đó request mới phải chờ thread, rồi kết nối mới dồn ra hàng chờ OS.

| Tầng | Cấu hình | Mặc định |
|---|---|---|
| Hàng chờ OS | `server.tomcat.accept-count` | 100 |
| Thread xử lý | `server.tomcat.threads.max` | 200 |
| Pool DB | `spring.datasource.hikari.maximum-pool-size` | 10 |

## 2. Mã lỗi cho biết request hỏng ở tầng nào

- `504`: LB đã chuyển request nhưng app trả lời quá chậm.
- `503`: LB không còn instance khoẻ, hoặc app chủ động từ chối.
- `502`: app sập hoặc kết nối bị đóng giữa chừng.
- Connect timeout: hàng chờ OS đầy nên gói SYN bị bỏ. Client thấy lỗi này khi gọi thẳng app; qua LB thì thường nhận `504`.

## 3. Giảm thời gian chờ connection và trả `503` sớm

HikariCP mặc định chờ connection 30 giây. Hạ `connection-timeout` xuống 1–3 giây, hết hạn thì trả `503` kèm `Retry-After` để nhả thread sớm.

Health check nên nhẹ và chạy trên port riêng. Nếu nó cũng phải chờ thread, instance quá tải sẽ bị restart và tải dồn sang các instance còn lại.

Theo dõi `tomcat.threads.busy`, `hikaricp.connections.pending` và độ trễ p99.

## Câu hỏi nối tiếp

- **Tăng số thread hay pool size có được không?** Thường tệ hơn, vì DB đang nghẽn lại nhận thêm tải.
- **Virtual thread có giải quyết không?** Không, request vẫn phải chờ ở pool DB.
- **Bẫy:** Thấy `504` rồi đi sửa load balancer là mất thời gian. LB chỉ báo nó chờ quá lâu, nguyên nhân thường ở app hoặc DB.

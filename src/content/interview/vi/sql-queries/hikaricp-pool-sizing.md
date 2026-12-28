---
title: "Bạn chọn kích thước connection pool thế nào, và khi nào cần PgBouncer?"
level: senior
access: max
order: 650
subtopic: connection-pool
tier: extended
tags: [connection-pool, hikaricp, pgbouncer, capacity]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-connection-timeout-pool-exhaustion]
quiz:
  question: "Service nhận 200 request/giây, mỗi request giữ connection khoảng 20 ms. Theo Little's Law cần cỡ bao nhiêu connection?"
  options:
    - "Khoảng 200, mỗi request trong giây đó một connection"
    - "Khoảng 4, cộng thêm một ít biên cho p99"
    - "Khoảng 20, bằng thời gian giữ tính theo ms"
    - "Khoảng 400, gấp đôi throughput để chịu đỉnh"
  answer: 1
  why: "Connection cần ≈ throughput × thời gian giữ = 200 × 0,02 giây = 4, cộng biên p99. Lấy số request/giây làm kích thước pool là nhầm: mỗi connection phục vụ nhiều request nối tiếp trong một giây."
  wrong:
    - "Mỗi connection chỉ bị giữ 20 ms nên phục vụ được khoảng 50 request nối tiếp mỗi giây, không phải một."
    - "20 là thời gian giữ, chưa phải số connection. Phải nhân với throughput: 200 × 0,02 giây = 4."
    - "Biên cho đỉnh cộng vào con số 4, không phải vào throughput. 400 connection gấp cả trăm lần nhu cầu và chỉ làm nặng DB."
---

## Trả lời ngắn

Theo định luật Little, số connection cần ≈ request mỗi giây × thời gian giữ connection, cộng chút dư. Tổng mọi instance phải dưới `max_connections`. Sau đó tải thử để chỉnh.

```mermaid
flowchart TD
  L["Little's Law<br/>throughput × thời gian giữ"] --> D["Đối chiếu sức DB<br/>core × 2 + số đĩa"]
  D --> I["Chia cho số instance"]
  I --> M["Tổng dưới<br/>max_connections"]
  M --> T["Tải thử: tăng khi<br/>có chờ và DB dư"]
```

**3 ý phải nói:**

1. Connection ≈ throughput × thời gian giữ.
2. Tổng mọi pod nhỏ hơn `max_connections`.
3. Virtual thread không cần pool to hơn.

## 1. Tính pool cho 500 request mỗi giây bằng định luật Little

```text
500 req/s × 0,008 s giữ connection = ~4 connection cùng lúc
Thêm dư cho lúc cao điểm           = 8–10 mỗi instance
20 pod × 10                         = 200 connection tới DB
```

Mỗi pod nhận 500 request một giây và mỗi request giữ connection 8 ms. Một connection phục vụ được 125 request nối tiếp trong một giây, nên 4 cái là đủ, phần còn lại là dư.

Tổng 200 đã vượt mặc định `max_connections = 100` của PostgreSQL. Mỗi connection là một process. Nâng giới hạn thì kết nối được, nhưng quá nhiều process tranh CPU làm mọi truy vấn chậm đi. Mức DB xử lý tốt thường quanh số core × 2 + số đĩa.

## 2. Giữ pool cố định với `minimumIdle = maximumPoolSize`

Pool co giãn phải mở connection mới đúng lúc tải tăng, khi database đang bận nhất. Pool nhỏ và cố định tránh được việc đó; HikariCP mặc định đã đặt hai giá trị bằng nhau. Chỉ tăng khi tải thử cho thấy thread phải chờ connection mà database vẫn còn dư sức.

## 3. Dùng PgBouncer khi tổng connection của các pod quá lớn

PgBouncer đứng giữa, gom hàng nghìn connection từ app vào vài chục connection tới DB. Chế độ transaction dùng chung connection hiệu quả, đổi lại những thứ gắn với session sẽ hỏng: `SET` cấp session, advisory lock cấp session, `LISTEN/NOTIFY`, và prepared statement phía server nếu PgBouncer cũ hơn 1.21.

## Câu hỏi nối tiếp

- **Có virtual thread thì tăng pool?** Không, sức database vẫn vậy. Đặt `connectionTimeout` ngắn vì hàng nghìn request có thể cùng chờ.
- **API và batch dùng chung pool được không?** Nên tách, để batch không chiếm hết connection của API.
- **Bẫy:** Đặt pool bằng 200 thread của Tomcat thì 20 pod mở tới 4.000 connection, trong khi mỗi pod chỉ cần khoảng 4.

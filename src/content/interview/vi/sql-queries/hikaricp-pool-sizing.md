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

Tính theo **định luật Little**: connection cần ≈ **request mỗi giây × thời gian giữ connection**, cộng chút dư. Tổng mọi instance phải **dưới `max_connections`** của DB. Rồi tải thử để chỉnh.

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

## 1. Tính thử một ví dụ?

Giống tính số thu ngân: 500 khách mỗi giờ, mỗi khách mất 1 phút, cần khoảng 8–9 quầy chứ không cần 500.

```text
500 req/s × 0,008 s giữ connection = ~4 connection cùng lúc
Thêm dư cho lúc cao điểm           = 8–10 mỗi instance
20 pod × 10                         = 200 connection tới DB
```

PostgreSQL tốn một process cho mỗi connection; quá nhiều làm **chậm đi**, không nhanh hơn.

## 2. Pool cố định hay co giãn?

**Nhỏ và cố định** (`minimumIdle = maximumPoolSize`) thường tốt nhất: lúc tải dâng không mất thời gian mở connection mới.

## 3. Nhiều pod quá thì sao?

Đặt **PgBouncer** để gom hàng nghìn connection app vào vài chục connection DB. Chế độ transaction làm hỏng những thứ gắn với session: `SET` cấp session, advisory lock, `LISTEN/NOTIFY`, prepared statement phía server (PgBouncer trước 1.21).

## Câu hỏi nối tiếp

- **Có virtual thread thì tăng pool?** Không; DB vẫn chỉ làm song song được bấy nhiêu, nhưng cần `connectionTimeout` ngắn vì có thể hàng nghìn request cùng chờ.
- **API và batch dùng chung pool được không?** Nên tách để batch không bóp nghẹt API.
- **Bẫy:** "Pool bằng số thread Tomcat (200)." Gần như luôn quá lớn.

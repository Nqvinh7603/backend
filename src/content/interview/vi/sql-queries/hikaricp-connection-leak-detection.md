---
title: "Nghi app rò rỉ connection (connection leak). Bạn tìm chỗ quên trả connection bằng HikariCP thế nào?"
level: mid
access: pro
order: 630
subtopic: connection-pool
tier: extended
tags: [connection-pool, hikaricp, connection-leak, troubleshooting]
posts: [connection-pool-hikaricp]
related: [hikaricp-connection-timeout-pool-exhaustion, hikaricp-pool-sizing, try-with-resources-suppressed-exceptions]
quiz:
  question: "Log báo `Connection leak detection triggered`, vài giây sau báo `Previously reported leaked connection ... was returned to the pool (unleaked)`. Nghĩa là gì?"
  options:
    - "Pool hỏng, phải khởi động lại app"
    - "Không phải leak thật: connection bị giữ lâu hơn ngưỡng rồi vẫn được trả; xem đoạn code giữ lâu"
    - "Có hai connection cùng leak, một cái đã tự hết"
    - "Database đã đóng connection nên HikariCP tạo cái mới"
  answer: 1
  why: "Leak detection chỉ đo thời gian mượn. Được trả lại sau đó nghĩa là code giữ lâu (transaction dài, gọi HTTP bên trong), không phải quên đóng. Leak thật thì không bao giờ có dòng unleaked."
  wrong:
    - "Pool vẫn chạy bình thường. Đây chỉ là cảnh báo về thời gian giữ, và connection đã được trả lại."
    - "Hai dòng log nói về cùng một connection: bị cảnh báo trước, rồi được trả về pool."
    - "`unleaked` nghĩa là code của app đã trả connection về pool, không liên quan tới việc database đóng nó."
---

## Trả lời ngắn

Bật `leakDetectionThreshold`: connection bị mượn quá ngưỡng thì HikariCP log stack trace nơi mượn. Hết tải mà `active` không về 0 là dấu hiệu leak thật.

```mermaid
flowchart TD
  B["Code mượn connection"] --> T{"Giữ quá ngưỡng?"}
  T -->|"không"| OK["Trả bình thường"]
  T -->|"có"| W["WARN + stack trace nơi mượn"]
  W --> R{"Sau đó có trả?"}
  R -->|"có: unleaked"| S["Giữ lâu, không phải leak"]
  R -->|"không bao giờ"| L["Leak thật: sửa chỗ mượn"]
```

**3 ý phải nói:**

1. Ngưỡng cao hơn thời gian giữ hợp lệ dài nhất.
2. Stack trace chỉ đúng dòng mượn.
3. Phân biệt leak thật và giữ lâu.

## 1. Metric `active` không về 0 khi hết tải

Nửa đêm không còn request nào mà biểu đồ vẫn báo 7 connection đang được mượn. Mỗi lần code quên trả, con số đó tăng thêm một, tới khi pool cạn thì request bắt đầu timeout.

| Chỗ xem | Khi có leak thật |
|---|---|
| `hikaricp_connections_active` | đứng ở mức cao dù hết tải |
| `hikaricp_connections_pending` | tăng khi pool cạn, rồi có lỗi timeout |
| `pg_stat_activity` | có thể thấy `idle in transaction` rất lâu |

Trạng thái `idle` thì chưa kết luận được, vì connection rảnh trong pool cũng hiện như vậy.

## 2. Bật `leak-detection-threshold` để lấy stack trace

```properties
# ms, tối thiểu 2000, 0 = tắt
spring.datasource.hikari.leak-detection-threshold=10000
```

Connection bị giữ quá 10 giây thì log có dòng `Connection leak detection triggered` kèm stack trace lúc mượn. Chi phí chỉ là một bộ hẹn giờ mỗi lần mượn, nên bật được trên production.

Nếu sau đó có dòng `unleaked`, connection đã được trả. Code đó giữ lâu, thường vì transaction dài hoặc gọi HTTP bên trong. Leak thật không bao giờ có dòng này.

## 3. Code JDBC viết tay hay quên trả connection

- Gọi `dataSource.getConnection()` mà không dùng try-with-resources.
- Không đóng `Stream` lấy từ `JdbcTemplate.queryForStream`.
- Thread tự tạo vẫn giữ `Connection` sau khi request xong.

Các method khác của `JdbcTemplate` và repository Spring Data tự trả connection, nên xem chúng sau cùng.

## Câu hỏi nối tiếp

- **Pool cạn, timeout 30 giây?** Xem [lỗi Connection is not available](https://steelreed.com/interview/sql-queries/hikaricp-connection-timeout-pool-exhaustion/).
- **Đặt ngưỡng bao nhiêu?** Khoảng gấp đôi transaction hợp lệ dài nhất; thấp quá thì log nhiễu.
- **Bẫy:** Tăng `maximumPoolSize` để hết lỗi. Còn leak thì pool lớn hơn chỉ cạn muộn hơn.

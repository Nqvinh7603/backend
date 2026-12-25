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

Bật **`leakDetectionThreshold`**: connection bị mượn lâu hơn ngưỡng thì HikariCP log **stack trace nơi mượn**. Kết hợp metric: **`active` không về 0** khi hết tải là dấu hiệu leak thật.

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

## 1. Bật thế nào?

Giống thư viện ghi tên người mượn sách: quá hạn là biết ai đang giữ.

```properties
# ms, tối thiểu 2000, 0 = tắt
spring.datasource.hikari.leak-detection-threshold=10000
```

Chi phí thấp (một bộ hẹn giờ mỗi lần mượn), chạy được trên production.

## 2. Chỗ hay leak

- Gọi `dataSource.getConnection()` mà không dùng try-with-resources.
- `Stream<T>` trả từ repository không đóng.
- Thread tự tạo giữ `Connection` sau khi request xong.

`JdbcTemplate` và repository Spring Data tự trả; leak hầu như nằm ở code JDBC viết tay.

## 3. Soát bằng metric

| Metric | Leak thật |
|---|---|
| `hikaricp_connections_active` | đứng ở mức cao dù hết tải |
| `hikaricp_connections_pending` | tăng dần, rồi lỗi timeout |
| `pg_stat_activity` | connection `idle` rất lâu từ app |

## Câu hỏi nối tiếp

- **Pool cạn, timeout 30 giây?** Xem [lỗi Connection is not available](https://steelreed.com/interview/sql-queries/hikaricp-connection-timeout-pool-exhaustion/).
- **Đặt ngưỡng bao nhiêu?** Khoảng gấp đôi transaction dài nhất hợp lệ; thấp quá thì log nhiễu.
- **Bẫy:** tăng `maximumPoolSize` để hết lỗi. Leak thật thì pool lớn chỉ cạn chậm hơn.

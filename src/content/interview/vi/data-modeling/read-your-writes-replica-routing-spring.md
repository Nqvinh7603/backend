---
title: "Tách đọc ghi trong Spring Boot thế nào và đảm bảo read-your-writes khi đọc replica ra sao?"
level: mid
access: pro
order: 1150
tags: [replication, spring, read-your-writes]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, database-failover-backup-pitr]
---

## Trả lời ngắn

Dùng `AbstractRoutingDataSource` chọn primary/replica theo `TransactionSynchronizationManager.isCurrentTransactionReadOnly()`, bọc trong `LazyConnectionDataSourceProxy`, và đánh dấu `@Transactional(readOnly = true)` cho phương thức chỉ đọc. Read-your-writes: trả luôn dữ liệu vừa ghi trong response, hoặc ghim user vào primary vài giây sau khi ghi, hoặc mang LSN/GTID của lần ghi theo request và chỉ đọc replica đã phát lại tới đó.

## Giải thích sâu

### Định tuyến

```java
class RoutingDs extends AbstractRoutingDataSource {
  @Override protected Object determineCurrentLookupKey() {
    return TransactionSynchronizationManager.isCurrentTransactionReadOnly()
        ? "replica" : "primary";
  }
}
@Bean @Primary DataSource dataSource(RoutingDs routing) {
  return new LazyConnectionDataSourceProxy(routing);
}
```

Hay sai:

- Thiếu `LazyConnectionDataSourceProxy`: transaction manager lấy connection **trước** khi cờ read-only được đặt, nên mọi thứ đi primary.
- Quên `@Transactional` nên định tuyến không chạy; hoặc đánh `readOnly` cho phương thức đọc dữ liệu để quyết định ghi (kiểm tra số dư rồi trừ) — đọc dữ liệu cũ.
- User DB của replica có quyền ghi nên định tuyến sai mà không ai biết; nên dùng user chỉ đọc.

### Các mức read-your-writes

| Cách | Ưu | Nhược |
|---|---|---|
| Trả dữ liệu vừa ghi trong response | đơn giản nhất | chỉ giúp màn hình kế tiếp |
| Ghim primary N giây sau khi ghi (cookie/session) | dễ làm | N phải > lag p99, sai khi lag bất thường |
| Mang LSN/GTID, chọn replica đã tới vị trí đó | chính xác | phải theo dõi vị trí từng replica |

Chống "thời gian chạy lùi" (lần đọc sau thấy cũ hơn lần trước) thì gắn mỗi user vào một replica cố định (monotonic reads).

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: phân loại luồng theo yêu cầu độ tươi — thanh toán, tồn kho đọc primary; feed, báo cáo đọc replica.
- Replica lag quá ngưỡng thì loại khỏi pool đọc tự động.
- Spring Boot (cả 3 lẫn 4) không có sẵn tách đọc ghi; nhiều đội dùng proxy (ProxySQL, pgpool, RDS Proxy reader endpoint) thay vì định tuyến trong code.
- **Hiểu lầm thường gặp:** `readOnly = true` tự động đi replica — chỉ khi bạn tự dựng routing datasource.

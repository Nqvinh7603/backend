---
title: "Tách đọc ghi trong Spring Boot thế nào và đảm bảo read-your-writes khi đọc replica ra sao?"
level: mid
access: pro
order: 520
subtopic: replication-ha
tags: [replication, spring, read-your-writes]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, database-failover-backup-pitr]
---

## Trả lời ngắn

Dùng **`AbstractRoutingDataSource`** chọn primary/replica theo `TransactionSynchronizationManager.isCurrentTransactionReadOnly()`, bọc trong **`LazyConnectionDataSourceProxy`**, và đánh `@Transactional(readOnly = true)` cho phương thức chỉ đọc. **Read-your-writes** (đọc thấy cái mình vừa ghi): trả luôn dữ liệu vừa ghi, ghim user vào primary vài giây sau khi ghi, hoặc mang **LSN/GTID** theo request.

## 1. Định tuyến viết thế nào?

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

## 2. Hay sai ở đâu?

- **Thiếu `LazyConnectionDataSourceProxy`**: transaction manager lấy connection **trước** khi cờ read-only được đặt, nên mọi thứ đi primary.
- **Quên `@Transactional`**: định tuyến không chạy.
- **Đánh `readOnly` cho chỗ đọc để quyết định ghi** (kiểm số dư rồi trừ): đọc dữ liệu cũ.
- **User DB của replica có quyền ghi**: định tuyến sai mà không ai biết. Dùng user chỉ đọc.

## 3. Các mức read-your-writes?

| Cách | Ưu | Nhược |
|---|---|---|
| Trả dữ liệu vừa ghi trong response | Đơn giản nhất | Chỉ giúp màn hình kế tiếp |
| Ghim primary N giây sau khi ghi (cookie/session) | Dễ làm | N phải > lag p99; sai khi lag bất thường |
| Mang LSN/GTID, chọn replica đã tới vị trí đó | Chính xác | Phải theo dõi vị trí từng replica |

## 4. "Thời gian chạy lùi" là gì?

Lần đọc sau thấy dữ liệu **cũ hơn** lần trước, do đọc từ hai replica lag khác nhau. Chống bằng **monotonic reads**: gắn mỗi user vào một replica cố định.

## Tóm tắt

- `AbstractRoutingDataSource` + `LazyConnectionDataSourceProxy` + `readOnly`.
- Replica dùng user chỉ đọc.
- Read-your-writes: trả dữ liệu, ghim primary, hoặc LSN/GTID.
- Monotonic reads: một user một replica.
- Luồng cần độ tươi (thanh toán, tồn kho) đọc primary.

## Câu hỏi nối tiếp

- **Spring Boot có sẵn tách đọc ghi không?** Không (cả 3 lẫn 4); nhiều đội dùng proxy (ProxySQL, pgpool, RDS Proxy reader endpoint) thay vì định tuyến trong code.
- **Replica lag quá ngưỡng thì sao?** Tự động loại khỏi pool đọc.
- **Bẫy:** "`readOnly = true` tự động đi replica." Chỉ khi bạn tự dựng routing datasource.

---
title: "Tách đọc ghi trong Spring Boot thế nào và đảm bảo read-your-writes khi đọc replica ra sao?"
level: mid
access: pro
order: 520
subtopic: replication-ha
tags: [replication, spring, read-your-writes]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, database-failover-backup-pitr]
quiz:
  question: "Dùng `AbstractRoutingDataSource` chọn primary/replica theo `readOnly`, nhưng không bọc `LazyConnectionDataSourceProxy`. Hệ quả?"
  options:
    - "Mọi truy vấn, kể cả lệnh ghi, đều đi replica"
    - "Không ảnh hưởng gì, proxy đó chỉ dùng để ghi log"
    - "Ứng dụng không khởi động được vì thiếu bean"
    - "Connection bị lấy trước khi biết `readOnly`, nên mọi truy vấn đều đi primary"
  answer: 3
  why: "Transaction lấy connection ngay khi bắt đầu, lúc cờ `readOnly` chưa được đặt, nên routing luôn rơi về mặc định là primary. Lazy proxy hoãn việc lấy connection tới câu SQL đầu tiên."
---

## Trả lời ngắn

Dùng **`AbstractRoutingDataSource`** chọn primary/replica theo transaction `readOnly`, bọc trong **`LazyConnectionDataSourceProxy`**. **Read-your-writes**: trả luôn dữ liệu vừa ghi, **ghim primary** vài giây sau khi ghi, hoặc mang **LSN/GTID** theo request.

```mermaid
flowchart TD
  T["@Transactional"] --> L["LazyConnectionDataSourceProxy"]
  L --> R["AbstractRoutingDataSource"]
  R -->|"readOnly = true"| RP["Replica"]
  R -->|"ghi, hoặc vừa ghi"| P["Primary"]
```

**3 ý phải nói:**

1. **`AbstractRoutingDataSource` + `LazyConnectionDataSourceProxy` + `readOnly`**; thiếu proxy thì connection bị lấy trước khi biết readOnly, mọi thứ đi primary; replica dùng **user chỉ đọc**.
2. Read-your-writes: **trả dữ liệu vừa ghi**, **ghim primary**, hoặc **LSN/GTID**; monotonic reads: một user một replica.
3. Luồng cần độ tươi (**thanh toán, tồn kho**) đọc primary.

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

## Câu hỏi nối tiếp

- **Spring Boot có sẵn tách đọc ghi không?** Không (cả 3 lẫn 4); nhiều đội dùng proxy (ProxySQL, pgpool, RDS Proxy reader endpoint) thay vì định tuyến trong code.
- **Replica lag quá ngưỡng thì sao?** Tự động loại khỏi pool đọc.
- **Bẫy:** "`readOnly = true` tự động đi replica." Chỉ khi bạn tự dựng routing datasource.

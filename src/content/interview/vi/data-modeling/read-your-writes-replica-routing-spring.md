---
title: "Tách đọc ghi trong Spring Boot thế nào và đảm bảo read-your-writes khi đọc replica ra sao?"
level: mid
access: pro
order: 520
subtopic: replication-ha
tier: extended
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
  wrong:
    - "Lúc lấy connection cờ `readOnly` chưa được đặt, nên routing rơi về mặc định là primary, không phải replica."
    - "Proxy này hoãn việc lấy connection tới câu SQL đầu tiên; thiếu nó thì routing chọn sai. Nó không liên quan tới log."
    - "Proxy này là tuỳ chọn; thiếu nó app vẫn khởi động và chạy, chỉ là truy vấn đọc không sang được replica."
---

## Trả lời ngắn

Dùng **`AbstractRoutingDataSource`** chọn primary/replica theo transaction `readOnly`, bọc trong **`LazyConnectionDataSourceProxy`**. **Đọc thấy cái mình vừa ghi** (read-your-writes): trả luôn dữ liệu vừa ghi, hoặc **ghim primary** vài giây.

```mermaid
flowchart TD
  T["@Transactional"] --> L["LazyConnectionDataSourceProxy"]
  L --> R["AbstractRoutingDataSource"]
  R -->|"readOnly = true"| RP["Replica"]
  R -->|"ghi, hoặc vừa ghi"| P["Primary"]
```

**3 ý phải nói:**

1. Thiếu lazy proxy thì mọi thứ đi primary.
2. Vừa ghi thì đọc primary.
3. Thanh toán, tồn kho đọc primary.

## 1. Routing ghi thế nào?

Giống quầy giao dịch: việc gửi tiền đi quầy chính, việc tra cứu đi quầy phụ; nhân viên phải biết bạn làm việc gì trước khi chỉ quầy.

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

- **Thiếu `LazyConnectionDataSourceProxy`**: transaction lấy connection **trước** khi cờ `readOnly` được đặt, nên mọi truy vấn đi primary.
- Quên `@Transactional(readOnly = true)`: cờ `readOnly` không bật nên truy vấn đi primary.
- Đọc để quyết định ghi (kiểm số dư rồi trừ) mà đánh `readOnly`: đọc dữ liệu cũ.
- User DB của replica có quyền ghi: routing sai mà không ai biết. Dùng user chỉ đọc.

## 3. Các mức read-your-writes?

| Cách | Ưu | Nhược |
|---|---|---|
| trả dữ liệu vừa ghi trong response | đơn giản nhất | chỉ giúp màn hình kế tiếp |
| ghim primary N giây sau khi ghi | dễ làm | N phải lớn hơn lag thường gặp |
| mang vị trí log (LSN/GTID), chọn replica đã tới | chính xác | phải theo dõi từng replica |

## Câu hỏi nối tiếp

- **Đọc thấy dữ liệu "lùi về quá khứ" là sao?** Hai lần đọc rơi vào hai replica lag khác nhau; gắn mỗi user vào một replica cố định.
- **Replica lag quá ngưỡng thì sao?** Tự động loại khỏi nhóm đọc.
- **Bẫy:** "`readOnly = true` tự động đi replica." Chỉ khi bạn tự dựng routing datasource.

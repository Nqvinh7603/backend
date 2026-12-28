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

`AbstractRoutingDataSource` chọn primary hay replica theo `readOnly`, bọc ngoài bằng `LazyConnectionDataSourceProxy`. Người vừa ghi thì cho đọc primary vài giây để thấy dữ liệu của mình.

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

## 1. Chọn DataSource theo cờ `readOnly`

`@Transactional(readOnly = true)` tự nó không chuyển câu query sang replica. Bạn phải viết một DataSource đọc cờ đó và trả về tên nơi cần kết nối:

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

Thiếu `LazyConnectionDataSourceProxy` thì transaction lấy connection trước khi Spring đặt cờ `readOnly`, nên query nào cũng vào primary. Proxy hoãn việc lấy connection tới câu SQL đầu tiên, lúc cờ đã có.

Replica nên dùng user DB chỉ có quyền đọc. Lệnh ghi đi nhầm sẽ báo lỗi ngay.

## 2. Replica trễ làm user không thấy dữ liệu vừa lưu

User đổi địa chỉ, tải lại trang vẫn thấy địa chỉ cũ. Lệnh ghi vào primary, còn trang đọc từ replica chưa kịp nhận thay đổi. Trả luôn dữ liệu mới trong response là đơn giản nhất, nhưng chỉ giúp màn hình kế tiếp.

Thường nên ghim user đó vào primary vài giây sau khi ghi, lâu hơn độ trễ replica hay gặp. Cần chính xác thì mang theo vị trí log (LSN hoặc GTID) và chỉ đọc replica đã tới đó.

## 3. Kiểm số dư rồi trừ tiền phải đọc primary

Đọc số dư từ replica có thể ra con số cũ, và quyết định trừ tiền sẽ sai theo. Đoạn đọc để quyết định ghi phải nằm trong transaction ghi, không đánh `readOnly`.

## Câu hỏi nối tiếp

- **Vì sao tải lại trang lại thấy dữ liệu cũ hơn lần trước?** Hai lần đọc vào hai replica trễ khác nhau; gắn mỗi user vào một replica.
- **Replica trễ quá ngưỡng thì sao?** Tự động loại khỏi nhóm đọc.
- **Bẫy:** Quên `readOnly = true` thì không có lỗi nào, nhưng replica gần như không nhận query và primary gánh hết.

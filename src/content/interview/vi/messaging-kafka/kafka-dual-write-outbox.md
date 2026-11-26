---
title: "Dual write là gì, và làm sao publish event sau khi ghi DB mà không bị lệch (transactional outbox, CDC)?"
level: mid
access: free
order: 170
tags: [outbox, dual-write, cdc]
posts: [kafka-dual-write-exactly-once-va-thu-tu, message-broker-va-cach-chon, distributed-transaction-saga-2pc-outbox]
related: [idempotent-kafka-consumer, kafka-transactions-exactly-once, kafka-ordering-guarantees]
---

## Trả lời ngắn

Dual write là ghi vào hai hệ thống (DB và Kafka) mà không có transaction chung, nên có thể một bên thành công một bên thất bại: đơn đã lưu nhưng event không đi, hoặc event đi mà DB rollback. Cách chuẩn là transactional outbox: ghi dữ liệu nghiệp vụ và một dòng event vào bảng `outbox` trong cùng transaction DB, rồi một tiến trình riêng (poller hoặc CDC như Debezium) đọc outbox và publish lên Kafka, chấp nhận at-least-once.

## Giải thích sâu

### Vì sao không bọc `send()` trong `@Transactional`

Kafka không tham gia transaction của DB. Nếu gửi trong transaction rồi commit DB lỗi, event đã đi. Nếu gửi sau commit rồi app crash, event mất. `ChainedTransactionManager` chỉ là best-effort 1PC, vẫn có cửa sổ lỗi; XA/2PC thì Kafka không hỗ trợ.

```java
@Transactional
public void placeOrder(Order o) {
    orderRepo.save(o);
    outboxRepo.save(new OutboxEvent("Order", o.getId(), "OrderPlaced", toJson(o)));
}
// Debezium đọc binlog bảng outbox -> topic orders (key = aggregate id)
```

### Poller hay CDC

| | Polling publisher | CDC (Debezium) |
|---|---|---|
| Cài đặt | Đơn giản, job `SELECT ... FOR UPDATE SKIP LOCKED` | Cần Kafka Connect, quyền đọc binlog/WAL |
| Latency | Theo chu kỳ poll | Gần realtime |
| Tải DB | Query định kỳ | Đọc log, nhẹ |
| Thứ tự | Phải sắp theo id cẩn thận | Theo thứ tự commit |

### Nhược điểm của outbox

Publish có thể trùng (crash sau khi gửi, trước khi đánh dấu) nên consumer phải idempotent; bảng outbox phình ra, cần dọn; thêm hạ tầng; latency tăng một chút.

### So với event sourcing hay CDC trực tiếp trên bảng nghiệp vụ

CDC thẳng bảng nghiệp vụ dễ nhưng làm lộ schema nội bộ thành hợp đồng công khai; outbox cho phép thiết kế event có chủ đích. Event sourcing lưu event là nguồn sự thật nên không có dual write, nhưng thay đổi toàn bộ mô hình dữ liệu và truy vấn; chỉ đáng khi nghiệp vụ cần audit/lịch sử đầy đủ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: key của event = aggregate id để giữ thứ tự theo entity; Debezium có Outbox Event Router SMT.
- Hỏi tiếp: listen-to-yourself (chỉ publish, rồi chính service consume để ghi DB) là một lựa chọn khác, đổi lại đọc-sau-ghi trễ.
- **Hiểu lầm thường gặp:** publish sau khi commit là đủ an toàn. Crash giữa hai bước làm mất event mà không ai biết.

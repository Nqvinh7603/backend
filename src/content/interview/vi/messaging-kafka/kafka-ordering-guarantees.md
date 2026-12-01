---
title: "Kafka đảm bảo thứ tự message ở mức nào, và làm sao để event của một đơn hàng được xử lý đúng thứ tự từ đầu tới cuối?"
level: mid
access: pro
order: 430
subtopic: consumer
tags: [kafka, ordering]
posts: [kafka-dual-write-exactly-once-va-thu-tu, kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-producer-no-message-loss-config, kafka-poison-pill-retry-dlq]
quiz:
  question: "Event `Created`, `Paid`, `Shipped` của một đơn phải đúng thứ tự. Producer đang gửi không key vào topic 10 partition. Cách sửa cốt lõi là gì?"
  options:
    - "Dùng `orderId` làm key để mọi event của đơn vào cùng partition"
    - "Thêm consumer để xử lý kịp trước khi event bị lệch"
    - "Bật `acks=all` để Kafka giữ thứ tự trên toàn topic"
    - "Giảm `linger.ms` về 0 để gửi ngay đúng thứ tự"
  answer: 0
  why: "Kafka chỉ giữ thứ tự trong một partition; không key thì event của một đơn rải ra nhiều partition. `acks=all` là độ bền, Kafka không có thứ tự trên toàn topic."
---

## Trả lời ngắn

Kafka **chỉ giữ thứ tự trong một partition**. Muốn event của một đơn đúng thứ tự từ đầu tới cuối: **`orderId` làm key**, **idempotent producer** khi retry, và consumer **không song song các record cùng key**.

```mermaid
flowchart TD
  P["Producer, key = orderId"] -->|"idempotent producer"| T["Cùng partition, đúng thứ tự"]
  T --> C["Consumer song song theo key"]
  C -->|"retry không nhảy cóc"| D["Đích kiểm version"]
```

**3 ý phải nói:**

1. Thứ tự **chỉ có trong một partition**; key = **entity cần thứ tự** (`orderId`).
2. **Idempotent producer** giữ thứ tự khi retry; consumer **song song theo key, không theo record**.
3. **Version ở đích** là lớp phòng thủ cuối: bỏ event có version nhỏ hơn hoặc bằng bản đã ghi.

## 1. Thứ tự vỡ ở những chặng nào?

| Chặng | Nguyên nhân vỡ | Cách giữ |
|---|---|---|
| Nguồn | Hai instance cùng phát event cho một đơn, đồng hồ lệch | Một nguồn sự thật (outbox theo thứ tự commit), version tăng dần |
| Producer | Retry với nhiều request in-flight làm batch sau ghi trước | `enable.idempotence=true` (giữ thứ tự với in-flight ≤ 5) |
| Partition | Key khác nhau, tăng số partition | Key = `orderId`, cố định số partition |
| Consumer | Thread pool song song, retry đưa record sang topic khác | Song song theo key, retry chặn theo key |
| Đích | Ghi DB bất đồng bộ đảo thứ tự | Kiểm version khi ghi |

## 2. Muốn song song mà vẫn giữ thứ tự theo key?

- **Confluent Parallel Consumer** với ordering = KEY.
- Hoặc **tự băm key vào N hàng đợi đơn luồng**: mỗi key luôn đi một hàng.

## 3. Lớp phòng thủ cuối ở đâu?

**Ở đích.** Mỗi event mang `version` hoặc `sequence`; consumer bỏ event có version nhỏ hơn hoặc bằng trạng thái hiện có:

```sql
UPDATE orders SET status = :s, version = :v WHERE id = :id AND version < :v;
-- 0 dòng: event cũ hoặc trùng, bỏ qua
```

Với state machine (CREATED → PAID → SHIPPED): từ chối chuyển trạng thái không hợp lệ và **đỗ event tạm chờ**.

## 4. Có thứ tự toàn cục không?

Chỉ khi topic có **một partition**, đổi lại **không scale được**. Hiếm khi nghiệp vụ thật sự cần.

## Câu hỏi nối tiếp

- **Cần thứ tự theo đơn vị nào?** Thường theo entity, không phải toàn hệ thống.
- **Retry topic có phá thứ tự không?** Có: record lỗi đi đường vòng trong khi record sau của cùng key đi tiếp. Thiết kế consumer chịu được đảo thứ tự thay vì tin tuyệt đối vào hạ tầng.
- **Bẫy:** "Một topic Kafka có thứ tự." Chỉ từng partition có thứ tự.

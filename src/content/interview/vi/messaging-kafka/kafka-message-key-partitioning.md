---
title: "Kafka chọn partition cho record thế nào, và thay đổi số partition của topic đang chạy có vấn đề gì?"
level: junior
access: pro
order: 220
subtopic: kafka-core
tags: [kafka, partitioning, message-key]
posts: [kafka-producer-ben-trong, kafka-vi-sao-nhanh-va-ben, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-topic-partition-offset, kafka-ordering-guarantees, kafka-partition-count-sizing]
quiz:
  question: "Topic 6 partition, key là `orderId`, thứ tự theo đơn đang đúng. Đội tăng lên 12 partition. Ảnh hưởng là gì?"
  options:
    - "Không gì, Kafka chuyển dữ liệu cũ theo ánh xạ mới"
    - "Key giữ partition cũ vì Kafka nhớ ánh xạ của từng key"
    - "Nhiều key sang partition khác, thứ tự có thể vỡ lúc chuyển tiếp"
    - "Không làm được, số partition cố định sau khi tạo topic"
  answer: 2
  why: "Partition = `murmur2(key) % N`, đổi N là đổi ánh xạ, và dữ liệu cũ không được di chuyển. Số partition tăng được nhưng không giảm được."
---

## Trả lời ngắn

Record **có key** vào partition **`murmur2(key) % N`**: cùng key cùng partition nên **giữ thứ tự**. Record **không key** dùng **sticky partitioner**, dồn đầy batch rồi chuyển. Số partition **chỉ tăng được**, và tăng thì **key đổi partition**.

```mermaid
flowchart TD
  R["Record"] --> K{"Có key?"}
  K -->|"Có"| H["murmur2 của key mod N"]
  H --> P["Cùng key, cùng partition"]
  K -->|"Không"| S["Sticky: đầy batch rồi chuyển"]
  P -->|"tăng N"| X["Key sang partition khác"]
```

**3 ý phải nói:**

1. Có key: **`murmur2(key) % N`**, cùng key cùng partition, **giữ thứ tự theo key**.
2. Không key: **sticky partitioner** (Kafka 2.4+, uniform sticky từ 3.3) cho batch lớn, **không giữ thứ tự**.
3. **Tăng partition đổi ánh xạ key**, phá thứ tự lúc chuyển tiếp; **không giảm được**, muốn giảm thì tạo topic mới.

## 1. Tăng partition gây gì?

Từ 6 lên 8: `hash % 6` khác `hash % 8`, nên event mới của `order-42` có thể **vào partition khác** event cũ.

- Hai consumer có thể xử lý event cũ và mới của **cùng đơn song song**, sai thứ tự.
- **Topic compacted**: bản cũ và mới của một key nằm ở hai partition; compaction không còn giữ "bản mới nhất" đúng nghĩa.

## 2. Tăng an toàn hơn thế nào?

- **Dừng producer**, chờ consumer xử lý hết, rồi tăng.
- Hoặc **tạo topic mới** nhiều partition hơn và chuyển dần (dual write hoặc mirror), cho consumer đọc hết topic cũ trước.

**Giảm partition** thì Kafka không hỗ trợ (phải trộn log nhiều partition và hỏng offset): tạo topic mới và migrate.

## 3. Một key quá nóng thì sao?

Một merchant chiếm 40% traffic: thêm **hậu tố** (`merchant-7#0..3`) để rải ra nhiều partition. Đổi lại **mất thứ tự toàn cục của key đó**; chỉ làm khi nghiệp vụ cho phép thứ tự theo đơn vị nhỏ hơn (theo đơn hàng thay vì theo merchant).

## Câu hỏi nối tiếp

- **Chọn key thế nào?** Theo đơn vị cần thứ tự (`orderId`, `accountId`), không theo thứ ít giá trị (`country`) gây lệch tải.
- **Key null có giữ thứ tự không?** Không. Nên chọn số partition dư ngay từ đầu để khỏi phải tăng.
- **Bẫy:** "Tăng partition là an toàn, không ảnh hưởng gì." Nó đổi ánh xạ key → partition.

---
title: "Kafka đảm bảo thứ tự message ở mức nào, và làm sao để event của một đơn hàng được xử lý đúng thứ tự từ đầu tới cuối?"
level: mid
access: pro
order: 140
tags: [kafka, ordering]
posts: [kafka-dual-write-exactly-once-va-thu-tu, kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-producer-no-message-loss-config, kafka-poison-pill-retry-dlq]
---

## Trả lời ngắn

Kafka chỉ đảm bảo thứ tự trong một partition, không có thứ tự toàn cục trên cả topic. Muốn các event của một đơn hàng giữ thứ tự, dùng `orderId` làm key để chúng vào cùng partition, giữ thứ tự khi producer retry (idempotent producer), và giữ thứ tự khi consumer xử lý (không xử lý song song các record cùng key, retry không được nhảy cóc).

## Giải thích sâu

Thứ tự có thể vỡ ở mọi chặng:

| Chặng | Nguyên nhân vỡ | Cách giữ |
|---|---|---|
| Nguồn | Hai instance cùng phát event cho một đơn, đồng hồ lệch | Một nguồn sự thật (outbox theo thứ tự commit), version tăng dần |
| Producer | Retry với nhiều request in-flight làm batch sau ghi trước | `enable.idempotence=true` (giữ thứ tự với in-flight ≤ 5) |
| Partition | Key khác nhau, tăng số partition | Key = `orderId`, cố định số partition |
| Consumer | Thread pool xử lý song song, retry đưa record sang topic khác | Song song theo key (mỗi key một hàng), retry chặn theo key |
| Đích | Ghi DB bất đồng bộ đảo thứ tự | Kiểm tra version khi ghi |

Ở consumer, muốn tăng song song mà vẫn giữ thứ tự theo key: dùng thư viện như Confluent Parallel Consumer (ordering = KEY) hoặc tự băm key vào N hàng đợi đơn luồng.

Lớp phòng thủ cuối cùng là ở đích: mỗi event mang `version` hoặc `sequence`, consumer bỏ qua event có version nhỏ hơn hoặc bằng trạng thái hiện có (`UPDATE ... WHERE version < :v`). Cách này cũng xử lý được event trùng. Với state machine (CREATED → PAID → SHIPPED), có thể từ chối chuyển trạng thái không hợp lệ và đỗ event tạm chờ.

Thứ tự toàn cục chỉ có khi topic có một partition, đổi lại không scale được; hiếm khi nghiệp vụ thực sự cần.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi lại: cần thứ tự theo đơn vị nào? Thường là theo entity, không phải toàn hệ thống.
- Hỏi tiếp: retry topic có phá thứ tự không? Có, record lỗi đi đường vòng trong khi record sau của cùng key đi tiếp.
- Ý Senior: thiết kế consumer chịu được đảo thứ tự (version, idempotent) thay vì tin tuyệt đối vào hạ tầng.
- **Hiểu lầm thường gặp:** một topic Kafka có thứ tự. Chỉ từng partition có thứ tự.

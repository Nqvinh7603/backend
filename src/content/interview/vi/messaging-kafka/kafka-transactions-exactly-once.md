---
title: "Kafka transaction và exactly-once chạy thế nào bên dưới, và vì sao consumer ghi DB vẫn phải idempotent?"
level: senior
access: pro
order: 200
tags: [kafka, transactions, exactly-once]
posts: [kafka-producer-ben-trong, idempotency-kafka-va-ipn-thanh-toan, kafka-dual-write-exactly-once-va-thu-tu]
related: [kafka-producer-no-message-loss-config, idempotent-kafka-consumer, messaging-delivery-semantics]
---

## Trả lời ngắn

Kafka transaction cho phép producer ghi vào nhiều partition và commit offset của consumer như một đơn vị atomic: hoặc tất cả hiện ra với consumer `isolation.level=read_committed`, hoặc không gì cả. Nó dựa trên idempotent producer, một `transactional.id` ổn định, transaction coordinator và control marker trong log. Exactly-once chỉ đúng cho luồng read-process-write nằm trọn trong Kafka; khi side effect là ghi DB hay gọi API ngoài, Kafka không thể rollback chúng, nên consumer vẫn phải idempotent.

## Giải thích sâu

### Luồng bên dưới

1. `initTransactions()`: coordinator gán PID và tăng epoch cho `transactional.id`, huỷ transaction dở của phiên cũ.
2. `beginTransaction()`, `send()` tới các partition; coordinator ghi các partition tham gia vào `__transaction_state`.
3. `sendOffsetsToTransaction(offsets, groupMetadata)`: offset của input cũng vào transaction.
4. `commitTransaction()`: coordinator ghi PREPARE_COMMIT, rồi ghi COMMIT marker vào từng partition, cuối cùng COMPLETE_COMMIT.

Consumer `read_committed` chỉ đọc tới LSO (last stable offset) và lọc bỏ record của transaction bị abort.

### Zombie producer

Instance cũ bị coi là chết (GC pause, mạng) nhưng vẫn sống và tiếp tục ghi. Khi instance mới gọi `initTransactions()` với cùng `transactional.id`, epoch tăng lên; mọi request mang epoch cũ bị từ chối với `ProducerFencedException`. Đó là fencing.

### Lag tăng trên topic transactional mà consumer không lỗi

Một producer mở transaction rồi treo hoặc không commit/abort: LSO bị kẹt, consumer `read_committed` không đọc qua được dù log vẫn dài thêm. Kiểm tra bằng `kafka-transactions.sh describe`/`find-hanging`, giảm `transaction.timeout.ms`, và abort transaction treo.

### Vì sao vẫn cần idempotent

Nếu consumer ghi vào PostgreSQL rồi crash trước khi commit offset trong transaction Kafka, lần sau sẽ xử lý lại và ghi DB lần hai. DB không nằm trong transaction Kafka. Giải pháp: dedup theo `eventId` trong DB, hoặc lưu offset trong cùng transaction DB.

## Mẹo trả lời / Câu hỏi nối tiếp

- Kafka Streams bật bằng `processing.guarantee=exactly_once_v2`, không cần tự viết transaction.
- Chi phí: thêm latency theo chu kỳ commit, consumer `read_committed` chậm hơn khi transaction dài.
- Ý Senior: nói rõ phạm vi của "exactly-once" trước khi hứa với nghiệp vụ.
- **Hiểu lầm thường gặp:** bật transaction là email/thanh toán chỉ xảy ra một lần. Side effect bên ngoài không được rollback.
